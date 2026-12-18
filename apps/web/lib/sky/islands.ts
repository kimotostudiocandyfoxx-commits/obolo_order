/**
 * Sky exploration ('新しい推しを探す旅', design/spec/sky-explore.md), phase 1: the fixed sky layout and the islands' data.
 * Pure data, no three.js (tested in islands.test.ts).
 * Sky coordinates: x east, z south (the camera never turns, north is up on the screen), home garden at the origin.
 */

/** one of the 8 sub-concept trees round an island's big tree */
export type SubTree = {
  id: string;
  /** the word on its uchiwa (2-5 characters) */
  word: string;
  /** tags / words that send a post to this tree (besides its id and word) */
  keys: string[];
  /** crown colour */
  crown: string;
};
export type Island = {
  /** = a category id of lib/trip3d/categoryTrees (ramen, kpop, game, cat) */
  id: string;
  /** the word on the big tree's uchiwa */
  word: string;
  /** big tree crown colour, the sky card / map pin accent */
  crown: string;
  accent: string;
  /** sky position (units) and radius of the floating island (its grass top) */
  x: number;
  z: number;
  r: number;
  /** a short line for the map / preview card */
  line: string;
  subs: SubTree[];
};

/** the player's cruising speed in the sky (units/s); the layout keeps every island 8-15 s of flight from home */
export const SKY_SPEED = 24;
/** the home garden as seen from the sky (an island at the origin) */
export const HOME_ISLAND = { id: 'home', word: 'マイホーム', x: 0, z: 0, r: 26 };
/** the sky's soft edge: flying further out is gently pushed back */
export const SKY_EDGE = 540;

const S = (id: string, word: string, crown: string, ...keys: string[]): SubTree => ({ id, word, crown, keys });

/** the four seeded islands of phase 1: an inner ring (north, east) and an outer ring (west, south-east) */
export const ISLANDS: Island[] = [
  {
    id: 'ramen', word: 'ラーメン', crown: '#f6b14a', accent: '#e9763a', x: -40, z: -258, r: 30, line: 'ラーメン好きが集まる島',
    subs: [
      S('tonkotsu', 'とんこつ', '#f3c36b', '豚骨', 'とんこつ', '博多'),
      S('iekei', '家系', '#e9915a', 'いえけい', '家系ラーメン', 'ほうれん草'),
      S('tsukemen', 'つけ麺', '#f2d45a', 'つけめん', 'つけ'),
      S('miso', '味噌', '#d9a05a', 'みそ', '味噌ラーメン', '札幌'),
      S('jiro', '二郎系', '#c98b55', '二郎', 'じろう', 'マシマシ'),
      S('gekikara', '激辛', '#ef6f5a', 'からい', '辛い', '激辛'),
      S('yatai', '屋台', '#f5a07c', 'やたい', '夜鳴き'),
      S('otoriyose', 'お取り寄せ', '#f7c98a', '通販', 'おとりよせ', 'お取り寄せ'),
    ],
  },
  {
    id: 'kpop', word: 'Kポップ', crown: '#e08ad0', accent: '#c25fb6', x: 262, z: -50, r: 30, line: 'Kポップ好きが集まる島',
    subs: [
      S('dance', 'ダンス', '#f39ab4', '踊ってみた', 'ダンス', 'カバーダンス'),
      S('vocal', 'ボーカル', '#e0a2f2', '歌ってみた', '歌', 'ボーカル'),
      S('live', 'ライブ', '#b9a4f4', 'コンサート', 'ライブ', '参戦'),
      S('mv', 'MV', '#f79fbd', 'ミュージックビデオ', 'MV', '新曲'),
      S('fanart', 'ファンアート', '#f6b0d8', 'イラスト', 'ファンアート', '絵'),
      S('goods', '推しグッズ', '#d98ee6', 'グッズ', 'トレカ', 'うちわ'),
      S('korean', '韓国語', '#a8b4f4', 'ハングル', '韓国語', '勉強'),
      S('cosme', 'コスメ', '#f7a9c0', 'メイク', 'コスメ', '韓国コスメ'),
    ],
  },
  {
    id: 'game', word: 'ゲーム', crown: '#79d6b4', accent: '#3aa89a', x: -370, z: -130, r: 30, line: 'ゲーム好きが集まる島',
    subs: [
      S('rpg', 'RPG', '#8cc4f4', 'ロールプレイング', 'RPG', '冒険'),
      S('versus', '対戦', '#6fcf9a', '対戦', 'ランクマ', '格ゲー'),
      S('puzzle', 'パズル', '#9fd456', 'パズル', '落ちもの'),
      S('retro', 'レトロ', '#79d6b4', 'レトロゲーム', 'ファミコン', 'レトロ'),
      S('jikkyo', '実況', '#5fb0d8', 'ゲーム実況', '配信', '実況'),
      S('dotart', 'ドット絵', '#a8e0c0', 'ドット', 'ピクセル', 'ドット絵'),
      S('boardgame', 'ボドゲ', '#c8e070', 'ボードゲーム', 'カードゲーム', 'ボドゲ'),
      S('soundtrack', 'サントラ', '#8fd9c2', 'ゲーム音楽', 'BGM', 'サントラ'),
    ],
  },
  {
    id: 'cat', word: 'ねこ', crown: '#f2d45a', accent: '#d9a43a', x: 200, z: 320, r: 30, line: 'ねこ好きが集まる島',
    subs: [
      S('kitten', '子ねこ', '#ffe08a', 'こねこ', '子猫', '子ねこ'),
      S('mike', '三毛', '#f5b95a', '三毛猫', 'みけ', '三毛'),
      S('kuro', '黒ねこ', '#b9a4f4', '黒猫', 'くろねこ', '黒ねこ'),
      S('hirune', 'おひるね', '#c8f0e0', '寝顔', 'ねむる', 'ひるね', 'おひるね'),
      S('nikukyu', '肉球', '#f7a9c0', 'にくきゅう', '肉球', 'あし'),
      S('neko-meshi', 'ねこ飯', '#f7b57c', 'ごはん', 'おやつ', 'ねこ飯'),
      S('hogo', '保護ねこ', '#8fd9c2', '保護猫', '里親', '保護ねこ'),
      S('nekoe', 'ねこ絵', '#f39ab4', '猫の絵', 'イラスト', 'ねこ絵'),
    ],
  },
];
export const ISLAND_BY_ID = new Map(ISLANDS.map((i) => [i.id, i] as const));

/** seconds of flight from home to an island at cruising speed (to its rim) */
export const flightSeconds = (i: { x: number; z: number; r: number }, speed = SKY_SPEED) => Math.max(0, Math.hypot(i.x, i.z) - i.r - HOME_ISLAND.r) / speed;

/** compass bearing of a sky point from another (deg, 0 = north, 90 = east) */
export function bearingDeg(fromX: number, fromZ: number, toX: number, toZ: number): number {
  const a = (Math.atan2(toX - fromX, -(toZ - fromZ)) * 180) / Math.PI;
  return (a + 360) % 360;
}
/** 北 / 北東 / 東 … for a bearing */
export function compassWord(deg: number): string {
  const W = ['北', '北東', '東', '南東', '南', '南西', '西', '北西'];
  return W[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

/** the island (or home) the point is over: within its radius + margin; nearest wins */
export function islandUnder(x: number, z: number, margin = 6): string | null {
  let best: string | null = null, bd = 1e9;
  for (const i of [...ISLANDS, HOME_ISLAND]) {
    const d = Math.hypot(x - i.x, z - i.z);
    if (d < i.r + margin && d < bd) (bd = d), (best = i.id);
  }
  return best;
}
