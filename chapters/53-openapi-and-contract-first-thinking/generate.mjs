// Emit JSON from the hand-authored contract. This does not discover Fastify routes.
import { contract } from './contract.mjs';
console.log(JSON.stringify(contract, null, 2));
