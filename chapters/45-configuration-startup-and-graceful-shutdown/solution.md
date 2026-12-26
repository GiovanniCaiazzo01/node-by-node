# Explained solution — separate readiness from resource lifetime

The reference implementation is in [solution.mjs](./solution.mjs). It has three distinct responsibilities.

First, the app begins in a ready state. Each call to `buildService()` creates a **new** `ready` variable, so one service instance cannot silently change another. The `/ready` route returns 200 when the flag is true and 503 after `markUnready()` flips it. The `/live` route remains independent of that flag. A draining process may still be alive long enough to finish work.

Second, `resource.close()` belongs in an asynchronous `onClose` hook. Marking a service unready is a traffic decision, not permission to dispose of something an active handler might still be using. Fastify's normal `close()` lifecycle handles HTTP shutdown before the `onClose` hook. The reference checks that the dependency has a `close` method rather than silently skipping cleanup.

Third, [shutdown.mjs](./shutdown.mjs) wraps the sequence: mark unready **synchronously**, then start one promise to close the app. Every later caller gets that same promise. A `SIGINT` and a `SIGTERM` arriving together therefore start one closure. If `close()` fails, the same failure remains visible to all callers; there is no hidden retry or claim of success. [serve.mjs](./serve.mjs) demonstrates this helper with `SIGINT` and `SIGTERM`, then lets Node exit without a forced `process.exit()` call.

The [unsafe candidate](./unsafe-always-ready.mjs) leaves readiness permanently green and fails to close the resource. A process can look healthy to a traffic router while it is shutting down, and an external handle may keep it alive.

A real rollout also has to go unready, wait for load balancers to notice, bound the remaining drain time and handle upgraded connections such as WebSockets. Chapter 83 develops those concerns.

The [checker](./check.mjs) exercises real Fastify instances through `inject()`. The [offline tests](./config.test.mjs) and [shutdown tests](./shutdown.test.mjs) cover configuration and shutdown coordination without Fastify.
