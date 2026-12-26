# Solution — Reproduce a support-desk project

Start from the scratch copy described in the [lab](./lab.md). The solution file [solution.mjs](./solution.mjs) is short:

```js
import ticketLabel from 'ticket-label';

const ticket = { id: 18, status: 'resolved', title: 'Cannot log in' };
console.log(ticketLabel(ticket));
```

It passes a ticket object to the installed package. The label's formatting stays in one place, rather than being duplicated in every report. In your scratch copy you can save this logic as `lab-answer.mjs`.

Add this entry under `scripts` in the existing `package.json`:

```json
"lab": "node lab-answer.mjs"
```

Keep the existing scripts and their commas valid. Run:

```sh
npm run lab
node check.mjs ./lab-answer.mjs
```

The expected line is `#18 [resolved] Cannot log in`. The checker also tests clean installation and the missing-lockfile-entry failure in a fresh temporary directory. Adding only an npm script does not change the requested dependency tree, so the existing lockfile remains consistent.

Now compare dependency scopes. `npm ci --omit=dev --offline --ignore-scripts --no-audit --no-fund` leaves `ticket-label` available and omits `ticket-inspect` from `node_modules`. This is why `npm start` still works: the ticket formatter never uses `ticket-inspect`. Restore both scopes afterward with a normal `npm ci --offline --ignore-scripts --no-audit --no-fund`.

For the mismatch test, save `package.json`, add `"unlocked-ticket-label": "file:./packages/ticket-label"` to `dependencies`, and run the same offline `npm ci`. It should fail because the lockfile has no entry for that newly requested package. The exact error wording depends on npm. Restore `package.json` and repeat the clean install; it should succeed.

The manifest describes **requested dependencies** and runnable project scripts. The lockfile records the **resolved dependency tree**, so a clean install can fail rather than silently choosing a different tree. `npm install` is appropriate when intentionally adding or updating dependencies: review its changed manifest and lockfile together. `npm ci` is appropriate when reproducing a recorded tree without changing those records.

A lockfile is not a security audit or a guarantee that the same software will behave identically on every platform. In this lesson it also does not contain the bodies of the local `file:` packages, which must be included separately.
