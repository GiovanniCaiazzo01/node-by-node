import { createMemoryCounter, decide, selectIdentity } from './limiter.mjs';

let now = 0;
const counter = createMemoryCounter(() => now);
const identity = selectIdentity({ remoteAddress: '127.0.0.1' });
for (let attempt = 1; attempt <= 4; attempt += 1) {
  const result = await decide({ counter, identity, limit: 3, windowSeconds: 20 });
  console.log(`request ${attempt}: ${result.status}${result.retryAfter ? ` Retry-After: ${result.retryAfter}` : ''}`);
}
now = 20_000;
console.log(`after expiry: ${(await decide({ counter, identity, limit: 3, windowSeconds: 20 })).status}`);
