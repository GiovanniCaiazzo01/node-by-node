// Lab solution: preserve a short-lived ticket view as one Redis hash.
export async function storeTicketView(client, key, ticket) {
  if (!ticket || typeof ticket.title !== 'string' || typeof ticket.status !== 'string') {
    throw new TypeError('A title and status are required');
  }
  await client.hSet(key, { title: ticket.title, status: ticket.status });
  await client.expire(key, 60);
  return client.hGetAll(key);
}
