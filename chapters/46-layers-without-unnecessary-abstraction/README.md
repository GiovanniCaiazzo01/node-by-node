# 46. Layers without unnecessary abstraction

A route that updates a support ticket is easy to write. The trouble starts when the same handler also decides which status changes are allowed and how tickets are stored. A second route—or a background job—may need the same rule. **Where should that rule live?**

We will separate three responsibilities without introducing a framework for each one: HTTP translates requests and responses; a small service applies the ticket workflow; a repository reads and changes stored tickets. Storage is in memory for this lesson. Chapter 47 replaces that adapter with PostgreSQL.

## 46.1 The business rule exists even without HTTP

For this lesson, a ticket moves only from `open` to `in_progress`, then to `resolved`. It cannot skip a step or reopen. That is this project's own business rule.

Open [policy.mjs](./policy.mjs):

```js
export function canMove(from, to) {
  return allowed[from]?.includes(to) ?? false;
}
```

`allowed` is a tiny table of legal next statuses. `canMove()` is a **pure function**: it reads its arguments and returns a result without accessing a server or changing a ticket. Run the [dependency-free example](./example.mjs):

```sh
cd chapters/46-layers-without-unnecessary-abstraction
node example.mjs
```

Expected output:

```text
conflict
updated
updated
```

The first attempt tries to jump directly from `open` to `resolved`. The next two moves follow the permitted path. No HTTP server is involved, and Fastify is not even installed yet.

## 46.2 The service coordinates; storage owns the write

[service.mjs](./service.mjs) exports `createTicketService(repository)`. Its `changeStatus(id, nextStatus)` first checks its input, loads the ticket, applies the policy, and asks the repository to update the record. It returns one of four **result kinds**: `invalid_input`, `not_found`, `conflict` or `updated`.

```js
const current = await repository.load(id);
if (!current) return { kind: 'not_found' };
if (!canMove(current.status, nextStatus)) return { kind: 'conflict' };
const updated = await repository.compareAndSetStatus(id, current.status, nextStatus);
if (!updated) return { kind: 'conflict' };
```

The repository is an **adapter**: a small object supplying the methods the service needs. The [memory implementation](./memory-repository.mjs) uses a `Map`. `load(id)` returns a copy; `compareAndSetStatus(id, expected, next)` changes the status only when the stored status still matches `expected`. If another operation changed that status first, it returns `null` and the service reports a conflict. The in-memory compare-and-write has no `await` between checking and setting its `Map` value. A SQL adapter must give the same guarantee inside PostgreSQL, with one conditional `UPDATE` rather than a `SELECT` followed by an unconditional one.

The transition rule says which moves are legal for anyone. Who may make them is a separate question, authorization, which starts in Chapter 50.

## 46.3 The HTTP handler is a translator

In the [reference Fastify adapter](./solution.mjs), `PATCH /tickets/:id/status` validates route parameters and the JSON body with schemas. The handler converts the path parameter to a number, asks the service to change the ticket, then maps the result to an HTTP response:

| Service result | HTTP result |
| --- | --- |
| `updated` | `200` with public ticket fields |
| `invalid_input` | `400` bad request |
| `not_found` | `404` not found |
| `conflict` | `409` conflicting status change |

The handler does not contain `if (current.status === 'open')` or SQL. The service does not import Fastify, know what `reply.code()` means or decide HTTP status codes. The response schema describes only `id`, `title` and `status`.

Install Fastify and run the HTTP version:

```sh
npm ci
npm run example:http
```

Expected output:

```text
updated: 200 {"id":101,"title":"Printer offline","status":"in_progress"}
conflict: 409 {"error":"Status transition not allowed"}
```

## 46.4 Why not add five more layers?

A repository does not need a generic base class. Our service does not need an event bus, an abstract controller, a dependency-injection container or a separate interface file. A single route with a single rule might initially fit in one function. We extracted the policy because two entry points could need it and because an offline test can now check it without HTTP. We extracted storage because its implementation is about to change in Chapter 47.

Beware the opposite mistake: the [unsafe candidate](./unsafe-route-policy.mjs) puts the write decision in a route and forgets to enforce the workflow. It may appear to work for the happy path, but it accepts `open` to `resolved`. Tests must cover the forbidden transition and assert that storage remains unchanged.

A client that receives `409` should re-read the ticket before trying again. Repeating the same request usually produces the same conflict.

## 46.5 Practice and recap

Use the [independent lab](./lab.md) and fill in a copy of [starter.mjs](./starter.mjs) named `answer.mjs`. Before reading the answer, run the offline tests and the HTTP checker:

```sh
npm run test:offline     # no Fastify required
npm test                 # offline tests, then reference HTTP checker
npm run test:starter     # unfinished starter should fail a behavior assertion
node check.mjs ./answer.mjs  # check your answer
npm run test:unsafe      # forbidden jump must be detected
```

When finished, compare with the [explained solution](./solution.md) and [executable solution](./solution.mjs). The checker imports the candidate into its own process, so run only code you trust.

**Remember:** put rules where they can be tested without HTTP, keep storage behind the smallest contract it needs, and add a layer only when you can name the change it isolates.

[Previous chapter](../45-configuration-startup-and-graceful-shutdown/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../47-postgresql-integration-in-fastify/README.md)

## Further reading

- [Fastify Routes](https://fastify.dev/docs/latest/Reference/Routes/): route options and async handlers.
- [Fastify Validation and Serialization](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/): how the params, body and response schemas are applied.
- [Node.js test runner](https://nodejs.org/api/test.html): the runner used for the service tests.

[Verification record](../../docs/verification/46-layers-without-unnecessary-abstraction.md)
