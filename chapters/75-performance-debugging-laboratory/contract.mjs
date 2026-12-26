import { isDeepStrictEqual } from 'node:util';

// The tiny fixed fixture of Chapter 75 (also reused in Chapter 87).
// Equality between two versions is not enough if both return the wrong ticket.
export const EXPECTED_TICKET_VIEW = Object.freeze({
  id: 101, title: 'Cannot log in', commentCount: 3,
});

/** Validate one completed HTTP response, not just its 2xx status. */
export function matchesTicketView(response, text) {
  const type = response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (response.status !== 200 || type !== 'application/json') return false;
  try { return isDeepStrictEqual(JSON.parse(text), EXPECTED_TICKET_VIEW); }
  catch { return false; }
}
