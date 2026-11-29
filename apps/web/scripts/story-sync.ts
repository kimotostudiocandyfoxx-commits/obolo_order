/**
 * Story sync check (2026-11-21): every character line the app plays (lib/onboarding/dayN.ts) must be the script's
 * line, word for word (public/story/*.json, imported from the story chat's branch). Lists, per day, the script lines
 * the app does not play and the app lines the script does not have.
 *   npx --yes tsx@4.19.2 apps/web/scripts/story-sync.ts   → docs/story-import/sync.md
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { walk, type Scene } from '../lib/story/parse';
// story 2026-11-27 (M-R330): the script is written for the new planet homes — the days checked are the ones played with the
// planets' switch on (STORIES_NEW_HOMES). With the switch off the days 3–7 play their steps of before (not checked here).
import { STORIES_NEW_HOMES as STORIES } from '../lib/onboarding/stories';
import { SCENE_DAY } from '../lib/onboarding/sceneDays';
import { SYS002_ALONE } from '../lib/onboarding/sys002';
import { SYS003 } from '../lib/onboarding/sys003';
import { SYS004 } from '../lib/onboarding/sys004';
import { MVS } from '../lib/onboarding/mv';

const ROOT = resolve(__dirname, '../../..');
const PUB = join(ROOT, 'apps/web/public/story');
const idx = JSON.parse(readFileSync(join(PUB, 'index.json'), 'utf8')) as { parts: string[] };
const scenes: Scene[] = idx.parts.flatMap((p) => JSON.parse(readFileSync(join(PUB, `${p}.json`), 'utf8')) as Scene[]);

type L = { who: string; text: string; scene?: string };
const norm = (t: string) => t.replace(/\s+/g, '').replace(/[／/]/g, '');

/** the planet practices keep their lines in their own beat lists (who: 'kaiser' …): read those too, for their day */
const LESSONS: Record<number, { step: string; file: string }> = {
  3: { step: 'saturn', file: 'components/saturn/SaturnLesson.tsx' },
  4: { step: 'jupiter', file: 'components/jupiter/JupiterLesson.tsx' },
  5: { step: 'mercury', file: 'components/mercury/MercuryLesson.tsx' },
  6: { step: 'mars', file: 'components/mars/MarsLesson.tsx' },
  7: { step: 'venus', file: 'components/venus/VenusLesson.tsx' },
};
const WHO: Record<string, string> = {
  kaiser: '大根カイザー',
  kimorin: 'KIMORIN',
  pinpon: 'うんちピンポンくん',
  bati: 'バティ',
  freezy: 'フリージー',
  hipokin: 'ヒポキン',
  bossg: 'ボスG',
  hatg: 'ハットG',
  longg: 'ロングG',
  brother: 'たこ焼きブラザー',
  sister: 'たこ焼きシスター',
};
function lessonLines(day: number): L[] {
  const l = LESSONS[day];
  // only a practice the day still plays (M-R208: nothing is made on the planets any more, the days 3–7 play none)
  if (!l || !(STORIES[day]?.steps ?? []).some((s) => s.t === l.step)) return [];
  const src = readFileSync(join(ROOT, 'apps/web', l.file), 'utf8');
  const out: L[] = [];
  for (const m of src.matchAll(/who:\s*'(\w+)',\s*text:\s*'((?:[^'\\]|\\.)*)'/g)) {
    const who = WHO[m[1]];
    if (who) out.push({ who, text: m[2].replace(/\\n/g, '\n').replace(/\\'/g, "'") });
  }
  return out;
}

const out: string[] = ['# 台本と画面の台詞の照合', '', `台本：public/story（${idx.parts.join('・')}）／画面：lib/onboarding/dayN.ts・outer.ts と各星の練習（SaturnLesson など）の台詞。8〜10日目（冥王星・海王星・天王星、M-R341）は lib/onboarding/outer.ts、11日目（エクリプス）は day11.ts。3〜7日目は、新しい星の家に切りかえた時の台詞（lib/onboarding/newHomeScenes.ts）と照合する`, ''];
let total = 0;
// SYS-S002's last line (KIMORIN back from his mother) plays on whichever day he appears next (lib/onboarding/kimorinBack.ts)
const ANY_DAY = new Set(['KIMORIN|' + norm('……母に言いましたが、聞く耳を持ちません。調査は、続けます。')]);

/** the `say` steps anywhere in a step list (branches and labels included, and the lines a step keeps for its screen: the look, the atelier) */
function sayLines(steps: unknown): L[] {
  const app: L[] = [];
  const visit = (x: unknown) => {
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) return x.forEach(visit);
    const o = x as Record<string, unknown>;
    if (o.t === 'say' && typeof o.who === 'string' && typeof o.text === 'string') app.push({ who: o.who, text: o.text });
    // an MV (M-R358) plays its sung lines in the song itself (lib/onboarding/mv/<id>.json `sung`)
    if (o.t === 'mv' && typeof o.id === 'string' && o.id in MVS) app.push(...MVS[o.id as keyof typeof MVS].sung);
    Object.values(o).forEach(visit);
  };
  visit(steps);
  return app;
}

/** one section: the script's lines of the scenes `inSection` picks against the app's lines */
function section(title: string, inSection: (id: string) => boolean, app: L[]) {
  const script: L[] = [];
  for (const s of scenes) {
    if (!inSection(s.id)) continue;
    walk(s.lines, (l) => {
      // M-R352/M-R353: the script names {neo}'s Bati {bati} as a speaker too (the app's 'バティ'); 住人の「今、月から飛ばした〜」
      // is a note on which resident lines a 'mine' send leaves out, not a line of its own
      if (l.k === 'say' && l.who !== '住人の') script.push({ who: l.who === '{bati}' ? 'バティ' : l.who, text: l.text, scene: s.id });
    });
  }
  const key = (l: L) => `${l.who}|${norm(l.text)}`;
  const appKeys = new Map<string, number>();
  for (const l of app) appKeys.set(key(l), (appKeys.get(key(l)) ?? 0) + 1);
  const scriptKeys = new Map<string, number>();
  for (const l of script) scriptKeys.set(key(l), (scriptKeys.get(key(l)) ?? 0) + 1);
  const missing = script.filter((l) => !appKeys.has(key(l)) && !ANY_DAY.has(key(l)));
  const extra = app.filter((l) => !scriptKeys.has(key(l)) && !ANY_DAY.has(key(l)));
  total += missing.length + extra.length;
  out.push(`## ${title}：台本 ${script.length}行／画面 ${app.length}行 — 画面にない ${missing.length}・台本にない ${extra.length}`, '');
  if (missing.length) out.push('台本にあって画面にない：', ...missing.map((l) => `- ${l.scene} ${l.who}「${l.text.replace(/\n/g, '／')}」`), '');
  if (extra.length) out.push('画面にあって台本にない：', ...extra.map((l) => `- ${l.who}「${l.text.replace(/\n/g, '／')}」`), '');
}

// M-R341: eleven days — 8 冥王星 (M-PLUTO) · 9 海王星 (M-NEPTUNE) · 10 天王星 (M-URANUS) · 11 the Sun (D08 + M-END); SCENE_DAY
// puts the M- scenes on their days. (The days after joining of the eight-day journey of before, lib/onboarding/after.ts,
// keep the words of before for its accounts and are not checked: the script no longer has them.)
for (let day = 1; day <= 11; day++) {
  section(`${day}日目`, (id) => id !== 'SYS-S002' && SCENE_DAY(id) === day, [...sayLines(STORIES[day]?.steps ?? []), ...lessonLines(day)]);
}
// SYS-S002 (joining early) plays only from the settings, days 4 (after Jupiter) to 7 (M-R274) — lib/onboarding/sys002.ts
section('先にObolo Order（SYS-S002・設定から）', (id) => id === 'SYS-S002', sayLines(SYS002_ALONE));
// SYS-S003 (the grown egg, 88 days on) plays from the Moon whenever the egg is ready — lib/onboarding/sys003.ts
section('たまごが、育った（SYS-S003）', (id) => id === 'SYS-S003', sayLines(SYS003));
// SYS-S004 (an invitation is a gift, M-R355) plays once, the first time the invitation screen is opened — lib/onboarding/sys004.ts
section('招待状を、贈る（SYS-S004）', (id) => id === 'SYS-S004', sayLines(SYS004));
writeFileSync(join(ROOT, 'docs/story-import/sync.md'), out.join('\n') + '\n');
console.log(`sync: ${total} differences → docs/story-import/sync.md`);
