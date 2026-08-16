import { GymEntry } from './gyms.types.js';

/**
 * Curated seed registry of Singapore gyms.
 *
 * SCOPE AND LIMITS - read before extending this file.
 *
 * Every entry is an IDENTITY record: a name, the strings people use for it,
 * how it is positioned, and whether it still trades. There are deliberately no
 * prices, opening hours, outlet counts or quality judgements anywhere in here.
 * Those change constantly and stating them would mean asserting facts about
 * real businesses that this project cannot keep current. Everything evaluative
 * comes from dated, permalinked Reddit discussion fetched at query time.
 *
 * `ambiguousAliases` is the load-bearing safety field. Anything listed there is
 * an ordinary English word or an overloaded initialism, so it only counts as a
 * mention when gym vocabulary appears nearby, and it is never used as a Reddit
 * search query on its own. Getting this wrong floods the evidence with noise.
 *
 * This list is not a directory of every gym in Singapore, and inclusion is not
 * endorsement. Verify anything that matters with the operator.
 */
export const GYMS: GymEntry[] = [
  // ---- Public ------------------------------------------------------------
  {
    id: 'activesg',
    name: 'ActiveSG',
    aliases: ['Active SG', 'ASG', 'activesg', 'ActiveSG gym', 'SportSG gym'],
    ambiguousAliases: ['ASG'],
    kind: 'public',
    status: 'operating',
    note:
      'Public sport-centre gyms run under Sport Singapore. Commonly raised as ' +
      'the low-commitment alternative to a contract chain.',
  },

  // ---- Budget chains -----------------------------------------------------
  {
    id: 'anytime-fitness',
    name: 'Anytime Fitness',
    aliases: ['AF', 'Anytime', 'AF gym', 'ATF', 'Anytime Fitness SG'],
    ambiguousAliases: ['AF', 'ATF', 'Anytime'],
    kind: 'budget-chain',
    status: 'operating',
    note:
      'Franchise model, so pricing, contract terms and upkeep vary by outlet. ' +
      'A report about one branch may not describe another.',
  },
  {
    id: '24-7-fitness',
    name: '24/7 Fitness',
    aliases: [
      '247 Fitness',
      '24-7 Fitness',
      'GymmBoxx',
      'Gymmboxx',
      'Gymboxx',
      'Gym Boxx',
      'Gymm Boxx',
    ],
    ambiguousAliases: ['24/7'],
    kind: 'budget-chain',
    status: 'operating',
    note:
      'Formerly GymmBoxx. Older comments still use the old name, so both are ' +
      'matched here. "24/7" alone is treated as ambiguous since it usually ' +
      'just describes opening hours.',
  },
  {
    id: 'gofit',
    name: 'GoFit',
    aliases: ['Go Fit', 'GoFit gym', 'gofit'],
    kind: 'budget-chain',
    status: 'operating',
  },
  {
    id: 'the-gym-pod',
    name: 'The Gym Pod',
    aliases: ['Gym Pod', 'gympod', 'GymPod'],
    kind: 'budget-chain',
    status: 'operating',
    note: 'Bookable private pod format rather than a conventional club.',
  },

  // ---- Premium chains ----------------------------------------------------
  {
    id: 'fitness-first',
    name: 'Fitness First',
    aliases: ['FF', 'Fitness 1st', 'FitnessFirst'],
    ambiguousAliases: ['FF'],
    kind: 'premium-chain',
    status: 'operating',
  },
  {
    id: 'true-fitness',
    name: 'True Fitness',
    aliases: ['TrueFitness', 'TFX', 'True Yoga', 'Yoga Edition', 'True Group'],
    ambiguousAliases: ['True', 'TF', 'TFX'],
    kind: 'premium-chain',
    status: 'operating',
    note:
      'Part of True Group. Its Singapore clubs are operating. The group has a ' +
      'history of abrupt exits in other markets (Thailand and Malaysia in ' +
      '2017, Taiwan wound down in 2025). That is regional history and is NOT ' +
      'a statement that the Singapore business is closing or at risk - it is ' +
      'context to weigh before committing to a large prepayment anywhere.',
  },
  {
    id: 'virgin-active',
    name: 'Virgin Active',
    aliases: ['Virgin Active SG'],
    ambiguousAliases: ['VA', 'Virgin'],
    kind: 'premium-chain',
    status: 'operating',
  },
  {
    id: 'pure-fitness',
    name: 'Pure Fitness',
    aliases: ['PureFitness', 'Pure Yoga', 'PURE Group'],
    ambiguousAliases: ['Pure', 'PURE'],
    kind: 'premium-chain',
    status: 'operating',
  },
  {
    id: 'gravity',
    name: 'Gravity',
    aliases: ['Gravity Gym', 'Gravity Club'],
    ambiguousAliases: ['Gravity'],
    kind: 'premium-chain',
    status: 'operating',
  },

  // ---- Ladies-only and membership clubs ----------------------------------
  {
    id: 'amore-fitness',
    name: 'Amore Fitness',
    aliases: ['Amore', 'Amore Fitness & Define'],
    ambiguousAliases: ['Amore'],
    kind: 'ladies-only',
    status: 'operating',
  },
  {
    id: 'safra-energyone',
    name: 'SAFRA EnergyOne',
    aliases: ['EnergyOne', 'Energy One', 'SAFRA gym', 'EnergyOne gym'],
    ambiguousAliases: ['SAFRA'],
    kind: 'membership-club',
    status: 'operating',
    note: 'Access tied to SAFRA membership eligibility.',
  },
  {
    id: 'hometeamns-fitness-workz',
    name: 'HomeTeamNS Fitness Workz',
    aliases: ['HomeTeamNS', 'HTNS', 'Fitness Workz', 'FitnessWorkz'],
    kind: 'membership-club',
    status: 'operating',
    note: 'Access tied to HomeTeamNS membership eligibility.',
  },

  // ---- Boutique ----------------------------------------------------------
  {
    id: 'ufit',
    name: 'UFIT',
    aliases: ['U-Fit', 'Ufit'],
    ambiguousAliases: ['UFIT'],
    kind: 'boutique',
    status: 'operating',
  },
  {
    id: 'core-collective',
    name: 'Core Collective',
    aliases: ['CoreCollective'],
    kind: 'boutique',
    status: 'operating',
  },
  {
    id: 'barrys',
    name: "Barry's",
    aliases: ['Barrys', "Barry's Bootcamp", 'Barrys Bootcamp'],
    ambiguousAliases: ["Barry's", 'Barrys'],
    kind: 'boutique',
    status: 'operating',
  },
  {
    id: 'f45',
    name: 'F45 Training',
    aliases: ['F45', 'f45'],
    kind: 'boutique',
    status: 'operating',
  },
  {
    id: 'absolute',
    name: 'Absolute',
    aliases: ['Absolute Cycle', 'AbsoluteCycle', 'Absolute Pilates'],
    ambiguousAliases: ['Absolute'],
    kind: 'boutique',
    status: 'operating',
  },
  {
    id: 'yoga-movement',
    name: 'Yoga Movement',
    aliases: ['yogamovement'],
    ambiguousAliases: ['YM'],
    kind: 'boutique',
    status: 'operating',
  },

  // ---- Martial arts ------------------------------------------------------
  {
    id: 'evolve-mma',
    name: 'Evolve MMA',
    aliases: ['EvolveMMA', 'Evolve'],
    ambiguousAliases: ['Evolve'],
    kind: 'martial-arts',
    status: 'operating',
  },
  {
    id: 'juggernaut-fight-club',
    name: 'Juggernaut Fight Club',
    aliases: ['Juggernaut', 'JFC', 'Jugg'],
    // "JFC" is far more often an expletive on Reddit than this gym.
    ambiguousAliases: ['JFC'],
    kind: 'martial-arts',
    status: 'operating',
  },
  {
    id: 'fama',
    name: 'FaMA',
    aliases: ['Fitness and Martial Arts'],
    ambiguousAliases: ['FaMA'],
    kind: 'martial-arts',
    status: 'operating',
  },
  {
    id: 'carpe-diem-bjj',
    name: 'Carpe Diem BJJ',
    aliases: ['Carpe Diem', 'CDBJJ'],
    kind: 'martial-arts',
    status: 'operating',
  },
  {
    id: 'gracie-barra',
    name: 'Gracie Barra Singapore',
    aliases: ['Gracie Barra', 'GB Singapore'],
    ambiguousAliases: ['GB', 'Gracie'],
    kind: 'martial-arts',
    status: 'operating',
  },
  {
    id: 'spartans-boxing',
    name: 'Spartans Boxing Club',
    aliases: ['Spartans', 'Spartan Boxing', 'Spartans Boxing'],
    ambiguousAliases: ['SBC'],
    kind: 'martial-arts',
    status: 'operating',
  },
  {
    id: 'impact-mma',
    name: 'Impact MMA',
    aliases: ['ImpactMMA'],
    ambiguousAliases: ['Impact'],
    kind: 'martial-arts',
    status: 'operating',
  },
  {
    id: 'ground-zero',
    name: 'Ground Zero',
    aliases: ['GroundZero'],
    ambiguousAliases: ['Ground Zero', 'GZ'],
    kind: 'martial-arts',
    status: 'operating',
  },

  // ---- Powerlifting / strength ------------------------------------------
  {
    id: 'strength-avenue',
    name: 'Strength Avenue',
    aliases: ['Strength Ave', 'StrengthAve'],
    kind: 'powerlifting',
    status: 'operating',
  },
  {
    id: 'the-strength-yard',
    name: 'The Strength Yard',
    aliases: ['Strength Yard', 'TSY'],
    ambiguousAliases: ['TSY'],
    kind: 'powerlifting',
    status: 'operating',
  },
  {
    id: 'gym-brigade',
    name: 'Gym Brigade',
    aliases: ['GymBrigade'],
    ambiguousAliases: ['Brigade'],
    kind: 'powerlifting',
    status: 'operating',
  },

  // ---- Closed ------------------------------------------------------------
  // Kept deliberately. A closed operator is the single most useful thing this
  // registry can tell someone about to hand over a prepayment, and old Reddit
  // threads about these names still surface in search.
  {
    id: 'california-fitness',
    name: 'California Fitness',
    aliases: ['Cali Fitness', 'CalFit', 'Cal Fit'],
    ambiguousAliases: ['California'],
    kind: 'premium-chain',
    status: 'closed',
    note:
      'Ceased operations in Singapore in 2016. Widely reported as the ' +
      'benchmark case for prepaid gym memberships being lost on sudden ' +
      'closure, and the reason contract length and prepayment size matter.',
  },
  {
    id: 'ufc-gym',
    name: 'UFC Gym Singapore',
    aliases: ['UFC Gym', 'UFCG', 'UFC gym SG'],
    kind: 'martial-arts',
    status: 'closed',
    note: 'Closed in 2023 and did not reopen.',
  },
  {
    id: 'ritual-gym',
    name: 'Ritual',
    aliases: ['Ritual Gym', 'RitualGym'],
    ambiguousAliases: ['Ritual'],
    kind: 'boutique',
    status: 'closed',
    note: 'Entered provisional liquidation in 2024.',
  },
  {
    id: 'trapeze-rec-club',
    name: 'Trapeze Rec. Club',
    aliases: ['Trapeze', 'Trapeze Rec', 'Trapeze Rec Club'],
    ambiguousAliases: ['Trapeze'],
    kind: 'boutique',
    status: 'closed',
    note: 'Reported closed in 2026.',
  },
];
