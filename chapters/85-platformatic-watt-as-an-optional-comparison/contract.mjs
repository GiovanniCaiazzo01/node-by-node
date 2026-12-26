import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';
import { localTarget } from './probe.mjs';
import { health, ticket } from './domain.mjs';

// Functional equivalence is a prerequisite for comparing response times.
// This checks the tiny chapter fixture, not the full Support Desk contract.
const MAX_BODY_BYTES = 8192;
const ROUTES = [
  { path: '/health', status: 200, expected: health() },
  { path: '/tickets/101', status: 200, expected: ticket() },
  { path: '/__contract_missing__', status: 404 }
];

async function boundedJson(response) {
  if (response.headers.get('content-type')?.toLowerCase().split(';', 1)[0].trim() !== 'application/json') {
    await response.body?.cancel();
    throw new Error('expected application/json');
  }
  if (!response.body) throw new Error('missing response body');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '';
  let total = 0;
  for await (const chunk of response.body) {
    total += chunk.byteLength;
    if (total > MAX_BODY_BYTES) throw new Error('response exceeds 8 KiB');
    text += decoder.decode(chunk, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

export async function verifyContracts(nativeOrigin, candidateOrigin) {
  // Validate BOTH origins before sending requests; never accept credentials,
  // external hosts, query strings or extra URL paths.
  const base = [nativeOrigin, candidateOrigin].map(origin => {
    if (typeof origin !== 'string') throw new TypeError('Both origins must be strings');
    return localTarget(origin.endsWith('/') ? origin : `${origin}/`);
  });
  if (base[0] === base[1]) throw new RangeError('Use two distinct server origins');

  for (const [index, origin] of base.entries()) {
    const label = index === 0 ? 'native' : 'candidate';
    for (const route of ROUTES) {
      try {
        const response = await fetch(`${origin}${route.path}`, {
          redirect: 'error', signal: AbortSignal.timeout(3000)
        });
        if (response.status !== route.status) {
          await response.body?.cancel();
          throw new Error(`expected HTTP ${route.status}, received ${response.status}`);
        }
        if (route.expected !== undefined && !isDeepStrictEqual(await boundedJson(response), route.expected)) {
          throw new Error('JSON response does not match the expected ticket contract');
        }
        if (route.expected === undefined) await response.body?.cancel();
      } catch (error) {
        throw new Error(`${label} ${route.path}: ${error.message}`, { cause: error });
      }
    }
  }
  return { checked: base.length * ROUTES.length, paths: ROUTES.map(route => route.path) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 4) {
    console.error('Usage: node contract.mjs http://127.0.0.1:<native-port> http://127.0.0.1:<candidate-port>');
    process.exitCode = 2;
  } else {
    try {
      const report = await verifyContracts(process.argv[2], process.argv[3]);
      console.log(`PASS: ${report.checked} HTTP contract checks across two servers`);
    } catch (error) {
      console.error(`FAIL: ${error.message}`);
      process.exitCode = 1;
    }
  }
}
