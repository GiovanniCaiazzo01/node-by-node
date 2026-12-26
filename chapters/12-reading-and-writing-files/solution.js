import { randomUUID } from 'node:crypto';
import { open, rename, rm } from 'node:fs/promises';
import path from 'node:path';

const STATUSES = new Set(['open', 'in_progress', 'resolved']);

// The caller supplies an existing trusted directory, not a user-selected path.
export async function saveTicket(directory, ticket) {
  if (typeof directory !== 'string' || !path.isAbsolute(directory)) {
    throw new TypeError('directory must be an absolute path');
  }
  if (ticket === null || typeof ticket !== 'object' || Array.isArray(ticket) ||
      !Number.isSafeInteger(ticket.id) || ticket.id <= 0 ||
      typeof ticket.title !== 'string' || ticket.title.trim().length === 0 ||
      ticket.title.length > 120 || !STATUSES.has(ticket.status)) {
    throw new TypeError('ticket needs a positive integer id, a title and a valid status');
  }

  const contents = JSON.stringify({
    id: ticket.id,
    title: ticket.title,
    status: ticket.status,
  }) + '\n';
  const target = path.join(directory, `${ticket.id}.json`);
  const temporary = path.join(directory, `.${ticket.id}.${randomUUID()}.tmp`);
  let created = false;

  try {
    const handle = await open(temporary, 'wx', 0o600);
    created = true;
    let writeFailed = false;
    try {
      await handle.writeFile(contents, 'utf8');
    } catch (error) {
      writeFailed = true;
      throw error;
    } finally {
      try {
        await handle.close();
      } catch (error) {
        if (!writeFailed) throw error;
      }
    }
    await rename(temporary, target);
  } catch (error) {
    if (created) {
      // Cleanup should not replace the error that explains the failed save.
      try { await rm(temporary, { force: true }); } catch { /* best effort */ }
    }
    throw error;
  }
  return target;
}
