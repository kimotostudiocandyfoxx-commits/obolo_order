/**
 * Pictures fetched and decoded ahead, by URL (client playtest 2026-11-29: day 2's ticket went black for about a second —
 * its overlay put up a black ground at once while its picture was still downloading). A layer that covers the motion
 * on screen mounts only once its picture is decoded, so the motion's last frame stays up until then.
 *
 * `decodeImage` is how one picture is fetched and decoded (an <img>'s decode() in the browser); tests pass their own.
 */
type Decode = (url: string) => Promise<void>;

const browserDecode: Decode = (url) => {
  if (typeof Image === 'undefined') return Promise.resolve();
  const img = new Image();
  img.src = url;
  keep.set(url, img); // the loaded element stays alive so the browser keeps the picture decoded
  if (img.decode) return img.decode();
  return new Promise<void>((res) => {
    img.onload = img.onerror = () => res();
  });
};

const keep = new Map<string, HTMLImageElement>();
const entries = new Map<string, { done: boolean; promise: Promise<void> }>();

/** Start fetching and decoding `url` (once); resolves when it can be painted at once (or failed: never blocks). */
export function preloadImage(url: string, decode: Decode = browserDecode): Promise<void> {
  let e = entries.get(url);
  if (!e) {
    const entry = { done: false, promise: Promise.resolve() };
    entry.promise = decode(url)
      .catch(() => undefined)
      .then(() => {
        entry.done = true;
      });
    e = entry;
    entries.set(url, e);
  }
  return e.promise;
}

/** `url` is decoded already (a layer showing it can mount at once). */
export const imageReady = (url: string) => entries.get(url)?.done === true;

/** tests only */
export const resetImageCache = () => {
  entries.clear();
  keep.clear();
};
