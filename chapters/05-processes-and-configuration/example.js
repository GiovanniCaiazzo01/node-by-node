import process from 'node:process';
import { readConfig } from './config.js';

try {
  const config = readConfig(process.env);
  console.log(`Queue: ${config.name}`);
  console.log(`Batch size: ${config.batchSize}`);
  console.log(`Dry run: ${config.dryRun ? 'yes' : 'no'}`);
} catch (error) {
  console.error(`Configuration error: ${error.message}`);
  process.exitCode = 1;
}
