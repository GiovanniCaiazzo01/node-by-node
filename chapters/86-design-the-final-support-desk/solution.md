# Explained solution — no green release from happy paths alone

The [`solution.mjs`](./solution.mjs) imports the required scenario IDs from the blueprint rather than maintaining a second, possibly drifting checklist.

It first checks the observation structure. An unknown or duplicate scenario is a reporting defect, not evidence: allowing either would make the review ambiguous. It then builds a lookup from each scenario ID to its recorded outcome. For every requirement, only a recorded `pass` counts. Missing cases and recorded failures both appear in `incomplete`, preserving the blueprint order.

The [`starter`](./starter.mjs) looks only at the successful side of each journey. It can return `ready: true` even when someone else reads Alice's ticket, a user's request reaches the administrator queue, or a failed sender drops an outbox event. The checker rejects it at the first missing refusal scenario.

A team can still write a green line for a test that was never run. Before a release, connect each scenario to a test command and its recorded result.

## Reflection — What the capstone drill covers

The recovery drill has no overload checks, so `admitted-200` and `saturated-503` stay open. `invalid-body-400` is only partly covered: the drill rejects an unknown field when a ticket is *edited*, but never sends an invalid body to `POST /tickets`. The other nine IDs have a matching assertion, and the denied and stale requests also check that stored rows did not change.

Twelve scenarios are not a complete threat model, and none of them measures capacity. Chapter 87 adds a workload, and Chapter 88 the operational review.
