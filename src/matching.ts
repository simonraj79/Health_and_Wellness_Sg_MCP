import { GymEntry } from './gyms.types.js';
import { cueRegex, matchesCue, normalizeText } from './text.js';

/**
 * Words that establish a comment is talking about a gym at all.
 *
 * Several Singapore gym brands are ordinary English words or overloaded
 * initialisms ("Pure", "True", "Impact", "Gravity", "AF", "FF", "GB", "VA").
 * Matching those on the bare token would tag half of Reddit, so an alias
 * flagged ambiguous only counts when one of these cues appears nearby. That is
 * the difference between usable evidence and noise.
 */
const GYM_CONTEXT_CUES = [
  'gym',
  'fitness',
  'membership',
  'member',
  'sign up',
  'signup',
  'contract',
  'trainer',
  'workout',
  'working out',
  'train',
  'training',
  'weights',
  'lifting',
  'squat',
  'deadlift',
  'bench',
  'treadmill',
  'cardio',
  'class',
  'studio',
  'branch',
  'outlet',
  'locker',
  'shower',
  'sauna',
  'yoga',
  'pilates',
  'spin',
  'bjj',
  'muay thai',
  'boxing',
  'mma',
];

/** How close a context cue must be to an ambiguous alias, in characters. */
const CONTEXT_WINDOW = 140;

function hasNearbyContext(haystack: string, index: number): boolean {
  const window = haystack.slice(
    Math.max(0, index - CONTEXT_WINDOW),
    index + CONTEXT_WINDOW
  );
  return GYM_CONTEXT_CUES.some((cue) => matchesCue(window, cue));
}

export type AliasHit = {
  alias: string;
  ambiguous: boolean;
};

/**
 * Find which of a gym's aliases appear in some free text.
 *
 * Unambiguous aliases match on a word boundary alone. Ambiguous ones
 * additionally require gym vocabulary within CONTEXT_WINDOW characters.
 */
export function findAliasHits(text: string, gym: GymEntry): AliasHit[] {
  const haystack = normalizeText(text);
  const hits: AliasHit[] = [];
  const ambiguous = new Set(
    (gym.ambiguousAliases ?? []).map((alias) => normalizeText(alias))
  );

  // ambiguousAliases are additive, not a subset of aliases: a term like "Pure"
  // or "AF" is listed only there, so it is matchable when gym context is
  // nearby but never searched for. Deduped so an alias declared in both places
  // is not reported twice.
  const seen = new Set<string>();
  const candidates = [
    gym.name,
    ...gym.aliases,
    ...(gym.ambiguousAliases ?? []),
  ].filter((alias) => {
    const key = normalizeText(alias);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  for (const alias of candidates) {
    const needsContext = ambiguous.has(normalizeText(alias));
    // A fresh regex per alias: cueRegex caches, and these are not global, so
    // there is no lastIndex state to reset between calls.
    const match = cueRegex(alias).exec(haystack);
    if (!match) continue;

    if (!needsContext || hasNearbyContext(haystack, match.index)) {
      hits.push({ alias, ambiguous: needsContext });
    }
  }

  return hits;
}

/** Every registry gym mentioned in a piece of text. */
export function matchGyms(text: string, gyms: GymEntry[]): GymEntry[] {
  return gyms.filter((gym) => findAliasHits(text, gym).length > 0);
}

export function mentionsGym(text: string, gym: GymEntry): boolean {
  return findAliasHits(text, gym).length > 0;
}

/**
 * Search queries that will surface discussion of a gym.
 *
 * Ambiguous aliases are deliberately excluded. Reddit's search has no notion
 * of our context window - and is OR-by-default across terms - so querying the
 * bare word "Pure" or "True" would return mostly irrelevant threads and burn
 * the request budget for nothing.
 */
export function searchQueriesFor(gym: GymEntry): string[] {
  const ambiguous = new Set(
    (gym.ambiguousAliases ?? []).map((alias) => normalizeText(alias))
  );
  const safe = [gym.name, ...gym.aliases].filter(
    (alias) => !ambiguous.has(normalizeText(alias)) && alias.length >= 4
  );

  // Dedupe case-insensitively: "GoFit" and "gofit" are one query to Reddit.
  const seen = new Set<string>();
  const unique = safe.filter((alias) => {
    const key = normalizeText(alias);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return unique.length > 0 ? unique : [gym.name];
}
