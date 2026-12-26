import { createHash, randomBytes } from 'node:crypto';
import { issueReceipt, verifyReceipt } from './solution.js';

const digest = createHash('sha256').update('ticket-42').digest('hex');
console.log(`Hash is 64 hex digits: ${digest.length === 64}`);

// This ephemeral secret is for a local demonstration only; do not log it.
const key = randomBytes(32);
const receipt = issueReceipt(42, key, { now: 1_000, ttlMs: 5_000 });
console.log(`Valid receipt: ${verifyReceipt(receipt, key, { now: 1_500 })?.ticketId === 42}`);
console.log(`Expired receipt: ${verifyReceipt(receipt, key, { now: 6_000 }) === null}`);
const [body, tag] = receipt.split('.');
const altered = `${body}.${tag[0] === 'A' ? 'B' : 'A'}${tag.slice(1)}`;
console.log(`Tampering rejected: ${verifyReceipt(altered, key, { now: 1_500 }) === null}`);
