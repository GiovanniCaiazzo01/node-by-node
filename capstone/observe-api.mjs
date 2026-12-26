import { monitorEventLoopDelay, performance } from 'node:perf_hooks';

// This observer is enabled only by the local workload runner over IPC.
export function observeApi(pool) {
  const delay = monitorEventLoopDelay({ resolution: 10 });
  let window;

  function onAcquire() {
    if (window && pool.idleCount === 0) {
      window.peakPoolWaiting = Math.max(window.peakPoolWaiting, pool.waitingCount);
    }
  }

  function onMessage({ type, id } = {}) {
    if (type === 'measure-start') {
      delay.reset();
      delay.enable();
      window = { cpu: process.cpuUsage(), elu: performance.eventLoopUtilization(), peakPoolWaiting: 0 };
      process.send?.({ type, id });
    }
    if (type === 'measure-stop' && window) {
      delay.disable();
      const cpu = process.cpuUsage(window.cpu);
      process.send?.({
        type, id,
        cpuMs: (cpu.user + cpu.system) / 1000,
        utilization: performance.eventLoopUtilization(window.elu).utilization,
        eventLoopDelayP95Ms: delay.count > 0 ? delay.percentile(95) / 1e6 : null,
        delaySamples: delay.count,
        rssMiB: process.memoryUsage.rss() / 1024 ** 2,
        peakPoolWaiting: window.peakPoolWaiting,
      });
      window = undefined;
    }
  }

  pool.on('acquire', onAcquire);
  process.on('message', onMessage);
  return () => {
    pool.off('acquire', onAcquire);
    process.off('message', onMessage);
    delay.disable();
  };
}
