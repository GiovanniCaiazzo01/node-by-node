// Pure JavaScript work: every call occupies the JavaScript thread that calls it.
export function countPrimes(limit) {
  if (!Number.isSafeInteger(limit) || limit < 2 || limit > 2_000_000) {
    throw new RangeError('limit must be an integer from 2 to 2,000,000');
  }
  let total = 0;
  for (let candidate = 2; candidate <= limit; candidate++) {
    let prime = true;
    for (let divisor = 2; divisor * divisor <= candidate; divisor++) {
      if (candidate % divisor === 0) {
        prime = false;
        break;
      }
    }
    if (prime) total++;
  }
  return total;
}
