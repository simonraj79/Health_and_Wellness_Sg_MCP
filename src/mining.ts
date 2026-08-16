import { ageInMonths, detectPolarity, tagAspects } from './analysis.js';
import { matchGyms, mentionsGym, searchQueriesFor } from './matching.js';
import { RedditClient } from './reddit.client.js';
import {
  extractPosts,
  flattenComments,
  sanitizeSubreddit,
} from './reddit.reader.js';
import {
  NormalizedPost,
  RedditComment,
  RedditListing,
  RedditPost,
} from './reddit.types.js';
import { GymEntry, GymMention } from './gyms.types.js';
import { GYMS } from './gyms.data.js';

/** Bound the fan-out so one tool call cannot exhaust the request budget. */
const MAX_SEARCHES = 10;
const POSTS_PER_SEARCH = 25;

export type Timeframe = 'month' | 'year' | 'all';

export type MineOptions = {
  subreddits: string[];
  /**
   * Reddit's `t` parameter filters by POST age, not comment age. A long-lived
   * "best gym in SG" megathread posted four years ago is invisible to
   * `t=year` even though it collects fresh comments weekly. Per-comment
   * recency is reported separately via ageMonths, so widening this to "all"
   * costs relevance, not accuracy.
   */
  timeframe: Timeframe;
  maxThreads: number;
  maxMentions: number;
  minScore: number;
  minLength: number;
  /** Injected so age calculations are deterministic in tests. */
  now: number;
};

/**
 * Where a mention's attribution comes from.
 *
 * `direct`  - the comment itself names the gym, so it is about that gym.
 * `thread`  - the comment does not name it, but the post it sits under does.
 *             Usually right, occasionally wrong when a thread compares gyms,
 *             which is why it is labelled rather than hidden.
 */
export type Attribution = 'direct' | 'thread';

export type MinedMention = GymMention & {
  attribution: Attribution;
  postId: string;
  /** Other registry gyms named in the same comment - a comparison signal. */
  alsoMentions: string[];
};

export type MineResult = {
  mentions: MinedMention[];
  threads: NormalizedPost[];
  queriesRun: string[];
  warnings: string[];
};

/**
 * Gather Reddit comments that speak to one gym.
 *
 * Strategy: search the configured subreddits for the gym's unambiguous
 * aliases, open the resulting threads, then keep comments that either name the
 * gym themselves or sit under a post that clearly is about it.
 */
export async function mineGym(
  client: RedditClient,
  gym: GymEntry,
  options: MineOptions
): Promise<MineResult> {
  const warnings: string[] = [];
  const subreddits = options.subreddits.map(sanitizeSubreddit);
  const queries = searchQueriesFor(gym);

  const plan = queries.flatMap((query) =>
    subreddits.map((subreddit) => ({ query, subreddit }))
  );
  const searches = plan.slice(0, MAX_SEARCHES);
  if (plan.length > searches.length) {
    warnings.push(
      `Planned ${plan.length} searches but ran ${searches.length} to stay ` +
        'inside the rate limit. Narrow the subreddits list for fuller coverage.'
    );
  }

  // Stage 1: candidate threads, deduped across every search.
  const candidates = new Map<string, NormalizedPost>();
  for (const { query, subreddit } of searches) {
    try {
      const listing = await client.get<RedditListing<RedditPost>>(
        `/r/${subreddit}/search`,
        {
          q: query,
          sort: 'relevance',
          t: options.timeframe,
          limit: POSTS_PER_SEARCH,
          restrict_sr: true,
          type: 'link',
        }
      );
      for (const post of extractPosts(listing)) {
        if (!candidates.has(post.id)) candidates.set(post.id, post);
      }
    } catch (error) {
      warnings.push(
        `Search "${query}" in r/${subreddit} failed: ` +
          `${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  // Reddit search is OR-by-default across terms, so a query for "Anytime
  // Fitness" also returns threads that merely say "fitness". Rank the threads
  // that actually name this gym first, then fall back to the busiest general
  // threads, where the gym is often named only down in the comments.
  const threads = [...candidates.values()]
    .map((post) => ({
      post,
      aboutGym: mentionsGym(`${post.title} ${post.body}`, gym),
    }))
    .sort((a, b) =>
      a.aboutGym === b.aboutGym
        ? b.post.numComments - a.post.numComments
        : Number(b.aboutGym) - Number(a.aboutGym)
    )
    .slice(0, options.maxThreads);

  // Stage 2: open each thread and keep what is attributable to this gym.
  const mentions: MinedMention[] = [];
  const covered: NormalizedPost[] = [];

  for (const { post, aboutGym: threadIsAboutGym } of threads) {
    if (mentions.length >= options.maxMentions) break;
    let kept = 0;

    try {
      const [, commentListing] = await client.get<
        [RedditListing<RedditPost>, RedditListing<RedditComment>]
      >(`/comments/${post.id}`, { sort: 'top', limit: 100, depth: 3 });

      for (const comment of flattenComments(commentListing, 3)) {
        if (mentions.length >= options.maxMentions) break;
        if (
          comment.score < options.minScore ||
          comment.body.trim().length < options.minLength
        ) {
          continue;
        }

        const direct = mentionsGym(comment.body, gym);
        if (!direct && !threadIsAboutGym) continue;

        const alsoMentions = matchGyms(comment.body, GYMS)
          .filter((other) => other.id !== gym.id)
          .map((other) => other.id);

        mentions.push({
          gymId: gym.id,
          gymName: gym.name,
          body: comment.body,
          author: comment.author,
          score: comment.score,
          createdUtc: comment.createdUtc,
          ageMonths: ageInMonths(comment.createdUtc, options.now),
          permalink: comment.permalink,
          subreddit: comment.subreddit,
          postTitle: post.title,
          postId: post.id,
          aspects: tagAspects(comment.body, gym),
          polarity: detectPolarity(comment.body),
          attribution: direct ? 'direct' : 'thread',
          alsoMentions,
        });
        kept += 1;
      }
    } catch (error) {
      warnings.push(
        `Thread ${post.id} failed: ` +
          `${error instanceof Error ? error.message : 'Unknown error'}`
      );
      continue;
    }

    if (kept > 0) covered.push(post);
  }

  if (mentions.length === 0) {
    warnings.push(
      `No Reddit comments about ${gym.name} cleared the filters. Try ` +
        'timeframe "all", lower minScore/minLength, or widen subreddits. ' +
        'Absence of discussion is not evidence about the gym.'
    );
  }

  return {
    mentions,
    threads: covered,
    queriesRun: searches.map(
      ({ query, subreddit }) => `${query} (r/${subreddit})`
    ),
    warnings,
  };
}
