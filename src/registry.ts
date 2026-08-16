import { GYMS } from './gyms.data.js';
import { GymEntry, GymKind, GymStatus } from './gyms.types.js';

const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** Look a gym up by id, exact name, or any registered alias. */
export function findGym(query: string): GymEntry | undefined {
  const needle = query.trim().toLowerCase();
  const slug = slugify(query);

  return GYMS.find(
    (gym) =>
      gym.id === slug ||
      gym.id === needle ||
      gym.name.toLowerCase() === needle ||
      gym.aliases.some((alias) => alias.toLowerCase() === needle)
  );
}

/**
 * Resolve a gym or throw a message that tells the agent what to do next.
 * Suggestions use a cheap substring overlap - enough to catch a typo or a
 * partial name without pulling in a fuzzy-matching dependency.
 */
export function requireGym(query: string): GymEntry {
  const found = findGym(query);
  if (found) return found;

  const needle = query.trim().toLowerCase();
  const suggestions = GYMS.filter(
    (gym) =>
      gym.name.toLowerCase().includes(needle) ||
      needle.includes(gym.name.toLowerCase()) ||
      gym.aliases.some((alias) => alias.toLowerCase().includes(needle))
  )
    .slice(0, 5)
    .map((gym) => gym.id);

  throw new Error(
    `No gym in the registry matches "${query}". ` +
      (suggestions.length ? `Did you mean: ${suggestions.join(', ')}? ` : '') +
      'Call sgwellness_list_gyms to see every id the registry knows about. ' +
      'The registry is a curated seed list, so a real Singapore gym may be ' +
      'missing from it - use sgwellness_search_gym_discussions to search ' +
      'Reddit for a name the registry does not carry.'
  );
}

export type GymFilter = {
  kind?: GymKind;
  status?: GymStatus;
  search?: string;
};

export function listGyms(filter: GymFilter = {}): GymEntry[] {
  const needle = filter.search?.trim().toLowerCase();

  return GYMS.filter((gym) => {
    if (filter.kind && gym.kind !== filter.kind) return false;
    if (filter.status && gym.status !== filter.status) return false;
    if (needle) {
      const haystack = [gym.name, ...gym.aliases, gym.kind]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    return true;
  });
}

export { GYMS };
