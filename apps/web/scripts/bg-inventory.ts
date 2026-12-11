/**
 * Client 2026-12-11 (背景を全部 AC の絵のタッチに / 喋るキャラが替わるたびにアングルを替える): every story still, where it
 * plays and who speaks while it is up. Writes JSON to stdout (design/style-ac/bg/inventory.json is made from it).
 */
import { STORIES_NEW_HOMES } from '../lib/onboarding/stories';
import { DAY8_FAST } from '../lib/onboarding/fast';
import { AFTER_DAYS } from '../lib/onboarding/after';
import { HALF_STORIES } from '../lib/onboarding/half';
import type { Step } from '../lib/onboarding/script';

type Row = { still: string; chapter: string; scenes: Set<string>; speakers: Map<string, number>; lines: number };
const rows = new Map<string, Row>();

function walk(chapter: string, steps: readonly Step[]) {
  let scene = '';
  let still: string | null = null;
  for (const s of steps as any[]) {
    if (s.t === 'scene') scene = s.id;
    if ((s.t === 'still' || s.t === 'arrive') && 'image' in s) still = s.image ?? null;
    if (s.t === 'motion' || s.t === 'film') still = null;
    if ((s.t === 'still' || s.t === 'arrive') && s.image) {
      const k = s.image as string;
      if (!rows.has(k)) rows.set(k, { still: k, chapter, scenes: new Set(), speakers: new Map(), lines: 0 });
      rows.get(k)!.scenes.add(scene);
    }
    if (s.t === 'say' && still) {
      const r = rows.get(still)!;
      r.lines++;
      const who = String(s.who ?? '?');
      r.speakers.set(who, (r.speakers.get(who) ?? 0) + 1);
    }
  }
}
for (const d of [1, 2, 3, 4, 5, 6, 7]) walk(`ch${d}`, STORIES_NEW_HOMES[d].steps);
walk('ch8', DAY8_FAST);
for (const d of [8, 9, 10, 11]) if (STORIES_NEW_HOMES[d]) walk('ch8', STORIES_NEW_HOMES[d].steps);
AFTER_DAYS.forEach((a) => walk('ch8', a));
for (const [k, v] of Object.entries(HALF_STORIES)) if (v) walk(`half:${k}`, v);
const out = [...rows.values()].map((r) => ({ still: r.still, chapter: r.chapter, scenes: [...r.scenes], lines: r.lines, speakers: Object.fromEntries(r.speakers) }));
console.log(JSON.stringify(out, null, 1));
