const tickets = ['Cannot sign in', 'Invoice missing', 'Change email'];

const report = {
  service: 'support-desk',
  ticketCount: tickets.length,
  titles: tickets.map(title => title.toUpperCase()),
  runtime: process.release.name,
  nodeVersion: process.version,
  v8Version: process.versions.v8,
  documentType: typeof document,
  fetchType: typeof fetch,
};

console.log(JSON.stringify(report, null, 2));
