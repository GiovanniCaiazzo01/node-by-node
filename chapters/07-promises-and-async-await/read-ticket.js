import { readFile } from 'node:fs/promises';

export async function readTicket(filePath) {
  const text = await readFile(filePath, 'utf8');
  return JSON.parse(text);
}
