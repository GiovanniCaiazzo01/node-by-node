# 65. Google sign-in with OpenID Connect

A customer signs in with Google and asks to open their Support Desk tickets. Google can tell us **which Google account signed in**. It cannot decide which Support Desk tickets that person owns. How do we accept that identity without accidentally signing them in as someone else?

[Chapter 49](../49-login-sessions-and-tokens/README.md) issued a revocable Support Desk session after checking a password. This chapter establishes identity in a different way, then issues the same kind of session. The exercises use a simulated Google provider and need no account or npm package; this code has never been run against a real Google sign-in.

## 65.1 Three pieces, with different jobs

- **OpenID Connect (OIDC)** adds an identity layer to OAuth 2.0. Its **ID token** is a signed statement about the user, issued for one particular application.
- An **authorization code** is a short-lived value that the browser brings back to our callback. The backend exchanges it with Google for tokens. The **access token** it also receives is for calling Google APIs, not our ticket routes.
- The **Support Desk session** is our own. We create it only after verifying the ID token and finding the matching local account. Ticket ownership checks from [Chapter 50](../50-authorization-and-resource-ownership/README.md) still apply.

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Support Desk
  participant G as Google
  B->>S: begin login
  S-->>B: redirect with state, nonce, PKCE challenge
  B->>G: sign in and consent
  G-->>B: redirect with code and state
  B->>S: callback with code, state and cookie
  S->>S: consume state, compare browser binding
  S->>G: code and PKCE verifier
  G-->>S: ID token
  S->>S: verify token and nonce, find user by sub
  S-->>B: Support Desk session
```

Three random values protect this flow, and each stops a different attack:

- **State** ties the callback to a login that this browser started. Without it, an attacker could make a victim's browser complete the *attacker's* login (login cross-site request forgery, or CSRF).
- The **nonce** comes back inside the ID token, so a token issued for another login attempt is rejected.
- **Proof Key for Code Exchange (PKCE)** sends a hash of a secret at the start and the secret itself during the code exchange. Someone who steals the code cannot use it alone.

## 65.2 Try a complete offline control-flow model

From this directory, with Node.js 22 or newer:

```sh
node example.mjs
node --test flow.test.mjs
```

Expected example output:

```text
authorization code + PKCE: code, S256
local session issued for user: 7
second callback: rejected
```

Read [flow.mjs](./flow.mjs) alongside the output. `begin()` creates the state, nonce and PKCE verifier, keeps them on the server for up to 300 seconds, and builds the authorization URL. `finish()` consumes the state, checks that the same browser came back, exchanges the code, verifies the token and finds the user. A second callback fails because its state is gone.

**The provider in the example is a fake, and its `verifyIdToken()` checks no signature.** Anyone can write a JWT with any claims in it, so decoding a token proves nothing. A real adapter uses a maintained library such as `google-auth-library`:

```js
import { OAuth2Client } from 'google-auth-library';

export function createGoogleProvider({ clientId, clientSecret, redirectUri }) {
  const client = new OAuth2Client(clientId, clientSecret, redirectUri);
  return {
    async exchangeCode({ code, codeVerifier }) {
      const { tokens } = await client.getToken({ code, codeVerifier });
      return { idToken: tokens.id_token };
    },
    async verifyIdToken({ idToken, audience }) {
      const ticket = await client.verifyIdToken({ idToken, audience });
      return ticket.getPayload();
    },
  };
}
```

The library checks the signature, issuer, audience and expiry. It does not check the nonce, which is why our code must. Its error messages can contain the token or its claims, so do not write them to your logs unfiltered.

The browser side needs some care too:

- Bind each attempt to a random, server-generated value in a cookie with `HttpOnly`, `Secure` and `SameSite=Lax`. With `Strict`, the browser would not send the cookie on the redirect back from Google.
- Register the exact callback URL with Google. If you send users to a page after login, accept only known local paths.
- With more than one process, keep pending attempts in shared storage and consume each state atomically, for example with Redis `GETDEL`. The `Map` in the example works in one process only.
- If any step fails, issue no session.

## 65.3 A Google subject is not an email address

The ID token contains several claims. `iss` is the issuer, `aud` is the client ID the token was issued for, `exp` is its expiry, and `sub` is Google's stable identifier for the account. It can also contain an email address.

Look users up by provider and `sub`, never by email. A person can change their address, and an organization can give an old address to someone new. The `sub` does not change.

[identity.mjs](./identity.mjs) applies the account policy to a verified token. It checks issuer, audience, expiry and nonce, then looks for a local user with that `sub`. For a first sign-in, it requires `email_verified === true` and creates an account.

What if a password account already uses the same email? The function refuses. Signing in would hand an existing account to whoever controls that Google account. The safe path is **explicit linking**: the user signs in to the existing account first, then adds Google to it. This chapter does not implement linking.

A real database needs a unique constraint on `(provider, subject)`. Two simultaneous first logins can both find no user and both try to create one. With the constraint, one insert fails, and that request reads the row the other created.

## 65.4 A failure worth testing

The [starter](./starter.mjs) looks up the email and signs in as whoever has it. The [lab](./lab.md) asks you to implement the policy above, and the [solution](./solution.md) explains the choices.

```sh
node check.mjs ./starter.mjs   # expected FAIL (unsafe email lookup)
node check.mjs ./solution.mjs  # expected PASS
```

The checker also tries a wrong audience, issuer, expiry, nonce and subject, and an unverified email. It imports the file you give it, so run it only on code you trust.

**Recap:** verify Google's token with a real library, check that it belongs to the login this browser started, and find the local account by `sub`. Then issue your own session and keep authorizing every ticket as before.

[Previous chapter](../64-object-storage-via-cloudinary/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../66-failure-recovery-integration-lab/README.md)

## Further reading

- [Google's OpenID Connect guide](https://developers.google.com/identity/openid-connect/openid-connect): the server flow step by step.
- [Verify a Google ID token](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token): required checks and library examples.
- [google-auth-library for Node.js](https://github.com/googleapis/google-auth-library-nodejs): the client used in the adapter above.
- [OAuth 2.0 Security Best Current Practice (RFC 9700)](https://www.rfc-editor.org/rfc/rfc9700): state, PKCE and redirect handling.

[Verification record](../../docs/verification/65-google-sign-in-with-openid-connect.md)
