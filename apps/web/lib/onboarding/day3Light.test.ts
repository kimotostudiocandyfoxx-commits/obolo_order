import { journeyWaitSkippable, waitStartOf, WAIT_FROM_KEY, WAIT_FROM_MAX_MS } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { D3_COUNTDOWN, D3_POPS, DAY3, DAY3_LIGHT } from './day3';
import { DAY4_NEW_HOME } from './day4';
import { MVS } from './mv';
import { SATURN_MV_AUDIO_URL, SATURN_MV_VIDEO_URL } from './media';
import type { Step } from './script';
import { STORIES } from './stories';
import { NEW_PLANET_TEXT, clockText } from '@/components/onboarding/NewPlanetClock';

const at = (d: Step[], f: (s: Step) => boolean) => d.findIndex(f);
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
  it('M-R395 Saturn: the home with no kororin, the 推しあい talk, the bond telop, the nine fall, six pops, ▶ only, six in the cypher, the sky, a plaza; the 88 minutes on Saturn only', () => {
    expect(d.some((s) => s.t === 'home')).toBe(false);
    const stages = d.flatMap((s) => (s.t === 'homestage' ? [s.stage] : []));
    // (client 2026-12-03: the brother's protein picture between, then the empty home again under the telop)
    expect(stages).toEqual(['empty', 'empty', 'drop', 'pop', 'play', 'pinch', 'land']);
    expect(d.filter((s) => s.t === 'homestage' && (s.stage === 'pop' || s.stage === 'play')).every((s) => s.t === 'homestage' && s.pops === D3_POPS)).toBe(true);
    expect(D3_POPS).toBe(6);
    const scene = at(d, (s) => s.t === 'scene' && s.id === 'D04-S003');
    const st = (x: string) => at(d, (s) => s.t === 'homestage' && s.stage === x);
    const line = (t: string) => at(d, (s) => s.t === 'say' && s.text === t);
    const bond = at(d, (s) => s.t === 'caption' && s.text === 'スシモン、たこ焼きファミリーの推しになった');
    // the talk over the empty home, the bond telop, then the nine fall
    expect(line('つぶやきの星、土星へようこそ。')).toBeGreaterThan(st('empty'));
    expect(d[line('すみません、誰か、プロテイン持ってませんか？')]).toMatchObject({ who: 'いかチョロ' });
    expect(d[line('すみません、誰か、プロテイン持ってませんか？') + 1]).toMatchObject({ who: 'たこ焼きブラザー', text: '、、、、、' });
    expect(d[bond]).toMatchObject({ bond: true });
    expect(bond).toBeGreaterThan(line('そうですか。では、そうさせていただきます。'));
    expect(st('drop')).toBeGreaterThan(bond);
    expect(st('pop')).toBeGreaterThan(st('drop'));
    // the sister's ▶ line between the pops and the cypher; her two sky lines after it; the plaza before the brother's line
    expect(line('再生ボタンを押したら、サイファーモードに突入するワよ。')).toBeGreaterThan(st('pop'));
    expect(line('再生ボタンを押したら、サイファーモードに突入するワよ。')).toBeLessThan(st('play'));
    expect(line('2つの指で、画面をつまんでごらん。')).toBeGreaterThan(st('play'));
    expect(st('pinch')).toBeGreaterThan(line('2つの指で、画面をつまんでごらん。'));
    expect(st('land')).toBeGreaterThan(line('気になる広場があったら、降りてごらん。'));
    expect(line('こうやって、新しい推しを見つければいいんだゼ。')).toBeGreaterThan(st('land'));
    expect(says(d)).toContain('そうですか、わかりました。では、{name}さん、月に戻りましょう。');
    // the old flow is gone (no wordless touching, no sister/bati lines to the water bowl)
    expect(says(d)).not.toContain('{name}、コロリンが何か、もう分かったワね。');
    expect(says(d)).not.toContain('それじゃあ、コロリンを、作りに行こう！');
    expect(sets(d)).toEqual(expect.arrayContaining(['f_d04_touched=true', 'f_d04_cypher=true', 'f_d04_sky=true', 'f_d04_oshi=true']));
    expect(at(d, (s) => s.t === 'set' && s.key === 'f_d04_oshi')).toBeGreaterThan(bond);
    // the 88 minutes: from the landing on Saturn until the black fade to the Moon
    const on = at(d, (s) => s.t === 'clock' && s.on);
    const off = at(d, (s) => s.t === 'clock' && !s.on);
    expect(on).toBeGreaterThan(at(d, (s) => s.t === 'mvend'));
    expect(on).toBeGreaterThan(scene);
    expect(on).toBeLessThan(st('empty'));
    expect(off).toBeGreaterThan(st('land'));
    expect(off).toBeLessThan(at(d, (s) => s.t === 'scene' && s.id === 'D04-S004'));
  });
  it('M-R395 D04-S004: from black into {bati}\'s chat — straight to the ボイス魔法 (client 2026-12-03: no {bati} line first), the kororin made in the chat', () => {
    const scene = at(d, (s) => s.t === 'scene' && s.id === 'D04-S004');
    const chat = at(d, (s) => s.t === 'chatroom');
    expect(chat).toBeGreaterThan(scene);
    expect(d.slice(scene, chat).some((s) => s.t === 'still')).toBe(false);
    expect(d.slice(chat).find((s) => s.t === 'say')).toMatchObject({ who: 'OBOLON', text: '、、、{bati}が、『ボイス魔法』を、覚えた。' });
    const b = d.find((s) => s.t === 'bowl');
    expect(b).toMatchObject({ chat: true });
    expect(d.indexOf(b!)).toBeGreaterThan(chat);
    // no still between the chat and the making (the water bowl's still is gone)
    expect(d.slice(chat, d.indexOf(b!)).some((s) => s.t === 'still' || s.t === 'black')).toBe(false);
  });
  it('the water bowl: the kororin made and flown for real, its lines kept in the step', () => {
    const b = d.find((s) => s.t === 'bowl');
    expect(b).toBeTruthy();
    if (b?.t !== 'bowl') return;
    expect(b.made.text).toBe('できた！　土星に、飛ばすよ！');
    // client 2026-12-03: the first one flies to Saturn by itself; the choice from the second on
    expect(b.autoFirst).toBe(true);
    expect(b.flown.planet.text).toBe('、、、無事に、土星へ、飛んだな。');
    expect(b.flown.mine.text).toBe('、、、無事に、マイレコードへ、飛んだな。');
    // M-R386: 〔ダチに飛ばす〕 — to the inviter, or to several dachi
    expect(b.flown.dachi.text).toBe('、、、無事に、{inviter}のもとへ、飛んだな。');
    expect(b.flown.dachis.text).toBe('、、、無事に、ダチのもとへ、飛んだな。');
    // client 2026-12-03: the two lines just before it are {bati}'s, made at once in its own voice (live)
    const k = d.indexOf(b);
    expect(d[k - 2]).toMatchObject({ t: 'say', who: 'バティ', text: 'なんでもいいから、つぶやいて！　それを、コロリンにするよ！', live: true });
    expect(d[k - 1]).toMatchObject({ t: 'say', who: 'バティ', text: 'なんてつぶやけばいいか、わかんなかったら、「なんてつぶやけばいいかわかんない」って、つぶやいちゃおう！', live: true });
    expect(b.retry.who).toBe('バティ');
    expect(d.some((s) => s.t === 'atelier' || s.t === 'kororin' || s.t === 'recordcolour')).toBe(false);
  });
  it('D04-S007 (client 2026-12-03): black after the first kororin, the great hall, OBOLON and KIMORIN on the card and invitations, then the countdown — and the day ends there (no night)', () => {
    const c = at(d, (s) => s.t === 'countdown');
    expect(d[c]).toEqual({ t: 'countdown', text: D3_COUNTDOWN });
    expect(D3_COUNTDOWN).toBe(NEW_PLANET_TEXT);
    const scene = at(d, (s) => s.t === 'scene' && s.id === 'D04-S007');
    expect(d[at(d, (s) => s.t === 'bowl') + 1]).toEqual({ t: 'scene', id: 'D04-S007' });
    expect(d[scene + 1]).toMatchObject({ t: 'black' });
    expect(d.slice(scene, c).find((s) => s.t === 'still')).toMatchObject({ image: 's/moon-hall' });
    expect(d.slice(scene).some((s) => s.t === 'still' && s.image === 's/moon-surface')).toBe(false);
    expect(d.slice(0, c).reverse().find((s) => s.t === 'say')).toMatchObject({ who: 'OBOLON', text: 'それでは、、、また明日、別の惑星に、行こう。' });
    const card = at(d, (s) => s.t === 'obolocard');
    expect(d[card]).toEqual({ t: 'obolocard', small: true });
    expect(d[card - 1]).toMatchObject({ who: 'OBOLON', text: 'もし、、、周りに、Obolo NeoやObolo Orderがいるなら、、、Oboloカードで、ダチになれる。' });
    expect(d.slice(scene, c).filter((s) => s.t === 'say').map((s) => (s.t === 'say' ? s.who : ''))).toEqual(['OBOLON', 'OBOLON', 'KIMORIN', 'OBOLON', 'KIMORIN', 'OBOLON', 'OBOLON', 'KIMORIN', 'OBOLON']);
    expect(sets(d)).toEqual(expect.arrayContaining(['f_obolo_card_seen=true']));
    expect(d.some((s) => s.t === 'caption' && s.text === 'その夜')).toBe(false);
    expect(d[d.length - 1]).toEqual({ t: 'end' });
    // invite-only (M-R386): no branch for nobody having invited
    expect(d.some((s) => s.t === 'branch' && s.key === 'f_inviter')).toBe(false);
  });
  it('day 3 → 4 cannot be skipped; the wait counts from the countdown’s first second', () => {
    expect(journeyWaitSkippable(1)).toBe(true);
    expect(journeyWaitSkippable(2)).toBe(true);
    expect(journeyWaitSkippable(3)).toBe(false);
    const now = Date.parse('2026-11-30T10:00:00Z');
    expect(waitStartOf({ [WAIT_FROM_KEY]: '2026-11-30T09:55:00Z' }, now)).toBe(Date.parse('2026-11-30T09:55:00Z'));
    expect(waitStartOf({}, now)).toBe(now);
    expect(waitStartOf({ [WAIT_FROM_KEY]: '2026-11-30T11:00:00Z' }, now)).toBe(now);
    expect(waitStartOf({ [WAIT_FROM_KEY]: new Date(now - WAIT_FROM_MAX_MS - 1).toISOString() }, now)).toBe(now);
    expect(clockText(24 * 3600_000)).toBe('24:00:00');
    expect(clockText(3_723_400)).toBe('01:02:04');
    expect(clockText(-5)).toBe('00:00:00');
  });
  it('day 4 opens with OBOLON 「よし、、、それでは、新しい惑星に、行くぞ。」 and Bluena', () => {
    const s = says(DAY4_NEW_HOME);
    expect(s.indexOf('よし、、、それでは、新しい惑星に、行くぞ。')).toBe(0);
    expect(s.indexOf('これを、持っていけ。、、、Bluenaだ。使い方は、あとで、教える。')).toBe(1);
    expect(s.indexOf('、、、木星へ、遊びに行け。')).toBeGreaterThan(1);
    expect(sets(DAY4_NEW_HOME)).toContain('f_d04_bluena=true');
  });
});
