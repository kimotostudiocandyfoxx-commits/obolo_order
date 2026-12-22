import { describe, expect, it } from 'vitest';
import { ALLOW_PHOTO_INPUT_TO_BATI, ATTACH_NETWORK_UPLOAD, ATTACH_MAX, BATI_GATED_JA, IMAGE_MAX_BYTES, VIDEO_MAX_BYTES, addItem, checkDuration, checkFile, classify, downscale, emptyTray, fmtDuration, rejectNote, removeItem, sendState, toCards, type AttachItem } from './attach';

const it1 = (n: number, kind: 'image' | 'video' = 'image'): AttachItem => ({ id: `a${n}`, kind, name: `f${n}`, size: 1, thumb: `t${n}`, url: `u${n}`, ...(kind === 'video' ? { durationS: 75 - 20 } : {}) });

describe('attach tray', () => {
  it('adds up to 4, the fifth is refused with a note; remove frees a slot', () => {
    let t = emptyTray();
    for (let i = 0; i < ATTACH_MAX; i++) t = addItem(t, it1(i));
    expect(t.items).toHaveLength(4);
    const t5 = addItem(t, it1(9));
    expect(t5.items).toHaveLength(4);
    expect(t5.note).toBe('full');
    const t3 = removeItem(t5, 'a0');
    expect(t3.items.map((x) => x.id)).toEqual(['a1', 'a2', 'a3']);
    expect(t3.note).toBeNull();
  });
  it('file checks: type, size, duration', () => {
    expect(classify('image/jpeg', 'x.jpg')).toBe('image');
    expect(classify('', 'clip.MOV')).toBe('video');
    expect(checkFile({ type: 'application/pdf', name: 'a.pdf', size: 10 })).toEqual({ reject: 'type' });
    expect(checkFile({ type: 'image/png', name: 'a.png', size: IMAGE_MAX_BYTES + 1 })).toEqual({ reject: 'size' });
    expect(checkFile({ type: 'image/png', name: 'a.png', size: IMAGE_MAX_BYTES })).toEqual({ kind: 'image' });
    expect(checkFile({ type: 'video/mp4', name: 'a.mp4', size: VIDEO_MAX_BYTES + 1 })).toEqual({ reject: 'size' });
    expect(checkFile({ type: 'video/quicktime', name: 'a.mov', size: VIDEO_MAX_BYTES })).toEqual({ kind: 'video' });
    expect(checkDuration(60)).toBeNull();
    expect(checkDuration(60.5)).toBe('long');
    expect(rejectNote(emptyTray(), 'long').note).toBe('long');
  });
  it('downscales the long edge to 2048 and never enlarges', () => {
    expect(downscale(4096, 3072)).toEqual({ w: 2048, h: 1536 });
    expect(downscale(3000, 6000)).toEqual({ w: 1024, h: 2048 });
    expect(downscale(800, 600)).toEqual({ w: 800, h: 600 });
  });
  it('the Bati chat accepts attachments locally (mock) while the real upload stays gated by the legal checks', () => {
    expect(ALLOW_PHOTO_INPUT_TO_BATI).toBe(true);
    expect(ATTACH_NETWORK_UPLOAD).toBe(false); // nothing leaves the device in this build
    const t = addItem(emptyTray(), it1(1));
    expect(sendState(t, false)).toEqual({ ok: true, note: null });
    expect(sendState(t, true)).toEqual({ ok: true, note: null });
    expect(sendState(t, true, false)).toEqual({ ok: false, note: BATI_GATED_JA }); // the gate still closes it when the flag is turned off
    expect(sendState(t, true, true).ok).toBe(true);
    expect(sendState(emptyTray(), false).ok).toBe(false);
  });
  it('media cards carry the kind and the duration', () => {
    const c = toCards([it1(1), it1(2, 'video')]);
    expect(c[0]).toMatchObject({ media: 'image', imageUrl: 't1' });
    expect(c[1]).toMatchObject({ media: 'video', durationS: 55, videoUrl: 'u2' });
    expect(fmtDuration(55)).toBe('0:55');
  });
});
