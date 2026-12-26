import { STATUSES, canMove } from './policy.mjs';

// The service accepts a small storage contract; it knows nothing about HTTP.
export function createTicketService(repository) {
  return {
    async changeStatus(id, nextStatus) {
      if (!Number.isSafeInteger(id) || id < 1 || !STATUSES.includes(nextStatus)) {
        return { kind: 'invalid_input' };
      }
      const current = await repository.load(id);
      if (!current) return { kind: 'not_found' };
      if (!canMove(current.status, nextStatus)) return { kind: 'conflict' };

      // The adapter must compare the old status and write the new one atomically.
      const updated = await repository.compareAndSetStatus(id, current.status, nextStatus);
      if (!updated) return { kind: 'conflict' };
      return { kind: 'updated', ticket: updated };
    }
  };
}
