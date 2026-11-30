import { describe, expect, it, vi } from 'vitest';
import { DualVideo } from './dualVideo';

/** a stand-in <video>: events by hand, play() resolves, a frame callback at once */
class FakeVideo extends EventTarget {
  currentTime = 0;
  duration = 11.5;
  readyState = 4;
  paused = true;
  muted = false;
  loop = false;
  playsInline = false;
  preload = '';
  defaultPlaybackRate = 1;
  playbackRate = 1;
  src = '';
  error = null;
  dataset: Record<string, string> = {};
  style: Record<string, string> = {};
  offsetWidth = 0;
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
  load() {}
  removeAttribute() {}
  requestVideoFrameCallback(cb: () => void) {
    queueMicrotask(cb);
    return 0;
  }
  tick(t: number) {
    this.currentTime = t;
    this.dispatchEvent(new Event('timeupdate'));
  }
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('DualVideo: a play-once motion cut short or started partway in (the video step\'s until / from)', () => {
  it('until: stops on that second and tells the end once', async () => {
    const els = [new FakeVideo(), new FakeVideo()];
    const onEnded = vi.fn();
    const d = new DualVideo(els as unknown as [HTMLVideoElement, HTMLVideoElement], { onEnded, onBlocked: () => {}, onShown: () => {} });
    d.show('/onboarding/m12.mp4', false, false, 0, 1, 2.6);
    await flush();
    const front = els.find((e) => e.dataset.src === '/onboarding/m12.mp4')!;
    expect(front.currentTime).toBe(0);
    front.tick(1.5);
    expect(onEnded).not.toHaveBeenCalled();
    front.tick(2.62);
    expect(onEnded).toHaveBeenCalledTimes(1);
    expect(front.paused).toBe(true);
    front.tick(2.8);
    expect(onEnded).toHaveBeenCalledTimes(1);
    d.dispose();
  });
  it('from: starts at that second and plays to its end', async () => {
    const els = [new FakeVideo(), new FakeVideo()];
    const onEnded = vi.fn();
    const d = new DualVideo(els as unknown as [HTMLVideoElement, HTMLVideoElement], { onEnded, onBlocked: () => {}, onShown: () => {} });
    d.show('/onboarding/m12.mp4', false, false, 0, 1, null, 2.6);
    await flush();
    const front = els.find((e) => e.dataset.src === '/onboarding/m12.mp4')!;
    expect(front.currentTime).toBe(2.6);
    expect(front.paused).toBe(false);
    front.tick(9);
    expect(onEnded).not.toHaveBeenCalled();
    front.dispatchEvent(new Event('ended'));
    expect(onEnded).toHaveBeenCalledTimes(1);
    d.dispose();
  });
  it('a loop ignores both (it always plays whole)', async () => {
    const els = [new FakeVideo(), new FakeVideo()];
    const onEnded = vi.fn();
    const d = new DualVideo(els as unknown as [HTMLVideoElement, HTMLVideoElement], { onEnded, onBlocked: () => {}, onShown: () => {} });
    d.show('/onboarding/m13.mp4', true, false, 0, 1, 2, 3);
    await flush();
    const front = els.find((e) => e.dataset.src === '/onboarding/m13.mp4')!;
    expect(front.currentTime).toBe(0);
    front.tick(2.5);
    expect(onEnded).not.toHaveBeenCalled();
    d.dispose();
  });
});

describe("DualVideo: a 'mirror-xfade' loop (client playtest 2026-11-30: MONBAN's loop jumped at its seam)", () => {
  const front = (els: FakeVideo[]) => els.reduce((a, b) => (Number(b.style.zIndex) > Number(a.style.zIndex) ? b : a));
  it('each pass crossfades into the next a little before its end, every other pass mirrored, at the speed asked', async () => {
    const els = [new FakeVideo(), new FakeVideo()];
    els.forEach((e) => (e.duration = 6.375));
    const d = new DualVideo(els as unknown as [HTMLVideoElement, HTMLVideoElement], { onEnded: () => {}, onBlocked: () => {}, onShown: () => {} });
    d.show('/onboarding/m9-l.mp4', true, false, 0, 0.85, null, 0, 'mirror-xfade', 0.35);
    await flush();
    const a = front(els);
    expect(a.style.transform).toBe('');
    expect(a.playbackRate).toBe(0.85);
    // not yet: more than the crossfade (at this speed) is left
    a.tick(5.9);
    expect(front(els)).toBe(a);
    // the last 0.35 s × 0.85 of the file: the next pass starts at 0:00 in the other element, mirrored, and fades in
    a.tick(6.1);
    await flush();
    const b = front(els);
    expect(b).not.toBe(a);
    expect(b.style.transform).toBe('scaleX(-1)');
    expect(b.currentTime).toBe(0);
    expect(b.playbackRate).toBe(0.85);
    expect(b.style.transition).toContain('opacity 0.35s');
    // the pass under it plays out its last frames meanwhile, and its end does not restart anything
    a.dispatchEvent(new Event('ended'));
    expect(front(els)).toBe(b);
    await new Promise((r) => setTimeout(r, 450));
    // the third pass: as made again
    b.tick(6.2);
    await flush();
    const c = front(els);
    expect(c).toBe(a);
    expect(c.style.transform).toBe('');
    d.dispose();
  });
  it('a plain loop keeps its cut on the same frame and is never mirrored', async () => {
    const els = [new FakeVideo(), new FakeVideo()];
    const d = new DualVideo(els as unknown as [HTMLVideoElement, HTMLVideoElement], { onEnded: () => {}, onBlocked: () => {}, onShown: () => {} });
    d.show('/onboarding/m13.mp4', true);
    await flush();
    const a = front(els);
    a.tick(11.4);
    await flush();
    expect(front(els)).toBe(a);
    a.dispatchEvent(new Event('ended'));
    await flush();
    const b = front(els);
    expect(b).not.toBe(a);
    expect(b.style.transform ?? '').toBe('');
    d.dispose();
  });
});
