import { describe, expect, it } from 'vitest';
import { applyPreset, autotune, pitchShift, pitchTrack, SCALES, snapToScale, stretch } from './dsp';
import { synthBeat } from './beats';
import { CYPHER_MODES, barSeconds, beatSeconds, dealVoices, downbeatOf, loopOf, modeOf, rootHz } from './modes';
import type { VoicePreset } from './dsp';
import { envelope, MAX_STRETCH, nextGrid, phrasesOf, placePerson, planRound } from './plan';
import { processTake } from './fx';
import { captionOf } from '@/components/player/CypherView';

const SR = 44100;

/** a voice-like buzz: a pulse train through a vowel-ish formant, at `hz(t)` */
function buzz(sec: number, hz: (t: number) => number, gaps: [number, number][] = []): Float32Array {
  const n = Math.round(sec * SR);
  const x = new Float32Array(n);
  let ph = 0;
  for (let k = 0; k < n; k++) {
    const t = k / SR;
    if (gaps.some(([a, b]) => t >= a && t < b)) continue;
    ph += hz(t) / SR;
    const p = ph - Math.floor(ph);
    // a damped resonance restarting every period ~ a glottal pulse through a formant at 700 Hz
    x[k] = Math.exp(-p * 9) * Math.sin(2 * Math.PI * 700 * (p / hz(t))) * 0.6;
  }
  return x;
}

const median = (a: Float32Array) => {
  const v = Array.from(a).filter((x) => x > 0).sort((p, q) => p - q);
  return v.length ? v[Math.floor(v.length / 2)] : 0;
};

describe('client 2026-12-07 (土星のサイファー): the voice effects', () => {
  it('reads the pitch of a steady voice', () => {
    expect(median(pitchTrack(buzz(1, () => 200), SR).f0)).toBeCloseTo(200, -1);
  });

  it('the rapper shift lowers the pitch by 3 semitones and keeps the length', () => {
    const x = buzz(1.2, () => 200);
    const y = pitchShift(x, SR, -3);
    expect(y.length).toBe(x.length);
    const f = median(pitchTrack(y, SR).f0);
    expect(Math.abs(12 * Math.log2(f / 200) + 3)).toBeLessThan(0.5);
  });

  it('autotune snaps a sliding voice to the notes of the scale', () => {
    const root = rootHz('A');
    const x = buzz(1.5, (t) => 200 * Math.pow(2, (t * 3) / 12)); // a slow 3-semitone slide
    const y = autotune(x, SR, { rootHz: root, scale: SCALES.minor, semitones: 0, retune: 1 });
    const f = pitchTrack(y, SR).f0;
    let near = 0;
    let all = 0;
    for (const hz of f) {
      if (!hz) continue;
      all++;
      const target = snapToScale(hz, root, SCALES.minor);
      if (Math.abs(1200 * Math.log2(hz / target)) < 35) near++;
    }
    expect(all).toBeGreaterThan(50);
    expect(near / all).toBeGreaterThan(0.8);
  });

  it('time-stretch changes the length and keeps the pitch', () => {
    const x = buzz(1, () => 220);
    const y = stretch(x, SR, 1.08);
    expect(Math.abs(y.length - x.length * 1.08)).toBeLessThan(2);
    expect(Math.abs(12 * Math.log2(median(pitchTrack(y, SR).f0) / 220))).toBeLessThan(0.4);
  });

  it('every preset gives finite stereo, never clipping', () => {
    const x = buzz(1, () => 180, [[0.4, 0.6]]);
    const all: VoicePreset[] = ['rapper', 'deep', 'anon', 'phone', 'grit', 'slap', 'robot', 'emo', 'hype', 'chill', 'dry'];
    for (const p of all) {
      const [l, r] = applyPreset(x, SR, p, { rootHz: rootHz('D'), scale: SCALES.minor });
      expect(l.length).toBe(r.length);
      expect(l.length).toBeGreaterThanOrEqual(x.length);
      let peak = 0;
      for (let k = 0; k < l.length; k++) {
        expect(Number.isFinite(l[k]) && Number.isFinite(r[k])).toBe(true);
        peak = Math.max(peak, Math.abs(l[k]), Math.abs(r[k]));
      }
      expect(peak).toBeLessThanOrEqual(1);
      expect(peak).toBeGreaterThan(0.3);
    }
  });
});

describe('client 2026-12-07 (土星のサイファー): the placeholder beats', () => {
  it('each mode renders intro + loop bars at its BPM, in range', () => {
    for (const m of CYPHER_MODES) {
      const [l, r] = synthBeat(m, 22050);
      const want = Math.round(barSeconds(m.beat) * (m.beat.introBars + m.beat.loopBars) * 22050);
      expect(l.length).toBe(want);
      expect(r.length).toBe(want);
      let peak = 0;
      for (let k = 0; k < l.length; k += 7) peak = Math.max(peak, Math.abs(l[k]));
      expect(peak).toBeGreaterThan(0.1);
      expect(peak).toBeLessThanOrEqual(0.81);
    }
  });

  it('the modes are the four the client named, each with its own voice', () => {
    expect(CYPHER_MODES.map((m) => m.label)).toEqual(['アゲアゲ', 'ラッパー', 'エモ', 'チル']);
    expect(new Set(CYPHER_MODES.map((m) => m.voice)).size).toBe(4);
  });

  it('ラッパー plays the client\'s beat: 89 BPM, the first kororin on its drop at ~4 s, looping on whole bars', () => {
    const m = modeOf('hiphop');
    expect(m.beat.src).toBe('/planets/saturn/beats/rapper.mp3');
    expect(downbeatOf(m.beat)).toBeCloseTo(4.084, 3);
    const loop = loopOf(m.beat);
    const bars = (loop.to - loop.from) / barSeconds(m.beat);
    expect(Math.abs(bars - Math.round(bars))).toBeLessThan(1e-6);
    expect(loop.to).toBeLessThanOrEqual(113.08);
    const turns = planRound([[{ from: 0.1, to: 2 }], [{ from: 0, to: 1.2 }]], m.beat, downbeatOf(m.beat));
    expect(turns[0].start).toBeCloseTo(4.084, 6);
    // every start is on the beat grid from the drop
    for (const t of turns) for (const p of t.placed) {
      const k = (p.at - 4.084) / beatSeconds(m.beat);
      expect(Math.abs(k - Math.round(k))).toBeLessThan(1e-6);
    }
  });

  it('ラッパー deals the kororins different voices (no two neighbours alike, the same for the whole round)', () => {
    const m = modeOf('hiphop');
    let s = 1;
    const v = dealVoices(m, 12, () => ((s = (s * 16807) % 2147483647) / 2147483647));
    expect(v).toHaveLength(12);
    expect(new Set(v).size).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < v.length; i++) expect(v[i]).not.toBe(v[i - 1]);
    for (const p of v) expect(m.voices).toContain(p);
    expect(new Set(dealVoices(modeOf('emo'), 5))).toEqual(new Set(['emo']));
  });
});

describe('client 2026-12-07 (土星のサイファー): on the beat', () => {
  const beat = { ...CYPHER_MODES[1].beat, bpm: 90, src: null, downbeat: undefined, loop: undefined, introBars: 0 }; // a plain 90 BPM grid from 0
  const bar = barSeconds(beat);
  const b1 = beatSeconds(beat);

  it('cuts a long post into phrases at its pauses', () => {
    const x = buzz(6, () => 190, [[1.4, 1.8], [3.0, 3.35], [4.6, 5.0]]);
    const ph = phrasesOf(envelope(x, SR), 0.01, bar);
    expect(ph.length).toBeGreaterThanOrEqual(3);
    for (const p of ph) expect(p.to - p.from).toBeLessThanOrEqual(bar * 1.6 + 0.01);
  });

  it('a run-on post with no pauses is still cut to about a bar', () => {
    const x = buzz(9, () => 190);
    const ph = phrasesOf(envelope(x, SR), 0.01, bar);
    expect(ph.length).toBeGreaterThanOrEqual(3);
  });

  it('the first phrase starts on a bar line, the next ones on beats, never overlapping', () => {
    const { placed, end } = placePerson([{ from: 0, to: 1.3 }, { from: 1.6, to: 2.5 }, { from: 2.9, to: 4.4 }], beat, 0.3);
    expect(placed[0].at).toBeCloseTo(bar, 6);
    for (let i = 1; i < placed.length; i++) {
      expect(Math.abs(placed[i].at / b1 - Math.round(placed[i].at / b1))).toBeLessThan(1e-6);
      const prevEnd = placed[i - 1].at + (placed[i - 1].to - placed[i - 1].from) * placed[i - 1].stretch;
      expect(placed[i].at).toBeGreaterThanOrEqual(prevEnd);
    }
    for (const p of placed) expect(Math.abs(p.stretch - 1)).toBeLessThanOrEqual(MAX_STRETCH + 1e-9);
    expect(end).toBeGreaterThan(placed[2].at);
  });

  it('demo 1: the next person comes in on the next beat after a short breath — no waiting for the next bar', () => {
    const turns = planRound([[{ from: 0, to: 2.2 }], [{ from: 0, to: 1.0 }], [{ from: 0, to: 1.7 }], []], beat, bar);
    expect(turns).toHaveLength(3);
    expect(turns[0].start).toBeCloseTo(bar, 6);
    for (let i = 1; i < turns.length; i++) {
      expect(turns[i].start).toBeCloseTo(nextGrid(turns[i - 1].end + b1 / 2, b1), 6);
      const gap = turns[i].start - turns[i - 1].end;
      expect(gap).toBeGreaterThanOrEqual(b1 / 2 - 1e-6);
      expect(gap).toBeLessThan(b1 * 1.5 + 1e-6);
      expect(Math.abs(turns[i].start / b1 - Math.round(turns[i].start / b1))).toBeLessThan(1e-6);
    }
  });

  it('the fast modes lay a person\'s phrases on eighths (tighter), still never overlapping', () => {
    const ph = [{ from: 0, to: 0.9 }, { from: 1.1, to: 1.8 }, { from: 2.0, to: 2.6 }];
    const tight = placePerson(ph, beat, 0, { entry: 'bar', phraseStep: 0.5 });
    const loose = placePerson(ph, beat, 0, { entry: 'bar', phraseStep: 1 });
    expect(tight.end).toBeLessThanOrEqual(loose.end + 1e-6);
    for (let i = 1; i < tight.placed.length; i++) {
      const k = tight.placed[i].at / (b1 / 2);
      expect(Math.abs(k - Math.round(k))).toBeLessThan(1e-6);
      const prevEnd = tight.placed[i - 1].at + (tight.placed[i - 1].to - tight.placed[i - 1].from) * tight.placed[i - 1].stretch;
      expect(tight.placed[i].at).toBeGreaterThanOrEqual(prevEnd - 1e-6);
    }
  });
});

describe('client 2026-12-07 (土星のサイファー, demo 1): faster, clearer', () => {
  it('the robot is out of the rapper pool (MIKIE⭐︎DRILL\'s turn could not be understood)', () => {
    expect(modeOf('hiphop').voices).not.toContain('robot');
  });

  it('ラッパー raps faster: the take is time-compressed by the mode speed, pitch kept', () => {
    const m = modeOf('hiphop');
    expect(m.speed).toBeGreaterThanOrEqual(1.15);
    expect(m.speed).toBeLessThanOrEqual(1.3);
    expect(modeOf('chill').speed).toBeLessThan(m.speed);
    const x = buzz(2, () => 200, [[0.8, 1.25]]);
    const r = processTake({ x, sr: SR, preset: 'dry', rootHz: rootHz('D'), scale: SCALES.minor, speed: m.speed, maxPhraseS: 0.9 });
    expect(Math.abs(r.L.length - Math.round(x.length / m.speed)) / x.length).toBeLessThan(0.1);
    expect(Math.abs(12 * Math.log2(median(pitchTrack(r.L, SR).f0) / 200))).toBeLessThan(0.5);
    expect(r.phrases.length).toBeGreaterThanOrEqual(2);
  });

  it('every voice keeps the words: the preset stays close to the dry voice\'s loudness shape', () => {
    // the envelope of the effected voice follows the dry one (words = the rises and falls of loudness)
    const x = buzz(2, () => 170, [[0.3, 0.45], [0.8, 0.95], [1.3, 1.5]]);
    const ex = envelope(x, SR, 0.02);
    for (const p of modeOf('hiphop').voices ?? []) {
      const [l] = applyPreset(x, SR, p, { rootHz: rootHz('D'), scale: SCALES.minor });
      const el = envelope(l.subarray(0, x.length), SR, 0.02);
      let sxy = 0, sxx = 0, syy = 0, mx = 0, my = 0;
      const n = Math.min(ex.length, el.length);
      for (let k = 0; k < n; k++) { mx += ex[k] / n; my += el[k] / n; }
      for (let k = 0; k < n; k++) { const a = ex[k] - mx, b = el[k] - my; sxy += a * b; sxx += a * a; syy += b * b; }
      expect(sxy / Math.sqrt(sxx * syy), p).toBeGreaterThan(0.7);
    }
  });

  it('the caption follows the phrase being rapped', () => {
    expect(captionOf('こんにちは、元気？今日もやるよ！', 0, 2)).toContain('こんにちは');
    expect(captionOf('こんにちは、元気？今日もやるよ！', 1, 2)).toContain('やるよ');
    expect(captionOf('ひとこと', 0, 1)).toBe('ひとこと');
    expect(captionOf('', 0, 3)).toBe('');
  });
});
