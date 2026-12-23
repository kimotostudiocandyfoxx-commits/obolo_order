import type { FigureApi, FigureRes, FigureStatus } from './figureClient';
import { GEN_MS, type GenMode } from './gen';

/**
 * A stand-in for the core's face-photo job, for the lab page (`/lab/profile?figureapi=1&gen=fast|slow|fail|failphoto|failever`) and the e2e tests. It speaks the same shapes as
 * `createCoreFigureApi` (POST / GET /v1/me/profile/face-photo) and follows the server's rules that matter to the screen:
 *   - one job at a time (a start while one runs = 409 job_running)
 *   - a REPEATED Idempotency-Key answers with the existing job and starts nothing (also a failed one), so a retry only works with a fresh key
 *   - the job lives in sessionStorage, so a page reload sees the same job (`state` follows the clock), like the core
 * Nothing leaves the page. `ms` overrides the duration (tests).
 */
type Stored = { id: string; key: string | null; startedAt: number; ms: number; outcome: 'ready' | 'upstream' | 'bad_photo'; n: number };
const KEY = 'obolo.profile.mockfigure.v1';
export const MOCK_FIGURE_URL: string | null = null;
export type MockFigureOpts = { mode?: GenMode; ms?: number; now?: () => number; storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null };
type Seen = { key: string | null; started: boolean; at: number };

export function createMockFigureApi(o: MockFigureOpts = {}): FigureApi & { starts: Seen[] } {
  const mode = o.mode ?? 'fast';
  const now = o.now ?? (() => Date.now());
  const store = o.storage === undefined ? (typeof sessionStorage !== 'undefined' ? sessionStorage : null) : o.storage;
  let mem: Stored | null = null;
  const read = (): Stored | null => { if (!store) return mem; try { return JSON.parse(store.getItem(KEY) ?? 'null') as Stored | null; } catch { return null; } };
  const write = (s: Stored) => { mem = s; try { store?.setItem(KEY, JSON.stringify(s)); } catch { /* */ } };
  const view = (s: Stored | null): FigureStatus => {
    if (!s) return { state: 'idle', jobId: null, figureUrl: null, figureThumbUrl: null, figureVersion: null, errorCode: null, remainingToday: 3 };
    const done = now() - s.startedAt >= s.ms;
    const state = !done ? 'generating' : s.outcome === 'ready' ? 'ready' : 'failed';
    return { state, jobId: s.id, figureUrl: state === 'ready' ? MOCK_FIGURE_URL : null, figureThumbUrl: null, figureVersion: state === 'ready' ? 1 : null, errorCode: state === 'failed' ? s.outcome : null, remainingToday: Math.max(0, 3 - s.n) };
  };
  const starts: Seen[] = [];
  const api: FigureApi & { starts: Seen[] } = {
    starts,
    async start(_photo, x = {}) {
      const cur = read();
      const key = x.idempotencyKey ?? null;
      if (cur && key && cur.key === key) { starts.push({ key, started: false, at: now() }); return { ok: true, value: view(cur) } satisfies FigureRes; }
      if (cur && view(cur).state === 'generating') return { ok: false, error: { code: 'STATE_CONFLICT', reason: 'job_running', status: 409 } };
      const n = (cur?.n ?? 0) + 1;
      const failNow = mode === 'failever' || ((mode === 'fail' || mode === 'failphoto') && n === 1);
      const s: Stored = { id: `job-${n}`, key, startedAt: now(), ms: o.ms ?? (failNow ? GEN_MS.fail : mode === 'slow' ? GEN_MS.slow : GEN_MS.fast), outcome: failNow ? (mode === 'failphoto' ? 'bad_photo' : 'upstream') : 'ready', n };
      write(s);
      starts.push({ key, started: true, at: now() });
      if (typeof window !== 'undefined') (window as unknown as { __figureStarts?: Seen[] }).__figureStarts = starts;
      return { ok: true, value: view(s) };
    },
    async status() { return { ok: true, value: view(read()) }; },
  };
  return api;
}
export const clearMockFigure = (storage?: Pick<Storage, 'removeItem'>) => { try { (storage ?? sessionStorage).removeItem(KEY); } catch { /* */ } };
