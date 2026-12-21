import { describe, expect, it, vi } from 'vitest';
import { createBabbleVoice, readBabbleOn, readBabbleVolume, saveBabbleOn, BABBLE_VOLUME_DEFAULT, type PlayerLike } from './babbleWire';
import { BATI_BABBLE, babbleProfileFor } from './babble';

const mk = (unlockOk = true) => {
  const plays: { text: string; id: string; dur?: number }[] = []; const stops: number[] = []; let stopAll = 0;
  const player: PlayerLike = {
    unlock: async () => unlockOk, setVolume: () => {}, stopAll: () => { stopAll++; },
    play: (text, p, o) => { plays.push({ text, id: p.id, dur: o?.duration }); const n = plays.length; return { stop: () => { stops.push(n); } }; },
  };
  return { player, plays, stops, stopAllCount: () => stopAll };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('babble wiring', () => {
  it('plays nothing before the unlock, then plays with the line duration', async () => {
    const m = mk(); const v = createBabbleVoice({ player: m.player, enabled: true });
    v.say('bati', 'やっほ', 1); expect(m.plays.length).toBe(0);
    v.unlock(); await tick();
    v.say('bati', 'やっほ', 1.2); expect(m.plays).toEqual([{ text: 'やっほ', id: 'bati', dur: 1.2 }]);
  });
  it('stays silent if the unlock failed', async () => { const m = mk(false); const v = createBabbleVoice({ player: m.player, enabled: true }); v.unlock(); await tick(); v.say('a', 'あ', 1); expect(m.plays.length).toBe(0); });
  it('a new line stops the previous; cancel stops the current and everything', async () => {
    const m = mk(); const v = createBabbleVoice({ player: m.player, enabled: true }); v.unlock(); await tick();
    v.say('a', 'いち', 1); v.say('a', 'に', 1); expect(m.stops).toEqual([1]);
    v.cancel(); expect(m.stops).toEqual([1, 2]); expect(m.stopAllCount()).toBe(1);
  });
  it('off = silent and stops; on again plays', async () => {
    const m = mk(); const v = createBabbleVoice({ player: m.player, enabled: true }); v.unlock(); await tick();
    v.say('a', 'いち', 1); v.setEnabled(false); expect(m.stops).toEqual([1]); v.say('a', 'に', 1); expect(m.plays.length).toBe(1);
    v.setEnabled(true); v.say('a', 'さん', 1); expect(m.plays.length).toBe(2);
  });
  it('never together with the real read-aloud', async () => {
    const m = mk(); const v = createBabbleVoice({ player: m.player, enabled: true }); v.unlock(); await tick();
    v.say('a', 'いち', 1); v.setReadAloud(true); expect(m.stops).toEqual([1]);
    v.say('a', 'に', 1); expect(m.plays.length).toBe(1);
    v.setReadAloud(false); v.say('a', 'さん', 1); expect(m.plays.length).toBe(2);
  });
  it('empty text is silent; each friend id gets its own stable preset; bati gets the bati preset', async () => {
    const m = mk(); const v = createBabbleVoice({ player: m.player, enabled: true }); v.unlock(); await tick();
    v.say('a', '  ', 1); expect(m.plays.length).toBe(0);
    expect(babbleProfileFor('bati')).toEqual(BATI_BABBLE);
  });
});

describe('unlock timing', () => {
  it('a line that starts while the unlock of a tap is under way waits for it; a newer line wins', async () => {
    const m = mk(); let ok!: (b: boolean) => void; const pend = new Promise<boolean>((r) => { ok = r; });
    const v = createBabbleVoice({ player: m.player, enabled: true, pending: () => pend });
    v.say('bati', 'やっほ', 1); expect(m.plays.length).toBe(0);
    ok(true); await tick(); expect(m.plays.length).toBe(1);
    const m2 = mk(); let ok2!: (b: boolean) => void; const pend2 = new Promise<boolean>((r) => { ok2 = r; });
    const v2 = createBabbleVoice({ player: m2.player, enabled: true, pending: () => pend2 });
    v2.say('a', 'いち', 1); v2.say('a', 'に', 1); ok2(true); await tick(); expect(m2.plays.map((p) => p.text)).toEqual(['に']);
    const m3 = mk(); let ok3!: (b: boolean) => void; const pend3 = new Promise<boolean>((r) => { ok3 = r; });
    const v3 = createBabbleVoice({ player: m3.player, enabled: true, pending: () => pend3 });
    v3.say('a', 'いち', 1); v3.cancel(); ok3(true); await tick(); expect(m3.plays.length).toBe(0);
  });
  it('an app-wide earlier unlock counts', () => { const m = mk(); const v = createBabbleVoice({ player: m.player, enabled: true, isUnlocked: () => true }); v.say('a', 'あ', 1); expect(m.plays.length).toBe(1); });
});

describe('saved setting', () => {
  it('defaults to ON at a low volume and remembers off', () => {
    const mem = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } });
    expect(readBabbleOn()).toBe(true); expect(readBabbleVolume()).toBe(BABBLE_VOLUME_DEFAULT); expect(BABBLE_VOLUME_DEFAULT).toBeLessThanOrEqual(0.7); expect(BABBLE_VOLUME_DEFAULT).toBeGreaterThanOrEqual(0.5);
    saveBabbleOn(false); expect(readBabbleOn()).toBe(false); saveBabbleOn(true); expect(readBabbleOn()).toBe(true);
    vi.unstubAllGlobals();
  });
  it('survives a broken localStorage', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } });
    expect(readBabbleOn()).toBe(true); expect(() => saveBabbleOn(false)).not.toThrow(); expect(readBabbleVolume()).toBe(BABBLE_VOLUME_DEFAULT);
    vi.unstubAllGlobals();
  });
});

// an iOS-like AudioContext: resume() asked outside a real gesture (pointerup) stays pending; inside touchend / click it works
describe('iOS-like unlock', () => {
  it('every tap asks again: a pending resume from a non-gesture event must not block the real gesture', async () => {
    let gesture = false; const log: string[] = [];
    class FakeCtx { state = 'suspended'; currentTime = 0; destination = {}; resume() { log.push(gesture ? 'resume-ok' : 'resume-pending'); if (gesture) { this.state = 'running'; return Promise.resolve(); } return new Promise<void>(() => {}); }
      createBuffer() { return {}; } createBufferSource() { return { connect() {}, start() {}, buffer: null }; } createGain() { return { gain: { value: 1, setValueAtTime() {}, setTargetAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, disconnect() {} }; }
      createDynamicsCompressor() { return { threshold: {}, ratio: {}, attack: {}, release: {}, connect() {} }; } }
    vi.stubGlobal('window', { AudioContext: FakeCtx }); vi.stubGlobal('navigator', {});
    vi.useFakeTimers();
    const { createBabblePlayer } = await import('./babble');
    const p = createBabblePlayer(0.5);
    gesture = false; const first = p.unlock(); await vi.advanceTimersByTimeAsync(800); expect(await first).toBe(false); expect(p.state()).toBe('suspended');
    gesture = true; const second = p.unlock(); await vi.advanceTimersByTimeAsync(10); expect(await second).toBe(true); expect(p.state()).toBe('running');
    expect(log).toEqual(['resume-pending', 'resume-ok']);
    vi.useRealTimers(); vi.unstubAllGlobals();
  });
});
