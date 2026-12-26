// Incorrect: lower p95 alone is not enough to make a fair comparison.
export function assess(baseline, candidate) {
  return { comparable: candidate.p95Ms < baseline.p95Ms, reason: 'matched' };
}
