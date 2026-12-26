import { digestToken, issueToken, tokenFromAuthorization } from './tokens.mjs';

const session = issueToken(Date.UTC(2026, 10, 13));
console.log('Token is 64 hex characters:', /^[a-f0-9]{64}$/.test(session.token));
console.log('Stored digest differs from token:', session.digest !== session.token);
console.log('Bearer header accepted:', tokenFromAuthorization(`Bearer ${session.token}`) === session.token);
console.log('Malformed token rejected:', digestToken('guess') === null);
console.log('Absolute expiry:', session.expiresAt.toISOString());
// Do not print real tokens or password verifiers in application logs.
