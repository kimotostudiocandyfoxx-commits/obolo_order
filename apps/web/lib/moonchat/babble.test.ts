import { describe, expect, it } from 'vitest';
import { BABBLE_PRESETS, BATI_BABBLE, FRIEND_KIRA, FRIEND_MARU, FRIEND_SHIZUKA, MAX_BLIPS_PER_SEC, babbleProfileFor, babbleSchedule, conversationPlan, popBlips, sparkleBlips } from './babble';

const LINES = ['やっほ♪なにしたい？', 'きょうは いい てんきだね。おさんぽに いこうよ。', 'ほんとに？ すごい！', 'ねえ、きいて。ぼくね、きのう ふしぎな ゆめを みたんだ。', 'abc、def. 月の魔法で、流れ星を見に行こう'];
const LONG = 'あのね、きょうは ほんとうに いろんな ことが あって、まず あさに ねぼうして、それから まいごの ねこを たすけて、さいごに おほしさまを みたんだよ。すごいでしょ？';
const ALL = [...BABBLE_PRESETS.map((p) => p.profile), babbleProfileFor('friend-xyz'), babbleProfileFor('a')];
const endPitch = (b: { freq: number; glide: number }) => b.freq * 2 ** (b.glide / 12);

describe('schedule basics', () => {
  it('has no NaN / out-of-range values for any profile and text, including odd input', () => {
    for (const p of ALL) for (const t of [...LINES, LONG, '', ' ', '？', '！？', '。。。', '😀', 'ー', 'ゃ', '\n', 'ａ１', '😀？']) {
      const s = babbleSchedule(t, p);
      expect(Number.isFinite(s.duration)).toBe(true);
      for (const b of s.blips) {
        for (const v of [b.t, b.dur, b.freq, b.glide, b.gain, b.tri, b.bell, b.cutoff]) expect(Number.isFinite(v)).toBe(true);
        expect(b.t).toBeGreaterThanOrEqual(0); expect(b.t).toBeLessThanOrEqual(s.duration + 0.5);
        expect(b.freq).toBeGreaterThanOrEqual(110); expect(b.freq).toBeLessThanOrEqual(4200);
        expect(b.gain).toBeGreaterThan(0); expect(b.gain).toBeLessThanOrEqual(0.6);
        expect(b.dur).toBeGreaterThanOrEqual(0.035); expect(b.dur).toBeLessThanOrEqual(0.11);
      }
      s.charAt.forEach((x) => expect(Number.isFinite(x)).toBe(true));
    }
  });
  it('is deterministic', () => {
    for (const p of ALL) for (const t of LINES) expect(babbleSchedule(t, p)).toEqual(babbleSchedule(t, p));
    expect(babbleProfileFor('friend-xyz')).toEqual(babbleProfileFor('friend-xyz'));
  });
  it('different text / different character gives a different melody', () => {
    expect(babbleSchedule(LINES[0], BATI_BABBLE).blips.map((b) => b.freq)).not.toEqual(babbleSchedule(LINES[1], BATI_BABBLE).blips.map((b) => b.freq));
    expect(babbleSchedule(LINES[1], BATI_BABBLE).blips[0].freq).not.toBe(babbleSchedule(LINES[1], FRIEND_SHIZUKA).blips[0].freq);
  });
  it('blips are in time order, inside the line, and soft-enveloped lengths stay 40-70 ms for plain moras', () => {
    const s = babbleSchedule(LINES[1], FRIEND_MARU);
    for (let i = 1; i < s.blips.length; i++) expect(s.blips[i].t).toBeGreaterThanOrEqual(s.blips[i - 1].t);
    for (const b of s.blips.filter((x) => !x.accent)) { expect(b.dur).toBeGreaterThanOrEqual(0.04 * 0.9); expect(b.dur).toBeLessThanOrEqual(0.071); }
  });
  it('the first blip is at the start and the duration follows the reveal pace', () => {
    const s = babbleSchedule('こんにちは', BATI_BABBLE);
    expect(s.blips[0].t).toBe(0);
    expect(s.duration).toBeCloseTo(0.45 + 5 * 0.16, 5);
  });
});

describe('？ ！ and particles', () => {
  const plain = (t: string, p = BATI_BABBLE) => babbleSchedule(t, p).blips;
  it('rises at the end of a line ending with ？ or ?', () => {
    for (const p of ALL) for (const t of ['なにしたい？', 'なにしたい?', 'ほんとに？ すごい！ ほんとう？']) {
      const b = plain(t, p); const last = b[b.length - 1];
      expect(last.accent).toBe('q');
      expect(last.glide).toBeGreaterThan(p.glide + 3);
      const rest = b.slice(0, -1).map(endPitch).sort((x, y) => x - y);
      expect(endPitch(last)).toBeGreaterThan(rest[Math.floor(rest.length / 2)] * 1.1);
      expect(endPitch(last)).toBeGreaterThanOrEqual(Math.max(...rest) * 0.999);
    }
  });
  it('no rise without a question mark', () => {
    const b = plain('なにしたい。');
    expect(b.some((x) => x.accent === 'q')).toBe(false);
    expect(b[b.length - 1].glide).toBeLessThan(BATI_BABBLE.glide + 1);
  });
  it('！ makes the last blip stronger and a bit higher', () => {
    const b = plain('きょうは たのしかったよ！'); const last = b[b.length - 1]; const prev = b[b.length - 2];
    expect(prev).toBeDefined();
    expect(last.accent).toBe('e');
    expect(last.gain).toBeGreaterThan(prev.gain * 1.1);
    const rest = b.slice(0, -1).map((x) => x.freq).sort((x, y) => x - y);
    expect(last.freq).toBeGreaterThan(rest[Math.floor(rest.length / 2)]);
    expect(last.glide).toBeLessThan(plain('きょうは たのしかったよ？').slice(-1)[0].glide); // smaller than a question's rise
  });
  it('sentence-final ね / よ lift a little, but not in the middle of a sentence', () => {
    const a = plain('いい てんきだね。'); expect(a[a.length - 1].accent).toBe('f');
    const m = plain('ねこが すき。'); expect(m[0].accent).toBeUndefined();
    const y = plain('いこうよ'); expect(y[y.length - 1].accent).toBe('f');
  });
  it('！？ together counts as a question', () => { const b = plain('えっ！？'); expect(b[b.length - 1].accent).toBe('q'); });
});

describe('pauses', () => {
  it('commas and full stops leave a gap bigger than the normal step; spaces a tiny one', () => {
    const t = 'あいう、えおか。きくけ こさし';
    const s = babbleSchedule(t, BATI_BABBLE, { duration: 3 });
    const at = (ch: string) => s.blips.find((b) => Math.abs(b.t - s.charAt[[...t].indexOf(ch)]) < 1e-3)!;
    const gapAfter = (prev: string, next: string) => at(next).t - at(prev).t;
    const step = gapAfter('あ', 'い');
    expect(gapAfter('う', 'え')).toBeGreaterThan(step * 2);
    expect(gapAfter('か', 'き')).toBeGreaterThan(gapAfter('う', 'え'));
    expect(gapAfter('け', 'こ')).toBeGreaterThan(step * 1.2);
    expect(gapAfter('け', 'こ')).toBeLessThan(step * 2);
  });
  it('punctuation and symbols themselves make no blip', () => {
    expect(babbleSchedule('、。！？♪ 〜', BATI_BABBLE).blips.length).toBe(0);
    expect(babbleSchedule('😀', BATI_BABBLE).blips.length).toBe(0);
  });
});

describe('density', () => {
  const rate = (t: string, o = {}) => { const s = babbleSchedule(t, BATI_BABBLE, o); return s.blips.length / s.duration; };
  it('never exceeds 12 blips per second anywhere (any 1 s window)', () => {
    for (const t of [LONG, LONG + LONG, 'あ'.repeat(120), 'あいうえおかきくけこ'.repeat(10)]) for (const d of ['normal', 'sparse'] as const) {
      const b = babbleSchedule(t, BATI_BABBLE, { density: d }).blips;
      for (let i = 0; i < b.length; i++) { const n = b.filter((x) => x.t >= b[i].t && x.t < b[i].t + 1).length; expect(n).toBeLessThanOrEqual(MAX_BLIPS_PER_SEC); }
    }
  });
  it('skips blips for long text, and sparse is sparser than normal', () => {
    const s = babbleSchedule(LONG, BATI_BABBLE);
    expect(s.blips.length).toBeLessThan(s.voiced);
    expect(s.blips.length / s.duration).toBeLessThanOrEqual(8.6);
    expect(rate(LONG, { density: 'sparse' })).toBeLessThan(rate(LONG));
    expect(rate(LONG, { density: 'sparse' })).toBeLessThanOrEqual(5.6);
  });
  it('keeps every blip of a short line', () => { const s = babbleSchedule('やっほ なにしたい？', BATI_BABBLE); expect(s.blips.length).toBe(s.voiced); });
  it('keeps the accents of a long line', () => { const b = babbleSchedule(LONG, BATI_BABBLE, { density: 'sparse' }).blips; expect(b[b.length - 1].accent).toBe('q'); });
});

describe('characters', () => {
  const avg = (p: typeof BATI_BABBLE) => { const f = babbleSchedule(LINES[1], p).blips.map((b) => b.freq); return f.reduce((a, c) => a + c, 0) / f.length; };
  it('presets are clearly different in pitch: bati > kira > maru > shizuka', () => {
    expect(avg(BATI_BABBLE)).toBeGreaterThan(avg(FRIEND_KIRA) * 1.1);
    expect(avg(FRIEND_KIRA)).toBeGreaterThan(avg(FRIEND_MARU) * 1.1);
    expect(avg(FRIEND_MARU)).toBeGreaterThan(avg(FRIEND_SHIZUKA) * 1.1);
  });
  it('bati glides up and is bell-like, shizuka settles down', () => { expect(BATI_BABBLE.glide).toBeGreaterThan(0.8); expect(BATI_BABBLE.bell).toBeGreaterThan(0.3); expect(FRIEND_SHIZUKA.glide).toBeLessThan(0); });
  it('a friend id maps to a stable, valid voice; ids spread over the presets', () => {
    const ids = Array.from({ length: 40 }, (_, i) => `f${i}`); const seen = new Set(ids.map((i) => babbleProfileFor(i).tri));
    expect(seen.size).toBeGreaterThanOrEqual(3);
    for (const i of ids) { const p = babbleProfileFor(i); expect(p.baseHz).toBeGreaterThan(250); expect(p.baseHz).toBeLessThan(900); expect(p.len).toBeGreaterThanOrEqual(0.04); expect(p.len).toBeLessThanOrEqual(0.07); }
    expect(babbleProfileFor('bati')).toEqual(BATI_BABBLE);
  });
});

describe('effects and conversation', () => {
  it('effects are off by default and switchable', () => {
    expect(babbleSchedule(LINES[0], BATI_BABBLE).blips.some((b) => b.kind !== 'mora')).toBe(false);
    const on = babbleSchedule(LINES[0], BATI_BABBLE, { bubblePop: true, sparkle: true });
    expect(on.blips.filter((b) => b.kind === 'pop').length).toBe(1);
    expect(on.blips.filter((b) => b.kind === 'sparkle').length).toBe(3);
    expect(on.blips[0].kind).toBe('pop');
    for (const b of [...popBlips(0), ...sparkleBlips(0)]) expect(b.gain).toBeLessThan(0.2);
  });
  it('a conversation alternates lines one after another without overlap', () => {
    const plan = conversationPlan([{ who: 'bati', text: 'やっほ♪' }, { who: 'f1', text: 'なにしたい？' }, { who: 'bati', text: 'おさんぽ！' }], babbleProfileFor);
    for (let i = 1; i < plan.length; i++) expect(plan[i].start).toBeGreaterThanOrEqual(plan[i - 1].start + plan[i - 1].schedule.duration);
  });
});
