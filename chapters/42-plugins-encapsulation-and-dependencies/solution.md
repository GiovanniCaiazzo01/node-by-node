# Solution — Put the repository on the common parent

See the [reference implementation](./solution.mjs) after trying the [lab](./lab.md).

`buildApp()` receives an optional `repository`. Its default is the in-memory [training repository](./repository.mjs). This is **dependency injection**: the app receives a collaborator instead of importing a single global database-like object. The checker replaces that collaborator with known return values so it can tell whether the handlers actually use it.

The root app registers `/health`. Its `hasDecorator('ticketRepository')` remains false. Inside the `/desk` plugin, `desk.decorate('ticketRepository', repository)` adds the service to the desk context. Both children inherit it. Notice that the repository is registered before the two child plugins are added.

The customer plugin adds its own `customerLabel` decorator and reads the shared repository. The staff plugin reads the same repository, but `staff.hasDecorator('customerLabel')` returns false because that label exists only in a **sibling**. A route prefix changes paths; it is not what provides the isolation.

Compare [unsafe-global.mjs](./unsafe-global.mjs): it calls `app.decorate('ticketRepository', repository)` on the root. Its customer and staff responses still look correct. However, every route in the app can now reach the repository, and the check fails on the root visibility assertion. Tests that look only at responses would miss it.
