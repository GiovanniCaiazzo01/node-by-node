// A comparability check does not establish a causal speedup.
export function assess(baseline, candidate) {
  const reports = [baseline, candidate];
  const valid = reports.every(report =>
    report && report.workload &&
    Number.isInteger(report.workload.attempts) && report.workload.attempts >= 40 &&
    Number.isInteger(report.workload.concurrency) && report.workload.concurrency > 0 &&
    Number.isInteger(report.workload.warmup) && report.workload.warmup >= 0 &&
    typeof report.workload.method === 'string' && typeof report.workload.path === 'string' &&
    typeof report.dataset === 'string' && report.dataset.length > 0 &&
    typeof report.environment === 'string' && report.environment.length > 0 &&
    Number.isInteger(report.succeeded) && Number.isInteger(report.failed) &&
    report.succeeded >= 0 && report.failed >= 0 &&
    report.succeeded + report.failed === report.workload.attempts &&
    Number.isFinite(report.p95Ms) && report.p95Ms >= 0
  );
  if (!valid) return { comparable: false, reason: 'invalid' };
  if (reports.some(report => report.failed > 0)) return { comparable: false, reason: 'errors' };
  const fields = ['method', 'path', 'attempts', 'concurrency', 'warmup'];
  if (fields.some(field => baseline.workload[field] !== candidate.workload[field]) ||
      baseline.dataset !== candidate.dataset || baseline.environment !== candidate.environment) {
    return { comparable: false, reason: 'workload' };
  }
  return { comparable: true, reason: 'matched' };
}
