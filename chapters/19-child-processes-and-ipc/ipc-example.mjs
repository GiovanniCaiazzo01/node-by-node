import { requestTicket } from './ipc-runner.mjs';

console.log(await requestTicket('T-42'));
try {
  await requestTicket('missing');
} catch (error) {
  console.log('Request failed:', error.message);
}
