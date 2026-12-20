import { describe, expect, it } from 'vitest';
import { labStickerSet } from './labStickers';
import { filledSlots, isSlot, resolveFrame, stickerUrls, usable, type EmotionSlots } from './stickers';

const slots: EmotionSlots = { neutral: 'n.webp', happy: 'h.webp' };

describe('emotion slots (one closed-mouth image each)', () => {
  it('fallback chain: slot -> neutral -> the original chibi (null)', () => {
    expect(resolveFrame(slots, 'happy')).toBe('h.webp');
    expect(resolveFrame(slots, 'angry')).toBe('n.webp');
    expect(resolveFrame({ happy: 'h.webp' }, 'sad')).toBeNull();
    expect(resolveFrame(null, 'happy')).toBeNull();
  });
  it('lists every picture once, and the slots filled', () => {
    expect(stickerUrls(slots).sort()).toEqual(['h.webp', 'n.webp']);
    expect(filledSlots(slots)).toEqual(['neutral', 'happy']);
  });
  it('a set needs a neutral slot to be used; slot names are checked', () => {
    expect(usable({ id: 'a', slots })).toBe(true);
    expect(usable({ id: 'b', slots: { happy: 'h' } })).toBe(false);
    expect(isSlot('shy')).toBe(true);
    expect(isSlot('zzz')).toBe(false);
  });
  it('the lab sets: 8 images for e01, 7 for e07, none for the others', () => {
    expect(filledSlots(labStickerSet('e01')?.slots)).toHaveLength(8);
    expect(filledSlots(labStickerSet('e07')?.slots)).toHaveLength(7);
    expect(labStickerSet('e02')).toBeNull();
  });
});
