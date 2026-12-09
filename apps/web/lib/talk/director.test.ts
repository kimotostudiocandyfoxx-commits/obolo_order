import { describe, expect, it } from 'vitest';
import { freshMemory, packPoseFile, planCut, planTalk, punchOf, skyTimeOf, type LineIn } from './director';

const base = (text: string, extra: Partial<LineIn> = {}): LineIn => ({ text, who: 'a', at: 0, level: 'strong', gag: true, ...extra });
const zero = () => 0;

describe('演出ディレクター (client 2026-12-09)', () => {
  it('a shock tilts, a shout punches, a moved line pushes slowly', () => {
    expect(planCut(base('え、マジで！？'), freshMemory(), zero).cut.cam).toBe('tilt');
    expect(planCut(base('うおおお最高すぎる！！'), freshMemory(), zero).cut.cam).toBe('punch');
    expect(planCut(base('ほんとうにありがとう、うれしい'), freshMemory(), zero).cut.cam).toBe('slow');
  });

  it('the beats call’s staging wins (punch word, camera, sound)', () => {
    const r = planCut(base('それはやばい', { beats: [{ face: 'surprised', punch: 'やばい', cam: 'whip', sfx: 'glitch' }] }), freshMemory(), zero).cut;
    expect(r.cam).toBe('whip');
    expect(r.sfx).toBe('glitch');
    expect(r.punch).toBe('やばい');
  });

  it('never the same camera move twice running, and a peak is followed by a breath', () => {
    let mem = freshMemory();
    const a = planCut(base('え、マジで！？'), mem, zero);
    mem = a.mem;
    const b = planCut(base('うそでしょ！？'), mem, zero);
    expect(b.cut.cam).not.toBe(a.cut.cam);
    const c = planCut(base('うおおお最高すぎる！！'), freshMemory(), zero);
    const d = planCut(base('そうなんだ'), c.mem, zero);
    expect(['none', 'slow']).toContain(d.cut.cam);
  });

  it('ひかえめ / reduced motion: no camera extras, no sky, no physics', () => {
    for (const extra of [{ level: 'calm' as const }, { reduced: true }]) {
      const c = planCut(base('うおおお最高すぎる！！', extra), freshMemory(), zero).cut;
      expect(c.cam).toBe('none');
      expect(c.sky).toBeNull();
      expect(c.physics).toBe('none');
      expect(c.stinger).toBe(false);
    }
  });

  it('ふつう keeps only the gentle moves (no whip, shake or punch)', () => {
    const c = planCut(base('うおおお最高すぎる！！', { level: 'normal' }), freshMemory(), zero).cut;
    expect(['none', 'slow', 'tilt']).toContain(c.cam);
  });

  it('sky events now and then: not two lines running', () => {
    const cuts = planTalk(
      [
        { id: '1', ...base('やったー合格した！！') },
        { id: '2', ...base('おめでとう！最高！！', { who: 'b', at: 5000 }) },
        { id: '3', ...base('ありがとう、ほんとうれしい', { at: 9000 }) },
      ],
      () => zero,
    );
    const skies = ['1', '2', '3'].map((k) => cuts.get(k)!.sky);
    expect(skies[0]).not.toBeNull();
    expect(skies[1]).toBeNull();
  });

  it('a stinger at most every four lines', () => {
    const lines = Array.from({ length: 6 }, (_, k) => ({ id: String(k), ...base('うおおお最高すぎる！！', { who: k % 2 ? 'b' : 'a', at: k * 5000 }) }));
    const cuts = planTalk(lines, () => zero);
    const stingers = lines.map((l) => cuts.get(l.id)!.stinger);
    expect(stingers.filter(Boolean).length).toBeLessThanOrEqual(2);
  });

  it('two replies landing together in a group: a split screen', () => {
    const c = planCut(base('わかる！', { who: 'b', prevWho: 'a', prevAt: 1000, at: 2200, group: true }), freshMemory(), zero).cut;
    expect(c.split).toBe(true);
    const solo = planCut(base('わかる！', { who: 'b', prevWho: 'a', prevAt: 1000, at: 2200 }), freshMemory(), zero).cut;
    expect(solo.split).toBe(false);
    // a group's second voice comes 1.6–3.4 s after the first (pickGroupRepliers): still together
    expect(planCut(base('わかる！', { who: 'b', prevWho: 'a', prevAt: 1000, at: 4300, group: true }), freshMemory(), zero).cut.split).toBe(true);
    expect(planCut(base('わかる！', { who: 'b', prevWho: 'a', prevAt: 1000, at: 6000, group: true }), freshMemory(), zero).cut.split).toBe(false);
  });

  it('no gag: no boing / thud, no confetti', () => {
    const c = planCut(base('www ズコーってなった', { gag: false }), freshMemory(), zero).cut;
    expect(c.sfx).not.toBe('boing');
    expect(c.sky).not.toBe('confetti');
  });

  it('a display face by mood, never the same one three times running', () => {
    let mem = freshMemory();
    const faces: string[] = [];
    for (let k = 0; k < 4; k++) {
      const r = planCut(base('うおおお最高すぎる！！', { shout: true }), mem, zero);
      faces.push(r.cut.font!.split(',')[0]);
      mem = r.mem;
    }
    expect(faces[0]).toContain('Dela Gothic One');
    expect(new Set(faces).size).toBeGreaterThan(1);
  });

  it('the punch word: the beats call’s, else a marked run', () => {
    expect(punchOf('今日は**最高**だった')).toBe('最高');
    expect(punchOf('ふつうの文')).toBeNull();
  });

  it('the Moon sky follows the viewer’s clock', () => {
    expect(skyTimeOf(new Date(2026, 0, 1, 5))).toBe('dawn');
    expect(skyTimeOf(new Date(2026, 0, 1, 2))).toBe('midnight');
    expect(skyTimeOf(new Date(2026, 0, 1, 21))).toBe('night');
  });

  it('the art pack: lettering on a peak or a word that calls it, by the dials, never the same twice within four', () => {
    const peak = planCut(base('うおおお最高すぎる！！'), freshMemory(), zero).cut;
    expect(peak.letter?.id).toBeTruthy();
    expect(planCut(base('うおおお最高すぎる！！', { level: 'calm' }), freshMemory(), zero).cut.letter).toBeNull();
    expect(planCut(base('拍手！'), freshMemory(), zero).cut.letter?.id).toBe('pachipachi');
    expect(planCut(base('ズコーってなった', { gag: false }), freshMemory(), zero).cut.letter).toBeNull();
    expect(planCut(base('うおおお最高すぎる！！', { water: true }), freshMemory(), zero).cut.letter?.style).toBe('magic');
    let mem = freshMemory();
    const seen: string[] = [];
    for (let i = 0; i < 12; i++) {
      const r = planCut(base(i % 2 ? 'そうだね' : 'ドキドキする！！'), mem, zero);
      mem = r.mem;
      if (r.cut.letter) seen.push(r.cut.letter.id);
    }
    expect(seen.filter((x) => x === 'doki').length).toBeLessThanOrEqual(3);
  });

  it('the art pack: painted poses for the story characters on matching beats', () => {
    expect(planCut(base('www ウケる'), freshMemory(), zero).cut.pose).toBe('laugh');
    expect(planCut(base('え、マジで！？'), freshMemory(), zero).cut.listenPose).toBe('shock');
    expect(planCut(base('え、マジで！？', { self: true }), freshMemory(), zero).cut.pose).toBeNull();
    expect(packPoseFile({ of: 'kimorin', stand: '/x.webp' }, 'laugh')).toBe('/talk/poses/kimorin/laugh.webp');
    expect(packPoseFile({ of: 'cast-user', stand: '/u/me/stand.webp' }, 'laugh')).toBeNull();
  });
});
