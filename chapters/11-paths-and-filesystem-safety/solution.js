import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';

function strictlyInside(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== '' &&
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative);
}

/**
 * Read a JSON ticket under a trusted, absolute root directory.
 * Assumes the directory tree cannot be changed by an adversary during the check/read.
 */
export async function readTicket(rootDirectory, relativeName) {
  if (typeof rootDirectory !== 'string' || !path.isAbsolute(rootDirectory)) {
    throw new TypeError('rootDirectory must be an absolute path string');
  }
  if (typeof relativeName !== 'string' || relativeName.length === 0) {
    throw new TypeError('relativeName must be a non-empty string');
  }
  if (path.isAbsolute(relativeName)) {
    throw new Error('Absolute ticket paths are not allowed');
  }

  const root = await realpath(rootDirectory);
  const candidate = path.resolve(root, relativeName);
  if (!strictlyInside(root, candidate)) {
    throw new Error('Path escapes the ticket directory');
  }

  // A lexical path check does not see symlinks. Resolve the existing target too.
  const target = await realpath(candidate);
  if (!strictlyInside(root, target)) {
    throw new Error('Symlink target escapes the ticket directory');
  }

  return JSON.parse(await readFile(target, 'utf8'));
}
