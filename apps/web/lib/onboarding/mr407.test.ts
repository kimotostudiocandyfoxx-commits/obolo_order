import { NO_INVITER_NAME } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { bookDefault, lyricsSeed, movieSeed } from './bookSeed';
import { keepPlan, moviePlans, planFor, planText, readPlan } from './movieStory';
import { branchTarget, inviterIsMikie, inviterShown, labelIndex, type Step } from './script';
import { STORIES } from './stories';

const says = (steps: Step[], who: string) => steps.filter((s) => s.t === 'say' && s.who === who).map((s) => (s.t === 'say' ? s.text : ''));
/** the steps run from `from` following one branch value per key (no player: says only) */
function walk(steps: Step[], from: number, flags: Record<string, string>, until: (s: Step) => boolean): Step[] {
  const out: Step[] = [];
  for (let i = from, n = 0; i < steps.length && n < 400; n++) {
    const s = steps[i];
    if (until(s)) break;
    out.push(s);
    if (s.t === 'branch') i = labelIndex(steps, branchTarget(s, flags[s.key] ?? ''));
    else if (s.t === 'goto') i = labelIndex(steps, s.id);
    else i++;
  }
  return out;
}

describe('M-R407 (client 2026-12-04)', () => {
  it('1. nobody invited (or an ad): {inviter} is MIKIE⭐︎DRILL again — also for the M-R402 name still saved', () => {
    expect(NO_INVITER_NAME).toBe('MIKIE⭐︎DRILL');
    expect(inviterShown({ inviter: '' })).toBe('MIKIE⭐︎DRILL');
    expect(inviterShown({ inviter: 'ミサコ・ハードトランス' })).toBe('MIKIE⭐︎DRILL');
    expect(inviterShown({ inviter: 'たろう' })).toBe('たろう');
    expect(inviterIsMikie({ inviter: 'MIKIE⭐︎DRILL' })).toBe(true);
    expect(inviterIsMikie({ inviter: 'たろう' })).toBe(false);
  });

  it('2. day 2 plaza: MIKIE⭐︎DRILL becomes a ダチ — on the stone steps after KIMORIN, or as the {inviter} herself', () => {
    const d2 = STORIES[2].steps;
    const at = d2.findIndex((s) => s.t === 'say' && s.text === 'おやおや、、、誰かいますね。');
    const end = (s: Step) => s.t === 'scene' && s.id === 'D03-S009';
    const invited = walk(d2, at, { f_inviter_mikie: 'false' }, end);
    expect(says(invited, '{inviter}')).toEqual(['やぁ']);
    expect(says(invited, 'MIKIE⭐︎DRILL')).toEqual(['……人違い。', '……MIKIE⭐︎DRILL。', '……{name}。ダチに、なっておく。']);
    expect(invited.some((s) => s.t === 'set' && s.key === 'f_mikie_dachi')).toBe(true);
    const mikie = walk(d2, at, { f_inviter_mikie: 'true' }, end);
    expect(says(mikie, '{inviter}')).toEqual([]);
    expect(says(mikie, 'MIKIE⭐︎DRILL')).toEqual(['……来た。']);
    expect(says(mikie, 'KIMORIN')).toContain('……あの方、母に、そっくりでしたね。');
    expect(says(mikie, 'KIMORIN')).not.toContain('……母さん？');
    for (const k of ['f_mikie_dachi', 'f_inviter_mikie', 'f_dachi_inviter', 'f_kimorin_dachi']) expect(mikie.some((s) => s.t === 'set' && s.key === k), k).toBe(true);
    // both send the one word in the talk
    expect(mikie.some((s) => s.t === 'dachivoice')).toBe(true);
  });

  it('3. Mars (M-R435, M-R492): ヒポキン is the resident; no MV of his — the home is played like the others; no star naming', () => {
    const d6 = STORIES[6].steps;
    expect(says(d6, 'MISAKO⭐︎')).toEqual([]);
    expect(says(d6, 'MIKIE⭐︎DRILL')).toEqual([]);
    expect(says(d6, 'ヒポキン')).toContain('私は、ヒポキンだ。');
    expect(d6.some((s) => s.t === 'song')).toBe(false);
    expect(d6.some((s) => s.t === 'homestage' && s.planet === 'mars' && s.stage === 'theater')).toBe(false);
    expect(d6.filter((s) => s.t === 'homestage' && s.planet === 'mars').map((s) => (s as { stage: string }).stage)).toEqual(['oshi', 'pop', 'seat', 'race', 'skybtn', 'raceland']);
    expect(d6.some((s) => s.t === 'set' && /mikie|misako|kimorin_star/.test(s.key))).toBe(false);
  });

  it('4. Mercury (M-R435): no feat. KIMORIN any more — KIMORIN gives {name} a song of hers at the night great hall', () => {
    const d5 = STORIES[5].steps;
    expect(d5.some((s) => s.t === 'choice' && s.key === 'f_d06_feat_ask')).toBe(false);
    expect(d5.some((s) => s.t === 'feat')).toBe(false);
    const gift = d5.findIndex((s) => s.t === 'say' && s.text === '{name}さん。水星で、とてもいい曲を見つけたので、プレゼントします。');
    expect(gift).toBeGreaterThan(d5.findIndex((s) => s.t === 'scene' && s.id === 'D06-S008'));
    expect(d5.some((s) => s.t === 'set' && s.key === 'f_d06_kimorin_song')).toBe(true);
    // story plan WP3 (script a1c383a6): feat. KIMORIN is gone — day 6's morning never hands it over
    const d6 = STORIES[6].steps;
    const morning = walk(d6, 0, { 'd5.f_d06_feat_kimorin': 'asked' }, (s) => s.t === 'action');
    expect(says(morning, 'KIMORIN')).not.toContain('……できました。');
  });

  it('5. the movie: 2–3 plans from the mutter / the art / the lyrics (at least two with nothing), はじまり and おわり', () => {
    const all = moviePlans({ neo: 'ミナト', mutter: '宇宙って、しずかだね', art: '月のうさぎ', lyrics: '[Verse]\n星をつないで　歩いていく' });
    expect(all.map((p) => p.id)).toEqual(['plan1', 'plan2', 'plan3']);
    expect(all[0].start.lines[0]).toBe('「宇宙って」');
    for (const p of all) {
      expect(p.start.pictures.length).toBeGreaterThanOrEqual(2);
      expect(p.start.pictures.length).toBeLessThanOrEqual(3);
      expect(p.start.lines.length).toBeGreaterThanOrEqual(1);
      expect(p.end.lines).toHaveLength(1);
    }
    expect(moviePlans({ neo: 'ミナト' })).toHaveLength(2);
    expect(planFor('none', all)).toBeNull();
    expect(planFor('auto', all)).toBe(all[0]);
    expect(planFor('plan3', all)).toBe(all[2]);
    const kept = keepPlan({ ...all[1], edit: 'おわりは夕焼け' });
    expect(kept.length).toBeLessThanOrEqual(600);
    expect(readPlan(kept)?.edit).toBe('おわりは夕焼け');
    expect(planText(readPlan(kept)!)).toContain('直したい所：おわりは夕焼け');
  });

  it('the eight-day book: the Mars movie first, then the Mercury lyrics, then food', () => {
    expect(bookDefault({ moviePlan: '{…}', lyrics: 'x' })).toBe('movie');
    expect(bookDefault({ lyrics: 'x' })).toBe('lyrics');
    expect(bookDefault({})).toBe('food');
    expect(movieSeed('『絵の中へ』 はじまり：…').story_seed.length).toBeLessThanOrEqual(400);
    expect(lyricsSeed('[Verse] 星をつないで').story_seed).toContain('星をつないで');
  });

  it('6. the joining (D08-S011): story a1c383a6 (M-R465) — OBOLON\'s three lines only; obolo, MIKIE⭐︎DRILL and MISAKO⭐︎ are not told here any more', () => {
    const d11 = STORIES[11].steps;
    expect(says(d11, 'OBOLON')).toEqual(expect.arrayContaining(['、、、今を、感じる。', '、、、自分を、感じる。', '、、、宇宙を、感じる。']));
    expect(says(d11, 'MIKIE⭐︎DRILL')).toEqual([]);
    for (const k of ['f_obolo_told', 'f_mikie_reveal', 'f_misako_dachi']) expect(d11.some((s) => s.t === 'set' && s.key === k), k).toBe(false);
    expect(d11.some((s) => s.t === 'set' && s.key === 'f_eclipse_done')).toBe(true);
    expect(says(d11, 'OBOLON')).not.toContain('、、、oboloとは、、、');
  });
});
