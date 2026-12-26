// At top level, do not depend on a fixed order between these callbacks.
setTimeout(() => console.log('timeout'), 0);
setImmediate(() => console.log('immediate'));
