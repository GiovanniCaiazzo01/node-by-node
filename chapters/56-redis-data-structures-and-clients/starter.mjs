// Lab starter: the hash works, but a missing TTL can leave a stale view indefinitely.
export async function storeTicketView(client, key, ticket) {
  await client.hSet(key, { title: ticket.title, status: ticket.status });
  // TODO: give the entire hash a 60-second lifetime.
  return client.hGetAll(key);
}
