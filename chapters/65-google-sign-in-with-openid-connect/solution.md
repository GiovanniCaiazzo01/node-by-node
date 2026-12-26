# Explained solution — identity comes from subject, not email

Compare your work with [solution.mjs](./solution.mjs), which exports the reference function from [identity.mjs](./identity.mjs).

First reject unsupported issuers, the wrong audience, expired tokens, a missing subject or a nonce that does not match the current login attempt. The verifier has already checked the signature and most of these claims. The nonce check happens only here, and repeating the others costs nothing.

Then query `identities.findByGoogleSubject(claims.sub)`. If that subject was already linked to Support Desk user 14, return user 14 even if the email claim has changed. That mapping, rather than the email, is the durable login identity.

For a new subject, the function requires a verified email before creating an account. A collision with an existing password account must stop with `Explicit account linking required`. A matching address is not proof that both accounts belong to the same person. To link them, the user must first sign in to the existing Support Desk account.

Finally, ask the repository to create an account with `{ googleSub, verifiedEmail }`. A real database must enforce a unique `(provider, subject)` key; without it, two simultaneous callbacks can both find no user and both insert one. With it, the second insert fails, and that request can look the user up again.

The result is a local user ID. It goes into a Chapter 49 session, and Chapter 50's checks still decide which tickets that user may open.
