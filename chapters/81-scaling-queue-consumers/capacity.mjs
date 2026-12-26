// One dispatch decision. The counters come from a single local coordinator,
// not from a distributed BullMQ/Redis lock.
export function chooseConsumer(state) {
  if (!state || !Array.isArray(state.active) ||
      state.active.length < 1 || state.active.length > 16 ||
      !Number.isSafeInteger(state.localLimit) || state.localLimit < 1 ||
      !Number.isSafeInteger(state.globalLimit) || state.globalLimit < 1 ||
      Array.from(state.active).some(n => !Number.isSafeInteger(n) || n < 0 || n > state.localLimit)) {
    throw new RangeError('invalid consumer capacity snapshot');
  }

  const { active, localLimit, globalLimit } = state;
  // Changing a limit while jobs are active may leave more active than the
  // new budget. Stop admitting; never abort completed effects implicitly.
  if (active.reduce((total, value) => total + value, 0) >= globalLimit) return null;

  let selected = null;
  for (let i = 0; i < active.length; i++) {
    if (active[i] < localLimit &&
        (selected === null || active[i] < active[selected])) selected = i;
  }
  return selected;
}
