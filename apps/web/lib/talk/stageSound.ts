import type { TalkSfx } from '@obolo/shared';
import { audioCtx, masterBus } from '@/lib/onboarding/audio';
import { isTalkMuted } from './talkSound';

/**
 * client 2026-12-09 — the talks' stage sound (phase 1 of the chat quality push): small sounds matched to how the words
 * land (whoosh, slam, sparkle, pop, boing, thud, chime, glitch), a short stinger on a peak, and a soft Moon ambience
 * under the talk. Everything is synthesised here with Web Audio — no recorded samples, nothing to license. It ducks
 * under voices (mini voice, KIMORIN's lines) and follows the talks' mute (lib/talk/talkSound.ts).
 */

let bus: GainNode | null = null;
let duckGain: GainNode | null = null;
let amb: { stop: () => void } | null = null;
let noiseBuf: AudioBuffer | null = null;

function out(): { c: AudioContext; to: AudioNode } | null {
  if (isTalkMuted()) return null;
  const c = audioCtx();
  if (!c || c.state !== 'running') return null;
  if (!bus || bus.context !== c) {
    duckGain = c.createGain();
    duckGain.gain.value = 1;
    bus = c.createGain();
    bus.gain.value = 0.55;
    bus.connect(duckGain).connect(masterBus(c));
  }
  return { c, to: bus };
}

function noise(c: AudioContext): AudioBuffer {
  if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf;
  const b = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noiseBuf = b;
  return b;
}

function env(c: AudioContext, g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function tone(c: AudioContext, to: AudioNode, type: OscillatorType, f0: number, f1: number, t: number, dur: number, peak: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  env(c, g, t, peak, 0.005, dur);
  o.connect(g).connect(to);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function hiss(c: AudioContext, to: AudioNode, t: number, dur: number, f0: number, f1: number, peak: number, q = 0.8) {
  const s = c.createBufferSource();
  s.buffer = noise(c);
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = c.createGain();
  env(c, g, t, peak, dur * 0.35, dur * 0.65);
  s.connect(f).connect(g).connect(to);
  s.start(t);
  s.stop(t + dur + 0.05);
}

/** play one stage sound now (or after `delayMs`) */
export function playSfx(kind: TalkSfx, delayMs = 0) {
  const o = out();
  if (!o) return;
  const { c, to } = o;
  const t = c.currentTime + delayMs / 1000;
  switch (kind) {
    case 'whoosh':
      hiss(c, to, t, 0.32, 600, 3200, 0.5, 1.2);
      break;
    case 'slam':
      tone(c, to, 'sine', 120, 40, t, 0.35, 0.9);
      hiss(c, to, t, 0.12, 1800, 500, 0.45, 0.6);
      break;
    case 'sparkle':
      [1568, 2093, 2637, 3136].forEach((f, k) => tone(c, to, 'sine', f, f, t + k * 0.055, 0.22, 0.16));
      break;
    case 'pop':
      tone(c, to, 'sine', 520, 980, t, 0.08, 0.32);
      break;
    case 'boing': {
      const osc = c.createOscillator();
      const g = c.createGain();
      const lfo = c.createOscillator();
      const lg = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.exponentialRampToValueAtTime(440, t + 0.4);
      lfo.frequency.value = 18;
      lg.gain.value = 40;
      lfo.connect(lg).connect(osc.frequency);
      env(c, g, t, 0.35, 0.01, 0.42);
      osc.connect(g).connect(to);
      osc.start(t);
      lfo.start(t);
      osc.stop(t + 0.5);
      lfo.stop(t + 0.5);
      break;
    }
    case 'thud':
      tone(c, to, 'triangle', 160, 60, t, 0.22, 0.6);
      break;
    case 'chime':
      [880, 1320, 1760].forEach((f, k) => tone(c, to, 'sine', f, f * 0.998, t + k * 0.02, 1.1, 0.12));
      break;
    case 'glitch':
      for (let k = 0; k < 5; k++) tone(c, to, 'square', 200 + Math.random() * 900, 100 + Math.random() * 600, t + k * 0.035, 0.03, 0.12);
      break;
  }
}

/** a short rising stinger (three notes of a bright chord) on a peak */
export function playStinger(delayMs = 0) {
  const o = out();
  if (!o) return;
  const { c, to } = o;
  const t = c.currentTime + delayMs / 1000;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, k) => {
    tone(c, to, 'sawtooth', f, f, t + k * 0.07, 0.42 - k * 0.04, 0.07);
    tone(c, to, 'sine', f * 2, f * 2, t + k * 0.07, 0.3, 0.05);
  });
}

/** voices speak: the stage sounds and the ambience dip under them */
export function duckStage(on: boolean) {
  const c = audioCtx();
  if (!c || !duckGain) return;
  duckGain.gain.setTargetAtTime(on ? 0.35 : 1, c.currentTime, 0.08);
}

/**
 * the Moon's ambience: a very soft airy pad (filtered noise + two slow detuned sines) under the talk, started and
 * stopped by the stage; silent when the talk is muted
 */
export function startAmbience(): () => void {
  amb?.stop();
  const o = out();
  if (!o) return () => undefined;
  const { c, to } = o;
  const g = c.createGain();
  g.gain.value = 0.0001;
  g.gain.setTargetAtTime(0.05, c.currentTime, 1.5);
  const s = c.createBufferSource();
  s.buffer = noise(c);
  s.loop = true;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 420;
  s.connect(f).connect(g);
  const pads = [110, 164.81].map((fr, k) => {
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = fr;
    osc.detune.value = k ? 6 : -6;
    const pg = c.createGain();
    pg.gain.value = 0.18;
    osc.connect(pg).connect(g);
    osc.start();
    return osc;
  });
  g.connect(to);
  s.start();
  const stop = () => {
    try {
      g.gain.setTargetAtTime(0.0001, c.currentTime, 0.4);
      window.setTimeout(() => {
        s.stop();
        pads.forEach((p) => p.stop());
        g.disconnect();
      }, 1500);
    } catch {
      /* already stopped */
    }
    if (amb?.stop === stop) amb = null;
  };
  amb = { stop };
  return stop;
}
