// Raw Reddit API wrapper types
export type RedditListing<T> = {
  kind: string;
  data: {
    after: string | null;
    before: string | null;
    dist?: number;
    children: { kind: string; data: T }[];
  };
};

export type RedditPost = {
  id: string;
  name: string;
  title: string;
  selftext: string;
  subreddit: string;
  subreddit_name_prefixed: string;
  author: string;
  score: number;
  upvote_ratio?: number;
  num_comments: number;
  created_utc: number;
  permalink: string;
  url: string;
  over_18: boolean;
  is_self: boolean;
  stickied: boolean;
  link_flair_text?: string | null;
};

export type RedditComment = {
  id: string;
  name: string;
  body: string;
  author: string;
  score: number;
  created_utc: number;
  permalink: string;
  subreddit: string;
  parent_id: string;
  link_id: string;
  depth?: number;
  stickied?: boolean;
  distinguished?: string | null;
  // Reddit sends '' instead of a listing when a comment has no replies.
  replies?: RedditListing<RedditComment> | '';
};

export type RedditSubreddit = {
  display_name: string;
  display_name_prefixed: string;
  title: string;
  public_description: string;
  description?: string;
  subscribers: number;
  active_user_count?: number;
  created_utc: number;
  over18: boolean;
  url: string;
  subreddit_type: string;
};

// Normalized shapes returned by the MCP tools
export type NormalizedPost = {
  id: string;
  title: string;
  body: string;
  subreddit: string;
  author: string;
  score: number;
  numComments: number;
  createdUtc: string;
  permalink: string;
  url: string;
  flair?: string | null;
  nsfw: boolean;
};

export type NormalizedComment = {
  id: string;
  body: string;
  author: string;
  score: number;
  createdUtc: string;
  permalink: string;
  subreddit: string;
  depth: number;
};
