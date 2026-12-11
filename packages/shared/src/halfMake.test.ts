import { describe, expect, it } from 'vitest';
import { HALF_MAKE_MANA, HALF_MAKE_STEP, HALF_MAGICS, halfCraftPrompt, halfCraftTitle, halfCraftWhat, halfGameModeOf, halfGameStages, halfGameWorldOf, halfRhythmChart } from './index';

describe('半月編 H5: the 中級 game and craft (HALF-S008 / S009)', () => {
  it('uses mana (the script estimates) and sits at the 7th and 8th steps', () => {
    expect(HALF_MAKE_MANA).toEqual({ game: 2, craft: 1 });
    expect(HALF_MAGICS[HALF_MAKE_STEP.game - 1]).toBe('game');
    expect(HALF_MAGICS[HALF_MAKE_STEP.craft - 1]).toBe('craft');
  });

  it('reads the answers (cards or words); おまかせ picks a world by the seed', () => {
    expect(halfGameWorldOf('森')).toBe('forest');
    expect(halfGameWorldOf('海の中')).toBe('sea');
    expect(halfGameWorldOf('空')).toBe('sky');
    expect(halfGameWorldOf('宇宙')).toBe('space');
    expect(['forest', 'sea', 'sky', 'space']).toContain(halfGameWorldOf('おまかせ', 5));
    expect(halfGameModeOf('ジャンプでよける')).toBe('jump');
    expect(halfGameModeOf('タイミングよくタップ')).toBe('tap');
    expect(halfGameModeOf('星を集める')).toBe('collect');
  });

  it('charts a song from its BPM: easy, in time, the same each time', () => {
    const a = halfRhythmChart({ bpm: 135, seconds: 20, mode: 'tap', seed: 1 });
    const b = halfRhythmChart({ bpm: 135, seconds: 20, mode: 'tap', seed: 1 });
    expect(a).toEqual(b);
    expect(a[0].t).toBe(2);
    expect(a[a.length - 1].t).toBeLessThanOrEqual(18.5);
    // every other beat at 135 BPM: 60/135*2 ≈ 0.889 s apart
    expect(a[1].t - a[0].t).toBeCloseTo((60 / 135) * 2, 2);
    // never the same lane three times running
    for (let i = 2; i < a.length; i++) expect(a[i].lane === a[i - 1].lane && a[i].lane === a[i - 2].lane).toBe(false);
    expect(halfRhythmChart({ bpm: 135, seconds: 20, mode: 'jump' }).every((n) => n.lane === 1)).toBe(true);
    // a song with no tempo still plays
    expect(halfRhythmChart({ bpm: 0, seconds: 10, mode: 'collect' }).length).toBeGreaterThan(0);
  });

  it('stages: the oldest song first (about 30 s), the newest second (20 s); one song = one stage', () => {
    const s = (id: string, savedAt: string, seconds = 60) => ({ id, savedAt, bpm: 135, seconds, url: `u-${id}` });
    expect(halfGameStages([s('new', '2026-12-10'), s('old', '2026-12-01')]).map((x) => [x.song.id, x.seconds])).toEqual([
      ['old', 30],
      ['new', 20],
    ]);
    expect(halfGameStages([s('only', '2026-12-01')])).toHaveLength(1);
    expect(halfGameStages([])).toEqual([]);
  });

  it('craft: the words as said, おまかせ picks; one object, no text, the animal motif when asked', () => {
    expect(halfCraftWhat('扇子')).toBe('扇子');
    expect(halfCraftWhat('おまかせ', 1)).not.toBe('おまかせ');
    const p = halfCraftPrompt({ what: '帽子', animal: 'ペンギン' });
    expect(p).toMatch(/帽子/);
    expect(p).toMatch(/ペンギン motif/);
    expect(p).toMatch(/No text/);
    expect(halfCraftTitle('帽子', 'ペンギン')).toBe('ペンギンの帽子');
  });
});
