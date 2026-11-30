import { describe, expect, it } from 'vitest';
import { DAY1 } from './day1';
import { DAY2 } from './day2';
import { BGM_LEVELS, BGM_LOOPS, BGM_REMOTE, bgmUrl } from './media';
import { bgmAt, fill, labelIndex, mediaAt } from './script';

describe('day 1 script', () => {
  it('every goto/choice target exists', () => {
    for (const s of DAY1) {
      if (s.t === 'goto') expect(() => labelIndex(DAY1, s.id)).not.toThrow();
      if (s.t === 'choice') for (const o of s.options) if (o.goto) expect(() => labelIndex(DAY1, o.goto!)).not.toThrow();
    }
  });
  it('goes from the film to motion 1 (no 「1日目」: client 2026-10-29), and ends with end', () => {
    expect(DAY1.some((s) => s.t === 'caption' && s.text === '1日目')).toBe(false);
    expect(DAY1.find((s) => s.t === 'video')).toEqual({ t: 'video', motion: '1-c' });
    expect(DAY1[DAY1.length - 1]).toEqual({ t: 'end' });
  });
  it('asks the name exactly once', () => {
    expect(DAY1.filter((s) => s.t === 'name')).toHaveLength(1);
  });
  it('fills placeholders', () => {
    expect(fill('{name}へ by {inviter}', { name: 'ユウ', inviter: 'KIMORIN' })).toBe('ユウへ by KIMORIN');
  });
  it('restores the right background when resuming', () => {
    // the invitation's words are set in code over the blank card the Seedance motion ends on
    const i = DAY1.findIndex((s) => s.t === 'action' && s.label === '本部へ向かう');
    expect(DAY1[i - 1]).toEqual({ t: 'invitation', fromMotion: true });
    expect(mediaAt(DAY1, i)).toEqual({ motion: 'd1-open', loop: false });
  });
  it('every BGM track has a file and the music is set from the first step', () => {
    const fs = require('node:fs') as typeof import('node:fs');
    for (const s of DAY1) if (s.t === 'bgm' && s.track) expect(fs.existsSync(`public/onboarding/bgm-${s.track}.m4a`)).toBe(true);
    expect(bgmAt(DAY1, DAY1.findIndex((s) => s.t === 'bgm') + 1)).toBe('opening');
    // the client's HQ music (2026-11-28): from just before the crane reaches HQ, through MONBAN, until the temple
    // …cued 2 s into the arrival (playtest 2026-11-28), not by a bgm step before it: the opening theme plays on until then
    const arrive = DAY1.findIndex((s) => s.t === 'video' && s.motion === 'd1-arrive');
    expect(DAY1[arrive]).toMatchObject({ bgmAt: { track: 'd1-hq', at: 2 } });
    expect(DAY1.slice(0, arrive).some((s) => s.t === 'bgm' && s.track === 'd1-hq')).toBe(false);
    expect(bgmAt(DAY1, arrive)).toBe('opening');
    expect(bgmAt(DAY1, arrive + 1)).toBe('d1-hq');
    expect(bgmAt(DAY1, DAY1.findIndex((s) => s.t === 'video' && s.motion === 'd1-monban') + 1)).toBe('d1-hq');
    expect(bgmAt(DAY1, DAY1.findIndex((s) => s.t === 'video' && s.motion === 12))).toBe(null);
    expect(bgmAt(DAY1, DAY1.findIndex((s) => s.t === 'name'))).toBe('obolon');
    expect(bgmAt(DAY1, DAY1.findIndex((s) => s.t === 'say' && s.text === 'おい待て、そこまでだ。'))).toBe('monban');
    expect(bgmAt(DAY1, DAY1.length - 1)).toBe('monban');
  });
  it('lets the visitor read during motion 17, with 19 chained after it (M-R200 cut 「何かの偶然…」)', () => {
    const i = DAY1.findIndex((s) => s.t === 'bgvideo' && s.motion === 17);
    expect(DAY1[i]).toEqual({ t: 'bgvideo', motion: 17, then: [19], rate: 1.1 });
    expect(DAY1.slice(i + 1).find((s) => s.t === 'say')).toMatchObject({ t: 'say', text: expect.stringContaining('Obolo Order') });
  });
  it('the universe at 1.1×, and after 「oboloとは、、、」 the film ends by itself into the dark (client 2026-11-29)', () => {
    for (const m of [14, 16, 17]) expect(DAY1.find((s) => s.t === 'bgvideo' && s.motion === m)).toMatchObject({ rate: 1.1 });
    const k = DAY1.findIndex((s) => s.t === 'say' && s.text === 'oboloとは、、、');
    expect(DAY1[k]).toMatchObject({ afterVideo: true });
    expect(DAY1.slice(k + 1, k + 3)).toEqual([{ t: 'bgm', track: 'monban' }, { t: 'black', fade: 0.8 }]);
  });
  it('MONBAN steps in on a black screen, then speaks to OBOLON (no turn: client 2026-10-22)', () => {
    const i = DAY1.findIndex((s) => s.t === 'say' && s.text === 'おい待て、そこまでだ。');
    expect(DAY1[i - 1]).toEqual({ t: 'black', fade: 0.8 });
    expect(DAY1[i + 1]).toEqual({ t: 'video', motion: '27-c' });
    expect(DAY1[i + 2]).toEqual({ t: 'loop', motion: '28-l' });
    expect(DAY1[i + 3]).toMatchObject({ t: 'say', text: 'OBOLON、それは喋りすぎだ。' });
    expect(mediaAt(DAY1, i)).toBeNull();
  });
  it('loops motion 13 behind OBOLON', () => {
    const i = DAY1.findIndex((s) => s.t === 'video' && s.motion === 12);
    expect(DAY1[i + 1]).toEqual({ t: 'bgm', track: 'obolon' });
    expect(DAY1[i + 2]).toEqual({ t: 'loop', motion: 13 });
    const name = DAY1.findIndex((s) => s.t === 'name');
    expect(mediaAt(DAY1, name)).toEqual({ motion: 13, loop: true });
  });
});

describe('day 2 music (the client, 2026-11-28)', () => {
  const at = (pred: (s: (typeof DAY2)[number]) => boolean) => bgmAt(DAY2, DAY2.findIndex(pred));
  const say = (text: string) => (s: (typeof DAY2)[number]) => s.t === 'say' && s.text === text;
  it("MONBAN's theme 4.5 s into his smoke (2 s earlier than before: playtest 2026-11-28)", () => {
    const i = DAY2.findIndex((s) => s.t === 'video' && s.motion === 'd1-monban');
    expect(DAY2[i]).toMatchObject({ bgmAt: { track: 'monban', at: 4.5 } });
    expect(bgmAt(DAY2, i + 1)).toBe('monban');
  });
  it("KIMORIN's theme from his appearance until just before the Earth temple", () => {
    expect(at(say('待ちなさい。'))).toBe(null); // no music under it (client 2026-11-29)
    // client playtest 2026-11-30: his mouth-only still is up from 「待ちなさい。」 on (in silence); the theme with 「なんですか…」
    expect(at((s) => s.t === 'still' && s.image === 's/d2-kimorin-mouth-only')).toBe(null);
    expect(at(say('なんですか、この怪しい建物は。'))).toBe('d2-kimorin');
    // 「キリンです。」 lands in silence; the theme is back after the シーン…… beat (client 2026-11-29)
    expect(at(say('見てわかりませんか？　どっからどう見ても、、、'))).toBe('d2-kimorin');
    expect(at(say('キリンです。'))).toBe(null);
    expect(at(say('誰だお前…。'))).toBe('d2-kimorin');
    expect(at(say('気をつけなさい。'))).toBe('d2-kimorin');
    expect(at((s) => s.t === 'action' && s.label === '地球の神殿に向かう')).toBe('d2-kimorin');
  });
  it('the temple music from the walk into the temple until KIMORIN catches on, then Crimson Pulse until he goes home', () => {
    // client 2026-11-29: it comes with day 1's film into the temple (motion 12 from just past the gate)
    expect(at((s) => s.t === 'video' && s.motion === 12 && s.from !== undefined)).toBe('d2-temple');
    expect(at(say('……めちゃくちゃすごい！'))).toBe('d2-temple');
    expect(at(say('はい！ぜひ！'))).toBe('d2-temple');
    expect(at((s) => s.t === 'spark' && s.image === 's/d2-kimorin-pin-a')).toBe('d2-crimson');
    expect(at(say('…………。'))).toBe('d2-crimson');
    expect(at(say('宇宙行きの切符、私の家に、送っといてください。'))).toBe('d2-crimson');
    expect(at((s) => s.t === 'still' && s.shot === 'leave-gate')).toBe(null);
    expect(at((s) => s.t === 'still' && s.shot === 'plaza-wide')).toBe('launch');
  });
  it('M-R364: the look-making music (from the media bucket) from before the photo through the transforms; it fades at the decision, then the Moon again', () => {
    expect(bgmUrl('d2-profile')).toBe('/onboarding/bgm-d2-profile.m4a');
    expect(BGM_LEVELS['d2-profile']).toBeGreaterThan(0);
    expect(BGM_LOOPS['d2-profile']).toBeUndefined(); // loops from its start
    expect(bgmUrl('moon')).toMatch(/\/bgm-moon\.m4a$/);
    const look = DAY2.findIndex((s) => s.t === 'scene' && s.id === 'D03-S004');
    // client 2026-11-30: the music before fades, about 1 s of quiet, then the look-making music (v2, public file)
    expect(DAY2.slice(look + 1, look + 4)).toEqual([{ t: 'bgm', track: null, fade: 1.2 }, { t: 'wait', s: 2.2 }, { t: 'bgm', track: 'd2-profile' }]);
    expect(at(say('まず、、、{name}の姿を、器の水に映せ。'))).toBe('d2-profile');
    expect(at((s) => s.t === 'pick4')).toBe('d2-profile');
    expect(at((s) => s.t === 'evolve' && s.who === 'self')).toBe('d2-profile');
    const fix = DAY2.findIndex((s) => s.t === 'scene' && s.id === 'D03-S004d');
    expect(DAY2[fix + 1]).toEqual({ t: 'bgm', track: null, fade: 1.5 });
    expect(DAY2[fix + 2]).toEqual({ t: 'bgm', track: 'moon', after: 2 });
    expect(at(say('、、、いい姿だ。'))).toBe('moon');
  });
  it('every day-2 track has a file; the new ones have a level and loop points inside the file', () => {
    const fs = require('node:fs') as typeof import('node:fs');
    for (const s of DAY2) if (s.t === 'bgm' && s.track && !BGM_REMOTE[s.track]) expect(fs.existsSync(`public/onboarding/bgm-${s.track}.m4a`), s.track).toBe(true);
    for (const t of ['d2-kimorin', 'd2-temple', 'd2-crimson']) {
      expect(BGM_LEVELS[t]).toBeGreaterThan(0);
      const [a, b] = BGM_LOOPS[t];
      expect(b - a).toBeGreaterThan(40);
    }
  });
});
