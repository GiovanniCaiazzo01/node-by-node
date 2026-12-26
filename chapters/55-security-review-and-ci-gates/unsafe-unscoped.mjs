import { makeDesk as safeDesk } from '../54-integration-and-negative-case-tests/desk-fixture.mjs';

// Deliberate defect: the repository ignores the caller's owner ID on reads.
// This is for the negative gate demonstration, not for application use.
export function makeDesk() {
  const fixture = safeDesk();
  const original = fixture.repo.findOwned;
  fixture.repo.findOwned = async (id) =>
    (await original(id, 1)) ?? (await original(id, 2));
  return fixture;
}
