const numbers = [10, 20, 30];

const report = {
  // Array processing belongs to JavaScript; process metadata comes from Node.js.
  doubled: numbers.map(number => number * 2),
  runtime: process.release.name,
  nodeVersion: process.version,
  v8Version: process.versions.v8,
  documentType: typeof document,
  fetchType: typeof fetch,
};

console.log(JSON.stringify(report, null, 2));
