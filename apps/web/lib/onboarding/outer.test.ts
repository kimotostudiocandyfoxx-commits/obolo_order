import { JOURNEY_DONE, JOURNEY_EIGHT_KEY, JOURNEY_PAYMENT, LAP2_DONE, lap2Applies, lap2Done, planetIsOpen } from '@obolo/shared';
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { planetLockOf } from '@/components/PlanetLock';
import { SHOP_LOCKED_NOTE } from '@/components/after/AfterScreens';
import { STAMPS, stampsOn, ticketOpen } from '@/components/onboarding/StoryExtras';
import { AFTER_DAYS } from './after';
import { DAY11 } from './day11';
import { DAY10, DAY10_BEFORE, DAY10_NEW_HOME, DAY8, DAY8_BEFORE, DAY8_NEW_HOME, DAY8_BEFORE_MR403, DAY9_BEFORE_MR403, DAY10_BEFORE_MR403, DAY9, DAY9_BEFORE, DAY9_NEW_HOME, HOME_NOTES, M_END } from './outer';
import { TICKET } from '@/components/story/Ticket';
import { SCENE_DAY } from './sceneDays';
import { labelIndex, type Step } from './script';
import { STORIES, STORIES_NEW_HOMES } from './stories';
import { MAKE_TOLD } from './workshop';

const says = (steps: Step[]) => steps.flatMap((s) => (s.t === 'say' ? [`${s.who}「${s.text}」`] : []));
const scenes = (steps: Step[]) => steps.flatMap((s) => (s.t === 'scene' ? [s.id] : []));
const notes = (steps: Step[]) => steps.flatMap((s) => (s.t === 'notice' ? [s.text] : []));

describe('M-R341: days 8–10 are the outer planets, before becoming Obolo Order; day 11 is the Eclipse', () => {
  it('the order: 8 Pluto, 9 Neptune, 10 Uranus, 11 the Sun (with the end, M-END, after the Eclipse)', () => {
    // M-R403: days 8–10 in day 3's shape — the morning great hall, the planet, the Moon, {bati}'s chat, the great hall close
    for (const [d, p] of [[8, 'PLUTO'], [9, 'NEPTUNE'], [10, 'URANUS']] as const) expect([...new Set(scenes(STORIES[d].steps))]).toEqual([1, 2, 3, 4].map((n) => `M-${p}-S00${n}`));
    expect(scenes(STORIES[11].steps).slice(0, 1)).toEqual(['D08-S001']);
    expect(scenes(STORIES[11].steps).slice(-2)).toEqual(['D08-S011', 'M-END-S001']);
    expect(STORIES[11].steps).toBe(DAY11);
    // this build (client 2026-11-29, PLANET_HOMES_ON_BY_DEFAULT: every planet on): days 8–10 are the new-home versions;
    // the Eclipse day has one version
    expect([STORIES[8].steps, STORIES[9].steps, STORIES[10].steps]).toEqual([DAY8_NEW_HOME, DAY9_NEW_HOME, DAY10_NEW_HOME]);
    expect([DAY8, DAY9, DAY10]).toEqual([DAY8_NEW_HOME, DAY9_NEW_HOME, DAY10_NEW_HOME]);
    expect([STORIES_NEW_HOMES[8].steps, STORIES_NEW_HOMES[9].steps, STORIES_NEW_HOMES[10].steps]).toEqual([DAY8_NEW_HOME, DAY9_NEW_HOME, DAY10_NEW_HOME]);
    expect(STORIES_NEW_HOMES[11].steps).toBe(STORIES[11].steps);
    expect([SCENE_DAY('M-PLUTO-S002'), SCENE_DAY('M-NEPTUNE-S001'), SCENE_DAY('M-URANUS-S002'), SCENE_DAY('M-END-S001'), SCENE_DAY('D08-S003'), SCENE_DAY('D07V-S004')]).toEqual([8, 9, 10, 11, 11, 7]);
  });

  for (const [day, steps] of [[8, DAY8], [8, DAY8_BEFORE], [9, DAY9], [9, DAY9_BEFORE], [10, DAY10], [10, DAY10_BEFORE], [11, DAY11]] as const) {
    it(`day ${day}: labels resolve, pictures, sprites and music exist, the caption says the day, ends with end`, () => {
      for (const s of steps) {
        if (s.t === 'goto') expect(() => labelIndex(steps, s.id)).not.toThrow();
        if (s.t === 'branch') for (const l of [...Object.values(s.cases), s.otherwise]) expect(() => labelIndex(steps, l)).not.toThrow();
        if (s.t === 'choice') for (const o of s.options) if (o.goto) expect(() => labelIndex(steps, o.goto!)).not.toThrow();
        if (s.t === 'still' || s.t === 'arrive') expect(existsSync(`public/onboarding/${s.image}.jpg`), s.image).toBe(true);
        if (s.t === 'sprite') for (const n of [s.image ?? []].flat()) if (n && !n.startsWith('@')) expect(existsSync(`public/onboarding/${n}.webp`), n).toBe(true);
        if (s.t === 'bgm' && s.track) expect(existsSync(`public/onboarding/bgm-${s.track}.m4a`), s.track).toBe(true);
      }
      const ls = steps.flatMap((s) => (s.t === 'label' ? [s.id] : []));
      expect(new Set(ls).size).toBe(ls.length);
      expect(steps.find((s) => s.t === 'caption')).toEqual({ t: 'caption', text: `${day}日目` });
      expect(steps[steps.length - 1]).toEqual({ t: 'end' });
    });
  }

  it('the residents: クロコパトラ on Pluto, オニモンク on Neptune, MONBAN on Uranus — and the mornings are KIMORIN’s on the Moon', () => {
    expect(says(DAY8_BEFORE_MR403)).toContain('クロコパトラ「冥王星は、物語の星。」');
    expect(says(DAY8_BEFORE_MR403).some((l) => l.startsWith('たこ焼きブラザー'))).toBe(false);
    expect(says(DAY9_BEFORE_MR403)).toContain('オニモンク「海王星へ、ようこそ。わしは、オニモンク。この都の、遊びの番人じゃ。」');
    // M-R360: every resident greets 「〇〇へ、ようこそ」
    expect(says(DAY10_BEFORE_MR403)).toContain('MONBAN「……天王星へ、ようこそ…。」');
    expect(says(DAY10_BEFORE_MR403)).toContain('MONBAN「天王星は…俺の…受け持ちだ…。」');
    expect(says(DAY10_BEFORE_MR403).some((l) => l.startsWith('クロコパトラ'))).toBe(false);
    expect(says(DAY8_BEFORE_MR403).filter((l) => !l.includes('母に言いましたが'))[0]).toBe('KIMORIN「おはようございます。……今日は、冥王星だそうです。」');
    expect(says(DAY9_BEFORE_MR403).filter((l) => !l.includes('母に言いましたが'))[0]).toBe('KIMORIN「おはようございます。……今日は、海王星。海の底だそうです。」');
    expect(says(DAY10_BEFORE_MR403).filter((l) => !l.includes('母に言いましたが'))[0]).toBe('KIMORIN「おはようございます。……今日は、天王星。最後の星だそうです。」');
    for (const d of [DAY8_BEFORE_MR403, DAY9_BEFORE_MR403, DAY10_BEFORE_MR403]) expect(d.find((s) => s.t === 'still')).toMatchObject({ image: 's/moon-temple' });
    // the next day is told: Neptune after Pluto, Earth after Uranus
    expect(says(DAY8_BEFORE_MR403)).toContain('クロコパトラ「次は、海王星ですわ。」');
    // M-R360: OBOLON in the workshop says it (no MONBAN on the screen)
    expect(says(DAY10_BEFORE_MR403)).toContain('OBOLON「明日は、、、地球へ、帰れ。地球の神殿で、、、待っている。」');
    expect(notes(DAY10_BEFORE_MR403)).toContain('明日は、地球へ帰ります。天王星で、グッズを作ってお店に並べる、ダチのお店やobolo商店を見て回ることは、このあとも自由にできます。天王星の{neo}のマイショップには、ホームの地図から、いつでも遊びに行けます');
  });

  it('M-R403: the Eclipse day starts in the Moon temple\'s great hall ({bati} faint), and ends free — no letter from the HQ', () => {
    expect(DAY11.find((s) => s.t === 'caption')).toEqual({ t: 'caption', text: '11日目' });
    expect(says(DAY11)[0]).toBe('KIMORIN「……{bati}さんの光が、うすいです。」');
    expect(says(DAY11)).toContain('OBOLON「、、、今日は、地球の神殿へ、帰れ。MONBANが、待っている。」');
    expect(says(DAY11).some((l) => l.startsWith('ボスG') || l.includes('本部'))).toBe(false);
    // {bati} speaks only in its chat — on this day just the Eclipse's 「……からだが、あったかい！」
    expect(says(DAY11).filter((l) => l.startsWith('バティ'))).toEqual(['バティ「……からだが、あったかい！」']);
    expect(DAY11.some((s) => s.t === 'ticket')).toBe(false);
    expect(DAY11.some((s) => s.t === 'caption' && s.text.includes('火星シアター'))).toBe(false);
    // 〔最初の旅、おわり〕 once: at D08-S005 (staying a resident) or, for those without f_first_trip_end_seen, at M-END
    expect(DAY11.filter((s) => s.t === 'set' && s.key === 'f_first_trip_end_seen')).toHaveLength(2);
    const telop = M_END.findIndex((s) => s.t === 'caption' && s.text === '最初の旅、おわり');
    expect(M_END[telop - 2]).toMatchObject({ t: 'branch', key: 'f_first_trip_end_seen', cases: { true: 'mend-free' } });
    const end = DAY11.findIndex((s) => s.t === 'scene' && s.id === 'M-END-S001');
    // the end plays only after the Eclipse: a resident's day ends (its own 'end') before it
    const stay = DAY11.findIndex((s) => s.t === 'choice' && s.key === 'f_d08_decide');
    const pay = labelIndex(DAY11, 'pay');
    expect(DAY11.slice(stay, pay).some((s) => s.t === 'end')).toBe(true);
    expect(pay).toBeLessThan(end);
    expect(DAY11.slice(end + 1, end + 1 + M_END.length - 1)).toEqual(M_END.slice(1));
    expect(notes(M_END).slice(-1)[0]).toContain('ここから先は、自由に。どの星でも、{bati}と、また何度でも作れます');
    expect(M_END[M_END.length - 1]).toEqual({ t: 'set', key: 'f_m_end_seen', value: 'true' });
  });

  it('the star map: a lock comes off each morning (Pluto, then Neptune, then Uranus); all gold on the Eclipse day', () => {
    expect(DAY8_BEFORE_MR403.find((s) => s.t === 'ticket')).toMatchObject({ flip: true, unlock: 'pluto' });
    expect(DAY9_BEFORE_MR403.find((s) => s.t === 'ticket')).toMatchObject({ flip: true, unlock: 'neptune' });
    expect(DAY10_BEFORE_MR403.find((s) => s.t === 'ticket')).toMatchObject({ flip: true, unlock: 'uranus' });
    expect(ticketOpen(undefined)).toEqual({ open: [], fresh: null });
    expect(ticketOpen('pluto')).toEqual({ open: ['pluto'], fresh: 'pluto' });
    expect(ticketOpen('neptune')).toEqual({ open: ['pluto', 'neptune'], fresh: 'neptune' });
    expect(ticketOpen('uranus')).toEqual({ open: ['pluto', 'neptune', 'uranus'], fresh: 'uranus' });
    expect(ticketOpen('all')).toEqual({ open: ['pluto', 'neptune', 'uranus'], fresh: null });
  });

  it('Uranus: goods are made and shown by everyone; ordering the real thing waits for Obolo Order (〔購入〕 with a lock)', () => {
    expect(DAY10_BEFORE_MR403.some((s) => s.t === 'l2' && s.what === 'm-goods')).toBe(true);
    expect(DAY10_BEFORE_MR403.some((s) => s.t === 'l2' && s.what === 'm-publish-goods')).toBe(true);
    expect(DAY10_BEFORE_MR403.some((s) => s.t === 'l2' && s.what === 'm-shop-locked')).toBe(true);
    // M-R343: someone who became Obolo Order early has 〔購入〕 without the lock and MONBAN's other line
    const early = DAY10_BEFORE_MR403.find((s) => s.t === 'branch' && s.key === 'f_join_early');
    expect(early).toMatchObject({ cases: { true: 'u-look-order' }, otherwise: 'u-look-lock' });
    const order = DAY10_BEFORE_MR403.slice(labelIndex(DAY10_BEFORE_MR403, 'u-look-order'), labelIndex(DAY10_BEFORE_MR403, 'u-skip'));
    expect(order.some((s) => s.t === 'l2' && s.what === 'm-shop')).toBe(true);
    expect(says(order)).toEqual(['MONBAN「お前は…もうOrderだ…。注文も…できる…。」']);
    const lock = DAY10_BEFORE_MR403.slice(labelIndex(DAY10_BEFORE_MR403, 'u-look-lock'), labelIndex(DAY10_BEFORE_MR403, 'u-look-order'));
    expect(lock.some((s) => s.t === 'l2' && s.what === 'm-shop-locked')).toBe(true);
    expect(lock.some((s) => s.t === 'l2' && s.what === 'm-shop')).toBe(false);
    expect(says(DAY10_BEFORE_MR403)).toContain('MONBAN「マナじゃない…本物の、お金だ…。だから…注文できるのは…Obolo Orderになってからだ…。」');
    expect(SHOP_LOCKED_NOTE).toBe('本物のグッズの注文は、Obolo Orderになってからできます。見て回るのと、お店に並べるのは、いまもできます');
    // the days after joining of before keep the open 〔購入〕 (their members are Obolo Order)
    expect(AFTER_DAYS[0].some((s) => s.t === 'l2' && s.what === 'm-shop')).toBe(true);
  });

  it('M-R343 / M-R352: the 〔推しになった〕 note on arrival and the stamp after the send, in the workshop, on both versions of days 8–10', () => {
    const who = ['クロコパトラ', 'オニモンク', 'MONBAN'];
    const planet = ['pluto', 'neptune', 'uranus'] as const;
    [[DAY8_BEFORE, DAY8_BEFORE_MR403], [DAY9_BEFORE, DAY9_BEFORE_MR403], [DAY10_BEFORE, DAY10_BEFORE_MR403]].forEach((pair, k) => {
      for (const d of pair) {
        expect(notes(d).filter((t) => t === `${who[k]}が、{neo}の推しになった｜推しは、どの星でも、{neo}の島に遊びに来ます`)).toHaveLength(1);
        const st = d.findIndex((s) => s.t === 'ticket' && s.stamp === planet[k]);
        // M-R352: pressed after the send, on the workshop's wall, before the screen goes
        const send = d.findIndex((s) => s.t === 'choice' && s.key === `f_send_scope_${planet[k]}`);
        expect(send).toBeGreaterThan(-1);
        expect(st).toBeGreaterThan(send);
        expect(st).toBeLessThan(d.findIndex((s, i) => i > st && s.t === 'screen' && !s.open));
      }
    });
    expect(stampsOn(7)).toEqual(['saturn', 'jupiter', 'mercury', 'mars']);
    expect(stampsOn(8)).toEqual(['saturn', 'jupiter', 'mercury', 'mars', 'venus']);
    expect(stampsOn(10)).toEqual(['saturn', 'jupiter', 'mercury', 'mars', 'venus', 'pluto', 'neptune']);
    expect(stampsOn(11)).toHaveLength(8);
    expect(STAMPS.map((s) => s.id)).toEqual(['saturn', 'jupiter', 'mercury', 'mars', 'venus', 'pluto', 'neptune', 'uranus']);
  });

  it('M-R343: days 8–10 on the new homes — the resident’s place, then {neo}’s own place (door); the same lines as the stills-version', () => {
    const homes = (d: Step[]) => d.flatMap((s) => (s.t === 'home' ? [`${s.planet}:${s.place}:${s.until ?? 'next'}`] : []));
    expect(homes(DAY8_BEFORE_MR403)).toEqual(['pluto:host:next', 'pluto:neo:door']);
    expect(homes(DAY9_BEFORE_MR403)).toEqual(['neptune:host:next', 'neptune:neo:door']);
    expect(homes(DAY10_BEFORE_MR403)).toEqual(['uranus:host:next', 'uranus:neo:door']);
    for (const [before, now] of [[DAY8_BEFORE, DAY8_BEFORE_MR403], [DAY9_BEFORE, DAY9_BEFORE_MR403], [DAY10_BEFORE, DAY10_BEFORE_MR403]]) {
      expect(homes(before)).toEqual([]);
      expect(says(now)).toEqual(says(before));
      expect(scenes(now)).toEqual(scenes(before));
      const ls = now.flatMap((s) => (s.t === 'label' ? [s.id] : []));
      expect(new Set(ls).size).toBe(ls.length);
      expect(now[now.length - 1]).toEqual({ t: 'end' });
    }
    // the resident's place comes with the line that points at it, {neo}'s with the line that names it
    const at = (d: Step[], k: number) => d.slice(0, d.findIndex((s) => s.t === 'home' && s.place === (k ? 'neo' : 'host'))).reverse().find((s) => s.t === 'say');
    expect(at(DAY8_BEFORE_MR403, 0)).toMatchObject({ text: '空の灯りは、ぜんぶ、どなたかの物語ですのよ。' });
    expect(at(DAY8_BEFORE_MR403, 1)).toMatchObject({ text: 'こちらが、{neo}の図書館。公開なさった本が、ここに並びますわ。お書きになるのは、月の工房ですわ。' });
    expect(at(DAY10_BEFORE_MR403, 1)).toMatchObject({ who: 'MONBAN', text: 'お前の店だ…。形を選んで…絵をのせて…ハンドルを回すだけだ…。作るのは…月の工房だ…。' });
    // Neptune has no line that names {neo}'s arcade before it is made: its place opens after the making, before the goodbye
    const n = DAY9_BEFORE_MR403.findIndex((s) => s.t === 'home' && s.place === 'neo');
    expect(DAY9_BEFORE_MR403[n]).toMatchObject({ sent: true });
    expect(DAY9_BEFORE_MR403.slice(n).find((s) => s.t === 'say')).toMatchObject({ who: 'オニモンク', text: 'よう遊んだのう。明日は、天王星じゃ。最後の星じゃな。' });
    // the note about the screens of before (〔本の空〕〔my図書館〕, the balloon) is the stills-version's only
    expect(notes(DAY8_BEFORE).some((t) => t.includes('〔本の空〕〔マイライブラリー〕'))).toBe(true);
    expect(notes(DAY8_BEFORE_MR403).some((t) => t.includes('〔本の空〕〔マイライブラリー〕'))).toBe(false);
  });

  it('days 8–10 on the new homes carry the notes days 4–7 have: who comes around, the pinch and ♡, the door — right before {neo}’s place', () => {
    for (const [planet, now, before] of [['pluto', DAY8_BEFORE_MR403, DAY8_BEFORE], ['neptune', DAY9_BEFORE_MR403, DAY9_BEFORE], ['uranus', DAY10_BEFORE_MR403, DAY10_BEFORE]] as const) {
      const at = now.findIndex((s) => s.t === 'home' && s.place === 'neo');
      expect(now.slice(at - 3, at)).toEqual(HOME_NOTES[planet].map((text) => ({ t: 'notice', text })));
      const [around, sky, door] = HOME_NOTES[planet];
      expect(around).toContain('ダチと推しの');
      expect(around).toContain('88時間');
      expect(sky).toMatch(/^2本の指でつまむと、空から.+♡を押すと、/);
      expect(door).toMatch(/^\{neo\}の.+の扉をタップする$/);
      // the stills-version has no home to pinch or door to tap
      for (const t of HOME_NOTES[planet]) expect(notes(before)).not.toContain(t);
    }
  });

  it('D08-S011: the completion screen after the Eclipse day says the first journey is over; the other days have none', () => {
    expect(STORIES[11].doneText).toBe('最初の旅、おわり。ここから先は、どの星へも自由に');
    for (const d of [1, 2, 3, 7, 8, 9, 10]) expect(STORIES[d].doneText).toBeUndefined();
  });

  it('the ticket: the tall picture of before (client 2026-11-28) with eight stamps; the eight-slot picture kept, unused', () => {
    expect(TICKET.art).toBe('/onboarding/s/d2-ticket.jpg');
    expect(existsSync(`public${TICKET.art}`)).toBe(true);
    expect(existsSync('public/onboarding/s/ticket-8stars.jpg')).toBe(true);
    expect(TICKET.aspect).toBeLessThan(1);
    // the slots in the visiting order: the four painted along the bottom, then the four drawn in the stub's panel
    expect(TICKET.slots.map((s) => s.id)).toEqual(STAMPS.map((s) => s.id));
    expect(TICKET.slots.filter((s) => s.painted).map((s) => s.id)).toEqual(['saturn', 'jupiter', 'mercury', 'mars']);
    for (const s of TICKET.slots.filter((x) => !x.painted)) {
      expect(s.x).toBeGreaterThan(26);
      expect(s.x).toBeLessThan(46);
      expect(s.y).toBeGreaterThan(68);
      expect(s.y).toBeLessThan(80);
    }
  });

  it('M-R343: day 9 ends with オニモンク’s goodbye and the note that Uranus opens tomorrow', () => {
    expect(says(DAY9_BEFORE_MR403).slice(-1)).toEqual(['オニモンク「よう遊んだのう。明日は、天王星じゃ。最後の星じゃな。」']);
    expect(notes(DAY9_BEFORE_MR403).slice(-1)).toEqual(['天王星は、明日ひらきます。海王星で、ゲームを作って公開する、館を見て回ることは、このあとも自由にできます。海王星の{neo}のマイパレスには、ホームの地図から、いつでも遊びに行けます']);
  });
});

describe('M-R341: who may go where, and the accounts of the eight-day journey', () => {
  it('the three planets open on their day for everyone — an Obolo Order or not; done journeys have all three', () => {
    expect(planetLockOf('pluto', 7)).toEqual({ locked: true, note: '旅の8日目にひらく' });
    expect(planetLockOf('pluto', 8).locked).toBe(false);
    expect(planetLockOf('neptune', 8)).toEqual({ locked: true, note: '旅の9日目にひらく' });
    expect(planetLockOf('uranus', 9)).toEqual({ locked: true, note: '旅の10日目にひらく' });
    expect(planetLockOf('uranus', 10).locked).toBe(false);
    for (const p of ['pluto', 'neptune', 'uranus', 'venus', 'saturn']) {
      expect(planetLockOf(p, JOURNEY_PAYMENT).locked).toBe(false);
      expect(planetLockOf(p, JOURNEY_DONE).locked).toBe(false);
    }
    expect(planetIsOpen('venus', 3)).toBe(true);
  });
  it('the days after joining stay only for the accounts migration 0064 marked; everyone else has none', () => {
    expect(lap2Applies({})).toBe(false);
    expect(lap2Done({})).toBe(LAP2_DONE);
    expect(lap2Done({ 'd10.f_m_uranus_done': 'true' })).toBe(LAP2_DONE);
    const before = { [JOURNEY_EIGHT_KEY]: '1' };
    expect(lap2Applies(before)).toBe(true);
    expect(lap2Done(before)).toBe(0);
    expect(lap2Done({ ...before, 'l2.done': '2', 'l2.at': '2026-11-20T00:00:00Z' })).toBe(2);
    // their days are the ones of before, word for word (天王星 with クロコパトラ, 冥王星 with たこ焼きブラザー, 海王星 + the end)
    expect(scenes(AFTER_DAYS[0])).toEqual(['M-URANUS-S001', 'M-URANUS-S002']);
    expect(says(AFTER_DAYS[0])).toContain('クロコパトラ「あら。ようこそ、{neo}。わたくし、クロコパトラ。この町のマダムですわ。」');
    expect(says(AFTER_DAYS[1])).toContain('たこ焼きブラザー「冥王星は、物語の星だZE。」');
  });
});

describe('days 8–10: the planet first, then the Moon workshop (M-R349)', () => {
  const days: [string, Step[], RegExp][] = [
    ['8', DAY8_BEFORE, /物語/],
    ['9', DAY9_BEFORE, /ゲーム/],
    ['10', DAY10_BEFORE, /グッズ/],
    ['8 (new home)', DAY8_BEFORE_MR403, /物語/],
  ];
  for (const [day, steps, kind] of days)
    it(`day ${day}: the 88 minutes run from the landing (M-R359), stop in the workshop where OBOLON teaches (TOLD); the day ends on the Moon (M-R352)`, () => {
      const teach = steps.findIndex((s) => s.t === 'say' && s.who === 'OBOLON' && /\{name\}は、ついに、.+を、作れるようになる。/.test(s.text) && kind.test(s.text));
      expect(steps[teach + 1]).toEqual({ t: 'set', key: MAKE_TOLD, value: 'true' });
      const arrive = steps.findIndex((s) => s.t === 'arrive');
      const go = steps.findIndex((s) => s.t === 'say' && s.text === '工房に行こう！');
      expect(arrive).toBeLessThan(go);
      expect(go).toBeLessThan(teach);
      const clocks = steps.flatMap((s, i) => (s.t === 'clock' ? [{ i, on: s.on }] : []));
      expect(clocks[0]).toMatchObject({ on: true });
      // M-R359: counted from the rocket's arrival on the planet (not during the flight)
      expect(clocks[0].i).toBe(arrive + 1);
      const off = clocks.find((c) => !c.on)!;
      expect(off.i).toBeGreaterThan(go);
      expect(off.i).toBeLessThan(teach);
      // M-R352: no way back to the planet — the clock stays off, the three sends, the night on the Moon
      expect(clocks.slice(clocks.indexOf(off) + 1)).toEqual([]);
      const send = steps.find((s) => s.t === 'choice' && s.key.startsWith('f_send_scope_'));
      expect(send?.t === 'choice' && send.options.map((o) => o.label)[1]).toBe('ダチに飛ばす');
      expect(steps.some((s) => s.t === 'still' && s.image === 's/moon-night')).toBe(true);
    });
  it('Pluto: one of the sky’s lights is read before the library (the sample), on both versions', () => {
    for (const d of [DAY8_BEFORE, DAY8_BEFORE_MR403]) {
      const sky = d.findIndex((s) => s.t === 'notice' && s.text === '空の灯りをタップすると、その物語が読めます');
      expect(sky).toBeGreaterThan(-1);
      expect(sky).toBeLessThan(d.findIndex((s) => s.t === 'say' && s.text.startsWith('こちらが、{neo}の図書館。')));
    }
  });
  it('Uranus: obolo商店 and MONBAN’s money talk before the making (M-URANUS-S001)', () => {
    const scene2 = DAY10_BEFORE.findIndex((s) => s.t === 'scene' && s.id === 'M-URANUS-S002');
    const money = DAY10_BEFORE.findIndex((s) => s.t === 'say' && s.text.startsWith('注文すれば…本物が'));
    expect(money).toBeGreaterThan(-1);
    expect(money).toBeLessThan(scene2);
    expect(DAY10_BEFORE.findIndex((s) => s.t === 'l2' && s.what === 'm-goods')).toBeGreaterThan(scene2);
  });
});
