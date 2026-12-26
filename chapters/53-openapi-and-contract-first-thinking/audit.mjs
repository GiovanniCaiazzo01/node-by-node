// A deliberately narrow *teaching policy audit*, not an OpenAPI validator.
// It checks important fields in the two documented Support Desk operations.
const expected = [
  ['/tickets/{id}', 'get', 'getOwnTicket', ['200', '400', '401', '404']],
  ['/admin/tickets/{id}/status', 'patch', 'changeAdminStatus', ['200', '400', '401', '403', '409']],
];
const fields = (value, names) => Array.isArray(value) && names.every(name => value.includes(name));
const sameKeys = (actual, names) => actual &&
  Object.keys(actual).length === names.length && names.every(name => Object.hasOwn(actual, name));

export function auditContract(doc) {
  const issues = [];
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return ['Document must be an object'];
  if (doc.openapi !== '3.0.3') issues.push('Expected OpenAPI 3.0.3');
  if (!doc.info?.title || !doc.info?.version) issues.push('Missing API title or version');
  const bearer = doc.components?.securitySchemes?.bearerAuth;
  if (bearer?.type !== 'http' || bearer?.scheme !== 'bearer') issues.push('Missing HTTP bearer security scheme');
  const ids = new Set();
  for (const [path, method, operationId, responseCodes] of expected) {
    const op = doc.paths?.[path]?.[method];
    if (!op) { issues.push(`Missing ${method.toUpperCase()} ${path}`); continue; }
    if (op.operationId !== operationId || ids.has(op.operationId)) issues.push(`Missing/duplicate operationId for ${path}`);
    ids.add(op.operationId);
    if (!Array.isArray(op.security) || op.security.length !== 1 ||
        !sameKeys(op.security[0], ['bearerAuth']) || !Array.isArray(op.security[0].bearerAuth) ||
        op.security[0].bearerAuth.length !== 0) issues.push(`Missing bearer requirement for ${path}`);
    const parameter = op.parameters?.find(item => item.name === 'id' && item.in === 'path');
    if (!parameter?.required || parameter.schema?.type !== 'integer' || parameter.schema.minimum !== 1) {
      issues.push(`Missing required positive path ID for ${path}`);
    }
    for (const code of responseCodes) {
      if (!op.responses?.[code]?.description) issues.push(`Missing documented ${code} response for ${path}`);
    }
    if (op.responses?.['200']?.content?.['application/json']?.schema?.$ref !==
        `#/components/schemas/${method === 'get' ? 'Ticket' : 'AdminTicket'}`) {
      issues.push(`Wrong 200 response schema for ${path}`);
    }
  }
  if (doc.paths?.['/admin/tickets/{id}/status']?.patch?.requestBody?.content?.['application/json']?.schema?.$ref !==
      '#/components/schemas/StatusChange' || doc.paths?.['/admin/tickets/{id}/status']?.patch?.requestBody?.required !== true) {
    issues.push('Missing required conditional status-change request body');
  }
  const schemas = doc.components?.schemas ?? {};
  for (const [name, keys] of [
    ['Ticket', ['id', 'title', 'description', 'status']],
    ['AdminTicket', ['id', 'ownerId', 'title', 'description', 'status']],
  ]) {
    const schema = schemas[name];
    if (schema?.type !== 'object' || schema.additionalProperties !== false ||
        !sameKeys(schema.properties, keys) || !fields(schema.required, keys)) {
      issues.push(`Unsafe or incomplete public ${name} response shape`);
    }
  }
  const change = schemas.StatusChange;
  if (change?.additionalProperties !== false || !fields(change?.required, ['expectedStatus', 'status']) ||
      !sameKeys(change?.properties, ['expectedStatus', 'status']) ||
      !fields(change?.properties?.status?.enum, ['open', 'in_progress', 'resolved'])) {
    issues.push('Status change must require both states and restrict status values');
  }
  if (schemas.Error?.properties?.error?.type !== 'string') issues.push('Missing public error response shape');
  return issues;
}
