/**
 * client 2026-12-13 (chat style lab) — the hit under a big line, made in Web Audio (no files, no cost):
 *  - divine: a soft low swell + a shimmer of high bells (L2), a long radiant swell (L3)
 *  - manga:  a punchy body thump + a noise crack (L2, "ドン"), a deep rumble (L3, "ゴゴゴ") then the hit
 * Works on a live or an offline context (the lab's recording renders the whole demo offline).
 */
export type ImpactKind = 'divine' | 'manga';

function noise(c: BaseAudioContext, seconds: number): AudioBufferSourceNode {
  const len = Math.max(1, Math.floor(c.sampleRate * seconds));
  const b = c.createBuffer(1, len, c.sampleRate);
  const d = b.getChannelData(0);
  let seed = 12345;
  for (let i = 0; i < len; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    d[i] = (seed / 0x7fffffff) * 2 - 1;
  }
  const s = c.createBufferSource();
  s.buffer = b;
  return s;
}

function env(c: BaseAudioContext, dest: AudioNode, at: number, peak: number, attack: number, decay: number): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  g.connect(dest);
  return g;
}

function thump(c: BaseAudioContext, dest: AudioNode, at: number, vol: number) {
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(120, at);
  o.frequency.exponentialRampToValueAtTime(42, at + 0.25);
  o.connect(env(c, dest, at, vol, 0.005, 0.45));
  o.start(at);
  o.stop(at + 0.6);
}

function crack(c: BaseAudioContext, dest: AudioNode, at: number, vol: number, freq = 1800) {
  const n = noise(c, 0.3);
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 0.8;
  n.connect(f);
  f.connect(env(c, dest, at, vol, 0.002, 0.18));
  n.start(at);
  n.stop(at + 0.3);
}

function rumble(c: BaseAudioContext, dest: AudioNode, at: number, seconds: number, vol: number) {
  const n = noise(c, seconds + 0.2);
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 140;
  n.connect(f);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + seconds * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  // the "ゴ ゴ ゴ" pulse
  const lfo = c.createOscillator();
  lfo.frequency.value = 7;
  const lg = c.createGain();
  lg.gain.value = 0.5;
  lfo.connect(lg);
  lg.connect(g.gain);
  f.connect(g);
  g.connect(dest);
  n.start(at);
  n.stop(at + seconds + 0.2);
  lfo.start(at);
  lfo.stop(at + seconds + 0.2);
}

function shimmer(c: BaseAudioContext, dest: AudioNode, at: number, seconds: number, vol: number, root = 76) {
  [0, 4, 7, 12, 16, 19].forEach((st, i) => {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = 440 * 2 ** ((root + st - 69) / 12);
    const g = c.createGain();
    const a = at + i * 0.06;
    g.gain.setValueAtTime(0.0001, a);
    g.gain.exponentialRampToValueAtTime(vol / (1 + i * 0.4), a + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, a + seconds);
    o.connect(g);
    g.connect(dest);
    o.start(a);
    o.stop(a + seconds + 0.05);
  });
}

function swell(c: BaseAudioContext, dest: AudioNode, at: number, seconds: number, vol: number) {
  [48, 55, 60].forEach((m) => {
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.value = 440 * 2 ** ((m - 69) / 12);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + seconds * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    o.connect(g);
    g.connect(dest);
    o.start(at);
    o.stop(at + seconds + 0.05);
  });
}

/** the hit of an L2 line (at its first character) */
export function playImpact(c: BaseAudioContext, dest: AudioNode, at: number, kind: ImpactKind) {
  if (kind === 'manga') {
    thump(c, dest, at, 0.9);
    crack(c, dest, at, 0.35);
  } else {
    swell(c, dest, at - 0.15, 0.9, 0.12);
    shimmer(c, dest, at, 1.1, 0.12);
  }
}

/** the build-up and hit of an L3 special move: `at` = the cut-in's start, `hit` = the moment of the blast */
export function playSpecial(c: BaseAudioContext, dest: AudioNode, at: number, hit: number, kind: ImpactKind) {
  if (kind === 'manga') {
    rumble(c, dest, at, hit - at + 0.1, 0.5);
    thump(c, dest, hit, 1);
    crack(c, dest, hit, 0.5, 900);
    crack(c, dest, hit + 0.08, 0.3, 2600);
  } else {
    swell(c, dest, at, hit - at + 1.4, 0.16);
    shimmer(c, dest, hit, 1.8, 0.16, 72);
    thump(c, dest, hit, 0.5);
  }
}
