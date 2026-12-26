import { createServer } from 'node:http';

// A deliberately broken fixture, NOT an alternative implementation.
// It makes the naive GET test pass while ignoring routes and CORS rules.
export function createSecurityServer() {
  return createServer((request, response) => {
    const body = JSON.stringify([{ id: 'T-42', title: 'Café access' }]);
    response.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': request.headers.origin ?? '*',
    });
    response.end(body);
  });
}
