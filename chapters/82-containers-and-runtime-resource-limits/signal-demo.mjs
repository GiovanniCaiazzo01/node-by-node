// The interval keeps this tiny process alive until a signal arrives.
const hold = setInterval(() => {}, 60_000);
process.once('SIGTERM', () => {
  clearInterval(hold);
  console.log('stopped after SIGTERM');
});
console.log(`ready pid=${process.pid}`);
