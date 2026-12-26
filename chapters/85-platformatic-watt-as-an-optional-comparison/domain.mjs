// The response contract is shared by the native and Watt examples.
export function ticket() {
  return { id: 101, ownerId: 1, status: 'open' };
}

export function health() {
  return { ok: true };
}
