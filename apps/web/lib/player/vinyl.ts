/**
 * Client 2026-12-05: the island's premium record — its centre and the sparse motes around it while it plays, themed by
 * the player ship (components/player/VinylDisc.tsx).
 */

/** the centre of the record: nothing, or a tiny refined metal spindle (never a black dot or a big hole) */
export type DiscCenter = 'none' | 'spindle';
/** around the record: the neon glow only, or a few motes themed by the ship (only while playing) */
export type DiscEffects = 'none' | 'themed';
export type DiscEffect = 'petals' | 'snow' | 'embers' | 'sparkles' | 'confetti' | 'bubbles' | 'notes';

/** the ship (catalog number) → its motes: sakura → petals, ice → snow glints, obsidian / lanterns → embers, … */
const EFFECT_OF_SHIP: Readonly<Record<string, DiscEffect>> = {
  '11': 'petals', // 桜の浮き神社
  '23': 'petals', // 折り鶴の船 (paper-light petals)
  '02': 'snow', // 水晶と氷の船
  '22': 'embers', // 黒曜石と火の船
  '01': 'embers', // ちょうちんの神秘の帆船 (warm lantern sparks)
  '14': 'embers', // 竜の頭のロングシップ (braziers)
  '03': 'sparkles', // 星図の快速船
  '09': 'sparkles', // ゴシックの黒帆船
  '17': 'sparkles', // 雲の帆の夢の船
  '18': 'sparkles', // オーロラの帆船
  '19': 'sparkles', // 月夜のゴンドラ
  '20': 'sparkles', // 古代遺跡の石の船 (glowing motes)
  '16': 'confetti', // パーティーのポップな船
  '04': 'bubbles', // くじらの船
  '10': 'bubbles', // サンゴと真珠の人魚の船
  '13': 'bubbles', // クラゲの光る船
};
export const discEffectOf = (ship: string): DiscEffect => EFFECT_OF_SHIP[ship] ?? 'notes';

export interface DiscMote {
  /** position in % of the motes' box (the record's box grown by 30% on each side) */
  x: number;
  y: number;
  /** size, of the record's diameter */
  size: number;
  shape: 'petal' | 'dot' | 'glyph' | 'confetti' | 'bubble';
  glyph?: string;
  color: string;
  anim: 'vinylFall' | 'vinylRise' | 'vinylTwinkle' | 'vinylDrift';
  dur: number;
  delay: number;
}

/** a fixed spread around the record (no randomness, so it never jumps between renders): 7 spots on a ring outside it */
const SPOTS: readonly (readonly [number, number])[] = [
  [8, 22],
  [86, 14],
  [92, 58],
  [14, 70],
  [70, 88],
  [30, 6],
  [50, 96],
];

/** the motes for an effect: sparse (≤ 7) and slow, so it stays elegant */
export function discParticles(kind: DiscEffect, glow: string): DiscMote[] {
  const confetti = ['#ff8fc8', '#ffd36e', '#8fe3ff', '#b79bff', '#9cf2b4'];
  return SPOTS.map(([x, y], i) => {
    const delay = (i * 1.37) % 5;
    switch (kind) {
      case 'petals':
        return { x, y: Math.max(0, y - 18), size: 0.05, shape: 'petal', color: i % 2 ? '#ffc3dc' : '#ff9cc6', anim: 'vinylFall', dur: 6.5 + (i % 3), delay };
      case 'snow':
        return { x, y, size: 0.022 + (i % 3) * 0.006, shape: 'dot', color: '#eaf8ff', anim: i % 2 ? 'vinylTwinkle' : 'vinylFall', dur: 5 + (i % 3), delay };
      case 'embers':
        return { x, y: Math.min(96, y + 14), size: 0.016 + (i % 3) * 0.006, shape: 'dot', color: i % 2 ? '#ffb15c' : '#ff7a3d', anim: 'vinylRise', dur: 4.5 + (i % 3), delay };
      case 'sparkles':
        return { x, y, size: 0.05 + (i % 2) * 0.02, shape: 'glyph', glyph: '✦', color: i % 3 ? '#fff6dd' : glow, anim: 'vinylTwinkle', dur: 3.2 + (i % 3) * 0.7, delay };
      case 'confetti':
        return { x, y: Math.max(0, y - 18), size: 0.035, shape: 'confetti', color: confetti[i % confetti.length], anim: 'vinylFall', dur: 5.5 + (i % 3), delay };
      case 'bubbles':
        return { x, y: Math.min(96, y + 14), size: 0.03 + (i % 3) * 0.012, shape: 'bubble', color: 'rgba(200,240,255,.85)', anim: 'vinylRise', dur: 6 + (i % 3), delay };
      default:
        return { x, y, size: 0.065, shape: 'glyph', glyph: i % 2 ? '♪' : '♫', color: glow, anim: 'vinylDrift', dur: 5 + (i % 3), delay };
    }
  });
}
