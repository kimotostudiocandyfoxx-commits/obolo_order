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
