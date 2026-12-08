import { describe, expect, it } from 'vitest';
import { fullPlan, fxPlan, fxSettingsOf, fxVoiceIntent, isLong, moodOf, type FxContext } from './chatFx';

const ctx = (p: Partial<FxContext> = {}): FxContext => ({ gag: 'normal', show: 'normal', now: 100_000, lastCutAt: 0, lastDramaAt: 0, ...p });
const text = (t: string) => ({ text: t, kind: 'text' as const, fromMe: false });

describe('chat 演出 / ギャグ rules', () => {
  it('reads the mood from words and emoji', () => {
    expect(moodOf('おめでとう！')).toBe('celebrate');
    expect(moodOf('ありがとう')).toBe('moved');
    expect(moodOf('それはウケるww')).toBe('laugh');
    expect(moodOf('えっ！？まじで')).toBe('surprise');
    expect(moodOf('すごいね')).toBe('praise');
    expect(moodOf('月の魔法だ')).toBe('magic');
    expect(moodOf('やったー')).toBe('joy');
    expect(moodOf('テスト０点…ガーン')).toBe('shock');
    expect(moodOf('階段でずこーってなった')).toBe('fail');
    expect(moodOf('明日は学校')).toBe('calm');
  });

  it('a cut-in only on a special moment, and at most one per 30 s', () => {
    expect(fxPlan(text('明日は学校'), ctx()).cutIn).toBe(false);
    expect(fxPlan(text('おめでとう！'), ctx()).cutIn).toBe(true);
    expect(fxPlan({ text: '', kind: 'work', fromMe: true }, ctx()).cutIn).toBe(true);
    expect(fxPlan(text('おめでとう！'), ctx({ lastCutAt: 100_000 - 10_000 })).cutIn).toBe(false);
    expect(fxPlan(text('おめでとう！'), ctx({ lastCutAt: 100_000 - 31_000 })).cutIn).toBe(true);
  });

  it('演出 ひかえめ: only a hand-over or a celebration cuts in, and no text effect for the rest', () => {
    const c = ctx({ show: 'calm' });
    expect(fxPlan(text('すごい！！'), c).cutIn).toBe(false);
    expect(fxPlan(text('すごい！！'), c).textFx).toBe(null);
    expect(fxPlan(text('おめでとう'), c).cutIn).toBe(true);
  });

  it('ギャグ: ひかえめ only for a line that is itself a gag; つよめ adds laughter and turns the cut-in comic', () => {
    expect(fxPlan(text('それはウケるww'), ctx({ gag: 'calm' })).gag).toBe(null);
    expect(fxPlan(text('ガーン'), ctx({ gag: 'calm' })).gag?.word).toBe('ガーン');
    expect(fxPlan(text('ガーン'), ctx({ gag: 'calm' })).sfx).not.toBe('boing');
    expect(fxPlan(text('それはウケるww'), ctx()).gag).toBe(null);
    const strong = fxPlan(text('それはウケるww'), ctx({ gag: 'strong' }));
    expect(strong.gag).not.toBe(null);
    expect(strong.cutIn).toBe(true);
    expect(strong.cutStyle).toBe('comic');
    expect(strong.sfx).toBe('boing');
  });

  it('they combine: ギャグ つよめ + 演出 ひかえめ is light comedy (symbols, no cut-in)', () => {
    const p = fxPlan(text('ずこーっ！'), ctx({ gag: 'strong', show: 'calm' }));
    expect(p.gag).not.toBe(null);
    expect(p.cutIn).toBe(false);
  });

  it('a group is lighter: twice the gap, no first-of-day cut-in', () => {
    expect(fxPlan(text('おめでとう！'), ctx({ group: true, lastCutAt: 100_000 - 40_000 })).cutIn).toBe(false);
    expect(fxPlan(text('やったー'), ctx({ group: true, firstOfDay: true })).cutIn).toBe(false);
  });

  it('the drama camera for a long line, not with a cut-in, at most one per 45 s', () => {
    const long = text('きょうね、\nとても長い話があって\nきいてほしいんだけど');
    expect(isLong(long)).toBe(true);
    expect(fxPlan(long, ctx()).drama).toBe(true);
    expect(fxPlan(long, ctx({ lastDramaAt: 100_000 - 20_000 })).drama).toBe(false);
    expect(fxPlan({ text: '', kind: 'voice', seconds: 7, fromMe: false }, ctx()).drama).toBe(true);
    expect(fxPlan({ text: '', kind: 'voice', seconds: 3, fromMe: false }, ctx()).drama).toBe(false);
    expect(fxPlan(long, ctx({ show: 'calm' })).drama).toBe(false);
  });

  it('the settings: つよめ/つよめ by default (client 2026-12-09, groups too), a chosen one stays, a chat’s own over the global, reduced motion caps 演出', () => {
    expect(fxSettingsOf(null, null)).toEqual({ gag: 'strong', show: 'strong' });
    expect(fxSettingsOf(null, null, { group: true })).toEqual({ gag: 'strong', show: 'strong' });
    expect(fxSettingsOf(null, '{"gag":"calm","show":"normal"}')).toEqual({ gag: 'calm', show: 'normal' });
    expect(fxSettingsOf('{"gag":"normal"}', '{"show":"calm"}')).toEqual({ gag: 'normal', show: 'calm' });
    expect(fxSettingsOf(null, '{"show":"strong"}', { reduced: true }).show).toBe('calm');
    expect(fxSettingsOf('nope', '{"gag":"bogus"}')).toEqual({ gag: 'strong', show: 'strong' });
  });

  it('{bati} changes them by voice', () => {
    const now = { gag: 'normal' as const, show: 'normal' as const };
    expect(fxVoiceIntent('もっとふざけて', now)).toEqual({ gag: 'strong' });
    expect(fxVoiceIntent('しっとりにして', now)).toEqual({ gag: 'calm', show: 'normal' });
    expect(fxVoiceIntent('演出ひかえめで', now)).toEqual({ show: 'calm' });
    expect(fxVoiceIntent('ギャグ強めにして', now)).toEqual({ gag: 'strong' });
    expect(fxVoiceIntent('派手にして', now)).toEqual({ show: 'strong' });
    expect(fxVoiceIntent('今日は晴れ', now)).toBe(null);
  });

  it('「見せ場」: the sender raises one line up to the viewer’s ceiling; above it, a ✨ badge to watch it whole', () => {
    const plain = text('明日は学校');
    expect(fxPlan({ ...plain, stage: 'drama' }, ctx()).cutIn).toBe(true);
    expect(fxPlan({ ...plain, stage: 'gag' }, ctx()).gag).not.toBe(null);
    const low = fxPlan({ ...plain, stage: 'drama' }, ctx({ show: 'calm' }));
    expect(low.cutIn).toBe(false);
    expect(low.badge).toBe(true);
    expect(fxPlan({ ...plain, stage: 'gag' }, ctx({ gag: 'calm' })).badge).toBe(true);
    expect(fullPlan({ ...plain, stage: 'drama' }).cutIn).toBe(true);
  });
});
