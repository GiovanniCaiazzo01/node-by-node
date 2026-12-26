import { pipeline } from 'node:stream/promises';

export async function exportTicketSummaries(source, destination, { signal } = {}) {
  // TODO: convert newline-delimited JSON tickets to summary lines.
  // Preserve partial lines across byte chunks; limit each line to 256 bytes.
  // Make the destination's backpressure control how quickly the source is read.
  await pipeline(source, destination, { signal });
}
