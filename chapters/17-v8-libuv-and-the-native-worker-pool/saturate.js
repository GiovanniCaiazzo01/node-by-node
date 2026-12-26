// Fill the native pool with slow hashes, then ask for one tiny file operation.
import { pbkdf2 } from 'node:crypto';
import { stat } from 'node:fs';
import { fileURLToPath } from 'node:url';

const start = performance.now();
const elapsed = () => `${Math.round(performance.now() - start)} ms`;

for (let job = 1; job <= 8; job += 1) {
  pbkdf2('synthetic-password', 'salt', 600_000, 64, 'sha512', (error) => {
    if (error) throw error;
    console.log(`hash ${job} finished at ${elapsed()}`);
  });
}

stat(fileURLToPath(import.meta.url), (error) => {
  if (error) throw error;
  console.log(`file stat finished at ${elapsed()}`);
});

setTimeout(() => console.log(`timer ran at ${elapsed()}`), 20);
