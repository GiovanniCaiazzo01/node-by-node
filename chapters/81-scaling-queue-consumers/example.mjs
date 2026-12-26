import { runFleet } from './fleet.mjs';

try {
  const result = await runFleet();
  console.log(`completed simulated notifications: ${result.completed}`);
  console.log(`distinct consumer processes: ${result.consumerPids.length}`);
  console.log(`peak shared downstream slots: ${result.peakActive} (budget 3)`);
  console.log(`peak work per consumer: ${result.peakByConsumer.join(', ')} (limit 2 each)`);
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
}
