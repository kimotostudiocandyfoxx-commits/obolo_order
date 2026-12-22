import { IMAGE_LONG_EDGE, checkDuration, checkFile, downscale, type AttachItem, type Reject } from './attach';

/** the browser side of the phone picker (MOCK: local object URLs only; revoke them when done). Images are re-encoded through a canvas (<= 2048 px long edge; this drops EXIF incl. location). */
let seq = 0;
const nid = () => `att${Date.now().toString(36)}${seq++}`;
const loadImg = (url: string) => new Promise<HTMLImageElement>((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('decode')); im.src = url; });
const toBlob = (c: HTMLCanvasElement, q: number) => new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', q));

async function prepImage(f: File): Promise<AttachItem | { reject: Reject }> {
  const src = URL.createObjectURL(f);
  try {
    let w = 0, h = 0;
    let draw: CanvasImageSource;
    if (typeof createImageBitmap === 'function') {
      try { const bm = await createImageBitmap(f, { imageOrientation: 'from-image' }); w = bm.width; h = bm.height; draw = bm; } catch { const im = await loadImg(src); w = im.naturalWidth; h = im.naturalHeight; draw = im; }
    } else { const im = await loadImg(src); w = im.naturalWidth; h = im.naturalHeight; draw = im; }
    const d = downscale(w, h);
    const cv = document.createElement('canvas');
    cv.width = d.w; cv.height = d.h;
    const g = cv.getContext('2d');
    if (!g) return { reject: 'type' };
    g.drawImage(draw, 0, 0, d.w, d.h);
    const blob = await toBlob(cv, 0.88);
    if (!blob) return { reject: 'type' };
    const url = URL.createObjectURL(blob);
    return { id: nid(), kind: 'image', name: f.name, size: blob.size, w: d.w, h: d.h, thumb: url, url };
  } catch { return { reject: 'type' }; } finally { URL.revokeObjectURL(src); }
}

function prepVideo(f: File): Promise<AttachItem | { reject: Reject }> {
  return new Promise((ok) => {
    const url = URL.createObjectURL(f);
    const v = document.createElement('video');
    v.preload = 'metadata'; v.muted = true; v.playsInline = true;
    let done = false;
    const fin = (r: AttachItem | { reject: Reject }) => { if (done) return; done = true; clearTimeout(to); if ('reject' in r) URL.revokeObjectURL(url); ok(r); };
    const to = setTimeout(() => fin({ reject: 'type' }), 8000);
    v.onerror = () => fin({ reject: 'type' });
    v.onloadedmetadata = () => {
      const dur = v.duration;
      const bad = Number.isFinite(dur) ? checkDuration(dur) : null;
      if (bad) { fin({ reject: bad }); return; }
      const durationS = Number.isFinite(dur) ? Math.round(dur) : 0;
      const frame = () => {
        let thumb = '';
        try {
          const k = Math.min(1, 480 / Math.max(v.videoWidth || 480, v.videoHeight || 480));
          const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round((v.videoWidth || 480) * k)); cv.height = Math.max(1, Math.round((v.videoHeight || 480) * k));
          cv.getContext('2d')?.drawImage(v, 0, 0, cv.width, cv.height);
          cv.toBlob((b) => { thumb = b ? URL.createObjectURL(b) : ''; fin({ id: nid(), kind: 'video', name: f.name, size: f.size, durationS, w: v.videoWidth || undefined, h: v.videoHeight || undefined, thumb, url }); }, 'image/jpeg', 0.8);
        } catch { fin({ id: nid(), kind: 'video', name: f.name, size: f.size, durationS, thumb, url }); }
      };
      v.onseeked = frame;
      try { v.currentTime = Math.min(0.1, (dur || 0) / 2); } catch { frame(); }
    };
    v.src = url;
  });
}

/** one picked file -> an item for the tray, or why not */
export async function prepareFile(f: File): Promise<AttachItem | { reject: Reject }> {
  const c = checkFile({ type: f.type, name: f.name, size: f.size });
  if ('reject' in c) return c;
  return c.kind === 'image' ? prepImage(f) : prepVideo(f);
}
export const revokeItem = (i: Pick<AttachItem, 'url' | 'thumb'>) => { try { URL.revokeObjectURL(i.url); if (i.thumb && i.thumb !== i.url) URL.revokeObjectURL(i.thumb); } catch { /* gone */ } };
export { IMAGE_LONG_EDGE };
