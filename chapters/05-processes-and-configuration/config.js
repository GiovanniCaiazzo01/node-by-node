// Keep parsing separate from the process, so it can be tested with plain objects.
export function readConfig(env) {
  const name = env.SUPPORT_DESK_NAME;
  if (typeof name !== 'string' || name.trim() === '') {
    throw new Error('SUPPORT_DESK_NAME is required');
  }

  const rawBatchSize = env.BATCH_SIZE ?? '3';
  if (!/^[1-9][0-9]*$/.test(rawBatchSize)) {
    throw new Error('BATCH_SIZE must be an integer from 1 to 20');
  }
  const batchSize = Number(rawBatchSize);
  if (!Number.isSafeInteger(batchSize) || batchSize > 20) {
    throw new Error('BATCH_SIZE must be an integer from 1 to 20');
  }

  const rawDryRun = env.DRY_RUN ?? 'true';
  if (rawDryRun !== 'true' && rawDryRun !== 'false') {
    throw new Error('DRY_RUN must be true or false');
  }

  return { name: name.trim(), batchSize, dryRun: rawDryRun === 'true' };
}
