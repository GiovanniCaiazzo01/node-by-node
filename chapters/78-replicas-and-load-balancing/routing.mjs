// A small, deterministic policy. The caller supplies the latest readiness view.
export function chooseReadyReplica(replicas, cursor) {
  if (!Array.isArray(replicas) || !Number.isSafeInteger(cursor) || cursor < 0) {
    throw new TypeError('Expected an array of replicas and a non-negative safe cursor');
  }
  const ready = [];
  for (const replica of replicas) {
    if (!replica || typeof replica.id !== 'string' || typeof replica.ready !== 'boolean') {
      throw new TypeError('Every replica needs a string id and boolean ready flag');
    }
    if (replica.ready) ready.push(replica);
  }
  if (ready.length === 0) return { replica: null, nextCursor: cursor };
  if (cursor === Number.MAX_SAFE_INTEGER) throw new RangeError('No safe next cursor');
  return { replica: ready[cursor % ready.length], nextCursor: cursor + 1 };
}
