// Intentionally flawed: it leaves the uploaded object behind if SQL fails.
export function createAttachmentWriter({ store, records, mayAttach, allocateId }) {
  return async ({ actor, ticketId, source }) => {
    if (!actor || !(await mayAttach(actor, ticketId))) throw new Error('Not allowed');
    const publicId = `support-desk/tickets/${ticketId}/${allocateId()}`;
    const asset = await store.upload({ source, publicId });
    const record = { ticketId, publicId, assetId: asset.assetId,
      bytes: asset.bytes, resourceType: 'image', deliveryType: 'authenticated' };
    await records.insert(record); // Failed insert? The asset remains stored.
    return record;
  };
}
