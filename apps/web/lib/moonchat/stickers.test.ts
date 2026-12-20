import { describe, expect, it } from 'vitest';
import { OPEN_AT, demoStickerSet, filledSlots, pickFrame, resolveFrame, stickerUrls, usable, type EmotionSlots } from './stickers';

const slots: EmotionSlots = { neutral: { closed: 'n0', open: 'n1' }, happy: { closed: 'h0', open: 'h1' } };

describe('emotion slots', () => {
  it('flaps closed/open by the mouth opening', () => {
    expect(pickFrame(slots, 'happy', 0)).toBe('h0');
    expect(pickFrame(slots, 'happy', OPEN_AT)).toBe('h1');
    expect(pickFrame(slots, 'happy', OPEN_AT - 0.01)).toBe('h0');
  });
  it('fallback chain: slot -> neutral -> the original chibi (null)', () => {
    expect(resolveFrame(slots, 'angry')).toBe(slots.neutral);
    expect(pickFrame(slots, 'thinking', 1)).toBe('n1');
    expect(pickFrame({ happy: slots.happy }, 'sad', 1)).toBeNull();
    expect(pickFrame(null, 'happy', 1)).toBeNull();
  });
  it('lists every picture once, and the slots filled', () => {
    expect(stickerUrls(slots).sort()).toEqual(['h0', 'h1', 'n0', 'n1']);
    expect(filledSlots(slots)).toEqual(['neutral', 'happy']);
    expect(stickerUrls(demoStickerSet('e01').slots)).toEqual(['/lab/chibi2d/e01.webp']);
  });
  it('a set needs a neutral slot to be used', () => {
    expect(usable({ id: 'a', slots })).toBe(true);
    expect(usable({ id: 'b', slots: { happy: slots.happy } })).toBe(false);
    expect(usable(null)).toBe(false);
  });
});
