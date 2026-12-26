// Deliberately unsafe: it checks only local process capacity.
// Two consumers with two slots each can therefore overload a shared limit of 3.
export function chooseConsumer({ active, localLimit, globalLimit }) {
  if (!Array.isArray(active) || active.length < 1 ||
      !Number.isSafeInteger(localLimit) || localLimit < 1 ||
      !Number.isSafeInteger(globalLimit) || globalLimit < 1 ||
      active.some(n => !Number.isSafeInteger(n) || n < 0 || n > localLimit)) {
    throw new RangeError('invalid snapshot');
  }
  let candidate = null;
  for (let i = 0; i < active.length; i++) {
    if (active[i] < localLimit &&
        (candidate === null || active[i] < active[candidate])) candidate = i;
  }
  return candidate;
}
