import { createRepository as createScopedRepository } from './memory.mjs';

// DELIBERATELY WRONG: every call impersonates an administrator.
// This is for the negative test, not for real use.
export function createRepository(seed) {
  const repository = createScopedRepository(seed);
  return {
    findVisible(id) { return repository.findVisible(id, 0, true); },
    renameVisible(id, _actorId, _isAdmin, title) {
      return repository.renameVisible(id, 0, true, title);
    },
    snapshot() { return repository.snapshot(); },
  };
}
