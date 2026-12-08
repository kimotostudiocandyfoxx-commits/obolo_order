import { describe, expect, it } from 'vitest';
import { feelOf, miniMorae, miniPitchOf, miniSeedOf, MINI_ANIMALS, MINI_TIMBRE, MiniVoiceSpec, planMiniVoice } from './miniVoice';
import { SendDachiMessageBody } from './dachiVoice';

const spec = { animal: 'neko', pitch: 'mid', seed: 12345 } as const;

describe('mini voice: the words → morae', () => {
  it('kana as read: small ゃゅょ join, っ holds, ー holds, ん hums, marks pause', () => {
    const m = miniMorae('きょうはちょっと、ねー？');
    expect(m.map((x) => x.c + x.v)).toEqual(['kyo', 'u', 'ha', 'cho', 'Q', 'to', '|', 'ne', '-', '|']);
    expect(m.find((x) => x.mark === '？')).toBeTruthy();
    expect(miniMorae('ほんと').map((x) => x.v)).toEqual(['o', 'N', 'o']);
  });
  it('katakana is read like hiragana; each mora remembers its character', () => {
    expect(miniMorae('スゴイ').map((x) => x.c + x.v)).toEqual(['su', 'go', 'i']);
    expect(miniMorae('スゴイ').map((x) => x.at)).toEqual([0, 1, 2]);
  });
  it('a kanji is two morae, the same each time; emoji are silent', () => {
    const a = miniMorae('明日');
    expect(a).toHaveLength(4);
    expect(miniMorae('明日')).toEqual(a);
    expect(miniMorae('🌙')).toHaveLength(0);
  });
});

describe('mini voice: the plan', () => {
  it('is the same on every phone for the same words and spec', () => {
    expect(planMiniVoice('なるほどね、じゃあ明日いこう！', spec)).toEqual(planMiniVoice('なるほどね、じゃあ明日いこう！', spec));
  });
  it('stops after about 3 s; the rest of the words show at the typed pace (proposal 5)', () => {
    const long = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん'.repeat(2);
    const p = planMiniVoice(long, spec);
    expect(p.cut).toBe(true);
    expect(p.dur).toBeLessThan(3.6);
    expect(p.chars).toHaveLength([...long].length);
    // never goes back in time, and the last characters come after the voice ended
    for (let i = 1; i < p.chars.length; i++) expect(p.chars[i]).toBeGreaterThanOrEqual(p.chars[i - 1]);
    expect(p.chars[p.chars.length - 1]).toBeGreaterThan(p.dur * 1000);
  });
  it('ひかえめ is shorter and softer', () => {
    const t = 'きょうは、ほんとうに、たのしかったね！またあそぼうね！ぜったいだよ！';
    const n = planMiniVoice(t, spec, [], 'normal');
    const m = planMiniVoice(t, spec, [], 'calm');
    expect(m.dur).toBeLessThan(n.dur + 0.001);
    const avg = (p: typeof n) => p.blips.reduce((s, b) => s + b.amp, 0) / p.blips.length;
    expect(avg(m)).toBeLessThan(avg(n));
  });
  it('？ rises at the end; … sighs; 笑 giggles (proposal 4)', () => {
    const q = planMiniVoice('ほんとに？', spec).blips.filter((b) => b.kind === 'blip');
    expect(q[q.length - 1].f0End).toBeGreaterThan(q[q.length - 1].f0);
    expect(planMiniVoice('つかれた…', spec).blips.some((b) => b.kind === 'sigh')).toBe(true);
    expect(planMiniVoice('それな笑', spec).blips.some((b) => b.kind === 'giggle')).toBe(true);
    expect(planMiniVoice('www', spec).blips.filter((b) => b.kind === 'giggle')).toHaveLength(4);
  });
  it('feelings move it: sad lower and slower than smile (proposal 1)', () => {
    const t = 'そうなんだ。';
    const sad = planMiniVoice(t, spec, [{ face: 'sad' }]);
    const smile = planMiniVoice(t, spec, [{ face: 'smile' }]);
    const mean = (p: typeof sad) => p.blips.reduce((s, b) => s + b.f0, 0) / p.blips.length;
    expect(mean(sad)).toBeLessThan(mean(smile));
    expect(sad.dur).toBeGreaterThan(smile.dur);
    expect(feelOf({ face: 'surprised' }).jump).toBeGreaterThan(0);
  });
  it('marked words are louder and higher (proposal 6)', () => {
    const plain = planMiniVoice('すごい', spec).blips;
    const marked = planMiniVoice('!!すごい!!', spec).blips;
    expect(marked[0].amp).toBeGreaterThan(plain[0].amp);
    expect(marked[0].f0).toBeGreaterThan(plain[0].f0);
  });
  it('a quirk of one’s own: another seed, another melody; the animals sound apart (proposal 3)', () => {
    const a = planMiniVoice('おはよう', spec).blips.map((b) => Math.round(b.f0));
    const b = planMiniVoice('おはよう', { ...spec, seed: 999 }).blips.map((b) => Math.round(b.f0));
    expect(a).not.toEqual(b);
    const kuma = planMiniVoice('おはよう', { ...spec, animal: 'kuma' });
    const risu = planMiniVoice('おはよう', { ...spec, animal: 'risu' });
    expect(kuma.blips[1].f0).toBeLessThan(risu.blips[1].f0);
    expect(kuma.dur).toBeGreaterThan(risu.dur);
    expect(new Set(MINI_ANIMALS.map((x) => JSON.stringify(MINI_TIMBRE[x]))).size).toBe(MINI_ANIMALS.length);
  });
  it('the characters keep time with the blips while the voice sounds (proposal 2)', () => {
    const p = planMiniVoice('あいう', spec);
    expect(p.chars).toEqual(p.blips.map((b) => Math.round(b.t * 1000)));
  });
});

describe('mini voice: the spec and the pitch step', () => {
  it('the pitch step from the member’s own voice — never a gender label', () => {
    expect(miniPitchOf(120)).toBe('low');
    expect(miniPitchOf(190)).toBe('mid');
    expect(miniPitchOf(260)).toBe('high');
    expect(miniPitchOf(null)).toBe('mid');
  });
  it('a stable seed; the spec travels with a text message', () => {
    expect(miniSeedOf('abc')).toBe(miniSeedOf('abc'));
    expect(MiniVoiceSpec.safeParse({ animal: 'tora', pitch: 'mid', seed: 1 }).success).toBe(false);
    const body = SendDachiMessageBody.parse({ text: 'やっほー', mini: spec });
    expect('mini' in body && body.mini).toEqual(spec);
  });
});
