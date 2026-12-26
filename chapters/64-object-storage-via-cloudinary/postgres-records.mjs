import { AttachmentCommitUnknownError } from './workflow.mjs';

export function createPostgresAttachmentRecords(pool) {
  return {
    async prepare({ ticketId, publicId }) {
      await pool.query('INSERT INTO desk_ch64_lab.attachment_operations (public_id, ticket_id) VALUES ($1, $2)',
        [publicId, ticketId]);
    },

    async insert({ ticketId, publicId, assetId, resourceType, deliveryType, bytes }) {
      const client = await pool.connect();
      let discard = false;
      // The pool only listens for errors on idle clients. Without this, losing
      // the connection mid-transaction would crash the process.
      const onError = () => { discard = true; };
      client.on('error', onError);
      let committing = false;
      try {
        await client.query('BEGIN');
        const operation = await client.query(`UPDATE desk_ch64_lab.attachment_operations
          SET state = 'attached', updated_at = now() WHERE public_id = $1 AND ticket_id = $2 AND state = 'pending'`,
        [publicId, ticketId]);
        if (operation.rowCount !== 1) throw new Error('Attachment operation is not pending');
        await client.query(`INSERT INTO desk_ch64_lab.attachments
          (public_id, ticket_id, asset_id, resource_type, delivery_type, bytes) VALUES ($1, $2, $3, $4, $5, $6)`,
        [publicId, ticketId, assetId, resourceType, deliveryType, bytes]);
        committing = true;
        const result = await client.query('COMMIT');
        if (result.command !== 'COMMIT') throw new Error('PostgreSQL did not confirm the commit');
      } catch (error) {
        if (committing) {
          // Discard the connection and inspect persisted state before touching the asset.
          discard = true;
          throw new AttachmentCommitUnknownError(publicId, error);
        }
        try { await client.query('ROLLBACK'); } catch { discard = true; }
        throw error;
      } finally {
        client.removeListener('error', onError);
        client.release(discard);
      }
    },

    async requireCleanup(publicId) {
      const result = await pool.query(`UPDATE desk_ch64_lab.attachment_operations
        SET state = 'cleanup_required', updated_at = now() WHERE public_id = $1 AND state = 'pending'`, [publicId]);
      if (result.rowCount !== 1) throw new Error('Attachment cleanup was not authorized by a pending operation');
    },

    async markCleaned(publicId) {
      const result = await pool.query(`UPDATE desk_ch64_lab.attachment_operations
        SET state = 'cleaned', updated_at = now() WHERE public_id = $1 AND state = 'cleanup_required'`, [publicId]);
      if (result.rowCount !== 1) throw new Error('Attachment cleanup could not be recorded');
    },

    async inspect(publicId) {
      const { rows } = await pool.query(`SELECT o.state, o.ticket_id AS "ticketId", a.asset_id AS "assetId"
        FROM desk_ch64_lab.attachment_operations AS o
        LEFT JOIN desk_ch64_lab.attachments AS a USING (public_id) WHERE o.public_id = $1`, [publicId]);
      return rows[0] ?? null;
    },
  };
}
