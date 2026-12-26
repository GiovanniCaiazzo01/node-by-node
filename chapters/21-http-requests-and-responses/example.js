import { planTicketReply } from './solution.js';

for (const [method, path] of [
  ['GET', '/tickets/T-42'],
  ['HEAD', '/tickets/T-42'],
  ['GET', '/health'],
  ['POST', '/tickets/T-42'],
  ['GET', '/tickets/unknown'],
]) {
  const reply = planTicketReply({ method, path });
  const length = reply.headers['Content-Length'] ?? 'absent';
  console.log(`${method} ${path} -> ${reply.status}; Content-Length: ${length}; body bytes: ${Buffer.byteLength(reply.body)}`);
}
