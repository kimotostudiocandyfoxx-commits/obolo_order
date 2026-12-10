import { describe, expect, it } from 'vitest';
import { lineOf, resolveCall, showRuleAct, type AssistShowIn, type BatiAct, type ShowCmd } from './batiAssist';

/** client 2026-12-10 (バティはチャットでも): what a member asks {bati} inside a ダチ / group talk */
const talk: Pick<AssistShowIn, 'can'> = {
  can: ['volume', 'gag', 'drama', 'profile', 'bluena', 'voice', 'settings', 'cancel', 'say', 'translate', 'send_work', 'react', 'bgm', 'keyboard', 'open_chat'],
};
const cmd = (text: string): ShowCmd | null => {
  const a = showRuleAct(text, talk);
  return a?.kind === 'show' ? a.cmd : null;
};

describe('a talk: sending', () => {
  it.each([
    ['おつかれって送って', 'おつかれ'],
    ['ありがとうって伝えて', 'ありがとう'],
    ['「また明日ね」って送っといて', 'また明日ね'],
    ['好きって送って', '好き'],
  ])('%s → words, shown first', (t, words) => expect(cmd(t)).toEqual({ do: 'say', text: words }));

  it.each([
    ['今言った文章を英語にして送って', { do: 'translate', lang: 'en', from: 'mine', send: true }],
    ['今の英語にして送って', { do: 'translate', lang: 'en', from: 'mine', send: true }],
    ['さっきの韓国語で送って', { do: 'translate', lang: 'ko', from: 'mine', send: true }],
    ['ありがとうを英語で送って', { do: 'translate', lang: 'en', from: 'given', text: 'ありがとう', send: true }],
    ['「おやすみ」をスペイン語にして', { do: 'translate', lang: 'es', from: 'given', text: 'おやすみ', send: false }],
    ['これどういう意味？', { do: 'translate', lang: 'ja', from: 'theirs', send: false }],
    ['今の英語訳して', { do: 'translate', lang: 'ja', from: 'theirs', send: false }],
  ])('%s → a translation', (t, c) => expect(cmd(t)).toEqual(c));

  it.each([
    ['あの曲送っといて', { do: 'send_work', work: 'song' }],
    ['新しい絵送って', { do: 'send_work', work: 'art' }],
    ['夏の夜って曲送って', { do: 'send_work', work: 'song', query: '夏の夜' }],
    ['作品送りたい', { do: 'send_work' }],
    ['自分の映像を送りたい', { do: 'send_work', work: 'mv' }],
  ])('%s → a work to pick', (t, c) => expect(cmd(t)).toEqual(c));

  it.each([
    ['拍手送って', 'clap'],
    ['爆笑', 'lol'],
    ['ハート送って', 'love'],
    ['びっくり送って', 'wow'],
  ])('%s → a reaction', (t, r) => expect(cmd(t)).toEqual({ do: 'react', reaction: r }));
});

describe('a talk: the BGM, the keyboard, やめる', () => {
  it.each([
    ['バックミュージック流して', { do: 'bgm', on: true }],
    ['BGMかけて', { do: 'bgm', on: true }],
    ['チルな音楽流して', { do: 'bgm', on: true, mood: 'chill' }],
    ['アゲアゲなBGM流して', { do: 'bgm', on: true, mood: 'ageage' }],
    ['あの曲流して', { do: 'bgm', on: true, recent: true }],
    ['「夏の夜」流して', { do: 'bgm', on: true, query: '夏の夜' }],
    ['BGM止めて', { do: 'bgm', on: false }],
    ['音楽消して', { do: 'bgm', on: false }],
  ])('%s', (t, c) => expect(cmd(t)).toEqual(c));

  it('the talk sound is still the sound', () => expect(cmd('音消して')).toEqual({ do: 'volume', level: 'off' }));
  it('the dials are still the dials', () => {
    expect(cmd('演出控えめにして')).toEqual({ do: 'drama', level: 'calm' });
    expect(cmd('もっとふざけて')).toEqual({ do: 'gag', level: 'strong' });
  });
  it('the keyboard', () => expect(cmd('文字で打ちたい')).toEqual({ do: 'keyboard' }));
  it('やめる', () => expect(cmd('やっぱやめる')).toEqual({ do: 'cancel' }));
  it('a talk without a way to send: no sending rule', () => expect(showRuleAct('おつかれって送って', { can: ['volume', 'gag', 'drama', 'cancel'] })).toBeNull());
  it('a show is not a talk', () => expect(showRuleAct('BGM流して', { can: ['mood', 'time', 'volume'] })).toBeNull());
});

describe('the model picks inside a talk', () => {
  const ctx = {
    here: { planet: 'moon' as const, viewing: null, nowPlaying: null, show: { kind: 'chat' as const, label: 'ゆうととの会話', can: talk.can } },
    recent: null,
    people: [
      { id: 'u-yuto', name: 'ゆうと', rel: 'dachi' as const },
      { id: 'u-oshi', name: 'みさき', rel: 'oshi' as const },
    ],
    me: { id: 'me', name: 'わたし' },
  };
  it('another talk: only a dachi', () => {
    expect(resolveCall({ name: 'show', input: { do: 'open_chat', person: 'ゆうと' } }, ctx)).toEqual({ kind: 'show', cmd: { do: 'open_chat', person: { id: 'u-yuto', name: 'ゆうと' } } });
    expect(resolveCall({ name: 'show', input: { do: 'open_chat', person: 'みさき' } }, ctx).kind).toBe('cannot');
  });
  it('a translation the model picked', () => {
    expect(resolveCall({ name: 'show', input: { do: 'translate', lang: 'en', send: true } }, ctx)).toEqual({ kind: 'show', cmd: { do: 'translate', lang: 'en', from: 'mine', send: true } });
    expect(resolveCall({ name: 'show', input: { do: 'translate', from: 'given' } }, ctx).kind).toBe('cannot');
  });
  it('words without words: cannot', () => expect(resolveCall({ name: 'show', input: { do: 'say' } }, ctx).kind).toBe('cannot'));
  it('outside a talk: none of these', () => expect(resolveCall({ name: 'show', input: { do: 'bgm' } }, { ...ctx, here: { ...ctx.here, show: null } }).kind).toBe('cannot'));
});

describe("Bati's lines", () => {
  const say = (a: BatiAct) => lineOf(a).say;
  it('asks before words go', () => expect(say({ kind: 'show', cmd: { do: 'say', text: 'おつかれ' } })).toBe('「おつかれ」って送る？'));
  it('after 送る', () => expect(say({ kind: 'show', cmd: { do: 'say', text: 'おつかれ', ok: true } })).toBe('送ったよ！'));
  it('a translation shown', () => expect(say({ kind: 'show', cmd: { do: 'translate', lang: 'ja', from: 'theirs', send: false, out: 'ありがとう' } })).toBe('「ありがとう」って意味だよ。'));
  it('the BGM', () => expect(say({ kind: 'show', cmd: { do: 'bgm', on: true, mood: 'chill' } })).toBe('チルなBGMを流すね！'));
});

/** client 2026-12-10: no reply ideas — how you want to answer matters more than how you should */
describe('a talk: 「返事考えて」 is handed back gently', () => {
  it.each([
    '返事考えて',
    'なんて返せばいい？',
    'どう返したらいいかな',
    '代わりに返して',
    'かわりに返事書いて',
    '返信どうしよう',
    '返す言葉が浮かばない',
    'なにを返せばいいの',
    '返事の案ちょうだい',
  ])('%s → no reply written', (t) => {
    const a = showRuleAct(t, talk);
    expect(a).toEqual({ kind: 'cannot', mine: true });
    const line = lineOf(a as BatiAct).say;
    expect(line).toContain('キミがいま言いたいこと');
    expect(line).not.toMatch(/AI/);
  });

  it.each([['おつかれって返して', 'おつかれ'], ['「了解」って返しといて', null]])('%s → still words said', (t, words) => {
    const a = showRuleAct(t, talk);
    expect(a?.kind).not.toBe('cannot');
    if (words) expect(a).toEqual({ kind: 'show', cmd: { do: 'say', text: words } });
  });

  it('the model may say so too', () => {
    const a = resolveCall({ name: 'cannot', input: { why: 'reply' } }, { here: { planet: 'moon' }, people: [] } as never);
    expect(a).toEqual({ kind: 'cannot', mine: true });
  });

  it('outside a talk: not caught here', () => expect(showRuleAct('返事考えて', { can: ['mood', 'time', 'volume'] })).toBeNull());
});
