import { runReport } from './runner.mjs';

console.log((await runReport('T-42')).trim());
try {
  await runReport('fail');
} catch (error) {
  console.log('Failure detected:', error.message);
}
