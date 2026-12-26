# 43. Runtime schemas and TypeScript boundaries

A client sends `{"title":42}` to create a support ticket. The route might be written in TypeScript and its handler may expect `title` to be a string. That type does not stop the client from sending a number. We need a rule that checks the **value arriving over HTTP**, not only the source code we write.

In this chapter, you will put **JSON Schema** at Fastify's request and response boundaries. A JSON Schema is a structured description of allowed values. Fastify checks incoming data against a request schema and can serialize successful responses using a response schema.

## 43.1 Observe both sides of a route

Open [example.mjs](./example.mjs). Its route accepts `POST /preview` with a JSON body and declares a `200` response schema:

```js
app.post('/preview', {
  schema: { body: draftSchema, response: { 200: publicTicketSchema } }
}, async (request) => ({
  id: 7, title: request.body.title, status: 'open',
  internalNote: 'Do not return this field'
}));
```

The input schema requires a `title` string with 3–80 characters. The output schema lists only `id`, `title` and `status`. The handler returns an extra field, `internalNote`, so you can see the output boundary at work.

After installing dependencies, run:

```sh
cd chapters/43-runtime-schemas-and-typescript-boundaries
npm ci
npm run example
```

You should see a **200** with a JSON ticket that does not contain `internalNote`, followed by **400** for a title that is too short. Compare [example-run.mjs](./example-run.mjs) with [schemas.mjs](./schemas.mjs).

## 43.2 Input and output schemas do different jobs

A `body` schema checks the value sent by the client **before** the handler runs. The [draft schema](./schemas.mjs) uses `type: 'object'`, `required: ['title']` and a `properties.title` string constraint. A missing title, a short title and a non-string title (such as the number 23) are rejected with status **400**.

The schema checks only what it says. A title of three spaces is long enough to pass, because JSON Schema does not trim text. Add a `pattern` such as `'\\S'`, or check in the handler, if blank titles should be refused.

A response schema controls how the success payload is serialized. In the example, Fastify uses `fast-json-stringify` with the declared `200` schema; unlisted `internalNote` is not included. Each status needs its own schema: one for `200` does nothing for a `201`.

This step **serializes; it does not validate**. A missing required field makes the request fail with a 500, but a `status` outside the `enum` is sent as it is, and a numeric title is quietly converted to a string. Use tests to catch wrong output.

Fastify v5 expects **full JSON Schema objects** for request parts and response payloads. Use `type: 'object'` and `properties`, not the older shorthand.

Two Ajv defaults in Fastify surprise people:

- **Coercion.** The number `12345` becomes the string `"12345"` and passes the title rule. This helps with query strings, where every value arrives as text, but hides mistakes in JSON bodies. We set `coerceTypes: false` when creating the instance.
- **Removal.** With `additionalProperties: false`, unknown fields are silently deleted instead of rejected. We keep this default. Set `removeAdditional: false` if you want a 400.

## 43.3 Types disappear; incoming JSON does not

TypeScript checks source code. It does not validate the result of `JSON.parse` or an HTTP request at runtime. [types-example.mts](./types-example.mts) declares `TicketDraft = { title: string }`, then asserts that parsed JSON is a `TicketDraft`. The actual JSON has `title: 42`. The assertion does not change that number into a string.

The separate [wrong-type.mts](./wrong-type.mts) assigns a numeric title to a declared `TicketDraft`: the TypeScript compiler should report **TS2322**. After installation, run:

```sh
npm run typecheck          # expected success
npm run typecheck:unsafe   # expected TS2322 failure
```

Writing the schema and the type separately means they can drift apart. A Fastify [Type Provider](https://fastify.dev/docs/latest/Reference/Type-Providers/) solves this by inferring the static type from the schema, so there is one definition. We write plain JSON Schema here to keep the runtime step visible. [Chapter 4](../04-modules-and-essential-typescript/README.md) explains compilation and ESM imports.

## 43.4 Try a plausible mistake

The [unsafe candidate](./unsafe-no-schemas.mjs) accepts a POST without a title and returns stored `internalNote` data because it declares neither a request nor a response schema. A test that only checks for `201` would miss both problems.

Two warnings from Fastify's own documentation are worth repeating. Never accept a schema from a user, because Fastify compiles schemas into JavaScript functions. And do not query the database from an asynchronous validator: validation is the cheap check that should run before expensive work.

## 43.5 Lab and recap

Complete the [lab](./lab.md) using a copy of [starter.mjs](./starter.mjs) named `answer.mjs`. Then compare your work with the [explained solution](./solution.md) and [executable solution](./solution.mjs). The checker tests valid creation, invalid bodies, safe response serialization, parameter validation, not-found responses, and independent app instances.

```sh
npm test                    # reference solution
npm run test:starter        # expected failure for the unchanged starter
node check.mjs ./answer.mjs  # check your answer
npm run test:unsafe         # expected behavioral failure
```

**Remember:** a TypeScript type describes how your program should treat a value; a runtime schema checks what actually arrives; a response schema limits what leaves. None of them decides whether this user may see this ticket; that check comes in [Chapter 50](../50-authorization-and-resource-ownership/README.md).

[Previous chapter](../42-plugins-encapsulation-and-dependencies/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../44-hooks-errors-not-found-and-cors/README.md)

## Further reading

- [Validation and Serialization](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/): Ajv defaults, custom options and response schemas.
- [Type Providers](https://fastify.dev/docs/latest/Reference/Type-Providers/): deriving TypeScript types from schemas.
- [Understanding JSON Schema](https://json-schema.org/understanding-json-schema): a readable tour of the keywords.

[Verification record](../../docs/verification/43-runtime-schemas-and-typescript-boundaries.md)
