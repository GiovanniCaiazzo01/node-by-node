// The permitted workflow is a course design choice, not a Fastify feature.
export const STATUSES = Object.freeze(['open', 'in_progress', 'resolved']);

const allowed = Object.freeze({
  open: ['in_progress'],
  in_progress: ['resolved'],
  resolved: []
});

export function canMove(from, to) {
  return allowed[from]?.includes(to) ?? false;
}
