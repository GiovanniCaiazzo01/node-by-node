// Lab starter: this accepts the declared type without checking uploaded bytes.
// Replace it with a bounded, streaming inspection that checks the PNG header.
export async function inspectPngFile(source, { maxBytes = 64 * 1024 } = {}) {
  let bytes = 0;
  for await (const chunk of source) bytes += chunk.length;
  return { bytes, width: 1, height: 1 };
}
