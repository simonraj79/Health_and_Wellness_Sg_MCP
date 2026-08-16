/**
 * Subreddits searched by default.
 *
 * Kept deliberately short. Each search costs a request against a shared
 * per-minute budget, so the default is the set most likely to carry Singapore
 * gym discussion, and everything else is opt-in per call.
 *
 * A caveat worth carrying: there appears to be no active Singapore-specific
 * fitness subreddit, so gym talk lives inside the general Singapore subs. If
 * one exists and is missing here, add it.
 */
export const DEFAULT_SUBREDDITS = ['singapore', 'askSingapore', 'singaporefi'];

/**
 * Other subreddits worth passing explicitly, with what each is good for.
 * Surfaced through the tool descriptions so an agent can widen a thin search.
 */
export const OPTIONAL_SUBREDDITS: { name: string; useFor: string }[] = [
  {
    name: 'NationalServiceSG',
    useFor:
      'IPPT and NS-flavoured training talk - strength and running programming ' +
      'more than gym shopping',
  },
  {
    name: 'SGExams',
    useFor: 'student-budget and beginner gym questions',
  },
  {
    name: 'nus',
    useFor: 'campus gyms and student access',
  },
  {
    name: 'SingaporeRaw',
    useFor: 'secondary general Singapore sub; noisier, low fitness signal',
  },
];
