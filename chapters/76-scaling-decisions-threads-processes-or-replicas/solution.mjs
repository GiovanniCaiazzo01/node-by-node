// poolCount counts *independently configured* pools, regardless of deployment shape.
export function assessPoolBudget({ poolCount, poolLimit, databaseLimit, reserved }) {
  for (const [key, value] of Object.entries({ poolCount, poolLimit, databaseLimit, reserved })) {
    if (!Number.isSafeInteger(value) || value < (key === 'reserved' ? 0 : 1)) {
      throw new RangeError(`${key} must be a valid nonnegative/positive integer`);
    }
  }
  if (reserved >= databaseLimit) throw new RangeError('reserved must leave at least one connection');
  const configured = poolCount * poolLimit;
  if (!Number.isSafeInteger(configured)) throw new RangeError('configured pool slots exceed safe integer range');
  const available = databaseLimit - reserved;
  return { configured, available, fits: configured <= available, headroom: available - configured };
}
