// Lab starter: modulo arithmetic alone can choose an unavailable replica.
export function chooseReadyReplica(replicas, cursor) {
  if (!Array.isArray(replicas) || !Number.isSafeInteger(cursor) || cursor < 0) {
    throw new TypeError('Invalid selection inputs');
  }
  if (replicas.length === 0) return { replica: null, nextCursor: cursor };
  return { replica: replicas[cursor % replicas.length], nextCursor: cursor + 1 };
}
