import { buildExampleApp } from './example.mjs';

const { app, events } = buildExampleApp();
try {
  const response = await app.inject({ method: 'GET', url: '/demo' });
  console.log('response:', response.statusCode, JSON.stringify(response.json()));
  console.log('order:', events.join(' > '));
} finally {
  await app.close();
}
