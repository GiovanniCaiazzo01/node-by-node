import { request } from 'node:http';
import { once } from 'node:events';
import { createBodyServer } from './body.js';

function post(port, body, contentType = 'application/json') {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path: '/tickets', method: 'POST',
      headers: { 'Content-Type': contentType }, agent: false }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode,
        body: Buffer.concat(chunks).toString('utf8') }));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end(body);
  });
}

const server = createBodyServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
  const { port } = server.address();
  for (const body of ['{"title":"Café access"}', '{oops', JSON.stringify({ title: 'x'.repeat(300) })]) {
    const result = await post(port, body);
    console.log(`POST /tickets -> ${result.status}; ${result.body}`);
  }
} finally {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}
