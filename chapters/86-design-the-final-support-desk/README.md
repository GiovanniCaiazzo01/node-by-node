# 86. Design the final support desk

A user opens a support ticket. An administrator resolves it while a notification queue is unavailable. The ticket must still belong to the right person, the update must not disappear, and recovery must not send the same notification twice. **Before choosing more servers, what promises does the finished Support Desk need to keep?**

This chapter writes those promises down and turns each one into a test. You do not have to imagine the result: the [capstone](../../capstone/README.md) is the finished Support Desk, built from the lessons you have completed. Use this chapter as the map, and the capstone as the running system you check it against.

## 86.1 Begin with people and actions

Our smallest useful product has two actors: a signed-in **user** who manages only their own tickets, and a verified **administrator** who searches the shared queue and advances ticket status. The initial statuses are `open`, `in_progress`, and `resolved`.

| Journey | Expected behavior | A failure that matters |
| --- | --- | --- |
| Read your ticket | `GET /tickets/:id` returns your public fields | Another owner must receive 404, without exposing private data |
| Create a ticket | `POST /tickets` uses the account from the verified session | Client-supplied owner or extra fields must not override ownership |
| Move a ticket forward | Admin performs an expected-status conditional update | A stale update must not overwrite another administrator's change |
| Search the queue | Verified admin sees a bounded list | A regular user must be refused with 403 |
| Send a resolution notice | Outbox event survives a queue outage and can be retried | The downstream effect must be idempotent across replay |
| Serve under pressure | Accepted work has bounded resource use | At capacity, refuse work deliberately rather than growing a queue forever |

The route decisions come from [Chapter 51](../51-support-desk-crud/README.md), [Chapter 52](../52-administrative-workflows/README.md), [Chapter 62](../62-the-dual-write-problem-and-outbox/README.md) and [Chapter 84](../84-overload-protection-and-fault-injection/README.md). An inaccessible ticket returns 404 so that the response does not reveal whether another person's ticket exists.

## 86.2 Follow the data, then draw boundaries

```mermaid
flowchart TD
    client["HTTP client"] <--> api["Fastify API: session, input schema, role and owner policy"]
    api <-->|"one transaction: ticket change + outbox row"| pg[("PostgreSQL")]
    pg -->|"unpublished rows"| relay["Relay process"]
    relay --> queue[("BullMQ on Redis")]
    queue --> worker["Worker process"]
    worker --> sender["Idempotent sender"]
```

The capstone runs exactly these parts: an API, a relay and a worker as three processes, with PostgreSQL and Redis beside them. Validation checks the shape of input; it does not establish the requester's identity. A verified session establishes identity; authorization then decides which ticket or administrative operation that identity may access. Ownership belongs in the SQL predicate as well as the application policy. [Chapter 54](../54-integration-and-negative-case-tests/README.md) explains why tests must inspect state after rejected actions.

For an administrative status update that triggers a notification, use one checked-out PostgreSQL client for the conditional update and outbox insert. Either both commit or both roll back. **Do not** put a Redis publish inside that SQL transaction and call the two systems atomic. The relay can crash after queue acceptance but before marking its outbox row published, so the worker must handle a repeated event ID. See the [Chapter 66 recovery drill](../66-failure-recovery-integration-lab/README.md). BullMQ job-ID deduplication alone does not prevent repeated effects after a job has been removed.

The API processes may be replicated, but session validation, ticket state and idempotency receipts cannot depend on one replica's memory. A connection pool exists per Node process; sum the possible connections across replicas and background workers before selecting pool sizes. See [Chapters 76](../76-scaling-decisions-threads-processes-or-replicas/README.md) and [79](../79-stateless-request-handling/README.md). Start with one API process, one relay and one worker. Add replicas when a measurement justifies their cost.

## 86.3 Turn risks into testable promises

In [`blueprint.mjs`](./blueprint.mjs), each of the six journeys has a risk and **two** named acceptance scenarios: one ordinary case and one refusal or recovery case. That gives twelve scenarios to test.

Some especially revealing checks are:

- Bob knows Alice's ticket ID. Bob's read gets 404, and Alice's record is unchanged.
- Two administrators start with `open`. One advances it; the other gets 409 for the now-stale expected status, and the committed status stays correct.
- The queue is unavailable *after* the ticket update commits. The outbox intent remains; after recovery, repeated delivery attempts produce at most one intended sender effect for that event ID.
- The service reaches its declared admission limit. New work gets a clear overload response while in-flight work can finish; the database pool does not silently grow.

The [capstone recovery drill](../../capstone/README.md#run-the-recovery-drill) already exercises five of the six journeys against real PostgreSQL and Redis. It denies Bob, rejects the stale update, stops Redis and crashes both the relay and the worker. The sixth journey is left open: the capstone has no admission limit, so nothing yet returns `saturated-503`. [Chapter 88](../88-production-runbook-and-final-review/README.md) hands that one to you.

The [OWASP API security risks](https://api-security.owasp.org/editions/2023/en/0x11-t10/) help explain why object-level authorization, authentication and resource bounds need explicit tests.

## 86.4 Give reliability a denominator

Suppose you choose an objective of **99% good eligible ticket requests** over a specified reporting window. A request counts as good only when its documented outcome and latency threshold are met. With 10,000 eligible attempts, at most 100 can be bad. With 101 bad attempts, the objective is missed by one event.

A *service-level indicator* (SLI) defines the measured good-event ratio. A *service-level objective* (SLO) gives it a target and window. An *error budget* is the amount of bad behavior allowed by that target. For whole request counts:

```text
allowedBad = eligible - ceil(target * eligible)
remaining = allowedBad - observedBad
```

Run the self-contained example with Node.js 22 or newer:

```sh
cd chapters/86-design-the-final-support-desk
node example.mjs
node --test design.test.mjs
```

It prints the path of each journey and the 100/101 budget calculation. For a real service, choose the eligible requests, latency threshold, target and window from user needs and measurements. [Chapter 73](../73-latency-throughput-and-service-objectives/README.md) introduced the vocabulary.

An error budget covers slow or failed requests. It never covers leaked tickets or lost transactions.

## 86.5 Lab: would you approve this test plan?

The [lab](./lab.md) asks you to implement `reviewCoverage(observations)`. The [starter](./starter.mjs) approves a report that lists only happy paths. Your function must require *both* the accepted and the rejected/recovered case for every journey, and refuse malformed evidence.

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
node check.mjs ./solution.mjs  # expected PASS, exit 0
node check.mjs ./starter.mjs   # expected FAIL, exit 1
node check.mjs                 # expected usage error, exit 2
```

Try the lab before opening the [explained solution](./solution.md). The checker uses invented records. A green coverage report is only as honest as the test runs behind it, so keep the command and its result next to each entry.

## Recap

Start with user journeys and their failure cases. Draw where identity, permission, durable state, retry and resource limits are enforced. Make each risky boundary observable and testable. Choose a reliability target only after defining the eligible work and what counts as good. **Next:** measure a Support Desk endpoint and make one justified improvement.

[Previous chapter](../85-platformatic-watt-as-an-optional-comparison/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../87-make-and-measure-an-improvement/README.md)

## Further reading

- [Google SRE Workbook: Implementing SLOs](https://sre.google/workbook/implementing-slos/): choosing indicators, targets and error budgets.
- [OWASP API Security Top 10](https://api-security.owasp.org/editions/2023/en/0x11-t10/): the risks behind the refusal scenarios.
- [PostgreSQL transaction isolation](https://www.postgresql.org/docs/18/transaction-iso.html): what concurrent administrators can see.
- [BullMQ job IDs](https://docs.bullmq.io/guide/jobs/job-ids): how long duplicate protection lasts.

[Verification record](../../docs/verification/86-design-the-final-support-desk.md)
