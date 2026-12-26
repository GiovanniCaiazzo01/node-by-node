// Incorrect: each call commits separately. If the outbox insert fails,
// the ticket change has already escaped.
export function createWriter(db) {
  return change => {
    db.transaction(tx => tx.updateTicket(change));
    return db.transaction(tx => tx.insertIntent(change));
  };
}
