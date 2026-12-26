// A deliberately CPU-bound task whose output is easy to check.
export function countPrimes(limit) {
  let count = 0;
  for (let candidate = 2; candidate <= limit; candidate++) {
    let prime = true;
    for (let divisor = 2; divisor * divisor <= candidate; divisor++) {
      if (candidate % divisor === 0) {
        prime = false;
        break;
      }
    }
    if (prime) count++;
  }
  return count;
}

export function validateLimit(limit) {
  if (!Number.isSafeInteger(limit) || limit < 2 || limit > 300_000) {
    throw new RangeError('limit must be an integer from 2 through 300000');
  }
}
