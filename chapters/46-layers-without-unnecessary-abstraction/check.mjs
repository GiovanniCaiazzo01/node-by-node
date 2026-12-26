import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { makeMemoryRepository } from './memory-repository.mjs';

if (process.argv.length !== 3 || !process.argv[2]?.endsWith('.mjs') ||
    !existsSync(resolve(process.argv[2]))) {
  console.error('Usage: node check.mjs <existing-candidate.mjs>');
  process.exitCode = 2;
} else {
  let app;
  let second;
  let third;
  try {
    const { buildApp } = await import(pathToFileURL(resolve(process.argv[2])).href);
    assert.equal(typeof buildApp, 'function');
    const repository = makeMemoryRepository();
    app = buildApp({ repository });
    await app.ready();
    const patch = (url, status) => app.inject({ method: 'PATCH', url, payload: { status } });

    const skipped = await patch('/tickets/101/status', 'resolved');
    assert.equal(skipped.statusCode, 409, 'open -> resolved must be rejected by the business policy');
    assert.equal((await repository.load(101)).status, 'open', 'rejected change must not persist');

    const arrayStatus = await patch('/tickets/101/status', ['in_progress']);
    assert.equal(arrayStatus.statusCode, 400, 'status must be a string without coercion');
    assert.equal((await repository.load(101)).status, 'open', 'invalid input must not persist');

    const changed = await patch('/tickets/101/status', 'in_progress');
    assert.equal(changed.statusCode, 200);
    assert.deepEqual(changed.json(), { id: 101, title: 'Printer offline', status: 'in_progress' });
    assert.equal((await repository.load(101)).status, 'in_progress');
    assert.equal((await patch('/tickets/101/status', 'in_progress')).statusCode, 409);
    assert.equal((await patch('/tickets/101/status', 'resolved')).statusCode, 200);
    assert.equal((await patch('/tickets/101/status', 'in_progress')).statusCode, 409, 'backward transitions must be rejected');
    assert.equal((await repository.load(101)).status, 'resolved');
    assert.equal((await patch('/tickets/102/status', 'resolved')).statusCode, 200);
    assert.equal((await patch('/tickets/999/status', 'resolved')).statusCode, 404);
    assert.equal((await patch('/tickets/nope/status', 'resolved')).statusCode, 400);
    assert.equal((await patch('/tickets/9007199254740992/status', 'resolved')).statusCode, 400);
    assert.equal((await patch('/tickets/101/status', 'unknown')).statusCode, 400);
    const missing = await app.inject({ method: 'PATCH', url: '/tickets/101/status', payload: {} });
    assert.equal(missing.statusCode, 400);

    second = buildApp();
    const fresh = await second.inject({ method: 'PATCH', url: '/tickets/101/status', payload: { status: 'in_progress' } });
    assert.equal(fresh.statusCode, 200, 'a new instance must not share changed tickets');
    third = buildApp();
    const independent = await third.inject({ method: 'PATCH', url: '/tickets/101/status', payload: { status: 'in_progress' } });
    assert.equal(independent.statusCode, 200, 'each default app must get a fresh repository');
    console.log('PASS: HTTP mapping, policy, conditional storage and instance isolation');
  } catch (error) {
    console.error(`FAIL: ${error.message}`);
    process.exitCode = 1;
  } finally {
    if (third) await third.close().catch(() => {});
    if (second) await second.close().catch(() => {});
    if (app) await app.close().catch(() => {});
  }
}
