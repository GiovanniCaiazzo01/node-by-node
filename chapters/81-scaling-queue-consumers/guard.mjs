export const LOCAL_REDIS_URL = 'redis://127.0.0.1:16379';

export function localRedis(url = process.env.REDIS_URL ?? LOCAL_REDIS_URL) {
  if (url !== LOCAL_REDIS_URL) {
    throw new Error(`This demo accepts only ${LOCAL_REDIS_URL}`);
  }
  return { host: '127.0.0.1', port: 16379 };
}

export function runQueue(name) {
  if (typeof name !== 'string' || !/^desk-ch81-[a-f0-9]{32}$/.test(name)) {
    throw new Error('expected an isolated Chapter 81 queue name');
  }
  return name;
}
