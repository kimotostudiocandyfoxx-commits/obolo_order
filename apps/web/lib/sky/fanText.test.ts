import { describe, expect, it } from 'vitest';
import { fanFit, fanLines } from './fanText';

describe('fan words on one or two lines', () => {
  it('keeps short words on one line', () => {
    expect(fanLines('家系')).toEqual(['家系']);
    expect(fanLines('ラーメン')).toEqual(['ラーメン']);
  });
  it('splits long words where the script changes, near the middle', () => {
    expect(fanLines('お取り寄せ')).toEqual(['お取り', '寄せ']);
    expect(fanLines('推しグッズ')).toEqual(['推し', 'グッズ']);
    expect(fanLines('ファンアート')).toEqual(['ファン', 'アート']);
  });
});

describe('fan word fit: one line when it reads, two only for long words', () => {
  // a fake font: full-width characters 1 em, ASCII 0.6 em
  const measure = (s: string, fs: number) => [...s].reduce((w, c) => w + (c.charCodeAt(0) < 128 ? 0.6 : 1), 0) * fs;
  it('keeps short and mid words on one line (K-Pop, ラーメン), shrinking a little', () => {
    expect(fanFit('K-Pop', measure, 150, 60).lines).toEqual(['K-Pop']);
    expect(fanFit('ラーメン', measure, 150, 60).lines).toEqual(['ラーメン']);
    expect(fanFit('ラーメン', measure, 150, 60).fs).toBeLessThan(60 * 0.85);
  });
  it('wraps a long word that would get too small', () => {
    expect(fanFit('ファンアート', measure, 150, 60).lines).toEqual(['ファン', 'アート']);
    expect(fanFit('お取り寄せ', measure, 120, 60).lines).toEqual(['お取り', '寄せ']);
  });
});
