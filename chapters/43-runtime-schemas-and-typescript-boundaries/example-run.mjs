import { buildExample } from './example.mjs';

const app = buildExample();
try {
  const good = await app.inject({ method: 'POST', url: '/preview', payload: { title: 'Email issue' } });
  const bad = await app.inject({ method: 'POST', url: '/preview', payload: { title: 'No' } });
  console.log(`valid: ${good.statusCode} ${good.body}`);
  console.log(`invalid: ${bad.statusCode}`);
} finally {
  await app.close();
}
