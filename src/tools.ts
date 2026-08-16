import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { ASPECTS, ASPECT_KEYS } from './aspects.data.js';
import { summarize } from './analysis.js';
import { DEFAULT_SUBREDDITS, OPTIONAL_SUBREDDITS } from './subreddits.data.js';
import { AspectKey, GymKind, GymStatus } from './gyms.types.js';
import { MineOptions, MinedMention, mineGym } from './mining.js';
import { RedditClient } from './reddit.client.js';
import {
  extractPosts,
  flattenComments,
  normalizePost,
  resolvePostId,
  sanitizeSubreddit,
} from './reddit.reader.js';
import { RedditComment, RedditListing, RedditPost } from './reddit.types.js';
import { matchGyms } from './matching.js';
import { listGyms, requireGym, GYMS } from './registry.js';

/**
 * Attached to every response that carries opinion data.
 *
 * This server exists to help someone spend money well, so the limits of the
 * evidence travel with the evidence rather than living only in the README.
 */
const EVIDENCE_DISCLAIMER =
  'This is anonymous, self-selected Reddit opinion, not verified fact and not ' +
  'a rating. People post more readily about bad experiences than good ones. ' +
  'Comments describe one branch at one point in time: check createdUtc and ' +
  'ageMonths before relying on anything, since gyms change management, ' +
  'renovate and reprice. Prices, opening hours and facilities must be ' +
  'confirmed with the operator directly. Cite the permalink when you repeat a ' +
  'claim, and say how old it is.';

const HEURISTIC_NOTE =
  'polarity and aspects are keyword heuristics for triage only. Read the ' +
  'verbatim body before drawing a conclusion - sarcasm, comparisons and ' +
  'conditionals are routinely mis-tagged.';

const ok = (payload: unknown) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(payload, null, 2) }],
});

const fail = (action: string, error: unknown) => ({
  isError: true,
  content: [
    {
      type: 'text' as const,
      text: `Error ${action}: ${error instanceof Error ? error.message : 'Unknown error'}`,
    },
  ],
});

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

const GYM_KINDS: [GymKind, ...GymKind[]] = [
  'public',
  'budget-chain',
  'premium-chain',
  'boutique',
  'martial-arts',
  'powerlifting',
  'ladies-only',
  'membership-club',
  'independent',
];

const GYM_STATUSES: [GymStatus, ...GymStatus[]] = [
  'operating',
  'closed',
  'unknown',
];

/** Shared knobs for the two mining tools. */
const miningInputs = {
  subreddits: z
    .array(z.string())
    .optional()
    .describe(
      `Subreddits to search. Defaults to ${DEFAULT_SUBREDDITS.join(', ')}.`
    ),
  timeframe: z
    .enum(['month', 'year', 'all'])
    .optional()
    .describe(
      "Filters by THREAD age, not comment age (this is Reddit's behaviour). " +
        'A long-running "best gym" megathread posted years ago still ' +
        'collects fresh comments but is hidden by "year", so use "all" when ' +
        'results look thin. Per-comment recency is reported separately as ' +
        'ageMonths. Default "year".'
    ),
  maxThreads: z
    .number()
    .min(1)
    .max(20)
    .optional()
    .describe('Threads to open per gym (default: 8, max: 20)'),
  maxMentions: z
    .number()
    .min(1)
    .max(200)
    .optional()
    .describe('Comments to return per gym (default: 60, max: 200)'),
  minScore: z
    .number()
    .optional()
    .describe('Drop comments below this score (default: 1)'),
  minLength: z
    .number()
    .optional()
    .describe('Drop comments shorter than this many characters (default: 60)'),
};

const resolveMineOptions = (
  input: {
    subreddits?: string[];
    timeframe?: 'month' | 'year' | 'all';
    maxThreads?: number;
    maxMentions?: number;
    minScore?: number;
    minLength?: number;
  },
  now: number
): MineOptions => ({
  subreddits: input.subreddits?.length ? input.subreddits : DEFAULT_SUBREDDITS,
  timeframe: input.timeframe ?? 'year',
  maxThreads: input.maxThreads ?? 8,
  maxMentions: input.maxMentions ?? 60,
  minScore: input.minScore ?? 1,
  minLength: input.minLength ?? 60,
  now,
});

/** Trim a mention down to what an agent needs to quote and date it. */
const presentMention = (mention: MinedMention) => ({
  body: mention.body,
  permalink: mention.permalink,
  subreddit: mention.subreddit,
  postTitle: mention.postTitle,
  score: mention.score,
  createdUtc: mention.createdUtc,
  ageMonths: mention.ageMonths,
  aspects: mention.aspects,
  polarity: mention.polarity,
  attribution: mention.attribution,
  alsoMentions: mention.alsoMentions,
});

export function registerTools(server: McpServer, client: RedditClient) {
  // ---- Registry -----------------------------------------------------------
  server.registerTool(
    'sgwellness_list_gyms',
    {
      title: 'List Singapore gyms',
      description:
        'List the Singapore gyms this server knows how to research, with the ' +
        'ids and aliases used by the other tools. Start here to resolve a ' +
        'gym name before asking for reviews. The registry is a curated seed ' +
        'list of identities only - it deliberately carries no prices, ' +
        'opening hours or outlet counts, because those change constantly.',
      inputSchema: {
        kind: z
          .enum(GYM_KINDS)
          .optional()
          .describe('Filter by market position'),
        status: z
          .enum(GYM_STATUSES)
          .optional()
          .describe('Filter by trading status'),
        search: z
          .string()
          .optional()
          .describe('Substring match against name, aliases and kind'),
      },
      annotations: READ_ONLY,
    },
    async ({ kind, status, search }) => {
      try {
        const gyms = listGyms({ kind, status, search });
        return ok({
          count: gyms.length,
          gyms,
          registryNote:
            'Curated seed list, not a complete directory of Singapore gyms. ' +
            'A gym missing here can still be researched with ' +
            'sgwellness_search_gym_discussions.',
          statusNote:
            'status "closed" means the operator is understood to have ceased ' +
            'trading. Verify before acting - never sign up based on this field.',
        });
      } catch (error) {
        return fail('listing gyms', error);
      }
    }
  );

  server.registerTool(
    'sgwellness_list_aspects',
    {
      title: 'List decision aspects',
      description:
        'List the decision dimensions this server tags comments against ' +
        '(price, contract, crowding, cleanliness and so on), with why each ' +
        'matters. Use it to pick a value for the aspect filter on ' +
        'sgwellness_get_gym_reviews, or to structure a recommendation.',
      inputSchema: {},
      annotations: { ...READ_ONLY, openWorldHint: false },
    },
    async () => {
      try {
        return ok({
          aspects: ASPECTS.map(({ key, label, whyItMatters }) => ({
            key,
            label,
            whyItMatters,
          })),
          note: HEURISTIC_NOTE,
        });
      } catch (error) {
        return fail('listing aspects', error);
      }
    }
  );

  // ---- Evidence for one gym ----------------------------------------------
  server.registerTool(
    'sgwellness_get_gym_reviews',
    {
      title: 'Get Reddit reviews for a gym',
      description:
        'Research what Redditors in Singapore say about one gym. Searches the ' +
        'Singapore subreddits, opens the busiest threads, and returns dated, ' +
        'permalinked comments tagged by decision aspect, plus a breakdown of ' +
        'how often each aspect comes up and how recent the evidence is. This ' +
        'is opinion, not fact - see the disclaimer in the response.',
      inputSchema: {
        gym: z
          .string()
          .describe(
            'Gym id, name or alias. Use sgwellness_list_gyms to find it.'
          ),
        aspect: z
          .enum(ASPECT_KEYS as [AspectKey, ...AspectKey[]])
          .optional()
          .describe(
            'Return only comments touching this decision aspect. See ' +
              'sgwellness_list_aspects for what each one covers.'
          ),
        ...miningInputs,
      },
      annotations: READ_ONLY,
    },
    async ({ gym, aspect, ...rest }) => {
      try {
        const entry = requireGym(gym);
        const options = resolveMineOptions(rest, Date.now());
        const result = await mineGym(client, entry, options);

        const filtered = aspect
          ? result.mentions.filter((mention) =>
              mention.aspects.includes(aspect)
            )
          : result.mentions;

        return ok({
          gym: entry,
          ...(entry.status === 'closed'
            ? {
                statusWarning:
                  `${entry.name} is recorded as no longer trading. Historic ` +
                  'comments below describe a gym that may no longer exist.',
              }
            : {}),
          summary: summarize(
            filtered,
            filtered.map((mention) => mention.postId)
          ),
          queriesRun: result.queriesRun,
          threads: result.threads.map((thread) => ({
            title: thread.title,
            subreddit: thread.subreddit,
            numComments: thread.numComments,
            createdUtc: thread.createdUtc,
            permalink: thread.permalink,
          })),
          mentions: filtered.map(presentMention),
          warnings: result.warnings,
          heuristicNote: HEURISTIC_NOTE,
          disclaimer: EVIDENCE_DISCLAIMER,
        });
      } catch (error) {
        return fail('getting gym reviews', error);
      }
    }
  );

  // ---- Comparison ---------------------------------------------------------
  server.registerTool(
    'sgwellness_compare_gyms',
    {
      title: 'Compare gyms on Reddit evidence',
      description:
        'Research two to four gyms and return their aspect breakdowns side by ' +
        'side, so a recommendation can be grounded in where the evidence ' +
        'actually differs. Returns fewer comments per gym than ' +
        'sgwellness_get_gym_reviews - follow up on whichever gym matters most.',
      inputSchema: {
        gyms: z
          .array(z.string())
          .min(2)
          .max(4)
          .describe('Two to four gym ids, names or aliases'),
        ...miningInputs,
      },
      annotations: READ_ONLY,
    },
    async ({ gyms, ...rest }) => {
      try {
        const entries = gyms.map((gym) => requireGym(gym));
        const options = resolveMineOptions(rest, Date.now());
        // Comparison is breadth-first: keep each gym cheap.
        const perGym: MineOptions = {
          ...options,
          maxThreads: Math.min(options.maxThreads, 5),
          maxMentions: Math.min(options.maxMentions, 30),
        };

        const results = [];
        for (const entry of entries) {
          const result = await mineGym(client, entry, perGym);
          results.push({
            gym: entry,
            summary: summarize(
              result.mentions,
              result.mentions.map((mention) => mention.postId)
            ),
            topMentions: result.mentions.slice(0, 8).map(presentMention),
            warnings: result.warnings,
          });
        }

        const thin = results
          .filter((result) => result.summary.totalMentions < 5)
          .map((result) => result.gym.name);

        return ok({
          comparison: results,
          comparabilityWarning:
            thin.length > 0
              ? `Thin evidence for: ${thin.join(', ')}. Fewer than 5 comments ` +
                'is not a basis for comparison - say so rather than ranking.'
              : null,
          guidance:
            'Compare like for like: an aspect with 2 mentions for one gym and ' +
            '30 for another is a difference in how much people talk, not in ' +
            'quality. Weigh recency, and prefer aspects the user actually ' +
            'cares about over an overall verdict.',
          heuristicNote: HEURISTIC_NOTE,
          disclaimer: EVIDENCE_DISCLAIMER,
        });
      } catch (error) {
        return fail('comparing gyms', error);
      }
    }
  );

  // ---- Open-ended search --------------------------------------------------
  server.registerTool(
    'sgwellness_search_gym_discussions',
    {
      title: 'Search Singapore fitness discussions',
      description:
        'Free-text search across the Singapore subreddits for gym and fitness ' +
        'discussion. Use it for questions the registry cannot answer: a gym ' +
        'not in the registry, a neighbourhood ("gym in Tampines"), or a topic ' +
        '("gym contract cancellation").',
      inputSchema: {
        query: z.string().describe('What to search for'),
        subreddits: z
          .array(z.string())
          .optional()
          .describe(`Defaults to ${DEFAULT_SUBREDDITS.join(', ')}`),
        timeframe: z
          .enum(['month', 'year', 'all'])
          .optional()
          .describe('Default "year"'),
        limit: z
          .number()
          .min(1)
          .max(50)
          .optional()
          .describe('Posts per subreddit (default: 15, max: 50)'),
      },
      annotations: READ_ONLY,
    },
    async ({ query, subreddits, timeframe, limit }) => {
      try {
        const targets = (
          subreddits?.length ? subreddits : DEFAULT_SUBREDDITS
        ).map(sanitizeSubreddit);
        const warnings: string[] = [];
        const posts = [];

        for (const subreddit of targets) {
          try {
            const listing = await client.get<RedditListing<RedditPost>>(
              `/r/${subreddit}/search`,
              {
                q: query,
                sort: 'relevance',
                t: timeframe ?? 'year',
                limit: limit ?? 15,
                restrict_sr: true,
                type: 'link',
              }
            );
            for (const post of extractPosts(listing)) {
              posts.push({
                ...post,
                // Uses the shared matcher, so this obeys the same word
                // boundaries and ambiguous-alias context rule as mining does.
                // A raw substring scan here reported "Pure" for every post
                // containing "pure".
                gymsMentioned: matchGyms(
                  `${post.title} ${post.body}`,
                  GYMS
                ).map((gym) => gym.id),
              });
            }
          } catch (error) {
            warnings.push(
              `r/${subreddit} failed: ` +
                `${error instanceof Error ? error.message : 'Unknown error'}`
            );
          }
        }

        return ok({
          query,
          subredditsSearched: targets,
          count: posts.length,
          posts,
          nextStep:
            'Use sgwellness_get_thread on a promising permalink to read the ' +
            'discussion in full before quoting it.',
          otherSubredditsYouCanPass: OPTIONAL_SUBREDDITS,
          warnings,
          disclaimer: EVIDENCE_DISCLAIMER,
        });
      } catch (error) {
        return fail('searching gym discussions', error);
      }
    }
  );

  // ---- Read one thread ----------------------------------------------------
  server.registerTool(
    'sgwellness_get_thread',
    {
      title: 'Read a Reddit thread in full',
      description:
        'Read one Reddit thread and its comments in full, so a quote can be ' +
        'checked in context before it is repeated to a user. Accepts a post ' +
        'id, a t3_ fullname, or any reddit.com permalink.',
      inputSchema: {
        post: z
          .string()
          .describe('Post id (1a2b3c), fullname (t3_1a2b3c), or a Reddit URL'),
        limit: z
          .number()
          .min(1)
          .max(300)
          .optional()
          .describe('Maximum comments (default: 80, max: 300)'),
        depth: z
          .number()
          .min(0)
          .max(8)
          .optional()
          .describe('Reply levels to walk (default: 4)'),
      },
      annotations: READ_ONLY,
    },
    async ({ post, limit, depth }) => {
      try {
        const postId = resolvePostId(post);
        const maxDepth = depth ?? 4;
        const maxComments = limit ?? 80;

        const [postListing, commentListing] = await client.get<
          [RedditListing<RedditPost>, RedditListing<RedditComment>]
        >(`/comments/${postId}`, {
          sort: 'top',
          limit: maxComments,
          depth: maxDepth,
        });

        const head = postListing?.data?.children?.[0]?.data;
        const comments = flattenComments(commentListing, maxDepth);

        return ok({
          post: head ? normalizePost(head) : null,
          commentCount: Math.min(comments.length, maxComments),
          truncated: comments.length > maxComments,
          comments: comments.slice(0, maxComments),
          disclaimer: EVIDENCE_DISCLAIMER,
        });
      } catch (error) {
        return fail('reading thread', error);
      }
    }
  );
}
