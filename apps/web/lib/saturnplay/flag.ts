// My Saturn v1 is CLOSED by default (the core's SATURN_ENABLED is false too). It opens for QA with ?saturn=1 (kept for the session) or a build with NEXT_PUBLIC_SATURN_ENABLED=1. The lab (/lab/saturn) always runs on the fake feed.
const KEY = 'obolo.saturn';
export function saturnPlayOn(o: { search?: string; env?: string; store?: { getItem(k: string): string | null; setItem(k: string, v: string): void } | null } = {}): boolean {
  const env = o.env ?? process.env.NEXT_PUBLIC_SATURN_ENABLED; if (env === '1') return true;
  const search = o.search ?? (typeof window === 'undefined' ? '' : window.location.search);
  let store = o.store; if (store === undefined) { try { store = typeof sessionStorage === 'undefined' ? null : sessionStorage; } catch { store = null; } }
  const v = new URLSearchParams(search).get('saturn');
  try { if (v === '1') { store?.setItem(KEY, '1'); return true; } if (v === '0') { store?.setItem(KEY, '0'); return false; } return store?.getItem(KEY) === '1'; } catch { return v === '1'; }
}
