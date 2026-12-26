import { gunzipSync } from 'node:zlib';
import { compressTicketNotes } from './solution.js';

const events = [];
setImmediate(() => events.push('event-loop callback'));

const [data] = await compressTicketNotes(['Customer saw a timeout.']);
await new Promise((resolve) => setImmediate(resolve));

console.log('Note restored:', gunzipSync(data).toString('utf8'));
console.log('Compressed result is a Buffer:', Buffer.isBuffer(data));
console.log('An event-loop callback ran:', events.includes('event-loop callback'));
