import { buildExampleApp } from './example.mjs';

const app = buildExampleApp();
try {
  const customer = await app.inject({ method: 'GET', url: '/desk/customer/label' });
  const staff = await app.inject({ method: 'GET', url: '/desk/staff/label' });
  await app.ready();
  console.log(`/customer: ${customer.statusCode} ${customer.payload}`);
  console.log(`/staff: ${staff.statusCode} ${staff.payload}`);
  console.log(`/root sees deskName: ${app.hasDecorator('deskName')}`);
} finally {
  await app.close();
}
