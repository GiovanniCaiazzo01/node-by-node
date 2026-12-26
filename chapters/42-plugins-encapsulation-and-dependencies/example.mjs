import Fastify from 'fastify';

export function buildExampleApp() {
  const app = Fastify({ logger: false });

  app.register(async function desk(desk) {
    desk.decorate('deskName', 'Support Desk');

    desk.register(async function customer(customer) {
      customer.decorate('customerLabel', 'customer-only');
      customer.get('/label', async () => ({
        desk: customer.deskName,
        label: customer.customerLabel
      }));
    }, { prefix: '/customer' });

    desk.register(async function staff(staff) {
      staff.get('/label', async () => ({
        desk: staff.deskName,
        seesCustomerLabel: staff.hasDecorator('customerLabel')
      }));
    }, { prefix: '/staff' });
  }, { prefix: '/desk' });

  return app;
}
