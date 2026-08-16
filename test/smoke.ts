import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import createStatelessServer from '../src/index.js';
import { ageInMonths, detectPolarity, summarize, tagAspects } from '../src/analysis.js';
import { findAliasHits, matchGyms, mentionsGym, searchQueriesFor } from '../src/matching.js';
import { findGym, listGyms, requireGym, GYMS } from '../src/registry.js';
import { sliceOnWordBoundary } from '../src/text.js';
import { GymEntry, GymMention } from '../src/gyms.types.js';
import { flattenComments } from '../src/reddit.reader.js';
import type { RedditComment, RedditListing } from '../src/reddit.types.js';

let failures = 0;
const check = (label: string, actual: unknown, expected: unknown) => {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    console.log(`PASS  ${label}`);
  } else {
    failures++;
    console.log(`FAIL  ${label}\n   expected ${e}\n   actual   ${a}`);
  }
};
const truthy = (label: string, value: unknown) => check(label, Boolean(value), true);

// ---------------------------------------------------------------------------
// Server boots and advertises its tools over the real MCP protocol
// ---------------------------------------------------------------------------
const server = createStatelessServer({ config: {} });
const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
const client = new Client({ name: 'smoke', version: '1.0.0' });
await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

const { tools } = await client.listTools();
check(
  'advertises every tool',
  tools.map((t) => t.name).sort(),
  [
    'sgwellness_compare_gyms',
    'sgwellness_get_gym_reviews',
    'sgwellness_get_thread',
    'sgwellness_list_aspects',
    'sgwellness_list_gyms',
    'sgwellness_search_gym_discussions',
  ]
);
truthy(
  'tools are annotated read-only',
  tools.every((t) => t.annotations?.readOnlyHint === true)
);

// Registry tools need no network, so they must work end to end right now.
const listed = await client.callTool({ name: 'sgwellness_list_gyms', arguments: {} });
const listedPayload = JSON.parse((listed.content as { text: string }[])[0]!.text);
truthy('list_gyms returns a non-empty registry', listedPayload.count > 0);
truthy(
  'every registry entry has id, aliases and kind',
  listedPayload.gyms.every(
    (g: GymEntry) => g.id && Array.isArray(g.aliases) && g.kind && g.status
  )
);

const aspectsCall = await client.callTool({ name: 'sgwellness_list_aspects', arguments: {} });
const aspectsPayload = JSON.parse((aspectsCall.content as { text: string }[])[0]!.text);
truthy('list_aspects returns aspects', aspectsPayload.aspects.length >= 8);

// ---------------------------------------------------------------------------
// Brand matching - the part most likely to produce garbage evidence
// ---------------------------------------------------------------------------
const fixture: GymEntry = {
  id: 'test-gym',
  name: 'Anytime Fitness',
  aliases: ['AF', 'anytime'],
  ambiguousAliases: ['AF'],
  kind: 'budget-chain',
  status: 'operating',
};

truthy('matches the full brand name', mentionsGym('I joined Anytime Fitness last year', fixture));
truthy(
  'ambiguous alias matches when gym context is nearby',
  mentionsGym('the AF near my place has a good squat rack', fixture)
);
check(
  'ambiguous alias does NOT match without gym context',
  mentionsGym('that movie was AF boring honestly', fixture),
  false
);
check(
  'does not match inside a longer word',
  mentionsGym('I bought a scaffolding kit', fixture),
  false
);
check(
  'ambiguous aliases are excluded from search queries',
  searchQueriesFor(fixture),
  ['Anytime Fitness', 'anytime']
);
check(
  'alias hits report ambiguity',
  findAliasHits('AF gym is fine', fixture).map((h) => h.ambiguous),
  [true]
);

const other: GymEntry = {
  id: 'other-gym',
  name: 'Fitness First',
  aliases: ['FF'],
  kind: 'premium-chain',
  status: 'operating',
};
check(
  'matchGyms finds several brands in one comment',
  matchGyms('moved from Fitness First to Anytime Fitness', [fixture, other]).map((g) => g.id),
  ['test-gym', 'other-gym']
);

// ---------------------------------------------------------------------------
// Analysis heuristics
// ---------------------------------------------------------------------------
check('detects positive', detectPolarity('the place is clean and staff are friendly'), 'positive');
check('detects negative', detectPolarity('super crowded and the showers are filthy'), 'negative');
check('handles negation', detectPolarity('honestly not clean at all'), 'negative');
check('detects unclear', detectPolarity('it is a gym in the east'), 'unclear');

truthy('tags contract aspect', tagAspects('the contract lock-in is 12 months').includes('contract_lock_in'));
truthy('tags crowding aspect', tagAspects('always packed at peak hour').includes('crowding_peak_hours'));
truthy('tags business risk', tagAspects('they suddenly closed down, no refund').includes('operator_stability_closure'));
check('tags nothing on unrelated text', tagAspects('the weather today is warm'), []);

const NOW = Date.parse('2026-08-16T00:00:00Z');
check('ageInMonths recent', ageInMonths('2026-07-16T00:00:00Z', NOW), 1);
check('ageInMonths a year back', ageInMonths('2025-08-16T00:00:00Z', NOW), 12);
check('ageInMonths rejects junk', ageInMonths('not-a-date', NOW), -1);

const mentions: GymMention[] = [
  {
    gymId: 'g', gymName: 'G', body: 'crowded', author: 'a', score: 5,
    createdUtc: '2026-06-16T00:00:00Z', ageMonths: 2, permalink: 'p1',
    subreddit: 's', postTitle: 't', aspects: ['crowding_peak_hours'], polarity: 'negative',
  },
  {
    gymId: 'g', gymName: 'G', body: 'clean', author: 'b', score: 3,
    createdUtc: '2023-06-16T00:00:00Z', ageMonths: 38, permalink: 'p2',
    subreddit: 's', postTitle: 't', aspects: ['cleanliness_hygiene'], polarity: 'positive',
  },
];
const summary = summarize(mentions, ['post1', 'post1']);
check('summary counts mentions', summary.totalMentions, 2);
check('summary dedupes threads', summary.distinctThreads, 1);
check('summary splits polarity', summary.polarity.negative, 1);
check('summary tracks stale evidence', summary.recency.olderThan24Months, 1);
check('summary drops empty aspects', summary.byAspect.length, 2);

// ---------------------------------------------------------------------------
// Registry lookup
// ---------------------------------------------------------------------------
const first = GYMS[0]!;
truthy('finds a gym by id', findGym(first.id)?.id === first.id);
truthy('finds a gym by name', findGym(first.name)?.id === first.id);
check('unknown gym returns undefined', findGym('definitely-not-a-gym-xyz'), undefined);
try {
  requireGym('definitely-not-a-gym-xyz');
  failures++;
  console.log('FAIL  requireGym throws for unknown gym (no throw)');
} catch (error) {
  truthy(
    'requireGym error names the discovery tool',
    error instanceof Error && error.message.includes('sgwellness_list_gyms')
  );
}
truthy('listGyms filters by status', listGyms({ status: 'operating' }).every((g) => g.status === 'operating'));

// ---------------------------------------------------------------------------
// Comment-tree flattening
// ---------------------------------------------------------------------------
const mk = (id: string, body: string, extra: Partial<RedditComment> = {}) => ({
  kind: 't1',
  data: {
    id, name: `t1_${id}`, body, author: 'someone', score: 10,
    created_utc: 1700000000, permalink: `/r/x/comments/p/_/${id}/`,
    subreddit: 'x', parent_id: 't3_p', link_id: 't3_p', ...extra,
  } as RedditComment,
});
const listing = (children: { kind: string; data: RedditComment }[]) =>
  ({ kind: 'Listing', data: { after: null, before: null, children } }) as RedditListing<RedditComment>;

const tree = listing([
  mk('a', 'keeper', { replies: listing([mk('b', 'nested keeper')]) }),
  mk('c', '[removed]'),
  mk('d', 'bot', { author: 'AutoModerator' }),
  { kind: 'more', data: { id: 'm' } as RedditComment },
]);
check('flattens and filters noise', flattenComments(tree, 3).map((c) => c.id), ['a', 'b']);
check('respects max depth', flattenComments(tree, 0).map((c) => c.id), ['a']);


// ---------------------------------------------------------------------------
// Real registry data - the collision guards that keep evidence clean
// ---------------------------------------------------------------------------
check('registry ids are unique', GYMS.length, new Set(GYMS.map((g) => g.id)).size);
truthy('registry records closed operators', GYMS.some((g) => g.status === 'closed'));
truthy('every closed entry explains itself', GYMS.filter((g) => g.status === 'closed').every((g) => Boolean(g.note)));

const anytime = findGym('anytime-fitness')!;
check('real "AF" needs gym context', mentionsGym('this is AF annoying', anytime), false);
truthy('real "AF" matches with gym context', mentionsGym('the AF gym near me is packed', anytime));

const pure = findGym('pure-fitness')!;
check('"pure" alone is not Pure Fitness', mentionsGym('pure luck honestly', pure), false);
truthy('"Pure Fitness" matches', mentionsGym('I train at Pure Fitness', pure));

const trueFitness = findGym('true-fitness')!;
truthy(
  'ambiguous "True"/"TF" never become search queries',
  searchQueriesFor(trueFitness).every((q) => !['true', 'tf'].includes(q.toLowerCase()))
);

// A rebrand must still resolve from the old name people still type.
truthy('GymmBoxx resolves to 24/7 Fitness', findGym('GymmBoxx')?.id === '24-7-fitness');

// Registry-wide invariant: an ambiguous term must never reach Reddit search,
// for any gym, and every declared ambiguous alias must actually be an alias.
const leakedQueries = GYMS.flatMap((g) => {
  const amb = new Set((g.ambiguousAliases ?? []).map((a) => a.toLowerCase()));
  return searchQueriesFor(g)
    .filter((q) => amb.has(q.toLowerCase()))
    .map((q) => `${g.id}:${q}`);
});
check('no ambiguous term is ever searched', leakedQueries, []);

// Ambiguous shorthand must be MATCHABLE when gym context is present - that is
// the whole point of declaring it - while staying out of search queries.
const pureFit = findGym('pure-fitness')!;
truthy(
  'ambiguous shorthand still matches in a gym context',
  mentionsGym('Pure is damn expensive for what the gym gives you', pureFit)
);
const virgin = findGym('virgin-active')!;
truthy(
  '"VA" matches with gym context',
  mentionsGym('VA membership is pricey but the gym is nice', virgin)
);
check(
  '"VA" does not match without gym context',
  mentionsGym('I flew to VA last summer', virgin),
  false
);

// Ambiguous aliases must be declared, not implied: any alias that is a single
// short word is a collision risk and should be flagged.
const undeclared = GYMS.flatMap((g) =>
  g.aliases
    // Pure-letter initialisms collide; ones carrying digits (F45) do not.
    .filter(
      (a) =>
        a.length <= 3 &&
        /^[a-z]+$/i.test(a) &&
        !(g.ambiguousAliases ?? []).includes(a)
    )
    .map((a) => `${g.id}:${a}`)
);
check('no undeclared short aliases', undeclared, []);


// ---------------------------------------------------------------------------
// Regressions for defects found in adversarial review
// ---------------------------------------------------------------------------

// 1. Negated contractions are the most common shape of a negative review.
check('"don\'t recommend" is negative', detectPolarity("I don't recommend this place"), 'negative');
check('"doesn\'t feel clean" is negative', detectPolarity("doesn't feel clean at all"), 'negative');
check('"cannot recommend" is negative', detectPolarity('cannot recommend, they were rude'), 'negative');
check("\"wouldn't say worth it\" is negative", detectPolarity("wouldn't say it is worth it"), 'negative');

// 2. A negator must not be satisfied by a longer word that merely starts with it.
check('"notes" is not the negator "not"', detectPolarity('he notes the place is clean'), 'positive');

// 3. A fixed-width window must not cut through a word and leave a false stub.
// Surrounding whitespace is harmless; what matters is that no partial word
// ("nother", "can") survives at either edge to satisfy a bogus match.
check('slice walks out of a word at the start', sliceOnWordBoundary('another clean gym', 3, 17), ' clean gym');
check('slice walks out of a word at the end', sliceOnWordBoundary('the gym cannot', 0, 11), 'the gym ');

// 4. Ambiguous aliases must be checked at EVERY occurrence, not just the first.
const af = findGym('anytime-fitness')!;
truthy(
  'later in-context occurrence of an ambiguous alias still matches',
  mentionsGym('AF is my go-to honestly. The AF gym at Tampines is packed though', af)
);

// 5. A brand cue must not tag the very brand it names as a closure risk.
const trueFit = findGym('true-fitness')!;
check(
  'naming True Fitness does not flag True Fitness as a closure risk',
  tagAspects('I signed up at True Fitness last month', trueFit).includes('operator_stability_closure'),
  false
);
truthy(
  'but a cautionary reference still tags closure risk for another gym',
  tagAspects('remember california fitness? lost my money', af).includes('operator_stability_closure')
);


// 6. The free-text search path must use the same matcher as mining. Raw
// substring matching attributed real businesses to threads that never named
// them: "staff" contains both "af" and "ff".
check(
  'the word "staff" does not name Anytime Fitness or Fitness First',
  matchGyms('Gym staff stole my stuff from the locker', GYMS).map((g) => g.id),
  []
);
check(
  '"cancel anytime" is not the gym Anytime Fitness',
  matchGyms('Can I cancel anytime or am I stuck?', GYMS).map((g) => g.id),
  []
);
check(
  '"evolved" is not Evolve MMA',
  matchGyms('My training has evolved a lot this year', GYMS).map((g) => g.id),
  []
);

console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
