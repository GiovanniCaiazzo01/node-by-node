// TypeScript describes a value for code checking, not for JSON parsing.
export type TicketDraft = { title: string };

const parsed: unknown = JSON.parse('{"title":42}');
const asserted = parsed as TicketDraft;
console.log(`runtime title type: ${typeof asserted.title}`); // number, not string

const good: TicketDraft = { title: 'Email issue' };
console.log(good.title);
