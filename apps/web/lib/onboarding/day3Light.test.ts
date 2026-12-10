import { journeyWaitSkippable, waitStartOf, WAIT_FROM_KEY, WAIT_FROM_MAX_MS } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { D3_COUNTDOWN, DAY3, DAY3_LIGHT } from './day3';
import { DAY4_NEW_HOME } from './day4';
import { MVS } from './mv';
import { SATURN_MV_AUDIO_URL, SATURN_MV_VIDEO_URL } from './media';
import type { Step } from './script';
import { STORIES } from './stories';
import { NEW_PLANET_TEXT, clockText } from '@/components/onboarding/NewPlanetClock';

const at = (d: Step[], f: (s: Step, k: number) => boolean) => d.findIndex(f);
const says = (d: Step[]) => d.flatMap((s) => (s.t === 'say' ? [s.text] : []));
const sets = (d: Step[]) => d.flatMap((s) => (s.t === 'set' ? [`${s.key}=${s.value}`] : []));

describe('M-R366: day 3 made light (days 1–3 in one go)', () => {
  const d = DAY3_LIGHT;
  it('is the day played (the new homes are on)', () => {
    expect(DAY3).toBe(DAY3_LIGHT);
    expect(STORIES[3].steps).toBe(DAY3_LIGHT);
  });
  it('the morning without Bluena → 〔ロケットに乗る〕 → the finished Saturn MV (M-R398: the video on R2, played to its end) → straight onto the home', () => {
    expect(says(d).some((t) => t.includes('Bluena'))).toBe(false);
    expect(d.some((s) => s.t === 'caption' && s.text === 'Bluenaを手に入れた')).toBe(false);
    const board = at(d, (s) => s.t === 'action' && s.label === 'ロケットに乗る');
    const mv = at(d, (s) => s.t === 'mv');
    const home = at(d, (s) => s.t === 'homestage');
    expect(d[mv]).toEqual({ t: 'mv', id: 'saturn' });
    expect(board).toBeGreaterThan(0);
    expect(mv).toBeGreaterThan(board);
    // no lines, no notices (no oshi screen) between the button and the home
    expect(d.slice(board, home).some((s) => s.t === 'say' || s.t === 'notice' || s.t === 'caption')).toBe(false);
    expect(d[home]).toEqual({ t: 'homestage', stage: 'empty' });
    // M-R398: the video (muted) on its music's clock; no still cuts, no `end` at the old song's outro
    expect(MVS.saturn.video).toBe(SATURN_MV_VIDEO_URL);
    expect(MVS.saturn.src).toBe(SATURN_MV_AUDIO_URL);
    expect(SATURN_MV_VIDEO_URL).toBe('https://media.obolo.life/story/saturn-mv/saturn-mv-base-v3.mp4');
    expect(MVS.saturn.end).toBeUndefined();
    expect(MVS.saturn.duration).toBe(81.3);
    expect(MVS.saturn.cuts).toHaveLength(0);
    // the MV is over, then the step after it (mvend) goes on to D04-S003
    expect(d[mv + 1]).toEqual({ t: 'mvend' });
    expect(d[mv + 2]).toEqual({ t: 'scene', id: 'D04-S003' });
  });
  it('M-R421 Saturn: the 推しあい talk, the bond telop, five pops → the cypher by itself → five → the race → five → the cloud button in the spotlight → a plaza → three → black; the evening talk; the warp', () => {
    expect(d.some((s) => s.t === 'home')).toBe(false);
    const stages = d.flatMap((s) => (s.t === 'homestage' ? [s.stage] : []));
    expect(stages).toEqual(['empty', 'drop', 'pop', 'cypher', 'race', 'race', 'skybtn', 'raceland']);
    const st = (x: string) => at(d, (s) => s.t === 'homestage' && s.stage === x);
    const pops = (x: string) => (d[st(x)] as Extract<Step, { t: 'homestage' }>).pops;
    expect(pops('pop')).toBe(5);
    expect(pops('cypher')).toBe(5);
    expect(pops('raceland')).toBe(3);
    expect(d.filter((s) => s.t === 'homestage' && s.stage === 'race').map((s) => (s as Extract<Step, { t: 'homestage' }>).pops)).toEqual([0, 5]);
    const line = (t: string) => at(d, (s) => s.t === 'say' && s.text === t);
    const bond = at(d, (s) => s.t === 'caption' && s.text === 'スシモン、たこ焼きファミリーの推しになった');
    expect(line('声の星、土星へようこそ。')).toBeGreaterThan(st('empty'));
    expect(d[bond]).toMatchObject({ bond: true });
    expect(bond).toBeGreaterThan(line('そうですか。では、そうさせていただきます。'));
    expect(st('drop')).toBeGreaterThan(bond);
    // M-R421: no ▶ line, no protein, no pinch
    expect(says(d)).not.toContain('再生ボタンを押したら、サイファーモードに突入するワよ。');
    expect(says(d)).not.toContain('すみません、誰か、プロテイン持ってませんか？');
    expect(says(d)).not.toContain('2つの指で、画面をつまんでごらん。');
    expect(st('cypher')).toBe(st('pop') + 2);
    expect(line('カートに乗るワよ。')).toBeLessThan(st('race'));
    // the play's lines are said over it (no tap)
    for (const t of ['土星レーシングだゼ。街に転がってるコロリンを、取るんだゼ！', '上空に、飛ぶゼ。', '上空ボタンを、押すんだゼ。', '気になる広場に、降りるんだゼ。']) expect(d[line(t)], t).toMatchObject({ play: true });
    expect(d[st('skybtn')]).toMatchObject({ nudge: { who: 'たこ焼きブラザー', text: 'ボタンを、押すんだゼ！' } });
    const black = at(d, (s, k) => k > st('raceland') && s.t === 'black');
    expect(black).toBeGreaterThan(st('raceland'));
    expect(d.slice(black, line('どうだった、土星は。コロリンが何か、分かったか？')).find((s) => s.t === 'still')).toMatchObject({ image: 's/bg-saturn-brother-1' });
    // the warp: {bati} learns it, the chat asks 「月にワープ」, the warp, the Moon's great hall
    const ask = line('『月にワープ』って言ってくれたら、月に行くよ！');
    expect(d[ask + 1]).toMatchObject({ t: 'choice', voice: true, options: [{ label: '月にワープ' }] });
    const warp = at(d, (s) => s.t === 'warp');
    expect(warp).toBeGreaterThan(ask);
    expect(line('……すごいですね。')).toBeGreaterThan(warp);
    expect(sets(d)).toEqual(expect.arrayContaining(['f_d04_touched=true', 'f_d04_cypher=true', 'f_d04_race=true', 'f_d04_sky=true', 'f_d04_oshi=true', 'f_d04_warp=true']));
    expect(at(d, (s) => s.t === 'set' && s.key === 'f_d04_oshi')).toBeGreaterThan(bond);
    expect(d.some((s) => (s as { t: string }).t === 'clock')).toBe(false);
  });
  it("D04-S004: back in {bati}'s chat — {bati} says the ボイス魔法 itself, the kororin made in the chat, the voice seed (or later) before it flies", () => {
    const scene = at(d, (s) => s.t === 'scene' && s.id === 'D04-S004');
    const chat = at(d, (s, k) => k > scene && s.t === 'chatroom');
    expect(chat).toBeGreaterThan(scene);
    expect(d.slice(chat).find((s) => s.t === 'say')).toMatchObject({ who: 'バティ', text: 'ボイス魔法を、覚えた！' });
    expect(says(d)).not.toContain('、、、{bati}が、『ボイス魔法』を、覚えた。');
    const b = d.find((s) => s.t === 'bowl');
    expect(b).toMatchObject({ chat: true });
    expect(d.indexOf(b!)).toBeGreaterThan(chat);
    expect(d.slice(chat, d.indexOf(b!)).some((s) => s.t === 'still' || s.t === 'black')).toBe(false);
    // review pass 1 (script order): the seed comes between the first kororin's song and its flight — inside the bowl
    const seed = b?.t === 'bowl' ? b.seed : undefined;
    expect(seed?.ask.map((l) => l.text)).toEqual(['{name}の声、いいね！　もっと、聞かせて！', '{name}の『声のたね』を、作っておこう！　いつか、{name}の声で、歌えるようになるよ！']);
    const v = seed!.step;
    expect(v.key).toBe('f_voice_seed');
    expect(v.cards).toHaveLength(12);
    expect(v.cards?.[10].text).toBe('そして、はじめて、土星に行きました。');
    expect(d.some((s) => s.t === 'voiceseed')).toBe(false);
  });
  it('the first kororin: made and flown for real, its lines kept in the step', () => {
    const b = d.find((s) => s.t === 'bowl');
    expect(b).toBeTruthy();
    if (b?.t !== 'bowl') return;
    expect(b.made.text).toBe('コロリン、土星に、飛ばすよ！');
    expect(b.autoFirst).toBe(true);
    expect(b.flown.planet.text).toBe('、、、無事に、土星へ、飛んだな。');
    expect(b.flown.mine.text).toBe('、、、無事に、マイレコードへ、飛んだな。');
    expect(b.flown.dachi.text).toBe('、、、無事に、ダチのもとへ、飛んだな。');
    const k = d.indexOf(b);
    expect(d[k - 2]).toMatchObject({ t: 'say', who: 'バティ', text: 'なんでもいいから、つぶやいて！　それを、コロリンにするよ！', live: true });
    expect(d[k - 1]).toMatchObject({ t: 'say', who: 'バティ', text: 'なんてつぶやけばいいか、わかんなかったら、「なんてつぶやけばいいかわかんない」って、つぶやいちゃおう！', live: true });
    expect(b.retry.who).toBe('バティ');
    expect(d.some((s) => s.t === 'atelier' || s.t === 'kororin')).toBe(false);
  });
  it("D04-S007 (M-R426 / M-R427): the great hall, KIMORIN's kororin tapped, OBOLON's 「今日は、月で眠れ」, the countdown — no Obolo card (day 4 now)", () => {
    const c = at(d, (s) => s.t === 'countdown');
    expect(d[c]).toEqual({ t: 'countdown', text: D3_COUNTDOWN });
    expect(D3_COUNTDOWN).toBe(NEW_PLANET_TEXT);
    const scene = at(d, (s) => s.t === 'scene' && s.id === 'D04-S007');
    expect(d[scene + 1]).toMatchObject({ t: 'black' });
    expect(d.slice(scene, c).find((s) => s.t === 'still')).toMatchObject({ image: 's/moon-hall' });
    expect(d.slice(0, c).reverse().find((s) => s.t === 'say')).toMatchObject({ who: 'OBOLON', text: '、、、明日は、別の惑星へ行く。今日は、月で眠れ。' });
    expect(d.some((s) => s.t === 'obolocard')).toBe(false);
    expect(says(d)).not.toContain('、、、Obolo Order になれば、、、{name}も、誰かを招待できるようになる。');
    expect(sets(d)).toEqual(expect.arrayContaining(['f_d04_gift=true']));
    expect(STORIES[3].skipLabel).toBe('明日まで待つと思いますか？');
    expect(d[d.length - 1]).toEqual({ t: 'end' });
    expect(d.some((s) => s.t === 'branch' && s.key === 'f_inviter')).toBe(false);
  });
  it('M-R423: day 3 → 4 can be skipped too; the wait counts from the countdown’s first second', () => {
    expect(journeyWaitSkippable(1)).toBe(true);
    expect(journeyWaitSkippable(2)).toBe(true);
    expect(journeyWaitSkippable(3)).toBe(true);
    const now = Date.parse('2026-11-30T10:00:00Z');
    expect(waitStartOf({ [WAIT_FROM_KEY]: '2026-11-30T09:55:00Z' }, now)).toBe(Date.parse('2026-11-30T09:55:00Z'));
    expect(waitStartOf({}, now)).toBe(now);
    expect(waitStartOf({ [WAIT_FROM_KEY]: '2026-11-30T11:00:00Z' }, now)).toBe(now);
    expect(waitStartOf({ [WAIT_FROM_KEY]: new Date(now - WAIT_FROM_MAX_MS - 1).toISOString() }, now)).toBe(now);
    expect(clockText(24 * 3600_000)).toBe('24:00:00');
    expect(clockText(3_723_400)).toBe('01:02:04');
    expect(clockText(-5)).toBe('00:00:00');
  });
  it('M-R401: day 4 opens in the great hall with KIMORIN and OBOLON (no Bluena: it comes on day 5)', () => {
    const s = says(DAY4_NEW_HOME);
    expect(s.slice(0, 4)).toEqual(['おはようございます、{name}さん。', '、、、来たな。今日行く惑星は、アート蝶が集まる、木星だ。', 'アート蝶？', '、、、説明するより、見た方が早い。よし、ロケットに乗れ。']);
    expect(sets(DAY4_NEW_HOME).some((x) => x.includes('bluena'))).toBe(false);
  });
});
