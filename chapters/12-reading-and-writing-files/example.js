import { readFile as readWithCallback, readFileSync } from 'node:fs';
import { mkdtemp, open, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const source = new URL('./fixtures/42.json', import.meta.url);
const syncTicket = JSON.parse(readFileSync(source, 'utf8'));
console.log(`Sync: #${syncTicket.id}`);

const callbackTicket = await new Promise((resolve, reject) => {
  readWithCallback(source, 'utf8', (error, text) => {
    if (error) return reject(error);
    try {
      resolve(JSON.parse(text));
    } catch (parseError) {
      reject(parseError);
    }
  });
});
console.log(`Callback: #${callbackTicket.id}`);

const promiseTicket = JSON.parse(await readFile(source, 'utf8'));
console.log(`Promise: #${promiseTicket.id}`);

// All changes happen in a disposable folder, not the committed fixture.
const directory = await mkdtemp(path.join(tmpdir(), 'node-by-node-12-'));
try {
  const savedPath = path.join(directory, '42.json');
  await writeFile(savedPath, JSON.stringify({ ...promiseTicket, status: 'resolved' }) + '\n');
  const handle = await open(savedPath, 'r');
  try {
    const saved = JSON.parse(await handle.readFile('utf8'));
    console.log(`Saved: ${saved.status}`);
  } finally {
    await handle.close();
  }
} finally {
  await rm(directory, { recursive: true, force: true });
}
