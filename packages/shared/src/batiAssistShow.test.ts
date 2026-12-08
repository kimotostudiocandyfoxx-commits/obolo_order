import { describe, expect, it } from 'vitest';
import { BatiAssistBody, lineOf, resolveCall, showRuleAct, type AssistCtx, type ShowDo } from './batiAssist';

/** client 2026-12-08: inside a show (Bati always bottom right) */
const WATCH: ShowDo[] = ['mood', 'time', 'volume', 'next', 'prev', 'open', 'maker'];
const RIDE: ShowDo[] = ['mood', 'time', 'volume'];
const rule = (t: string, can: ShowDo[] | null = WATCH) => showRuleAct(t, can ? { can } : null);
const ctx = (over: Partial<AssistCtx> = {}): AssistCtx => ({ here: { planet: 'venus', viewing: null, nowPlaying: null }, recent: null, people: [], me: { id: 'me-1', name: 'ミナト' }, ...over });

describe('inside a show: our own rules (the chips, no model call)', () => {
  it('mood, time, next / prev, open, maker', () => {
    expect(rule('アゲて')).toEqual({ kind: 'show', cmd: { do: 'mood', mood: 'up' } });
    expect(rule('もっと盛り上げて！')).toEqual({ kind: 'show', cmd: { do: 'mood', mood: 'up' } });
    expect(rule('チルにして')).toEqual({ kind: 'show', cmd: { do: 'mood', mood: 'chill' } });
    expect(rule('落ち着いた感じがいい')).toEqual({ kind: 'show', cmd: { do: 'mood', mood: 'chill' } });
    expect(rule('夜にして')).toEqual({ kind: 'show', cmd: { do: 'time', time: 'night' } });
    expect(rule('夕焼けがいいな')).toEqual({ kind: 'show', cmd: { do: 'time', time: 'evening' } });
    expect(rule('明るくして')).toEqual({ kind: 'show', cmd: { do: 'time', time: 'day' } });
    expect(rule('次の人')).toEqual({ kind: 'show', cmd: { do: 'next' } });
    expect(rule('スキップ')).toEqual({ kind: 'show', cmd: { do: 'next' } });
    expect(rule('前の人がいい')).toEqual({ kind: 'show', cmd: { do: 'prev' } });
    expect(rule('この作品をもっと')).toEqual({ kind: 'show', cmd: { do: 'open' } });
    expect(rule('この人のほかの作品')).toEqual({ kind: 'show', cmd: { do: 'maker' } });
  });
  it('the sound comes before the mood (「音あげて」 is louder, not アゲ)', () => {
    expect(rule('音小さく')).toEqual({ kind: 'show', cmd: { do: 'volume', level: 'small' } });
    expect(rule('うるさい')).toEqual({ kind: 'show', cmd: { do: 'volume', level: 'small' } });
    expect(rule('音あげて')).toEqual({ kind: 'show', cmd: { do: 'volume', level: 'mid' } });
    expect(rule('ミュート')).toEqual({ kind: 'show', cmd: { do: 'volume', level: 'off' } });
  });
  it('only what the show has; nothing outside a show; moving stays moving', () => {
    expect(rule('次の人', RIDE)).toBeNull();
    expect(rule('アゲて', null)).toBeNull();
    expect(rule('水星に行きたい')).toBeNull();
    expect(rule('次は水星に行きたい')).toBeNull();
    expect(rule('戻って')).toBeNull();
  });
});

describe('inside a show: the model pick', () => {
  it('is checked against what the show has (never trusted as given)', () => {
    const c = ctx({ here: { planet: 'venus', viewing: null, nowPlaying: null, show: { kind: 'watch', label: 'ダイヤルを回す', can: WATCH } } });
    expect(resolveCall({ name: 'show', input: { do: 'mood', mood: 'chill' } }, c)).toEqual({ kind: 'show', cmd: { do: 'mood', mood: 'chill' } });
    expect(resolveCall({ name: 'show', input: { do: 'mood' } }, c)).toEqual({ kind: 'cannot' });
    expect(resolveCall({ name: 'show', input: { do: 'find', query: 'ホラー' } }, c)).toEqual({ kind: 'cannot' });
    expect(resolveCall({ name: 'show', input: { do: 'next' } }, ctx())).toEqual({ kind: 'cannot' });
    expect(resolveCall({ name: 'show', input: { do: 'explode' } }, c)).toEqual({ kind: 'cannot' });
    const sky = ctx({ here: { planet: 'pluto', viewing: null, nowPlaying: null, show: { kind: 'sky', label: '空', can: ['mood', 'time', 'volume', 'find'], place: '図書館' } } });
    expect(resolveCall({ name: 'show', input: { do: 'find', query: 'ホラー' } }, sky)).toEqual({ kind: 'show', cmd: { do: 'find', query: 'ホラー' } });
  });
  it("Bati's lines are ours", () => {
    expect(lineOf({ kind: 'show', cmd: { do: 'mood', mood: 'up' } })).toEqual({ say: 'アゲていくよ！', quick: 'show' });
    expect(lineOf({ kind: 'show', cmd: { do: 'open' } }, { here: 'pluto', nowPlaying: { title: 'サーぽんの オレンジいろ', maker: 'サーぽん' } }).say).toBe('「サーぽんの オレンジいろ」をじっくり読もう！');
    expect(lineOf({ kind: 'show', cmd: { do: 'maker' } }, { here: 'mars', nowPlaying: { title: 'x', maker: 'オニモンク' } }).say).toBe('オニモンクのシアターに行こう！');
    expect(lineOf({ kind: 'show', cmd: { do: 'find', query: 'ホラー' } }, { place: '図書館' }).say).toBe('「ホラー」の図書館をさがすね！');
  });
  it('the request carries the show (and stays valid without one)', () => {
    expect(BatiAssistBody.parse({ text: 'アゲて', here: { planet: 'venus', show: { kind: 'watch', label: 'ダイヤルを回す', can: ['mood'] } } }).here.show?.can).toEqual(['mood']);
    expect(BatiAssistBody.parse({ text: '水星' }).here.show).toBeNull();
    expect(() => BatiAssistBody.parse({ text: 'x', here: { show: { kind: 'watch', can: ['launch'] } } })).toThrow();
  });
});

describe('talk commands (client 2026-12-08: everything in a talk goes through Bati)', () => {
  const CHAT: ShowDo[] = ['volume', 'gag', 'drama', 'profile', 'bluena', 'members', 'invite'];
  const r = (t: string) => rule(t, CHAT);
  it('gag and drama levels', () => {
    expect(r('ギャグつよめにして')).toEqual({ kind: 'show', cmd: { do: 'gag', level: 'strong' } });
    expect(r('演出ひかえめ')).toEqual({ kind: 'show', cmd: { do: 'drama', level: 'calm' } });
  });
  it('people and sending', () => {
    expect(r('この人のプロフィール')?.kind).toBe('show');
    expect(r('ブルーナから送る')).toEqual({ kind: 'show', cmd: { do: 'bluena' } });
    expect(r('メンバーを見る')).toEqual({ kind: 'show', cmd: { do: 'members' } });
    expect(r('招待する')).toEqual({ kind: 'show', cmd: { do: 'invite' } });
  });
  it('mute still works in a talk', () => {
    expect(r('音を消して')).toMatchObject({ kind: 'show', cmd: { do: 'volume' } });
  });
  it('a talk command is not an answer where it cannot be done', () => {
    expect(rule('招待する', ['volume'])).toBeNull();
  });
});
