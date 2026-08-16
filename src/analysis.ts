import { ASPECTS } from './aspects.data.js';
import { AspectKey, GymEntry, GymMention, Polarity } from './gyms.types.js';
import {
  indexOfCue,
  matchesCue,
  matchesWord,
  normalizeText,
  sliceOnWordBoundary,
} from './text.js';

const POSITIVE_CUES = [
  'love it',
  'great',
  'good',
  'best',
  'excellent',
  'clean',
  'spotless',
  'spacious',
  'worth it',
  'value for money',
  'recommend',
  'friendly',
  'helpful',
  'happy with',
  'no complaints',
  'shiok',
  'solid',
  'well maintained',
  'never had an issue',
  'cheap and good',
];

const NEGATIVE_CUES = [
  'avoid',
  'terrible',
  'awful',
  'worst',
  'dirty',
  'filthy',
  'disgusting',
  'smelly',
  'crowded',
  'packed',
  'cramped',
  'rude',
  'pushy',
  'hard sell',
  'scam',
  'rip off',
  'ripoff',
  'overpriced',
  'not worth',
  'waste of money',
  'regret',
  'no refund',
  'broken',
  'out of order',
  'run down',
  'sian',
  'jialat',
  'buay tahan',
  'disappointed',
  'never going back',
  'stay away',
];

/**
 * Negators that flip a following cue, e.g. "not clean", "don't recommend".
 *
 * The contraction family matters more than it looks: "I don't recommend this
 * place" is one of the most common shapes a negative gym review takes, and
 * without these it scored as positive.
 */
const NEGATORS = [
  'not',
  'never',
  'no',
  'hardly',
  "isn't",
  "wasn't",
  "aren't",
  "don't",
  "doesn't",
  "didn't",
  "can't",
  'cannot',
  "won't",
  "wouldn't",
  "couldn't",
  "shouldn't",
];

/**
 * How many characters before a cue we look for a negator.
 *
 * Wide enough to span the common hedged forms ("wouldn't say it is worth it"),
 * deliberately not much wider: the further a negator sits from a cue, the more
 * often it belongs to a different clause and flipping is wrong. Negation
 * beyond this distance is missed, which is part of why polarity is labelled a
 * triage heuristic rather than a rating.
 */
const NEGATION_WINDOW = 24;

const isNegated = (haystack: string, index: number): boolean => {
  const before = sliceOnWordBoundary(haystack, index - NEGATION_WINDOW, index);
  // matchesWord, not matchesCue: cueRegex tolerates a trailing s/es/ed/ing,
  // which would let the negator "not" match the word "notes".
  return NEGATORS.some((negator) => matchesWord(before, negator));
};

/**
 * Tally sentiment cues, letting negation flip a cue's side rather than merely
 * cancel it. "not clean" is negative evidence, not the absence of evidence.
 */
const tallyCues = (
  haystack: string
): { positive: number; negative: number } => {
  let positive = 0;
  let negative = 0;

  for (const cue of POSITIVE_CUES) {
    const index = indexOfCue(haystack, cue);
    if (index === -1) continue;
    if (isNegated(haystack, index)) negative += 1;
    else positive += 1;
  }
  for (const cue of NEGATIVE_CUES) {
    const index = indexOfCue(haystack, cue);
    if (index === -1) continue;
    if (isNegated(haystack, index)) positive += 1;
    else negative += 1;
  }

  return { positive, negative };
};

/**
 * Crude polarity read of a comment.
 *
 * Triage only, and every tool that returns it says so. Reddit comments are
 * sarcastic, conditional and comparative far more often than a lexicon can
 * model, so the verbatim body always travels with it. Never a rating.
 */
export function detectPolarity(body: string): Polarity {
  const haystack = normalizeText(body);
  const { positive, negative } = tallyCues(haystack);

  if (positive > 0 && negative > 0) return 'mixed';
  if (positive > 0) return 'positive';
  if (negative > 0) return 'negative';
  return 'unclear';
}

/**
 * Which decision dimensions a comment actually speaks to.
 *
 * `gym` matters for fairness, not just precision. The operator-stability cues
 * include the names of chains people invoke as cautionary tales ("california
 * fitness", "true fitness"). Without this guard, every comment that merely
 * names one of those gyms gets tagged as a closure risk *for that gym* - which
 * would have this server implying a trading business is failing. A brand cue
 * never tags the brand it names; it still tags a comment about someone else.
 */
export function tagAspects(body: string, gym?: GymEntry): AspectKey[] {
  const haystack = normalizeText(body);
  const ownTerms = gym
    ? new Set(
        [gym.name, ...gym.aliases, ...(gym.ambiguousAliases ?? [])].map(
          (term) => normalizeText(term)
        )
      )
    : new Set<string>();

  return ASPECTS.filter((aspect) =>
    aspect.cues.some(
      (cue) => !ownTerms.has(normalizeText(cue)) && matchesCue(haystack, cue)
    )
  ).map((aspect) => aspect.key);
}

export function ageInMonths(createdUtcIso: string, now: number): number {
  const created = Date.parse(createdUtcIso);
  if (!Number.isFinite(created)) return -1;
  return Math.max(
    0,
    Math.round((now - created) / (1000 * 60 * 60 * 24 * 30.44))
  );
}

export type AspectBreakdown = {
  aspect: AspectKey;
  label: string;
  mentions: number;
  positive: number;
  negative: number;
  mixed: number;
  unclear: number;
};

export type MentionSummary = {
  totalMentions: number;
  distinctThreads: number;
  polarity: Record<Polarity, number>;
  byAspect: AspectBreakdown[];
  recency: {
    last6Months: number;
    last12Months: number;
    olderThan24Months: number;
    newestMonthsAgo: number | null;
    oldestMonthsAgo: number | null;
  };
};

export function summarize(
  mentions: GymMention[],
  threadIds: string[]
): MentionSummary {
  const polarity: Record<Polarity, number> = {
    positive: 0,
    negative: 0,
    mixed: 0,
    unclear: 0,
  };
  for (const mention of mentions) polarity[mention.polarity] += 1;

  const byAspect: AspectBreakdown[] = ASPECTS.map((aspect) => {
    const hits = mentions.filter((mention) =>
      mention.aspects.includes(aspect.key)
    );
    return {
      aspect: aspect.key,
      label: aspect.label,
      mentions: hits.length,
      positive: hits.filter((hit) => hit.polarity === 'positive').length,
      negative: hits.filter((hit) => hit.polarity === 'negative').length,
      mixed: hits.filter((hit) => hit.polarity === 'mixed').length,
      unclear: hits.filter((hit) => hit.polarity === 'unclear').length,
    };
  })
    .filter((breakdown) => breakdown.mentions > 0)
    .sort((a, b) => b.mentions - a.mentions);

  const ages = mentions
    .map((mention) => mention.ageMonths)
    .filter((age) => age >= 0);

  return {
    totalMentions: mentions.length,
    distinctThreads: new Set(threadIds).size,
    polarity,
    byAspect,
    recency: {
      last6Months: ages.filter((age) => age <= 6).length,
      last12Months: ages.filter((age) => age <= 12).length,
      olderThan24Months: ages.filter((age) => age > 24).length,
      newestMonthsAgo: ages.length ? Math.min(...ages) : null,
      oldestMonthsAgo: ages.length ? Math.max(...ages) : null,
    },
  };
}
