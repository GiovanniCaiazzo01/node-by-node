import { request as httpRequest } from 'node:http';
import { connect } from 'node:net';

// The factory comes from the chapter under test. It must not listen itself.
export async function withServer(factory, run) {
  const server = factory();
  let listening = false;
  try {
    await new Promise((resolve, reject) => {
      const onError = (error) => reject(error);
      server.once('error', onError);
      server.listen(0, '127.0.0.1', () => {
        server.off('error', onError);
        listening = true;
        resolve();
      });
    });
    return await run(server.address().port, server);
  } finally {
    if (listening) {
      await new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
        // If an assertion throws mid-response, do not leave an open fixture.
        server.closeAllConnections();
      });
    }
  }
}

export function send(port, { method = 'GET', path = '/tickets', headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = httpRequest({
      hostname: '127.0.0.1', port, method, path,
      agent: false, headers: { Connection: 'close', ...headers },
    }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('error', reject);
      res.on('end', () => {
        if (!res.complete) return reject(new Error('incomplete response body'));
        resolve({ status: res.statusCode, headers: res.headers,
          body: Buffer.concat(chunks) });
      });
    });
    req.setTimeout(2_000, () => req.destroy(new Error('test request was inactive for 2 seconds')));
    req.on('error', reject);
    req.end();
  });
}

// Raw HTTP is useful when the high-level client would normalize our inputs.
export function sendRaw(port, wire) {
  return new Promise((resolve, reject) => {
    const socket = connect(port, '127.0.0.1');
    const chunks = [];
    socket.setTimeout(2_000, () => socket.destroy(new Error('raw request was inactive for 2 seconds')));
    socket.on('connect', () => socket.end(wire));
    socket.on('data', (chunk) => chunks.push(chunk));
    socket.on('error', reject);
    socket.on('close', (hadError) => {
      if (!hadError) resolve(Buffer.concat(chunks).toString('latin1'));
    });
  });
}
