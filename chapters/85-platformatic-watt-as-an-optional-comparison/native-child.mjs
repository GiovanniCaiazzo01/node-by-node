import { createNativeServer } from './native.mjs';

// A real Node.js server process for the Chapter 85 local observation.
// The parent is the load generator; IPC only announces readiness and shutdown.
if (typeof process.send !== 'function') {
  throw new Error('native-child.mjs must be launched with child_process.fork()');
}
const server = createNativeServer();
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  server.close(() => { if (process.connected) process.disconnect(); });
}
server.on('error', () => {
  process.exitCode = 1;
  if (process.connected) process.disconnect();
});
process.on('message', message => { if (message?.type === 'stop') stop(); });
process.on('disconnect', stop);
server.listen(0, '127.0.0.1', () => {
  process.send({ type: 'ready', port: server.address().port, pid: process.pid });
});
