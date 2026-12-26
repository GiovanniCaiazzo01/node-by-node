import { createClient } from 'redis';
import { assertLocalUrl, LOCAL_URL } from './keyspace.mjs';

// A bounded local demonstration, not a production retry policy.
export async function withRedis(work, url = LOCAL_URL) {
  assertLocalUrl(url);
  const client = createClient({
    url,
    socket: { connectTimeout: 2_000, socketTimeout: 5_000, reconnectStrategy: false },
  });
  client.on('error', () => console.error('Redis connection error (details omitted)'));
  try {
    await client.connect();
    return await work(client);
  } finally {
    if (client.isOpen) await client.close();
  }
}
