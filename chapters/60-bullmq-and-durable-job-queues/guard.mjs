export const LOCAL_REDIS_URL = 'redis://127.0.0.1:16379';
export function assertLocalRedis(url = process.env.REDIS_URL ?? LOCAL_REDIS_URL) {
  if (url !== LOCAL_REDIS_URL) {
    throw new Error(`Use only the disposable Chapter 56 Redis at ${LOCAL_REDIS_URL}`);
  }
  return { host: '127.0.0.1', port: 16379 };
}
export function assertRunQueue(name) {
  if (!/^desk-ch60-[0-9a-f]{32}$/.test(name)) throw new Error('invalid run-scoped queue name');
  return name;
}
