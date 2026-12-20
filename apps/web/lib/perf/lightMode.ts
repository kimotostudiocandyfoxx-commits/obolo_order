/**
 * Light mode (owner 12/19): on a data saver, a slow / metered connection or a low-end device, nothing is fetched or built ahead of time.
 * The sky trips use the classic painted cover instead of the seamless pre-built hand-off, the island rise strokes are fewer, the plaza's
 * warm-ups (Showtime code / My Tree / the sky's code) are skipped. The edge grace stays (it costs nothing).
 *
 *   lightMode()  true when any of these holds:
 *     - ?light=1 (forced on)  /  ?light=0 (forced off: wins over everything below)
 *     - navigator.connection.saveData, or effectiveType 'slow-2g' | '2g' | '3g'
 *     - navigator.deviceMemory <= 2 (GB), or navigator.hardwareConcurrency <= 3
 *     - the frame probe: the median frame over the plaza's first ~2 s was over 28 ms (reportFrameProbe, fed by the plaza)
 *
 * One shared source for every warm-up / prefetch (the sky trips here, Showtime's warmHomeTree / clam / code prefetch): check lightMode()
 * before doing it. Pure inputs in lightOf (tested in lightMode.test.ts); lightMode() reads the live navigator once and caches it.
 */
export type LightInputs = {
  search?: string;
  saveData?: boolean;
  effectiveType?: string;
  deviceMemory?: number;
  cores?: number;
  /** the probe's median frame (ms), null = not measured yet */
  medianFrameMs?: number | null;
};

export const SLOW_NETS = ['slow-2g', '2g', '3g'];
export const LOW_MEMORY_GB = 2;
export const LOW_CORES = 3;
export const SLOW_FRAME_MS = 28;

export function lightOf(i: LightInputs): boolean {
  const q = new URLSearchParams(i.search ?? '').get('light');
  if (q === '0') return false;
  if (q === '1') return true;
  if (i.saveData) return true;
  if (i.effectiveType && SLOW_NETS.includes(i.effectiveType)) return true;
  if (i.deviceMemory != null && i.deviceMemory > 0 && i.deviceMemory <= LOW_MEMORY_GB) return true;
  if (i.cores != null && i.cores > 0 && i.cores <= LOW_CORES) return true;
  if (i.medianFrameMs != null && i.medianFrameMs > SLOW_FRAME_MS) return true;
  return false;
}

let probeMs: number | null = null;
/** the plaza reports the median frame time of its first ~2 s once (light mode turns on for the rest of the visit if it was slow) */
export function reportFrameProbe(frameTimesMs: number[]): void {
  if (probeMs != null || !frameTimesMs.length) return;
  const s = [...frameTimesMs].sort((a, b) => a - b);
  probeMs = s[Math.floor(s.length / 2)];
}
/** the median of a few frame samples (exposed for the plaza and the test) */
export const frameProbeMs = () => probeMs;

type NavLike = Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };
export function lightMode(): boolean {
  if (typeof window === 'undefined') return false;
  const n = navigator as NavLike;
  return lightOf({ search: window.location.search, saveData: n.connection?.saveData, effectiveType: n.connection?.effectiveType, deviceMemory: n.deviceMemory, cores: n.hardwareConcurrency, medianFrameMs: probeMs });
}
/** test hook */
export const resetFrameProbe = () => void (probeMs = null);
