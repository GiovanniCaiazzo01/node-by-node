// Dependency-free stand-in for the scoped SQL repository built next.
// Every read and write checks ownership at the data-access boundary.
export function createRepository(seed) {
  const tickets = new Map(seed.map((ticket) => [ticket.id, { ...ticket }]));
  const allowed = (ticket, actorId, isAdmin) =>
    ticket !== undefined && (isAdmin === true || ticket.ownerId === actorId);

  return {
    async findVisible(id, actorId, isAdmin) {
      const ticket = tickets.get(id);
      return allowed(ticket, actorId, isAdmin) ? { ...ticket } : null;
    },
    async renameVisible(id, actorId, isAdmin, title) {
      const ticket = tickets.get(id);
      if (!allowed(ticket, actorId, isAdmin)) return null;
      ticket.title = title;
      return { ...ticket };
    },
    snapshot() {
      return [...tickets.values()].map((ticket) => ({ ...ticket }));
    },
  };
}
