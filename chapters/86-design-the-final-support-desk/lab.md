# Lab — design evidence for the failure paths, too

A team has listed successful Support Desk user journeys. Its readiness report says everything is covered, but no one tried an unauthorized ticket read or an interrupted notification. Your job is to review **evidence coverage**, not write production endpoints.

## Task

Copy `starter.mjs` to `answer.mjs`. Export `reviewCoverage(observations)`. Consult the twelve named positive and negative scenarios in [`blueprint.mjs`](./blueprint.mjs); they are the requirements for this exercise.

Each observation includes a `scenario` string and a `result` of `'pass'` or `'fail'`. Return `{ ready: boolean, incomplete: string[] }`. An observation is complete only if its required scenario exists and reports `pass`. Return the unfinished IDs in the order given by `requiredScenarios`.

Do not allow a duplicate record, an unrecognized scenario, an invalid result or a non-array input to silently make the plan appear ready. Throw `TypeError` for a malformed record or a non-array input and `RangeError` for unknown or duplicate scenario IDs.

A **negative scenario** is a successful test of refusal or safe recovery: `other-owner-404` counts as passing when the unauthorized request was refused and the ticket stayed unchanged. The supplied observations are invented for the exercise.

## Run

```sh
cd chapters/86-design-the-final-support-desk
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
node check.mjs ./solution.mjs  # expected 0
node check.mjs ./starter.mjs   # expected 1: missing negative checks
node --test design.test.mjs
```

The checker takes one answer file. Exit `1` means the candidate failed, and exit `2` means the invocation or answer file needs attention.

The checker tests what happens when each required observation is missing or fails. It also checks the order of unfinished IDs and rejects malformed evidence by error class. Choose your own error messages. The checker imports your file, so run it only on code you trust.

**Reflect:** open [`recovery.test.mjs`](../../capstone/recovery.test.mjs) in the capstone and match its assertions to the twelve scenario IDs. Which IDs have no matching assertion?
