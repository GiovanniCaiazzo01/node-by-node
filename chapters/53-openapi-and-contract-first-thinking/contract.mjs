// A small, hand-authored contract for two existing Support Desk operations.
// This is documentation, not a substitute for the Fastify handlers or authorization.
const errorResponse = description => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
});
const successResponse = (description, name) => ({
  description,
  content: { 'application/json': { schema: { $ref: `#/components/schemas/${name}` } } },
});
const pathId = {
  name: 'id', in: 'path', required: true,
  description: 'Positive ticket ID',
  schema: { type: 'integer', minimum: 1, maximum: 2147483647 },
};
const status = { type: 'string', enum: ['open', 'in_progress', 'resolved'] };

export const contract = {
  openapi: '3.0.3',
  info: { title: 'Support Desk API — teaching slice', version: '0.1.0' },
  servers: [{ url: 'http://127.0.0.1:3000', description: 'Illustrative local server; not started by this chapter' }],
  paths: {
    '/tickets/{id}': {
      get: {
        operationId: 'getOwnTicket', summary: 'Read one of your own tickets',
        tags: ['tickets'], security: [{ bearerAuth: [] }],
        parameters: [pathId],
        responses: {
          '200': successResponse('Ticket found', 'Ticket'),
          '400': errorResponse('Invalid ticket ID'),
          '401': errorResponse('No valid session'),
          '404': errorResponse('Missing ticket or different owner'),
        },
      },
    },
    '/admin/tickets/{id}/status': {
      patch: {
        operationId: 'changeAdminStatus', summary: 'Advance a ticket with an expected old status',
        tags: ['administration'], security: [{ bearerAuth: [] }],
        parameters: [pathId],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/StatusChange' } } },
        },
        responses: {
          '200': successResponse('Status changed', 'AdminTicket'),
          '400': errorResponse('Invalid ID, body or transition'),
          '401': errorResponse('No valid session'),
          '403': errorResponse('Administrator permission required'),
          '409': errorResponse('Stale expected status or missing ticket'),
        },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', description: 'Opaque server-side session token (Chapter 49)' },
    },
    schemas: {
      Error: {
        type: 'object', additionalProperties: false, required: ['error'],
        properties: { error: { type: 'string' } },
      },
      Ticket: {
        type: 'object', additionalProperties: false,
        required: ['id', 'title', 'description', 'status'],
        properties: {
          id: { type: 'integer' }, title: { type: 'string' },
          description: { type: 'string' }, status,
        },
      },
      AdminTicket: {
        type: 'object', additionalProperties: false,
        required: ['id', 'ownerId', 'title', 'description', 'status'],
        properties: {
          id: { type: 'integer' }, ownerId: { type: 'integer' },
          title: { type: 'string' }, description: { type: 'string' }, status,
        },
      },
      StatusChange: {
        type: 'object', additionalProperties: false,
        required: ['expectedStatus', 'status'],
        properties: { expectedStatus: status, status },
      },
    },
  },
};
