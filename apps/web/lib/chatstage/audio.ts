// Chat stage: MOCK sound only (WebAudio synthesis; no service, no file, no cost). The real song is an audio file from the server; this stands in for it so the dance / mouth / lyric timing can be seen and heard.
import type { SpeechPlan } from './speech';
import { SONG, type SongPlan } from './song';
import type { SfxId } from './waza/types';

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);
export class StageSound {
  private ctx: AudioContext | null = null; private out: GainNode | null = null; private stops: (() => void)[] = [];
  muted = false;
  /** must be called from a tap (iOS) */
  unlock(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) { const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!C) return null; this.ctx = new C(); this.out = this.ctx.createGain(); this.out.gain.value = 0.6; this.out.connect(this.ctx.destination); }
    void this.ctx.resume().catch(() => undefined); return this.ctx;
  }
  get ready() { return !!this.ctx && this.ctx.state === 'running'; }
  /** a soft syllable blip per shown char (the partner's "voice" stand-in) */
  speak(p: SpeechPlan, pitch = 190): () => void {
    const c = this.ctx; if (!c || !this.out || this.muted) return () => undefined; const t0 = c.currentTime + 0.02; const nodes: OscillatorNode[] = [];
    p.chars.forEach((ch, i) => { if (/[\s、。，．,.!?！？…]/.test(ch)) return; const t = t0 + p.at[i]; const o = c.createOscillator(); const g = c.createGain(); const f = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = pitch * (1 + 0.12 * Math.sin(i * 1.7)); f.type = 'bandpass'; f.frequency.value = 600 + 250 * ((i * 5) % 4); f.Q.value = 2.2; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.085); o.connect(f); f.connect(g); g.connect(this.out!); o.start(t); o.stop(t + 0.1); nodes.push(o); });
    const stop = () => { for (const o of nodes) { try { o.stop(); } catch { /* already stopped */ } } };
    this.stops.push(stop); return stop;
  }
  /** the mock a cappella melody (a soft vocal-like triangle + vibrato); returns stop() */
  sing(p: SongPlan, startDelay = 0.02): () => void {
    const c = this.ctx; if (!c || !this.out || this.muted) return () => undefined; const t0 = c.currentTime + startDelay; const nodes: OscillatorNode[] = [];
    for (const n of p.notes) { const t = t0 + n.t; const o = c.createOscillator(); const lfo = c.createOscillator(); const lg = c.createGain(); const g = c.createGain(); const f = c.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = mtof(n.midi); lfo.frequency.value = 5.2; lg.gain.value = 4; lfo.connect(lg); lg.connect(o.frequency); f.type = 'lowpass'; f.frequency.value = 2200; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.2, t + 0.03); g.gain.setValueAtTime(0.2, t + n.dur); g.gain.exponentialRampToValueAtTime(0.0008, t + n.dur + 0.08); o.connect(f); f.connect(g); g.connect(this.out!); o.start(t); lfo.start(t); o.stop(t + n.dur + 0.1); lfo.stop(t + n.dur + 0.1); nodes.push(o, lfo); }
    const stop = () => { for (const o of nodes) { try { o.stop(); } catch { /* already stopped */ } } };
    this.stops.push(stop); void SONG; return stop;
  }
  /** a short UI tick (cursor move / send) */
  tick(f = 880): void { const c = this.ctx; if (!c || !this.out || this.muted) return; const t = c.currentTime; const o = c.createOscillator(); const g = c.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + 0.08); }
  /** the わざ' sound cues: tiny WebAudio synth voices (no file, no cost). Silent when muted (the app's sound setting). */
  sfx(id: SfxId, vol = 1): void {
    const c = this.ctx; if (!c || !this.out || this.muted) return; const t = c.currentTime + 0.005; const v = 0.22 * Math.min(1, Math.max(0, vol)); const out = this.out;
    const tone = (type: OscillatorType, f0: number, f1: number, dur: number, gain: number, at = 0, lp = 0) => { const o = c.createOscillator(); const g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + at + dur); g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(gain * v, t + at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur); let n: AudioNode = o; if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); n = f; } n.connect(g); g.connect(out); o.start(t + at); o.stop(t + at + dur + 0.02); };
    const noise = (dur: number, f0: number, f1: number, gain: number, at = 0) => { const n = Math.floor(c.sampleRate * dur); const b = c.createBuffer(1, n, c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = c.createBufferSource(); s.buffer = b; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9; f.frequency.setValueAtTime(f0, t + at); f.frequency.exponentialRampToValueAtTime(f1, t + at + dur); const g = c.createGain(); g.gain.value = gain * v * 1.6; s.connect(f); f.connect(g); g.connect(out); s.start(t + at); };
    switch (id) {
      case 'whoosh': noise(0.32, 500, 2400, 0.7); break;
      case 'thud': tone('sine', 150, 45, 0.22, 1.4); noise(0.08, 300, 120, 0.4); break;
      case 'boing': tone('sine', 220, 520, 0.28, 0.9, 0, 1600); tone('sine', 520, 260, 0.2, 0.6, 0.18, 1600); break;
      case 'sparkle': [0, 0.06, 0.12].forEach((a, i) => tone('triangle', 1500 + i * 420, 2200 + i * 420, 0.14, 0.45, a)); break;
      case 'pop': tone('sine', 700, 1300, 0.07, 0.9); break;
      case 'sad': tone('triangle', 420, 300, 0.4, 0.7, 0, 1400); tone('triangle', 330, 220, 0.5, 0.7, 0.32, 1400); break;
      case 'ding': tone('sine', 1320, 1320, 0.42, 0.8); tone('sine', 1980, 1980, 0.3, 0.3); break;
      case 'slide': noise(0.3, 1800, 500, 0.5); break;
      case 'tada': [523, 659, 784].forEach((f, i) => tone('triangle', f, f, 0.16, 0.7, i * 0.09, 2400)); tone('triangle', 1046, 1046, 0.4, 0.8, 0.28, 2400); break;
      case 'snore': tone('sawtooth', 90, 70, 0.5, 0.7, 0, 380); break;
      case 'gasp': noise(0.18, 1200, 2600, 0.6); break;
      case 'flutter': for (let i = 0; i < 4; i++) tone('sine', 900 - i * 90, 700 - i * 90, 0.09, 0.4, i * 0.07, 1800); break;
    }
  }
  stopAll() { for (const s of this.stops.splice(0)) s(); }
  dispose() { this.stopAll(); void this.ctx?.close().catch(() => undefined); this.ctx = null; }
}
