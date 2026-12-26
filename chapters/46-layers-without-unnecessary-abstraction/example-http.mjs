import { buildApp } from './solution.mjs';
const app = buildApp();
try {
  const success = await app.inject({ method: 'PATCH', url: '/tickets/101/status', payload: { status: 'in_progress' } });
  const conflict = await app.inject({ method: 'PATCH', url: '/tickets/101/status', payload: { status: 'open' } });
  console.log('updated:', success.statusCode, JSON.stringify(success.json()));
  console.log('conflict:', conflict.statusCode, JSON.stringify(conflict.json()));
} finally {
  await app.close();
}
