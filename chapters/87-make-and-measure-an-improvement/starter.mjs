// Intentionally wrong: a quick p95 comparison can conceal errors and overload.
export function reviewImprovement(evidence) {
  const pair = evidence.pairs.at(-1);
  return {
    decision: pair.after.p95Ms < pair.before.p95Ms ? 'promising' : 'inconclusive',
    reasons: [],
    medianP95ReductionPct: null,
  };
}
