import {
  NormalizedComment,
  NormalizedPost,
  RedditComment,
  RedditListing,
  RedditPost,
} from './reddit.types.js';

// Bodies Reddit tombstones, plus the bots that dominate every thread.
const TOMBSTONES = new Set(['[deleted]', '[removed]', '']);
const BOT_AUTHORS = new Set(['automoderator', '[deleted]']);

const toIso = (createdUtc: number) => new Date(createdUtc * 1000).toISOString();

/** Reddit path segments are user-controlled, so keep them to safe charsets. */
export function sanitizeSubreddit(name: string): string {
  const cleaned = name.trim().replace(/^\/?r\//i, '');
  if (!/^[A-Za-z0-9_]{2,50}$/.test(cleaned)) {
    throw new Error(`"${name}" is not a valid subreddit name`);
  }
  return cleaned;
}

export function sanitizeUsername(name: string): string {
  const cleaned = name.trim().replace(/^\/?u(?:ser)?\//i, '');
  if (!/^[A-Za-z0-9_-]{2,30}$/.test(cleaned)) {
    throw new Error(`"${name}" is not a valid Reddit username`);
  }
  return cleaned;
}

/** Accepts a bare id, a t3_ fullname, a permalink, or a full Reddit URL. */
export function resolvePostId(input: string): string {
  const trimmed = input.trim();
  const fromUrl = trimmed.match(/\/comments\/([a-z0-9]+)/i);
  const candidate =
    fromUrl?.[1] ?? trimmed.replace(/^t3_/, '').replace(/^\/+|\/+$/g, '');

  if (!/^[a-z0-9]{4,12}$/i.test(candidate)) {
    throw new Error(
      `Could not read a post id out of "${input}". Pass an id (1a2b3c), a ` +
        'fullname (t3_1a2b3c), or a reddit.com/r/.../comments/... link.'
    );
  }
  return candidate;
}

export function normalizePost(post: RedditPost): NormalizedPost {
  return {
    id: post.id,
    title: post.title,
    body: post.selftext ?? '',
    subreddit: post.subreddit,
    author: post.author,
    score: post.score,
    numComments: post.num_comments,
    createdUtc: toIso(post.created_utc),
    permalink: `https://www.reddit.com${post.permalink}`,
    url: post.url,
    flair: post.link_flair_text ?? null,
    nsfw: post.over_18,
  };
}

export function normalizeComment(
  comment: RedditComment,
  depth: number
): NormalizedComment {
  return {
    id: comment.id,
    body: comment.body,
    author: comment.author,
    score: comment.score,
    createdUtc: toIso(comment.created_utc),
    permalink: `https://www.reddit.com${comment.permalink}`,
    subreddit: comment.subreddit,
    depth,
  };
}

export function extractPosts(
  listing: RedditListing<RedditPost>
): NormalizedPost[] {
  return (listing?.data?.children ?? [])
    .filter((child) => child.kind === 't3' && child.data)
    .map((child) => normalizePost(child.data));
}

/**
 * Walk a nested comment listing into a flat, depth-annotated array. Reddit
 * truncates deep threads with `kind: 'more'` stubs, which we drop rather than
 * spending a request each to expand.
 */
export function flattenComments(
  listing: RedditListing<RedditComment> | '' | undefined,
  maxDepth: number,
  depth = 0,
  accumulator: NormalizedComment[] = []
): NormalizedComment[] {
  if (!listing || typeof listing === 'string' || depth > maxDepth) {
    return accumulator;
  }

  for (const child of listing.data?.children ?? []) {
    if (child.kind !== 't1' || !child.data) continue;

    const comment = child.data;
    if (
      !TOMBSTONES.has(comment.body?.trim()) &&
      !BOT_AUTHORS.has(comment.author?.toLowerCase()) &&
      !comment.stickied
    ) {
      accumulator.push(normalizeComment(comment, depth));
    }

    flattenComments(comment.replies, maxDepth, depth + 1, accumulator);
  }

  return accumulator;
}
