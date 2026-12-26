import { buildExampleApp } from './example.mjs';

const app = buildExampleApp();
try {
  for (const url of ['/tickets/101', '/tickets/999', '/tickets/abc']) {
    const response = await app.inject({ method: 'GET', url });
    console.log(`${url}: ${response.statusCode} ${response.body}`);
  }
} finally {
  await app.close();
}
