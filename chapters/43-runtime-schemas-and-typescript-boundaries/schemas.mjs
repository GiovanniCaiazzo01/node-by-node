// Full JSON Schema objects are required for Fastify v5.
export const draftSchema = {
  type: 'object',
  required: ['title'],
  additionalProperties: false,
  properties: {
    title: { type: 'string', minLength: 3, maxLength: 80 }
  }
};

export const publicTicketSchema = {
  type: 'object',
  required: ['id', 'title', 'status'],
  additionalProperties: false,
  properties: {
    id: { type: 'integer' },
    title: { type: 'string' },
    status: { type: 'string', enum: ['open', 'in_progress', 'resolved'] }
  }
};
