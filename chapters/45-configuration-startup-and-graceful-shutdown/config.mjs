export function readConfig(env = process.env) {
  const host = env.HOST ?? '127.0.0.1';
  if (host !== '127.0.0.1' && host !== '0.0.0.0') {
    throw new Error('HOST must be 127.0.0.1 or 0.0.0.0');
  }

  const text = env.PORT ?? '3000';
  if (!/^(0|[1-9][0-9]*)$/.test(text)) {
    throw new Error('PORT must be a decimal integer from 0 to 65535');
  }
  const port = Number(text);
  if (!Number.isSafeInteger(port) || port > 65535) {
    throw new Error('PORT must be a decimal integer from 0 to 65535');
  }
  return Object.freeze({ host, port });
}
