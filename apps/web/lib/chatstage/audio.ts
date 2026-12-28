// Chat stage: MOCK sound only (WebAudio synthesis; no service, no file, no cost). The real song is an audio file from the server; this stands in for it so the dance / mouth / lyric timing can be seen and heard.
import type { SpeechPlan } from './speech';
import { SONG, type SongPlan } from './song';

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
  stopAll() { for (const s of this.stops.splice(0)) s(); }
  dispose() { this.stopAll(); void this.ctx?.close().catch(() => undefined); this.ctx = null; }
}
