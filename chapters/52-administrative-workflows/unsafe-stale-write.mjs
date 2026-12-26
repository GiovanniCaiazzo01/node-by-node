import { createRepository as safeRepository } from './memory.mjs';

// Deliberate bug: replaces the caller's expectedStatus with the current value.
// This defeats the stale-update check. Never use this adapter in an application.
export function createRepository(seed = []) {
  const repository = safeRepository(seed);
  return {
    ...repository,
    async changeIfStatus(id, _expectedStatus, status) {
      const current = repository.snapshot().find((row) => row.id === id);
      return current ? repository.changeIfStatus(id, current.status, status) : null;
    },
  };
}
