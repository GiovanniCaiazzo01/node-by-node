import { pathToFileURL } from 'node:url';
import { verifyContracts } from './contract.mjs';
import { localTarget, measure, ProbeWarmupError } from './probe.mjs';

// Failed measured work and later warm-ups may have earlier observations to preserve.
export class PairedTrialAbort extends Error {
  constructor(message, report) {
    super(message);
    this.name = 'PairedTrialAbort';
    this.report = report;
  }
}

// A repeated local observation, not a claim about Watt or production.
export async function runPairedTrials(nativeOrigin, candidateOrigin, {
  pairs = 3, attempts = 80, concurrency = 4, warmup = concurrency
} = {}) {
  // Apply resource budgets before contacting either listener.
  if (!Number.isInteger(pairs) || pairs < 2 || pairs > 5 ||
      ![attempts, concurrency, warmup].every(Number.isInteger) ||
      attempts < 1 || attempts > 250 || concurrency < 1 || concurrency > 16 ||
      warmup < 0 || warmup > 100 ||
      (warmup !== 0 && warmup < concurrency)) {
    throw new RangeError('Invalid paired workload (2..5 pairs, 1..250 attempts, 1..16 clients, sufficient warm-up)');
  }
  const origins = {
    native: localTarget(nativeOrigin),
    candidate: localTarget(candidateOrigin)
  };
  // Contract failures are not slow-but-valid measurement results.
  const contract = await verifyContracts(origins.native, origins.candidate);
  const trials = [];
  const evidence = {
    contractChecks: contract.checked,
    pairs, node: process.version, origins,
    caveat: 'Both listeners remain live on one host. No Watt or production advantage follows from these observations.'
  };
  for (let pair = 1; pair <= pairs; pair++) {
    const order = pair % 2 ? ['native', 'candidate'] : ['candidate', 'native'];
    for (const label of order) {
      let measured;
      try {
        measured = await measure(origins[label], { attempts, concurrency, warmup });
      } catch (error) {
        // No measurements exist for this trial. Earlier finished trials are
        // evidence worth retaining; a failure on the first warm-up is not.
        if (!(error instanceof ProbeWarmupError) || trials.length === 0) throw error;
        throw new PairedTrialAbort(
          `Pair ${pair} (${label}) warm-up failed: ${error.message}`,
          { ...evidence, status: 'aborted', trials, failure: { pair, label, stage: 'warmup' } }
        );
      }
      const trial = { pair, label, ...measured };
      trials.push(trial);
      if (measured.failed || measured.succeeded !== attempts) {
        throw new PairedTrialAbort(
          `Pair ${pair} (${label}) had ${measured.failed} failed request(s); comparison stopped`,
          { ...evidence, status: 'aborted', trials, failure: {
            pair, label, succeeded: measured.succeeded, failed: measured.failed
          } }
        );
      }
    }
  }
  return { ...evidence, status: 'complete', trials };
}

const USAGE = 'Usage: node paired.mjs <native-loopback-origin> <candidate-loopback-origin> [pairs] [attempts] [concurrency]';
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.length < 2 || args.length > 5 ||
      args.slice(2).some(value => !/^\d+$/.test(value))) {
    console.error(USAGE);
    process.exitCode = 2;
  } else {
    const [native, candidate, pairArg, attemptArg, clientArg] = args;
    const config = {
      pairs: pairArg === undefined ? 3 : Number(pairArg),
      attempts: attemptArg === undefined ? 80 : Number(attemptArg),
      concurrency: clientArg === undefined ? 4 : Number(clientArg)
    };
    try {
      // Bad configuration is a usage error, not a failed live HTTP comparison.
      const out = await runPairedTrials(native, candidate, config);
      console.log(JSON.stringify(out, null, 2));
    } catch (error) {
      // An aborted sequence is a failure, but keep its earlier measured evidence.
      if (error instanceof PairedTrialAbort) console.log(JSON.stringify(error.report, null, 2));
      console.error(`${error instanceof RangeError ? 'USAGE' : 'FAIL'}: ${error.message}`);
      process.exitCode = error instanceof RangeError ? 2 : 1;
    }
  }
}
