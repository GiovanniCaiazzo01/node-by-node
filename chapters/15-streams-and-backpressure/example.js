import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exportTicketSummaries } from './solution.js';

const directory = await mkdtemp(join(tmpdir(), 'node-by-node-ch15-'));
try {
  const output = join(directory, 'summary.txt');
  // Tiny chunks deliberately split ticket lines, including UTF-8 sequences.
  await exportTicketSummaries(
    createReadStream(new URL('./fixtures/tickets.ndjson', import.meta.url), { highWaterMark: 7 }),
    createWriteStream(output),
  );
  console.log((await readFile(output, 'utf8')).trimEnd());
} finally {
  await rm(directory, { recursive: true, force: true });
}
