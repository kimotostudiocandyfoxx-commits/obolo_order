import type { HomeWork } from '@obolo/shared';
import type { HomePerson } from '@/lib/planetTemplate/people';

/** the trip labs' sample makers (synthetic names, the cast's ムーフォー, the app's own clips) */
const CAST = ['kimorin', 'mikie', 'croco', 'freezy', 'kaiser', 'hatg', 'hipokin', 'ebi', 'gari', 'brother', 'bossg', 'kani'];
const NAMES = ['そら', 'ミナト', 'ゆずは', 'レン', 'こはる', 'カイ', 'ひなた', 'ルイ', 'あおい', 'ジン', 'つむぎ', 'リク'];
const TITLES = ['夜の峡谷をぬけて', '赤い砂の約束', '雲の上の映画館', 'ネオンと夕焼け', '最後のフィルム', 'ムーフォー日和', '星の通り道', 'さよならの台地', '光の柱', '火星の朝ごはん', '風の地図', 'はじめての上映会'];
const CLIPS = ['/planets/mars-trip/loop-canyon.mp4', '/planets/mars-film/drive-loop.mp4', '/planets/mars-film/loop-mid.mp4', '/planets/mars-film/loop-high.mp4'];
const THUMBS = ['/planets/mars-film/drive-key.webp', '/planets/mars-film/loop-low.webp', '/planets/mars-film/loop-mid.webp', '/planets/mars-film/loop-high.webp', '/planets/mars-show/card-drive.webp', '/planets/mars-show/card-chase.webp'];

export const PEOPLE: HomePerson[] = CAST.map((c, i) => {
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

