export type TicketStatus = 'open' | 'in_progress' | 'resolved';

export type Ticket = {
  id: number;
  title: string;
  status: TicketStatus;
};

export function formatTicket(ticket: Ticket): string {
  return `#${ticket.id} [${ticket.status}] ${ticket.title}`;
}

export function needsAttention(ticket: Ticket): boolean {
  return ticket.status === 'open';
}
