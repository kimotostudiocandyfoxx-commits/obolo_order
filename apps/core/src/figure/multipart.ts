/**
 * A minimal multipart/form-data reader for the one photo route (core has no multipart dependency). It looks for the file part named
 * `photo` and returns its bytes; other parts are ignored. Everything stays in memory; nothing is written to disk.
 * Not a general parser: only what a browser's FormData with one file produces.
 */
export function parseMultipartPhoto(body: Buffer, contentType: string): Buffer | null {
  const m = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType);
  const boundary = m?.[1] ?? m?.[2];
  if (!boundary || boundary.length > 200) return null;
  const delim = Buffer.from(`--${boundary}`);
  let pos = body.indexOf(delim);
  while (pos >= 0) {
    const start = pos + delim.length;
    if (body.subarray(start, start + 2).toString('latin1') === '--') return null; // closing delimiter
    const headEnd = body.indexOf('\r\n\r\n', start);
    if (headEnd < 0) return null;
    const head = body.subarray(start, headEnd).toString('latin1');
    const next = body.indexOf(Buffer.from(`\r\n--${boundary}`), headEnd + 4);
    if (next < 0) return null;
    if (/name="photo"/i.test(head)) return body.subarray(headEnd + 4, next);
    pos = next + 2;
  }
  return null;
}
