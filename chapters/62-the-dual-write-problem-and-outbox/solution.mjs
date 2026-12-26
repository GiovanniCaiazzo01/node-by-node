export function createWriter(db) {
  return change => db.transaction(tx => {
    tx.updateTicket(change);
    return tx.insertIntent(change);
  });
}
