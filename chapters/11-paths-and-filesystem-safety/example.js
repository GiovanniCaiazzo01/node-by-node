import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// This URL is relative to this module, regardless of the shell's directory.
const ticketURL = new URL('./data/tickets/42.json', import.meta.url);
const ticketPath = fileURLToPath(ticketURL);
const ticket = JSON.parse(await readFile(ticketURL, 'utf8'));

console.log(`Ticket: #${ticket.id} (${ticket.status})`);
console.log(`Module-relative path is absolute: ${path.isAbsolute(ticketPath)}`);
console.log(`Path/URL round trip: ${fileURLToPath(pathToFileURL(ticketPath)) === ticketPath}`);
