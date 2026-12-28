/**
 * Can this device run a 3D screen? A PURE capability check (no three.js, no global state: the caller hands in a canvas factory so it is unit-tested with fakes) and the coarse, personal-data-free
 * vocabulary of the 3D failure events (see report.ts). Used by every 3D screen that has no 2D way out (the temple start first; the notice is components/common/Unsupported3d.tsx).
 */
export type GlReason = 'no_canvas' | 'no_webgl' | 'no_webgl2' | 'small_texture';
export type GlSupport = { ok: true; maxTexture: number } | { ok: false; reason: GlReason };
/** the smallest MAX_TEXTURE_SIZE we accept: the scenes' own textures are <= 1024, the animal masks / looks are 1024; 2048 leaves room for mip chains and the brush cover */
export const MIN_TEXTURE = 2048;
type Ctx = { getParameter?: (p: number) => unknown; MAX_TEXTURE_SIZE?: number } | null | undefined;
type CanvasLike = { getContext: (id: string, o?: unknown) => unknown };

/** WebGL2 with a texture size of at least MIN_TEXTURE (three.js r16x needs WebGL2). A throwing getContext (blocked, a policy, an old engine) counts as "not available". */
export function checkGl(makeCanvas: () => CanvasLike | null | undefined): GlSupport {
  let c: CanvasLike | null | undefined;
  try { c = makeCanvas(); } catch { c = null; }
  if (!c || typeof c.getContext !== 'function') return { ok: false, reason: 'no_canvas' };
  const get = (id: string): Ctx => { try { return c!.getContext(id) as Ctx; } catch { return null; } };
  const gl2 = get('webgl2');
  if (!gl2) return { ok: false, reason: get('webgl') || get('experimental-webgl') ? 'no_webgl2' : 'no_webgl' };
  let max = 0;
  try { max = Number(gl2.getParameter?.(gl2.MAX_TEXTURE_SIZE ?? 0x0d33)) || 0; } catch { max = 0; }
  if (max < MIN_TEXTURE) return { ok: false, reason: 'small_texture' };
  return { ok: true, maxTexture: max };
}
/** the browser's real canvas, for the callers (a function so a server render never touches `document`) */
export const browserCanvas = (): CanvasLike | null => (typeof document === 'undefined' ? null : document.createElement('canvas'));

/** the user agent reduced to a FAMILY ('ios_safari', 'android_chrome', ...): no version, no device model, nothing that identifies a person */
export type UaFamily = 'ios_safari' | 'ios_other' | 'android_chrome' | 'android_other' | 'desktop_chrome' | 'desktop_safari' | 'desktop_firefox' | 'desktop_other' | 'unknown';
export function uaFamily(ua: string | null | undefined): UaFamily {
  const s = (ua ?? '').toString();
  if (!s) return 'unknown';
  if (/iPhone|iPad|iPod/.test(s)) return /Safari/.test(s) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(s) ? 'ios_safari' : 'ios_other';
  if (/Android/.test(s)) return /Chrome\//.test(s) && !/EdgA|OPR|SamsungBrowser/.test(s) ? 'android_chrome' : 'android_other';
  if (/Firefox\//.test(s)) return 'desktop_firefox';
  if (/Chrome\/|Chromium\/|Edg\//.test(s)) return 'desktop_chrome';
  if (/Safari\//.test(s)) return 'desktop_safari';
  return /Mozilla|Opera/.test(s) ? 'desktop_other' : 'unknown';
}
