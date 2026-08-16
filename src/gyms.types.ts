/** How a gym is positioned in the Singapore market. */
export type GymKind =
  | 'public'
  | 'budget-chain'
  | 'premium-chain'
  | 'boutique'
  | 'martial-arts'
  | 'powerlifting'
  | 'ladies-only'
  | 'membership-club'
  | 'independent';

/**
 * Trading status. `closed` matters enormously here: a Singapore gym chain
 * collapsing mid-contract is a real and recent consumer harm, so a closed
 * brand must never be silently presented as an option.
 */
export type GymStatus = 'operating' | 'closed' | 'unknown';

/**
 * A registry entry is an IDENTITY record, not a claims record.
 *
 * It deliberately carries no prices, opening hours or outlet counts. Those
 * change constantly and asserting them would be inventing facts about real
 * businesses. Everything evaluative comes from dated, cited Reddit discussion
 * at query time instead.
 */
export type GymEntry = {
  /** Stable slug used as the tool-facing identifier. */
  id: string;
  name: string;
  /** Strings a Redditor might actually type when referring to this gym. */
  aliases: string[];
  /**
   * Aliases that are also ordinary English words or overloaded abbreviations.
   * These only count as a mention when gym vocabulary appears nearby, and are
   * never used as standalone Reddit search queries.
   */
  ambiguousAliases?: string[];
  kind: GymKind;
  status: GymStatus;
  /** Short factual note, e.g. a documented closure. Kept conservative. */
  note?: string;
};

/** The dimensions people weigh when choosing a gym in Singapore. */
export type AspectKey =
  | 'price_value'
  | 'contract_lock_in'
  | 'cancellation_refunds'
  | 'hard_sell_pt_upsell'
  | 'operator_stability_closure'
  | 'membership_transfer_freeze'
  | 'crowding_peak_hours'
  | 'equipment_quality'
  | 'cleanliness_hygiene'
  | 'aircon_ventilation'
  | 'showers_lockers'
  | 'location_mrt'
  | 'classes'
  | 'staff_trainers';

export type Aspect = {
  key: AspectKey;
  label: string;
  whyItMatters: string;
  cues: string[];
};

/** Crude polarity of a comment, used only for triage and always shown as such. */
export type Polarity = 'positive' | 'negative' | 'mixed' | 'unclear';

export type GymMention = {
  gymId: string;
  gymName: string;
  body: string;
  author: string;
  score: number;
  createdUtc: string;
  /** Age in months at query time - stale complaints must be discountable. */
  ageMonths: number;
  permalink: string;
  subreddit: string;
  postTitle: string;
  aspects: AspectKey[];
  polarity: Polarity;
};
