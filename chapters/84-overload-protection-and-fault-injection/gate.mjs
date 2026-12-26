// A process-local limit on admitted concurrent work, not a distributed rate limit.
export function createGate(maxActive) {
  if (!Number.isSafeInteger(maxActive) || maxActive < 1) {
    throw new RangeError('maxActive must be a positive safe integer');
  }
  let active = 0;
  let peak = 0;
  return {
    enter() {
      if (active >= maxActive) return null;
      active += 1;
      peak = Math.max(peak, active);
      let released = false;
      return () => {
        if (released) return;
        released = true;
        active -= 1;
      };
    },
    snapshot() { return { active, peak, maxActive }; },
  };
}
