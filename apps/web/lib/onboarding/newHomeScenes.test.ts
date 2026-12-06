import { describe, expect, it } from 'vitest';
import { liveHomeShows } from '../planetTemplate/sample';
import { storyHome } from '../planetTemplate/storyCast';
import { DAY3, DAY3_BEFORE, DAY3_NEW_HOME } from './day3';
import { DAY4, DAY4_BEFORE, DAY4_NEW_HOME } from './day4';
import { DAY5, DAY5_BEFORE, DAY5_NEW_HOME } from './day5';
import { DAY6, DAY6_BEFORE, DAY6_NEW_HOME } from './day6';
import { DAY7, DAY7_BEFORE, DAY7_BEFORE_MR403, DAY7_NEW_HOME } from './day7';
import { D3_GROOVE_BEFORE, D3_GROOVE_NOTE, D3_GROOVE_NOW, D3_PLAY_ALL_NOTE, D3_SATURN_MV_PLACEHOLDER, D3_SUSHIMON, D6_MIKIE_MARS, MIKIE_OSHI_NOTE, OSHI_NOTES, oshiNote } from './newHomeScenes';
import { HOME_CAST, oshiOn } from '../planetTemplate/roster';
import type { Step } from './script';
import { STORIES, STORIES_NEW_HOMES } from './stories';

const says = (steps: Step[]) => steps.flatMap((s) => (s.t === 'say' ? [s.text] : []));
const homes = (steps: Step[]) => steps.flatMap((s) => (s.t === 'home' ? [`${s.planet}:${s.place}:${s.until ?? 'next'}`] : []));
const labels = (steps: Step[]) => steps.flatMap((s) => (s.t === 'label' ? [s.id] : []));
const targets = (steps: Step[]) => steps.flatMap((s) => (s.t === 'goto' ? [s.id] : s.t === 'branch' ? [...Object.values(s.cases), ...(s.otherwise ? [s.otherwise] : [])] : []));

describe('story days 3–7 and the planet switch (M-R330)', () => {
  it('this build (client 2026-11-29: every planet on, nothing set): every day plays its new-home version', () => {
    expect(DAY3).toBe(DAY3_NEW_HOME);
    expect(DAY4).toBe(DAY4_NEW_HOME);
    expect(DAY5).toBe(DAY5_NEW_HOME);
    expect(DAY6).toBe(DAY6_NEW_HOME);
    expect(DAY7).toBe(DAY7_NEW_HOME);
    for (const d of [3, 4, 5, 6, 7]) expect(STORIES[d].steps, `day ${d}`).toBe(STORIES_NEW_HOMES[d].steps);
  });

  it('a planet taken back (…_OLD): its day plays its steps of before, unchanged', () => {
    expect(says(DAY3_BEFORE)).toContain(D3_GROOVE_BEFORE);
    // the days of before open no planet home but Saturn's two (the home of before)
    expect(homes(DAY3_BEFORE)).toEqual(['saturn:takoyaki:next', 'saturn:neo:next']);
    for (const d of [DAY4_BEFORE, DAY5_BEFORE, DAY6_BEFORE, DAY7_BEFORE]) expect(homes(d)).toEqual([]);
  });

  it('switch on: Saturn tells the play button as dropping onto the record; the other days open the resident’s place, then {neo}’s (door)', () => {
    // M-R366: the light day 3 has no notices on Saturn (M-R395: its talk is the script's, day3Light.test.ts); the long day keeps its words
    const notes3 = (d: Step[]) => d.flatMap((s) => (s.t === 'notice' ? [s.text] : []));
    expect(notes3(DAY3_BEFORE)).toContain(D3_PLAY_ALL_NOTE);
    expect(notes3(DAY3_NEW_HOME)).toEqual([]);
    expect(says(DAY3_NEW_HOME)).not.toContain(D3_GROOVE_NOW);
    // M-R395: day 3's Saturn home stays up behind the lines ('homestage', day3Light.test.ts), no 'home' step
    expect(homes(DAY3_NEW_HOME)).toEqual([]);
    void D3_GROOVE_NOTE;
    // M-R401 (client 2026-12-03): days 4–6 keep the planet's home up behind the lines ('homestage' with its planet), like day 3
    for (const [d, planet] of [[DAY4_NEW_HOME, 'jupiter'], [DAY5_NEW_HOME, 'mercury'], [DAY6_NEW_HOME, 'mars']] as const) {
      expect(homes(d)).toEqual([]);
      expect(d.some((s) => s.t === 'homestage' && s.planet === planet && s.stage === 'oshi')).toBe(true);
    }
    expect(homes(DAY7_BEFORE_MR403)).toEqual(['venus:host:next', 'venus:neo:door']);
    expect(STORIES_NEW_HOMES[6].steps).toBe(DAY6_NEW_HOME);
    // 〔推す〕 → ♡ and the two-finger pinch are told; no 〔…をタップする〕 button of before is left on the planet
    for (const d of [DAY7_BEFORE_MR403]) {
      const notes = d.flatMap((s) => (s.t === 'notice' ? [s.text] : []));
      expect(notes.some((t) => t.includes('2本の指でつまむと') && t.includes('♡を押すと'))).toBe(true);
      expect(d.some((s) => s.t === 'action' && /自分の(蝶|船|UFO|光の円盤|ラジオ)/.test(s.label))).toBe(false);
    }
  });

  it('every jump of the new days lands on a label that exists, once; each day still ends, stamps its ticket and keeps its scenes', () => {
    const scenes = (d: Step[]) => d.flatMap((s) => (s.t === 'scene' ? [s.id] : []));
    for (const [before, now] of [
      [DAY3_BEFORE, DAY3_NEW_HOME],
      [DAY4_BEFORE, DAY4_NEW_HOME],
      [DAY5_BEFORE, DAY5_NEW_HOME],
      [DAY6_BEFORE, DAY6_NEW_HOME],
      [DAY7_BEFORE, DAY7_BEFORE_MR403],
    ] as const) {
      const ls = labels(now);
      expect(new Set(ls).size).toBe(ls.length);
      for (const t of targets(now)) expect(ls).toContain(t);
      expect(now[now.length - 1]).toEqual({ t: 'end' });
      // M-R366: the light day 3 is a day of its own (day3Light.test.ts), not the long day with new homes
      // M-R401: days 4–6 are one block of their own (days456.test.ts)
      if (now === DAY3_NEW_HOME || now === DAY4_NEW_HOME || now === DAY5_NEW_HOME || now === DAY6_NEW_HOME) continue;
      expect(scenes(now)).toEqual(scenes(before));
      expect(now.filter((s) => s.t === 'ticket')).toEqual(before.filter((s) => s.t === 'ticket'));
      expect(now.filter((s) => s.t === 'set')).toEqual(before.filter((s) => s.t === 'set'));
      expect(now.filter((s) => s.t === 'clock')).toEqual(before.filter((s) => s.t === 'clock'));
    }
  });

  it('the cast (M-R341 / M-R342): the resident’s place has KIMORIN⭐︎ (pushed) and the story’s cast met so far; {neo}’s has the inviter (when someone invited), KIMORIN⭐︎ and that day’s oshi — nobody else', () => {
    const DAY = { saturn: 3, jupiter: 4, mercury: 5, mars: 6, venus: 7, pluto: 8, neptune: 9, uranus: 10 } as const;
    // M-R407: MIKIE⭐︎DRILL is a ダチ (not an oshi); MISAKO⭐︎ joins with her art (12 from day 6)
    const COUNT = { saturn: 9, jupiter: 10, mercury: 11, mars: 12, venus: 15, pluto: 16, neptune: 17, uranus: 18 } as const;
    // M-R351: his name tag is the plain KIMORIN until his star on day 6
    const KIM = (planet: string) => (['saturn', 'jupiter', 'mercury'].includes(planet) ? 'KIMORIN' : 'KIMORIN⭐︎');
    const HOSTS = { saturn: ['たこ焼きブラザー', 'たこ焼きシスター'], jupiter: ['大根カイザー'], mercury: ['フリージー'], mars: ['ヒポキン'], venus: ['ボスG', 'ロングG', 'ハットG'], pluto: ['クロコパトラ'], neptune: ['オニモンク'], uranus: ['MONBAN'] } as const;
    for (const planet of ['saturn', 'jupiter', 'mercury', 'mars', 'venus', 'pluto', 'neptune', 'uranus'] as const) {
      const host = storyHome(planet, planet === 'saturn' ? 'takoyaki' : 'host', { neo: 'ミナト' });
      expect(host.own).toEqual([]);
      const there = host.around.map((w) => w.author.name);
      expect(there[0]).toBe(KIM(planet));
      // MIKIE⭐︎DRILL is not an oshi yet at ヒポキン's studio (her oshi screen comes after it)
      if (planet === 'mars') expect(there).not.toContain('MIKIE⭐︎DRILL');
      // the script's own: MONBAN's kororin on the takoyaki siblings' record (D04-S005); on no other host's place
      expect(there.includes('MONBAN')).toBe(planet === 'saturn');
      for (const h of HOSTS[planet]) expect(there).not.toContain(h);
      for (const n of there) expect(HOME_CAST.has(n), n).toBe(true);
      expect(new Set(host.around.map((w) => w.id)).size).toBe(host.around.length);
      const alone = storyHome(planet, 'neo', { neo: 'ミナト', inviter: '…', sent: false });
      expect(alone.owner.name).toBe('ミナト');
      // the people in the order they come (Saturn: a Sushimon has several lines, client 2026-12-01)
      const came = [...new Set(alone.around.map((w) => w.author.name))];
      // M-R343: nobody invited → nobody in the inviter's spot (no MIKIE⭐︎DRILL stand-in before Order)
      expect(came[0]).toBe(KIM(planet));
      expect(alone.around.filter((w) => w.rel === 'dachi').map((w) => w.author.name)).not.toContain('MIKIE⭐︎DRILL');
      expect([...new Set(storyHome(planet, 'neo', { neo: 'ミナト', inviter: 'MIKIE⭐︎DRILL' }).around.map((w) => w.author.name))]).toEqual(came);
      // the oshi of the day this planet is visited on (the handoff's table), each once, each on this planet's figure
      expect(came.slice(1)).toEqual(oshiOn(DAY[planet]).map((p) => p.name));
      expect(came.slice(1)).toHaveLength(COUNT[planet]);
      for (const w of alone.around.slice(1)) {
        expect(w.rel).toBe('oshi');
        expect(w.author.figure ?? w.author.ball).toMatch(/^\/planets\/sample\/(fig|chibi|mini)-/);
      }
      for (const n of [...there, ...came]) expect(['ユウキ', 'nana', 'れい', 'ショウ', 'ミオ']).not.toContain(n);
      expect(alone.own).toEqual([]);
      const invited = storyHome(planet, 'neo', { neo: 'ミナト', inviter: 'さくら', sent: true, own: { title: 'あさ', text: 'おはよう' } });
      // story 2026-11-28: the inviter comes only with their REAL work of this planet (lib/planetTemplate/inviterWork.ts); none given: not there
      expect(invited.around.map((w) => w.author.name)).not.toContain('さくら');
      expect(invited.around[0].author.name).toBe(KIM(planet));
      expect(invited.own).toHaveLength(1);
      expect(invited.own[0].author.name).toBe('ミナト');
    }
    expect(storyHome('jupiter', 'host', { neo: '' }).around[0].title).toBe('プリプリ・ボカン');
    expect(storyHome('saturn', 'takoyaki', { neo: '' }).around[0].text).toBe('うんち。');
  });

  it('M-R341 / M-R343: each resident becomes {neo}’s oshi at the end of the scene they first appear in — on both versions of the day', () => {
    const notes = (d: Step[]) => d.flatMap((s) => (s.t === 'notice' ? [s.text] : []));
    const days: [3 | 4 | 5 | 6 | 7, Step[], Step[]][] = [[3, DAY3_BEFORE, DAY3_NEW_HOME], [4, DAY4_BEFORE, DAY4_NEW_HOME], [5, DAY5_BEFORE, DAY5_NEW_HOME], [6, DAY6_BEFORE, DAY6_NEW_HOME], [7, DAY7_BEFORE, DAY7_BEFORE_MR403]];
    for (const [day, before, now] of days) {
      const note = oshiNote(OSHI_NOTES[day].who);
      expect(note).toContain('が、{neo}の推しになった｜推しは、どの星でも、{neo}の島に遊びに来ます');
      expect(note).not.toContain('M-R341');
      // M-R366: the light day 3 shows no oshi screen (the Sushimon join silently)
      // M-R401: days 4–6 tell the oshi with a bond telop instead (days456.test.ts)
      for (const d of day === 7 ? [before, now] : [before]) {
        expect(notes(d).filter((t) => t === note)).toHaveLength(1);
        // the last thing of its scene: the next step starts another scene — or, M-R349, {bati}'s 「工房に行こう！」 closes it
        const at = d.findIndex((s) => s.t === 'notice' && s.text === note);
        // M-R351: on Mars MIKIE⭐︎DRILL's part (D6_MIKIE_MARS, her MV and her own oshi screen) follows ヒポキン's
        const after = day === 6 ? d.findIndex((s) => s.t === 'notice' && s.text === MIKIE_OSHI_NOTE) : at;
        if (day === 6) expect(d.slice(at + 1, after + 1)).toEqual(D6_MIKIE_MARS);
        const next = d.slice(after + 1).find((s) => s.t !== 'sprite');
        if (next?.t === 'say') {
          expect(next).toMatchObject({ who: 'バティ', text: '工房に行こう！' });
          expect(d[d.indexOf(next) + 1].t).toBe('scene');
        } else expect(d[after + 1].t).toBe('scene');
        expect(d.slice(0, at).reverse().find((s) => s.t === 'scene')).toMatchObject({ id: OSHI_NOTES[day].scene });
      }
    }
  });

  it('M-R360: day 3 — after 〔ロケットに乗る〕 the Saturn rocket film (the Sushimon join inside its song: no lines here), the landing starts the 88 minutes, then the Sushimon oshi screen', () => {
    expect(D3_SUSHIMON.some((s) => s.t === 'say')).toBe(false);
    // M-R366: the light day 3 plays the song itself (MVS.saturn) and no oshi screen — day3Light.test.ts
    for (const d of [DAY3_BEFORE]) {
      const board = d.findIndex((s) => s.t === 'action' && s.label === 'ロケットに乗る');
      expect(d.slice(board + 1, board + 1 + D3_SUSHIMON.length)).toEqual(D3_SUSHIMON);
      // the clock: not before the film ends (M-R359)
      const clock = d.findIndex((s) => s.t === 'clock' && s.on);
      expect(clock).toBeGreaterThan(board + D3_SATURN_MV_PLACEHOLDER.length);
      // the old boarding on the Moon plaza is gone, and no MONBAN projection in the morning
      expect(says(d)).not.toContain('ちょっと待て！');
      const morning = d.slice(0, board);
      expect(morning.some((s) => s.t === 'say' && s.who === 'MONBAN')).toBe(false);
      expect(morning.some((s) => s.t === 'screen')).toBe(false);
      // M-R385: one morning for everyone — no greeting by f_d02_skipped
      expect(d.some((s) => s.t === 'branch' && s.key === 'f_d02_skipped')).toBe(false);
      expect(d.some((s) => s.t === 'say' && s.text === 'おはようございます。いつまで寝てるんですか？')).toBe(true);
    }
    expect(D3_SUSHIMON[D3_SUSHIMON.length - 1]).toEqual({ t: 'notice', text: `${oshiNote('スシモンの7体')}｜推しは、プロフィールの〔推し〕で外せます` });
  });

  it('M-R352: invite-only — day 3 has no branch for nobody having invited; the inviter walks up on the Moon plaza', () => {
    // M-R366: the light day 3 passes the inviter by when nobody invited (day3Light.test.ts)
    for (const d of [DAY3_BEFORE]) {
      expect(d.some((s) => s.t === 'branch' && s.key === 'f_inviter')).toBe(false);
      expect(says(d)).not.toContain('今のは、招待者の、{inviter}のだZE。');
      expect(says(d)).toContain('やぁ！');
      // no voice message of theirs any more (M-R353), and no text stand-in for one
      const dv = d.find((s) => s.t === 'dachivoice');
      expect(dv?.t === 'dachivoice' && dv.fallback).toBeFalsy();
      expect(d.some((s) => s.t === 'sprite' && s.image === '@inviter')).toBe(true);
    }
    expect(says([...DAY3_BEFORE, ...DAY3_NEW_HOME]).some((t) => t.includes('聞こえたわよ') || t.includes('聞こえたよ'))).toBe(false);
  });

  it('M-R341: the order of the days is not the switch — Venus ends with 「明日は、冥王星だ。」 on both versions', () => {
    for (const d of [DAY7_BEFORE, DAY7_BEFORE_MR403]) {
      expect(says(d)).toContain('明日は、冥王星だ。いちばん遠くて、暗い星だ。');
      expect(says(d)).toContain('……まだ、星めぐりは続くのですね。');
      expect(says(d)).not.toContain('明日は、地球だ。その先に、太陽がある。');
    }
  });

  it('B7: an empty feed on a live route is the member’s own place (never the sample cast); the preview keeps the sample', () => {
    const empty = { planet: 'jupiter', live: true, owner: { id: 'u', name: 'u' }, young: false, lastVisitAt: null, own: [], around: [], far: [] } as never;
    expect(liveHomeShows(empty, true)).toBe('sample');
    expect(liveHomeShows(empty, false)).toBe('empty');
    expect(liveHomeShows(null, false)).toBe('empty');
    expect(liveHomeShows(null, true)).toBe('sample');
  });
});
