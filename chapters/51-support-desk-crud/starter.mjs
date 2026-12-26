// Copy to my-repository.mjs. Implement each method without changing service.mjs.
export function createRepository(seed = []) {
  // Begin with a private copy of seed; do not mutate the caller's records.
  void seed;
  return {
    async createOwned(ownerId, fields) { throw new Error('Implement createOwned'); },
    async listOwned(ownerId) { throw new Error('Implement listOwned'); },
    async findOwned(id, ownerId) { throw new Error('Implement findOwned'); },
    async editOwned(id, ownerId, fields) { throw new Error('Implement editOwned'); },
    async deleteOwned(id, ownerId) { throw new Error('Implement deleteOwned'); },
    snapshot() { throw new Error('Implement snapshot'); },
  };
}
