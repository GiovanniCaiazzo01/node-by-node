# 42. Plugins, encapsulation and dependencies

A support-desk API soon has more than one route. How can a group of routes share a dependency without making it available to every other route? Fastify answers with **plugins** and **encapsulation**.

A **plugin** is a function registered with `app.register(...)`. It can add routes or provide shared capabilities. By default, registering a plugin creates a **child context**: it inherits capabilities from its parent, but changes made inside it do not flow back to the parent or sideways into sibling plugins.

## 42.1 Start with two route groups

Open [example.mjs](./example.mjs). It registers a `desk` plugin, then two children: `customer` and `staff`. Each child supplies a different URL prefix. The desk plugin adds a **decorator**, a named property on its Fastify instance:

```js
app.register(async function desk(desk) {
  desk.decorate('deskName', 'Support Desk');

  desk.register(async function customer(customer) {
    customer.decorate('customerLabel', 'customer-only');
    customer.get('/label', async () => ({
      desk: customer.deskName,
      label: customer.customerLabel
    }));
  }, { prefix: '/customer' });

  desk.register(async function staff(staff) {
    staff.get('/label', async () => ({
      desk: staff.deskName,
      seesCustomerLabel: staff.hasDecorator('customerLabel')
    }));
  }, { prefix: '/staff' });
}, { prefix: '/desk' });
```

The `customer` and `staff` routes can both read `deskName` from their parent. Only `customer` can read `customerLabel`. Neither child needs to know how its sibling works. Encapsulation controls what a Fastify context inherits. It is not privacy: any code holding a JavaScript reference to an object can still use it.

Run the [example runner](./example-run.mjs) with Node.js 22+:

```sh
npm ci
npm run example
```

After installation, the runner injects requests through Fastify without opening a socket. Its expected output is:

```text
/customer: 200 {"desk":"Support Desk","label":"customer-only"}
/staff: 200 {"desk":"Support Desk","seesCustomerLabel":false}
/root sees deskName: false
```

The URLs are `/desk/customer/label` and `/desk/staff/label`. The prefixes belong to route registration; they do not rename the decorator. `app.ready()` completes plugin loading before the root visibility check. Fastify can also load plugins when `listen()` or `inject()` prepares the app.

## 42.2 Give dependencies to the narrowest useful parent

A **dependency** is something a route needs to do its job, such as a ticket repository. In the lab, a repository has just two methods: `forOwner(id)` and `countOpen()`. It holds its tickets in memory.

A useful arrangement is:

```text
root app                 (no ticketRepository decorator)
└── /desk plugin         (ticketRepository decorator)
    ├── /customer plugin (customerLabel decorator)
    └── /staff plugin    (cannot see customerLabel)
```

The desk plugin receives the repository from `buildApp({ repository })`, decorates **its own** context and registers its children. Both children can use the repository. An unrelated root route cannot read it as a Fastify decorator. Injecting the repository also lets a test supply controlled data instead of relying on global state.

Registration order matters when a plugin expects a capability from an earlier parent registration. Register the provider on the intended parent **before** dependent children. Sometimes you want the opposite: a database plugin, for example, usually lives in its own file and must decorate the context that registers it. A plain `register()` would trap the decorator in a child context. Wrapping the plugin with [`fastify-plugin`](https://github.com/fastify/fastify-plugin) turns encapsulation off for that one function:

```js
import fp from 'fastify-plugin';

export default fp(async function repositoryPlugin(app, { repository }) {
  app.decorate('ticketRepository', repository); // visible to the parent
});
```

Most plugins published for Fastify do this, which is why `app.register(cors)` on the root affects every route. The lab does not need it.

## 42.3 Observe a real design mistake

Imagine placing `ticketRepository` on `app` instead of on the `/desk` context. The ticket routes might still return the right data, but now every root descendant can see the dependency. [unsafe-global.mjs](./unsafe-global.mjs) makes that mistake. Its responses are all correct, so the [checker](./check.mjs) inspects the root context to detect the exposure.

Another common mistake is assuming `register(...)` makes two sibling contexts share all decorations. It does not. If a staff route needs a service used by customer routes, attach that service to their common ancestor, not to the customer child.

**A scope is not an access-control check.** The `/staff` route here is open to anyone who knows the URL.

## 42.4 Practice: compose the Support Desk routes

Read the [lab](./lab.md) and work in a copy of [starter.mjs](./starter.mjs) named `answer.mjs`. Keep the repository and route groups separate, expose only the planned URLs, and prove a sibling cannot see the customer-only decoration.

```sh
npm test                     # reference implementation
npm run test:starter         # incomplete starter should fail after dependencies install
npm run test:unsafe          # deliberate root-scope leak should fail
node check.mjs ./answer.mjs   # check your finished implementation
```

The [solution](./solution.md) explains the design, and [solution.mjs](./solution.mjs) is executable.

**Remember:** register a provider at the narrowest common ancestor of the routes that need it. Verify both what a route can access and what unrelated contexts should **not** inherit.

[Previous chapter](../41-fastifys-request-reply-model/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../43-runtime-schemas-and-typescript-boundaries/README.md)

## Further reading

- [Encapsulation](https://fastify.dev/docs/latest/Reference/Encapsulation/): the context tree, with diagrams.
- [Plugins](https://fastify.dev/docs/latest/Reference/Plugins/): registration, load order and `fastify-plugin`.
- [Decorators](https://fastify.dev/docs/latest/Reference/Decorators/): instance, request and reply decorators, and why the last two should not hold shared objects.

[Verification record](../../docs/verification/42-plugins-encapsulation-and-dependencies.md)
