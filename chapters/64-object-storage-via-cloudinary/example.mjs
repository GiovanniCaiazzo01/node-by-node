import { Readable } from 'node:stream';
import { createAttachmentWriter, CleanupPendingError } from './solution.mjs';

let failSave = false;
let failCleanup = false;
const deleted = [];
const store = {
  async upload({ publicId }) {
    return { publicId, assetId: 'provider-asset-1', bytes: 68,
      resourceType: 'image', deliveryType: 'authenticated' };
  },
  async remove({ publicId }) {
    if (failCleanup) throw new Error('provider timeout');
    deleted.push(publicId);
  },
};
const attach = createAttachmentWriter({
  store,
  records: { async insert() { if (failSave) throw new Error('database unavailable'); } },
  mayAttach: async (actor, ticketId) => actor.userId === 7 && ticketId === 12,
  allocateId: () => 'upload-001',
});
const params = () => ({ actor: { userId: 7 }, ticketId: 12,
  source: Readable.from([Buffer.from('validated image fixture')]) });
const saved = await attach(params());
console.log(`saved: ${saved.publicId}, ${saved.deliveryType}`);
failSave = true;
try { await attach(params()); } catch (error) {
  console.log(`database failed: cleanup requests ${deleted.length}`);
}
failCleanup = true;
try { await attach(params()); } catch (error) {
  if (!(error instanceof CleanupPendingError)) throw error;
  console.log('cleanup unconfirmed: reconciliation required');
}
