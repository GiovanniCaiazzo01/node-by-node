import { decide, selectIdentity } from './limiter.mjs';

export async function evaluateRequest({ counter, userId = null, remoteAddress, headers = {} }) {
  // The caller supplies userId only after verifying a session. Headers are untrusted.
  const identity = selectIdentity({ userId, remoteAddress });
  return decide({ counter, identity, limit: 3, windowSeconds: 20 });
}
