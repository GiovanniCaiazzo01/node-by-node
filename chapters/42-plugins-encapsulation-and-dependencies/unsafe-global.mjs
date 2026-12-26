import Fastify from 'fastify';
import { makeTicketRepository } from './repository.mjs';

// Intentionally wrong: the repository is exposed to every root descendant.
export function buildApp({ repository = makeTicketRepository() } = {}) {
  const app = Fastify({ logger: false });
  app.decorate('ticketRepository', repository);
  app.get('/health', async () => ({ ok: true }));

  app.register(async function desk(desk) {
    desk.register(async function customer(customer) {
      customer.decorate('customerLabel', 'owner-1-training');
      customer.get('/tickets', async () => ({
        label: customer.customerLabel,
        tickets: customer.ticketRepository.forOwner(1)
      }));
    }, { prefix: '/customer' });

    desk.register(async function staff(staff) {
      staff.get('/summary', async () => ({
        openTickets: staff.ticketRepository.countOpen(),
        seesCustomerLabel: staff.hasDecorator('customerLabel')
      }));
    }, { prefix: '/staff' });
  }, { prefix: '/desk' });

  return app;
}
