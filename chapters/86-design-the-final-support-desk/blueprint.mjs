// The promises of the finished Support Desk, as a test plan.
// Each scenario names a test we need before trusting that boundary.
export const journeys = Object.freeze([
  {
    id: 'owner-read',
    request: 'GET /tickets/:id',
    path: 'verified session -> owner-scoped SQL -> public ticket',
    success: 'owner-read-200',
    refusal: 'other-owner-404',
    risk: 'Another account reads a ticket by guessing its ID',
  },
  {
    id: 'ticket-create',
    request: 'POST /tickets',
    path: 'verified session -> validated body -> SQL insert',
    success: 'ticket-created-201',
    refusal: 'invalid-body-400',
    risk: 'Client controls owner ID or sends unexpected fields',
  },
  {
    id: 'admin-transition',
    request: 'PATCH /admin/tickets/:id/status',
    path: 'verified admin role -> conditional SQL update + outbox in one transaction',
    success: 'admin-change-200',
    refusal: 'stale-status-409',
    risk: 'Concurrent administrators silently overwrite a status',
  },
  {
    id: 'admin-authorization',
    request: 'GET /admin/tickets',
    path: 'verified session role -> bounded search -> public admin fields',
    success: 'admin-search-200',
    refusal: 'non-admin-403',
    risk: 'A regular user gains access to the shared queue',
  },
  {
    id: 'notice-recovery',
    request: 'asynchronous status notification',
    path: 'committed outbox -> relay -> durable queue -> idempotent sender',
    success: 'notice-once-after-replay',
    refusal: 'queue-down-intent-kept',
    risk: 'A crash loses a notification or repeats an external effect',
  },
  {
    id: 'overload',
    request: 'GET /tickets under pressure',
    path: 'bounded admission -> deadline -> database pool',
    success: 'admitted-200',
    refusal: 'saturated-503',
    risk: 'Unbounded work overwhelms a shared connection budget',
  },
]);

export const requiredScenarios = Object.freeze(
  journeys.flatMap(({ success, refusal }) => [success, refusal]),
);

// A small fixed-count example, not real traffic or a recommended SLO.
export function eventBudget({ eligible, target, observedBad }) {
  if (!Number.isSafeInteger(eligible) || eligible <= 0 ||
      typeof target !== 'number' || !Number.isFinite(target) ||
      target <= 0 || target > 1 ||
      !Number.isSafeInteger(observedBad) || observedBad < 0 || observedBad > eligible) {
    throw new RangeError('invalid event-budget inputs');
  }
  const allowedBad = eligible - Math.ceil(target * eligible);
  return { allowedBad, remaining: allowedBad - observedBad };
}
