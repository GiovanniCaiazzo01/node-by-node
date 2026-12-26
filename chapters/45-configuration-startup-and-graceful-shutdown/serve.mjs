import { readConfig } from './config.mjs';
import { createShutdown } from './shutdown.mjs';
import { buildService } from './solution.mjs';

async function main() {
  const config = readConfig(process.env); // Reject invalid settings before listening.
  let beats = 0;
  const timer = setInterval(() => { beats += 1; }, 1000);
  const resource = {
    get beats() { return beats; },
    async close() { clearInterval(timer); }
  };
  const { app, markUnready } = buildService({ resource });
  const shutdown = createShutdown({ markUnready, close: () => app.close() });
  let stopping = false;

  async function onSignal(signal) {
    if (stopping) return;
    stopping = true;
    console.log(`Received ${signal}; closing the server`);
    try {
      await shutdown();
      console.log('Server and sample timer closed');
    } catch (error) {
      console.error('Shutdown failed:', error.message);
      process.exitCode = 1;
    }
  }

  try {
    const address = await app.listen({ ...config });
    // Keep the listeners: with `npm start`, one Ctrl+C can deliver SIGINT twice.
    process.on('SIGINT', onSignal);
    process.on('SIGTERM', onSignal);
    console.log(`Listening on ${address}`);
  } catch (error) {
    console.error('Startup failed:', error.message);
    try { await shutdown(); } catch (closeError) {
      console.error('Cleanup failed:', closeError.message);
    }
    process.exitCode = 1;
  }
}

main().catch(error => {
  console.error('Configuration or setup failed:', error.message);
  process.exitCode = 1;
});
