import { describe, expect, it } from 'vitest';
import { fanLines } from './fanText';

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
