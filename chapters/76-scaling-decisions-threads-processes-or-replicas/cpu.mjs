// An intentionally small CPU-bound task for an isolated scaling experiment.
export function countPrimes(limit) {
  if (!Number.isSafeInteger(limit) || limit < 2 || limit > 100_000) {
    throw new RangeError('limit must be an integer between 2 and 100000');
  }
  let count = 0;
  for (let candidate = 2; candidate <= limit; candidate++) {
    let prime = true;
    for (let divisor = 2; divisor * divisor <= candidate; divisor++) {
      if (candidate % divisor === 0) { prime = false; break; }
    }
    if (prime) count++;
  }
  return count;
}
