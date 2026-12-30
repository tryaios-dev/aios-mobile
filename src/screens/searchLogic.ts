/** The computer searches for two characters or more; one finds nothing there (search service). */
export const MIN_QUERY = 2;
/** Typing pauses this long before the search runs by itself. */
export const TYPE_PAUSE_MS = 450;

/** Projects whose name holds the words, found on the phone from the list it already has. */
export function matchingProjects<T extends { name: string }>(projects: readonly T[], q: string): T[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.join('').length < MIN_QUERY) return [];
  return projects.filter((p) => words.every((w) => p.name.toLowerCase().includes(w)));
}
