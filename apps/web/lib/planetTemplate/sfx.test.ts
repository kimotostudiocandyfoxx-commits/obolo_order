import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The player with a fake AudioContext (no sound here): nothing before the first tap, nothing when muted, the music
 * starts / stops with its scope, and it ducks under a work's own sound.
 */
class Param {
  value = 1;
  calls: [string, number][] = [];
  setValueAtTime(v: number) {
    this.calls.push(['set', v]);
    this.value = v;
  }
  setTargetAtTime(v: number) {
    this.calls.push(['target', v]);
    this.value = v;
  }
  exponentialRampToValueAtTime(v: number) {
    this.calls.push(['exp', v]);
  }
  linearRampToValueAtTime(v: number) {
    this.calls.push(['lin', v]);
  }
  cancelScheduledValues() {}
}
class Node {
  gain = new Param();
  frequency = new Param();
  Q = new Param();
  type = '';
  buffer: unknown = null;
  constructor(public ctx: FakeCtx) {}
  get context() {
    return this.ctx;
  }
  connect() {}
  disconnect() {}
  loopStart = 0;
  loopEnd = 0;
  loop = false;
  at: number[] = [];
  stopped = false;
  start(...at: number[]) {
    this.ctx.started++;
    this.at = at;
    this.ctx.sources.push(this);
  }
  stop() {
    this.stopped = true;
  }
}
class FakeCtx {
  state = 'running';
  currentTime = 0;
  sampleRate = 8000;
  started = 0;
  destination = {};
  resume() {
    return Promise.resolve();
  }
  gains: Node[] = [];
  createGain() {
    const g = new Node(this);
    this.gains.push(g);
    return g;
  }
  createOscillator() {
    return new Node(this);
  }
  createBiquadFilter() {
    return new Node(this);
  }
  createBufferSource() {
    return new Node(this);
  }
  createDynamicsCompressor() {
    const n = new Node(this) as Node & Record<string, Param>;
    for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) n[k] = new Param();
    return n;
  }
  sources: Node[] = [];
  decodeAudioData() {
    return Promise.resolve({ duration: 162.02 });
  }
  createBuffer(_c: number, len: number) {
    const d = new Float32Array(len);
    return { getChannelData: () => d };
  }
}

const store = new Map<string, string>();
let ctx: FakeCtx;
let gestureListeners: (() => void)[] = [];
let fetched: string[] = [];
/** what the story's music was told (obolo:bgm-duck) and the other window listeners (the mic) */
let storyDuck: number[] = [];
let winListeners = new Map<string, () => void>();

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  store.clear();
  gestureListeners = [];
  fetched = [];
  storyDuck = [];
  winListeners = new Map();
  ctx = new FakeCtx();
  vi.stubGlobal('window', {
    AudioContext: function () {
      return ctx;
    },
    addEventListener: (t: string, f: () => void) => (t === 'click' ? gestureListeners.push(f) : winListeners.set(t, f)),
    removeEventListener: () => undefined,
    dispatchEvent: (e: { type: string; detail: unknown }) => {
      if (e.type === 'obolo:bgm-duck') storyDuck.push(e.detail as number);
      else winListeners.get(e.type)?.();
      return true;
    },
  });
  vi.stubGlobal(
    'CustomEvent',
    class {
      constructor(
        public type: string,
        o: { detail?: unknown } = {},
      ) {
        this.detail = o.detail;
      }
      detail: unknown;
    },
  );
  vi.stubGlobal('fetch', async (url: string) => {
    fetched.push(url);
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
  });
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('document', { addEventListener: () => undefined, removeEventListener: () => undefined, visibilityState: 'visible' });
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const load = () => import('./sfx');
const tap = () => gestureListeners.forEach((f) => f());

describe('the planet sound player', () => {
  it('plays nothing before the first tap (no sound on page load), then plays', async () => {
    const s = await load();
    s.armPlanetSound();
    s.playSfx('chime');
    expect(ctx.started).toBe(0);
    tap();
    s.playSfx('chime');
    expect(ctx.started).toBe(3);
  });
  it('plays nothing while the talk’s 声を消す is on', async () => {
    store.set('obolo.talk.muted', '1');
    const s = await load();
    s.armPlanetSound();
    tap();
    s.playSfx('pop');
    s.startMusic('club');
    expect(ctx.started).toBe(0);
    expect(s.clubBeat()).toBeNull();
  });
  it('a scope plays the later cues on timers and stops them (and its music) when it ends', async () => {
    const s = await load();
    s.armPlanetSound();
    tap();
    const sc = s.soundScope();
    // Jupiter's tap (M-R337): the wings at once — six beats and three notes — and the scroll's pop 120 ms later (stopped below)
    sc.cue('jupiter', 'tap');
    const afterChime = ctx.started;
    expect(afterChime).toBe(9);
    sc.stop();
    vi.advanceTimersByTime(500);
    expect(ctx.started).toBe(afterChime);
    // Saturn's club is the cypher file: no beat until it is decoded and sounding, then every other beat of 171.7 BPM
    sc.music('club');
    expect(fetched).toEqual(['/onboarding/bgm-saturn-cypher.m4a']);
    expect(s.clubBeat()).toBeNull();
    await vi.advanceTimersByTimeAsync(0);
    const src = ctx.sources.at(-1)!;
    expect([src.loop, src.loopStart, src.loopEnd]).toEqual([true, 49.6763, 161.52]);
    expect(src.at).toEqual([0.02, 0]);
    ctx.currentTime = 0.02 + 0.1;
    expect(s.clubBeat()).toBeNull();
    ctx.currentTime = 0.02 + 0.231;
    expect(s.clubBeat()).toBe(0);
    ctx.currentTime = 0.02 + 0.23 + (60 / 171.7) * 2 + 0.001;
    expect(s.clubBeat()).toBe(1);
    sc.stop();
    expect(s.clubBeat()).toBeNull();
    expect(src.stopped).toBe(true);
  });
  it('the home’s music waits for the first tap, gives way to ▶’s music, comes back from where it was and stops with the home', async () => {
    const s = await load();
    const off = s.armPlanetSound();
    s.setHomeMusic('saturn-home');
    expect(fetched).toEqual([]);
    tap();
    expect(fetched).toEqual(['/onboarding/bgm-saturn-home.m4a']);
    // the story's own music steps aside
    expect(storyDuck).toEqual([0]);
    await vi.advanceTimersByTimeAsync(0);
    const home = ctx.sources.at(-1)!;
    expect([home.loopStart, home.loopEnd, home.at]).toEqual([40.146, 146.59, [0.02, 0]]);
    ctx.currentTime = 10.02;
    s.startMusic('club');
    expect(home.stopped).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    const club = ctx.sources.at(-1)!;
    expect(club.loopEnd).toBe(161.52);
    ctx.currentTime = 20;
    s.stopMusic();
    expect(club.stopped).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    const back = ctx.sources.at(-1)!;
    expect(back).not.toBe(home);
    expect(back.loopEnd).toBe(146.59);
    expect(back.at[1]).toBeCloseTo(10);
    expect(storyDuck).toEqual([0]);
    off();
    expect(back.stopped).toBe(true);
    expect(storyDuck).toEqual([0, 1]);
  });
  it('the story’s music steps aside for a work with its own sound and comes back when it closes (client 2026-12-04)', async () => {
    const s = await load();
    // the rule: silent under a film / song / game, low under a short voice, a place's own level, silent under a planet's music
    expect(s.storyLevelOf({ planetMusic: false, works: [], holds: [] })).toBe(1);
    expect(s.storyLevelOf({ planetMusic: false, works: ['long'], holds: [] })).toBe(0);
    expect(s.storyLevelOf({ planetMusic: false, works: ['voice'], holds: [] })).toBeCloseTo(0.32);
    expect(s.storyLevelOf({ planetMusic: false, works: [], holds: [0.5] })).toBe(0.5);
    expect(s.storyLevelOf({ planetMusic: false, works: ['voice'], holds: [0] })).toBe(0);
    expect(s.storyLevelOf({ planetMusic: true, works: [], holds: [] })).toBe(0);
    // a game in its frame (the page cannot hear it): held silent until it closes, then back
    s.armPlanetSound();
    tap();
    const release = s.holdMusic(0);
    expect(storyDuck).toEqual([0]);
    release();
    expect(storyDuck).toEqual([0, 1]);
    release(); // twice is once
    expect(storyDuck).toEqual([0, 1]);
    // Pluto's library: only lowered
    const lib = s.holdMusic(0.5);
    expect(storyDuck).toEqual([0, 1, 0.5]);
    lib();
    expect(storyDuck).toEqual([0, 1, 0.5, 1]);
  });
  it('the home’s music is ducked by a hold too (and back after)', async () => {
    const s = await load();
    s.armPlanetSound();
    tap();
    s.setHomeMusic('saturn-home');
    await vi.advanceTimersByTimeAsync(0);
    const out = ctx.gains.at(-1)!;
    const release = s.holdMusic(0);
    expect(out.gain.value).toBe(0);
    release();
    expect(out.gain.value).toBeCloseTo(4 / 3); // its level again (the file's fade-in target)
  });
  it('the home’s music is silent while a mic take is open', async () => {
    const s = await load();
    const audio = await import('@/lib/onboarding/audio');
    s.armPlanetSound();
    tap();
    s.setHomeMusic('saturn-home');
    await vi.advanceTimersByTimeAsync(0);
    const out = ctx.gains.at(-1)!;
    audio.micBusy(true);
    expect(out.gain.value).toBe(0);
    audio.micBusy(false);
    expect(out.gain.value).toBeGreaterThan(1);
  });
  it('the story’s 音を消す mutes the planet', async () => {
    const s = await load();
    s.armPlanetSound();
    tap();
    s.setStoryMuted(true);
    s.playSfx('pop');
    s.setHomeMusic('saturn-home');
    expect(ctx.started).toBe(0);
    expect(fetched).toEqual([]);
    s.setStoryMuted(false);
    expect(fetched).toEqual(['/onboarding/bgm-saturn-home.m4a']);
  });
  it('the festival is not a club (no beat for the kororins)', async () => {
    const s = await load();
    s.armPlanetSound();
    tap();
    s.startMusic('festival');
    expect(s.clubBeat()).toBeNull();
    s.stopMusic();
  });
  it('the music dips under a voice, goes quiet under a song and comes back after', async () => {
    class Media {
      muted = false;
      volume = 1;
      paused = true;
      ended = false;
      loop = false;
      duration = 2;
      h = new Map<string, (e: unknown) => void>();
      addEventListener(t: string, f: (e: unknown) => void) {
        this.h.set(t, f);
      }
      fire(t: string) {
        this.h.get(t)?.({ type: t, target: this });
      }
    }
    vi.stubGlobal('HTMLMediaElement', Media);
    const s = await load();
    s.armPlanetSound();
    tap();
    s.startMusic('festival');
    const out = ctx.gains.find((g) => g.gain.value === 0.5)!;
    expect(out).toBeTruthy();
    const voice = s.trackMedia(new Media() as unknown as HTMLMediaElement) as unknown as Media;
    voice.paused = false;
    voice.fire('playing');
    expect(out.gain.value).toBeCloseTo(0.16);
    const song = s.trackMedia(new Media() as unknown as HTMLMediaElement) as unknown as Media;
    song.loop = true;
    song.paused = false;
    song.fire('playing');
    expect(out.gain.value).toBe(0);
    song.paused = true;
    song.fire('pause');
    voice.paused = true;
    voice.fire('ended');
    expect(out.gain.value).toBe(0.5);
    s.stopMusic();
  });
});
