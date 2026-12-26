import process from 'node:process';
import { readConfig } from './config.js';

let config;
try {
  config = readConfig(process.env);
} catch (error) {
  console.error(`Configuration error: ${error.message}`);
  process.exitCode = 1;
}

if (config) {
  let stopping = false;
  const timer = setInterval(() => console.log('Waiting for the next ticket batch...'), 1000);

  function stop(signal) {
    if (stopping) return;
    stopping = true;
    clearInterval(timer);
    console.log(`Stopped after ${signal}`);
    process.exitCode = 0;
  }

  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  console.log(`READY: ${config.name}`);
}
