import { describe, expect, it } from 'vitest';
import { crowdBob, flashAt, FLASH_MAX, kicksOf, lyricTokens, shotFor, titleTokens } from './stage';
import { CYPHER_MODES } from './modes';

describe('client 2026-12-07 (土星のサイファー・MVのような演出): the camera', () => {
  it('a hard cut to a close-up when someone takes the mic, eased angles after, wide every 4th bar', () => {
    const first = shotFor({ bar: 10, active: 2, turnBar: 10, count: 0, cut: false, reduced: false });
    expect(first.kind).toBe('close');
    expect(first.cut).toBe(true);
    const later = [11, 12, 13, 14].map((bar) => shotFor({ bar, active: 2, turnBar: 10, count: 0, cut: false, reduced: false }));
    expect(later.every((s) => !s.cut)).toBe(true);
    expect(later[2].kind).toBe('wide');
    for (const s of later) {
      // the pan and roll stay small enough for the oversized stage picture never to show its edge
      expect(s.scale - 1).toBeGreaterThanOrEqual(Math.abs(s.x) * 2 - 1e-9);
      expect(Math.abs(s.rot)).toBeLessThanOrEqual(2.5);
    }
  });

  it('wide for the count-in, the beat cut, between turns and with reduced motion', () => {
    for (const o of [{ count: 2 }, { cut: true }, { active: -1 }, { reduced: true }]) {
      expect(shotFor({ bar: 5, active: 1, turnBar: 4, count: 0, cut: false, reduced: false, ...o }).kind).toBe('wide');
    }
  });
});

describe('client 2026-12-07: the lights follow the kick, gently', () => {
  it('a flash on the kick, softer on the snare, none off-beat, never above the cap', () => {
    const pattern = kicksOf(CYPHER_MODES.find((m) => m.id === 'hiphop')!);
    const at = (beatInBar: number, phase = 0) => flashAt({ beatInBar, phase, beatSec: 60 / 89, pattern, reduced: false, cut: false, count: 0 });
    expect(at(0)).toBeCloseTo(FLASH_MAX, 5);
    expect(at(1)).toBeLessThan(at(0));
    expect(at(1)).toBeGreaterThan(0);
    expect(at(0, 0.6)).toBeLessThan(at(0) * 0.2);
    for (let b = 0; b < 4; b++) for (let p = 0; p < 1; p += 0.05) expect(at(b, p)).toBeLessThanOrEqual(FLASH_MAX);
  });

  it('off with reduced motion and in the beat cut; four-on-the-floor flashes on every beat', () => {
    const pattern = kicksOf(CYPHER_MODES.find((m) => m.id === 'ageage')!);
    expect(pattern.kick).toEqual([0, 1, 2, 3]);
    expect(flashAt({ beatInBar: 0, phase: 0, beatSec: 0.5, pattern, reduced: true, cut: false, count: 0 })).toBe(0);
    expect(flashAt({ beatInBar: 0, phase: 0, beatSec: 0.5, pattern, reduced: false, cut: true, count: 0 })).toBe(0);
  });

  it('the crowd bobs on the beat, the second row half a beat later; still with reduced motion', () => {
    const [a0, b0] = crowdBob(0, false);
    expect(a0).toBe(1);
    expect(b0).toBeLessThan(0.5);
    expect(crowdBob(0.5, false)[1]).toBe(1);
    expect(crowdBob(0.3, true)).toEqual([0, 0]);
  });
});

describe('client 2026-12-07 pick 2: the words pop in piece by piece', () => {
  it('cuts a Japanese line into readable pieces, all the text kept, some big', () => {
    const line = 'きょうも土星でマイクをにぎる、みんな最高！';
    const t = lyricTokens(line);
    expect(t.length).toBeGreaterThanOrEqual(3);
    expect(t.map((x) => x.text).join('').replace(/\s/g, '')).toBe(line.replace(/\s/g, ''));
    expect(t.every((x) => Array.from(x.text).length <= 8)).toBe(true);
    expect(t.some((x) => x.big)).toBe(true);
    expect(t.find((x) => x.text.includes('！'))?.big).toBe(true);
    expect(t.every((x) => Math.abs(x.rot) <= 6)).toBe(true);
  });

  it('empty text gives nothing; the same line always gives the same pieces', () => {
    expect(lyricTokens('  ')).toEqual([]);
    expect(lyricTokens('ラップで勝負だ')).toEqual(lyricTokens('ラップで勝負だ'));
  });
});

describe('a title in the cut-in breaks only at its own breaks (client 2026-12-08)', () => {
  const txt = (t: string) => titleTokens(t).map((x) => x.text);
  it('never cuts a kana word in the middle', () => {
    expect(txt('まめちしき')).toEqual(['まめちしき']);
    expect(txt('はつめいか')).toEqual(['はつめいか']);
    expect(txt('灯りじゃ')).toEqual(['灯りじゃ']);
  });
  it('breaks after ・ and spaces, keeping ・ on the piece before', () => {
    expect(txt('オニ・ゲーム・ブギ')).toEqual(['オニ・', 'ゲーム・', 'ブギ']);
    expect(txt('ゲート・オブ・ザ・ナイト')).toEqual(['ゲート・', 'オブ・', 'ザ・', 'ナイト']);
    expect(txt('サーぽんの オレンジいろ')).toEqual(['サーぽんの', 'オレンジいろ']);
  });
  it('the whole title is always there', () => {
    for (const t of ['マダム・ワルツ', 'ゲート・オブ・ザ・ナイト', 'ながいながいおはなしのはじまりはじまり', '夜空のドライブ！']) {
      expect(txt(t).join('').replace(/\s/g, '')).toBe(t.replace(/\s/g, ''));
    }
  });
  it('a long run is cut into pieces of a readable size, never before a small kana or ー', () => {
    const p = txt('ながいながいおはなしのはじまりはじまり');
    expect(p.length).toBeGreaterThan(1);
    for (const x of p) {
      expect(Array.from(x).length).toBeLessThanOrEqual(12);
      expect(/^[ぁぃぅぇぉっゃゅょーァィゥェォッャュョ]/.test(x)).toBe(false);
    }
  });
  it('empty: nothing', () => expect(titleTokens('  ')).toEqual([]));
});

describe('lyricTokens by phrase (client 2026-12-14)', () => {
  it('keeps a verb with its ending', () => {
    const t = lyricTokens('そう言っています。').map((x) => x.text);
    expect(t.some((x) => x.endsWith('言ってい'))).toBe(false);
  });
});
