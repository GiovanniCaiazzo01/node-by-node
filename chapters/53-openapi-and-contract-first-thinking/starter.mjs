// Fill this separate practice document. Do not import the reference contract.
const errorResponse = description => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
});
export const contract = {
  openapi: '3.0.3',
  info: { title: 'Support Desk API — teaching slice', version: '0.1.0' },
  paths: {
    '/tickets/{id}': {
      get: {
        operationId: 'getOwnTicket', summary: 'Read your own ticket',
        // TODO: documented bearer security, required path ID, and 200/400/401/404 responses.
        responses: { '401': errorResponse('No valid session') },
      },
    },
    '/admin/tickets/{id}/status': {
      patch: {
        operationId: 'changeAdminStatus', summary: 'Advance a ticket conditionally',
        // TODO: bearer security, path ID, required body and 200/400/401/403/409 responses.
        responses: { '403': errorResponse('Administrator required') },
      },
    },
  },
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } },
    schemas: {
      Error: { type: 'object', properties: { error: { type: 'string' } } },
      Ticket: { type: 'object', properties: {} },
      AdminTicket: { type: 'object', properties: {} },
      StatusChange: { type: 'object', properties: {} },
    },
  },
};
