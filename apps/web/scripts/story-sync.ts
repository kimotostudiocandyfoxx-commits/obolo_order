/**
 * Story sync check (2026-11-21): every character line the app plays (lib/onboarding/dayN.ts) must be the script's
 * line, word for word (public/story/*.json, imported from the story chat's branch). Lists, per day, the script lines
 * the app does not play and the app lines the script does not have.
 *   npx --yes tsx@4.19.2 apps/web/scripts/story-sync.ts   → docs/story-import/sync.md
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { walk, type Scene } from '../lib/story/parse';
// story 2026-11-27 (M-R330): the script is written for the new planet homes — the days checked are the ones played with the
// planets' switch on (STORIES_NEW_HOMES). With the switch off the days 3–7 play their steps of before (not checked here).
import { STORIES_NEW_HOMES as STORIES } from '../lib/onboarding/stories';
import { SCENE_DAY } from '../lib/onboarding/sceneDays';
import { SYS004 } from '../lib/onboarding/sys004';
import { MVS } from '../lib/onboarding/mv';
import { FIRST_VISITS } from '../lib/onboarding/firstVisit';
import { HALF_STORIES } from '../lib/onboarding/half';
import { HALF_READY_LINE, HALF_SCENES, SKIPPED_DAYS } from '@obolo/shared';

const ROOT = resolve(__dirname, '../../..');
const PUB = join(ROOT, 'apps/web/public/story');
const idx = JSON.parse(readFileSync(join(PUB, 'index.json'), 'utf8')) as { parts: string[] };
const scenes: Scene[] = idx.parts.flatMap((p) => JSON.parse(readFileSync(join(PUB, `${p}.json`), 'utf8')) as Scene[]);

type L = { who: string; text: string; scene?: string };
const norm = (t: string) => t.replace(/\s+/g, '').replace(/[／/]/g, '');

/** the planet practices keep their lines in their own beat lists (who: 'kaiser' …): read those too, for their day */
const LESSONS: Record<number, { step: string; file: string }> = {
  3: { step: 'saturn', file: 'components/saturn/SaturnLesson.tsx' },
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
// lines that play on whichever day fits (none since M-R416: KIMORIN no longer walks out of SYS-S002)
const ANY_DAY = new Set<string>();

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

/**
 * 2026-12-09: the script writes a line's variants in one line, 「、、、無事に、（木星／ダチのもと／マイアトリエ）へ、飛んだな。」 —
 * each variant is the script's line (every bracket with a ／ in it)
 */
export function variants(text: string): string[] {
  // (the import turns a ／ into a line break: either one)
  const m = /（([^（）]*[／\n][^（）]*)）/.exec(text);
  if (!m) return [text];
  const head = text.slice(0, m.index);
  const tail = text.slice(m.index + m[0].length);
  return m[1].split(/[／\n]/).flatMap((v) => variants(head + v.trim() + tail));
}

/**
 * The lines the app plays ahead of the script: the client's own changes made in the app (playtests) that the story chat has not
 * written into the script yet. Listed on their own (not counted); the story chat is told to copy them.
 * docs/story-import/app-ahead.json: [{ who, text, why, cut?: true }] — `cut`: a script line the client cut in the app.
 */
type Ahead = { who: string; text: string; why: string; cut?: boolean };
const AHEAD_FILE = join(ROOT, 'docs/story-import/app-ahead.json');
const AHEAD: Ahead[] = existsSync(AHEAD_FILE) ? (JSON.parse(readFileSync(AHEAD_FILE, 'utf8')) as Ahead[]) : [];
const aheadUsed = new Set<Ahead>();

/** one section: the script's lines of the scenes `inSection` picks against the app's lines */
function section(title: string, inSection: (id: string) => boolean, app: L[]) {
  const script: L[] = [];
  for (const s of scenes) {
    if (!inSection(s.id)) continue;
    walk(s.lines, (l) => {
      // M-R352/M-R353: the script names {neo}'s Bati {bati} as a speaker too (the app's 'バティ'; H1: {bati2} → 'バティ2'); 住人の「今、月から飛ばした〜」
      // is a note on which resident lines a 'mine' send leaves out, not a line of its own. 「KIMORIN⭐︎」 (the script's
      // label from day 6, M-R351) is the app's 'KIMORIN' — the star is shown by lib/story/kimorinStar.ts from the caption on
      if (l.k === 'say' && l.who !== '住人の') script.push({ who: l.who === '{bati}' ? 'バティ' : l.who === '{bati2}' ? 'バティ2' : l.who === 'KIMORIN⭐︎' ? 'KIMORIN' : l.who, text: l.text, scene: s.id });
    });
  }
  const key = (l: L) => `${l.who}|${norm(l.text)}`;
  const keysOf = (l: L) => variants(l.text).map((t) => `${l.who}|${norm(t)}`);
  const appKeys = new Map<string, number>();
  for (const l of app) appKeys.set(key(l), (appKeys.get(key(l)) ?? 0) + 1);
  const scriptKeys = new Set<string>();
  for (const l of script) for (const k of keysOf(l)) scriptKeys.add(k);
  // the scenes' notes (stage directions, screens, the routing): a line the script writes inside a note (a failure line, a
  // line for one case) is the script's too — with its variants
  let notes = '';
  for (const s of scenes) {
    if (!inSection(s.id)) continue;
    notes += '|' + norm(variants(s.routing ?? '').join('|'));
    walk(s.lines, (l) => {
      if (l.k !== 'say' && 'text' in l && typeof l.text === 'string') notes += '|' + norm(variants(l.text).join('|'));
    });
  }
  const inNotes = (l: L) => norm(l.text).length >= 6 && notes.includes(norm(l.text));
  const ahead = (l: L, cut: boolean) => {
    const a = AHEAD.find((x) => !!x.cut === cut && x.who === l.who && norm(x.text) === norm(l.text));
    if (a) aheadUsed.add(a);
    return !!a;
  };
  const missing = script.filter((l) => !keysOf(l).some((k) => appKeys.has(k)) && !ANY_DAY.has(key(l)) && !ahead(l, true));
  const extra = app.filter((l) => !scriptKeys.has(key(l)) && !ANY_DAY.has(key(l)) && !inNotes(l) && !ahead(l, false));
  total += missing.length + extra.length;
  out.push(`## ${title}：台本 ${script.length}行／画面 ${app.length}行 — 画面にない ${missing.length}・台本にない ${extra.length}`, '');
  if (missing.length) out.push('台本にあって画面にない：', ...missing.map((l) => `- ${l.scene} ${l.who}「${l.text.replace(/\n/g, '／')}」`), '');
  if (extra.length) out.push('画面にあって台本にない：', ...extra.map((l) => `- ${l.who}「${l.text.replace(/\n/g, '／')}」`), '');
}

// M-R341: eleven days — 8 冥王星 (M-PLUTO) · 9 海王星 (M-NEPTUNE) · 10 天王星 (M-URANUS) · 11 the Sun (D08 + M-END); SCENE_DAY
// puts the M- scenes on their days. (The days after joining of the eight-day journey of before, lib/onboarding/after.ts,
// keep the words of before for its accounts and are not checked: the script no longer has them.)
// M-R460 / M-R461 (decision C): the first trip's days 8–10 are one day, the fast-forward (M-FAST, day 8); 9 and 10 are not
// played (SKIPPED_DAYS). The three planets' own scenes are their first visits after joining (lib/onboarding/firstVisit.ts),
// checked on their own below — S001–S003 only (the S004 nights are not used: M-R460).
const FIRST_VISIT_SCENE = /^M-(PLUTO|NEPTUNE|URANUS)-/;
for (let day = 1; day <= 11; day++) {
  if (SKIPPED_DAYS.includes(day)) continue;
  section(`${day}日目`, (id) => id !== 'SYS-S002' && !FIRST_VISIT_SCENE.test(id) && SCENE_DAY(id) === day, [...sayLines(STORIES[day]?.steps ?? []), ...lessonLines(day)]);
}
for (const [planet, name] of [
  ['pluto', '冥王星'],
  ['neptune', '海王星'],
  ['uranus', '天王星'],
] as const) {
  const tag = planet.toUpperCase();
  section(`入会後に初めて行く${name}（M-${tag}-S001〜S003）`, (id) => new RegExp(`^M-${tag}-S00[123]$`).test(id), sayLines(FIRST_VISITS[planet]));
}
// SYS-S002 (joining early) went with M-R433 (story a1c383a6): no section of its own any more
// (SYS-S003, the grown eggs, is gone: M-R415)
// SYS-S004 (an invitation is a gift, M-R355) plays once, the first time the invitation screen is opened — lib/onboarding/sys004.ts
section('招待状を、贈る（SYS-S004）', (id) => id === 'SYS-S004', sayLines(SYS004));
// 半月編 (P06, client 2026-12-11): a scene is checked word for word once its package has built it (lib/onboarding/half.ts);
// the scenes not built yet are listed below and NOT counted — honest: they are not in the app at all, not ahead of the script
const halfPending: string[] = [];
for (const id of HALF_SCENES) {
  const steps = HALF_STORIES[id];
  // HALF-CLOCK: {bati2}'s 「次の魔法、覚えられるよ。」 is said by the clock itself (the notice and the glowing card —
  // components/half/HalfClock, HALF_READY_LINE), not by a step
  const extra = id === 'HALF-CLOCK' ? [{ who: 'バティ2', text: HALF_READY_LINE }] : [];
  if (steps) section(`半月編 ${id}`, (sid) => sid === id, [...sayLines(steps), ...extra]);
  else {
    const sc = scenes.find((x) => x.id === id);
    let n = 0;
    if (sc) walk(sc.lines, (l) => void (l.k === 'say' && n++));
    halfPending.push(`- ${id}${sc ? `（${sc.title}）` : ''}：台本 ${n}行`);
  }
}
if (halfPending.length) out.push('## 半月編：まだ作っていない場面（数えない。作ったら half.ts に足すと、ここから外れて照らし合わせが始まる）', '', ...halfPending, '');
if (aheadUsed.size)
  out.push(
    '## 画面が先（依頼主がアプリで直した台詞・台本にまだ入っていない。数えない）',
    '',
    ...[...aheadUsed].map((a) => `- ${a.cut ? '台本から切った' : '画面だけ'}：${a.who}「${a.text.replace(/\n/g, '／')}」— ${a.why}`),
    '',
  );
const stale = AHEAD.filter((a) => !aheadUsed.has(a));
if (stale.length) {
  total += stale.length;
  out.push('## app-ahead.json の、もう要らない行（台本が追いついた・画面から消えた）', '', ...stale.map((a) => `- ${a.who}「${a.text}」`), '');
}
writeFileSync(join(ROOT, 'docs/story-import/sync.md'), out.join('\n') + '\n');
console.log(`sync: ${total} differences → docs/story-import/sync.md`);
