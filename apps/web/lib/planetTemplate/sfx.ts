import type { HomePlanet } from '@obolo/shared';
import type { AmbienceKind } from '@/lib/player/stage';
import { audioCtx, isMicBusy, masterBus, MIC_BUSY_EVENT } from '@/lib/onboarding/audio';
import { BGM_LOOPS, bgmLevel, bgmUrl } from '@/lib/onboarding/media';
import { onSfxVolume, sfxGain } from '@/lib/sfxVolume';
import {
  cuesFor,
  duckOf,
  festNotes,
  gridOf,
  levelsOf,
  loopPos,
  MASTER_LEVEL,
  MIX_KEY,
  MUSIC_LEVEL,
  MUSIC_TRACK,
  MUTE_KEY,
  pickFestBpm,
  thumpLevel,
  trackBeatAt,
  trackGain,
  TRACK_BEATS,
  workSoundOf,
  type MusicKind,
  type Note,
  type Sfx,
  type SoundEvent,
  type WorkSound,
} from './sound';

/**
 * The planet homes' sounds, played (the pure rules are ./sound.ts). One AudioContext — the app's own
 * (lib/onboarding/audio: the silent switch is respected, the first tap anywhere lets it out) — touched only once the
 * visitor has tapped (never a sound on page load), one master gain for the planets with an effects bus and a music bus
 * under it, both following the device's settings (the talk's 声を消す mutes; the story mixer's music / sounds levels).
 * The music — the home's own and ▶'s — ducks under a work's own voice and goes quiet under a song / MV / radio (any
 * <audio> / <video> on the page, and the Audio() objects handed to trackMedia), so the works are always clearly heard;
 * it is silent while a mic take is open (lib/onboarding/audio micBusy), so it is never recorded.
 */

let master: GainNode | null = null;
let sfxBus: GainNode | null = null;
let musicBus: GainNode | null = null;
/** the story's own 音を消す (StoryPlayer: not stored, so it is told) */
let storyMuted = false;
let volumeHooked = false;

let gestured = false;
const GESTURES = ['pointerup', 'touchend', 'click', 'keydown'] as const;
function onGesture() {
  gestured = true;
  for (const e of GESTURES) window.removeEventListener(e, onGesture, true);
  // the home's music waits for the first tap (autoplay): it starts inside it
  applyHome();
}
/** the visitor has tapped (a sound before that never plays) */
function hasGesture(): boolean {
  if (gestured) return true;
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  if (ua?.hasBeenActive) gestured = true;
  return gestured;
}

function storageGet(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}

/** the context, ready to play (null: no Web Audio, no tap yet, or muted) — the buses at the device's levels */
function ready(): AudioContext | null {
  if (typeof window === 'undefined' || !hasGesture()) return null;
  const lv = levelsOf(storyMuted ? '1' : storageGet(MUTE_KEY), storageGet(MIX_KEY));
  const c = audioCtx();
  if (!c) return null;
  if (c.state !== 'running') void c.resume().catch(() => undefined);
  if (!master || master.context !== c) {
    master = c.createGain();
    master.gain.value = MASTER_LEVEL;
    master.connect(masterBus(c));
    sfxBus = c.createGain();
    musicBus = c.createGain();
    sfxBus.connect(master);
    musicBus.connect(master);
  }
  // 効果音の音量 (lib/sfxVolume, default 小): on top of the device's mute / mixer levels
  sfxBus!.gain.value = lv.sfx * sfxGain();
  musicBus!.gain.value = lv.music;
  if (!volumeHooked) {
    volumeHooked = true;
    onSfxVolume(() => refreshPlanetLevels());
  }
  return lv.sfx > 0 || lv.music > 0 ? c : null;
}

/**
 * the story's sound settings changed (its 音を消す, its mixer): the planet's sounds follow at once (the home's music is
 * started again if it had waited for them)
 */
export function setStoryMuted(m: boolean): void {
  storyMuted = m;
  refreshPlanetLevels();
}
export function refreshPlanetLevels(): void {
  if (!master || !sfxBus || !musicBus) return;
  const lv = levelsOf(storyMuted ? '1' : storageGet(MUTE_KEY), storageGet(MIX_KEY));
  sfxBus.gain.value = lv.sfx * sfxGain();
  musicBus.gain.value = lv.music;
  if (lv.music > 0) applyHome();
}

function noise(c: AudioContext, seconds: number, shape: (x: number) => number): AudioBufferSourceNode {
  const n = c.createBufferSource();
  const bf = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * seconds)), c.sampleRate);
  const d = bf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * shape(i / d.length);
  n.buffer = bf;
  return n;
}

// --- the effects (the prototype's functions, as they were) ------------------------------------------------------

/** chime(): three bright sines, a bell (鈴の音) */
function chime(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.005;
  [1318.5, 1975.5, 2637].forEach((f, k) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    const t = t0 + k * 0.035;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22 / (k + 1), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    o.connect(g);
    g.connect(out);
    o.start(t);
    o.stop(t + 0.6);
  });
}
/** popSound(): a soap bubble — a tiny rising plip and a soft click (シャボン玉がはじける) */
function pop(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.005;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(520, t0);
  o.frequency.exponentialRampToValueAtTime(1900, t0 + 0.045);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.55, t0 + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
  o.connect(g);
  g.connect(out);
  o.start(t0);
  o.stop(t0 + 0.13);
  const n = noise(c, 0.03, (x) => Math.pow(1 - x, 3));
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 4200;
  f.Q.value = 0.8;
  const g2 = c.createGain();
  g2.gain.value = 0.35;
  n.connect(f);
  f.connect(g2);
  g2.connect(out);
  n.start(t0);
}
/** splash(): a burst of noise through a closing low-pass (水しぶき、ザバッ) */
function splash(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.005;
  const n = noise(c, 0.45, (x) => Math.pow(1 - x, 2.2));
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(3800, t0);
  f.frequency.exponentialRampToValueAtTime(500, t0 + 0.4);
  const g = c.createGain();
  g.gain.value = 0.5;
  n.connect(f);
  f.connect(g);
  g.connect(out);
  n.start(t0);
}
/** whoosh(): noise swelling through a rising band-pass (シュッ) */
function whoosh(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.01;
  const n = noise(c, 0.6, (x) => Math.sin(Math.PI * x) * 0.8);
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 1.2;
  f.frequency.setValueAtTime(400, t0);
  f.frequency.exponentialRampToValueAtTime(3200, t0 + 0.5);
  const g = c.createGain();
  g.gain.value = 0.35;
  n.connect(f);
  f.connect(g);
  g.connect(out);
  n.start(t0);
}
/** chip(): six square-wave notes (ピコピコ, the game case) */
function chip(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.02;
  [523, 659, 784, 1047, 784, 1047].forEach((f, i) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'square';
    o.frequency.value = f;
    const t = t0 + i * 0.09;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.08, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(g);
    g.connect(out);
    o.start(t);
    o.stop(t + 0.1);
  });
}
/** firework()'s thump: low noise, softer while a song plays */
function thump(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.01;
  const n = noise(c, 0.7, (x) => Math.pow(1 - x, 3));
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 380;
  const g = c.createGain();
  g.gain.value = thumpLevel(playingWorks().includes('long'));
  n.connect(f);
  f.connect(g);
  g.connect(out);
  n.start(t0);
}
// --- M-R337: each scene its own sound (the prototype's SFX / kidSfx / poyo, as they were) ----------------------

/** tone(): one oscillator with a quick attack, sliding to `f2` when given */
function tone(c: AudioContext, out: AudioNode, t0: number, f: number, dur: number, vol: number, type: OscillatorType = 'sine', f2?: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  g.connect(out);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}
const flat = () => 1;
/** a burst of white noise through one filter and an envelope */
function hiss(c: AudioContext, out: AudioNode, t0: number, dur: number, type: BiquadFilterType, set: (f: BiquadFilterNode, g: GainNode) => void) {
  const n = noise(c, dur, flat);
  const f = c.createBiquadFilter();
  const g = c.createGain();
  f.type = type;
  set(f, g);
  n.connect(f);
  f.connect(g);
  g.connect(out);
  n.start(t0);
}
/** page(): paper turned — a swish through a moving band, then the flick of the edge */
function page(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.005;
  hiss(c, out, t0, 0.42, 'bandpass', (f, g) => {
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(1200, t0);
    f.frequency.exponentialRampToValueAtTime(4200, t0 + 0.22);
    f.frequency.exponentialRampToValueAtTime(1800, t0 + 0.4);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.32, t0 + 0.12);
    g.gain.exponentialRampToValueAtTime(0.08, t0 + 0.28);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.42);
  });
  hiss(c, out, t0 + 0.36, 0.03, 'highpass', (f, g) => {
    f.frequency.value = 2500;
    g.gain.setValueAtTime(0.25, t0 + 0.36);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.39);
  });
}
/** tick(): the speed buttons (カチッ) */
function tick(c: AudioContext, out: AudioNode) {
  tone(c, out, c.currentTime + 0.003, 1800, 0.04, 0.12, 'triangle');
}
/** SFX.whoosh(): the book flying away — wind, then four rising sparkles */
function bookFly(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.005;
  hiss(c, out, t0, 0.9, 'bandpass', (f, g) => {
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(500, t0);
    f.frequency.exponentialRampToValueAtTime(3000, t0 + 0.7);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.9);
  });
  [1568, 2093, 2637, 3136].forEach((fr, i) => tone(c, out, t0 + 0.45 + i * 0.07, fr, 0.35, 0.05));
}
/** bookopen(): the cover's low thud, then the page */
function bookOpen(c: AudioContext, out: AudioNode) {
  tone(c, out, c.currentTime + 0.005, 140, 0.18, 0.25, 'sine', 70);
  page(c, out);
}
/** mars(): a film projector — ten clicks over a low hum */
function projector(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.005;
  for (let i = 0; i < 10; i++)
    hiss(c, out, t0 + i * 0.055, 0.012, 'bandpass', (f, g) => {
      f.frequency.value = 2200;
      g.gain.value = 0.22;
    });
  tone(c, out, t0, 55, 0.7, 0.12, 'sawtooth');
}
/** venus(): a radio tuned in — noise swept up through a narrow band, then the station's note */
function tuning(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.005;
  hiss(c, out, t0, 0.4, 'bandpass', (f, g) => {
    f.Q.value = 6;
    f.frequency.setValueAtTime(300, t0);
    f.frequency.exponentialRampToValueAtTime(2600, t0 + 0.35);
    g.gain.setValueAtTime(0.18, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
  });
  tone(c, out, t0 + 0.38, 988, 0.16, 0.12);
}
/** uranus(): the shop's bell — two notes, each with its bright overtone */
function bell(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.005;
  for (const [fr, d] of [
    [2093, 0],
    [2637, 0.13],
  ]) {
    tone(c, out, t0 + d, fr, 0.9, 0.12);
    tone(c, out, t0 + d, fr * 2.76, 0.4, 0.04);
  }
}
/** mug(): a cup set down — three high partials */
function cup(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.005;
  [2650, 3950, 5300].forEach((fr, i) => tone(c, out, t0, fr, 0.35 - i * 0.08, 0.08 / (i + 1)));
}
/** neptune(): three bubbles rising */
function bubble(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.005;
  tone(c, out, t0, 260, 0.14, 0.25, 'sine', 900);
  tone(c, out, t0 + 0.12, 420, 0.12, 0.18, 'sine', 1200);
  tone(c, out, t0 + 0.22, 620, 0.1, 0.12, 'sine', 1500);
}
/** jupiter(): wings — six soft beats, then three light notes */
function flutter(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.005;
  for (let i = 0; i < 6; i++) {
    const t = t0 + i * 0.07;
    hiss(c, out, t, 0.05, 'lowpass', (f, g) => {
      f.frequency.value = 1200;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    });
  }
  [1175, 1568, 1976].forEach((fr, i) => tone(c, out, t0 + 0.3 + i * 0.09, fr, 0.5, 0.05));
}
/** heart(): ♡ — two gentle notes */
function heart(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.005;
  tone(c, out, t0, 784, 0.18, 0.12, 'triangle');
  tone(c, out, t0 + 0.12, 1175, 0.3, 0.12, 'triangle');
}
/** poyo(): サーぽん wobbles (ぽよよん) — a falling sine with a vibrato that dies away */
function poyo(c: AudioContext, out: AudioNode) {
  const k = 0.8 + Math.random() * 0.4;
  const t0 = c.currentTime + 0.005;
  const o = c.createOscillator();
  const g = c.createGain();
  const lf = c.createOscillator();
  const lg = c.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(520 * k, t0);
  o.frequency.exponentialRampToValueAtTime(260 * k, t0 + 0.45);
  lf.frequency.value = 14;
  lg.gain.setValueAtTime(70 * k, t0);
  lg.gain.exponentialRampToValueAtTime(4, t0 + 0.5);
  lf.connect(lg);
  lg.connect(o.frequency);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
  o.connect(g);
  g.connect(out);
  o.start(t0);
  lf.start(t0);
  o.stop(t0 + 0.6);
  lf.stop(t0 + 0.6);
}
/** kidSfx('puff'): a soft opening breath and two high notes */
function puff(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.005;
  hiss(c, out, t0, 0.35, 'lowpass', (f, g) => {
    f.frequency.setValueAtTime(600, t0);
    f.frequency.exponentialRampToValueAtTime(2400, t0 + 0.3);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
  });
  tone(c, out, t0 + 0.05, 1320, 0.25, 0.06);
  tone(c, out, t0 + 0.12, 1760, 0.25, 0.05);
}
/** kidSfx('jump'): a square boing */
function jump(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.005;
  tone(c, out, t0, 300, 0.25, 0.25, 'square', 900);
  tone(c, out, t0 + 0.02, 600, 0.2, 0.06, 'sine', 1800);
}
/** kidSfx('spin'): a triangle that winds up and down */
function spin(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.005;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = 'triangle';
  o.frequency.setValueAtTime(300, t0);
  o.frequency.linearRampToValueAtTime(900, t0 + 0.35);
  o.frequency.linearRampToValueAtTime(400, t0 + 0.6);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.15, t0 + 0.05);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
  o.connect(g);
  g.connect(out);
  o.start(t0);
  o.stop(t0 + 0.62);
}
/** kidSfx('ink'): a squirt */
function ink(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.005;
  hiss(c, out, t0, 0.25, 'bandpass', (f, g) => {
    f.frequency.setValueAtTime(900, t0);
    f.frequency.exponentialRampToValueAtTime(250, t0 + 0.2);
    g.gain.setValueAtTime(0.35, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25);
  });
}
/** kidSfx('scatter'): nine grains of rice */
function scatter(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.005;
  for (let i = 0; i < 9; i++) tone(c, out, t0 + i * 0.025 + Math.random() * 0.02, 2500 + Math.random() * 2500, 0.04, 0.06, 'triangle');
}
/** kidSfx('snap'): two clicks of the claws */
function snap(c: AudioContext, out: AudioNode) {
  const t0 = c.currentTime + 0.005;
  for (const d of [0, 0.09])
    hiss(c, out, t0 + d, 0.03, 'highpass', (f, g) => {
      f.frequency.value = 3000;
      g.gain.setValueAtTime(0.4, t0 + d);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.03);
    });
}

const SFX: Record<Sfx, (c: AudioContext, out: AudioNode) => void> = { chime, pop, splash, whoosh, chip, thump, page, tick, bookFly, bookOpen, projector, tuning, bell, cup, bubble, flutter, heart, poyo, puff, jump, spin, ink, scatter, snap };

/**
 * Client 2026-12-07 (効果音のレベルを上げる): recorded effects (Kenney CC0 packs — docs/sfx/LICENSES.md) in
 * public/sfx/, loaded once after the first tap and played on the effects bus. The code-made sounds stay as the fallback
 * (a file not loaded yet, a failed fetch, no decode).
 */
export type Sample = 'tap' | 'pop' | 'confirm' | 'warp' | 'riser' | 'pickup' | 'power' | 'fanfare' | 'engine' | 'chime';
/**
 * Client 2026-12-07 (効果音のクオリティ): where 効果音ラボ (soundeffect-lab.info, docs/sfx/SOURCES.md) had a clearly
 * fuller recording (wider band, cleaner tail) it replaced the Kenney file — public/sfx/lab/. tap, pop and riser stay
 * Kenney (nothing clearly better there).
 */
export const SAMPLE_URLS: Record<Sample, string> = {
  tap: '/sfx/ui/tap.mp3',
  pop: '/sfx/ui/pop.mp3',
  confirm: '/sfx/lab/confirm.mp3',
  warp: '/sfx/lab/whoosh.mp3',
  riser: '/sfx/transition/riser.mp3',
  pickup: '/sfx/lab/sparkle.mp3',
  power: '/sfx/lab/power.mp3',
  fanfare: '/sfx/lab/fanfare.mp3',
  engine: '/sfx/lab/engine-loop.mp3',
  chime: '/sfx/lab/chime.mp3',
};
/** the code-made effect that stands in while a sample is not there */
const SAMPLE_FOR: Partial<Record<Sfx, Sample>> = { tick: 'tap', pop: 'pop', chime: 'confirm', whoosh: 'warp' };
const FALLBACK: Partial<Record<Sample, Sfx>> = { tap: 'tick', pop: 'pop', confirm: 'chime', warp: 'whoosh', riser: 'whoosh', pickup: 'chime', power: 'chime', fanfare: 'chime', chime: 'chime' };
const sampleBufs = new Map<Sample, AudioBuffer>();
let loading: Promise<void> | null = null;

/** fetch and decode every sample once (after the first tap; harmless to call again) */
export function loadSamples(): Promise<void> {
  const c = ready();
  if (!c || typeof fetch === 'undefined') return Promise.resolve();
  loading ??= Promise.all(
    (Object.keys(SAMPLE_URLS) as Sample[]).map(async (k) => {
      try {
        const r = await fetch(SAMPLE_URLS[k]);
        if (!r.ok) return;
        sampleBufs.set(k, await c.decodeAudioData(await r.arrayBuffer()));
      } catch {
        // the code-made sound stays
      }
    }),
  ).then(() => undefined);
  return loading;
}

/** play a recorded effect now (the code-made stand-in until it is loaded) */
export function playSample(k: Sample, level = 1): void {
  const c = ready();
  if (!c || !sfxBus || sfxBus.gain.value <= 0) return;
  void loadSamples();
  const b = sampleBufs.get(k);
  if (!b) {
    const f = FALLBACK[k];
    if (f) playSfx(f, true);
    return;
  }
  try {
    const src = c.createBufferSource();
    src.buffer = b;
    const g = c.createGain();
    g.gain.value = level;
    src.connect(g);
    g.connect(sfxBus);
    src.start();
  } catch {
    // no sound
  }
}

/**
 * the effects bus to play a code-made cue into (the Mars film's swells and whooshes), at the device's levels and the
 * 効果音の音量 setting; null while muted, before the first tap, or with no Web Audio
 */
export function sfxOut(): { c: AudioContext; bus: GainNode } | null {
  const c = ready();
  return c && sfxBus && sfxBus.gain.value > 0 ? { c, bus: sfxBus } : null;
}

/** a looping recorded bed (the race's engine hum); stop() fades it out */
export function loopSample(k: Sample, level = 0.6): { stop(): void; set(level: number): void } {
  const c = ready();
  const none = { stop: () => undefined, set: () => undefined };
  if (!c || !sfxBus) return none;
  let src: AudioBufferSourceNode | null = null;
  const g = c.createGain();
  g.gain.value = 0;
  g.connect(sfxBus);
  let stopped = false;
  void loadSamples().then(() => {
    const b = sampleBufs.get(k);
    if (!b || stopped) return;
    src = c.createBufferSource();
    src.buffer = b;
    src.loop = true;
    src.connect(g);
    src.start();
    g.gain.setTargetAtTime(level, c.currentTime, 0.3);
  });
  return {
    set: (l) => g.gain.setTargetAtTime(l, c.currentTime, 0.15),
    stop: () => {
      stopped = true;
      g.gain.setTargetAtTime(0, c.currentTime, 0.2);
      setTimeout(() => {
        try {
          src?.stop();
          g.disconnect();
        } catch {
          // gone
        }
      }, 900);
    },
  };
}

/** play one effect now (nothing before the first tap, when muted, or without Web Audio) — recorded where there is one */
export function playSfx(s: Sfx, codeOnly = false): void {
  const c = ready();
  if (!c || !sfxBus || sfxBus.gain.value <= 0) return;
  const k = codeOnly ? undefined : SAMPLE_FOR[s];
  if (k) {
    void loadSamples();
    if (sampleBufs.has(k)) return playSample(k);
  }
  try {
    SFX[s](c, sfxBus);
  } catch {
    // a node the browser does not have: no sound
  }
}

/**
 * Client 2026-12-06 (火星のシアター): the theater's air while no film plays — a soft crowd murmur (low noise, breathing
 * slowly), the start buzzer before a film, both on the effects bus (silent when muted / before the first tap). stop()
 * fades it out (a film starts, the room closes).
 */
export interface Ambience {
  /** the start cue (Mars: the buzzer before a film) */
  buzzer(): void;
  stop(): void;
}

/**
 * Client 2026-12-06 (step 2, every planet): each place's own air while nothing plays, the same way as Mars's theater —
 * a soft bed of filtered noise breathing slowly, plus a start cue — tuned per place: Venus's radio a light static and a
 * jingle, Neptune's arcade a low bubbly hum and a coin, Pluto's library a hush of wind, Jupiter's atelier a breeze and a
 * chime, Uranus's shop a bright murmur and a bell, Saturn's / Mercury's records a vinyl crackle. Mars's is the
 * theater's exactly (theaterAmbience).
 */
const BEDS: Record<AmbienceKind, { lp: number; peak: number; level: number; breath: number; cue: [number, number, number]; wave: OscillatorType }> = {
  theater: { lp: 420, peak: 260, level: 0.09, breath: 0.13, cue: [392, 294, 523], wave: 'triangle' },
  radio: { lp: 5200, peak: 2400, level: 0.035, breath: 0.21, cue: [659, 784, 988], wave: 'sine' },
  arcade: { lp: 320, peak: 180, level: 0.08, breath: 0.3, cue: [988, 1319, 1568], wave: 'square' },
  library: { lp: 900, peak: 600, level: 0.05, breath: 0.07, cue: [523, 659, 784], wave: 'sine' },
  gallery: { lp: 1400, peak: 800, level: 0.045, breath: 0.09, cue: [784, 988, 1175], wave: 'sine' },
  shop: { lp: 700, peak: 420, level: 0.07, breath: 0.17, cue: [1047, 1319, 1568], wave: 'triangle' },
  record: { lp: 6000, peak: 3200, level: 0.03, breath: 0.5, cue: [196, 247, 330], wave: 'triangle' },
  harbour: { lp: 520, peak: 300, level: 0.07, breath: 0.1, cue: [440, 554, 659], wave: 'sine' },
};

/** Mars's theater air (the murmur, the buzzer) */
export const theaterAmbience = (): Ambience => placeAmbience('theater');

export function placeAmbience(kind: AmbienceKind): Ambience {
  const bed = BEDS[kind] ?? BEDS.theater;
  const c = ready();
  if (!c || !sfxBus || sfxBus.gain.value <= 0) return { buzzer: () => undefined, stop: () => undefined };
  const out = c.createGain();
  out.gain.value = 0.0001;
  out.connect(sfxBus);
  let src: AudioBufferSourceNode | null = null;
  let lfo: OscillatorNode | null = null;
  try {
    src = noise(c, 4, flat);
    src.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = bed.lp;
    const bp = c.createBiquadFilter();
    bp.type = 'peaking';
    bp.frequency.value = bed.peak;
    bp.gain.value = 6;
    const breath = c.createGain();
    breath.gain.value = 0.75;
    lfo = c.createOscillator();
    lfo.frequency.value = bed.breath;
    const depth = c.createGain();
    depth.gain.value = 0.25;
    lfo.connect(depth);
    depth.connect(breath.gain);
    src.connect(lp);
    lp.connect(bp);
    bp.connect(breath);
    breath.connect(out);
    src.start();
    lfo.start();
    out.gain.exponentialRampToValueAtTime(bed.level, c.currentTime + 1.4);
  } catch {
    // a node the browser does not have: no murmur
  }
  let done = false;
  return {
    buzzer() {
      if (done) return;
      try {
        const t0 = c.currentTime + 0.01;
        tone(c, sfxBus!, t0, bed.cue[0], 0.55, 0.06, bed.wave);
        tone(c, sfxBus!, t0, bed.cue[1], 0.55, 0.05, bed.wave);
        tone(c, sfxBus!, t0 + 0.6, bed.cue[2], 0.9, 0.05, bed.wave);
      } catch {
        // no sound
      }
    },
    stop() {
      if (done) return;
      done = true;
      try {
        const t = c.currentTime;
        out.gain.cancelScheduledValues(t);
        out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), t);
        out.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
        src?.stop(t + 0.9);
        lfo?.stop(t + 0.9);
      } catch {
        // already stopped
      }
    },
  };
}

// --- the music: ▶'s (Jupiter's made here, Saturn's club a file) and the home's own (a file) -----------------------

/** a music playing: its own gain (its level × the ducking) under the music bus, made on a timer or a file's looped source */
interface Music {
  kind: MusicKind | 'home';
  out: GainNode;
  /** its level before the ducking */
  base: number;
  timer: ReturnType<typeof setInterval> | null;
  /** a file's: the track, its source once decoded and its length */
  track: string | null;
  src: AudioBufferSourceNode | null;
  dur: number;
  /** the context time the file's beginning was at (it may have started further in); NaN until it sounds */
  t0: number;
  /** the made music's tempo */
  bpm: number;
}
/** ▶'s music */
let music: Music | null = null;
/** the home's own music, the track the open home asks for, and where it was when ▶'s music took over */
let home: Music | null = null;
let homeWanted: string | null = null;
let homeAt: { track: string; pos: number } | null = null;

function playNote(c: AudioContext, out: AudioNode, n: Note, t0: number) {
  if (n.kind === 'shaker') {
    const src = noise(c, 0.04, (x) => 1 - x);
    const f = c.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 6000;
    const g = c.createGain();
    g.gain.value = n.v;
    src.connect(f);
    f.connect(g);
    g.connect(out);
    src.start(t0);
  } else if (n.kind === 'taiko') {
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.setValueAtTime(110, t0);
    o.frequency.exponentialRampToValueAtTime(55, t0 + 0.18);
    g.gain.setValueAtTime(n.v, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.4);
    o.connect(g);
    g.connect(out);
    o.start(t0);
    o.stop(t0 + 0.42);
  } else if (n.kind === 'pluck') {
    const o = c.createOscillator();
    const o2 = c.createOscillator();
    const g = c.createGain();
    const fl = c.createBiquadFilter();
    o.type = 'triangle';
    o2.type = 'sine';
    o.frequency.value = n.f;
    o2.frequency.value = n.f * 2;
    fl.type = 'lowpass';
    fl.frequency.setValueAtTime(3200, t0);
    fl.frequency.exponentialRampToValueAtTime(600, t0 + 0.35);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(n.v, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
    o.connect(fl);
    o2.connect(fl);
    fl.connect(g);
    g.connect(out);
    o.start(t0);
    o2.start(t0);
    o.stop(t0 + 0.62);
    o2.stop(t0 + 0.62);
  }
}

/** the files, fetched and decoded once (the shared context lives as long as the page) */
const buffers = new Map<string, Promise<AudioBuffer>>();
function loadTrack(c: AudioContext, track: string): Promise<AudioBuffer> {
  let p = buffers.get(track);
  if (!p) {
    p = fetch(bgmUrl(track))
      .then((r) => {
        if (!r.ok) throw new Error(`${track}: ${r.status}`);
        return r.arrayBuffer();
      })
      .then((b) => c.decodeAudioData(b));
    buffers.set(track, p);
    p.catch(() => buffers.delete(track));
  }
  return p;
}

/** the music's level now: its own × the ducking under the works (none at all while a mic take is open) */
const levelOf = (m: Music) => (isMicBusy() ? 0 : m.base * Math.min(duckOf(playingWorks()), ...holds.values(), 1));

/** a file looped (its BGM_LOOPS points), from `from` s into it, fading in over `fade` s, at its story level (trackGain) */
function playTrack(c: AudioContext, kind: Music['kind'], track: string, from: number, fade: number): Music {
  const out = c.createGain();
  out.gain.value = 0;
  out.connect(musicBus!);
  // the works that stop without telling are looked for now and then (the made music did it on its own timer)
  const m: Music = { kind, out, base: trackGain(bgmLevel(track)), timer: setInterval(prune, 250), track, src: null, dur: 0, t0: NaN, bpm: 0 };
  void loadTrack(c, track).then(
    (buf) => {
      if (music !== m && home !== m) return;
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const lp = BGM_LOOPS[track];
      if (lp && lp[1] <= buf.duration) {
        src.loopStart = lp[0];
        src.loopEnd = lp[1];
      }
      src.connect(out);
      const t = c.currentTime + 0.02;
      const at = loopPos(from, buf.duration, lp);
      const g = out.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(0, t);
      g.linearRampToValueAtTime(levelOf(m), t + fade);
      src.start(t, at);
      m.src = src;
      m.dur = buf.duration;
      m.t0 = t - from;
    },
    () => {
      // no file (offline): no music, and the story's own comes back
      if (home === m) home = null;
      storyBgm();
    },
  );
  return m;
}

/** a music's end: a short fade (as clubStop / festStop), then its nodes go */
function fadeStop(m: Music) {
  if (m.timer) clearInterval(m.timer);
  const now = m.out.context.currentTime;
  try {
    m.out.gain.cancelScheduledValues(now);
    m.out.gain.setValueAtTime(m.out.gain.value, now);
    m.out.gain.setTargetAtTime(0, now, 0.2);
    m.src?.stop(now + 1.4);
  } catch {
    // closed
  }
  setTimeout(() => {
    try {
      m.out.disconnect();
    } catch {
      // gone
    }
  }, 1500);
}

/** where in its file a playing track is now (s) */
function posOf(m: Music): number {
  if (!m.src || !m.track) return 0;
  return loopPos(m.out.context.currentTime - m.t0, m.dur, BGM_LOOPS[m.track]);
}

/**
 * The story's own music steps aside while a planet's music from a file plays (StoryPlayer listens for this, as for the
 * Saturn lesson's: the day-3 visits to Saturn's home), and comes back when it stops. Nothing listens outside the story.
 */
let storyLevel = 1;
/**
 * Client 2026-12-04 (「動画の下でBGMが鳴り続ける」): the story's music also steps aside for a work playing with its own
 * sound — silent under a film / song / radio / game (the Mars theater, Mercury's player and its mini-bar, Venus's radio
 * station, Neptune's game center), low under a short voice (a kororin), lowered where a place asks for it (Pluto's
 * library) — and comes back when it ends or closes. The planet's own music follows the same rule (levelOf).
 */
export function storyLevelOf(o: { planetMusic: boolean; works: readonly WorkSound[]; holds: readonly number[] }): number {
  if (o.planetMusic) return 0;
  return Math.min(duckOf(o.works), ...o.holds, 1);
}
function storyBgm() {
  const lv = storyLevelOf({ planetMusic: !!home || !!music?.track, works: playingWorks(), holds: [...holds.values()] });
  if (Math.abs(lv - storyLevel) < 0.001 || typeof window === 'undefined' || typeof CustomEvent === 'undefined') return;
  storyLevel = lv;
  window.dispatchEvent(new CustomEvent('obolo:bgm-duck', { detail: lv }));
}

/**
 * A work whose sound the page cannot hear (a game in its sandboxed frame) or a place that wants the music lower (Pluto's
 * library): the music is held at `level` (0 silent … 1 as it is) until the returned release is called (on close).
 */
const holds = new Map<number, number>();
let holdSeq = 0;
export function holdMusic(level: number): () => void {
  const id = ++holdSeq;
  holds.set(id, Math.max(0, Math.min(1, level)));
  duck();
  return () => {
    if (holds.delete(id)) duck();
  };
}

/** the home's music as it should be: playing while the home asks for it and ▶'s music is not on (from where it was) */
function applyHome() {
  if (home && (home.track !== homeWanted || music)) {
    if (music && home.track) homeAt = { track: home.track, pos: posOf(home) };
    fadeStop(home);
    home = null;
  }
  if (homeWanted && !home && !music) {
    const c = ready();
    if (c && musicBus && musicBus.gain.value > 0) {
      const from = homeAt?.track === homeWanted ? homeAt.pos : 0;
      home = playTrack(c, 'home', homeWanted, from, from ? 1.2 : 0.8);
    }
  }
  storyBgm();
}

/** the open home's own music (homeMusicOf), null when it closes; it starts with the first tap, never on page load */
export function setHomeMusic(track: string | null): void {
  if (track === homeWanted) return applyHome();
  homeWanted = track;
  homeAt = null;
  applyHome();
}

/** start ▶'s music: Saturn's club is its file (the home's music fades under it), the festival is made here (festStart: a tempo picked at random, scheduled 0.2 s ahead every 50 ms) */
export function startMusic(kind: MusicKind): void {
  stopMusic();
  const c = ready();
  if (!c || !musicBus) return;
  const track = MUSIC_TRACK[kind];
  if (track) {
    music = playTrack(c, kind, track, 0, 0.8);
    applyHome();
    return;
  }
  const out = c.createGain();
  out.connect(musicBus);
  const bpm = pickFestBpm(Math.random());
  const grid = gridOf(bpm);
  const t0 = c.currentTime + 0.05;
  let step = 0;
  let next = t0;
  const tick = () => {
    prune();
    while (next < c.currentTime + 0.2) {
      for (const n of festNotes(step)) {
        try {
          playNote(c, out, n, next);
        } catch {
          // a node the browser does not have
        }
      }
      next += grid.step;
      step++;
    }
  };
  music = { kind, out, base: MUSIC_LEVEL, timer: null, track: null, src: null, dur: 0, t0, bpm };
  out.gain.value = levelOf(music);
  tick();
  music.timer = setInterval(tick, 50);
  applyHome();
}

/** stop ▶'s music (a short fade); the home's own comes back from where it was */
export function stopMusic(): void {
  if (!music) return;
  const m = music;
  music = null;
  fadeStop(m);
  applyHome();
}

/** the club's hop beat now (null: no club music, or before its first beat) — Saturn's kororins hop on it */
export function clubBeat(): number | null {
  if (!music || music.kind !== 'club' || !music.track || !music.src) return null;
  const g = TRACK_BEATS[music.track];
  return g ? trackBeatAt(music.out.context.currentTime - music.t0, g, BGM_LOOPS[music.track]) : null;
}

// --- ducking under the works' own sound ----------------------------------------------------------------------------

const works = new Map<HTMLMediaElement, WorkSound>();
const kindOf = (el: HTMLMediaElement): WorkSound => workSoundOf({ video: typeof HTMLVideoElement !== 'undefined' && el instanceof HTMLVideoElement, loop: el.loop, duration: el.duration });
const audible = (el: HTMLMediaElement) => !el.muted && el.volume > 0 && !el.paused && !el.ended;
function playingWorks(): WorkSound[] {
  return [...works.values()];
}
/** forget the works that have stopped without telling (removed from the page while playing) */
function prune() {
  let changed = false;
  for (const el of works.keys())
    if (!audible(el)) {
      works.delete(el);
      changed = true;
    }
  if (changed) duck();
}
function duck() {
  storyBgm();
  for (const m of [music, home]) {
    // a file not sounding yet fades in to its level when it starts
    if (!m || (m.track && !m.src)) continue;
    const g = m.out.gain;
    const now = m.out.context.currentTime;
    const target = levelOf(m);
    try {
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      // down quickly (0.04 s) under a voice, back up gently (0.25 s) — playVoice's ramps
      g.setTargetAtTime(target, now, target < g.value ? 0.04 : 0.25);
    } catch {
      g.value = target;
    }
  }
}
function mediaEvent(e: Event) {
  const el = e.target;
  if (typeof HTMLMediaElement === 'undefined' || !(el instanceof HTMLMediaElement)) return;
  watch(el);
  if (e.type === 'playing' && audible(el)) works.set(el, kindOf(el));
  else if (e.type === 'durationchange' || e.type === 'volumechange') {
    if (audible(el)) works.set(el, kindOf(el));
    else works.delete(el);
  } else if (e.type !== 'playing') works.delete(el);
  duck();
}
const MEDIA_EVENTS = ['playing', 'pause', 'ended', 'emptied', 'error', 'durationchange', 'volumechange'] as const;
const watched = new WeakSet<HTMLMediaElement>();
function watch(el: HTMLMediaElement) {
  if (watched.has(el)) return;
  watched.add(el);
  for (const t of MEDIA_EVENTS) el.addEventListener(t, mediaEvent);
}
/** a work's sound made with `new Audio()` (not on the page): the music ducks under it too */
export function trackMedia<T extends HTMLMediaElement | null>(el: T): T {
  if (el) watch(el);
  return el;
}

// --- scopes: what a screen starts, it stops ------------------------------------------------------------------------

/** a screen's sounds: its pending cues and its music end with it (unmount / ■) */
export interface SoundScope {
  /** the sounds of `event` on `planet` (./sound.ts cuesFor), the later ones on timers this scope clears */
  cue(planet: HomePlanet, event: SoundEvent): void;
  /** one effect, `ms` from now */
  sfx(s: Sfx, ms?: number): void;
  music(kind: MusicKind | null): void;
  stop(): void;
}
export function soundScope(): SoundScope {
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let own = false;
  const later = (s: Sfx, ms = 0) => {
    if (ms <= 0) return playSfx(s);
    const id = setTimeout(() => {
      timers.delete(id);
      playSfx(s);
    }, ms);
    timers.add(id);
  };
  return {
    cue(planet, event) {
      for (const q of cuesFor(planet, event)) later(q.sfx, q.at);
    },
    sfx: later,
    music(kind) {
      if (kind) {
        startMusic(kind);
        own = true;
      } else if (own) {
        stopMusic();
        own = false;
      }
    },
    stop() {
      timers.forEach(clearTimeout);
      timers.clear();
      if (own) stopMusic();
      own = false;
    },
  };
}

let armed = 0;
/**
 * The planet home's sound for as long as it is open: the first-tap check, the page's <audio> / <video> for the
 * ducking. Returns the clean-up (everything stops).
 */
export function armPlanetSound(): () => void {
  if (typeof window === 'undefined') return () => undefined;
  if (!armed++) {
    for (const e of GESTURES) window.addEventListener(e, onGesture, { capture: true, passive: true });
    for (const t of MEDIA_EVENTS) document.addEventListener(t, mediaEvent, true);
    window.addEventListener(MIC_BUSY_EVENT, duck);
  }
  return () => {
    if (--armed) return;
    for (const e of GESTURES) window.removeEventListener(e, onGesture, true);
    for (const t of MEDIA_EVENTS) document.removeEventListener(t, mediaEvent, true);
    window.removeEventListener(MIC_BUSY_EVENT, duck);
    homeWanted = null;
    homeAt = null;
    if (music) {
      fadeStop(music);
      music = null;
    }
    applyHome();
    works.clear();
  };
}

/** for the tests: forget the state */
export function resetSoundForTest(): void {
  stopMusic();
  setHomeMusic(null);
  buffers.clear();
  storyMuted = false;
  storyLevel = 1;
  holds.clear();
  works.clear();
  master = sfxBus = musicBus = null;
  gestured = false;
  armed = 0;
}
