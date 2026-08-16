/**
 * Text normalisation and boundary-aware phrase matching.
 *
 * Everything that decides "does this comment talk about X" goes through here,
 * so the rules stay in one place. The important one: matching is NOT raw
 * substring containment. As a bare substring "bar" fires on "barbell", "case"
 * on "because" and "ns" on "answers", which quietly fills the evidence with
 * comments that say nothing about the thing being researched.
 */

/** Characters treated as "inside a word" when asserting boundaries. */
const WORD = '[\\p{L}\\p{N}]';

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Fold the variations Reddit markdown introduces so cues can be written once:
 * curly apostrophes and quotes, non-breaking spaces, and runs of whitespace.
 * Inline and fenced code is stripped - a cue inside a code block is not a
 * person talking.
 */
export function normalizeText(input: string): string {
  return input
    .normalize('NFKC')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‐-―]/g, '-')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
}

const cache = new Map<string, RegExp>();

/**
 * Compile a cue into a boundary-anchored pattern.
 *
 * - Internal whitespace matches whitespace, hyphen or underscore, so
 *   "hard sell" also catches "hard-sell".
 * - An optional plural/verb suffix is allowed, so "12 month" catches
 *   "12 months" and "cancel" catches "cancelled" without matching "cancer".
 */
export function cueRegex(cue: string): RegExp {
  const cached = cache.get(cue);
  if (cached) return cached;

  const body = cue
    .trim()
    .split(/\s+/)
    .map((token) => escapeRegex(token))
    .join('[\\s\\-_]{1,3}');

  const compiled = new RegExp(
    `(?<!${WORD})${body}(?:s|es|ed|ing)?(?!${WORD})`,
    'iu'
  );
  cache.set(cue, compiled);
  return compiled;
}

/** True when `cue` appears in already-normalised `haystack` as a whole phrase. */
export function matchesCue(haystack: string, cue: string): boolean {
  return cueRegex(cue).test(haystack);
}

/** Index of the first whole-phrase occurrence, or -1. */
export function indexOfCue(haystack: string, cue: string): number {
  const match = cueRegex(cue).exec(haystack);
  return match ? match.index : -1;
}
