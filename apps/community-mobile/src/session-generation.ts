/** A late async result from a previous session must not restore private data after sign-out. */
export function createSessionGeneration() {
  let current = 0;
  return {
    next: () => ++current,
    invalidate: () => { ++current; },
    isCurrent: (generation: number) => current === generation
  };
}
