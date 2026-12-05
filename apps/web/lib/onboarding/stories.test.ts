import { JOURNEY_PAYMENT } from '@obolo/shared';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hasMotion, PLANNED_MOTIONS } from './media';
import { DAY_TITLE, labelIndex, type Step } from './script';
import { FOREGROUNDS, SHOTS } from './shots';
import { AFTER_DAYS } from './after';
import { SYS002_ALONE } from './sys002';
import { DEFAULT_SKIP_LABEL, PREVIEW_ONLY, STORIES, STORIES_NEW_HOMES } from './stories';
import { MAKE_TOLD } from './workshop';
import { DAY3_BEFORE } from './day3';
import { DAY7_BEFORE_MR403 } from './day7';
import { TIME_UP_WORDS } from '@/components/onboarding/StoryExtras';

const all = { ...STORIES, ...PREVIEW_ONLY };
const kinds = (steps: Step[]) => steps.map((s) => s.t);
/** stills queued for Seedream (saved under public/onboarding/<dir>/<id>.jpg once painted) */
const artQueue = JSON.parse(readFileSync('../../design/story-art-queue.json', 'utf8')) as { dir: string; items: { id: string }[] };
const queuedStills = new Set(artQueue.items.map((x) => `${artQueue.dir.replace(/^onboarding\//, '')}/${x.id}`));

describe('all day scripts', () => {
  for (const [day, story] of Object.entries(all)) {
    it(`day ${day}: labels resolve, ends with end, every picture exists`, () => {
      const steps = story.steps;
      for (const s of steps) {
        if (s.t === 'goto') expect(() => labelIndex(steps, s.id)).not.toThrow();
        if (s.t === 'pause') expect(() => labelIndex(steps, s.resume)).not.toThrow();
        if (s.t === 'age') expect(() => labelIndex(steps, s.skip)).not.toThrow();
        if (s.t === 'choice') for (const o of s.options) if (o.goto) expect(() => labelIndex(steps, o.goto!)).not.toThrow();
        // a still exists, or is queued to be painted (design/story-art-queue.json)
        if (s.t === 'still') expect(existsSync(`public/onboarding/${s.image}.jpg`) || queuedStills.has(s.image), s.image).toBe(true);
        // days 1–3 are built for real: every motion exists or is planned and being made (PLANNED_MOTIONS)
        if (Number(day) <= 3 && (s.t === 'video' || s.t === 'loop' || s.t === 'bgvideo')) expect(hasMotion(s.motion) || PLANNED_MOTIONS.has(s.motion), String(s.motion)).toBe(true);
      }
      expect(steps[steps.length - 1]).toEqual({ t: 'end' });
    });
  }

  it('the first journey is eleven days (M-R341: 8 Pluto, 9 Neptune, 10 Uranus, 11 the Sun); only days 1 and 2 have their own skip labels (the button itself: journeyWaitSkippable, client 2026-11-28)', () => {
    expect(Object.keys(STORIES).map(Number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(JOURNEY_PAYMENT).toBe(11);
    const labels = Object.fromEntries(Object.entries(STORIES).map(([d, s]) => [d, s.skipLabel]));
    expect(labels).toEqual({ 1: DEFAULT_SKIP_LABEL, 2: 'もちろん、明日まで待てない', 3: undefined, 4: undefined, 5: undefined, 6: undefined, 7: undefined, 8: undefined, 9: undefined, 10: undefined, 11: undefined });
    expect(DEFAULT_SKIP_LABEL).toBe('明日まで待てない');
    expect(STORIES[JOURNEY_PAYMENT].steps.some((s) => s.t === 'order')).toBe(true);
  });
});

describe('day 1 (story 2026-10-14)', () => {
  const steps = STORIES[1].steps;
  it('asks the name (no age), and MONBAN offers the ticket; the riddles, the gem and the letter are not on day 1 (story 2026-10-15)', () => {
    const t = kinds(steps);
    expect(t).not.toContain('age');
    expect(t).not.toContain('riddles');
    expect(t).not.toContain('letter');
    const c = steps.find((s) => s.t === 'choice' && s.key === 'f_d01_ticket');
    expect(c?.t === 'choice' && c.options.map((o) => o.label)).toEqual(['切符を受け取る', '受け取らない']);
    // the inviter's own words are on the invitation card itself (set in code, only when written)
    expect(steps.some((s) => s.t === 'invitation')).toBe(true);
  });
  it('goes from the name on to 「ここは、宇宙秘密結社だ。」 (client 2026-10-15; M-R350: OBOLON says the name first)', () => {
    const n = steps.findIndex((s) => s.t === 'name');
    expect(steps[n - 1]).toMatchObject({ t: 'say', text: 'お前のことは、なんて呼べばいい？' });
    expect(steps[n]).toMatchObject({ placeholder: '呼び名orニックネーム' });
    expect(steps.slice(n + 1, n + 4).map((s) => (s.t === 'say' ? s.text : s.t))).toEqual(['{name}、、、か。', '、、、いい名前だ。', 'ここは、宇宙秘密結社だ。']);
  });
  it('the client corrections of 2026-10-20: the gate line while it opens, the temple title, MONBAN before the ticket', () => {
    const g = steps.findIndex((s) => s.t === 'bgvideo' && s.motion === 11);
    expect(steps[g + 1]).toMatchObject({ t: 'say', text: '門をくぐり、地球の神殿に行け…。' });
    const v12 = steps.find((s) => s.t === 'video' && s.motion === 12);
    expect(v12?.t === 'video' && v12.captions?.[0].text).toBe('地球の神殿に着いた');
    const k = steps.findIndex((s) => s.t === 'say' && s.text === 'それより先はObolo Orderしか知ることができない。');
    expect(steps[k + 1]).toMatchObject({ t: 'say', text: 'ただ、お前はObolo Orderに招待されてここに来た。' });
    expect(steps[k + 2]).toMatchObject({ t: 'say', text: 'だから知る権利がある。' });
    // the loops behind MONBAN no longer fade to black where they loop
    expect(steps.some((s) => s.t === 'loop' && (s.motion === 9 || s.motion === 28))).toBe(false);
  });
  it('has no guide KIMORIN on day 1', () => {
    expect(steps.some((s) => s.t === 'say' && s.who === 'KIMORIN')).toBe(false);
    expect(steps.some((s) => s.t === 'say' && /案内人/.test(s.text))).toBe(false);
  });
});

describe('day 2: KIMORIN, then the Moon (story 2026-10-14)', () => {
  const steps = STORIES[2].steps;
  it('KIMORIN appears behind you at the gate, as an invited guest', () => {
    const first = steps.findIndex((s) => s.t === 'say' && s.who === 'KIMORIN');
    expect(steps[first]).toMatchObject({ text: '待ちなさい。' });
    expect(steps.some((s) => s.t === 'say' && s.text.includes('天才発明家'))).toBe(true);
  });
  it('the gate (M-R334): MONBAN out of the smoke, the ticket shown, the gate opens, 「地球の神殿に行け…」 — and only then 「待ちなさい。」', () => {
    const at = (f: (s: Step) => boolean) => steps.findIndex(f);
    const say = (text: string) => at((s) => s.t === 'say' && s.text === text);
    const line = at((s) => s.t === 'loop' && s.motion === 'd1-gate-loop');
    const monban = at((s) => s.t === 'video' && s.motion === 'd1-monban');
    const ask = say('来たか…切符は持ってきたか？');
    const show = at((s) => s.t === 'action' && s.label === '切符を見せる');
    const give = at((s) => s.t === 'video' && s.motion === 'd2-ticket-give');
    const open = at((s) => s.t === 'bgvideo' && s.motion === 11);
    const go = say('地球の神殿に行け…その奥に、ロケットがある…');
    const wait = say('待ちなさい。');
    const who = say('誰だお前…。');
    const invite = say('……なんだ、招待か。');
    // client 2026-11-29: into the temple on day 1's film, from just past the gate to OBOLON's light, then his loop
    const through = at((s) => s.t === 'action' && s.label === '地球の神殿に向かう');
    const into = at((s) => s.t === 'video' && s.motion === 12 && s.from === 2.6);
    expect(steps.slice(into, into + 3)).toEqual([{ t: 'video', motion: 12, from: 2.6 }, { t: 'fore', layers: 'kimorin-walk' }, { t: 'loop', motion: 13 }]);
    expect(steps.slice(through, into).some((s) => s.t === 'still')).toBe(false);
    expect([line, monban, ask, show, give, open, go, wait, who, invite, through, into].every((x, k, a) => x > -1 && (k === 0 || x > a[k - 1]))).toBe(true);
    // his entrance is held only briefly: one still after the look back, then he talks (the walk-up and the long reveal are cut)
    expect(steps.some((s) => s.t === 'video' && (s.motion === 'd2-kimorin-walkup' || s.motion === 'd2-reveal'))).toBe(false);
    const between = steps.slice(wait + 1, say('なんですか、この怪しい建物は。'));
    // no generated video from here to the rocket (client 2026-11-28), and his full figure is not shown (client 2026-11-29);
    // client playtest 2026-11-30: from the black straight to his mouth in the dark, already for 「待ちなさい。」, and no
    // other picture between it and 「なんですか…」 (a wrong one flashed there)
    expect(between.filter((s) => s.t === 'video' || s.t === 'bgvideo' || s.t === 'still' || s.t === 'sprite' || s.t === 'wait')).toEqual([]);
    // through the gate on day 1's film, cut just past the archway, then black (client 2026-11-29)
    expect(steps.slice(go + 1, wait)).toEqual([{ t: 'video', motion: 12, until: 2.6 }, { t: 'black' }, { t: 'bgm', track: null, fade: 0.3 }, { t: 'still', image: 's/d2-kimorin-mouth-only', clear: true, fade: 0.5 }]); // and no music under 「待ちなさい。」 (client 2026-11-29)
    // the crane's flight to HQ is back before the gate (client 2026-11-28), after the ticket's 〔本部へ向かう〕
    const fly = at((s) => s.t === 'video' && s.motion === '5-f');
    const arrive = at((s) => s.t === 'video' && s.motion === 'd1-arrive');
    expect(fly).toBeGreaterThan(at((s) => s.t === 'action' && s.label === '本部へ向かう'));
    expect(arrive).toBe(fly + 2);
    expect(arrive).toBeLessThan(line);
  });
  it('「待ちなさい。」 to 〔ロケットに乗る〕 with pictures (client 2026-11-28): no video, every shot exists, no stairs down, OBOLON / MONBAN over KIMORIN\'s shoulder', () => {
    const from = steps.findIndex((s) => s.t === 'say' && s.text === '待ちなさい。');
    const to = steps.findIndex((s) => s.t === 'action' && s.label === 'ロケットに乗る');
    const span = steps.slice(from, to + 1);
    // the one exception (client playtest 2026-11-28): the universe in the Earth temple is day 1's films 14 → 15, with
    // KIMORIN's back in front
    // and (client 2026-11-29) the walk into the temple is day 1's film 12 from just past the gate, then OBOLON's loop 13
    // and (client 2026-11-29) KIMORIN's walk up to us after the invitation, his old film d2-kimorin-face
    expect(span.filter((s) => s.t === 'video' || s.t === 'bgvideo' || s.t === 'loop')).toEqual([
      { t: 'video', motion: 'd2-kimorin-face' },
      { t: 'video', motion: 12, from: 2.6 },
      { t: 'loop', motion: 13 },
      { t: 'bgvideo', motion: 14, then: [15], dissolve: 1.2 }, // day 2: at its own speed, dissolving in from the still (client 2026-12-01)
    ]);
    const sky = span.findIndex((s) => s.t === 'bgvideo');
    expect(span[sky - 1]).toEqual({ t: 'fore', layers: 'kimorin-watch' });
    for (const l of Object.values(FOREGROUNDS).flat()) expect(existsSync(`public/onboarding/${l.src}.webp`), l.src).toBe(true);
    for (const s of span) if (s.t === 'still' && s.shot) expect(SHOTS[s.shot], s.shot).toBeDefined();
    for (const s of Object.values(SHOTS)) for (const l of (s.layers ?? []).filter((x) => !x.src.startsWith('@'))) expect(existsSync(`public/onboarding/${l.src}.webp`), l.src).toBe(true);
    expect(JSON.stringify(span)).not.toMatch(/d2-floor-open|d2-descend|launch-pit|monban-pit|obolon-pit/);
    // on the plaza: OBOLON's and MONBAN's lines over KIMORIN's shoulder, KIMORIN's on the reverse
    const shotOf = (k: number) => {
      for (let j = k; j >= 0; j--) if (steps[j].t === 'still') return (steps[j] as Extract<Step, { t: 'still' }>).shot;
    };
    const plaza = steps.findIndex((s) => s.t === 'still' && s.shot === 'plaza-wide');
    for (let k = plaza; k < to; k++) {
      const s = steps[k];
      if (s.t !== 'say') continue;
      const shot = shotOf(k) ?? '';
      if (s.who === 'MONBAN') expect(shot, s.text).toMatch(/^(ots-|gem-monban)/);
      if (s.who === 'OBOLON') expect(shot, s.text).toMatch(/^(ots-|plaza-low)/);
      if (s.who === 'KIMORIN') expect(shot, s.text).toMatch(/^(reverse|gem-kimorin|plaza-after)$/);
    }
  });
  it('the launch pit (M-R334): 「キモリンのもある」, the cosmos legend, KIMORIN 「コスモスへ！」 and MONBAN 「月だ」 (client 2026-12-04)', () => {
    const says = steps.filter((s): s is Extract<Step, { t: 'say' }> => s.t === 'say');
    expect(says.some((s) => s.who === 'MONBAN' && s.text === 'キモリンのもある')).toBe(true);
    expect(says.some((s) => s.text === 'お前のもある')).toBe(false);
    const seq = says.map((s) => `${s.who}:${s.text}`);
    const k = seq.indexOf('KIMORIN:いや今教えてくださいよ。');
    expect(seq.slice(k + 1, k + 5)).toEqual([
      'MONBAN:コスモスを見つけよ。そこに、お前の宝がある。',
      'KIMORIN:え！？宝があるんですか？',
      'MONBAN:そうだ。',
      'KIMORIN:よし、コスモスいっぱい見つけよ！',
    ]);
    const g = seq.indexOf('KIMORIN:それでは{name}さん、私たちも行きましょう。');
    expect(seq.slice(g, g + 3)).toEqual(['KIMORIN:それでは{name}さん、私たちも行きましょう。', 'KIMORIN:コスモスへ！', 'MONBAN:月だ']);
    expect(seq.some((s) => s.includes('行ってこい'))).toBe(false);
  });
  it('the Moon temple is the short one (M-R348 / M-R350, client 2026-11-29): 魔法の星、月へようこそ, the joke, the magic of a new look, KIMORIN to the water', () => {
    const k = steps.findIndex((s) => s.t === 'say' && s.text === '、、、きたか。魔法の星、月へ、ようこそ。');
    const says = steps.slice(k).filter((s): s is Extract<Step, { t: 'say' }> => s.t === 'say').slice(0, 11).map((s) => `${s.who}:${s.text}`);
    expect(says).toEqual([
      'OBOLON:、、、きたか。魔法の星、月へ、ようこそ。',
      'KIMORIN:魔法の星？',
      'OBOLON:そうだ。月では、、、魔法が使えるんだ。',
      'KIMORIN:え？　流石にそれは、ジョークですよね？',
      'OBOLON:ジョークじゃない。{name}たちも、魔法を使えるようになる。',
      'KIMORIN:え？　そうなの？　魔法って、例えば、どんな魔法ですか？',
      'OBOLON:そうだな、、、せっかく、宇宙旅行に来たんだ。',
      'OBOLON:、、、ペルソナ魔法を、唱えてみよう。',
      'KIMORIN:ペルソナ魔法？',
      'OBOLON:宇宙での、もう一人の自分に、変身する魔法だ。',
      'OBOLON:では、KIMORIN、この魔法の水の前に来てほしい。',
    ]);
    // the reason lines and his lab boast are gone
    expect(JSON.stringify(steps)).not.toMatch(/そのままの姿では、外で話せない|新しい姿に、なってもらう|研究所の方が、広い|この月の神殿なら/);
    // one place, the Bati chat's bowl (client 2026-11-29): every still from the arrival to the line before the look is
    // s/moon-bowl or its painted reverse (s/bw-kimorin, 2026-11-30), and each of KIMORIN's lines is on his solo framing
    // (never beside OBOLON)
    const end = steps.findIndex((s) => s.t === 'say' && s.text === '、、、{name}も、ペルソナ魔法を、唱えよう。');
    const part = steps.slice(k - 1, end);
    expect(part.filter((s) => s.t === 'still').every((s) => s.t === 'still' && (s.image === 's/moon-bowl' || s.image === 's/bw-kimorin'))).toBe(true);
    let shot = '';
    for (const s of part) {
      if (s.t === 'still') shot = s.shot ?? '';
      if (s.t === 'black') shot = 'black';
      if (s.t === 'say' && s.who === 'KIMORIN') expect([s.text, shot === 'bw-kimorin' || shot === 'black']).toEqual([s.text, true]);
    }
    // 〔画面が暗転。背景は黒、声だけ〕
    const back = steps.findIndex((s) => s.t === 'say' && s.text === 'やっぱり、戻してください。');
    expect(steps[back - 1]).toEqual({ t: 'black' });
    // the trick question, the SNS talk and the second press are gone; Pinpon 2.5 is shown at the gate
    expect(JSON.stringify(steps)).not.toMatch(/引っかけ問題|SNSに書いても|12回目です|最初は、いっぱい望みすぎないほうがいい/);
    // client 2026-11-29: the answer in two bubbles, the music stopped before 「キリンです。」
    const gate = steps.findIndex((s) => s.t === 'say' && s.text === '見てわかりませんか？　どっからどう見ても、、、');
    expect(steps[gate + 1]).toEqual({ t: 'bgm', track: null, fade: 0.3 });
    expect(steps[gate + 2]).toEqual({ t: 'say', who: 'KIMORIN', text: 'キリンです。' });
    expect(steps[gate + 3]).toEqual({ t: 'se', sound: 'pinpon' });
    expect(steps.slice(gate, gate + 9).filter((s) => s.t === 'still').map((s) => (s as { image: string }).image)).toEqual(['s/pp-hand', 's/pp-head']);
  });
  it('the egg: the visitor picks one, KIMORIN⭐︎ gets the other; ♀ / ♂ is not told before the birth (M-R334)', () => {
    const c = steps.find((s) => s.t === 'choice' && s.key === 'egg');
    expect(c?.t === 'choice' && c.options.map((o) => o.label)).toEqual(['月のたまご', '太陽のたまご']);
    const k = steps.findIndex((s) => s.t === 'choice' && s.key === 'egg');
    expect(steps.some((s) => s.t === 'notice' && s.text.startsWith('どちらのたまごからも'))).toBe(false); // the note is gone (client 2026-11-29)
    // nothing of the day says girl-leaning / boy-leaning, and no line or note carries the mark (it is drawn by the screen)
    expect(JSON.stringify(steps)).not.toMatch(/女の子寄り|男の子寄り|♀|♂/);
    expect(steps.filter((s) => s.t === 'set' && s.key === 'f_egg').map((s) => s.t === 'set' && s.value)).toEqual(['moon', 'sun']);
    const b = steps.filter((s): s is Extract<Step, { t: 'branch' }> => s.t === 'branch' && s.key === 'f_egg');
    // the gem, KIMORIN⭐︎'s egg (its pinpon and うんちピンポンくん), then the visitor's own egg hatching (M-R207: on day 2 again)
    // (client playtest 2026-11-30: the visitor's own egg is on screen while they say the food: food-egg-sun / -moon)
    expect(b.map((x) => x.cases.sun)).toEqual(['gem-sun', 'pinpon-earth', 'unpon-earth', 'food-egg-sun', 'hatch-sun']);
    // the shell no longer becomes a small egg (client 2026-11-29); the card after the name
    const t = steps.map((s) => s.t);
    expect(steps.some((s) => s.t === 'fx' && s.fx === 'shell-egg')).toBe(false);
    expect(t.indexOf('baticard')).toBeGreaterThan(t.indexOf('batiname'));
  });
  it('the order of the Moon (M-R350): why the look → KIMORIN’s dragon → the own look → its closing beat → the food → うんち → うんちピンポンくん → {name}’s food → {bati} → its name → the voice → the bowl → 進化 → the chat; no name asked', () => {
    const t = kinds(steps);
    expect(t).not.toContain('riddles');
    const scenes = steps.filter((s): s is Extract<Step, { t: 'scene' }> => s.t === 'scene').map((s) => s.id);
    expect(scenes.slice(scenes.indexOf('D03-S003'))).toEqual(['D03-S003', 'D03-S004', 'D03-S004d', 'D03-S005', 'D03-S008', 'D03-S009']);
    const at = (f: (s: Step) => boolean) => steps.findIndex(f);
    const say = (text: string) => at((s) => s.t === 'say' && s.text === text);
    const order = [
      at((s) => s.t === 'caption' && s.text === 'マナジェムを手に入れた'),
      say('あなた、{name}、という名前なのですね。'),
      say('ジョークじゃない。{name}たちも、魔法を使えるようになる。'),
      say('では、KIMORIN、この魔法の水の前に来てほしい。'),
      at((s) => s.t === 'video' && s.motion === 'd2-dragon'),
      say('やっぱり、戻してください。'),
      say('、、、{name}も、ペルソナ魔法を、唱えよう。'),
      t.indexOf('gacha'),
      at((s) => s.t === 'video' && s.motion === 'd2-kimorin-back-normal'),
      at((s) => s.t === 'caption' && s.text === 'ペルソナができた'),
      say('あなたの姿、とてもいいですね。、、、私も、この姿、とっても気に入っております。'),
      say('それでは、、、魔法の相方、バティを、誕生させよう。'),
      say('好きな食べ物を、教えてほしい。、、、まずは、KIMORINだ。'),
      say('……うんち。'),
      say('うんちピンポンくん！'),
      say('次は、、、{name}だ。好きな食べ物は？'),
      t.indexOf('egg'),
      t.indexOf('hatch'),
      t.indexOf('batiname'),
      // client 2026-12-01: {bati} says its name in its own voice; no step round after the four (its look is chosen there)
      say('ボクの名前は、{bati}！　{neo}、これからよろしくね！'),
      t.indexOf('baticard'),
      // client 2026-12-02: the talk at the bowl after the card (「こっちへ来い」…「うんちピンポンくんも…」) is cut
      t.indexOf('batitalk'),
    ];
    expect(order.every((x, k, a) => x > -1 && (k === 0 || x > a[k - 1])), JSON.stringify(order)).toBe(true);
    // M-R350: no name is asked on day 2 (the day-1 name is {neo}); the old naming scene and KIMORIN's later look are gone
    expect(t).not.toContain('neoname');
    expect(JSON.stringify(steps)).not.toMatch(/秘密結社用の、名前|KIMORIN⭐︎。|あなたも、よく似合っていますね|たった2工程で/);
    // M-R350 addendum: back from the dragon in the lab coat; the robe (kimorin-sun) only from the visitor's own look on
    const robe = steps.findIndex((s) => s.t === 'sprite' && [s.image].flat().includes('kimorin-sun'));
    expect(robe).toBeGreaterThan(-1);
    const back = say('やっぱり、戻してください。');
    expect(steps.slice(back, say('、、、{name}も、ペルソナ魔法を、唱えよう。')).some((s) => s.t === 'still' && s.image === 's/bw-kimorin' && s.shot === 'bw-kimorin')).toBe(true);
    // うんちピンポンくん is not born yet at the dragon: OBOLON casts, nobody says ピンポーン before the egg
    expect(steps.slice(0, say('……うんち。')).some((s) => s.t === 'say' && s.who === 'うんちピンポンくん')).toBe(false);
    // M-R348: the food question right after the mana gem (no 「愛、と言っても…」); 「何と話しかければ」 is gone — but KIMORIN's
    // 「ア、、、アイ//？」 is back between them (client 2026-11-29)
    expect(steps.slice(say('この卵にマナと、愛が、加われば、、、{name}だけの旅の相方、バティが、生まれる。') + 1, say('好きな食べ物を、教えてほしい。、、、まずは、KIMORINだ。')).filter((s) => s.t === 'say')).toEqual([{ t: 'say', who: 'KIMORIN', text: 'ア、、、アイ//？' }, { t: 'say', who: 'OBOLON', text: '愛といっても、そんなに構えなくていい。' }]); // client playtest 2026-11-30
    expect(JSON.stringify(steps)).not.toMatch(/なんて話しかければいいか|たまごに、、、声を、聞かせてやれ|相方は、お前たちの声から、生まれる/);
    // the animal question and the redraw of the old look screen are gone
    expect(t).not.toContain('look');
    expect(JSON.stringify(steps)).not.toMatch(/何の動物に、アレンジする|好きな動物を、思い浮かべろ/);
    // Bluena is given on the morning of day 3 (M-R207/M-R212)
    expect(steps.some((s) => s.t === 'say' && s.text.includes('作るのは、月。しまうのは、Bluena。'))).toBe(false);
  });
  it('no {bati} round after the four (client 2026-12-01); one’s own look is the planet gacha, OBOLON casts it', () => {
    expect(steps.some((s) => s.t === 'evolve')).toBe(false);
    expect(JSON.stringify(steps)).not.toMatch(/\{bati\}の姿を、変え|これが、ぼくの姿だね/);
    const live = steps.find((s): s is Extract<Step, { t: 'say' }> => s.t === 'say' && s.who === 'バティ' && !!s.live);
    expect(live?.text).toBe('ボクの名前は、{bati}！　{neo}、これからよろしくね！');
    const gacha = steps.find((s): s is Extract<Step, { t: 'gacha' }> => s.t === 'gacha');
    // M-R350: OBOLON casts the first look ({bati} is not born yet)
    expect(gacha?.spell.who).toBe('OBOLON');
    // M-R363: no small explanation or mana figure after the confirmed look (the mana is still taken)
    const k = steps.findIndex((s) => s.t === 'gacha');
    expect(steps[k + 1]).not.toMatchObject({ t: 'notice' });
    expect(JSON.stringify(steps)).not.toMatch(/プロフィールになった|何かを答える時|マナジェム −/);
    expect(steps.slice(steps.findIndex((s) => s.t === 'scene' && s.id === 'D03-S009')).some((s) => s.t === 'notice')).toBe(false);
  });
  it("M-R338: no restyle in the chat any more — the looks stay until Obolo Order; then OBOLON's lookups and the free questions", () => {
    const t = kinds(steps);
    expect(t).not.toContain('magic');
    expect(t).not.toContain('batilook');
    expect(JSON.stringify(steps)).not.toMatch(/これで、決まり？|ボクの見た目も、\{neo\}の好きにして|この姿、気に入った/);
    const k = steps.findIndex((s) => s.t === 'scene' && s.id === 'D03-S008');
    // {bati}'s 「ねえ、{neo}！　ボクたち、新しい姿になったね！」 is cut (client 2026-11-29), and the notice on the looks (M-R363)
    expect(JSON.stringify(steps)).not.toContain('新しい姿になったね');
    expect(steps.slice(k, t.indexOf('batitalk')).some((s) => s.t === 'notice')).toBe(false);
    expect(JSON.stringify(steps)).not.toContain('しばらくこのまま');
    expect(steps.some((s) => s.t === 'set' && s.key === 'f_d03_bati_look' && s.value === 'true')).toBe(true);
    const research = steps.findIndex((s) => s.t === 'say' && s.text === '『サーチ魔法』は、、、調べる魔法だ。');
    expect(research).toBeGreaterThan(k);
    expect(research).toBeLessThan(t.indexOf('batitalk'));
    const wait = steps.findIndex((s) => s.t === 'say' && s.text === '明日は、、、別の惑星に、行く。');
    expect(wait).toBeGreaterThan(t.indexOf('batitalk'));
    // M-R362: the countdown after day 2 — one button only (〔もちろん、明日まで待てない〕), no note, no 〔{bati}と話す〕
    expect(STORIES[2].waitNote).toBeUndefined();
    expect(STORIES[2].waitBati).toBe(false);
    expect(STORIES[2].skipLabel).toBe('もちろん、明日まで待てない');
    expect(JSON.stringify(steps)).not.toMatch(/まだ、ぜんぜん眠くない|いっぱい、おしゃべりしよ/);
    expect(steps.some((s) => s.t === 'say' && s.text === '明日は、、、別の惑星に、行く。')).toBe(true);
    // M-R380: no free talk invitation, no 「覚えといて」
    expect(JSON.stringify(steps)).not.toMatch(/いくらでも、話していい|覚えといて/);
  });
  it("day 1's countdown waits for the ticket; the other days keep the default words (client 2026-11-28)", () => {
    expect(STORIES[1].untilText).toBe('宇宙行きの切符が届くまで');
    for (const d of Object.keys(STORIES).map(Number)) if (d !== 1) expect(STORIES[d].untilText).toBeUndefined();
  });
  it('shows no day numbers to members: day titles are passed by, no notice or answer names a day (client 2026-11-28)', () => {
    const all = [...Object.values(STORIES), ...Object.values(PREVIEW_ONLY)].flatMap((d) => d.steps).concat(...AFTER_DAYS, SYS002_ALONE);
    for (const s of all) {
      if (s.t === 'caption' && /\d+日目/.test(s.text)) expect(s.text).toMatch(DAY_TITLE);
      if (s.t === 'notice') expect(s.text).not.toMatch(/\d+日目/);
      // M-R403: SYS-S002's 〔11日目に決める〕 names the Eclipse day, as the script has it (P02/c03)
      if (s.t === 'choice') for (const o of s.options) if (o.label !== '11日目に決める') expect(o.label).not.toMatch(/\d+日目/);
    }
  });
  it('no day starts with the email check 〔扉の合言葉〕 (client 2026-11-28: day 2, then days 3–11)', () => {
    for (const st of [...Object.values(STORIES), ...Object.values(STORIES_NEW_HOMES)]) expect('auth' in st).toBe(false);
    // the day's screen asks for no address or code; signing in elsewhere stays on the entry screen
    const day = readFileSync('components/onboarding/StoryDay.tsx', 'utf8');
    expect(day).not.toMatch(/requestCode|\.verify\(/);
    expect(readFileSync('components/onboarding/EntryScreen.tsx', 'utf8')).toMatch(/requestCode[\s\S]*\.verify\(/);
  });
  it('KIMORIN wears the sunglasses look after the dragon', () => {
    const dragon = steps.findIndex((s) => s.t === 'video' && s.motion === 'd2-dragon');
    expect(dragon).toBeGreaterThan(-1);
    const after = steps.slice(dragon + 1).filter((s): s is Extract<Step, { t: 'sprite' }> => s.t === 'sprite');
    expect(after.some((s) => [s.image].flat().includes('kimorin-1'))).toBe(false);
    expect(after.some((s) => [s.image].flat().includes('kimorin-sun'))).toBe(true);
  });
});

// M-R366: the long day 3 of before (DAY3_BEFORE, the switch off); the light day is lib/onboarding/day3Light.test.ts
describe('day 3: Bluena and Saturn (story 2026-10-14)', () => {
  const steps = DAY3_BEFORE;
  it('MONBAN only speaks through Bluena’s square screen', () => {
    let open = false;
    // until SYS-S002 (becoming Obolo Order early), where MONBAN meets you at the Earth temple
    for (const s of steps.slice(0, steps.findIndex((x) => x.t === 'scene' && x.id === 'SYS-S002'))) {
      if (s.t === 'screen') open = s.open;
      if (s.t === 'say' && s.who === 'MONBAN') expect(open).toBe(true);
    }
  });
  it('Bluena in the morning, the rocket and Saturn, then the first kororins made in the Moon workshop and sent with a scope; the day ends on the Moon (M-R352)', () => {
    const t = kinds(steps);
    expect(t).not.toContain('seal');
    // {bati} was born on day 2 (M-R207): no hatching on day 3; nothing is made on Saturn (M-R208)
    expect(t).not.toContain('hatch');
    expect(t).not.toContain('saturn');
    const bluena = steps.findIndex((s) => s.t === 'set' && s.key === 'f_d04_bluena');
    expect(bluena).toBeGreaterThan(-1);
    expect(steps.findIndex((s) => s.t === 'say' && s.text.includes('作るのは、月。しまうのは、Bluena。'))).toBeLessThan(t.indexOf('atelier'));
    expect(steps.find((s) => s.t === 'atelier')).toMatchObject({ kind: 'voice' });
    const fly = steps.findIndex((s) => s.t === 'choice' && s.key === 'f_send_scope_d04');
    expect(t.lastIndexOf('atelier')).toBeLessThan(fly);
    expect(steps[fly].t === 'choice' && steps[fly].options.map((o) => o.label)).toEqual(['土星に飛ばす', 'ダチに飛ばす', 'マイレコードに飛ばす']);
    // M-R349: the 88 minutes start as the rocket leaves the Moon in the morning (SYS-S001 ①), stop in the workshop (⑤)
    const scene = (id: string) => steps.findIndex((s) => s.t === 'scene' && s.id === id);
    const clocks = steps.flatMap((s, i) => (s.t === 'clock' ? [{ i, on: s.on }] : []));
    // M-R352: no gate back to the planet — the clock never comes on again that day
    expect(clocks.map((c) => c.on)).toEqual([true, false]);
    expect(clocks[0].i).toBeLessThan(scene('D04-S003'));
    expect(scene('D04-S003')).toBeLessThan(scene('D04-S005'));
    expect(scene('D04-S005')).toBeLessThan(scene('D04-S002b'));
    expect(clocks[1].i).toBeGreaterThan(scene('D04-S002b'));
    expect(clocks[1].i).toBeLessThan(t.indexOf('atelier'));
    // D04-S005c on the workshop's wall (Bluena's screen with Saturn), then the Moon plaza (D04-S007)
    expect(steps.slice(scene('D04-S005c'), scene('D04-S007')).some((s) => s.t === 'screen' && s.open && !!s.image)).toBe(true)
    // ⑥ (31e9f357): the 88 minutes' screen on day 3 and the one after the 88 minutes both say the day's new work waits
    const rule = '月の工房とBluenaは、いつでも使えます。ただし、その日の新しい作品は、また明日';
    expect(steps.some((s) => s.t === 'notice' && s.text.endsWith(rule))).toBe(true);
    // M-R401 review: the words after the 88 minutes no longer mention the workshop or Bluena
    expect(TIME_UP_WORDS.some((w) => w.includes('工房') || w.includes('Bluena'))).toBe(false);
    expect(steps.filter((s) => s.t === 'set' && s.key === 'f_send_scope_d04').map((s) => s.t === 'set' && s.value)).toEqual(['planet', 'dachi', 'mine']);
    // D04-S007: the inviter's 「やぁ！」 (text only), the telop, then the dachi talk — the オボロカード unlock point
    const dv = t.indexOf('dachivoice');
    const hi = steps.findIndex((s) => s.t === 'say' && s.who === '{inviter}' && s.text === 'やぁ！');
    const telop = steps.findIndex((s) => s.t === 'caption' && s.text === '{inviter}がダチになった');
    expect(hi).toBeGreaterThan(scene('D04-S007'));
    expect(hi).toBeLessThan(telop);
    expect(telop).toBeLessThan(dv);
    expect(steps[dv]).toMatchObject({ t: 'dachivoice', unlock: true });
    expect(steps[dv]).not.toHaveProperty('fallback');
    expect(steps[dv + 1]).toMatchObject({ t: 'branch', key: 'f_d04_voice_reply', cases: { reply: 'reply' }, otherwise: 'reply-later' });
    // M-R356: after the dachi talk, {bati} introduces オボロカード, then 〔オボロカードを見る／あとで〕 — 見る opens the card sheet
    const intro = steps.findIndex((s) => s.t === 'say' && s.text === '{neo}、ほかのダチも、オボロカードで呼べるよ！');
    const pick = steps.findIndex((s) => s.t === 'choice' && s.key === 'f_d04_obolo_card');
    expect(intro).toBeGreaterThan(dv);
    expect(pick).toBeGreaterThan(intro);
    const c = steps[pick];
    expect(c.t === 'choice' && c.options.map((o) => o.label)).toEqual(['オボロカードを見る', 'あとで']);
    expect(steps[labelIndex(steps, 'card-see') + 1]).toEqual({ t: 'obolocard' });
    expect(labelIndex(steps, 'card-end')).toBeGreaterThan(labelIndex(steps, 'card-see'));
    expect(pick).toBeLessThan(steps.findIndex((s) => s.t === 'caption' && s.text === 'その夜'));
    expect(t.indexOf('ticket')).toBeGreaterThan(t.indexOf('clock'));
    // M-R274: no MONBAN transmission at the end of day 3 (no early/later choice, no SYS-S002 from here)
    expect(steps.some((s) => s.t === 'choice' && s.key === 'f_join_early')).toBe(false);
    expect(steps.some((s) => s.t === 'scene' && s.id === 'SYS-S002')).toBe(false);
  });
});

describe('days 3–7: the planet first, then made in the Moon workshop, sent with a scope, the day ends on the Moon (M-R208, M-R349, M-R352)', () => {
  const plan: [number, string, string, string][] = [
    [3, 'voice', 'f_send_scope_d04', 'マイレコード'],
    // (days 4–6 are one block in day 3's shape since M-R401: lib/onboarding/days456.test.ts; days 7–10 since M-R403:
    // lib/onboarding/days7to10.test.ts — day 7 of before is DAY7_BEFORE_MR403)
    [7, 'radio', 'f_send_scope_d07v', 'マイラジオ局'],
  ];
  for (const [day, kind, flag, own] of plan) {
    it(`day ${day}: the rocket in the morning, {bati}「工房に行こう！」, OBOLON teaches in the workshop, the ${kind} is made in {bati}'s chat, ${flag} = planet / dachi / mine, ${own} on the wall, the night on the Moon`, () => {
      const steps = day === 3 ? DAY3_BEFORE : DAY7_BEFORE_MR403;
      const t = kinds(steps);
      const teach = steps.findIndex((s) => s.t === 'say' && s.who === 'OBOLON' && /\{name\}は、ついに、.+を、作れるようになる。/.test(s.text));
      expect(teach).toBeGreaterThan(-1);
      // SYS-S001 ⑥: the kind opens at OBOLON's line
      expect(steps[teach + 1]).toEqual({ t: 'set', key: MAKE_TOLD, value: 'true' });
      // ① the count starts at the morning's rocket, before the planet; ⑤ it stops in the workshop and goes on after
      const clocks = steps.flatMap((s, i) => (s.t === 'clock' ? [{ i, on: s.on }] : []));
      expect(clocks.map((c) => c.on)).toEqual([true, false]);
      const go = steps.findIndex((s) => s.t === 'say' && s.who === 'バティ' && s.text === '工房に行こう！');
      expect(clocks[0].i).toBeLessThan(go);
      expect(go).toBeLessThan(clocks[1].i);
      expect(clocks[1].i).toBeLessThan(teach);
      const made = steps.findIndex((s) => s.t === 'atelier' && s.kind === kind);
      expect(made).toBeGreaterThan(teach);
      const fly = steps.findIndex((s) => s.t === 'choice' && s.key === flag);
      expect(fly).toBeGreaterThan(made);
      expect(steps.filter((s) => s.t === 'set' && s.key === flag).map((s) => s.t === 'set' && s.value)).toEqual(['planet', 'dachi', 'mine']);
      const opts = steps[fly].t === 'choice' ? steps[fly].options.map((o) => o.label) : [];
      expect(opts).toEqual([expect.stringMatching(/星に飛ばす$/), 'ダチに飛ばす', `${own}に飛ばす`]);
      // 'mine': {bati}'s line (M-R353)
      expect(steps.some((s) => s.t === 'say' && s.who === 'バティ' && s.text.startsWith(`${own}に、しまったよ。`))).toBe(true);
      // after sending: Bluena's screen on the workshop's wall, the stamp in it, the screen gone, the own-place note, the night
      const wall = steps.findIndex((s, i) => i > fly && s.t === 'screen' && s.open && !!s.image);
      expect(wall).toBeGreaterThan(fly);
      const stamp = steps.findIndex((s, i) => i > wall && s.t === 'ticket' && !!s.stamp);
      const gone = steps.findIndex((s, i) => i > stamp && s.t === 'screen' && !s.open);
      expect(stamp).toBeGreaterThan(wall);
      expect(gone).toBeGreaterThan(stamp);
      expect(steps[gone + 1]).toMatchObject({ t: 'notice', text: expect.stringContaining(`${own}には、ホームの地図から、いつでも遊びに行けます`) });
      expect(steps.slice(gone).some((s) => s.t === 'still' && s.image === 's/moon-night')).toBe(true);
      // no rocket home any more (M-R352)
      expect(steps.slice(fly).some((s) => s.t === 'se' && s.sound === 'rocket')).toBe(false);
      for (const p of ['saturn', 'jupiter', 'mercury', 'mars', 'venus']) expect(t).not.toContain(p);
    });
  }
  it('the removed flags are gone (M-R208/M-R210)', () => {
    const gone = ['f_d05_tree', 'f_d05_tree_parts', 'f_d06_island', 'f_d06_island_parts', 'f_d06_island_name', 'f_d06_know', 'f_d07_studio', 'f_d07_studio_parts', 'f_d07v_dj', 'f_d07v_set_done', 'f_d05_spell', 'f_d06_spell'];
    const keys = Object.values(STORIES).flatMap((s) => s.steps.flatMap((x) => (x.t === 'set' || x.t === 'choice' || x.t === 'branch' ? [x.key] : [])));
    for (const g of gone) expect(keys).not.toContain(g);
  });
});

describe('Venus (day 7, before M-R403)', () => {
  const steps = DAY7_BEFORE_MR403;
  it('the show made in the Moon workshop (D07V-S001b), then the booth and the fifth stamp on its wall; the night on the Moon (M-R352)', () => {
    const scenes = steps.flatMap((s) => (s.t === 'scene' ? [s.id] : []));
    expect(scenes).toEqual(['D07V-S001', 'D07V-S003', 'D07V-S001b', 'D07V-S002', 'D07V-S004']);
    const booth = steps.findIndex((s) => s.t === 'scene' && s.id === 'D07V-S004');
    expect(booth).toBeGreaterThan(steps.findIndex((s) => s.t === 'atelier'));
    const stamp = steps.findIndex((s) => s.t === 'ticket' && s.stamp === 'venus');
    expect(stamp).toBeGreaterThan(booth);
    expect(steps.slice(stamp).some((s) => s.t === 'still' && s.image === 's/moon-night')).toBe(true);
    expect(steps.slice(stamp).some((s) => s.t === 'still' && s.image === 's/venus-night')).toBe(false);
  });
});

describe('the Sun day (11 since M-R341; 8 in draft 21)', () => {
  const steps = STORIES[JOURNEY_PAYMENT].steps;
  it('〔エクリプスを受ける〕 leads to the payment; 〔今は、住人のままでいる〕 ends the journey as a resident', () => {
    const c = steps.findIndex((s) => s.t === 'choice' && s.key === 'f_d08_decide');
    const opts = steps[c].t === 'choice' ? steps[c].options : [];
    expect(opts.map((o) => o.label)).toEqual(['エクリプスを受ける', '今は、住人のままでいる']);
    const pay = labelIndex(steps, opts[0].goto!);
    expect(steps.slice(pay, pay + 8).find((s) => s.t === 'order')).toMatchObject({ t: 'order', cancel: 'back' });
    expect(steps.slice(c + 1).find((s) => s.t === 'end' || s.t === 'order')?.t).toBe('end');
  });
  it('no riddles or records any more; members who joined early take the short way (f_join_early)', () => {
    expect(steps.some((s) => s.t === 'seal' || s.t === 'film')).toBe(false);
    expect(steps.some((s) => s.t === 'branch' && s.key === 'f_join_early')).toBe(true);
    // M-R403: no Mars theatre message any more
    expect(steps.some((s) => s.t === 'caption' && s.text.includes('火星シアター'))).toBe(false);
  });
});
