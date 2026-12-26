// All commands execute as one server-side Lua script. This is not a local transaction.
// A short script keeps Redis from executing other client commands mid-decision.
export const FIXED_WINDOW_LUA = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return {count, redis.call('TTL', KEYS[1])}
`;

// The client must connect only to Chapter 56's disposable Redis instance.
// The namespace must be generated freshly for each exercise run.
export function createRedisCounter(client, namespace) {
  if (!client || typeof client.eval !== 'function') throw new TypeError('Expected a Redis command client');
  if (!/^[0-9a-f]{32}$/.test(namespace ?? '')) throw new TypeError('Expected a 32-hex run namespace');
  return Object.freeze({
    async consume(identity, windowSeconds) {
      if (typeof identity !== 'string' ||
          !/^(?:user:[1-9][0-9]*|ip:[0-9a-f:.]+)$/i.test(identity) ||
          !Number.isSafeInteger(windowSeconds) || windowSeconds < 1 || windowSeconds > 3600) {
        throw new TypeError('Invalid scoped identity or expiry');
      }
      const key = `desk:ch58:${namespace}:${identity}`;
      const response = await client.eval(FIXED_WINDOW_LUA, {
        keys: [key], arguments: [String(windowSeconds)],
      });
      if (!Array.isArray(response) || response.length !== 2 ||
          !response.every(Number.isSafeInteger) || response[0] < 1 ||
          response[1] < 0 || response[1] > windowSeconds) {
        throw new Error('Unexpected Redis counter response');
      }
      return { count: response[0], ttl: Math.max(1, response[1]) };
    },
  });
}
