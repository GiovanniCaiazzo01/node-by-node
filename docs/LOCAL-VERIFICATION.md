# Local verification checklist

This page holds the open checks and the record of completed cross-chapter runs. Entries are dated evidence, not a promise about every environment. Per-chapter evidence is in the [chapter records](verification/README.md).

Run only the checks for which you have the necessary disposable environment. For each result, record actual versions, commands, exit codes and limitations in the relevant [chapter record](verification/README.md), and update [project state](README.md) if an open check closes. A missing service is not an invitation to add another simulated test. Do not use real customer data or credentials.

## Full editorial pass, December 26, 2026

AI reviewers read every lesson, lab, solution and source file, and the defects they reproduced were fixed. The checks ran from temporary copies on Linux x86_64 with Node.js 26.12.1:

- `node scripts/test-offline.mjs`: local tests, reference solutions and rejection of unfinished starters.
- `scripts/test-live.sh`: PostgreSQL 18 and Redis 8.2.11 labs on throwaway containers.
- `npm run verify:release` in `capstone/`: security checks, dependency audit and the recovery drill.
- Every page with a Mermaid diagram was opened in headless Chrome.

Not run: macOS, the Chapter 29 container-recreation sequence, the Chapter 82 Docker blocks, the Chapter 85 Watt comparison, and the live providers listed below.

## Reproducing the npm examples

On November 28, 2026, Node.js 26.13.1 and npm 11.20.0 generated missing lockfiles from the public registry for 22 chapter directories. Every new lockfile passed a fresh `npm ci --ignore-scripts --no-audit --no-fund` and `npm ls --depth=0` from a temporary copy on Linux x86_64. Use the lockfile in the relevant chapter directory. The install check covers dependency resolution. Exercise-specific checks below cover behavior. [npm ci documentation](https://docs.npmjs.com/cli/v11/commands/npm-ci/)

- **Chapter 4:** From [the TypeScript exercise](../chapters/04-modules-and-essential-typescript/README.md#46-typescript-catches-mistakes-before-running-code), `npm ci --ignore-scripts --no-audit --no-fund` with an empty cache, `npm run typecheck`, `npm run build`, `npm start` and `npm test` passed. The checker used the installed TypeScript 5.8.3 and confirmed its deliberate compiler errors.
- **Chapter 8:** From [the event-loop exercise](../chapters/08-the-event-loop-and-timers/README.md), `npm ci --offline --ignore-scripts --no-audit --no-fund` with an empty cache, `npm start`, `npm test` and `node check.mjs ./solution.js` passed on the files from `e22a7ba`. Both test commands passed 9/9.

## Local regression sweep on Node.js 24

On November 28, 2026, a clean `/tmp` snapshot of the current course ran on Node.js 24.22.1 and npm 11.19.1. The sweep ran 50 local test groups. One group, Chapter 82, failed initially. A separate pass ran Chapter 1's checker and `npm test` from Chapters 3 through 28. Chapter 25 was the only failure in that pass. The sweep excluded Chapter 29, intentionally failing starter suites and service-dependent tests with separate verification records.

- **Chapter 25:** A fixture delayed the first fetch by 650 ms. The original checker timed out, and the corrected checker passed 14/14 with the same delay. The normal run also passed 14/14. The checker gave regular HTTP cases three seconds and kept the explicit timeout cases. A deliberately failing candidate exited 1 when passed as a command-line argument. The original checker had ignored that argument. The example now installs its cleanup after the server starts, so a denied loopback bind reports the original `EPERM`. [Lesson](../chapters/25-calling-other-services-with-fetch/README.md#254-run-fail-and-practice).
- **Chapter 82:** A fixture paused the subprocess for 400 ms immediately after the readiness line, reproducing termination before the handler was installed. After moving the line below handler registration, `node --test capacity.test.mjs` passed 6/6 with and without the delay. Docker also ran the rebuilt signal example as PID 1. `docker stop --timeout 5` produced `stopped after SIGTERM` and exit code 0. [Lesson](../chapters/82-containers-and-runtime-resource-limits/README.md#824-signals-reach-a-process-not-a-promise).

## Full local regression sweep after checker fixes

The latest worktree snapshot in `/tmp` passed all 80 local test groups on Node.js 26.12.1 and npm 11.20.0, including 767 `node:test` cases. It includes all 88 chapter directories with a lesson, lab and solution. The check resolved 2,246 local Markdown links and parsed 448 shell blocks with Bash. The workflow passed actionlint and the release script passed Bash syntax validation. Separate runs of the Chapter 86 and 88 checkers accepted empty error messages and a one-character reason respectively. Chapter 88 rejected a whitespace-only reason with exit 1. The GitHub `main` reference and local `HEAD` both resolved to `e22a7ba`. The snapshot includes working-tree edits. Chapter 29's lab and the hosted and provider rehearsals remain separate.

Combined walkthroughs cover a primary local example or verification command in all 87 chapters outside the owner-deferred Chapter 29. The earlier example pass covered 68 invocations across 68 chapters, including the Chapter 1 command run from the root. Separate records below cover Chapter 2, the SQL examples in Chapters 30–40, the Chapter 47 standalone block and the Chapter 55 local release gate. The five `npm run example` exercises in Chapters 41–45 passed from a fresh `/tmp` copy with dependencies installed using their lockfiles.

From a separate fresh `/tmp` copy, `npm ci` and `npm ls bullmq ioredis --depth=0` passed in Chapters 60, 61 and 81. All three `npm run demo:live` commands passed against Redis 8.2.11. The service reported zero keys after each command. Compose removed the disposable service, network and volume.

A focused run on Node.js 22.23.5 passed 128 cases across Chapters 66, 69, 70, 72, 75, 79, 83, 84, 86 and 88 in a container with only loopback networking.

On November 28, a fresh `/tmp` snapshot overlaid the current source changes and new files onto commit `e22a7ba`. All 80 test groups passed on Node.js 24.22.1 and 26.12.1 with npm 11.19.1 and 11.20.0, respectively. Each run reported 748 passing `node:test` cases plus the standalone checker runs. This covered 77 chapter directories, including the TypeScript exercise, local Fastify checks and OTLP HTTP export tests, plus the capstone log test. Package installs used cached lockfile dependencies. Separately, Chapter 2's `nvm use` and `bash check.sh` passed with the temporary nvm installation selecting Node.js 26.13.1, followed by Chapter 1's checker.

Another clean `/tmp` copy ran the reference verifiers for Chapters 31–40 on PostgreSQL 18.6, including the real statement timeout in Chapter 39. It ran Chapter 47's standalone guide block with `psql` available only in the database container and Chapter 50's full HTTP checker. Both Fastify schemas were absent afterward. Each BullMQ demo in Chapters 60, 61 and 81 ran once on Redis 8.2.11, leaving zero keys after each run. The disposable Compose projects used temporary subnets, and cleanup removed their containers, networks and volumes. Chapter 29 supplied the disposable database fixture.

A path and heading check found zero broken targets among 2,160 local inline links in 287 Markdown documents. The hosted CI, external provider and hosted deployment checks retain their separate status below.

A further clean `/tmp` snapshot ran the same 80 test groups on Node.js 22.16.0 with npm 10.9.2. The official Linux x64 archive matched its published SHA-256. Cached installs enforced package engine declarations. All groups passed, including 748 `node:test` cases. Chapter 85's standalone comparisons passed, and a separate strict install of its optional Watt package returned `EBADENGINE` because Watt requires Node.js 22.19.0 or newer. With Node.js 22.16.0, a separate live run also passed the Chapter 31–40 verifiers, the Chapter 47 standalone block without host `psql`, the Chapter 50 HTTP checker and the BullMQ demos in Chapters 60, 61 and 81. Both Fastify schemas were absent after their checks. Redis reported zero keys after each demo. The disposable PostgreSQL 18.6 and Redis 8.2.11 projects used temporary subnets, and cleanup removed their resources.

A later clean current-worktree snapshot in `/tmp` reran all 80 local groups on Node.js 26.12.1 and passed 751 `node:test` cases plus the standalone checks. The same snapshot resolved all 2,240 local inline links checked across 289 Markdown documents, including links to headings. The local Git tip and the current remote `main` both pointed to `e22a7ba`. A focused Node.js 22.16.0 run on the same snapshot passed all 69 tests in Chapters 30, 56–58 and 86–88. The release workflow passed local actionlint 1.7.12 validation. The hosted workflow and provider rehearsals remain separate.

A fresh worktree snapshot in `/tmp` reran all 80 local test groups with Node.js 26.12.1 and npm 11.20.0. They passed 754 `node:test` cases and the standalone checks. The example walkthrough passed 68 documented invocations covering `npm start` in Chapters 3–28, Chapter 1's example and the lessons that list `node example.mjs`. Chapter 5 used its required `SUPPORT_DESK_NAME` and Chapter 56 used the healthy Redis fixture. Bash parsed 437 shell blocks and all 2,232 checked local Markdown links resolved, including the updated handoff. The Chapter 56 CLI improvement followed the broad run and was verified separately below. The local and remote `main` tips both pointed to `e22a7ba`.

## Chapter walkthroughs from the same terminal

Chapters 69 and 79 previously exited 0 without running their standalone entry points from a directory containing a hash. The updated entry checks convert filesystem paths to file URLs before comparison. From a clean `/tmp` path with both a space and a hash on Node.js 26.12.1, Chapter 69 ran the workload, generated and removed both CPU profiles, and passed all seven tests. Chapter 79 restarted its replica, observed HTTP 503 after the session store stopped, and passed all eleven tests.

Chapter 77's cluster demo passed an encoded URL pathname to the worker launcher. From a clean `/tmp` directory with a space it failed to find the worker script. A hash in the path could also stop the CLI entry check from recognizing the main module. The fixed demo replaced a worker and returned HTTP 200 from copies with spaces and a hash on Node.js 26.12.1. The reference checker and all seven tests passed, including the new path regression. [Node.js filesystem path and file URL conversion](https://nodejs.org/api/url.html#urlfileurltopathurl-options).

Chapter 78's original proxy forwarded a response one byte above the new 8 KiB teaching budget. The updated proxy accepted a multibyte response at exactly 8,192 bytes, returned 502 at 8,193 bytes and served the next request without retrying the oversized reply. It also cancels unread readiness bodies. In a clean `/tmp` copy on Node.js 26.12.1, all eleven tests, the reference checker and the standalone two-replica example passed.

Chapter 83's original replica sent `Connection: close` with every reply, so a controller check for actual connection reuse failed. From a clean `/tmp` copy on Node.js 26.12.1, the revised loopback example reused its pre-drain connection and returned HTTP 503 to new work on that socket in three runs. Each held request completed with HTTP 200, and each replacement served the next request. All eight tests passed, including the case that forcibly interrupts unfinished work at the shutdown deadline.

With Node.js 26.12.1 and `NODE_USE_ENV_PROXY=1`, Chapter 25's example originally exited 1 when Node.js sent its loopback request to the environment proxy. From a clean `/tmp` copy, the [onboarding proxy block](../README.md#loopback-and-http-proxies) preserved the existing exclusions and kept the requests local. After applying it, `npm start` and `npm test` passed in Chapters 25–28, and the Chapter 25 checker passed all 14 cases against the reference saved under the learner's filename. An instrumented proxy received zero connections. Separate shell checks covered unset, uppercase-only, lowercase-only and distinct uppercase and lowercase exclusion lists.

On November 28, the [course entry point](../README.md#start-here) ran from the root of a clean `/tmp` copy on Node.js 24.22.1. Chapter 1's example and checker passed before any package installation. All local paths and heading links in the revised entry point and Chapter 64 guide resolved. Following the provider links, Chapter 64 passed its example, 13 offline tests and the reference checker before installation, then passed its PostgreSQL test after `npm ci --ignore-scripts` using cached packages. The install resolved Cloudinary 2.11.0 and pg 8.23.1. Its disposable PostgreSQL project used a temporary subnet and was removed. Chapter 65's example, 11 offline tests and reference checker also passed. Neither chapter required a provider account for these runs.

On November 28, the [Chapter 59 Pub/Sub walkthrough](../chapters/59-pubsub-and-delivery-guarantees/lab.md#live-redis-transport-extension) ran from a clean copy in `/tmp` with Redis 8.2.11 and the disposable Chapter 56 Compose project. One shell started the service and published while a separate pseudoterminal subscribed. The first subscriber received ticket 12 and the other channel returned zero deliveries. Ctrl-C detached the subscriber, and the offline publication returned zero. A new subscriber received ticket 15 without a replay of ticket 14. The temporary Compose network used an unused subnet. The service and its network were removed after the run.

The [Chapter 82 signal block](../chapters/82-containers-and-runtime-resource-limits/README.md#824-signals-reach-a-process-not-a-promise) ran twice with Node.js 22.16.0 inside Docker. Both containers logged PID 1, handled `SIGTERM` and exited 0. A test wrapper withheld the readiness log on a third run and the block exited 1 at its deadline. The test verified that each container had been removed and removed the temporary image tag.

On November 28, the [Chapter 2 practice block](../chapters/02-installing-nodejs-with-nvm/README.md#follow-updates-or-record-a-version) ran twice from a clean copy in `/tmp` with nvm 0.40.8, Node.js 26.13.1 and npm 11.20.0. Both runs returned to the chapter directory and preserved the first run's notes. A separate Bash process loaded the temporary nvm installation and passed `nvm use` and `bash ../check.sh .` on the first practice directory. The new-attempt block also passed, including rejection and restoration of an invalid `.nvmrc`. These checks used the already installed runtime.

On November 28, a clean `/tmp` copy ran 50 starter-copy commands from 49 guides in 34 chapters. Each command copied the starter on first use and preserved an edited answer on the second use, in both `sh` and Bash. The old Chapter 18 command overwrote the edited answer in the control run. The Chapter 18 and 19 examples and both labs in each chapter ran on Node.js 26.12.1 and npm 11.20.0 after copying the reference implementations into the answer files and rerunning the setup commands. All 58 checker cases passed.

On November 28, the labs in Chapters [74](../chapters/74-dependency-and-pool-bottlenecks/lab.md), [75](../chapters/75-performance-debugging-laboratory/lab.md), [78](../chapters/78-replicas-and-load-balancing/lab.md) and [79](../chapters/79-stateless-request-handling/lab.md) ran from a clean copy in `/tmp` on Node.js 26.12.1. Each copied starter failed its candidate check, and each answer passed after receiving the reference implementation. Rerunning the copy command preserved the answer, and the original starter remained a failing comparison. The old in-place workflow made a reference test fail in both Chapters 78 and 79 because those tests rely on the original starter. With distinct answer files, all four examples and 36 reference tests passed.

On November 28, the Fastify labs in Chapters 41–49 ran from a clean copy in `/tmp` on Node.js 26.12.1 and npm 11.20.0. Each starter copy failed its behavior check. After copying the reference into the answer file, the checker accepted the answer, a repeat of the setup command preserved it, and `npm run test:starter` still rejected the unchanged baseline. All nine `npm test` checks passed. Chapters 47–49 reused the disposable PostgreSQL 18.6 fixture. Chapter 49 passed a second reference run and all six offline tests. A separate query confirmed the lab schemas were absent, and cleanup removed the Compose project. [Chapter 49 database setup](../chapters/49-login-sessions-and-tokens/README.md#495-put-the-session-behind-three-routes)

On November 28, ten SQL labs in Chapters 30–38 and 40 ran from a clean copy in `/tmp` against PostgreSQL 18.6. Chapters 30–33 and 35–38 now use `answer.sql`, with the separate answer paths in Chapters 34 and 40 also exercised. Each copied starter failed its check, each completed copy passed and running the setup command again preserved it. Each original starter still failed and each reference passed. A separate PostgreSQL query found no lab schemas after the runs. Cleanup removed the temporary container, network and volume. [Chapter 30 example](../chapters/30-relational-models-and-schemas/lab.md#run-the-checks)

On November 28, seven additional labs ran from a clean copy in `/tmp` on Node.js 26.12.1. Chapters 39, 53, 56, 59, 60, 61 and 76 checked a copied starter, then the same file after receiving the reference implementation. Repeating the copy command kept each completed answer, while the original starter still failed. The reference checkers and all 41 accompanying tests passed. Chapter 39 used PostgreSQL 18.6 and Chapter 56 used Redis 8.2.11. The Redis checker left an empty fixture, and both Compose projects were removed. [Chapter 39 lab](../chapters/39-connection-pools-and-overload/lab.md) · [Chapter 76 lab](../chapters/76-scaling-decisions-threads-processes-or-replicas/lab.md)

The [Chapter 69 profile block](../chapters/69-cpu-profiling-and-flame-graphs/README.md#693-read-the-profile-then-the-flame-view) ran twice on Node.js 24.22.1. The old block replaced the earlier `repeated.cpuprofile`. The updated block produced two directories with two nonempty profiles each. The first pair was byte-for-byte unchanged after the second run, and all seven profile tests passed.

On November 28, a fresh `/tmp` copy ran the scratch-directory blocks for Chapters 3 and 4 on Node.js 24.22.1 and npm 11.19.1. Running each block twice produced separate directories and preserved a file from the earlier attempt. In Chapter 3 the learner npm script and checker passed, the production-only install still ran the example, and the manifest mismatch failed until the original manifest was restored. The Chapter 4 JavaScript learner checker passed. The TypeScript demo returned to the chapter directory, its lab built the expected output in a fresh copy, and `waiting` caused `TS2322` until restored to `resolved`. The compiler came from the existing npm cache.

The Chapter 55 gate ran from the same course copy. A temporary test stored under an alternate filename was absent from the gate output. Adding the exercise test to `security.test.mjs` made it run by name, and the gate exited 0 with the supplied in-memory fixture.

On November 28, 2026, a clean `/tmp` copy reproduced incorrect working directories when moving from an example to the next exercise in Chapters 48, 72, 84 and 85. The updated steps were checked using Node.js 24.22.1 and npm 11.19.1. npm installs used cached packages and the committed or pending lockfiles.

- **Chapter 48:** `node example.mjs`, `npm ci` and `npm run test:offline` passed from the chapter directory, with four offline tests. The PostgreSQL reference checker passed twice. The starter returned 501 and the plaintext candidate failed the stored-hash check, both with exit 1. The disposable Compose stack used a temporary subnet override after the daemon exhausted its default pools. [Lesson](../chapters/48-registration-and-password-security/README.md#484-test-behavior-not-just-a-201-status).
- **Chapter 72:** The subshell ran `npm ci --ignore-scripts` and passed 3/3 OTLP export tests, then returned to the chapter directory. The next block passed 7/7 metrics tests, accepted the solution and rejected the starter for using raw ticket IDs. [Lesson](../chapters/72-metrics-and-distributed-tracing/README.md#inspect-real-opentelemetry-exports).
- **Chapter 84:** The HTTP demonstration and all 20 tests passed. From the same directory, a copy of the starter and the unchanged starter both failed on the already-reserved probe. The reference solution passed. [Lab](../chapters/84-overload-protection-and-fault-injection/lab.md).
- **Chapter 85:** `cd watt-app`, `npm ci --engine-strict --ignore-scripts`, `npm ls wattpm @platformatic/service --depth=0` and `PORT=3042 npm run build` passed. The `wattpm start` command behind `npm start` served `/health` from the loopback address, and the probe from the chapter directory succeeded on 80/80 requests. [Lesson](../chapters/85-platformatic-watt-as-an-optional-comparison/README.md#853-the-optional-watt-implementation).

On November 28, the [Chapter 55 capstone gate block](../chapters/55-security-review-and-ci-gates/README.md#run-the-capstone-release-gate) and the [Chapter 85 Watt startup block](../chapters/85-platformatic-watt-as-an-optional-comparison/README.md#853-the-optional-watt-implementation) ran from a clean copy in `/tmp` on Node.js 26.12.1. An invalid subnet made the real release gate exit 2 before provisioning any services. The old block left the shell in `capstone`, and the revised block preserved the Chapter 55 directory and the exit code. Watt installed from the cached lockfile dependencies, built and served `/health`. Its probe completed 80/80 requests. Ctrl-C closed port 3042 and returned the interactive shell to Chapter 85, where the lab reference passed all nine comparisons. This run exercised the capstone directory handoff through the early failure path.

On November 28, the [Chapter 56 walkthrough](../chapters/56-redis-data-structures-and-clients/README.md#563-run-a-disposable-redis-instance) ran from a clean copy in `/tmp` with Redis 8.2.11. Following the old order stopped Redis before the lab, so its checker exited 2. Plain `down` also left the image's anonymous `/data` volume behind. With cleanup moved after the lab, the example and reference passed, and the starter exited 1 for the missing expiry. Chapter 57 reused the same container. Its 11 offline tests and live reference passed, and its starter exited 1 for missing invalidation. The updated cleanup removed the container, its temporary network and the anonymous volume. [Compose cleanup](https://docs.docker.com/reference/cli/docker/compose/down/)

## Reusing the disposable Redis and PostgreSQL fixtures

In a clean `/tmp` copy, five commands in Chapters 56–58 were still waiting after eight seconds when a loopback listener accepted TCP connections and stayed silent. With a five-second socket idle timeout, all five returned `SETUP` and exit 2 within the same eight-second observation window. The same example and checkers then passed against Redis 8.2.11, including the Chapter 58 HTTP proxy check. All 13 targeted tests passed. The disposable database had zero keys at the end, and Compose removed its resources.

On November 28, 2026, a clean `/tmp` copy ran on Node.js 24.22.1, npm 11.19.1, Docker 29.10.1 and Compose 5.8.0. Temporary subnet overrides provided space in the local Docker daemon.

- **Redis readiness.** A temporary override delayed Redis startup by eight seconds. The original Compose file's `up -d --wait --wait-timeout 45` exited 0 while `redis-cli --raw ping` still reported connection refused. With the new health check, Compose waited and the first ping after it returned produced `PONG`. [Chapter 56 setup](../chapters/56-redis-data-structures-and-clients/README.md#563-run-a-disposable-redis-instance).
- **Redis handoff.** Chapters 56–58, 60, 61 and 81 each ran `npm ci` with their lockfiles and reused the same Redis 8.2.11 container. The Chapter 56 example and checker, Chapter 57's reference cache checker, Chapter 58's counter and HTTP proxy checkers, and all three BullMQ live demos passed. Chapter 57's starter failed on missing invalidation. `DBSIZE` returned zero after every chapter.
- **PostgreSQL handoff.** One disposable Chapter 29 service with a single password ran Chapter 64's `npm run test:postgres` (1/1, with a local provider double), followed by Chapter 74's `npm run measure:postgres`. Both pool sizes completed four requests and refused two. The peak checkout queue was two with a two-connection pool and zero with a four-connection pool. The same container served both runs. A final query confirmed that Chapter 64's schema was gone.

## Lab checker contract verification

Chapter 80's Worker pool ignored the `messageerror` event, leaving active and queued work pending. A controlled Worker substitute reproduced the retained slot in a clean `/tmp` copy. The fix routes the event through pool failure and propagates the original Error to both submissions. On Node.js 26.12.1 all eleven tests passed, including real Worker threads and loopback HTTP. The reference checker and standalone example also passed.

Chapter 82's original checker accepted candidates that used only the operator cap without a quota, assumed a fixed CPU period, or accepted unsafe Worker counts. The updated checker rejected all three from a clean `/tmp` copy on Node.js 26.12.1. The reference passed ten valid decisions and fourteen invalid inputs, the starter still failed on 1.5 CPUs, and all six tests and the standalone capacity report passed. The report ran outside a readable cgroup quota; the earlier Docker quota runs cover that separate path.

Chapter 86's original checker accepted candidates that ignored some required IDs, reordered unfinished IDs, or discarded unknown or duplicate records when the result was `fail`. The revised checker rejected all four in a clean `/tmp` copy on Node.js 26.12.1. It accepted the required error classes with empty messages. The reference, all eight tests and the standalone planning example passed, and the happy-path starter was still rejected.

Chapter 88's nine representative inputs missed reversed priority between database and outbox alarms and between release regression and queue backlog. The checker now enumerates all 64 signal combinations and 18 malformed records. It rejected both reversed priorities, omitted-field validation, mutation and whitespace-only reasons from a clean `/tmp` copy on Node.js 26.12.1. A one-character reason and the reference passed. All nine tests and the dry-run example passed.

Chapter 87's reference returned an infinite median when multiplying a large finite p95 delta by 100 before dividing. The revised calculation gave a finite 50% for the same synthetic reports. An expanded checker also rejected candidates that compared settings only within pairs, ignored the baseline's downstream peak, or rejected a completion rate exactly at 90% of the baseline. From a clean `/tmp` copy on Node.js 26.12.1, the reference and all nine chapter tests passed, the starter remained rejected, and the standalone experiment completed its three loopback pairs without errors.

Chapter 85's original checker accepted five candidates that ignored baseline errors or invalid records, skipped workload fields or returned the wrong reason when invalid records and failures overlapped. The updated checker rejected all five and accepted all 25 reference comparisons in a clean `/tmp` copy on Node.js 26.12.1. A concurrent native suite also exposed a timing-sensitive load-generator test. The revised test holds the first response until the fifth request arrives. It still rejects a controlled generator that runs requests in batches. The 43 native tests passed in three consecutive runs and the standalone example completed all 40 requests.

A regression in Chapter 84 showed that editing the returned permit's `probe` field could cause a completed recovery probe to leave the circuit stuck half-open. The circuit now records the admission decision beside the permit's generation. The new case failed with the original circuit and passed with the fix in a clean `/tmp` copy on Node.js 26.12.1. All 21 tests passed, the reference passed the lab checker, the starter still failed, and the standalone HTTP example released all active slots after the timeout.

Chapter 79's original checker accepted candidates that read a ticket before authentication or sent malformed credentials to the session store. It rejected a valid candidate with a different public 503 message. The updated checker rejected the two defective candidates and accepted the alternate wording and reference from a clean `/tmp` copy on Node.js 26.12.1. The starter still failed on revoked sessions. All ten chapter tests passed, and the standalone HTTP example verified distinct processes, replica replacement and HTTP 503 when the session service stopped.

Chapter 75's original checker accepted a candidate that retried a failed loader and gave Node.js exit 13 with no checker diagnostic when a candidate never settled after a rejection. The updated checker rejected both with exit 1 and a scenario-specific diagnostic in a clean `/tmp` copy on Node.js 26.12.1. The sequential starter still timed out on the overlap check. The reference and all ten chapter tests passed. The standalone experiment returned the same JSON for both implementations, HTTP 502 for both dependency failures and zero failed requests across all six measured windows.

Chapter 72's original metrics checker accepted candidates that collapsed the `1xx` and `5xx` status classes, skipped POST duration tracking, stopped recording after a snapshot, or ignored the route classification budget. The updated checker rejected all four from a clean `/tmp` copy on Node.js 26.12.1. The reference passed, the starter still failed for unbounded labels, all 27 local chapter tests passed, and the standalone example produced HTTP 200, 200 and 404 with linked downstream spans.

Chapter 71's original checker accepted candidates that sent a Buffer to `write`, returned a record different from the written one, accepted invalid logger options or replaced the original callback error. It rejected a valid candidate for its validation wording. In a clean `/tmp` copy on Node.js 26.12.1, the updated checker rejected the four defective candidates with scenario diagnostics and accepted both the reference and the alternate wording. The starter still failed on request ID isolation. The eight local tests, Fastify test and standalone example passed.

Chapter 70's original checker accepted candidates that replaced the original work error, skipped ID validation or permanently refused reused IDs. It rejected a valid candidate solely for its rejection wording. From a clean `/tmp` copy on Node.js 26.12.1, the revised checker distinguished all four, and accepted the reference. It also checked the default and exact byte limits. The starter still failed for retaining rejected work. All 12 tests passed, including a temporary V8 heap snapshot, and the standalone example left zero active entries in the fixed tracker.

Chapter 69's original checker accepted candidates that ignored the frame limit, used the wrong default limit, grouped by full URL, skipped percentage rounding or mislabeled anonymous functions. The updated checker rejected all five from a clean `/tmp` copy on Node.js 26.12.1. The reference passed, the starter still failed, all seven profile tests passed, and the standalone example created and removed both real V8 profiles.

Chapter 66's original checker accepted two controlled candidates that reported work when the queue was empty or drained multiple jobs in a single cycle. In a clean `/tmp` copy on Node.js 26.12.1, the updated checker rejected each candidate on the matching case. The reference passed all ten scenarios and the starter still failed on premature acknowledgement. Both standalone examples and all 16 tests passed, including the real child-process crash and recovery cases.

On November 28, the final three lab checkers in Chapters [86](../chapters/86-design-the-final-support-desk/lab.md), [87](../chapters/87-make-and-measure-an-improvement/lab.md) and [88](../chapters/88-production-runbook-and-final-review/lab.md) ran from a clean copy in `/tmp` on Node.js 26.12.1. All 26 suite tests passed. The earlier checkers returned exit 1 for a missing answer, and Chapter 88 accepted an extra argument. The updated checkers returned exit 2 for those setup cases and exit 1 for a broken candidate or an import error in an existing file. Chapter 86 still accepted correct error classes with empty messages. Chapter 88 still accepted a one-character reason and rejected a whitespace-only reason.

On November 28, the [Chapter 58 local checker](../chapters/58-rate-limiting-and-identity/lab.md) ran from a clean copy in `/tmp` on Node.js 26.12.1. The example and all six offline tests passed. The old checker rejected `./solution.mjs`, reported a missing file as a candidate failure and treated a candidate's `TypeError` as setup failure. The updated checker accepted both path forms, returned exit 2 for a missing file and returned exit 1 for the candidate error. The lab copy passed after receiving the reference implementation, the setup command preserved it on rerun and the original starter still exited 1.

On November 28, the [Chapter 60 producer lab](../chapters/60-bullmq-and-durable-job-queues/lab.md) and [Chapter 61 processor lab](../chapters/61-retries-idempotency-and-dead-letters/lab.md) ran from a clean `/tmp` copy on Node.js 22.16.0 and 24.22.1. All 14 tests passed on each version. The producer checker accepted a payload with the same fields in a different order and rejected candidates that lost the queue result, accepted invalid ticket IDs or replaced the original queue error. The processor checker rejected candidates that acknowledged early, omitted the acknowledgement or accepted a different job name. The old checkers gave the opposite result for these candidates. Both updated checkers accepted their reference and rejected the original starter for its intended defect. The separate live demos passed with Node.js 24.22.1, BullMQ 6.7.5, ioredis 6.1.0 and Redis 8.2.11. Each left zero Redis keys and the disposable Compose project was removed.

On November 28, the [Chapter 64 attachment lab](../chapters/64-object-storage-via-cloudinary/lab.md) ran from a clean `/tmp` copy on Node.js 22.16.0 and 24.22.1. Its example and all 13 offline tests passed on both versions. The checker accepted the reference, an implementation using ordinary validation errors, and one using `AggregateError` for incomplete cleanup. It rejected four candidates that had passed the previous checker. They persisted an extra provider field, omitted the cleanup error, accepted a mismatched receipt or copied the original insert error. The starter exited 1 for missing compensation. These runs used in-memory fixtures.

On November 28, the [Chapter 76 pool budget lab](../chapters/76-scaling-decisions-threads-processes-or-replicas/lab.md) and [Chapter 78 routing lab](../chapters/78-replicas-and-load-balancing/lab.md) ran from a clean copy in `/tmp` on Node.js 24.22.1 and 26.12.1. Both examples ran and all 17 tests passed on each version. The Chapter 76 checker rejected candidates that refused a zero reserve, accepted a fractional reserve or used an unsafe database ceiling. The Chapter 78 checker rejected the former policy and reference for accepting an empty replica slot. It also rejected candidates that accepted numeric IDs, failed to wrap the round-robin selection or returned an unsafe next cursor. The prior checkers accepted those candidates. The updated routing policy preserves the largest safe cursor when there is no selection and throws `RangeError` when a ready replica would require advancing it.

A subsequent run used a fresh copy in `/tmp` and Node.js 26.12.1. Both reference checkers, both examples and all 19 tests passed. Chapter 76's checker rejected two candidates accepted by the previous checker, one that allowed reserving more connections than the database limit and one that rejected a budget with exactly one connection left. Chapter 78's proxy previously opened a loopback listener with an empty replica slot. Its startup regression test now checks for `TypeError`.

On November 28, the [Chapter 72 metrics lab](../chapters/72-metrics-and-distributed-tracing/lab.md) and [Chapter 74 pressure lab](../chapters/74-dependency-and-pool-bottlenecks/lab.md) ran from a clean copy in `/tmp` on Node.js 24.22.1 and 26.12.1. Both examples ran and all 33 chapter-directory tests passed on each version. Chapter 72 now accepts `TypeError` without a message and accepts frozen snapshot copies. It rejects candidates that share editable boundaries or classify query-bearing paths as exact ticket routes. Chapter 74 rejects candidates that add phase percentiles, use the maximum as p95, invent queue latency for an all-overload window or throw a generic `Error` instead of `TypeError`. The prior checkers gave the opposite results. Both updated checkers accepted the reference, rejected the starter with exit 1 and returned exit 2 without a candidate.

On November 28, the [Chapter 77 cluster lab](../chapters/77-cluster-in-practice/lab.md) and [Chapter 80 Worker admission lab](../chapters/80-a-bounded-cpu-worker-service/lab.md) ran from a clean copy in `/tmp` on Node.js 24.22.1 and 26.12.1. Both examples ran and all 16 tests passed on each version. The updated Chapter 77 checker accepted the `./solution.mjs` path and rejected answers that allowed a cluster of 33 workers or a fractional restart budget. The Chapter 80 checker rejected answers that ignored capacity bounds or rejected an idle Worker because the queue was full. The previous checkers accepted all four incomplete candidates. A test-only failed bind in the Chapter 80 example reproduced `ERR_SERVER_NOT_RUNNING` in the previous example. The updated example closed its Worker pool and surfaced the original `EACCES` error.

On November 28, the [Chapter 75 overlapping-read lab](../chapters/75-performance-debugging-laboratory/lab.md) and [Chapter 84 probe lab](../chapters/84-overload-protection-and-fault-injection/lab.md) ran from a clean copy in `/tmp` on Node.js 24.22.1 and 26.12.1. Both loopback examples ran and all 30 tests passed on each version. The new Chapter 75 checker accepted a candidate that deferred both reads to the next event-loop turn and one that wrapped dependency errors with a cause. It rejected candidates that hid the ticket error or returned before activity was ready. The old checker gave the opposite results. The Chapter 84 checker rejected three candidates that the old checker passed. They mutated the snapshot, accepted an infinite opening time or admitted a probe only at the exact cooldown deadline. Both updated checkers accepted their reference, rejected their starter with exit 1 and returned exit 2 without an argument.

On November 28, the [Chapter 67 baseline lab](../chapters/67-performance-experiments-and-baselines/lab.md) and [Chapter 73 SLO lab](../chapters/73-latency-throughput-and-service-objectives/lab.md) ran from a clean copy in `/tmp` on Node.js 24.22.1 and 26.12.1. Chapter 67 ran three loopback example trials and passed 14/14 tests on each version. Chapter 73 ran its example and passed 10/10 tests on each version. The old Chapter 67 checker accepted reports with missing elapsed time or coerced sample outcomes. The old Chapter 73 checker accepted an incorrect p99, out-of-range statuses and an exclusive latency threshold. The updated checkers rejected all five candidates and accepted equivalent error-rate calculations with floating-point rounding differences. The starters exited 1 and checks without a candidate exited 2.

On November 28, the [Chapter 81 dispatch lab](../chapters/81-scaling-queue-consumers/lab.md) and [Chapter 82 CPU quota lab](../chapters/82-containers-and-runtime-resource-limits/lab.md) ran from a clean copy in `/tmp` on Node.js 24.22.1 and 26.12.1. Both offline examples ran and all 16 suite tests passed on each version. The Chapter 81 checker rejected the former reference for accepting a missing array entry, as well as candidates that allowed more than 16 consumers or fractional limits. The shared capacity function now rejects missing entries in both the model and the reference answer. The Chapter 82 checker rejected candidates that accepted fractional counts, accepted an invalid period with `max` or ignored the operator cap when a finite quota was present. The previous checkers accepted all six candidates. Both updated checkers accepted their reference, rejected their starter with exit 1 and returned exit 2 without an argument.

On November 28, the [Chapter 17 compression checker](../chapters/17-v8-libuv-and-the-native-worker-pool/lab.md) passed 15/15 and the [Chapter 62 transaction model](../chapters/62-the-dual-write-problem-and-outbox/lab.md) passed 7/7 from a clean copy in `/tmp` on both Node.js 24.22.1 and 26.12.1. Both examples ran successfully. The Chapter 17 checker rejected candidates that copied the original error or surfaced a later failure. The Chapter 62 checker accepted a candidate that used different wording for a failed insert and rejected candidates with an extra transaction, a hard-coded owner or a hard-coded status. The previous checkers had the opposite outcomes on those candidates. Chapter 62's separate strict-rejection demonstration also exited 0.

On November 28, 2026, five lab checkers were compared with their prior versions from a clean copy in `/tmp` using Node.js 24.22.1. Each checker accepted the reference and an alternative candidate, rejected the unfinished starter and caught a specific mistake that the prior checker had accepted.

| Chapter | Newly rejected candidate |
| --- | --- |
| [59](../chapters/59-pubsub-and-delivery-guarantees/lab.md) | Publishes an event before throwing on invalid input |
| [68](../chapters/68-nodejs-event-loop-metrics/lab.md) | Caps process CPU at 100% |
| [69](../chapters/69-cpu-profiling-and-flame-graphs/lab.md) | Silently coerces a fractional frame limit |
| [78](../chapters/78-replicas-and-load-balancing/lab.md) | Returns a copy of the selected replica |
| [87](../chapters/87-make-and-measure-an-improvement/lab.md) | Ignores a custom downstream budget |

The alternative candidates used different exception messages or explanation strings. Chapter 87 checks the error classes named by its lab, the decision for each failed requirement and the presence of a reason for an inconclusive result. The five existing test suites passed 38/38, including the loopback HTTP and CPU profiling tests. [Node.js assertion API](https://nodejs.org/api/assert.html#assertthrowsfn-error-message).

A separate clean `/tmp` copy on Node.js 24.22.1 checked the foundational labs. The Chapter 11 checker rejects even an absolute path to an existing file inside the fixture and accepts any `Error` for that case. Chapter 18 rejects negative and fractional Worker counts and verifies listener cleanup. Chapter 19 checks that stdout and stderr share one byte cap and that pipe errors wait for `close`. The three checkers accepted valid alternate wording. The prior checkers accepted a Worker candidate that skipped count validation and a child-process candidate that used separate output caps. The updated checkers rejected both. `npm test` passed in all three chapters, and Chapter 19's IPC suite also passed, for 66/66 tests across the runs.

The HTTP labs were checked from another clean `/tmp` copy on Node.js 24.22.1. Chapters 21, 23 and 24 passed 37/37 tests together. The updated checkers respectively rejected an extra response header, representation metadata on health responses and an exported body cap of 257 bytes. The previous checkers accepted those candidates. With a test-only delay of 100 ms before the client connected, Chapter 24's old interruption test needed an external six-second timeout. The updated test waited for the server to receive the request before disconnecting and passed with the same delay.

Chapters 9 and 10 passed `npm start`, `npm test` and their direct solution checkers in a clean `/tmp` copy on Node.js 24.22.1. The suites passed 10/10 and 12/12. The Chapter 9 checker rejected a candidate that used a microtask before the first batch. The Chapter 10 checker rejected a candidate that skipped sending the internal cancellation signal to active handlers. Earlier checkers accepted both. Chapter 10's old reference converted an `undefined` handler rejection into `AbortError`; the corrected pool keeps the original rejection value. It still signals active handlers, drains them and keeps the first failure if the caller cancels later. [AbortController abort reason](https://dom.spec.whatwg.org/#dom-abortcontroller-abort).

The [Chapter 7 checker](../chapters/07-promises-and-async-await/lab.md) now tests overlapping reads. A subprocess-only preload holds each fixture read until both have started. A sequential candidate with identical CLI output passed all 11 old checks and failed the new overlap check. From a clean `/tmp` copy on Node.js 24.22.1, the offline install and `npm start` passed, and both the reference and an alternate candidate using file URLs passed 12/12. Node.js 22.23.5 in a container without network access also passed 12/12 and rejected the sequential candidate. [Builtin module bindings](https://nodejs.org/api/module.html#modulesyncbuiltinesmexports).

Chapters 12, 14 and 15 passed their offline installs, `npm start` and `npm test` in a clean `/tmp` copy on Node.js 24.22.1, for 38/38 tests. A controlled Chapter 12 test reported a close failure alone and then forced both write and close failures. The old reference reported the close error for the second case. The corrected reference reported the write error, kept the old snapshot and removed the temporary files in both cases. Chapter 14 rejected candidates that coerced ticket IDs or forwarded a copy of an error. Chapter 15's writable preserved chunk types to check for one Buffer per result. It rejected a string-output candidate that had passed with automatic conversion. [ECMAScript try statement](https://tc39.es/ecma262/multipage/ecmascript-language-statements-and-declarations.html#sec-try-statement) · [Node.js Writable options](https://nodejs.org/api/stream.html#new-streamwritableoptions).

Chapters 18 and 20 passed 40/40 tests in a clean `/tmp` copy on Node.js 24.22.1 and again with Node.js 22.23.5 in a container without network access. With deterministic Worker substitutes, the old single runner and pool replaced an `undefined` job failure with a termination error. The old pool also left a Worker alive if cancellation happened during its factory call. The corrected implementations preserved the original failure, awaited termination and detached their listeners. In Chapter 20, the old timeline stored an entry when an earlier listener stopped it during the same emission. The corrected timeline stayed empty and kept the other listener subscribed. Both chapters' offline installs and examples passed on Node.js 24.22.1, including the Chapter 18 pool example. [Worker termination](https://nodejs.org/api/worker_threads.html#workerterminate) · [Node.js listener removal](https://nodejs.org/api/events.html#emitterremovelistenereventname-listener).

Chapter 19 passed 32/32 tests from a clean `/tmp` copy on Node.js 24.22.1 and in an offline Node.js 22.23.5 container. On Node.js 24, the offline install, report example and IPC example also passed. In controlled failure tests, the old report runner let a `kill()` exception escape the output listener. The old IPC runner resolved after a reply following disconnection or a synchronous send failure with value `undefined`. The corrected runners reject on `close`, preserve the first recorded failure and remove their listeners. [Node.js child process events](https://nodejs.org/api/child_process.html#event-close).

Chapters 24 and 26 passed 27/27 tests from a clean `/tmp` copy on Node.js 24.22.1 and in a Node.js 22.23.5 container using loopback only. Both offline installs and examples passed on Node.js 24. A fixture forced each example to bind an occupied loopback port. The former Chapter 24 example masked `EADDRINUSE` with `ERR_SERVER_NOT_RUNNING`. The updated examples reported `EADDRINUSE`. The Chapter 26 checker now tests the deadline while the only socket is busy and waits for the client's first body chunk before dropping the connection or completing a split UTF-8 character. It rejected two candidates that had passed previously, one with a socket-only deadline and one that decoded each chunk separately. [Node.js HTTP server shutdown](https://nodejs.org/api/http.html#servercloseallconnections).

## Fastify lab checker contract verification

On November 28, 2026, a clean `/tmp` copy ran Node.js 24.22.1, npm 11.19.1 and Fastify 5.12.8. In Chapters 41, 42, 45 and 46, `npm ci --ignore-scripts` and `npm test` passed. The shipped starters and deliberately incorrect candidates failed their behavior checks.

| Chapter | A candidate accepted by the prior checker and rejected by the updated one |
| --- | --- |
| [41](../chapters/41-fastifys-request-reply-model/lab.md) | Returns the wrong JSON error body for an invalid ID |
| [42](../chapters/42-plugins-encapsulation-and-dependencies/lab.md) | Requires an injected repository and fails on `buildApp()` |
| [45](../chapters/45-configuration-startup-and-graceful-shutdown/lab.md) | Starts closing the resource and lets the app finish shutdown before the resource is released |
| [46](../chapters/46-layers-without-unnecessary-abstraction/lab.md) | Lets Ajv coerce an array containing a valid status into a string |

The updated checkers also verify an 80-character title after trimming, separate ID counters, backward status transitions and independent default repositories. The tests use Fastify's injected HTTP requests and a controlled asynchronous resource. [Fastify hooks](https://fastify.dev/docs/latest/Reference/Hooks/#onclose) · [Fastify validation](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/#validator-compiler).

The [Chapter 43 lab](../chapters/43-runtime-schemas-and-typescript-boundaries/lab.md) additionally verified that titles of length 3 and 80 are accepted and length 81 is rejected. A disposable candidate allowing 81 passed the old checker and failed the updated one. In a clean `/tmp` copy on Node.js 24.22.1, `npm test` and `npm run typecheck` passed, and the invalid TypeScript example still reported `TS2322`.

## Chapter 55 — Pending hosted CI verification

The [manual workflow](../.github/workflows/capstone-release.yml) invokes the [local release gate](#verified-chapter-55--local-capstone-release-gate) with read-only repository permissions. Its YAML passed actionlint 1.7.12. The workflow still needs to reach the default branch and complete a run on GitHub-hosted infrastructure. [GitHub workflow dispatch prerequisites](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow).

## Chapter 64 — Pending live Cloudinary verification

The [local PostgreSQL rehearsal](#verified-chapter-64--postgresql-attachment-reconciliation) covers durable operation records, confirmed failure, unknown commit and cleanup. Live provider verification requires an owner-approved disposable Cloudinary environment and controlled test images. Verify the real SDK upload and deletion responses, authenticated delivery, signed access and denial without authorization, unique public IDs, and bounded staging cleanup with no customer data. For ambiguous provider outcomes, compare the provider state with the operation record before deleting the asset. Record only sanitized results and remove any test objects after the rehearsal.

## Chapter 65 — Pending genuine Google OIDC, browser and PostgreSQL verification

By the owner's 2026-11-17 direction, **Chapter 65 has been restored to its original 11 files**. Historical entries in [the progress log](README.md) mention later experiments now absent from `main`; those are kept in the maintainer's private archive of the earlier history. Do not attempt to execute removed HTTP, RSA, IPC, session, SDK-adapter or PostgreSQL exercise files.

The restored [offline model was rerun](#verified-chapter-65--restored-offline-model) on November 28, 2026. Its 11/11 tests and the original checker behaved as documented.

**Live integration still not established:** use a disposable Google OAuth client and registered HTTPS callback to verify browser binding, `state`, `nonce`, PKCE, genuine Google-signed ID tokens and issuer/audience/expiry checks, replay denial, provider failures and protected local session issuance/revocation. Use verified Google `sub` for identity mapping rather than email. Test a disposable PostgreSQL 18 unique `(provider, subject)` constraint during concurrent first logins and atomic one-time shared state consumption across application processes. These components are **not implemented by the restored offline model**; any future integration work needs a separate justified implementation and owner approval, not a claim that the original model proves it. Do not test with production credentials. Record actual commands, versions, errors, negative cases and cleanup. Chapter 65 stays **PARTIAL**, and this queue entry must not be used to restart its feature-expansion loop.

## Previously verified integrations

The following reproduction instructions are retained for earlier successful checks. They are not new pending tasks unless a concrete defect or relevant change requires retesting.

## Verified Chapter 55 — local capstone release gate

Docker Compose 5.8.0 initially treated the gate's hard-coded colon as part of a filename when the terminal used `COMPOSE_PATH_SEPARATOR=';'`. The updated gate uses the same separator for its base and network-override files that Compose uses to read them. Both the colon and semicolon configurations resolved the requested subnet. The full guide command passed from a clean `/tmp` copy with the semicolon setting and a colon in the temporary directory's path. The registry audit, live tests, Redis restart and final cleanup all passed.

A follow-up in a clean `/tmp` copy reproduced exit 0 and a final `PASS` when removal of the temporary network override failed. With the fix, controlled file and directory removal failures each produced a cleanup diagnostic and exit 1 after otherwise successful checks. When a controlled earlier check exited 7, the gate preserved exit 7 and omitted the final `PASS`. The full guide block also passed on Node.js 26.12.1. The registry audit reported zero known vulnerabilities, both live capstone tests passed, and checks after exit confirmed the override, containers, network and volumes were gone.

On November 28, 2026, [`npm run verify:release`](../chapters/55-security-review-and-ci-gates/README.md#run-the-capstone-release-gate) ran from a clean copy in `/tmp` on Linux x86_64 with Node.js 26.13.1, npm 11.20.0 and Compose 5.8.0. The offline stage passed three tests and six security boundaries. A clean `npm ci --ignore-scripts --no-audit --no-fund` installed 78 packages. `npm audit --audit-level=high --no-offline` reported zero known vulnerabilities for the installed tree on that run. The Compose daemon used an unused temporary subnet supplied through `CAPSTONE_RELEASE_SUBNET`.

The real capstone API checked missing and expired sessions (401), cross-owner reads, edits and deletes (404), forged-role admin requests (403), a PATCH containing a forbidden field (400), and stale admin updates (409). Owner and admin response fields matched their contracts. PostgreSQL snapshots showed that rejected requests changed neither the ticket nor its outbox. The recovery drill also passed its Redis outage and worker restart scenarios.

With npm configured for cached installs and an unreachable registry, installation still passed from cache. The audit attempted a network request, reported `ECONNREFUSED` and exited 1 before the Docker stage. An invalid subnet input exited 2. A temporary copy with a deliberately incorrect HTTP assertion stopped the gate after the live test failed. Docker inspection found no leftover container, volume or network after either the successful or failing live gate.

The independently verified [Chapter 54 checker](#verified-fastify-and-postgresql-workflows) also covers its original lesson adapter and disposable schema. The release gate is a local check. The remaining hosted CI verification is tracked above.

The manual workflow's command also passed from a fresh `/tmp` copy with its pinned Node.js 26.13.1 version. The local run used the disposable subnet override and removed its containers, network and volumes on success.

## Verified Chapter 64 — PostgreSQL attachment reconciliation

From a clean copy in `/tmp`, a denied Chapter 64 request originally returned 403 with an open staged file descriptor. The revised workflow preserved 403 and closed the file without calling storage. A regression test also confirmed that a failed pending-operation write destroys the staged stream and propagates the original error. The standalone example, reference checker, all 15 offline tests and the PostgreSQL 18.6 reconciliation test passed. The starter failed at its expected missing cleanup. The PostgreSQL test used a local provider double and removed its schema.

On November 28, the [Chapter 64 stream check](../chapters/64-object-storage-via-cloudinary/lab.md#extension--two-ways-for-a-stream-to-stop) opened a real local source file and simulated a synchronous `upload_stream()` error. The earlier adapter propagated the original error and left the file stream open. The updated adapter propagated the same error and the stream emitted `close`. All 14 offline tests passed in strict unhandled-rejection mode on Node.js 22.16.0 and 26.12.1 from a clean copy in `/tmp`. The example, reference checker and PostgreSQL 18.6 reconciliation also passed on Node.js 26.12.1 using the local uploader double. The lab schema and Compose project were removed. [Node.js readable stream cleanup](https://nodejs.org/docs/latest-v22.x/api/stream.html#readabledestroyerror)

On November 28, the [Chapter 64 receipt check](../chapters/64-object-storage-via-cloudinary/lab.md) ran from a clean copy in `/tmp` on Node.js 26.12.1 and PostgreSQL 18.6. The previous workflow accepted a synthetic receipt whose asset ID was an object. The updated workflow rejected it and left the operation pending, with the simulated asset present and no attachment metadata or deletion. The PostgreSQL test passed twice after failing against the previous workflow. The offline example, all 13 offline tests and the updated reference checker passed. The checker rejected the previous reference and the starter. The lab schema and Compose project were removed. The uploader was a local test double. [Cloudinary upload response](https://cloudinary.com/documentation/image_upload_api_reference)

On November 28, 2026, the [Chapter 64 rehearsal](../chapters/64-object-storage-via-cloudinary/README.md#reconcile-with-postgresql) ran from a clean copy in `/tmp` on Linux x86_64. Node.js 26.13.1 and npm 11.20.0 installed the lockfile with `npm ci --ignore-scripts`. The installed Cloudinary 2.11.0 package loaded and exposed the expected uploader methods. pg 8.23.1 ran against PostgreSQL 18.6 in Compose 5.8.0, using a temporary network override. The live database check used the streaming adapter with a local provider double.

`npm run test:postgres` and `node --unhandled-rejections=strict --test postgres.test.mjs` passed. An unauthorized actor created neither an object nor an operation. PostgreSQL reported `23505` on a duplicate asset record and rolled back its metadata. A second connection saw `cleanup_required` before object removal. An unconfirmed deletion kept that state and a retry reached `cleaned`. The fixture discarded the replies to real commit and rollback commands. Both attempts initially kept their uploaded objects. The independent connection found an attachment for the committed case and a `pending` record for the rolled-back case. The checker then cleaned up only the confirmed rollback. A simulated lost upload reply left a `pending` ID.

Both runs removed their test schema. A negative run with a pre-existing schema exited 1 and preserved its marker row. The disposable container, volume and network were removed. The 13 offline tests passed in normal and strict modes, the original example produced its three lines, and the lab checker accepted the solution and rejected the starter for missing cleanup. No Cloudinary API calls or signed delivery checks ran.

## Verified Chapter 65 — restored offline model

On November 28, 2026, Node.js 26.13.1 ran the existing Chapter 65 code from a clean copy in `/tmp` on Linux x86_64. From the chapter directory, `node example.mjs` showed a code request using PKCE S256, one local session for user 7, and a rejected second callback. Both `node --test flow.test.mjs` and `node --unhandled-rejections=strict --test flow.test.mjs` passed 11/11. The candidate checker accepted `solution.mjs` with exit 0, rejected `starter.mjs` with exit 1 for silent email linking, and printed usage with exit 2 when no candidate was given. All chapter MJS files passed `node --check`.

These checks exercise the restored fixtures and control-flow rules. The simulated provider does not establish Google's identity, verify a real signature, or exercise browser cookies and shared database state. [Google's authorization-code flow](https://developers.google.com/identity/openid-connect/openid-connect) and [ID-token verification guidance](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token) describe the live prerequisites.

## Verified capstone request logs

On November 28, 2026, a clean copy in `/tmp` passed Chapter 71's nine tests and the capstone logging check on Node.js 26.13.1 with Fastify 5.12.8. The tests ran with deprecations treated as errors. The capstone image built with the shared Chapter 71 module, and its Node.js 22.23.5 process passed the same logging check.

The capstone test sent concurrent requests returning 200, 500, 400 and 404. Each returned its own server-generated request ID, which matched an allow-listed response log with a route template, status and elapsed time. The handled database error had a separate event with the same ID and a short error code. Incoming IDs, authorization and cookie values, raw ticket paths, query text, bodies and internal error text stayed out of the recorded JSON. [Fastify LogController reference](https://fastify.dev/docs/latest/Reference/Server/#logcontroller).

The full `npm run verify:release` gate passed with PostgreSQL and Redis. Its recovery test also matched the real `/ready` response header to the child API process's JSON log. The temporary Compose stack was cleaned up.

## Verified Chapter 72 — OpenTelemetry exports over HTTP

A clean `/tmp` copy on Node.js 26.12.1 reproduced all three test failures when `NODE_USE_ENV_PROXY=1` pointed HTTP traffic to a closed loopback port. With the fix, the parent test uses a direct HTTP agent and the child services exclude loopback from their inherited proxy settings. After `npm ci --ignore-scripts`, all three tests passed with the normal environment and all three passed again with an instrumented local proxy. The proxy received zero TCP connections. The documented subshell also returned to the chapter directory when the drill finished. [Node.js built-in proxy support](https://nodejs.org/api/http.html#built-in-proxy-support).

On November 28, 2026, the [Chapter 72 drill](../chapters/72-metrics-and-distributed-tracing/README.md#inspect-real-opentelemetry-exports) passed from a clean copy in `/tmp` on Linux x86_64. Node.js 26.13.1 and npm 11.20.0 ran `node example.mjs` and `node --test ./*.test.mjs` (27/27). The reference checker exited 0. The starter exited 1 for recording raw ticket IDs.

From the chapter's `otel/` directory, `npm ci --ignore-scripts` installed the locked OpenTelemetry API 1.10.0, Node SDK and OTLP HTTP/JSON exporters 0.301.2, and tracing and metrics SDKs 3.1.1. All three integration tests passed twice on Node.js 26.13.1, including one run with conflicting parent `OTEL_*` variables that the fixture isolated from its children. All three also passed on Node.js 22.23.5 inside a container with no external network access.

The checker read actual OTLP payloads. Distinct process IDs and matching trace and parent span IDs confirmed the two API-to-lookup links. Public headers were ignored, a malformed direct lookup header created a new root, and an omitted internal header broke the link while both handlers still succeeded. The counter and histogram each recorded two observations under the ticket route template and one under `other`. Stopping the lookup produced HTTP 502, an exported error span and a `5xx` count. Stopping the receiver produced real connection refusals in both processes while the client still received HTTP 200. Child processes and listeners closed after each test. The receiver is a loopback inspection fixture that keeps its payloads in memory.

## Verified Chapter 74 — checkout on a real PostgreSQL pool

In a clean `/tmp` copy with PostgreSQL 18.6, a temporary loopback proxy completed PostgreSQL startup and then withheld query replies. The Chapter 39 example, its checker and the Chapter 74 measurement all exceeded eight seconds before the change. With a four-second client query deadline, Chapter 39's commands returned `SETUP` and exit 2. Chapter 74 returned exit 1 without printing any measurement rows. All three commands passed when the proxy forwarded replies, including the Chapter 39 check for PostgreSQL's own statement timeout. All ten targeted tests passed, and Compose removed the project and its resources.

On November 28, 2026, the [Chapter 74 pool example](../chapters/74-dependency-and-pool-bottlenecks/README.md#measure-checkout-on-a-real-postgresql-pool) passed from a clean copy in `/tmp` with Node.js 26.13.1, npm 11.20.0, pg 8.23.1 and PostgreSQL 18.6 on Linux x86_64. Docker 29.10.1 and Compose 5.8.0 ran the disposable database. A temporary network override supplied a free subnet because the daemon had exhausted its automatic address pool.

After a clean `npm ci`, `npm test` passed 6/6. The original `node example.mjs` offered six requests, completed four and refused two. The reference checker exited 0 and the starter exited 1 for hiding a refusal. Two runs of `npm run measure:postgres` each offered six requests for each pool capacity and recorded four successes, two admission refusals and zero failed queries.

| Run | Pool capacity | Peak waiting | Checkout p95 (ms) | Query p95 (ms) | Total p95 (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 2 | 2 | 56.08 | 53.20 | 103.29 |
| 1 | 4 | 0 | 1.32 | 48.51 | 49.63 |
| 2 | 2 | 2 | 66.91 | 63.08 | 114.32 |
| 2 | 4 | 0 | 2.26 | 48.06 | 49.17 |

Each p95 summarizes four completed attempts using deliberately delayed read-only SQL. These timings describe this local burst. A container-side `pg_stat_activity` check found zero lab connections after the runs. A missing password exited 2. With PostgreSQL stopped, the script printed a setup hint and the connection refusal, then exited 1. The disposable container, volume and network were removed.

A follow-up in a clean `/tmp` copy on Node.js 26.12.1 verified the updated command. Before the fix, a controlled failure to warm the four-connection pool left the two-connection result on stdout. The same case now exits 2 and prints no measurements. A controlled pool close failure exits 1 with no measurements. Missing dependencies, a missing or wrong password, and stopped PostgreSQL exited 2. On PostgreSQL 18.6, the six offline tests passed and two measurement runs printed both expected rows. Each pool handled four of six offered requests, with peak waiting counts of two and zero. PostgreSQL reported zero remaining lab connections. The disposable Compose project was removed.

## Verified persistent outbox and process recovery

With Node.js 26.12.1 and `NODE_USE_ENV_PROXY=1`, the original capstone HTTP helper sent a loopback request to the configured proxy port and failed. The updated helper uses a direct HTTP agent. A local probe verified JSON request bytes, response headers, the empty HTTP 204 response and connection reuse. From a clean copy in `/tmp`, the two recovery-suite tests, four load windows with 48 successful requests each, the restore rehearsal and the local deployment checker passed with an instrumented environment proxy. It received zero connections during each exercise. The verification projects were removed after the checks.

On November 28, the [recovery-to-manual walkthrough](../capstone/README.md#explore-the-running-app) ran from a clean `/tmp` copy with Node.js 24.22.1, npm 11.19.1, PostgreSQL 18 and Redis 8.2.11. The recovery block passed both tests and the disposable project was removed before the manual project started. In the manual project, `npm start`, `npm run relay` and `npm run worker` ran as separate local processes. The API returned HTTP 200 for readiness, and the learner registered accounts, created and read a ticket, and advanced its status with the relay stopped. PostgreSQL showed one pending event and zero receipts before the relay restarted, then one published event and one receipt. Both sessions logged out, the processes stopped and the two projects left no Compose resources behind. Installs used the existing npm cache and Compose used a temporary network override. A separate shell probe confirmed the recovery block skips `npm test` when Compose fails to start.

On November 28, 2026, the [local capstone](../capstone/README.md#run-the-recovery-drill) passed from a clean copy in `/tmp` on Linux x86_64 with Node.js 26.13.1, npm 11.20.0, PostgreSQL 18.6, Redis 8.2.11 and BullMQ 6.7.5. The commands used a clean `npm ci`, a fresh Compose project, `npm test` and a separate `psql` query inside the container. The Docker daemon had exhausted its default subnet pool, so the temporary copy used a Compose network override. The verification project, containers, network and volumes were removed after the check.

The API preserved the ticket and its committed outbox event across a Redis outage and an API restart. An outbox insert failure rolled back the ticket update. An owner edit persisted and advanced the ticket timestamp. Cross-owner edits, non-admin status changes and the stale admin update were refused. Two replacement relays competed for a single expiring claim after the first relay exited following queue acceptance. A worker exited after recording a receipt, and BullMQ recovered its stalled job. The final database query found one published `in_progress` event and one receipt with two worker attempts. A separate `resolved` event stayed unpublished with six failed publication attempts. The check also rejected a queued payload containing a private field. The delivery effect is a local SQL receipt.

The standalone [Chapter 62 SQL checks](../chapters/62-the-dual-write-problem-and-outbox/README.md#624-observe-the-boundary-in-disposable-postgresql) passed twice on PostgreSQL 18.6 with `sh verify-live.sh`. Temporary tables confirmed the atomic ticket update and intent insert, rollback, owner denial and the identified failure of the unsafe two-commit example. The [Chapter 66 offline drill](../chapters/66-failure-recovery-integration-lab/README.md#662-run-the-complete-offline-drill) remains available for readers without Docker.

The subsequent diagnostics check used a clean `/tmp` copy and the same PostgreSQL image in a dedicated Compose project with a temporary subnet and no published database port. The previous checker returned exit 2 for a syntax error in either fixture. The updated checker returned 2 before the database started, 1 for either SQL error, unexpected result markers or an unsafe fixture that finished successfully, and 0 twice with the two original fixtures. With `VERIFY_SQL_DEBUG=1`, the failed runs showed the PostgreSQL syntax error or the expected and actual markers. A separate session confirmed both temporary tables were gone.

On November 28, the copyable [manual capstone HTTP sequence](../capstone/README.md#create-and-inspect-a-ticket) ran from a clean copy in `/tmp` on Node.js 26.12.1 with disposable PostgreSQL and Redis. The commands registered both accounts, promoted only the training admin, created and read the owner's ticket, and advanced it with the admin token. With the relay stopped there was a pending outbox row and no receipt. Restarting the relay produced one receipt, and the two logout calls succeeded. A second project ran the same HTTP commands with the worker stopped, then [restored the archive](../capstone/RESTORE.md#follow-the-restore-by-hand). The destination returned the in-progress ticket to the saved owner token and HTTP 404 to the saved admin token on the owner route. The restored notification still had no receipt. Both projects, their volumes and the test archive were removed. The replay step is covered by the earlier rehearsal below.

## Verified capstone workload and relay pacing

On November 28, 2026, the [capstone load exercise](../capstone/LOAD.md) ran from a clean copy in `/tmp` with Node.js 26.13.1, npm 11.20.0, PostgreSQL 18.6, Redis 8.2.11, BullMQ 6.7.5 and Compose 5.8.0 on Linux x86_64. A clean `npm ci --ignore-scripts` and `npm run measure` used the loopback API and separate relay and worker processes. The disposable Compose network used a temporary subnet override.

Each window issued 24 authenticated reads and 24 admin writes using eight clients and the same four-connection API pool. All 192 measured responses passed their body and status checks. Warm-ups and authorization checks stayed outside the measurements. A stale admin write returned 409 in each window.

| Window | Relay waits | HTTP requests/s | HTTP p95 (ms) | Peak API pool waiting | Receipt p95 (ms) | All jobs complete (ms) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | after every attempt | 353 | 47.99 | 4 | 5879 | 6342 |
| 2 | when idle or after error | 399 | 29.84 | 3 | 267 | 457 |
| 3 | when idle or after error | 429 | 32.04 | 3 | 309 | 451 |
| 4 | after every attempt | 545 | 22.38 | 3 | 5968 | 6378 |

The sampled oldest unpublished age reached 6.12–6.21 s with the earlier relay and 0.26–0.29 s with the current default. The API recorded 75.7–153.6 ms CPU time and 77.1–80.3 MiB RSS across the four windows. Event-loop delay p95 was 10.2–13.1 ms with a 10-ms sampling interval and only 7–12 samples per window. HTTP timings varied between windows. The clear difference in this burst was when committed notifications reached their simulated delivery receipts.

An independent SQL query found 100 published outbox events and 100 receipts, including four warm-ups, with at most one worker attempt per receipt. Starting the benchmark on that populated database then exited 1 with a setup hint. An unknown relay pace exited 2. The exercise stack and volumes were removed. These are local measurements of a bounded workload and a SQL-backed delivery effect.

The existing crash recovery and backup/restore checkers passed on separate fresh Compose projects with the new relay default.

## Verified capstone local container deployment

On November 28, 2026, the [deployment rehearsal](../capstone/DEPLOY.md) ran from a clean copy in `/tmp` on Linux x86_64 using Docker Compose 5.8.0, Node.js 22.23.5 inside the image and Node.js 26.13.1 on the host for the checker. The image built from the capstone lockfile. A direct image inspection found exactly 14 imported lesson modules under `/course/chapters`. A synthetic `.env` placed in an included lesson directory was excluded. The rehearsal used a temporary Compose subnet override.

`docker compose up -d --build --wait` started the API, relay, worker, PostgreSQL and Redis. `node deploy.check.mjs` confirmed that only the API had a host port and all three Node roles ran with non-root UIDs. The API stayed ready and accepted a status change while Redis was stopped. The relay retried an unpublished outbox event. After Redis returned, an independent PostgreSQL query found `1|in_progress|1` for ticket, status and receipt attempts. Stopping the API exited 0, and the original session could read the updated ticket when the container restarted. The disposable containers, volumes, network and local image tag were removed. External routing, TLS and rollout behavior remain specific to the target environment.

The host-process path also passed the full `npm run verify:release` gate in a separate project.

## Verified capstone backup and restore

From a clean `/tmp` copy, the earlier replay command returned exit 0 with `UPDATE 0` for a missing event. The updated guide block exited 1 for a missing, delivered, already pending or previously reset event. It also exited 1 for a nonempty destination Redis and for a controlled PostgreSQL failure, with separate messages. When Redis was empty, the eligible event's publication marker and attempts were reset. SQL checks confirmed the other rows and the existing receipt were preserved. The disposable project was removed.

The original manual schema check printed `f` and returned exit 0 on a populated destination. From a clean `/tmp` copy, the revised guide block exited 1 and preserved a sentinel row on that PostgreSQL destination. After the fixture schema was removed, the same block restored the mode-0600 archive into the empty database and the archived account was present. With a controlled Compose cleanup failure, the original interactive commands deleted the archive and returned exit 0. The revised cleanup preserved the file and returned the Compose status. Successful live cleanup removed the archive and all four disposable volumes.

On November 28, the [manual replay commands](../capstone/RESTORE.md#decide-which-notifications-to-replay) ran from a clean copy in `/tmp` on Node.js 26.12.1 with disposable PostgreSQL and Redis. A sentinel key made the replay block exit 1, preserving the Redis key and the event's publication marker. After removing the test key, the block printed the reviewed event ID and `UPDATE 1`. A repeat while the event was pending printed `UPDATE 0`. The new receipt query was initially empty. After starting the destination relay and worker, it returned the selected event with one attempt. The source still had a published event with zero receipts. Cleanup removed the four volumes, project and archive.

On November 28, a clean `/tmp` copy ran the [load comparison](../capstone/LOAD.md), automatic restore, and [manual restore](../capstone/RESTORE.md#follow-the-restore-by-hand) in that order on Node.js 24.22.1, PostgreSQL 18 and Redis 8.2.11. All four load windows completed 48 HTTP requests and produced 24 receipts each. The automatic restore rejected a truncated archive, then passed. The manual run retained the source project and followed the linked HTTP instructions with the worker stopped. The archive had mode `0600`. The empty destination restored the owner's session, returned 200 for the owner and 404 for the other account, and recorded one receipt after the selected event was replayed. The source still had zero receipts. A simulated dump failure skipped destination startup. The test used cached dependencies and a temporary Compose subnet. Cleanup removed the three projects and the private archive.

On November 28, 2026, the [capstone restore rehearsal](../capstone/RESTORE.md) passed from a clean copy in `/tmp` on Linux x86_64 with Node.js 26.13.1, npm 11.20.0, PostgreSQL 18.6, Redis 8.2.11, BullMQ 6.7.5 and Compose 5.8.0. A clean `npm ci --ignore-scripts` and `npm run test:restore` ran against a disposable Compose project with separate source and destination volumes. The Docker daemon needed a temporary network override after exhausting its default subnet pool. PostgreSQL utilities ran inside the containers.

The 12,550-byte custom archive listed the outbox. A truncated copy failed with an archive-read error, and the destination schema remained absent. The valid archive restored in one transaction. The destination API returned 200 from readiness and honored Alice's restored session, returned 404 for Bob and for a ticket created after the dump, and accepted new writes using the restored identity sequence and timestamp trigger. Mistyping the CLI target exited 2.

An independent destination query found three published outbox rows and one receipt per event, each with one attempt. The receipt already present at backup time was preserved. The separate destination relay and worker delivered the unpublished event and replayed the reviewed published event missing its Redis job. The source outbox and queue retained their earlier state. The measured dump and restore commands took 583 ms and 338 ms, respectively, for the tiny archive. The dump file, four volumes and Compose services were removed. This trial exercises logical restore and a SQL-backed delivery effect on a local stack.

The existing capstone recovery checker also passed with `npm test` on a fresh default stack. Chapter 88's `node --test runbook.test.mjs` passed 9/9.

## Verified capstone handoff from deployment to manual restore

From a fresh copy in `/tmp`, the original deployment checker command failed to load its two Compose files with `COMPOSE_PATH_SEPARATOR=';'` in the terminal. The revised command passed the full local deployment checker on Docker Compose 5.8.0. After it returned, the terminal still had the semicolon separator and no `COMPOSE_FILE`. The deployment resources were removed and the next Compose configuration selected the restore services without loading the API override.

On November 28, 2026, a clean copy in `/tmp` used Node.js 24.22.1, npm 11.19.1 and Docker Compose 5.8.0 with a temporary subnet override. The original deployment instructions exported `COMPOSE_FILE`, which made a later base `docker compose config` include the API, relay and worker and omit the two host dependency ports. The updated [deployment guide](../capstone/DEPLOY.md) selected both files explicitly. The deployment checker passed and the next project in the same shell selected just PostgreSQL and Redis. [Compose file selection](https://docs.docker.com/compose/how-tos/environment-variables/envvars/#compose_file).

The [manual restore](../capstone/RESTORE.md#follow-the-restore-by-hand) started the source API and relay with the worker stopped, then recorded a published event with no receipt. The private archive had mode `0600`. The destination schema was absent before the restore, the owner received HTTP 200 with the restored session, and the other account received 404. With an empty destination Redis, the replay SQL reset the chosen event and the destination worker recorded one receipt on its first attempt. The source still had no receipt. The archive and both Compose projects were removed.

## Verified PostgreSQL examples and SQL labs

From a clean `/tmp` copy with PostgreSQL 18.6 and no host `psql`, the ten examples and reference checkers in Chapters 30–38 and 40 passed with both the default Compose project and a custom project selected through `DESK_PG_PROJECT_NAME`. On the custom project, the old Chapter 38 example could not find the running `db` service and the old Chapter 30 checker exited 2. The revised Chapter 38 two-session walkthrough reached the expected revisions and SQLSTATE `55P03`, and cleanup succeeded after the held session disconnected. All 24 Chapter 30 offline tests passed, including project selection. Both disposable projects and their volumes and networks were removed.

In a clean `/tmp` copy on Node.js 26.12.1, the Chapter 39 standalone example previously counted six query failures when PostgreSQL was stopped or a different port was configured. The updated example exited 2 before the burst with a missing install, stopped database, wrong port or wrong password. On disposable PostgreSQL 18.6 it reported eight offered, six completed, two rejected and zero failed. Four admission tests and the live reference checker passed, and the unbounded candidate exited 1. A controlled post-setup query failure exited 1 and released all six acquired clients. The disposable Compose project was removed.

On November 28, the [Chapter 30 checker](../chapters/30-relational-models-and-schemas/lab.md#run-the-checks) passed 23 offline tests from a clean copy in `/tmp` on Node.js 26.12.1. The earlier checker exited 1 when the database was stopped and when the schema already existed. The updated checker exited 2 in both cases and preserved the existing schema. On PostgreSQL 18.6 it exited 1 for the starter, both incorrect fixtures and a SQL error in a practice file. The reference and its copied answer exited 0. An independent query confirmed rollback, and the temporary Compose project was removed. [psql exit status](https://www.postgresql.org/docs/18/app-psql.html#APP-PSQL-EXIT-STATUS)

On November 28, the [Chapter 34 pagination lab](../chapters/34-ordering-and-pagination/lab.md) ran from a clean `/tmp` copy with PostgreSQL 18.6. The reference still returned the same twelve ticket IDs and passed twice. Three temporary candidates omitted the owner condition from the second cursor page, third cursor page or reviewed list. The former fixture accepted each candidate. The updated fixture rejected each with an unexpected-row failure and a separate query confirmed that rollback removed `desk_ch34_lab`. The example passed, the supplied negative cases exited 1 and a stopped database exited 2. The disposable Compose container, network and volume were removed.

On November 28, the [Chapter 35 joins lab](../chapters/35-relationships-and-joins/lab.md) ran from a clean copy in `/tmp` against PostgreSQL 18.6. The example ran, the reference passed twice and the starter and both supplied incorrect candidates exited 1. The new fixture adds an urgent-only ticket for user 1 and an untagged ticket for user 2. It rejected three queries the earlier fixture accepted. They treated any tag as billing, treated tickets without billing as untagged, or listed untagged tickets across both owners. A separate query confirmed rollback after each of these rejections.

On November 28, the [Chapter 36 aggregation lab](../chapters/36-aggregates-and-subqueries/lab.md) ran from a clean copy in `/tmp` against PostgreSQL 18.6. The example ran, both reference runs passed and the starter and supplied incorrect candidates exited 1. The original fixture accepted a query that filtered out in-progress tickets before counting statuses and another that used `HAVING COUNT(*) > 3`. The new fixture has an owner with exactly three tickets, all in progress. The checker rejected both queries for wrong results. A separate query confirmed rollback, and the temporary Compose project was removed.

On November 28, the [Chapter 37 indexes lab](../chapters/37-indexes-and-explain/lab.md) ran from a clean copy in `/tmp` against PostgreSQL 18.6. The example ran, both reference runs passed and the starter and supplied incorrect candidates exited 1. A variant with explicit sort directions and `NULLS LAST` on the non-null timestamp also passed. The old checker accepted three variants that returned the right rows but used an ascending timestamp key, an ascending ticket ID key, or an extra index on `ticket_id`. The updated checker rejected all three and a separate query confirmed rollback after each rejection. [PostgreSQL index column properties](https://www.postgresql.org/docs/18/functions-info.html)

On November 28, the [Chapter 40 migration lab](../chapters/40-schema-migrations-and-recovery/lab.md) ran from a clean `/tmp` copy against PostgreSQL 18.6. The example and both reference runs passed. The updated checker accepted a valid migration with a different constraint name and rejected three migrations that the previous checker passed. They omitted the lower priority bound, blocked valid priorities on a new ticket, or left the actual priority constraint unvalidated behind an unrelated validated constraint. The original starter and both supplied negative files still exited 1, and a stopped database exited 2. A separate PostgreSQL query confirmed rollback cleanup after the failing candidates. The temporary Compose project was removed. [PostgreSQL constraint catalog](https://www.postgresql.org/docs/18/catalog-pg-constraint.html)

On November 28, the [Chapter 38 savepoint lab](../chapters/38-transactions-isolation-and-locking/lab.md) ran from a clean copy in `/tmp` against PostgreSQL 18.6. Each reference run passed with ticket 101 owned by either user, the example ran and the supplied negative candidates exited 1. The previous checker accepted four variants that removed the owner condition from one of the three updates or removed the ticket ID condition from the first guarded update. The updated checker rejected all four. The second owner scenario held ticket 101 at revision zero for the valid answer, and the additional ticket sharing owner 1 and revision zero exposed updates without an ID filter. A separate query confirmed rollback after each rejection.

On November 28, the [Chapter 38 walkthrough](../chapters/38-transactions-isolation-and-locking/two-sessions.md) ran from a clean `/tmp` copy against PostgreSQL 18.6. Two `psql` sessions observed the documented lost increment and both snapshot sequences. Running the guide's `\echo :SQLSTATE` before `ROLLBACK` printed `55P03`. With one session deliberately left in a transaction, the cleanup hit its three-second lock timeout, returned exit 3 from `psql` and preserved the schema. Closing the sessions let repeated cleanup print `t`. Setup then created a fresh row with revision zero and refused to overwrite it on a second attempt. The independent SQL checker passed. The disposable Compose container, network and volume were removed.

On November 28, 2026, the examples and reference checkers in Chapters 31–38 and 40 ran on PostgreSQL 18.6 in a disposable Compose project. The reference checker passed twice in each chapter. The documented starter and other negative candidates exited 1 against the running database. A final query found no chapter schemas. The [two-session walkthrough](../chapters/38-transactions-isolation-and-locking/two-sessions.md) observed both readers see 0, a stale overwrite to 1, a `55P03` lock conflict, a relative increment to 2, and snapshots 2/3 under READ COMMITTED and 3/3 under REPEATABLE READ.

The SQL lab checkers in Chapters 31–38 and 40 now check the connection before running the answer. Exit 2 identifies a setup failure and exit 1 identifies a script error or failed result comparison. `VERIFY_SQL_DEBUG=1 sh verify.sh answer.sql` shows PostgreSQL diagnostics or actual and expected rows on the disposable fixture. On November 28, 42 reference and negative runs passed their expected exit checks. Chapter 33 also verified the setup failure, a syntax error and a row mismatch with diagnostics on and off. [PostgreSQL psql exit codes](https://www.postgresql.org/docs/18/app-psql.html#APP-PSQL-EXIT-STATUS)

For [Chapter 39](../chapters/39-connection-pools-and-overload/README.md), the example offered eight jobs, completed six and rejected two as overload, with zero database failures. Each reference run admitted four and rejected two, then released its slots. The starter and unbounded candidate were rejected. The Node version was 26.13.1 and pg was 8.23.1.

A clean Chapter 39 copy in `/tmp` repeated the example and passed all four admission tests on Node.js 24.22.1, npm 11.19.1 and PostgreSQL 18.6. The reference checker passed twice, including a real statement timeout. Missing `pg`, an unexpected database target and a stopped database each produced exit 2. The old checker accepted a candidate that leaked a client on query failure. It also printed `PASS` for a candidate that leaked on the last successful read and was still running when the six-second verification deadline expired. The updated checker exited 1 for both candidates with a diagnostic identifying the missing release. PostgreSQL reported zero lesson sessions afterward. The disposable Compose project used a temporary subnet override, and its container, network and volume were removed.

## Verified Fastify and PostgreSQL workflows

Chapters 48, 49 and 51–54 also use six-second client deadlines on their read-only setup queries. In a clean `/tmp` copy, the earlier checkers were still waiting after nine seconds when a proxy withheld the first SQL reply. The updated checkers returned `SETUP` and exit 2. Chapters 52 and 54 also returned exit 2 when the version query succeeded and the schema lookup received no reply. All six full checkers then passed directly against PostgreSQL 18.6. Their setup and cleanup left no lab schemas, and Compose removed the disposable project.

In a clean `/tmp` copy with PostgreSQL 18.6, the Chapter 47 standalone command and the Chapter 47 and 50 checkers stayed active beyond nine seconds when a loopback proxy forwarded database startup but withheld query replies. The updated read-only schema checks timed out and returned `SETUP` and exit 2 before either lab schema was created. With normal replies, the Chapter 47 standalone guide ran without host `psql` and both full checkers passed. PostgreSQL confirmed schema cleanup and Compose removed the project.

On November 28, the live checkers in Chapters [47](../chapters/47-postgresql-integration-in-fastify/README.md), [48](../chapters/48-registration-and-password-security/README.md) and [49](../chapters/49-login-sessions-and-tokens/README.md) ran from a clean copy in `/tmp` on Node.js 26.12.1 and PostgreSQL 18.6. The reference passed twice in each chapter, and all 14 offline tests passed. Missing dependencies, a stopped database and an existing schema exited 2. The existing schema survived each refusal. The updated checkers exited 1 without printing `PASS` when Fastify close failed synchronously or asynchronously, and their schemas were removed. The original Chapter 47 checker accepted a missing pool-close hook and returned success for an asynchronous close error. The updated checker rejected both and accepted a valid callback-based close hook. The disposable Compose project was removed. [node-postgres pool shutdown](https://node-postgres.com/apis/pool#poolend)

On November 28, the live checkers in Chapters [52](../chapters/52-administrative-workflows/README.md), [53](../chapters/53-openapi-and-contract-first-thinking/README.md) and [54](../chapters/54-integration-and-negative-case-tests/README.md) ran from a clean copy in `/tmp` on Node.js 26.12.1 and PostgreSQL 18.6. Missing dependencies, a stopped database and an existing schema each produced exit 2. In Chapter 53, a conflict on the second schema preserved that existing schema and removed the first one created by the checker. All reference checks passed twice. An injected synchronous app close failure exited 1 without a success line in all three chapters, and an independent query confirmed that the checker-owned schemas were removed. With the same fault, the older Chapter 53 checker left both schemas. The temporary Compose project was removed.

On November 28, the HTTP checkers in Chapters [50](../chapters/50-authorization-and-resource-ownership/README.md) and [51](../chapters/51-support-desk-crud/README.md) ran from a clean copy in `/tmp` on Node.js 26.12.1 and PostgreSQL 18.6. Missing dependencies, a stopped database and a pre-existing schema each produced exit 2. The existing schema survived the refused run. The two reference runs per chapter passed, including Chapter 50's extra-field PATCH assertion, and all 31 offline tests passed. The earlier checkers printed `PASS` before reporting an injected asynchronous or synchronous app close failure. A synchronous throw also skipped schema cleanup. Both updated checkers exited 1 without printing `PASS` and removed their schemas in those fault cases. The disposable Compose project was removed.

After `npm ci --ignore-scripts --no-audit --no-fund`, two `npm test` runs passed in each chapter below on Node.js 26.13.1, Fastify 5.12.8, pg 8.23.1 and PostgreSQL 18.6. Each chapter's `npm run test:offline` passed. A final query found zero chapter schemas in the disposable database.

| Chapter | Observed reference behavior | Expected candidate rejection |
| --- | --- | --- |
| [48](../chapters/48-registration-and-password-security/README.md) | Salted password records and a single winner for concurrent registration | Unfinished route returned 501. Plaintext failed the stored hash check. |
| [49](../chapters/49-login-sessions-and-tokens/README.md) | Digest storage, independent revocation, expiry and cleanup | Unfinished route returned 501. A token that survived logout failed the revocation check. |
| [51](../chapters/51-support-desk-crud/README.md) | Owner-scoped CRUD with stored sessions and denied cross-owner requests | Unscoped read returned another owner's ticket. |
| [52](../chapters/52-administrative-workflows/README.md) | Administrator search and cursor pages, verified roles and one winning concurrent status update | The stale second update was accepted. |
| [54](../chapters/54-integration-and-negative-case-tests/README.md) | Shared database for owner/admin routes and SQL state checks after denied requests | Rejections are covered by the combined checker. |

## Verified Redis client and transport exercises

The Chapter 56 standalone example originally printed an uncaught stack trace when Redis was stopped. From the same clean `/tmp` snapshot, the updated example exited 2 with setup instructions both before installing dependencies and with Redis stopped. A controlled cleanup failure exited 1 and printed no example values. On Redis 8.2.11 the example printed the notice, ticket, tags and TTL. The three keyspace tests, the default checker and the reference answer checker passed. Redis had zero keys afterward. The disposable Compose fixture used a temporary subnet override and was removed after the run.

On November 28, the [Chapter 56 checker](../chapters/56-redis-data-structures-and-clients/lab.md) ran from a clean copy in `/tmp` on Node.js 26.12.1 and Redis 8.2.11. All three offline tests passed. The old checker printed `PASS` before later reporting a missing file, an unfinished answer or a controlled cleanup failure. The updated checker exited 2 for a missing file before connecting, and exited 1 without a success marker for the unfinished answer and the injected cleanup failure. Standalone and copied reference checks passed. Ordinary runs removed their own keys and preserved an unrelated test key. The disposable project and its anonymous volume were removed.

On November 28, the [Chapter 57 cleanup check](../chapters/57-cache-aside-and-invalidation/lab.md#run-the-same-answer-against-redis) ran from a clean copy in `/tmp` on Node.js 26.12.1 and Redis 8.2.11. The reference copy passed and the starter exited 1. Two controlled faults in the temporary Redis adapter made key deletion or connection close fail. The old checker printed a success line before each failure. The updated checker exited 1 with the matching diagnostic and no success line. For a forced namespace collision, it exited 2 and preserved the existing key. All 11 offline tests passed and the disposable Compose project was removed.

On November 28, the [Chapter 57 learner Redis check](../chapters/57-cache-aside-and-invalidation/lab.md#run-the-same-answer-against-redis) ran from a clean copy in `/tmp` on Node.js 26.12.1 and Redis 8.2.11. All 11 offline tests passed. The old Redis checker rejected the learner filename. The updated checker accepted a complete answer by both `my-update.mjs` and `./my-update.mjs`, and returned 2 for a missing file or stopped Redis. The starter and an answer that threw on import exited 1. The run removed its own keys, left an unrelated test key in place and then removed the disposable Compose project.

On November 28, the [Chapter 57 invalidation lab](../chapters/57-cache-aside-and-invalidation/lab.md) ran from a clean `/tmp` copy on Node.js 22.16.0 and 24.22.1. Both examples and all 11 offline tests passed. The updated checker accepted the reference under its original and copied filenames. It rejected candidates that deleted before the edit finished, invalidated on a denied edit, treated an absent key as a failure or attempted to save an invalid title. All four had passed the previous checker. On Node.js 24.22.1, the separate Redis integration accepted the reference and rejected the starter against the disposable fixture. After both runs, Redis returned zero keys and the project was removed. The exercise uses an in-memory ticket store.

On November 28, the [Chapter 56 hash lab](../chapters/56-redis-data-structures-and-clients/lab.md) ran from a clean `/tmp` copy with Node.js 24.22.1 and Redis 8.2.11. The example, all three offline tests, the reference and a copied learner filename passed. The old checker rejected the learner filename and accepted candidates that wrote a string with a TTL or a hash missing a field. The updated checker rejected both candidates with exit 1 and continued to reject the starter for missing expiry. An unavailable Redis instance, an uninstalled dependency and extra arguments each produced exit 2. Successful and failed checker runs removed their own keys while preserving one unrelated fixture key. The temporary Compose project used a separate subnet, and its container and network were removed.

On November 28, 2026, Redis 8.2.11 ran in the disposable Chapter 56 Compose project. [Chapter 56](../chapters/56-redis-data-structures-and-clients/README.md) verified string, hash, set, TTL and WRONGTYPE behavior, accepted the solution twice and rejected the starter for a missing expiration. [Chapter 57](../chapters/57-cache-aside-and-invalidation/README.md) passed its reference Redis checker twice and rejected the starter for missing invalidation. The installed dependency for both was node-redis 6.3.1. [Chapter 59](../chapters/59-pubsub-and-delivery-guarantees/lab.md#live-redis-transport-extension) observed delivery on owner 7's channel, zero matching subscribers on owner 8's channel, no subscriber and no delivery while disconnected, and delivery only for a fresh publication after reconnecting. The disposable database had zero keys at the end of the runs.

The Chapter 59 walkthrough was repeated from a clean `/tmp` copy with the [Chapter 56 readiness check](#reusing-the-disposable-redis-and-postgresql-fixtures) and Redis 8.2.11. Two real CLI subscriptions showed ticket 12 before disconnecting and only ticket 15 after reconnecting. The publication counts for tickets 12–15 were `1, 0, 0, 1`. `PUBSUB NUMSUB` confirmed zero subscribers before the offline publish. The final Redis key count was zero.

## Verified OpenAPI claims against PostgreSQL adapters

On November 28, 2026, [Chapter 53's PostgreSQL checker](../chapters/53-openapi-and-contract-first-thinking/README.md#check-the-contract-against-postgresql-backed-routes) passed twice from a clean Linux x86_64 copy. With Node.js 26.13.1, Fastify 5.12.8, pg 8.23.1 and PostgreSQL 18.6, it checked the original Chapter 51 and 52 adapters for nine HTTP statuses, content types, public fields and the stale update response. A conflict with a pre-existing schema left that schema intact and removed the companion schema created by the checker. `npm test` passed the 12 local tests and the document audit, and `npm run test:fastify` passed with @fastify/swagger 9.9.5.

## Verified HTTP rate limiting through a local proxy

On November 28, 2026, [Chapter 58](../chapters/58-rate-limiting-and-identity/README.md#see-what-happens-across-a-real-proxy) ran with Fastify 5.12.8, node-redis 6.3.1, Redis 8.2.11 and Node.js 26.13.1 on Linux x86_64. From its directory with Chapter 56 Redis running, `npm run test:http` passed twice. Both direct and proxied clients got three accepted requests and a fourth 429 with `Retry-After`. The Redis keys confirmed the real socket and sanitized forwarded identities. Closing the limiter client produced HTTP 503. The five offline tests and original Redis checker passed. The alternate Redis endpoint was rejected with exit 2. Redis contained zero keys at the end of each HTTP run.

## Verified Chapter 82 — Docker cgroup quotas and SIGTERM

On November 28, 2026, both [quota runs](../chapters/82-containers-and-runtime-resource-limits/README.md#823-compare-in-a-disposable-container) passed with Docker 29.10.1 on Linux x86_64. With Node.js 22.16.0 in the container, the first run reported 1.5 CPUs and 256 MiB, the second 0.5 CPU and 128 MiB. Both selected one worker. In the [signal exercise](../chapters/82-containers-and-runtime-resource-limits/README.md#824-signals-reach-a-process-not-a-promise), `docker stop --timeout 5` reached Node as PID 1. It printed the SIGTERM marker and exited 0. The test container and image tag were removed. The local capacity tests and reference checker passed on Node.js 26.13.1.

## Verified Chapter 85 — Watt management socket and loopback comparison

On November 28, 2026, with Node.js 26.13.1 and locked Watt/Service 3.80.2, the [Watt fixture](../chapters/85-platformatic-watt-as-an-optional-comparison/README.md#853-the-optional-watt-implementation) built and started with its original configuration. The six HTTP contract checks passed. Three alternating pairs completed six measured windows, and the separate Watt probe completed 80 requests without errors. Both listeners were stopped after the run. The two HTTP adapters and shared test host limit what can be inferred from timings.

The lesson now ships `runtime.managementApi: false` by default for its HTTP comparison and declares Node.js 22.19.0 as the minimum for the Watt package. From a clean copy, `npm ci --engine-strict --ignore-scripts` installed the same locked Watt/Service 3.80.2. In a Node.js 22.23.5 container, a test fixture denying Unix socket listeners reproduced the original configuration's build failure. The shipped configuration built and started under the same restriction. The combined native test suite passed 43/43, the Watt probe succeeded on 80/80 requests and all 480 paired requests passed across six windows. Both listeners exited cleanly after SIGTERM.

## Verified chapter 41 — Fastify integration (no PostgreSQL required)

Verified on November 19, 2026. The [audit record](README.md) gives the observed outcomes. These commands reproduce the exercise.

From `chapters/41-fastifys-request-reply-model/`, with Node.js 22+ and a working npm registry:

```sh
npm ci
node --version
npm ls fastify --depth=0
npm run example
npm test
npm test
npm run test:starter
npm run test:unsafe
npm start
# In another terminal while the example server runs:
curl -i http://127.0.0.1:3000/tickets/101
```

Confirm the lockfile installs `fastify@5.12.8`. Record Node/npm/Fastify versions. The example's injected GET requests should return 200 for ticket 101, 404 for 999, and 400 for `abc`; the listening server should return 200/JSON from loopback. Each reference checker run should **pass** and confirm retrieval, bad IDs, missing tickets, invalid titles, 201 with `Location: /tickets/102`, reading back the new ticket, unknown-route 404, and isolated app state. The unfinished starter should fail a behavior assertion; the deliberately unsafe candidate should fail for the wrong returned ticket / missing validation. Record actual output and exit codes. **A failed dependency install, missing module, port conflict or thrown import exception does not count as correctly rejecting a candidate.** Stop `npm start` after the loopback request and perform final teaching review. The chapter record includes the observed results.

## Verified chapter 42 — Fastify plugin/encapsulation integration (no PostgreSQL)

Verified on November 19, 2026. The [audit record](README.md) gives the observed outcomes. These commands reproduce the exercise.

From `chapters/42-plugins-encapsulation-and-dependencies/`, with Node.js 22+ and a functioning npm registry:

```sh
npm ci
node --version
npm ls fastify --depth=0
npm run example
npm test
npm test
npm run test:starter
npm run test:unsafe
```

Confirm the lockfile installs Fastify **5.12.8**. The example should report customer `200` with `Support Desk` / `customer-only`, staff `200` with `seesCustomerLabel: false`, and `/root sees deskName: false`. Both reference runs should pass: injected repository returns ticket 701 and count 7, correct `/desk` prefixes, unrelated routes 404, root does **not** inherit `ticketRepository`, staff does **not** inherit `customerLabel`, and a second app uses independent injected values. The unfinished starter should fail for missing routes; `unsafe-global.mjs` should fail specifically with `repository leaked to root`. A missing dependency, import error, DNS failure, or Fastify startup error **must not** be counted as a passing negative test. Record Node/npm/Fastify versions, actual commands, outputs, exits, corrections and final editorial review.

## Verified chapter 43 — Fastify schemas, output serialization and TypeScript checks

Verified on November 19, 2026. The [audit record](README.md) gives the observed outcomes. These commands reproduce the exercise.

From `chapters/43-runtime-schemas-and-typescript-boundaries/` on Node.js 22+ with npm connectivity (PostgreSQL is not required):

```sh
npm ci
node --version
npm --version
npm ls fastify typescript --depth=0
npm run example
npm test
npm test
npm run test:starter
npm run test:unsafe
npm run typecheck
npm run typecheck:unsafe
```

Confirm `fastify@5.12.8`, `typescript@5.8.3`, and a genuine `package-lock.json` produced by npm. `npm run example` should return **200** with only `id/title/status` and **400** for a short title. Each reference checker should print `PASS: request schemas, public serialization and isolated state`: valid POST gives 201 + `Location: /tickets/101` + public JSON; missing, short and numeric titles give 400; GET /101 gives 200 without `ownerId` or `internalNote`; GET /abc gives 400, /999 and /102 give 404, and a fresh app has no stored ticket. Check that invalid requests do not advance the stored ID. A finished student starter should pass the same checker; the **unchanged** starter should fail specifically on 501 instead of 201, and `unsafe-no-schemas.mjs` should fail because its successful response leaks a staff note (and it accepts invalid input). A missing dependency, failed install or import error is **not** a valid negative-test result. With the pinned TypeScript compiler, `npm run typecheck` should pass and `npm run typecheck:unsafe` should fail with **TS2322**, not a missing command or import error. Record all actual versions, outputs, exit codes and any necessary corrections before final acceptance.

## Verified chapter 44 — Fastify hooks, errors and CORS integration (no PostgreSQL)

Verified on November 19, 2026. The [audit record](README.md) gives the observed outcomes. These commands reproduce the exercise.

From `chapters/44-hooks-errors-not-found-and-cors/` on Node.js 22+ with a working npm registry:

```sh
npm ci
node --version
npm --version
npm ls fastify @fastify/cors --depth=0
npm run example
npm test
npm test
npm run test:starter
npm run test:unsafe
node check.mjs starter.mjs  # after completing the lab
```

Record the installed versions (`fastify@5.12.8` and `@fastify/cors@11.3.1`). The example should print `response: 200 {"ok":true}` and `order: onRequest > preHandler > handler > onSend`. The reference checker should pass **twice**: health is public and marked `x-chapter: 44`; a ticket request without the training key is 401; a request with the key finds ticket 7; malformed ID is 400; missing ticket and unknown route have distinguishable 404 bodies; the unexpected 500 body hides the fake internal diagnostic. A preflight from `https://desk.example.test` requesting GET and `x-training-key` should return 204 with that origin allowed. A GET from `https://other.example.test` with the training key may return 200 server-side but must not authorize the other origin in `Access-Control-Allow-Origin`. The unchanged starter should fail its behavior assertions (starting with missing `x-chapter`); `unsafe-leaky.mjs` should fail the sanitized-500 assertion and must not reflect an unrelated origin. **Dependency errors, failed npm installation or import exceptions do not count as successful negative tests.** Record exact outputs and exits; fix actual discrepancies before final editorial acceptance. No PostgreSQL is needed.

## Verified chapter 45 — Fastify readiness, startup and shutdown (no PostgreSQL)

Verified on November 19, 2026. The [audit record](README.md) gives the observed outcomes. These commands reproduce the exercise.

From `chapters/45-configuration-startup-and-graceful-shutdown/` on Node.js 22+ with working npm access:

```sh
npm ci
node --version
npm --version
npm ls fastify --depth=0
npm run test:offline
npm run example
npm test
npm test
npm run test:starter
npm run test:unsafe
node check.mjs starter.mjs # after completing the lab
PORT=not-a-number npm start
npm start
# In a second terminal, while npm start is running:
curl -i http://127.0.0.1:3000/live
curl -i http://127.0.0.1:3000/ready
curl -i http://127.0.0.1:3000/desk/ping
# In the first terminal press Ctrl+C; optionally repeat with SIGTERM.
```

Confirm the lockfile installs `fastify@5.12.8`. The six dependency-free tests should pass. The injected example should print `serving: 200 {"ready":true}` followed by `draining: 503 {"ready":false}`. Each reference checker run must pass two independent Fastify instances and verify liveness 200, readiness 200 then 503 after `markUnready()`, the injected `beats` value, a single resource close per instance, and an idempotent shutdown promise. The unchanged starter and the `unsafe-always-ready.mjs` candidate should each fail for **readiness behavior**, not a missing dependency or import error. After completing the starter, the same checker should pass. `PORT=not-a-number npm start` must fail before opening a listener. The loopback server should return 200 for all three listed endpoints, then close on SIGINT; observe the timer cleanup message. Repeat with SIGTERM where supported. Stop each test server before starting another to avoid port conflicts. Report real commands, exit codes, versions and expected-versus-observed behavior; do not infer correctness from `node --check` alone.

## Verified chapter 46 — Fastify layers and HTTP integration (no PostgreSQL)

Verified on November 19, 2026. The [audit record](README.md) gives the observed outcomes. These commands reproduce the exercise.

From `chapters/46-layers-without-unnecessary-abstraction/` with Node.js 22+ and working npm registry access:

```sh
node --version
npm --version
node --test service.test.mjs
npm ci
npm ls fastify --depth=0
npm run example
npm run example:http
npm test
npm test
npm run test:starter
npm run test:unsafe
node check.mjs starter.mjs  # after completing the lab
```

Verify installed `fastify@5.12.8` and an authentic npm-generated `package-lock.json`. The offline unit suite should pass **six tests**. The offline example should print `conflict`, `updated`, `updated`. The HTTP demo should produce 200 with ticket 101 in `in_progress` then 409 for a backward move. Each reference HTTP checker must pass: invalid `open -> resolved` gets 409 without any storage change; a valid forward update gets 200 and persists; repeating/going backward yields 409; resolving in-progress tickets succeeds; missing tickets get 404; invalid path IDs, out-of-range IDs, invalid or absent statuses get 400; a fresh app has isolated state. The unchanged starter must fail because the route is missing; `unsafe-route-policy.mjs` must fail **specifically** because it allows a forbidden direct transition. A failed npm install, missing module or import exception is **not** a successful negative-case test. Record actual Node/npm/Fastify versions, outputs, exit codes, any fixes, and final editorial acceptance. PostgreSQL is not needed here; the conditional SQL adapter belongs to Chapter 47.


## Verified chapter 47 — Fastify and PostgreSQL transactions

Verified on November 28, 2026, from a clean Linux x86_64 copy with Node.js 26.13.1, npm 11.20.0, Fastify 5.12.8, pg 8.23.1 and PostgreSQL 18.6. Docker 29.10.1 and Compose 5.8.0 ran the Chapter 29 service. A temporary Compose override supplied a free subnet because the local Docker daemon had exhausted its automatic address pools.

From `chapters/47-postgresql-integration-in-fastify/`, start the disposable Chapter 29 PostgreSQL 18 service on loopback and run:

```sh
npm ci
node --version
npm --version
npm ls fastify pg --depth=0
node --test db.test.mjs
export PGHOST=127.0.0.1 PGPORT=55432 PGUSER=desk_local PGDATABASE=support_desk
export PGPASSWORD="$DESK_PG_PASSWORD"
npm test
npm test
npm run test:starter
npm run test:unsafe
```

The four repository tests passed. Both reference checks passed on real PostgreSQL. They verified owner scope, valid and invalid status changes, and a fault that rejected the audit insert. PostgreSQL rolled back the preceding ticket update and retained the two existing audit events. The starter failed at its first 501 and the unsafe candidate failed when it returned another owner's ticket. A separate query confirmed that `desk_ch47_lab` was absent after each checker run.

The [standalone block](../chapters/47-postgresql-integration-in-fastify/README.md#run-the-standalone-example) ran twice without host `psql`. It streamed setup and cleanup through `docker compose exec -T db psql`. Both runs returned 200 for reading ticket 101, 200 for moving it to `in_progress`, and 404 for reading ticket 103. The schema was absent after both successful runs and after a forced Node.js configuration failure. Setup refused a pre-existing fixture and preserved its three tickets.

A follow-up on Node.js 26.12.1 reproduced exit 0 with three HTTP 500 responses when the database was stopped. From a new clean copy in `/tmp`, the updated standalone command exited 2 with setup instructions when dependencies, settings, the database or the fixture schema were missing. It exited 1 without printing successful responses when a second direct run received HTTP 409 on the already-changed ticket, and when a controlled app shutdown failed. The guide block passed twice on PostgreSQL 18.6 with a failing host `psql` stub first on `PATH`. Each run removed its fixture. The block refused to replace the pre-existing fixture, and the four offline tests and live reference checker passed.

With Compose 5.8.0 and no host `psql`, the previous standalone block reported that `db` was stopped when the running database used a custom Compose project name. From a clean `/tmp` copy, the revised block returned the expected 200, 200 and 404 responses twice with `COMPOSE_PROJECT_NAME` set to the custom name and twice with the default project. The schema was absent after all four runs. Both disposable projects and their volumes and networks were removed.

A clean `/tmp` walkthrough kept one custom PostgreSQL 18.6 project running from the Chapter 40 migration checker to the Chapter 47 standalone block. The old block failed when the terminal held an unrelated `COMPOSE_PROJECT_NAME`. The updated block used `DESK_PG_PROJECT_NAME` from Chapter 40, returned 200, 200 and 404, and removed its schema. The original Compose setting was still present in the parent shell. The standalone block also passed with only the correct `COMPOSE_PROJECT_NAME` exported. Chapter 47's live checker passed, and the disposable project was removed.

## Verified chapter 50 — Fastify and PostgreSQL authorization

Verified on November 28, 2026, in a clean temporary copy on Linux x86_64. `npm install` used Node.js 26.13.1 and npm 11.20.0 and resolved Fastify 5.12.8 and pg 8.23.1. The demo used PostgreSQL 18.6, Docker 29.10.1 and Compose 5.8.0. A temporary Compose override provided a free subnet because the local Docker daemon had exhausted its automatic address pools.

From `chapters/50-authorization-and-resource-ownership/`, start the disposable Chapter 29 PostgreSQL service. Use only its loopback address and training database.

```sh
npm ci
npm ls fastify pg --depth=0
npm run example
node --test policy.test.mjs sql.test.mjs routes.test.mjs
node check.mjs memory.mjs
node check.mjs unsafe-unscoped.mjs  # expected exit 1 for a cross-owner read
export PGHOST=127.0.0.1 PGPORT=55432 PGUSER=desk_local PGDATABASE=support_desk
export PGPASSWORD="$DESK_PG_PASSWORD"
npm test
npm test
npm run test:unsafe  # expected exit 1 for a cross-owner read
```

All 17 local tests passed. The memory checker passed and the deliberate in-memory candidate was rejected for a cross-owner read. The strengthened HTTP checker first reproduced HTTP 200 and a changed stored title on the original app. With `removeAdditional: false`, both reference runs passed. They verified ownership checks, role downgrade on the same session, invalid IDs and titles, HTTP 400 with an unchanged ticket row after a PATCH with a valid title and an extra field, and rejection when the session expired. The deliberate HTTP candidate was rejected for a cross-owner read. A separate `SELECT to_regnamespace('desk_ch50_lab') IS NULL;` returned true after each HTTP run.

## Verified chapters 60, 61 and 81 — BullMQ on disposable Redis

In Chapter 81's separate in-process coordinator, forcing a missing Node executable originally propagated `ENOENT` while leaving two readiness timers active. The revised coordinator preserved `ENOENT` and left no timer active. From a clean `/tmp` copy on Node.js 26.12.1, all eleven local tests and the standalone fleet passed. The BullMQ demo also completed eight jobs on Redis 8.2.11 with a peak of three and zero keys after cleanup. The disposable Redis project was removed.

Verified on November 28, 2026, on Linux x86_64 with Node.js 26.13.1, npm 11.20.0, Docker 29.10.1, Compose 5.8.0 and Redis 8.2.11. The local Docker daemon had exhausted its automatic address pools. A temporary Compose override supplied a free subnet for the disposable Redis network. The chapter fixture is unchanged.

From each chapter directory, confirm port `127.0.0.1:16379` is free and then run these reproduction commands. The final step uses the updated Chapter 56 cleanup command.

```sh
docker compose -p node-by-node-ch56 -f ../56-redis-data-structures-and-clients/compose.yaml up -d --wait --wait-timeout 45
npm ci
npm ls bullmq ioredis --depth=0
node check.mjs solution.mjs
node check.mjs starter.mjs  # expected exit 1 for the unfinished lab
npm run demo:live
npm run demo:live
docker compose -p node-by-node-ch56 -f ../56-redis-data-structures-and-clients/compose.yaml down -v
```

Both demos in each chapter exited 0 after a clean install of BullMQ 6.7.5 and ioredis 6.1.0. On this disposable instance, `redis-cli DBSIZE` via Compose returned zero after each run.

A later clean copy ran all three demos with Node.js 26.12.1 and fresh lockfile installs. With nothing listening on port 16379, the earlier scripts each hit the six-second test deadline. The updated scripts exited 1 before the same deadline and printed how to start the fixture. After Compose reported Redis healthy, all three demos exited 0, Redis had zero keys after each demo, and the disposable container and network were removed. The short reconnect policy is specific to these one-shot examples. See [the ioredis reconnect behavior](https://github.com/redis/ioredis#auto-reconnect).

A follow-up on the same clean copy used a loopback TCP listener that accepted connections and sent no replies. All three scripts reached the six-second test deadline before the fix. With a two-second queue command timeout, each exited 1 before the eight-second test deadline, printed the startup instructions and reported `Command timed out`. Each also exited 1 on connection refusal. All three passed again on the Redis 8.2.11 fixture with zero keys after every demo. The listener and the fixture were removed. See [the ioredis connection and command options](https://github.com/redis/ioredis/blob/main/lib/redis/RedisOptions.ts).

| Chapter | Offline tests | Expected starter rejection | Observed live result |
| --- | --- | --- | --- |
| [60](../chapters/60-bullmq-and-durable-job-queues/README.md) | `node --test queue.test.mjs`, 6/6 | Extra job fields | A job waited before a separate worker started, then completed and the queue was removed. |
| [61](../chapters/61-retries-idempotency-and-dead-letters/README.md) | `node --test notice.test.mjs`, 8/8 | Idempotency key differs from the event ID | Job states were completed/failed/completed and attempt counts were 2/1/1. The invalid job reached no sender, two distinct simulated effects were recorded and the retained ID prevented another attempt. |
| [81](../chapters/81-scaling-queue-consumers/README.md) | `node --test fleet.test.mjs fleet-deadline.test.mjs`, 10/10 | The starter admits work at the shared limit | Two separate workers with local concurrency two completed eight jobs with zero failures and a sampled peak of three. |

These demos cover waiting work, retry policy and queue-wide activation limits on the disposable instance. Redis restart durability, durable sender receipts and the combined outbox/queue recovery are separate checks.

## Verified chapter 63 — Fastify multipart parser and upload-safety checks

On November 28, the [Chapter 63 multipart route](../chapters/63-multipart-uploads-and-streaming-safety/README.md#633-connect-the-policy-to-a-fastify-multipart-route) ran from a clean copy in `/tmp` on Node.js 22.16.0 and 26.12.1. The old route accepted a noncanonical ticket ID that converted to a valid number. The updated route rejected those spellings with HTTP 400 while preserving the in-range authorization and integer-boundary cases. A file fixture with an accepted header at exactly 64 KiB passed on both route versions, and a file one byte over returned 413 on the updated route. All 21 tests passed on each runtime, including the real-socket cancellation test. The example and reference checker passed and the starter failed. [Pinned multipart parser](https://github.com/fastify/busboy/blob/v3.2.6/lib/types/multipart.js)

Verified on November 19, 2026. The [audit record](README.md) gives the observed outcomes. These commands reproduce the exercise.

From `chapters/63-multipart-uploads-and-streaming-safety/` on a disposable Linux/macOS machine with Node.js 22+ and a working npm registry. The example opens **no listening network port**, stores no user files and makes no external provider calls. First confirm the repository is checked out at the intended commit; record real versions and stdout/stderr:

```sh
node --version
npm --version
node example.mjs
node --test upload.test.mjs drain-rejected-file.test.mjs
node check.mjs solution.mjs
node check.mjs starter.mjs
npm ci
npm ls fastify @fastify/multipart --depth=0
npm run test:live
npm run test:live
```

The offline example and solution exited 0. The unchanged starter exited 1 for spoofed PNG content. With Fastify 5.12.8 and multipart 10.1.8, the injected checks covered valid data, incorrect content or field, ownership, and the ticket ID boundary. Files of 65,536 and 65,537 bytes returned 200 and 413 respectively. The live suite also cancels a single ordinary upload on loopback, waits for its file stream to close, submits a fresh valid file and closes Fastify. Both Node 22.16.0 and 24.22.3 passed all 19 tests. Storage, full decoding and remote providers fall outside this exercise.

On November 28, the [updated lab checker](../chapters/63-multipart-uploads-and-streaming-safety/lab.md) ran from a clean copy in `/tmp` with Node.js 24.22.1 and npm 11.19.1. The offline install and example passed, along with 11 stream tests and eight Fastify tests. The old checker rejected a valid candidate that used different error wording and accepted candidates that ignored cancellation or replaced a source error with a new error bearing the same message. The updated checker accepted the reference and the valid alternate wording and rejected both incomplete candidates. The starter exited 1 and invocation without a candidate exited 2.


## Verified chapter 71 — Fastify/Pino verification

Verified on November 19, 2026. The [audit record](README.md) gives the observed outcomes. These commands reproduce the exercise.

In `chapters/71-structured-logs-and-request-correlation/` with Node.js 22+ and working npm/network:

```sh
npm ci
node --test fastify.test.mjs
node example.mjs
node --test logs.test.mjs
node check.mjs solution.mjs
node check.mjs starter.mjs
```

The real Fastify/Pino test passed on November 19 alongside all eight native tests. The invalid ticket returned 400, both valid requests returned 200, and the starter failed the overlapping-request assertion. Consult the [chapter](../chapters/71-structured-logs-and-request-correlation/README.md) for the scope of the logged fields.
