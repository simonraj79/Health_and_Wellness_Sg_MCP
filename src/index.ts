import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { RedditClient } from './reddit.client.js';
import { registerTools } from './tools.js';

// Reddit requires a descriptive User-Agent and throttles generic ones hard.
const DEFAULT_USER_AGENT = 'mcp:health-and-wellness-sg-mcp:1.0.0';

/**
 * Guidance handed to the client at connection time. This server informs a
 * spending decision from anonymous opinion, so the handling rules belong in
 * the protocol surface, not only in the README.
 */
const INSTRUCTIONS = `
This server researches Singapore gyms using discussion from Reddit.

Typical flow:
1. sgwellness_list_gyms to resolve what the user named into a registry id.
2. sgwellness_get_gym_reviews for one gym, or sgwellness_compare_gyms for two
   to four.
3. sgwellness_search_gym_discussions when the gym or topic is not in the
   registry (a neighbourhood, a contract question, a small independent gym).
4. sgwellness_get_thread to read a thread in full before quoting it.

How to use what comes back:
- It is anonymous opinion, not fact. Never present it as a rating or a score.
- Always cite the permalink and say how old a comment is. A complaint from
  three years ago may describe a gym that has since been renovated or resold.
- The polarity and aspects fields are keyword heuristics. Read the body text
  before you rely on them.
- Cleanliness and crowding are usually about one branch, not a whole chain.
- Never state prices, opening hours or facilities as fact. Tell the user to
  confirm those with the operator.
- Fewer than about five comments is not a basis for a comparison. Say the
  evidence is thin instead of ranking on noise.
- Flag contract lock-in, cancellation terms and any business-stability signal
  before recommending that someone sign up or pay upfront.

This server does not give medical, injury or training advice. If the user
asks about an injury or a medical condition, tell them to speak to a
qualified professional.
`.trim();

export default function createStatelessServer({
  config,
}: {
  config: z.infer<typeof configSchema>;
}) {
  const server = new McpServer(
    {
      name: 'Health and Wellness SG MCP Server',
      version: '1.0.0',
    },
    { instructions: INSTRUCTIONS }
  );

  // Smithery supplies config; env vars keep `npm run dev` usable locally.
  const client = new RedditClient({
    clientId: config.redditClientId ?? process.env.REDDIT_CLIENT_ID,
    clientSecret: config.redditClientSecret ?? process.env.REDDIT_CLIENT_SECRET,
    username: config.redditUsername ?? process.env.REDDIT_USERNAME,
    password: config.redditPassword ?? process.env.REDDIT_PASSWORD,
    userAgent:
      config.userAgent ?? process.env.REDDIT_USER_AGENT ?? DEFAULT_USER_AGENT,
    requestsPerMinute: config.requestsPerMinute,
  });

  registerTools(server, client);

  return server.server;
}

export const configSchema = z.object({
  redditClientId: z
    .string()
    .optional()
    .describe(
      'Reddit app client id from https://www.reddit.com/prefs/apps. Without ' +
        'it the server falls back to unauthenticated requests, which Reddit ' +
        'throttles and commonly blocks outright from cloud IPs.'
    ),
  redditClientSecret: z
    .string()
    .optional()
    .describe('Reddit app client secret'),
  redditUsername: z
    .string()
    .optional()
    .describe(
      'Reddit username. Only needed for script apps using the password ' +
        'grant; omit for app-only (client_credentials) read access.'
    ),
  redditPassword: z
    .string()
    .optional()
    .describe('Reddit password, paired with redditUsername'),
  userAgent: z
    .string()
    .optional()
    .describe(
      "User-Agent in Reddit's required format, e.g. " +
        '"mcp:health-and-wellness-sg-mcp:1.0.0 (by /u/yourname)"'
    ),
  requestsPerMinute: z
    .number()
    .min(1)
    .max(100)
    .optional()
    .describe(
      'Client-side request budget (default: 60 authenticated, 10 anonymous)'
    ),
});
