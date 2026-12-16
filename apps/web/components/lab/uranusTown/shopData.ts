import type { GoodsKind } from '@obolo/shared';

const BASE_ = '/lab/uranus-town';
export const BASE = BASE_;
export const SLOT_W = 220;
export const SLOT_H = 440;

export type Item = { id: string; title: string; kind: GoodsKind; art: string };
export type Shop = { id: string; name: string; maker: string; keeper: string; items: Item[] };

const art = (c: string) => `/planets/cast/${c}/art.webp`;
export const SHOPS: Shop[] = [
  { id: 's1', name: 'みおのアトリエ', maker: 'みお', keeper: '/ac/sample/uranus/p1.webp', items: [
    { id: 'a1', title: '夕やけのトート', kind: 'トート', art: art('mikie') },
    { id: 'a2', title: 'ほしぞらTシャツ', kind: 'Tシャツ', art: art('sister') },
    { id: 'a3', title: 'ねこの缶バッジ', kind: '缶バッジ', art: art('hipokin') },
    { id: 'a4', title: 'くじらのマグ', kind: 'マグカップ', art: art('kani') },
    { id: 'a5', title: 'ゆめのステッカー', kind: 'ステッカー', art: art('uni') },
    { id: 'a6', title: 'ちいさなアクスタ', kind: 'アクスタ', art: art('gari') },
    { id: 'a7', title: '月のトート', kind: 'トート', art: art('brother') },
    { id: 'a8', title: '雲のマグ', kind: 'マグカップ', art: art('ika') },
  ] },
  { id: 's2', name: 'そうたの雑貨店', maker: 'そうた', keeper: '/ac/sample/uranus/p2.webp', items: [] },
  { id: 's3', name: 'あやのうつわ屋', maker: 'あや', keeper: '/ac/sample/uranus/p3.webp', items: [] },
  { id: 's4', name: 'るいのおもちゃ屋', maker: 'るい', keeper: '/ac/sample/uranus/p4.webp', items: [] },
  { id: 's5', name: 'まゆみのギャラリー', maker: 'まゆみ', keeper: '/ac/sample/uranus/p5.webp', items: [] },
  { id: 's6', name: 'けんとのセレクト', maker: 'けんと', keeper: '/ac/sample/uranus/p6.webp', items: [] },
];
// the other shops show the same template filled with their own works (the prototype reuses the cast's arts)
const CASTS = ['croco', 'ebi', 'freezy', 'hatg', 'kaiser', 'longg', 'monban', 'onimonk', 'sapon', 'shari', 'bossg', 'kimorin'];
const KINDS: GoodsKind[] = ['トート', 'Tシャツ', 'マグカップ', '缶バッジ', 'ステッカー', 'アクスタ'];
SHOPS.slice(1).forEach((s, si) => {
  s.items = Array.from({ length: 8 }, (_, k) => {
    const kind = KINDS[(k + si) % KINDS.length];
    return { id: `${s.id}-${k}`, title: `${s.maker}の${kind}`, kind, art: art(CASTS[(k * 5 + si * 3) % CASTS.length]) };
  });
});

export type Interior = { src: string; aspect: number; slots: { x: number; y: number; w: number }[]; keeper: { x: number; y: number; h: number }; counter?: [number, number, number, number] };
export type Lay = { interior: Interior; [k: string]: unknown };

