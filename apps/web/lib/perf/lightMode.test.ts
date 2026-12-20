import { afterEach, describe, expect, it, vi } from 'vitest';
import { lightMode, lightOf, reportFrameProbe, resetFrameProbe } from './lightMode';

afterEach(() => (resetFrameProbe(), vi.unstubAllGlobals()));

describe('light mode (owner 12/19): no prefetch / pre-build on a saver, a slow net or a low-end device', () => {
  it('a capable device on a good connection is not light', () => {
    expect(lightOf({ saveData: false, effectiveType: '4g', deviceMemory: 8, cores: 8, medianFrameMs: 16 })).toBe(false);
    expect(lightOf({})).toBe(false);
  });
  it.each([
    ['data saver', { saveData: true }],
    ['slow-2g', { effectiveType: 'slow-2g' }],
    ['2g', { effectiveType: '2g' }],
    ['3g', { effectiveType: '3g' }],
    ['2 GB memory', { deviceMemory: 2 }],
    ['3 cores', { cores: 3 }],
    ['slow frames (median 30 ms)', { medianFrameMs: 30 }],
  ])('%s -> light', (_n, i) => expect(lightOf(i)).toBe(true));
  it('?light=1 forces it on, ?light=0 forces it off over everything', () => {
    expect(lightOf({ search: '?light=1', deviceMemory: 8 })).toBe(true);
    expect(lightOf({ search: '?light=0', saveData: true, effectiveType: '2g', deviceMemory: 1, cores: 2, medianFrameMs: 50 })).toBe(false);
  });
  it('reads the live navigator (mocked) and the plaza frame probe', () => {
    vi.stubGlobal('window', { location: { search: '' } });
    vi.stubGlobal('navigator', { connection: { saveData: false, effectiveType: '4g' }, deviceMemory: 8, hardwareConcurrency: 8 });
    expect(lightMode()).toBe(false);
    reportFrameProbe([30, 31, 29, 35, 16]);
    expect(lightMode()).toBe(true);
    resetFrameProbe();
    vi.stubGlobal('navigator', { connection: { saveData: true }, deviceMemory: 8, hardwareConcurrency: 8 });
    expect(lightMode()).toBe(true);
    vi.stubGlobal('navigator', { deviceMemory: 2, hardwareConcurrency: 8 });
    expect(lightMode()).toBe(true);
  });
});
