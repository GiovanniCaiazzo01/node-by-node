import { createRepository as safeRepository } from './memory.mjs';

// Deliberately broken: a supplied ticket ID bypasses the owner check on reads.
// This is a candidate for the checker, NOT a pattern for a real application.
export function createRepository(seed) {
  const base = safeRepository(seed);
  return {
    ...base,
    async findOwned(id) {
      return base.snapshot().find((row) => row.id === id) ?? null;
    },
  };
}
