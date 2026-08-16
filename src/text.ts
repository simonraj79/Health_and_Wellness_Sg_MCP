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

const wordCache = new Map<string, RegExp>();

/**
 * Exact whole-word match with NO suffix tolerance.
 *
 * cueRegex allows a trailing s/es/ed/ing, which is right for topic cues but
 * wrong for short function words: with it, the negator "not" also matches
 * "notes", so "he notes the gym is clean" reads as negated.
 */
export function matchesWord(haystack: string, word: string): boolean {
  let compiled = wordCache.get(word);
  if (!compiled) {
    compiled = new RegExp(`(?<!${WORD})${escapeRegex(word)}(?!${WORD})`, 'iu');
    wordCache.set(word, compiled);
  }
  return compiled.test(haystack);
}

/** Indexes of every whole-phrase occurrence of `cue`. */
export function allIndexesOfCue(haystack: string, cue: string): number[] {
  // A fresh global regex per call: the cached cueRegex is deliberately
  // non-global, and adding /g to it would leak lastIndex state into
  // matchesCue and indexOfCue.
  const scanner = new RegExp(cueRegex(cue).source, 'giu');
  const indexes: number[] = [];
  let match: RegExpExecArray | null;

  while ((match = scanner.exec(haystack)) !== null) {
    indexes.push(match.index);
    // Zero-length matches cannot happen for our cues, but guard anyway so a
    // future cue change cannot spin here forever.
    if (match[0].length === 0) scanner.lastIndex += 1;
  }
  return indexes;
}

/**
 * Slice `haystack` without cutting through a word.
 *
 * Both the negation window and the gym-context window take a fixed-width slice
 * around a match. A raw slice can land mid-word, and because the boundary
 * assertions are relative to the fragment, the leftover stub can then satisfy
 * a match it should not - e.g. a window ending inside "cannot" leaves "can",
 * or one starting inside "another" leaves "not".
 */
export function sliceOnWordBoundary(
  haystack: string,
  start: number,
  end: number
): string {
  const isWord = (index: number) => {
    const char = haystack[index];
    return char !== undefined && /[\p{L}\p{N}]/u.test(char);
  };

  let from = Math.max(0, start);
  let to = Math.min(haystack.length, end);

  // Walk the start forward out of any word it landed inside.
  while (from > 0 && isWord(from - 1) && isWord(from)) from += 1;
  // Walk the end backward out of any word it landed inside.
  while (to < haystack.length && isWord(to - 1) && isWord(to)) to -= 1;

  return from < to ? haystack.slice(from, to) : '';
}
