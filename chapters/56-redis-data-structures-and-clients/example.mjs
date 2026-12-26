import { pathToFileURL } from 'node:url';
import { keysFor, TTL_SECONDS } from './keyspace.mjs';

export async function runExample(client, keys) {
  await client.set(keys.notice, 'Scheduled maintenance', { EX: TTL_SECONDS });
  await client.hSet(keys.ticket, { title: 'Cannot log in', status: 'open' });
  await client.expire(keys.ticket, TTL_SECONDS);
  await client.sAdd(keys.tags, ['login', 'urgent', 'login']);
  await client.expire(keys.tags, TTL_SECONDS);

  const notice = await client.get(keys.notice);
  const ticket = await client.hGetAll(keys.ticket);
  const tags = (await client.sMembers(keys.tags)).sort();
  const ttl = await client.ttl(keys.notice);
  return { notice, ticket, tags, ttl };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let connected = false;
  try {
    const { withRedis } = await import('./client.mjs');
    const result = await withRedis(async (client) => {
      connected = true;
      const keys = keysFor();
      try {
        return await runExample(client, keys);
      } finally {
        await client.del(Object.values(keys));
      }
    });
    console.log(result.notice);
    console.log(`${result.ticket.title} (${result.ticket.status})`);
    console.log(result.tags.join(', '));
    console.log(`Notice TTL: ${result.ttl} seconds`);
  } catch (error) {
    console.error(connected ? `FAIL: ${error.message}` : 'SETUP: run npm ci and start the disposable Chapter 56 Redis server');
    process.exitCode = connected ? 1 : 2;
  }
}
