import { resolve, dirname, basename } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { auditContract } from './audit.mjs';
if (process.argv.length !== 3 || !process.argv[2].endsWith('.mjs')) {
  console.error('Usage: node check.mjs <trusted-contract-module.mjs>');
  process.exit(2);
}
const directory = dirname(fileURLToPath(import.meta.url));
const candidate = resolve(directory, process.argv[2]);
if (dirname(candidate) !== directory || basename(candidate) === 'check.mjs') {
  console.error('Only a chapter-local trusted module is accepted');
  process.exit(2);
}
try {
  const mod = await import(pathToFileURL(candidate).href);
  const document = mod.contract ?? mod.unsafeDocument;
  const issues = auditContract(document);
  if (issues.length) {
    for (const issue of issues) console.error(`FAIL: ${issue}`);
    process.exitCode = 1;
  } else {
    console.log('PASS: documented endpoints, bearer requirements and safe response shapes');
  }
} catch (error) {
  console.error(`ERROR: unable to read candidate (${error.code || error.name})`);
  process.exitCode = 2;
}
