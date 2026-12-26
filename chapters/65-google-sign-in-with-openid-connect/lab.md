# Lab — identify a Google account without silent email linking

You already have a **cryptographically verified** Google ID-token payload from an injected verifier. Decide which Support Desk account, if any, may receive a local session.

Copy `starter.mjs` to `candidate.mjs`. Export an async `resolveGoogleUser({ claims, identities, clientId, nonce, nowSeconds })` function. The `identities` adapter supplies:

- `findByGoogleSubject(sub)` — returns a linked local user or `null`.
- `existsByEmail(email)` — returns true if a local account already uses this address.
- `createGoogleUser({ googleSub, verifiedEmail })` — creates a new provider-bound local user.

Check `iss` (`https://accounts.google.com` or `accounts.google.com`), exact `aud`, `exp` strictly later than `nowSeconds`, non-empty `sub`, and exact `nonce` **before** accessing identities. For an already bound subject, return that account. For a new subject, require `email_verified === true` and a non-empty email. If that email exists in a different account, throw an error whose message contains `link`. Otherwise call `createGoogleUser()` once with the stable subject and verified email. Do not log token claims or silently use `findByEmail()` to sign someone in.

Run:

```sh
test -e candidate.mjs || cp starter.mjs candidate.mjs
node check.mjs ./candidate.mjs
node check.mjs ./starter.mjs
node check.mjs ./solution.mjs
```

The checker prints `PASS: subject binding, explicit linking and invalid claims` for a correct candidate, and the starter must fail. Explain why a verified email is not a safe replacement for the Google `sub`. Then describe what happens when two first logins for the same Google account arrive together, and which database constraint you would need.

This function assumes the token's signature has already been verified. Never call it with claims you only decoded.
