/**
 * Jupiter's painted show ink (client 2026-12-14: 全惑星を本番レベルに — 木星のパーティーのベクター感をなくす): the plans of
 * the strokes the shows paint once (components/jupiter/showInk.tsx) — pure, seeded, so the same burst every time.
 * The forest's colours: antique and bright gold, cream, two leaf greens, a little rust; the beat's own colour mixed in.
 */
import type { BrushKind } from '@/lib/brush/atlas';

export interface BurstDab {
  kind: BrushKind;
  sprite: number;
  /** from the centre, px of a 1000 px square */
  x: number;
  y: number;
  /** sprite width, px of the 1000 px square (the height follows the sprite: never stretched) */
  w: number;
  rot: number;
  alpha: number;
  colour: string;
  /** 'start': the sprite's left end sits on (x, y) and it runs outward (rays); else centred */
  anchor?: 'start';
}

export interface JupiterInk {
  gold: string;
  goldDeep: string;
  cream: string;
  leaf: string;
  leafDeep: string;
  rust: string;
  beat: string;
}

const HEX = /^#?([0-9a-f]{6})$/i;
/** a valid #rrggbb or the fallback */
const safe = (c: string, fb: string) => (HEX.test(c.trim()) ? `#${HEX.exec(c.trim())![1].toLowerCase()}` : fb);

export function jupiterInk(beatColour: string): JupiterInk {
  return { gold: '#f0c463', goldDeep: '#b9802c', cream: '#fff0cc', leaf: '#8fbf55', leafDeep: '#4e7a34', rust: '#c7683a', beat: safe(beatColour, '#ffd36b') };
}

/** a small seeded generator (mulberry32) */
export function seeded(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The reveal's rays: ~70 painted strokes fanning out from just outside the art (radius 150–230), long ones and short
 * ones, mostly golds, some leaf green and the beat's colour, never in even spokes (each angle jittered) — a burst of
 * brushwork, not a sunburst diagram.
 */
export function burstPlan(seed: number, ink: JupiterInk, n = 72): BurstDab[] {
  const r = seeded(seed);
  const tints = [ink.gold, ink.gold, ink.goldDeep, ink.cream, ink.leaf, ink.beat, ink.gold, ink.leafDeep];
  const out: BurstDab[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.09;
    const long = r() < 0.45;
    const r0 = 150 + r() * 80;
    // mostly crisp rays and thin strokes; a few bolder dabs (a soft blob of paint looks like a smudge when it is big)
    const kind: BrushKind = long ? 'ray' : r() < 0.8 ? 'thin' : 'mid';
    const w = long ? 240 + r() * 160 : kind === 'mid' ? 60 + r() * 50 : 90 + r() * 110;
    out.push({ kind, sprite: Math.floor(r() * 8), x: Math.cos(a) * r0, y: Math.sin(a) * r0, w, rot: a, alpha: long ? 0.42 + r() * 0.26 : 0.5 + r() * 0.28, colour: tints[Math.floor(r() * tints.length)], anchor: 'start' });
  }
  // glints near the art's edge
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2;
    const rr = 170 + r() * 160;
    out.push({ kind: 'glitter', sprite: Math.floor(r() * 18), x: Math.cos(a) * rr, y: Math.sin(a) * rr, w: 16 + r() * 22, rot: r() * Math.PI, alpha: 0.75 + r() * 0.25, colour: r() < 0.5 ? ink.cream : ink.gold });
  }
  return out;
}

/** the leaves that drift out with the burst: feather strokes in the greens, a few in gold and rust, turned every way */
export function leafPlan(seed: number, ink: JupiterInk, n = 38): BurstDab[] {
  const r = seeded(seed);
  const tints = [ink.leaf, ink.leafDeep, ink.leaf, ink.gold, ink.rust, ink.leaf];
  const out: BurstDab[] = [];
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const rr = 190 + r() * 280;
    out.push({ kind: 'feather', sprite: Math.floor(r() * 8), x: Math.cos(a) * rr, y: Math.sin(a) * rr, w: 26 + r() * 30, rot: a + (r() - 0.5) * 2.4, alpha: 0.82 + r() * 0.18, colour: tints[Math.floor(r() * tints.length)] });
  }
  return out;
}

/** the party's confetti colours: painted bits in the forest's colours (no neon cyan or hot pink rectangles) */
export const PARTY_CONFETTI = ['#f0c463', '#fff0cc', '#8fbf55', '#c7683a', '#e98aa8', '#b9802c'] as const;

/**
 * A party light painted as strokes: ~14 long ray strokes fanning down from the beam's top middle (±7°), in `colour`
 * with a few cream ones; positions in the beam's CSS px (w × h), the stroke's left end at the lamp.
 */
export function beamPlan(seed: number, colour: string, w: number, h: number): BurstDab[] {
  const r = seeded(seed);
  const c = safe(colour, '#f0c463');
  const out: BurstDab[] = [];
  for (let i = 0; i < 14; i++) {
    const a = Math.PI / 2 + (r() - 0.5) * 0.24;
    const len = h * (0.55 + r() * 0.45);
    out.push({ kind: 'ray', sprite: Math.floor(r() * 4), x: w / 2 + (r() - 0.5) * w * 0.08, y: 0, w: len, rot: a, alpha: 0.35 + r() * 0.35, colour: r() < 0.25 ? '#fff0cc' : c, anchor: 'start' });
  }
  return out;
}
