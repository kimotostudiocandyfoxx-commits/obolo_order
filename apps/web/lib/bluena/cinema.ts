/**
 * The seated space's "house lights go down" entrance (owner 2026-12-21), pure so it is testable. No glow: a dark scrim over the plaza (the lights), then the parts arrive one after the other,
 * a short stagger apart: backdrop (the dome rises, 1.2 s, by the world) -> planet title -> thumbnail rows (the focused row first, then outward) -> the planet strip. Leaving is the soft reverse:
 * everything fades with the dome lowering, the scrim holds, then the lights come up again. Reduced motion: a short cross-fade only (no rise, no stagger).
 */
export const CINEMA = {
  /** the lights down / up (ms) and the darkest the scrim gets (1 = black) */
  lightsMs: 800, lightsMsReduced: 250, lightsMax: 0.92,
  /** one part's fade / rise length (ms) */
  durMs: 700, durMsReduced: 250,
  /** when each part starts, after the dome starts rising (ms) */
  delay: { title: 380, rows: 640, strip: 900 },
  /** the stagger between rows (focused row first) */
  rowStaggerMs: 90,
  /** how far a part rises into place: px for the DOM parts, degrees of elevation for the rows */
  risePx: { title: 10, strip: 12 }, riseDeg: 2.2,
} as const;
export type CinemaPart = keyof typeof CINEMA.delay;

export const entranceDelay = (part: CinemaPart, reduced: boolean): number => (reduced ? 0 : CINEMA.delay[part]);
export const entranceMs = (reduced: boolean): number => (reduced ? CINEMA.durMsReduced : CINEMA.durMs);
const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
/** 0..1 eased progress of a part `tMs` after the entrance began (it starts `delayMs` in and takes `durMs`) */
export const partK = (tMs: number, delayMs: number, durMs: number): number => sm((tMs - delayMs) / Math.max(1, durMs));
/** a row's progress: rows are `rank` rows away from the focused one (0 = it) and start `rank` staggers later */
export const rowK = (tMs: number, rank: number, reduced: boolean): number => partK(tMs, entranceDelay('rows', reduced) + (reduced ? 0 : Math.abs(rank) * CINEMA.rowStaggerMs), entranceMs(reduced));
/** the time (ms after the dome starts rising) when everything has arrived, for `rows` rows (the browser keeps laying out until then) */
export const entranceEndMs = (rows: number, reduced: boolean): number => Math.max(entranceDelay('strip', reduced), entranceDelay('rows', reduced) + Math.max(0, rows - 1) * (reduced ? 0 : CINEMA.rowStaggerMs)) + entranceMs(reduced);

/** the lights' own 0..1 level: toward `want` (1 = dimmed) at the lights speed */
export function stepLights(k: number, want: boolean, dtSec: number, reduced: boolean): number {
  const rate = dtSec / ((reduced ? CINEMA.lightsMsReduced : CINEMA.lightsMs) / 1000);
  return want ? Math.min(1, k + rate) : Math.max(0, k - rate);
}
/** the scrim's opacity: the lights level, eased, times the max, and it clears as the dome (0..1, eased) takes over the picture */
export function scrimAlpha(k: number, domeP: number): number {
  return CINEMA.lightsMax * sm(k) * (1 - sm((domeP - 0.05) / 0.8));
}
/** do the lights want to be down? sitting down (lying) and being seated, and leaving until the dome and the camera are back */
export function lightsWant(phase: string, lying: boolean, domeP: number, lieK: number, camK: number): boolean {
  if (phase === 'seated') return true;
  if (phase === 'seatedLoading') return lying;
  if (phase === 'leaving') return domeP > 0 || lieK > 0 || camK > 0;
  return false;
}

// ---- the focused thumbnail's soft lift (a slight scale-up and a deeper feathered shadow; no frame lines) ----
export const LIFT = { scale: 0.07, shadow: 0.5, rate: 9 };
/** one step of a cell's lift level toward its target (exponential, frame-rate independent) */
export const liftStep = (k: number, target: 0 | 1, dtSec: number): number => { const n = k + (target - k) * (1 - Math.exp(-LIFT.rate * dtSec)); return Math.abs(target - n) < 0.002 ? target : n; };

/** the keyframes the DOM parts use (individual `translate`, so a part's own `transform` is left alone) */
export const CINEMA_CSS = '@keyframes clIn{from{opacity:0;translate:0 var(--rise,10px)}to{opacity:1;translate:0 0}}@keyframes clFade{from{opacity:0}to{opacity:1}}@keyframes clOut{from{opacity:1}to{opacity:0}}';
