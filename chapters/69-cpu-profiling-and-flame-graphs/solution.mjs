// Read actual sampling IDs, not node ordering or possibly absent hitCount fields.
export function topSelfFrames(profile, limit = 5) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 20) throw new RangeError('limit must be 1..20');
  if (!profile || !Array.isArray(profile.nodes) || !Array.isArray(profile.samples)) {
    throw new TypeError('expected a V8 CPU profile with nodes and samples arrays');
  }
  const byId = new Map();
  for (const node of profile.nodes) {
    if (!Number.isInteger(node?.id) || byId.has(node.id) || typeof node.callFrame?.functionName !== 'string') {
      throw new TypeError('invalid or duplicate CPU profile node');
    }
    byId.set(node.id, node.callFrame);
  }
  const counts = new Map();
  for (const id of profile.samples) {
    if (!byId.has(id)) throw new TypeError('sample points to an unknown node');
    const frame = byId.get(id);
    const file = frame.url ? frame.url.split(/[\\/]/).pop() : '(runtime)';
    const functionName = frame.functionName || '(anonymous)';
    const key = JSON.stringify([file, functionName]);
    const prior = counts.get(key);
    counts.set(key, { file, functionName, samples: (prior?.samples ?? 0) + 1 });
  }
  const sampleCount = profile.samples.length;
  const frames = [...counts.values()].sort((a, b) => b.samples - a.samples || a.file.localeCompare(b.file) || a.functionName.localeCompare(b.functionName))
    .slice(0, limit)
    .map((row) => ({ ...row, percent: Number((100 * row.samples / sampleCount).toFixed(1)) }));
  return { sampleCount, frames };
}
