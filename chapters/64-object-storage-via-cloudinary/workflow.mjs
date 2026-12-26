import { randomUUID } from 'node:crypto';

export class AttachmentCommitUnknownError extends Error {
  constructor(publicId, cause) {
    super('Attachment commit outcome is unknown. Reconcile before cleanup.', { cause });
    this.name = 'AttachmentCommitUnknownError';
    this.publicId = publicId;
  }
}

export class CleanupPendingError extends Error {
  constructor(publicId, saveError, cleanupError) {
    super('Attachment metadata failed and cleanup is incomplete', { cause: saveError });
    this.name = 'CleanupPendingError';
    this.publicId = publicId;
    this.cleanupError = cleanupError;
  }
}

function rejected(message, statusCode) {
  return Object.assign(new Error(message), { statusCode });
}

// The source must already have passed full, bounded content validation.
// This function does not inspect or decode the stream.
export function createAttachmentWriter({ store, records, mayAttach, allocateId = randomUUID }) {
  if (typeof store?.upload !== 'function' || typeof store?.remove !== 'function' ||
      typeof records?.insert !== 'function' || typeof mayAttach !== 'function' ||
      typeof allocateId !== 'function') {
    throw new TypeError('storage, record writer, authorization and ID generator are required');
  }

  return async function attach({ actor, ticketId, source }) {
    let publicId;
    try {
      if (!actor) throw rejected('Authentication required', 401);
      if (!Number.isSafeInteger(ticketId) || ticketId <= 0 || ticketId > 2_147_483_647) {
        throw rejected('Invalid ticket ID', 400);
      }
      if (!(await mayAttach(actor, ticketId))) {
        throw rejected('Ticket access denied', 403);
      }
      if (!source || typeof source.pipe !== 'function') {
        throw rejected('A validated readable stream is required', 400);
      }

      const id = allocateId();
      if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(id)) {
        throw new TypeError('Server-generated attachment ID is invalid');
      }
      publicId = `support-desk/tickets/${ticketId}/${id}`;
      await records.prepare?.({ ticketId, publicId });
    } catch (error) {
      // The uploader has not received this stream yet.
      if (typeof source?.pipe === 'function' && typeof source.destroy === 'function') source.destroy();
      throw error;
    }

    const asset = await store.upload({ source, publicId });
    if (asset?.publicId !== publicId ||
        typeof asset.assetId !== 'string' || !asset.assetId.trim() ||
        asset.resourceType !== 'image' || asset.deliveryType !== 'authenticated' ||
        !Number.isSafeInteger(asset.bytes) || asset.bytes <= 0) {
      // An uncertain provider response needs reconciliation, not a success receipt.
      throw new Error('Unexpected provider receipt; reconcile the allocated asset ID');
    }

    const record = { ticketId, assetId: asset.assetId, publicId,
      resourceType: 'image', deliveryType: 'authenticated', bytes: asset.bytes };
    try {
      await records.insert(record);
    } catch (saveError) {
      if (saveError instanceof AttachmentCommitUnknownError) throw saveError;
      try {
        await records.requireCleanup?.(publicId);
        await store.remove({ publicId });
        await records.markCleaned?.(publicId);
      } catch (cleanupError) {
        throw new CleanupPendingError(publicId, saveError, cleanupError);
      }
      throw saveError;
    }
    return record;
  };
}
