import { describe, expect, it } from 'vitest';
import { labStickerSet } from './labFlapPack';
import { DEFAULT_IDS, SAMPLE_IDS, labPack } from './labPack';
import { autoStickerId, bigPack, emotionOfId, filledSlots, isSlot, isStickerId, orderedSlots, packOfSet, packUrls, resolveSticker, usablePack, resolveFrame, stickerUrls, usable, type EmotionSlots } from './stickers';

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

describe('packs', () => {
  const pack = packOfSet(labStickerSet('e01')!);
  it('the 8 built-ins become a pack in slot order, ids = emotion names', () => {
    expect(orderedSlots(pack).map((s) => s.id)).toEqual(['neutral', 'happy', 'laugh', 'surprised', 'sad', 'angry', 'shy', 'thinking']);
    expect(usablePack(pack)).toBe(true);
  });
  it('a pack scales to 30 and caps at 60; extra ids resolve by id, else same emotion, else neutral, else null', () => {
    const big = bigPack(pack, 30);
    expect(big.slots).toHaveLength(30);
    expect(bigPack(pack, 500).slots).toHaveLength(60);
    expect(resolveSticker(big, 'x12')?.id).toBe('x12');
    expect(emotionOfId(big, 'x10')).toBe(big.slots[10].emotion);
    expect(resolveSticker(pack, 'x99')?.id).toBe('neutral');
    expect(resolveSticker(pack, 'x99', 'happy')?.id).toBe('happy');
    expect(resolveSticker({ id: 'q', slots: [{ id: 'cheer', order: 0, emotion: 'happy', still: { kind: 'still', url: 'c' } }] }, 'happy')?.id).toBe('cheer');
    expect(resolveSticker({ id: 'e', slots: [] }, 'happy')).toBeNull();
    expect(packUrls(pack)).toHaveLength(8);
  });
  it('a motion slot keeps its still; its sheet is not preloaded; open-mouth pictures only when asked', () => {
    const sheet = { url: 'sheet', frames: 24, cols: 6, cellW: 256, cellH: 384, durationMs: 2000, loop: false };
    const p = { id: 'm', slots: [{ id: 'neutral', order: 0, still: { kind: 'still' as const, url: 'a' }, openMouth: { raw: 'r', head: 'h' } }, { id: 'm01', order: 1, kind: 'motion' as const, emotion: 'happy' as const, still: { kind: 'still' as const, url: 'p' }, motion: sheet }] };
    expect(packUrls(p)).toEqual(['a', 'p']);
    expect(packUrls(p, true)).toEqual(['a', 'r', 'h', 'p']);
    expect(resolveSticker(p, 'm01')?.motion).toEqual(sheet);
  });
  it('ids are short and safe', () => {
    expect(isStickerId('x12')).toBe(true);
    expect(isStickerId('a b')).toBe(false);
    expect(isStickerId('x'.repeat(30))).toBe(false);
  });
});

describe('the default pack: three calm motion stickers (+ two optional samples), no stills', () => {
  const p = labPack('e01')!;
  it('talk, happy-talk, surprised-talk, then the two user-style samples; each has a poster and a loop sheet within the limits', () => {
    expect(orderedSlots(p).map((x) => [x.id, x.name])).toEqual([['talk', 'ふつうに話す'], ['happy-talk', 'うれしく話す'], ['surprised-talk', 'おどろいて話す'], ['banzai', 'ばんざい（見本）'], ['jump', 'びっくり飛び上がり（見本）']]);
    for (const x of p.slots) {
      expect(x.kind).toBe('motion');
      expect(x.still.url).toBeTruthy();
      expect(x.motion).toMatchObject({ frames: 24, cols: 6, cellW: 256, cellH: 384, durationMs: 2000, loop: true });
    }
    expect(DEFAULT_IDS).toEqual(['talk', 'happy-talk', 'surprised-talk']);
    expect(SAMPLE_IDS).toEqual(['banzai', 'jump']);
    expect(packUrls(p)).toHaveLength(5);
  });
  it('the samples have a clean standing poster (frame 23) and no emotion; the defaults keep frame 0', () => {
    const [talk, , , banzai, jump] = orderedSlots(p);
    expect(talk.motion?.poster).toBeUndefined();
    expect(banzai.motion?.poster).toBe(23);
    expect(jump.motion?.poster).toBe(23);
    expect(banzai.emotion).toBeUndefined();
    expect(banzai.still.url).toContain('poster');
  });
  it('the text-based auto choice: neutral / sad / angry / shy / thinking -> talk, happy / laugh -> happy-talk, surprised -> surprised-talk (the samples are never auto)', () => {
    const pick = (e: Parameters<typeof autoStickerId>[1]) => autoStickerId(p, e);
    expect(['neutral', 'sad', 'angry', 'shy', 'thinking'].map((e) => pick(e as never))).toEqual(['talk', 'talk', 'talk', 'talk', 'talk']);
    expect([pick('happy'), pick('laugh')]).toEqual(['happy-talk', 'happy-talk']);
    expect(pick('surprised')).toBe('surprised-talk');
  });
  it("a receiver whose pack lacks the sent id answers by the line's feeling; a friend with no pack gets the flat chibi (null); e03 has the 3 real, e07 the temporary 3", () => {
    expect(resolveSticker(p, 'mine-17', 'surprised')?.id).toBe('surprised-talk');
    expect(resolveSticker(p, 'mine-17')?.id).toBe('talk');
    expect(labPack('e02')).toBeNull();
    expect(resolveSticker(null, 'talk')).toBeNull();
    expect(labPack('e03')!.slots.map((x) => x.id)).toEqual([...DEFAULT_IDS]);
    expect(labPack('e07')!.slots.map((x) => x.id)).toEqual([...DEFAULT_IDS]);
  });
  it('the selector still scales to 30', () => {
    expect(bigPack(p, 30).slots).toHaveLength(30);
  });
});
