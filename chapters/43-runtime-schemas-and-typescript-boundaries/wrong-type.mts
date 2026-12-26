import type { TicketDraft } from './types-example.mjs';

const bad: TicketDraft = { title: 42 }; // TS2322: number is not string
console.log(bad);
