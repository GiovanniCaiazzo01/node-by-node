// A synthetic Support Desk search, deliberately CPU-heavy but bounded.
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';

const titles = Array.from({ length: 6_000 }, (_, index) =>
  `Priority Ticket ${index} needs owner review before open status changes`,
);
const words = ['priority', 'ticket', 'needs', 'owner', 'review', 'open'];

export function normalizeTitle(title) {
  return title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ');
}

// The waste: normalize the same title again for every search word.
export function scanRepeatedly(items, terms) {
  let matches = 0;
  for (const title of items) {
    if (terms.every((term) => normalizeTitle(title).includes(term))) matches++;
  }
  return matches;
}

export function scanOnce(items, terms) {
  let matches = 0;
  for (const title of items) {
    const normalized = normalizeTitle(title);
    if (terms.every((term) => normalized.includes(term))) matches++;
  }
  return matches;
}

export function runWorkload(mode, rounds = 20) {
  if (!['repeated', 'once'].includes(mode)) throw new RangeError('mode must be repeated or once');
  if (!Number.isInteger(rounds) || rounds < 1 || rounds > 100) throw new RangeError('rounds must be 1..100');
  const scan = mode === 'repeated' ? scanRepeatedly : scanOnce;
  let result = 0;
  const started = performance.now();
  for (let i = 0; i < rounds; i++) result += scan(titles, words);
  return { mode, matches: result, elapsedMs: performance.now() - started };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = runWorkload(process.argv[2], 20);
    console.log(`mode=${result.mode} matches=${result.matches} elapsedMs=${result.elapsedMs.toFixed(1)}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
