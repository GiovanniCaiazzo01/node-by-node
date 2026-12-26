import { decide, selectIdentity } from './limiter.mjs';

export async function evaluateRequest({ counter, userId = null, remoteAddress, headers = {} }) {
  // TODO: never accept a client-supplied forwarding header as the socket identity.
  const identity = selectIdentity({ userId, remoteAddress: headers['x-forwarded-for'] ?? remoteAddress });
  return decide({ counter, identity, limit: 3, windowSeconds: 20 });
}
