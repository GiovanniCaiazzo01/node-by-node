import { contract } from './contract.mjs';
import { auditContract } from './audit.mjs';
const errors = auditContract(contract);
if (errors.length) throw new Error(errors.join('; '));
for (const [path, operations] of Object.entries(contract.paths)) {
  for (const [method, operation] of Object.entries(operations)) {
    console.log(`${method.toUpperCase()} ${path} -> ${operation.operationId}`);
  }
}
console.log(`Protected operations: ${Object.values(contract.paths).flatMap(Object.values).filter(op => op.security?.length).length}`);
console.log(`Owner response fields: ${Object.keys(contract.components.schemas.Ticket.properties).join(', ')}`);
