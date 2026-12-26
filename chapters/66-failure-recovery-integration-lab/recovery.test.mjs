import test from 'node:test';
import { createRecoveryCycle } from './solution.mjs';
import { scenarios } from './scenarios.mjs';

for (const { name, run } of scenarios) test(name, () => run(createRecoveryCycle));
