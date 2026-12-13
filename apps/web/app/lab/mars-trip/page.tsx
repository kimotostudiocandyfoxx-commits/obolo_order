'use client';

import type { HomeWork } from '@obolo/shared';
import { MarsShow } from '@/components/player/MarsShow';
import type { HomePerson } from '@/lib/planetTemplate/people';

/**
 * client 2026-12-13 — the Mars 旅 alone, for checks and recordings (no one signed in: the server has no strangers for this
 * browser, so the trip falls back to these sample makers — synthetic names, the cast's ムーフォー, the app's own clips).
 * /lab/mars-trip?marsfilm=1
 */
const CAST = ['kimorin', 'mikie', 'croco', 'freezy', 'kaiser', 'hatg', 'hipokin', 'ebi', 'gari', 'brother', 'bossg', 'kani'];
const NAMES = ['そら', 'ミナト', 'ゆずは', 'レン', 'こはる', 'カイ', 'ひなた', 'ルイ', 'あおい', 'ジン', 'つむぎ', 'リク'];
const TITLES = ['夜の峡谷をぬけて', '赤い砂の約束', '雲の上の映画館', 'ネオンと夕焼け', '最後のフィルム', 'ムーフォー日和', '星の通り道', 'さよならの台地', '光の柱', '火星の朝ごはん', '風の地図', 'はじめての上映会'];
const CLIPS = ['/ac/motion/mars-1.mp4', '/planets/mars-film/drive-loop.mp4', '/planets/mars-film/loop-mid.mp4', '/planets/mars-film/loop-high.mp4'];
const THUMBS = ['/planets/mars-film/drive-key.webp', '/planets/mars-film/loop-low.webp', '/planets/mars-film/loop-mid.webp', '/planets/mars-film/loop-high.webp', '/planets/mars-show/card-drive.webp', '/planets/mars-show/card-chase.webp'];

const PEOPLE: HomePerson[] = CAST.map((c, i) => {
  const works: HomeWork[] = [0, 1, 2].map((k) => {
    const n = i * 3 + k;
    return {
      id: `lab-trip-${n}`,
      kind: 'planet_post',
      author: { id: `lab-${c}`, name: NAMES[i], rider: { colour: 'red', url: `/planets/mars-rider/cast-${c}.webp` } },
      rel: 'stranger',
      text: '',
      title: TITLES[(i + k * 5) % TITLES.length],
      url: CLIPS[n % CLIPS.length],
      thumbUrl: THUMBS[n % THUMBS.length],
      flownAt: new Date(Date.UTC(2026, 11, 13, 0, n)).toISOString(),
    };
  });
  return { id: `lab-${c}`, name: NAMES[i], rel: 'stranger', figure: null, sprite: '', face: null, works };
});

export default function Page() {
  return <MarsShow people={PEOPLE} own={null} onClose={() => {}} auto="play" />;
}
