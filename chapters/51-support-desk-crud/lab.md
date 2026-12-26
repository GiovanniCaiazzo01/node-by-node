# Lab — Complete your own owner-scoped ticket repository

You are implementing self-service ticket storage for Alice and Bob. Start from [starter.mjs](./starter.mjs); make a copy named `my-repository.mjs` in this directory. Do **not** change the checker, the shared [service](./service.mjs) or the reference [memory implementation](./memory.mjs).

Export `createRepository(seed = [])`. It must return asynchronous methods with these contracts:

- `createOwned(ownerId, fields)`: insert a ticket owned by the supplied **trusted server-side** account ID; assign a fresh positive integer ID and status `open`; return a copy.
- `listOwned(ownerId)`: return copies of only this owner's tickets, sorted by ascending ID.
- `findOwned(id, ownerId)`: return a copy of an owned ticket, or `null`.
- `editOwned(id, ownerId, fields)`: change only the supplied allowed fields if the ticket belongs to the owner; return a copy, or `null` without mutation.
- `deleteOwned(id, ownerId)`: delete only a ticket owned by this account; return `true` if deleted and `false` otherwise.
- `snapshot()`: return copies of all records for local test inspection. **Do not expose this diagnostic method in a real HTTP route.**

Seed records use `id`, `ownerId`, `title`, `description`, `status` and possibly `internalNote`. Your repository must not modify the supplied seed or leak writable references to stored rows. The service validates title and description before calling your repository. It also rejects client attempts to set `ownerId` or `status`.

Try create → list → read → partial edit → delete as Alice. Then test a cross-owner read, edit and delete against Bob's ticket. Confirm that Bob's ticket remains unchanged and Bob can still access it. Confirm that an empty edit and a forged owner field are rejected.

```sh
node check.mjs my-repository.mjs
node check.mjs unsafe-unscoped.mjs  # should fail specifically on cross-owner read
```

The first command should exit **0** with the PASS message. The intentionally broken candidate should exit **1**, not due to a missing dependency. Do not copy a role, owner ID or account identity from client input.

Before opening the [solution](./solution.md), explain why ownership must constrain both reads and writes, why a successful delete should be distinguishable from a missing ticket, and why updating the title must not erase the description.

## Extension — Trace the persistent boundary

After your memory solution passes, read [routes.mjs](./routes.mjs) and [sql.mjs](./sql.mjs). Identify where the verified bearer session becomes an account ID. Explain why `DELETE ... WHERE id = $1 AND owner_id = $2 RETURNING id` remains safe if the ticket's owner changes just before it runs, whereas a separate JavaScript ownership check followed by an unrestricted DELETE does not.

With a **disposable** PostgreSQL 18 environment, run the documented HTTP checker against [app.mjs](./app.mjs) and then the [deliberately unscoped adapter](./unsafe-unscoped-sql.mjs). The reference must pass, and the unsafe version must fail for a cross-owner read.
