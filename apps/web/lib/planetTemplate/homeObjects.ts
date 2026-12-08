import type { HomePlanet } from '@obolo/shared';
import { clamp } from './layout';
import { harbourBox, HARBOUR_MAX } from './mercury';
import { marsSpotBox, MARS_SPOTS } from './marsSky';
import { figScale, ROW_SPOTS, ROW_SPOTS_LAND, rowBox } from './rows';
import { batiBox, BOTTOM_SAFE_PX, TOP_BAR_PX, uiScale } from './viewport';
import BOXES from '../../public/planets/home-objects/boxes.json';
import { setLayout, setObjectArt, setObjectBox } from './homeSet';

/**
 * Client 2026-12-08 (ホームの設計): every planet's home has the same three things, so nobody reads a button —
 *   「全惑星ホームの背景画像に手前の左側にその星に見合った椅子やソファーなどを用意し、そこをタップしたら…手放しで見るだけで
 *   遊べるやつが始まる。左奥側に各星の乗り物を用意する…旅に出る…動かして遊ぶモードに突入する。そして右奥にプロフィール的な
 *   ものを置く。」 Uranus: no vehicle — the one planet where you walk; a bunch of balloons you take for a walk.
 *
 *   seat  front left  → the planet's 見て楽しむ (hands-free)
 *   ride  back left   → its 動かして遊ぶ (you get on and go)
 *   mine  back right  → your own place (マイ〇〇)
 *
 * The pictures are cut-outs (public/planets/home-objects/<planet>-<kind>.webp, trimmed: the bottom of the picture is
 * where it stands). Where each stands is in fractions of the screen per shape (upright / sideways), its height in figure
 * units (× 104 px × figScale, so it grows with the screen as the residents do); the residents' layouts keep clear of them
 * (rows.ts, marsSky.ts, mercury.ts, saturn.ts — homeObjects.test.ts checks every screen).
 */
export type HomeObjectKind = 'seat' | 'ride' | 'mine';
export const HOME_OBJECT_KINDS: readonly HomeObjectKind[] = ['seat', 'ride', 'mine'];

/** where one stands: its centre across and its feet (fractions of the screen), its height (figure units) */
export interface ObjectPlace {
  x: number;
  feet: number;
  size: number;
  /** drawn mirrored (it faces the other way) */
  flip?: boolean;
  /** it floats in the sky: a soft glowing pad under it (as the Mars riders' discs) so it reads as standing on something */
  pad?: boolean;
}
type Places = Record<HomeObjectKind, ObjectPlace>;

/** upright: the seat low on the left, the two far things high on the sides, between the top bar and the far row */
const PORTRAIT: Places = {
  seat: { x: 0.24, feet: 0.985, size: 2.0 },
  ride: { x: 0.22, feet: 0.355, size: 1.55 },
  mine: { x: 0.79, feet: 0.355, size: 1.5, flip: true },
};
/** sideways: a strip down each side (the residents keep to the middle 60 %) — the far things high, the seat at the bottom */
const LANDSCAPE: Places = {
  seat: { x: 0.12, feet: 0.985, size: 1.9 },
  ride: { x: 0.125, feet: 0.56, size: 1.6 },
  mine: { x: 0.875, feet: 0.56, size: 1.6, flip: true },
};

/** each planet's own touches over the shared places (by eye on each home: where its ground is, what its picture holds) */
type Touch = Partial<Record<HomeObjectKind, Partial<ObjectPlace>>>;
const OWN: Partial<Record<HomePlanet, { portrait?: Touch; landscape?: Touch }>> = {
  // the throne is tall and narrow: a little bigger so it reads as the front thing
  jupiter: { portrait: { seat: { size: 2.3 } }, landscape: { seat: { size: 1.45 } } },
  // the boat and the island float on the sea just under the far shore (not in the sky over the castles)
  mercury: { portrait: { ride: { feet: 0.47, size: 1.3 }, mine: { feet: 0.47, size: 1.4 } } },
  // the UFO and the booth hover on glowing pads like the riders, in the two top corners (the far riders between them)
  mars: { portrait: { ride: { x: 0.17, feet: 0.27, size: 1.05, pad: true }, mine: { x: 0.85, feet: 0.27, size: 1.2, pad: true } }, landscape: { ride: { x: 0.105, feet: 0.5, pad: true }, mine: { x: 0.9, pad: true } } },
  // the radio station a little higher, clear of the painted glass dome
  venus: { portrait: { mine: { feet: 0.29 } } },
  // the library door off the dark tower (dark wood on dark stone vanished), at the right edge
  pluto: { portrait: { mine: { x: 0.92, feet: 0.3, pad: true } }, landscape: { mine: { pad: true } } },
  uranus: { portrait: { mine: { pad: true } }, landscape: { mine: { pad: true } } },
};

export function objectPlace(planet: HomePlanet, kind: HomeObjectKind, W: number, H: number): ObjectPlace {
  const land = W > H;
  const base = (land ? LANDSCAPE : PORTRAIT)[kind];
  const own = OWN[planet]?.[land ? 'landscape' : 'portrait']?.[kind];
  return own ? { ...base, ...own } : base;
}

/** the cut-out's width / height (boxes.json, written by scripts/home-objects/export.py) */
export function objectAspect(planet: HomePlanet, kind: HomeObjectKind): number {
  const b = (BOXES as Record<string, { w: number; h: number } | undefined>)[`${planet}-${kind}`];
  return b ? b.w / b.h : 1;
}

/** the thing's picture: on a home repainted as a stage set (homeSet.ts) its cut-out of that painting, else the separate cut-out */
export const objectArt = (planet: HomePlanet, kind: HomeObjectKind, W?: number, H?: number) => {
  const lay = W && H ? setLayout(planet, W, H) : null;
  return lay ? setObjectArt(planet, lay, kind) : `/planets/home-objects/${planet}-${kind}.webp`;
};

type Box = { l: number; r: number; t: number; b: number };
/** the drifting homes (rows.ts) */
const DRIFT: readonly HomePlanet[] = ['jupiter', 'venus', 'neptune', 'pluto', 'uranus'];
/** where the residents of a home are on a W×H screen (px): each one's picture and its name (Saturn's kororins hop on the
 * record, never down at the seat or up in the sky: none) */
export function residentBoxes(planet: HomePlanet, W: number, H: number): Box[] {
  if (DRIFT.includes(planet)) {
    const n = (W > H ? ROW_SPOTS_LAND : ROW_SPOTS).length;
    return Array.from({ length: n }, (_, i) => rowBox(i, W, H)).flatMap((b) => [{ l: b.l, r: b.r, t: b.t, b: b.b }, b.name]);
  }
  if (planet === 'mars')
    return Array.from({ length: MARS_SPOTS.length }, (_, i) => marsSpotBox(i, W, H)).flatMap((b) => [
      { l: b.l * W, r: b.r * W, t: b.t * H, b: b.b * H },
      { l: b.name.l * W, r: b.name.r * W, t: b.name.t * H, b: b.name.b * H },
    ]);
  if (planet === 'mercury') return Array.from({ length: HARBOUR_MAX }, (_, i) => harbourBox(i, W, H));
  return [];
}

/** the air kept between a thing and a resident, the {bati} button or another thing (px) */
const GAP = 4;
const cache = new Map<string, ObjectBoxOut>();
interface ObjectBoxOut { l: number; r: number; t: number; b: number; w: number; h: number; cx: number; feet: number; flip: boolean; pad: boolean; /** painted into the home (homeSet.ts): exactly where it was painted */ set?: boolean }

/**
 * a thing's box on a W×H screen (px): where its planet puts it, clear of the top bar and the bottom, never off the
 * sides — and drawn a little smaller (down to 55 %, about its feet) where it would touch a resident, the {bati} button or
 * one of the other two, so on every screen shape the residents stay as they are and nothing covers anything
 */
export function objectBox(planet: HomePlanet, kind: HomeObjectKind, W: number, H: number): ObjectBoxOut {
  const key = `${planet}-${kind}-${W}x${H}`;
  const hit = cache.get(key);
  if (hit) return hit;
  // a home repainted as a stage set: the thing stands where it was painted (the residents' middle was left open for them)
  const lay = setLayout(planet, W, H);
  if (lay) {
    const box = { ...setObjectBox(planet, lay, kind, W, H), flip: false, pad: false, set: true };
    cache.set(key, box);
    return box;
  }
  const p = objectPlace(planet, kind, W, H);
  const k = figScale(W, H);
  const top0 = TOP_BAR_PX * uiScale(W, H) + 4;
  const feet = Math.max(top0 + 44, Math.min(p.feet * H, H - BOTTOM_SAFE_PX * 0.4));
  const aspect = objectAspect(planet, kind);
  const pad = 4;
  // never wider than its side allows: sideways the things keep to the strips down the sides; upright the seat may take
  // the left half of the bottom, the far things a little less
  const maxW = W > H ? 2 * Math.min(p.x, 1 - p.x) * W - 2 * pad + (kind === 'seat' ? 0.06 * W : 0) : (kind === 'seat' ? 0.52 : 0.46) * W;
  const h0 = Math.max(44, Math.min(p.size * 104 * k, feet - top0, maxW / aspect));
  const others: Box[] = [
    ...residentBoxes(planet, W, H),
    batiBox(W, H),
    // the things before this one (seat, ride, mine) are already placed
    ...HOME_OBJECT_KINDS.slice(0, HOME_OBJECT_KINDS.indexOf(kind)).map((o) => objectBox(planet, o, W, H)),
  ];
  const at = (h: number, f = feet): ObjectBoxOut => {
    const w = h * aspect;
    // the seat may bleed a little off the left edge (it is the nearest thing, cut by the frame like a set piece)
    const bleed = kind === 'seat' ? w * 0.12 : 0;
    const cx = clamp(p.x * W, w / 2 + pad - bleed, W - w / 2 - pad);
    return { l: cx - w / 2, r: cx + w / 2, t: f - h, b: f, w, h, cx, feet: f, flip: !!p.flip, pad: !!p.pad };
  };
  const clear = (b: Box) => !others.some((o) => boxesMeet(b, o, GAP));
  let box = at(h0);
  for (let h = h0; h >= Math.max(44, h0 * 0.5); h *= 0.96) {
    box = at(h);
    if (clear(box)) break;
    // a far thing on a short screen: it may stand a little higher, above the far residents' heads (never under the bar)
    if (kind !== 'seat') {
      const under = others.filter((o) => boxesMeet(box, o, GAP));
      const f = Math.min(...under.map((o) => o.t)) - GAP - 1;
      const hl = Math.min(h, f - top0);
      if (hl >= 44) {
        const lifted = at(hl, f);
        if (clear(lifted)) {
          box = lifted;
          break;
        }
      }
    }
  }
  if (cache.size > 400) cache.clear();
  cache.set(key, box);
  return box;
}
export type ObjectBox = ObjectBoxOut;

export const boxesMeet = (a: { l: number; r: number; t: number; b: number }, b: { l: number; r: number; t: number; b: number }, gap = 0) =>
  a.l < b.r + gap && b.l < a.r + gap && a.t < b.b + gap && b.t < a.b + gap;

/** what a tap on each does */
export type ObjectAction = { kind: 'show'; mode: 'watch' | 'play' } | { kind: 'own' };
export const objectAction = (kind: HomeObjectKind): ObjectAction =>
  kind === 'seat' ? { kind: 'show', mode: 'watch' } : kind === 'ride' ? { kind: 'show', mode: 'play' } : { kind: 'own' };

/** the thing's name (read out, and shown for a moment on a long press) */
export const OBJECT_NAME: Record<HomePlanet, Record<HomeObjectKind, string>> = {
  saturn: { seat: 'DJソファ', ride: 'レコードカート', mine: 'マイレコード' },
  jupiter: { seat: 'パーティーの王座', ride: 'プロペラ機', mine: 'マイアトリエ' },
  mercury: { seat: 'ビーチチェア', ride: 'ランタンの小舟', mine: 'マイアイランド' },
  mars: { seat: 'シアターシート', ride: 'UFO', mine: 'マイシアター' },
  venus: { seat: 'ラジオのいす', ride: '雲のサーフボード', mine: 'マイラジオ局' },
  neptune: { seat: '貝がらのいす', ride: '潜水艦', mine: 'マイゲームセンター' },
  pluto: { seat: '暖炉のいす', ride: '木のそり', mine: 'マイ図書館' },
  uranus: { seat: 'ランウェイのいす', ride: 'ふうせん', mine: 'マイショップ' },
};
/** what each starts (the long press shows it under the name) */
export const OBJECT_WHAT: Record<HomePlanet, Record<'seat' | 'ride', string>> = {
  saturn: { seat: 'サイファー', ride: 'レース' },
  jupiter: { seat: 'パーティー', ride: '森の旅' },
  mercury: { seat: '船のパレード', ride: '島めぐり' },
  mars: { seat: '空のドライブインシアター', ride: 'UFOチェイス' },
  venus: { seat: 'ダイヤルを回す', ride: '雲のサーフィン' },
  neptune: { seat: '深海の水族館', ride: '潜水艦ダイブ' },
  pluto: { seat: '本の流れ星', ride: '雪原のそり' },
  uranus: { seat: 'ランウェイ', ride: '風船さんぽ' },
};

/** the one-time tour's three lines (plain words, one per thing) */
export function introLine(planet: HomePlanet, kind: HomeObjectKind): string {
  if (kind === 'seat') return 'すわると、ショーがはじまるよ';
  if (kind === 'ride') return planet === 'uranus' ? 'ふうせんを持って、さんぽに出かけよう' : 'のると、旅に出られるよ';
  return `ここは、あなたの${OBJECT_NAME[planet].mine}`;
}

/** the tour is shown once on this device (and again from 〔？〕) */
export const INTRO_KEY = 'obolo.homeObjects.intro.v1';
export function introSeen(store: Pick<Storage, 'getItem'> | null = safeStore()): boolean {
  try {
    return store?.getItem(INTRO_KEY) === '1';
  } catch {
    return true;
  }
}
export function markIntroSeen(store: Pick<Storage, 'setItem'> | null = safeStore()): void {
  try {
    store?.setItem(INTRO_KEY, '1');
  } catch {
    /* private window: shown again next time, which is fine */
  }
}
function safeStore(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** how long a long press is (ms) before the name shows */
export const LONG_PRESS_MS = 420;
/** the tap's little scene before the show starts (ms): you pop onto the seat / hop in and it leaves */
export const SIT_MS = 760;
export const DEPART_MS = 900;
