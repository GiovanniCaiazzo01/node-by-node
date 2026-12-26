// BUG: node.hitCount is not a substitute for counting profile.samples IDs.
export function topSelfFrames(profile, limit = 5) {
  const sampleCount = profile.samples.length;
  const frames = profile.nodes
    .map(({ callFrame, hitCount = 0 }) => ({
      file: callFrame.url.split(/[\\/]/).pop() || '(runtime)',
      functionName: callFrame.functionName || '(anonymous)',
      samples: hitCount,
      percent: sampleCount ? Number((100 * hitCount / sampleCount).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.samples - a.samples)
    .slice(0, limit);
  return { sampleCount, frames };
}
