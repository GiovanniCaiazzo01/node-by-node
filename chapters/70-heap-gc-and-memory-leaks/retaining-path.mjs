// Print the shortest reference path from the GC roots to one retained entry.
// The "Retainers" view in Chrome DevTools answers the same question.
import { getHeapSnapshot } from 'node:v8';
import { json } from 'node:stream/consumers';
import { createInFlightTracker } from './starter.mjs';

const note = 'synthetic note';

async function failOneRequest() {
  const tracker = createInFlightTracker();
  globalThis.diagnostics = tracker; // The service keeps its tracker for as long as it runs.
  await tracker.run('ticket-42', note, async () => { throw new Error('lookup failed'); }).catch(() => {});
}
await failOneRequest();

const { snapshot: { meta }, nodes, edges, strings } = await json(getHeapSnapshot());
const nodeSize = meta.node_fields.length;
const edgeSize = meta.edge_fields.length;
const edgeCount = meta.node_fields.indexOf('edge_count');
const nodeName = (node) => strings[nodes[node + meta.node_fields.indexOf('name')]];
const edgeLabel = meta.edge_fields.indexOf('name_or_index');
const edgeTarget = meta.edge_fields.indexOf('to_node');

// Every node owns the next edge_count entries of the edge list.
const firstEdge = new Map();
for (let node = 0, edge = 0; node < nodes.length; node += nodeSize) {
  firstEdge.set(node, edge);
  edge += nodes[node + edgeCount] * edgeSize;
}

// Breadth-first search finds the shortest path. Node 0 is the root.
const cameFrom = new Map([[0, null]]);
const queue = [0];
let target;
for (const node of queue) {
  const start = firstEdge.get(node);
  for (let edge = start; edge < start + nodes[node + edgeCount] * edgeSize; edge += edgeSize) {
    const type = meta.edge_types[0][edges[edge]];
    const child = edges[edge + edgeTarget];
    const label = edges[edge + edgeLabel];
    const named = type !== 'element' && type !== 'hidden';
    if (named && strings[label] === 'payload' && nodeName(child) === note) target = node;
    if (type === 'weak' || cameFrom.has(child)) continue; // Weak references keep nothing alive.
    cameFrom.set(child, { node, label: named ? strings[label] : `[${label}]` });
    queue.push(child);
  }
  if (target !== undefined) break;
}
if (target === undefined) throw new Error('entry not found in the snapshot');

const path = [];
for (let node = target; cameFrom.get(node); node = cameFrom.get(node).node) {
  path.unshift(`${cameFrom.get(node).label} -> ${nodeName(node)}`);
}
console.log(path.join('\n'));
