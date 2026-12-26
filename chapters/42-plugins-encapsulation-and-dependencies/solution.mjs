import Fastify from 'fastify';
import { makeTicketRepository } from './repository.mjs';

export function buildApp({ repository = makeTicketRepository() } = {}) {
  const app = Fastify({ logger: false });
  app.get('/health', async () => ({ ok: true }));

  app.register(async function desk(desk) {
    desk.decorate('ticketRepository', repository);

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
