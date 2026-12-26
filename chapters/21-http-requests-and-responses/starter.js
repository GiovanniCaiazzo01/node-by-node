// Complete this pure response planner using the contract in lab.md.
// Keep all response bodies as strings; Chapter 22 will send them over HTTP.
export function planTicketReply(request) {
  if (request === null || typeof request !== 'object') {
    throw new TypeError('request must be an object');
  }
  return { status: 200, headers: {}, body: '' }; // TODO: implement the contract
}
