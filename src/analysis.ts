import { ASPECTS } from './aspects.data.js';
import { AspectKey, GymMention, Polarity } from './gyms.types.js';
import { indexOfCue, matchesCue, normalizeText } from './text.js';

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

/** Negators that flip a following cue, e.g. "not clean", "never worth it". */
const NEGATORS = ['not', 'never', 'no', "isn't", "wasn't", "aren't", 'hardly'];

/** How many characters before a cue we look for a negator. */
const NEGATION_WINDOW = 18;

const isNegated = (haystack: string, index: number): boolean => {
  const before = haystack.slice(Math.max(0, index - NEGATION_WINDOW), index);
  return NEGATORS.some((negator) => matchesCue(before, negator));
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

/** Which decision dimensions a comment actually speaks to. */
export function tagAspects(body: string): AspectKey[] {
  const haystack = normalizeText(body);
  return ASPECTS.filter((aspect) =>
    aspect.cues.some((cue) => matchesCue(haystack, cue))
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
