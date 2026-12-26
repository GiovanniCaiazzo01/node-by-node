// An intentionally small, immutable training repository, not persistence.
export function makeTicketRepository() {
  const tickets = [
    { id: 101, ownerId: 1, title: 'Printer not working', status: 'open' },
    { id: 102, ownerId: 2, title: 'VPN issue', status: 'open' },
    { id: 103, ownerId: 1, title: 'Screen flickers', status: 'resolved' }
  ];
  return Object.freeze({
    forOwner(ownerId) {
      return tickets.filter(ticket => ticket.ownerId === ownerId)
        .map(({ id, title }) => ({ id, title }));
    },
    countOpen() {
      return tickets.filter(ticket => ticket.status === 'open').length;
    }
  });
}
