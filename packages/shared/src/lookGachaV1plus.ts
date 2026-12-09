import type { GachaArchetype, GachaPlanet } from './lookGacha';
import { GACHA_PLANETS } from './lookGachaData';
import type { LookLean } from './lookGachaV2';
import { GACHA_V1PLUS_MORE } from './lookGachaV1plusMore';

/**
 * Client 2026-12-09 — the own-look planet gacha, generation "v1plus" (LOOK_GEN=v1plus; v2 stays the default until
 * approved). After the v2 / v3 / hood+sunglasses samples the client went back to the v1 line (2026-12-01 archetypes,
 * design/cast/... profile-looks-v1) and asked to make IT great:
 *  - v1's stylish proportions (about 6.5 heads — a face that looks like you looks best on a good figure; NOT 4.5);
 *  - the humour and drama stay ("funny, yet genuinely cool"), but no ダサい clothes: excellent garment design, slightly
 *    over-sized bold fashion silhouettes, rich cel shading;
 *  - the member's colour is an ACCENT only (never an all-red / all-yellow outfit);
 *  - cut-out safe: one solid silhouette — no particles, auras, smoke, splashes, floating things, thin long props;
 *    at most one prop, held close or worn;
 *  - no role names shown (the `ja` here is the internal name of the design; the screen shows `desc`, a funny line).
 * Each planet has 8 designs per style lean (cool = masculine-leaning, cute = feminine-leaning; never shown as a gender),
 * curated from more candidates by painting each on two synthetic sample people (scripts/look-lab/mk-v1plus-queue.ts,
 * design/cast/look-v1plus/). A `mix` pull takes 4 + 4. PILOT: Saturn and Earth only; the other planets keep their v1
 * archetypes (painted with the v1 prompt) until their designs are curated.
 * The costume words live in packages/ai/src/prompts/lookGachaV1plus.ts.
 */

export type V1plusLean = 'cool' | 'cute';
export interface GachaV1plusDesign extends GachaArchetype {
  lean: V1plusLean;
  /** curated in (true) or still a candidate (false: painted for the curation, never pulled) */
  keep: boolean;
}

const d = (planet: string, lean: V1plusLean, slug: string, ja: string, desc: string, keep: boolean, key = 'green', avoidKeys?: string[]): GachaV1plusDesign => ({
  id: `${planet}-p-${lean === 'cool' ? 'm' : 'f'}-${slug}`,
  ja,
  tone: lean,
  desc,
  key,
  ...(avoidKeys ? { avoidKeys } : {}),
  lean,
  keep,
});

/**
 * The candidates, in the order the curation ranked them (the first 8 kept per planet and lean are pulled). Saturn: the
 * club and cypher planet (vinyl, rings, headphones, the dance floor at dawn). Earth: the secret society's gold-and-black
 * temple, where everything begins (rituals, keys, robes — and very ordinary life sneaking in).
 */
const GACHA_V1PLUS_PILOT: readonly GachaV1plusDesign[] = [
  // --- Saturn, cool ---
  d('saturn', 'cool', 'vinylcoat', 'レコード裏地のロングコート', 'コートの裏は、ぜんぶレコードの溝。', true),
  d('saturn', 'cool', 'bigphones', '巨大ヘッドホン', 'ヘッドホンが、頭より大きい。', false),
  d('saturn', 'cool', 'medallion', '土星メダル', '首の土星が、重すぎる。', true),
  d('saturn', 'cool', 'ringfreeze', '土星の輪でフリーズ', '輪っかをつけて、キメポーズ。ちょっと目がまわってる。', true),
  d('saturn', 'cool', 'firsttrain', '始発待ち', '立ったまま、ねてる。', false),
  d('saturn', 'cool', 'maou', '角とロングコート', 'こわい角なのに、年齢確認された。', true),
  d('saturn', 'cool', 'sequin', 'ミラーボールのベスト', '光ってるのは、ベストだけ。顔は真剣。', true),
  d('saturn', 'cool', 'bouncer', '黒スーツとスリッパ', 'こわい顔で、ふわふわスリッパ。', true),
  d('saturn', 'cool', 'producer', 'サンプラーに全集中', 'ボタン1個に、全集中。', false),
  d('saturn', 'cool', 'cassette', '巨大カセット', 'カセットテープが、盾の大きさ。', true),
  d('saturn', 'cool', 'roller', '必死のローラー', 'すべってる顔は、クール。足は、必死。', true),
  d('saturn', 'cool', 'sax', 'ほっぺのサックス', 'ほっぺが、限界までふくらんでる。', false),
  // --- Saturn, cute ---
  d('saturn', 'cute', 'ringphones', '輪っかヘッドホン', 'ヘッドホンにも、土星の輪。', false),
  d('saturn', 'cute', 'penlight', '尊すぎて涙', '推しが尊くて、ペンライトを持ったまま泣いてる。', false, 'magenta', ['green', 'cyan']),
  d('saturn', 'cute', 'bubblegum', 'レコードバッグとガム', 'ガムのふうせんが、レコードくらい大きい。', true, 'cyan', ['magenta']),
  d('saturn', 'cute', 'sequinjacket', 'スパンコールのジャケット', '光ってるのに、すました顔。', false),
  d('saturn', 'cute', 'roller', 'ひざがガクガクのローラー', 'ひざはガクガク、顔は本気。', false),
  d('saturn', 'cute', 'belting', '熱唱', '目をとじて、全力で歌ってる。', true),
  d('saturn', 'cute', 'littledemon', '小さな角のゴシック', '小さな角なのに、学生証を見せてる。', true),
  d('saturn', 'cute', 'ringskirt', '土星の輪のスカート', 'スカートが、土星の輪っか。', true),
  d('saturn', 'cute', 'sleepy', '始発でうとうと', 'マフラーに、ほっぺがうもれてる。', true),
  d('saturn', 'cute', 'cassette', 'カセットのクラッチ', 'カセットテープを、バッグにしちゃった。', true),
  d('saturn', 'cute', 'tambourine', '本気のタンバリン', 'タンバリンだけど、顔はロックスター。', true),
  d('saturn', 'cute', 'keytar', 'ショルダーキーボード', '髪をふりあげて、キメ顔。', true),
  // --- Earth, cool ---
  d('earth', 'cool', 'gatekeeper', '黄金の鍵をさがす', '鍵は、背中にぶら下がってる。', true),
  d('earth', 'cool', 'priest', '金のローブとスリッパ', '金のローブなのに、スリッパと回覧板。', true),
  d('earth', 'cool', 'gamer', '徹夜明けのブランケット', '目のクマが、勲章。', true),
  d('earth', 'cool', 'homebody', 'ポテチと金の鎖', 'ポテチを持って、満ち足りた顔。', false),
  d('earth', 'cool', 'initiate', 'さかさまの規則の本', '規則の本を、さかさまに読んでる。', false),
  d('earth', 'cool', 'pocketwatch', '巨大な懐中時計', '大きな懐中時計を見て、青ざめてる。', true),
  d('earth', 'cool', 'bedhair', '寝ぐせの塔', '寝ぐせが、王冠みたい。', false),
  d('earth', 'cool', 'onigiri', '仮面とおにぎり', '秘密の仮面をずらして、おにぎりをほおばる。', true),
  d('earth', 'cool', 'sunrays', 'まぶしい太陽の襟', '自分の襟がまぶしくて、目を細めてる。', true),
  d('earth', 'cool', 'merchant', '特売帰り', '背中のリュックから、ねぎ。', false, 'magenta', ['green']),
  d('earth', 'cool', 'bonsai', '小さな盆栽', '小さな盆栽に、すごく誇らしげ。', true, 'magenta', ['green']),
  d('earth', 'cool', 'bigkey', '黄金の鍵', '大きな鍵を、バットみたいにかついでる。', true),
  // --- Earth, cute ---
  d('earth', 'cute', 'futoncape', 'ふとんのケープ', 'ふとんをケープにして、まくらを盾に。', true),
  d('earth', 'cute', 'priestess', '金の刺しゅうとスリッパ', 'すごく神秘的なのに、スリッパと回覧板。', true),
  d('earth', 'cute', 'sneeze', 'くしゃみ寸前', '花の冠で、くしゃみ寸前。', true, 'magenta', ['green']),
  d('earth', 'cute', 'gamer', '徹夜明けのマント', 'ブランケットのマントで、徹夜明け。', false),
  d('earth', 'cute', 'merchant', '特売の勝利', 'クーポンを、トロフィーみたいに掲げてる。', true, 'magenta', ['green']),
  d('earth', 'cute', 'initiate', 'さかさまの規則の本', '規則の本が、さかさま。', false),
  d('earth', 'cute', 'crystal', '水晶玉をのぞく', '水晶玉には、何もうつってない。', false),
  d('earth', 'cute', 'books', '本の塔', '本を積みすぎて、あごで押さえてる。', false),
  d('earth', 'cute', 'tea', 'あつすぎるお茶', 'お茶が、あつすぎた。', true),
  d('earth', 'cute', 'bedhair', '寝ぐせのお出かけ', '寝ぐせが、ティアラみたい。', true),
  d('earth', 'cute', 'goldcone', '金箔ソフトクリーム', 'ソフトクリームが、たれそう。', true),
  d('earth', 'cute', 'bigkey', '黄金の鍵', '大きな鍵をかついで、どや顔。', true),
];

/** every candidate: the pilot (Saturn, Earth) and the other seven planets (lookGachaV1plusMore.ts) */
export const GACHA_V1PLUS_DESIGNS: readonly GachaV1plusDesign[] = [...GACHA_V1PLUS_PILOT, ...GACHA_V1PLUS_MORE];

/** the planets that have curated designs (the rest keep their v1 archetypes for now) */
export const GACHA_V1PLUS_READY_PLANETS: readonly string[] = ['saturn', 'earth', 'mercury', 'venus', 'mars', 'jupiter', 'uranus', 'pluto', 'neptune'];

export const gachaV1plusDesign = (id: string): GachaV1plusDesign | undefined => GACHA_V1PLUS_DESIGNS.find((x) => x.id === id);
export const isV1plusArchetype = (id: string): boolean => /-p-[mf]-/.test(id);

/** the kept designs of one planet and lean, in the curation's order */
export function v1plusKept(planet: string, lean: V1plusLean): GachaV1plusDesign[] {
  return GACHA_V1PLUS_DESIGNS.filter((x) => x.id.startsWith(`${planet}-p-`) && x.lean === lean && x.keep);
}

/**
 * a v1plus pull's 8: the kept designs of the planet for the lean (mix: the first 4 of each, interleaved); a planet with
 * no curated designs yet: its v1 archetypes
 */
export function gachaV1plusArchetypesOf(planet: string, lean: LookLean): GachaArchetype[] {
  if (!GACHA_V1PLUS_READY_PLANETS.includes(planet)) {
    const p = GACHA_PLANETS.find((x) => x.id === planet);
    if (!p) throw new Error(`unknown planet ${planet}`);
    return [...p.archetypes];
  }
  const cool = v1plusKept(planet, 'cool').slice(0, 8);
  const cute = v1plusKept(planet, 'cute').slice(0, 8);
  if (lean === 'cool') return cool;
  if (lean === 'cute') return cute;
  const out: GachaArchetype[] = [];
  for (let i = 0; i < 4; i++) out.push(...[cool[i], cute[i]].filter(Boolean));
  return out;
}

/** every v1plus design as planets (gachaArchetype finds them the same way as the other generations) */
export const GACHA_V1PLUS_PLANETS: readonly GachaPlanet[] = GACHA_V1PLUS_READY_PLANETS.map((id) => {
  const p = GACHA_PLANETS.find((x) => x.id === id);
  return { id, ja: p?.ja ?? id, desc: p?.desc ?? '', archetypes: GACHA_V1PLUS_DESIGNS.filter((x) => x.id.startsWith(`${id}-p-`)) };
});
