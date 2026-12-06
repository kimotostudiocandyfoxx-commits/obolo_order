/**
 * Client 2026-12-06 (step 2: every planet as good as Mars): the shared "stage" every planet's place is built from — the
 * warp in from the tapped figure, the fullscreen layer, the end card, the never-black idle screen, the next item loading
 * early, the place's own air. Mars made them first (the theater); this is each planet's look and words for them, so a
 * planet only says WHICH, never re-builds HOW. The parts are components/player/stage/.
 */

export type StagePlanet = 'mars' | 'venus' | 'neptune' | 'pluto' | 'jupiter' | 'uranus' | 'saturn' | 'mercury';

/** what the warp dives into: Mars's glowing disc, Venus's cloud dome, Neptune's bubble, Pluto's tower door, … */
export type WarpShape = 'disc' | 'dome' | 'bubble' | 'door' | 'record' | 'tree' | 'shop';
/** what drifts in the idle screen's light */
export type Motes = 'dust' | 'sparkle' | 'bubbles' | 'snow' | 'petals' | 'notes';
/** the place's air (lib/planetTemplate/sfx.ts placeAmbience) */
export type AmbienceKind = 'theater' | 'radio' | 'arcade' | 'library' | 'gallery' | 'shop' | 'record' | 'harbour';

export interface StageLook {
  shape: WarpShape;
  motes: Motes;
  ambience: AmbienceKind;
  /** the room's word (the end card's 〔この人の〇〇へ〕) */
  room: string;
  /** the end card's 〔次の…〕 */
  next: string;
  /** the idle screen's marquee and line: something in front / nothing yet */
  kicker: string;
  soon: string;
  emptyKicker: string;
  emptySoon: string;
}

export const STAGE: Record<StagePlanet, StageLook> = {
  mars: { shape: 'disc', motes: 'dust', ambience: 'theater', room: 'シアター', next: '次の作品', kicker: 'NOW SHOWING', soon: 'まもなく上映', emptyKicker: 'COMING SOON', emptySoon: '次の作品をおたのしみに' },
  venus: { shape: 'dome', motes: 'sparkle', ambience: 'radio', room: 'ラジオ局', next: '次の番組', kicker: 'ON AIR', soon: 'まもなく放送', emptyKicker: 'OFF AIR', emptySoon: '次の番組をおたのしみに' },
  neptune: { shape: 'bubble', motes: 'bubbles', ambience: 'arcade', room: 'ゲームセンター', next: '次のゲーム', kicker: 'PRESS START', soon: 'まもなくスタート', emptyKicker: 'COMING SOON', emptySoon: '次のゲームをおたのしみに' },
  pluto: { shape: 'door', motes: 'snow', ambience: 'library', room: '図書館', next: '次の本', kicker: 'NOW READING', soon: 'まもなくひらく', emptyKicker: 'COMING SOON', emptySoon: '次の本をおたのしみに' },
  jupiter: { shape: 'tree', motes: 'petals', ambience: 'gallery', room: 'アトリエ', next: '次の作品', kicker: 'ON VIEW', soon: 'まもなく展示', emptyKicker: 'COMING SOON', emptySoon: '次の作品をおたのしみに' },
  uranus: { shape: 'shop', motes: 'sparkle', ambience: 'shop', room: 'ショップ', next: '次のグッズ', kicker: 'NEW ARRIVAL', soon: 'まもなく入荷', emptyKicker: 'COMING SOON', emptySoon: '次のグッズをおたのしみに' },
  saturn: { shape: 'record', motes: 'notes', ambience: 'record', room: 'マイレコード', next: '次の曲', kicker: 'NOW SPINNING', soon: 'まもなく再生', emptyKicker: 'COMING SOON', emptySoon: '次の曲をおたのしみに' },
  mercury: { shape: 'record', motes: 'notes', ambience: 'harbour', room: 'アイランド', next: '次の曲', kicker: 'NOW PLAYING', soon: 'まもなく再生', emptyKicker: 'COMING SOON', emptySoon: '次の曲をおたのしみに' },
};

/** the end card's 〔この人の〇〇へ〕 (Saturn's room is already "マイレコード": 〔この人のレコードへ〕) */
export const visitLabel = (p: StagePlanet) => `この人の${STAGE[p].room.replace(/^マイ/, '')}へ`;

/** the end card waits this long before the next plays by itself */
export const END_NEXT_MS = 5000;
/** a tap on a fullscreen item shows the thin controls for this long */
export const CHROME_MS = 3000;
/** the warp in: the first time, and once it has been seen */
export const WARP_FIRST_MS = 950;
export const WARP_AGAIN_MS = 600;
/** the warp back out */
export const WARP_LEAVE_MS = 560;

/**
 * Off-ratio media in a fullscreen box: the size the media is drawn at (contain) and whether a blurred copy should fill
 * the bars (any bar wider than 2% of the box).
 */
export function fitMedia(boxW: number, boxH: number, mediaW: number, mediaH: number): { w: number; h: number; fill: boolean } {
  if (boxW <= 0 || boxH <= 0 || mediaW <= 0 || mediaH <= 0) return { w: boxW, h: boxH, fill: false };
  const k = Math.min(boxW / mediaW, boxH / mediaH);
  const w = mediaW * k;
  const h = mediaH * k;
  return { w, h, fill: boxW - w > boxW * 0.02 || boxH - h > boxH * 0.02 };
}

/** where the warp's light ends (the middle, a little low) and how far the picture travels to it */
export function warpPath(from: { x: number; y: number; w: number; h: number } | null, anchor: number, w: number, h: number) {
  const f = from ?? { x: w / 2 - 80, y: h * 0.62, w: 160, h: 240 };
  const ax = f.x + f.w / 2;
  const ay = f.y + f.h * anchor;
  return { f, cx: w / 2, cy: h * 0.55, dx: w / 2 - ax, dy: h * 0.55 - ay, light: Math.hypot(w, h) * 2.2, ring: Math.min(w, h) };
}
