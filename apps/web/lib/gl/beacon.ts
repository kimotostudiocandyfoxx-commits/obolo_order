import type { GlEvent } from './report';

/**
 * The sink that sends a 3D-failure event to the core (POST /v1/telemetry/gl; design/spec/moon-core/GL-TELEMETRY.md), so the real share of devices that cannot open 3D can be measured after release.
 *  - fire and forget: navigator.sendBeacon, else fetch(keepalive); an error, a missing core or a blocked request is silent and is NEVER retried
 *  - at most MAX_PER_LOAD events per page load and each (event, reason, screen) once per tab session
 *  - no cookie, no login, no user id: the request carries only the fields of `GlPayload` (a random per-tab session id, the build id, a device FAMILY, GL capability flags, a trimmed GPU name)
 *  - off when the build has no core URL (NEXT_PUBLIC_CORE_URL empty)
 */
export const MAX_PER_LOAD = 6;
export const GL_PATH = '/v1/telemetry/gl';

export type GlProbe = { webgl1: boolean; webgl2: boolean; maxTex: number; renderer: string };
export type GlPayload = GlProbe & { v: 1; event: string; reason: string; screen: string; ua: string; major: number; build: string; sid: string };

/** the GPU name reduced to plain characters, at most 120 (the core does the same again): no e-mail / url / long digit runs */
export function cleanRenderer(s: string): string {
  return String(s ?? '')
    .replace(/\S*@\S*/g, ' ')
    .replace(/https?:\/\/\S*|www\.\S*/gi, ' ')
    .replace(/\d{8,}/g, ' ')
    .replace(/[^A-Za-z0-9 ().,:_/+\-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
    .trim();
}

/** the browser's major version (iOS: the OS major, which is what "iOS 15 or later" is about); 0 = unknown. Never the full user agent. */
export function uaMajor(ua: string | null | undefined): number {
  const s = (ua ?? '').toString();
  const pick = (re: RegExp) => { const m = re.exec(s); const n = m ? parseInt(m[1], 10) : 0; return Number.isFinite(n) ? Math.min(n, 999) : 0; };
  if (/iPhone|iPad|iPod/.test(s)) return pick(/OS (\d+)[_.]/) || pick(/Version\/(\d+)/);
  if (/Firefox\//.test(s)) return pick(/Firefox\/(\d+)/);
  if (/Edg(?:e|A|iOS)?\//.test(s)) return pick(/Edg(?:e|A|iOS)?\/(\d+)/);
  if (/Chrome\/|Chromium\//.test(s)) return pick(/(?:Chrome|Chromium)\/(\d+)/);
  return pick(/Version\/(\d+)/);
}

type Ctx = { getParameter?: (p: number) => unknown; getExtension?: (n: string) => unknown; MAX_TEXTURE_SIZE?: number } | null | undefined;
type CanvasLike = { getContext: (id: string, o?: unknown) => unknown };
/** ask a throw-away canvas what GL it has; every step is guarded (the device may be the very one that fails) and the context is released */
export function probeGl(makeCanvas: () => CanvasLike | null | undefined): GlProbe {
  const out: GlProbe = { webgl1: false, webgl2: false, maxTex: 0, renderer: '' };
  try {
    const c = makeCanvas();
    if (!c || typeof c.getContext !== 'function') return out;
    const get = (id: string): Ctx => { try { return c.getContext(id) as Ctx; } catch { return null; } };
    const g2 = get('webgl2');
    const g1 = g2 ?? get('webgl') ?? get('experimental-webgl');
    out.webgl2 = !!g2;
    out.webgl1 = !!g1; // a WebGL2 device is also a WebGL1 one
    if (g1) {
      try { out.maxTex = Math.max(0, Math.min(131072, Math.floor(Number(g1.getParameter?.(g1.MAX_TEXTURE_SIZE ?? 0x0d33)) || 0))); } catch { /* unknown */ }
      try {
        const ext = g1.getExtension?.('WEBGL_debug_renderer_info') as { UNMASKED_RENDERER_WEBGL?: number } | null | undefined;
        const r = g1.getParameter?.(ext?.UNMASKED_RENDERER_WEBGL ?? 0x1f01);
        if (typeof r === 'string') out.renderer = cleanRenderer(r);
      } catch { /* unknown */ }
      try { (g1.getExtension?.('WEBGL_lose_context') as { loseContext?: () => void } | null | undefined)?.loseContext?.(); } catch { /* nothing to release */ }
    }
  } catch { /* an empty probe is an honest answer */ }
  return out;
}

export interface SenderDeps {
  /** full endpoint URL; empty = telemetry off */
  url: string;
  ua: string | null;
  build: string;
  probe: () => GlProbe;
  sendBeacon?: ((url: string, data: Blob) => boolean) | null;
  fetchFn?: ((url: string, init: RequestInit) => Promise<unknown>) | null;
  storage?: { getItem(k: string): string | null; setItem(k: string, v: string): void } | null;
  random?: () => number;
  maxPerLoad?: number;
}
const SID_KEY = 'obolo.gl.sid';
const SENT_KEY = 'obolo.gl.sent';

/** the sink function; returns null when telemetry is off (no URL) */
export function createGlSender(d: SenderDeps): ((e: GlEvent) => void) | null {
  if (!d.url) return null;
  const rnd = d.random ?? Math.random;
  const max = d.maxPerLoad ?? MAX_PER_LOAD;
  const mem = new Set<string>();
  let count = 0;
  let sid = '';
  const store = <T>(f: () => T, dflt: T): T => { try { return f(); } catch { return dflt; } };
  const newSid = () => { let s = ''; while (s.length < 20) s += Math.floor(rnd() * 36).toString(36); return s; };
  const getSid = (): string => {
    if (sid) return sid;
    const kept = store(() => d.storage?.getItem(SID_KEY) ?? null, null);
    sid = kept && /^[a-z0-9]{12,32}$/.test(kept) ? kept : newSid();
    store(() => d.storage?.setItem(SID_KEY, sid), undefined);
    return sid;
  };
  const seen = (): string[] => store(() => { const v = JSON.parse(d.storage?.getItem(SENT_KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 50) : []; }, []);
  return (e) => {
    try {
      if (count >= max) return;
      const key = `${e.event}:${e.reason}:${e.screen}`;
      if (mem.has(key)) return;
      const past = seen();
      if (past.includes(key)) { mem.add(key); return; }
      mem.add(key);
      count += 1;
      store(() => d.storage?.setItem(SENT_KEY, JSON.stringify([...past, key])), undefined);
      const p: GlPayload = { v: 1, event: e.event, reason: e.reason, screen: e.screen, ua: e.ua, major: uaMajor(d.ua), ...d.probe(), build: d.build, sid: getSid() };
      const body = JSON.stringify(p);
      // text/plain keeps the request "simple" (no CORS preflight), so a beacon works even while the core is cold or unreachable
      let ok = false;
      try { ok = !!d.sendBeacon?.(d.url, new Blob([body], { type: 'text/plain;charset=UTF-8' })); } catch { ok = false; }
      if (!ok && d.fetchFn) {
        try { void Promise.resolve(d.fetchFn(d.url, { method: 'POST', body, keepalive: true, credentials: 'omit', mode: 'cors', headers: { 'content-type': 'text/plain;charset=UTF-8' } })).catch(() => undefined); } catch { /* silent */ }
      }
    } catch { /* telemetry never breaks the screen */ }
  };
}

/** the real browser sender (or null on the server / when the build has no core) */
export function browserGlSender(): ((e: GlEvent) => void) | null {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return null;
  const base = (process.env.NEXT_PUBLIC_CORE_URL ?? '').trim().replace(/\/+$/, '');
  if (!base) return null;
  const build = (process.env.NEXT_PUBLIC_BUILD_SHA ?? process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? 'unknown').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 12) || 'unknown';
  let storage: SenderDeps['storage'] = null;
  try { storage = window.sessionStorage; } catch { storage = null; }
  return createGlSender({
    url: `${base}${GL_PATH}`,
    ua: navigator.userAgent,
    build,
    probe: () => probeGl(() => document.createElement('canvas')),
    sendBeacon: typeof navigator.sendBeacon === 'function' ? (u, b) => navigator.sendBeacon(u, b) : null,
    fetchFn: typeof fetch === 'function' ? (u, i) => fetch(u, i) : null,
    storage,
  });
}
