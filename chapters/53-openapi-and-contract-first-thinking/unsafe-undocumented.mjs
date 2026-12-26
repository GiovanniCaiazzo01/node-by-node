import { contract } from './contract.mjs';
export const unsafeDocument = structuredClone(contract);
delete unsafeDocument.paths['/admin/tickets/{id}/status'].patch.security;
unsafeDocument.components.schemas.Ticket.properties.internalNote = { type: 'string' };
