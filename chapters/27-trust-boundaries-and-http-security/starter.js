import { createServer } from 'node:http';

// Lab: replace this placeholder with createSecurityServer() from lab.md.
// Run: node check.mjs ./starter.js
export function createSecurityServer() {
  return createServer((_request, response) => {
    response.writeHead(501, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Not implemented');
  });
}
