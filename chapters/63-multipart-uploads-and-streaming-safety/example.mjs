import { Readable } from 'node:stream';
import { inspectPngFile } from './solution.mjs';

// A tiny PNG fixture supplied as bytes, never a filename supplied by a client.
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/eb8AAAAASUVORK5CYII=', 'base64');
const pieces = [];
for (let i = 0; i < png.length; i += 3) pieces.push(png.subarray(i, i + 3));
const result = await inspectPngFile(Readable.from(pieces));
console.log(`accepted: ${result.width}x${result.height}, ${result.bytes} bytes`);
try {
  await inspectPngFile(Readable.from([Buffer.from('not an image')]));
} catch (error) {
  console.log(`rejected: ${error.message}`);
}
