# Health and Wellness SG MCP

An MCP (Model Context Protocol) server that researches **Singapore gyms** using
what real people say about them on Reddit, so an AI agent can help someone
choose a gym with evidence instead of marketing copy.

Gyms first. The structure is built so other wellness categories can follow
without changing the tool surface.

## What problem this solves

Searching "best gym in Singapore" returns affiliate listicles and operator
content marketing. The useful information — which branch is unusable at 7pm,
who hard-sells personal training, what actually happens when you try to cancel —
lives in Reddit comments that are tedious to find and easy to over-trust.

This server does the finding, and is deliberately careful about the trusting:

- **Facts and opinions are kept apart.** The built-in registry stores gym
  *identity* only. Every evaluative claim comes from a dated, permalinked
  comment fetched at query time.
- **Every opinion response is dated.** Each comment carries `ageMonths`, so a
  three-year-old complaint about a gym that has since been renovated can be
  discounted rather than repeated.
- **Nothing is scored.** There are no stars and no rankings, because anonymous
  self-selected comments do not support them.

## Available Tools

All six tools are read-only.

| Tool | Use it for |
| --- | --- |
| `sgwellness_list_gyms` | Resolve a name the user typed into a registry id; filter by kind or trading status |
| `sgwellness_list_aspects` | The decision dimensions comments are tagged against, and why each matters |
| `sgwellness_get_gym_reviews` | Dated, permalinked, aspect-tagged comments about one gym, plus a breakdown |
| `sgwellness_compare_gyms` | Two to four gyms side by side, with a warning when the evidence is too thin to compare |
| `sgwellness_search_gym_discussions` | Anything outside the registry: a neighbourhood, a small independent gym, a contract question |
| `sgwellness_get_thread` | Read one thread in full to check a quote in context before repeating it |

### Decision aspects

Comments are tagged against thirteen dimensions drawn from what Singaporeans
actually argue about: `price_value`, `contract_lock_in`, `cancellation_refunds`,
`hard_sell_pt_upsell`, `operator_stability_closure`,
`membership_transfer_freeze`, `crowding_peak_hours`, `equipment_quality`,
`cleanliness_hygiene`, `aircon_ventilation`, `showers_lockers`, `location_mrt`,
`classes`.

`aircon_ventilation` is not a joke entry — in Singapore it decides whether a gym
is usable.

## Installation

```bash
npm install
```

## Configuration

Reddit credentials are optional but effectively required in practice. Without
them the server falls back to Reddit's public JSON endpoints, which Reddit
throttles hard and **commonly blocks outright with HTTP 403 from cloud and
datacenter IPs** — which is most hosting environments.

Create an app at <https://www.reddit.com/prefs/apps> (type: `script`).

| Config key | Purpose |
| --- | --- |
| `redditClientId` | App client id |
| `redditClientSecret` | App client secret |
| `redditUsername` | Optional — switches to the `password` grant |
| `redditPassword` | Optional — paired with `redditUsername` |
| `userAgent` | Reddit's required format, e.g. `mcp:health-and-wellness-sg-mcp:1.0.0 (by /u/yourname)` |
| `requestsPerMinute` | Client-side budget (default: 60 authenticated, 10 anonymous) |

Smithery supplies these through `configSchema`. For local development the
equivalent environment variables work too — copy `.env.example` to `.env`.

**This is a public repository.** `.env` and every other credential path is
gitignored. Never commit real keys; pass them through your MCP client's config.

## Development

```bash
npm run dev            # tsx src/index.ts
npx @smithery/cli dev  # Smithery MCP development server
npm test               # boots the server over an in-memory transport
npm run typecheck
npm run lint
```

## Build

```bash
npx @smithery/cli build
```

## Usage Examples

### Research one gym

```javascript
sgwellness_get_gym_reviews({
  gym: 'anytime-fitness',
  aspect: 'contract_lock_in',
  timeframe: 'all',
});
```

### Compare a shortlist

```javascript
sgwellness_compare_gyms({
  gyms: ['activesg', 'anytime-fitness', 'fitness-first'],
});
```

### Ask something the registry cannot answer

```javascript
sgwellness_search_gym_discussions({
  query: 'gym near Tampines with squat racks',
});
```

## How the evidence is built

1. **Search** the Singapore subreddits (`r/singapore`, `r/askSingapore`,
   `r/singaporefi` by default) for the gym's unambiguous aliases.
2. **Rank** the resulting threads, putting those that actually name the gym
   ahead of generic hits — Reddit's search is OR-by-default, so a query for
   "Anytime Fitness" also returns threads that merely say "fitness".
3. **Open** the busiest threads and keep comments that either name the gym
   (`attribution: "direct"`) or sit under a post clearly about it
   (`attribution: "thread"`).
4. **Tag** each comment by decision aspect and rough polarity, and stamp its age.

### Brand matching

The hard part is that several Singapore gym brands are ordinary English words or
overloaded initialisms — Pure, True, Impact, Gravity, AF, FF, VA, GB, and `JFC`,
which on Reddit is far more often an expletive than a Muay Thai gym.

Matching is therefore boundary-anchored rather than substring-based, and those
terms are declared **ambiguous**: they only count as a mention when gym
vocabulary appears within ~140 characters, and they are never used as a Reddit
search query. Without this, `"bar"` matches *barbell* and `"case"` matches
*because*.

## Limits you should know about

- **It is opinion.** Anonymous, self-selected, and skewed toward complaints.
- **Comments describe one branch at one moment.** Cleanliness and crowding vary
  hugely between outlets of the same chain, and franchise chains vary in
  contract terms too.
- **`timeframe` filters thread age, not comment age.** That is Reddit's
  behaviour, not a bug. A long-running megathread posted years ago still
  collects fresh comments but is hidden by `"year"` — widen to `"all"` when
  results look thin.
- **Polarity and aspect tags are keyword heuristics.** Sarcasm, comparisons and
  conditionals get mis-tagged. Read the verbatim body.
- **The registry is a curated seed list, not a directory.** Inclusion is not
  endorsement, and a real gym may be missing.
- **No medical or training advice.** The server says so in its instructions.

Prices, opening hours and facilities must always be confirmed with the operator.

## Contributing to the registry

Add gyms to `src/gyms.data.ts`. Two rules:

1. **Identity only.** No prices, hours, outlet counts or quality judgements.
2. **Declare collision-prone aliases.** Any alias that is an ordinary English
   word or a bare letter initialism goes in `ambiguousAliases`. `npm test`
   enforces this and will fail on an undeclared short alias.

## License

MIT
