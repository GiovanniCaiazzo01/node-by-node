// Policy comparison: only our two operations, not full OpenAPI validation.
import { contract } from './contract.mjs';

const sameFields = (value, fields) => value &&
  Object.keys(value).sort().join(',') === [...fields].sort().join(',');
function dereference(doc, value) {
  let schema = value;
  for (let i = 0; i < 8 && schema?.$ref; i++) {
    const ref = schema.$ref;
    if (!ref.startsWith('#/')) return null;
    schema = ref.slice(2).split('/').reduce((node, key) =>
      node?.[key.replaceAll('~1', '/').replaceAll('~0', '~')], doc);
  }
  return schema;
}
export function responseShape(doc, op, code) {
  return dereference(doc, op?.responses?.[code]?.content?.['application/json']?.schema);
}
function verifyShape(issues, name, actual, expected) {
  if (!actual || actual.type !== 'object' || actual.additionalProperties !== false ||
      !sameFields(actual.properties, Object.keys(expected.properties)) ||
      !Array.isArray(actual.required) ||
      !sameFields(Object.fromEntries(actual.required.map(field => [field, true])), expected.required)) {
    issues.push(`${name}: public object fields or required fields drifted`);
  }
}
export function compareFastifyDocument(doc) {
  const issues = [];
  if (doc?.openapi !== contract.openapi) issues.push('OpenAPI version differs');
  if (doc?.components?.securitySchemes?.bearerAuth?.scheme !== 'bearer')
    issues.push('Missing documented bearer scheme');
  for (const [path, method, id, codes, responseName] of [
    ['/tickets/{id}', 'get', 'getOwnTicket', ['200', '400', '401', '404'], 'Ticket'],
    ['/admin/tickets/{id}/status', 'patch', 'changeAdminStatus', ['200', '400', '401', '403', '409'], 'AdminTicket'],
  ]) {
    const op = doc?.paths?.[path]?.[method];
    if (!op) { issues.push(`Route missing: ${method} ${path}`); continue; }
    if (op.operationId !== id) issues.push(`${id}: operationId drifted`);
    if (!Array.isArray(op.security) || op.security.length !== 1 ||
        !sameFields(op.security[0], ['bearerAuth']) || op.security[0].bearerAuth?.length !== 0)
      issues.push(`${id}: missing Bearer requirement`);
    const param = op.parameters?.find(item => item.name === 'id' && item.in === 'path');
    if (!param?.required || param.schema?.type !== 'integer' || param.schema.minimum !== 1)
      issues.push(`${id}: missing positive integer path ID`);
    for (const code of codes) {
      if (!op.responses?.[code]?.description) issues.push(`${id}: ${code} undocumented`);
    }
    verifyShape(issues, `${id} 200`, responseShape(doc, op, '200'),
      contract.components.schemas[responseName]);
  }
  const patch = doc?.paths?.['/admin/tickets/{id}/status']?.patch;
  if (patch) {
    const requestBody = patch.requestBody;
    const change = dereference(doc, requestBody?.content?.['application/json']?.schema);
    if (!requestBody?.required) issues.push('Conditional change body is not required');
    verifyShape(issues, 'Conditional change body', change, contract.components.schemas.StatusChange);
    if (change?.properties?.status?.enum?.join(',') !== 'open,in_progress,resolved' ||
        change?.properties?.expectedStatus?.enum?.join(',') !== 'open,in_progress,resolved')
      issues.push('Status vocabulary drifted');
  }
  return issues;
}
