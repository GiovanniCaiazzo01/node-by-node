module.exports = function statusNote(status) {
  return status === 'open' ? 'needs triage' : 'already handled';
};
