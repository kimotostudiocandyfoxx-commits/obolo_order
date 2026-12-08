/**
 * Client 2026-12-08 (クオリティの提案6「各モードのタイトルロゴ」): every planet's two show modes have a title logo, shown big
 * for about 2 s as the mode starts. The decorative plate is a painted picture (no letters on it — the model's kana is not
 * reliable); the Japanese title is drawn in code over it, so it is always spelled right.
 */
export type ModeKind = 'watch' | 'play';

export interface ModeTitle {
  /** the plate's picture id: logo-<planet>-<mode> (public/planets/mode-logos/<id>.webp) */
  id: string;
  title: string;
  /** a short line under the title */
  sub: string;
}

const T = (planet: string, mode: string, title: string, sub: string): ModeTitle => ({ id: `logo-${planet}-${mode}`, title, sub });

export const MODE_TITLES: Record<string, Record<ModeKind, ModeTitle>> = {
  saturn: { watch: T('saturn', 'cypher', 'サイファー', '見て楽しむ'), play: T('saturn', 'race', 'レコードレース', '動かして遊ぶ') },
  jupiter: { watch: T('jupiter', 'party', 'パーティー', '見て楽しむ'), play: T('jupiter', 'trip', '森の旅', '動かして遊ぶ') },
  mercury: { watch: T('mercury', 'parade', '船のパレード', '見て楽しむ'), play: T('mercury', 'islands', '島めぐり', '動かして遊ぶ') },
  mars: { watch: T('mars', 'drivein', '空のドライブインシアター', '見て楽しむ'), play: T('mars', 'ufo', 'UFOチェイス', '動かして遊ぶ') },
  venus: { watch: T('venus', 'dial', 'ダイヤルを回す', '見て楽しむ'), play: T('venus', 'surf', '雲のサーフィン', '動かして遊ぶ') },
  neptune: { watch: T('neptune', 'aquarium', '深海の水族館', '見て楽しむ'), play: T('neptune', 'dive', '潜水艦ダイブ', '動かして遊ぶ') },
  pluto: { watch: T('pluto', 'meteor', '本の流れ星', '見て楽しむ'), play: T('pluto', 'sled', '雪原のそり', '動かして遊ぶ') },
  uranus: { watch: T('uranus', 'runway', 'ランウェイ', '見て楽しむ'), play: T('uranus', 'walk', '風船さんぽ', '動かして遊ぶ') },
};

export const modeTitleOf = (planet: string, mode: ModeKind): ModeTitle | null => MODE_TITLES[planet]?.[mode] ?? null;

export const modeLogoSrc = (t: ModeTitle) => `/planets/mode-logos/${t.id}.webp`;

/** how long the title stays (ms) — it never blocks a tap */
export const MODE_TITLE_MS = 2200;
