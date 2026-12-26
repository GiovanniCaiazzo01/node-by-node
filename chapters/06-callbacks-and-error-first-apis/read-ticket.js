import { readFile } from 'node:fs';

// Every outcome reaches the same (error, ticket) callback.
export function readTicket(filePath, callback) {
  readFile(filePath, 'utf8', (error, text) => {
    if (error) {
      callback(error);
      return;
    }

    let ticket;
    try {
      ticket = JSON.parse(text);
    } catch (parseError) {
      callback(parseError);
      return;
    }

    callback(null, ticket);
  });
}
