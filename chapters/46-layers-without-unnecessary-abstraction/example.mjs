import { createTicketService } from './service.mjs';
import { makeMemoryRepository } from './memory-repository.mjs';

const service = createTicketService(makeMemoryRepository());
console.log((await service.changeStatus(101, 'resolved')).kind);
console.log((await service.changeStatus(101, 'in_progress')).kind);
console.log((await service.changeStatus(101, 'resolved')).kind);
