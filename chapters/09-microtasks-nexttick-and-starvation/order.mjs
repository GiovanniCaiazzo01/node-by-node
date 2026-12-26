console.log('script: start');

Promise.resolve().then(() => console.log('promise: then'));
queueMicrotask(() => console.log('microtask: queued'));
process.nextTick(() => console.log('nextTick: callback'));
setTimeout(() => console.log('timer: callback'), 0);

console.log('script: end');
