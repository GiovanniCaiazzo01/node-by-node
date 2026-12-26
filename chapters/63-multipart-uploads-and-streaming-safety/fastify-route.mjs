import Fastify from 'fastify';
import multipart from '@fastify/multipart';
import { inspectPngFile, MAX_FILE_BYTES, UploadError } from './solution.mjs';
import { drainRejectedFile } from './drain-rejected-file.mjs';

const MAX_TICKET_ID = 2_147_483_647;

// The caller must provide REAL session validation and ticket-level authorization.
export async function buildUploadApp({ getVerifiedActor, mayAttach } = {}) {
  if (typeof getVerifiedActor !== 'function' || typeof mayAttach !== 'function') {
    throw new TypeError('session and ticket authorization callbacks are required');
  }
  const app = Fastify({ logger: false });
  await app.register(multipart, {
    limits: {
      fileSize: MAX_FILE_BYTES,
      files: 1,
      fields: 0,
      parts: 1,
      headerPairs: 16,
    },
  });

  app.post('/tickets/:ticketId/attachment', async (request, reply) => {
    const actor = await getVerifiedActor(request);
    if (!actor) return reply.code(401).send({ error: 'Authentication required' });
    const rawTicketId = request.params.ticketId;
    const ticketId = Number(rawTicketId);
    if (!/^[1-9][0-9]*$/.test(rawTicketId) || !Number.isSafeInteger(ticketId) || ticketId > MAX_TICKET_ID) {
      return reply.code(400).send({ error: 'Invalid ticket id' });
    }
    if (!(await mayAttach(actor, ticketId))) {
      return reply.code(403).send({ error: 'Ticket access denied' });
    }

    try {
      let uploaded;
      for await (const part of request.parts()) {
        if (uploaded || part.type !== 'file' || part.fieldname !== 'attachment') {
          // Busboy needs the bounded file stream consumed even when rejected.
          if (part.type === 'file') await drainRejectedFile(part.file);
          throw new UploadError('Only one attachment file is accepted');
        }
        if (part.mimetype !== 'image/png') {
          await drainRejectedFile(part.file);
          throw new UploadError('Expected image/png Content-Type', 415);
        }
        uploaded = await inspectPngFile(part.file);
      }
      if (!uploaded) throw new UploadError('Attachment file is required');
      // No persistence: this 200 receipt only confirms an inspected stream.
      return reply.code(200).send({ inspected: true, ...uploaded });
    } catch (error) {
      if (error instanceof UploadError) {
        return reply.code(error.statusCode).send({ error: error.message });
      }
      throw error; // Plugin limit errors retain their own Fastify status codes.
    }
  });
  return app;
}
