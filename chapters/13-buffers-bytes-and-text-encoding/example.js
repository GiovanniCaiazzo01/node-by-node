import { Buffer } from 'node:buffer';
import { StringDecoder } from 'node:string_decoder';
import { decodeNote, encodeNote } from './solution.js';

const note = '€🔧';
const frame = encodeNote(note);
console.log(`String length: ${note.length}`);
console.log(`UTF-8 bytes: ${Buffer.byteLength(note, 'utf8')}`);
console.log(`Frame hex: ${frame.toString('hex')}`);
console.log(`Decoded note: ${decodeNote(frame)}`);

// A byte boundary need not be a UTF-8 character boundary.
const euro = Buffer.from('€', 'utf8');
const first = euro.subarray(0, 1);
const rest = euro.subarray(1);
const naive = first.toString('utf8') + rest.toString('utf8');
const decoder = new StringDecoder('utf8');
const complete = decoder.write(first) + decoder.end(rest);
console.log(`Split decoded separately: ${naive === '€'}`);
console.log(`Split with StringDecoder: ${complete === '€'}`);
