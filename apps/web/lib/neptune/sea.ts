import { SEA } from './config';

/** deterministic hash in [0, 1) for particle i, channel c (no Math.random: QA stills repeat) */
export const hash01 = (i: number, c: number): number => { const s = Math.sin(i * 127.1 + c * 311.7) * 43758.5453; return s - Math.floor(s); };
const wrapTo = (v: number, size: number) => ((v % size) + size) % size;
/**
 * Particle i at time t inside the box centred on (cx, cz), wrapping round the camera forever. kind 'bubble' RISES (per-particle 0.7..1.3x) and wobbles; kind 'snow' (sea-snow) sinks very slowly.
 * `reduced` = calm: slower, no sideways wobble (prefers-reduced-motion keeps them, it only stops the swirl).
 */
export function particleAt(i: number, t: number, cx: number, cz: number, kind: 'bubble' | 'snow', reduced = false, out: [number, number, number] = [0, 0, 0]): [number, number, number] {
  const B = SEA.box, H = SEA.height, sp = 0.7 + 0.6 * hash01(i, 3), k = reduced ? 0.4 : 1, dir = kind === 'bubble' ? SEA.bubbleRise : -SEA.snowFall;
  const bx = hash01(i, 0) * B, bz = hash01(i, 1) * B, by = hash01(i, 2) * H;
  const y = wrapTo(by + t * dir * sp * k, H);
  const sway = reduced ? 0 : Math.sin(t * 0.6 + hash01(i, 4) * 6.28) * (kind === 'bubble' ? 0.8 : 0.4);
  out[0] = cx - B / 2 + wrapTo(bx - cx + sway, B); out[1] = y; out[2] = cz - B / 2 + wrapTo(bz - cz + sway * 0.6, B);
  return out;
}
