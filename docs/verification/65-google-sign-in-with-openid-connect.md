# Verification record: 65. Google sign-in with OpenID Connect

Dated evidence for [the lesson](../../chapters/65-google-sign-in-with-openid-connect/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Primary documentation consulted **2026-11-14**: [Google OpenID Connect server flow](https://developers.google.com/identity/openid-connect/openid-connect), [OIDC endpoint and claim reference](https://developers.google.com/identity/openid-connect/reference), [Google server-side ID token verification](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token), [google-auth-library OAuth2Client source](https://github.com/googleapis/google-auth-library-nodejs/blob/main/src/auth/oauth2client.ts), and [Node.js crypto](https://nodejs.org/api/crypto.html) (`randomBytes`, `createHash`). The 300-second pending state, rejection of email collisions, verified-email signup policy and in-memory fixtures are **course decisions**.

Linux x86_64, Node.js `v22.16.0`, npm `10.9.2`: `node example.mjs` printed the three documented lines; `node --test flow.test.mjs` passed **11/11**; `node check.mjs solution.mjs` passed; `node check.mjs starter.mjs` exited 1 specifically for the unsafe email lookup; `node check.mjs` exited 2 for usage; syntax checks passed for all chapter `.mjs` files. **Not run:** actual Google authorization-code exchange, live signature verification or key rotation, official SDK installation, real cookies/HTTP redirects, PostgreSQL unique conflicts, Fastify routes, account linking, distributed state consumption, and browser security tests. The offline fake cannot prove a genuine Google login. The chapter remains **PARTIAL**; see [project progress](../README.md).
