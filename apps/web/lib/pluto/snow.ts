import { SNOW } from './config';

/** deterministic hash in [0, 1) for flake i, channel c (no Math.random: QA stills repeat) */
export const hash01 = (i: number, c: number): number => { const s = Math.sin(i * 127.1 + c * 311.7) * 43758.5453; return s - Math.floor(s); };
/**
 * Flake i at time t inside the snow box centred on (cx, cz): it falls at SNOW.fall (per-flake 0.7..1.3x), drifts sideways on a slow sine, and wraps in y and in x / z so the box follows the camera forever.
 * `reduced` = calm: slower fall, no sideways drift (prefers-reduced-motion keeps the snow, it only stops swirling).
 */
export function flakeAt(i: number, t: number, cx: number, cz: number, reduced = false, out: [number, number, number] = [0, 0, 0]): [number, number, number] {
  const B = SNOW.box, H = SNOW.height, sp = 0.7 + 0.6 * hash01(i, 3), k = reduced ? 0.4 : 1;
  const wrapTo = (v: number, size: number) => ((v % size) + size) % size;
  const bx = hash01(i, 0) * B, bz = hash01(i, 1) * B, by = hash01(i, 2) * H;
  const y = H - wrapTo(by + t * SNOW.fall * sp * k, H);
  const sway = reduced ? 0 : Math.sin(t * 0.5 + hash01(i, 4) * 6.28) * SNOW.drift * 2;
  out[0] = cx - B / 2 + wrapTo(bx - cx + sway, B); out[1] = y; out[2] = cz - B / 2 + wrapTo(bz - cz + sway * 0.6, B);
  return out;
}
