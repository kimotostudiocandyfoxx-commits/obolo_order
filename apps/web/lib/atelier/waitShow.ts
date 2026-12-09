import type { FxSettings } from '@/lib/talk/chatFx';

/**
 * Client 2026-12-09 (the long-magic wait, v2 of R18's clock over the bowl): {bati} keeps you company while a work is
 * being made — several little acts in turn, never the same twice in a row — the camera leans in toward the bowl, a
 * shape of the work shimmers on the water around half time, and each kind of work has its own small touch. Pure (the
 * scene draws it): waitShow.test.ts.
 */

/**
 * {bati}'s acts while waiting: 'cast' (hands raised over the bowl, sparks), 'dance' (the search-magic dance), 'dumbbell'
 * (lifting a pair, comic effort, a sweat drop), and one of the kind's own — 'brush' (painting the air, for art),
 * 'conduct' (a baton and notes, for a song), 'crank' (turning a film camera's handle, for a video)
 */
export type WaitAct = 'cast' | 'dance' | 'dumbbell' | 'brush' | 'conduct' | 'crank';

/** how long each act lasts before the next one comes */
export const WAIT_ACT_MS = 9000;

/** the kind's own act */
export function kindAct(kind: string): WaitAct {
  if (kind === 'song' || kind === 'voice' || kind === 'radio') return 'conduct';
  if (kind === 'video') return 'crank';
  return 'brush';
}

/**
 * the acts {bati} rotates through for a work of `kind`. ひかえめ (either dial) or reduced motion: only the calm casting
 * pose. ギャグ ふつう: no dumbbells (the comic one).
 */
export function waitActs(kind: string, fx: Pick<FxSettings, 'gag' | 'show'>, reduced = false): WaitAct[] {
  if (reduced || fx.show === 'calm' || fx.gag === 'calm') return ['cast'];
  const own = kindAct(kind);
  return fx.gag === 'strong' ? ['cast', own, 'dumbbell', 'dance'] : ['cast', own, 'dance'];
}

/** a small stable number from a string (the work's id: each work keeps its own order of acts) */
export function seedOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * the act at `elapsed` ms into the wait: 'cast' first (the magic is being put into the bowl), then the others in an
 * order fixed by `seed`, round and round — never the same act twice in a row, also where one round meets the next
 */
export function actAt(acts: WaitAct[], elapsed: number, seed: number, every = WAIT_ACT_MS): WaitAct {
  if (acts.length <= 1) return acts[0] ?? 'cast';
  const step = Math.max(0, Math.floor(elapsed / every));
  if (step === 0) return acts[0];
  const rest = acts.slice(1);
  // the rest in a shuffled order (Fisher–Yates on the seed)
  const order = [...rest];
  let s = seed || 1;
  for (let i = order.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const j = s % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  // every round: cast, then the rest, turned by one more each round (so the rounds differ); cast between rounds keeps
  // any two neighbours different
  const len = order.length + 1;
  const r = Math.floor(step / len);
  const k = step % len;
  if (k === 0) return acts[0];
  return order[(k - 1 + r) % order.length];
}

/**
 * the shape of the work on the water (0 = none, 1 = clear): it starts to shimmer a little before half time and is clear
 * by about two thirds; gone again while the clock bursts (the work itself rises then)
 */
export function previewStrength(fill: number): number {
  const a = 0.4;
  const b = 0.66;
  if (fill <= a) return 0;
  if (fill >= b) return 1;
  const t = (fill - a) / (b - a);
  return +(t * t * (3 - 2 * t)).toFixed(3);
}

/**
 * how far the camera leans in toward the bowl while a work is waited for (the place grows around the bowl; the talk and
 * the figures stay): more on a tall phone, little on a wide screen (the bowl is already big there), none with reduced
 * motion
 */
export function waitPush(w: number, h: number, reduced = false): number {
  if (reduced || w <= 0 || h <= 0) return 1;
  const tall = h / w;
  if (tall >= 1.6) return 1.16;
  if (tall >= 1.2) return 1.12;
  return 1.06;
}

/**
 * the clock's size (px) over the bowl: about as wide as the bowl again, nearer and larger than R18's (client
 * 2026-12-09: 「時計を大きく」), within the sky between the talk and the bowl's rim
 */
export function clockSize(bowlW: number, room: number, w: number): number {
  const cap = w >= 700 ? 380 : 330;
  return Math.round(Math.max(130, Math.min(cap, bowlW * 1.1, room - 24)));
}

/** what a work of this kind is called in the done notice (「曲ができたよ」) */
export const KIND_WORD: Record<string, string> = { art: '絵', song: '曲', video: '動画', voice: '声', radio: 'ラジオ', game: 'ゲーム', novel: '小説', look: '着がえ', demo: '作品' };
export const kindWord = (kind: string) => KIND_WORD[kind] ?? '作品';

/** the per-kind touch on the water and the rings */
export type KindTouch = 'ink' | 'notes' | 'film' | 'none';
export function kindTouch(kind: string): KindTouch {
  if (kind === 'art' || kind === 'look') return 'ink';
  if (kind === 'song' || kind === 'voice' || kind === 'radio') return 'notes';
  if (kind === 'video') return 'film';
  return 'none';
}
