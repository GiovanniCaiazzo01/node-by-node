// One shutdown operation, even when two signals arrive close together.
export function createShutdown({ markUnready, close }) {
  if (typeof markUnready !== 'function' || typeof close !== 'function') {
    throw new TypeError('markUnready and close must be functions');
  }
  let closing;
  return function shutdown() {
    if (!closing) {
      markUnready();
      closing = Promise.resolve().then(() => close());
    }
    return closing;
  };
}
