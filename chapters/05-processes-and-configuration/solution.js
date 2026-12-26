import process from 'node:process';
import { readConfig } from './config.js';

try {
  const { name, batchSize, dryRun } = readConfig(process.env);
  console.log(`Plan for ${name}: ${batchSize} ticket(s); dry run: ${dryRun ? 'yes' : 'no'}`);
} catch (error) {
  console.error(`Configuration error: ${error.message}`);
  process.exitCode = 1;
}
