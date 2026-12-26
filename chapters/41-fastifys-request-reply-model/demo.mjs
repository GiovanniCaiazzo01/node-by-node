import { buildExampleApp } from './example.mjs';

const app = buildExampleApp();
try {
  const address = await app.listen({ host: '127.0.0.1', port: 3000 });
  console.log(`Listening on ${address}; press Ctrl+C to stop`);
} catch (error) {
  console.error('Could not start local demo:', error.message);
  await app.close();
  process.exitCode = 1;
}
