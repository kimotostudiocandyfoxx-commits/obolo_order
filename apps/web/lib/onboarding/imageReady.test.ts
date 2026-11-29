import { beforeEach, describe, expect, it, vi } from 'vitest';
import { imageReady, preloadImage, resetImageCache } from './imageReady';

describe('preloadImage / imageReady', () => {
  beforeEach(() => resetImageCache());

  it('is not ready until the picture is decoded, then stays ready', async () => {
    let done!: () => void;
    const decode = vi.fn(() => new Promise<void>((res) => (done = res)));
    const p = preloadImage('/a.jpg', decode);
    expect(imageReady('/a.jpg')).toBe(false);
    done();
    await p;
    expect(imageReady('/a.jpg')).toBe(true);
  });

  it('fetches each picture once', async () => {
    const decode = vi.fn(() => Promise.resolve());
    await Promise.all([preloadImage('/b.jpg', decode), preloadImage('/b.jpg', decode)]);
    expect(decode).toHaveBeenCalledTimes(1);
  });

  it('a picture that fails never holds the layer back', async () => {
    await preloadImage('/c.jpg', () => Promise.reject(new Error('404')));
    expect(imageReady('/c.jpg')).toBe(true);
  });

  it('an unknown picture is not ready', () => {
    expect(imageReady('/nope.jpg')).toBe(false);
  });
});
