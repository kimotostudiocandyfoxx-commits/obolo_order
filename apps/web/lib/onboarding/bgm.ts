'use client';

import { hasPlaybackSession, masterBus, unlockAudio } from './audio';
import { BGM_LOOPS, bgmLevel, bgmUrl } from './media';

/**
 * Background music for the story.
 *
 * Mode "buffer" (default since 2026-10-22): the track is decoded and looped with Web Audio, like the
 * line voices. iOS paused the <audio> element whenever a motion with sound started, and the switch to
 * Web Audio after that left a gap (the client heard the music break off and come back during the
 * crane's flight); element volume is also fixed on iOS, so its fades and the dip under voices did
 * nothing there. The next track is decoded ahead (prefetch) so a theme lands on its cue.
 *
 * Mode "element" (fallback without Web Audio): a plain <audio> element (not a MediaElementSource,
 * which on some iOS versions comes out silent).
 *
 * unlock() must be called from the visitor's first tap.
 */
type Mode = 'element' | 'buffer';
/** seconds two themes overlap when one follows another */
const CROSS = 1.6;
/** a track given as a path ('/story/sound/…', the client's long pieces: M-R473) plays from that file once, not looped */
const once = (track: string) => track.startsWith('/');
const urlOf = (track: string) => (once(track) ? track : bgmUrl(track));

export class Bgm {
  private mode: Mode = 'buffer';
  private el: HTMLAudioElement | null = null;
  private track: string | null = null;
  private muted = false;
  /** the mixer's music volume × the dip while a line is spoken (story mixer, 2026-10-15) */
  private scale = 1;
  /** Pauses we cause ourselves (incl. src changes, whose events arrive later) are ignored. */
  private ignorePauseUntil = 0;
  private swapTimer: ReturnType<typeof setTimeout> | null = null;
  private fadeTimer: ReturnType<typeof setInterval> | null = null;
  // buffer mode
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private source: AudioBufferSourceNode | null = null;
  private buffers = new Map<string, Promise<AudioBuffer>>();
  private disposed = false;

  /** Call inside a user gesture. `track` = what should play right now (if anything). */
  unlock(track: string | null) {
    if (typeof window === 'undefined') return;
    // Web Audio is only needed for the fallback, but unlock it now while we have a gesture.
    hasPlaybackSession();
    this.ctx = unlockAudio();
    if (this.ctx) {
      this.mode = 'buffer';
      if (track) this.play(track, 0.6);
      return;
    }
    this.mode = 'element';
    if (!this.el) {
      const el = new Audio();
      el.loop = true;
      el.preload = 'auto';
      el.setAttribute('playsinline', '');
      el.addEventListener('pause', () => {
        // iOS paused the music on its own (another media session took over) → fall back.
        if (Date.now() > this.ignorePauseUntil && this.track && this.mode === 'element' && !this.disposed) this.toBuffer();
      });
      el.addEventListener('error', () => {
        if (this.track && this.mode === 'element') this.toBuffer();
      });
      // a track that loops inside its file (BGM_LOOPS): back to its loop start once past the loop end (the file carries
      // on past the end with the music after the start, so the time-update's lateness is not heard as a jump)
      el.addEventListener('timeupdate', () => {
        const lp = this.track ? BGM_LOOPS[this.track] : undefined;
        if (lp && this.mode === 'element' && el.currentTime >= lp[1]) el.currentTime = lp[0] + (el.currentTime - lp[1]);
      });
      this.el = el;
    }
    if (track) this.play(track, 0.6);
    else {
      // Prime the element inside the gesture so later play() calls are allowed on iOS.
      this.quiet();
      this.el.src = bgmUrl('opening');
      this.el.play().then(
        () => {
          if (!this.track) {
            this.quiet();
            this.el?.pause();
          }
        },
        () => undefined,
      );
    }
  }

  set(track: string | null) {
    if (track === this.track) return;
    if (this.swapTimer) clearTimeout(this.swapTimer);
    if (!this.track) {
      if (track) this.play(track, 1.2);
      return;
    }
    // Web Audio: a real crossfade — the old theme fades out under the new one, which starts on its cue
    // (client 2026-10-28: the music broke off and another took its place as the crane reached HQ)
    if (this.mode === 'buffer' && track) {
      this.track = track;
      void this.playBuffer(track, 0, CROSS, true);
      return;
    }
    // Short fade so the new theme lands on the cue (e.g. the moment MONBAN appears).
    this.fadeTo(0, 0.25);
    this.swapTimer = setTimeout(() => {
      if (track) this.play(track, 0.8);
      else this.stopNow();
    }, 280);
  }

  fadeOut(seconds = 2.5) {
    this.fadeTo(0, seconds);
    if (this.swapTimer) clearTimeout(this.swapTimer);
    this.swapTimer = setTimeout(() => this.stopNow(), seconds * 1000 + 100);
  }

  /** Music volume 0–1 (the mixer × the dip under voices). Element volume is fixed on iOS: there only the Web Audio fallback follows. */
  setScale(v: number, seconds = 0.35) {
    this.scale = Math.max(0, Math.min(1, v));
    if (this.track) this.fadeTo(this.level(), seconds);
  }

  /** Decode a track that comes up soon, so it starts on its cue. */
  prefetch(track: string | null) {
    if (!track) return;
    if (this.mode === 'buffer' && this.ctx) void this.load(track).catch(() => undefined);
    // the <audio> way: fetch the file ahead so it starts on its cue, not after a download (client 2026-10-29: the
    // music on the way to HQ on day 2 came in late)
    else if (!this.warmed.has(track)) {
      this.warmed.add(track);
      void fetch(urlOf(track), { cache: 'force-cache' }).then((r) => r.blob()).catch(() => this.warmed.delete(track));
    }
  }
  private readonly warmed = new Set<string>();

  setMuted(m: boolean) {
    this.muted = m;
    if (this.el) this.el.muted = m;
    if (this.gain && this.ctx) this.gain.gain.setTargetAtTime(m ? 0 : this.level(), this.ctx.currentTime, 0.05);
  }

  /** after a dispose (strict mode's second mount) */
  revive() {
    if (!this.disposed) return;
    this.disposed = false;
    this.gain = null; // disconnected by dispose(): a fresh one is made on the next play
  }

  dispose() {
    this.disposed = true;
    if (this.swapTimer) clearTimeout(this.swapTimer);
    if (this.fadeTimer) clearInterval(this.fadeTimer);
    this.stopNow();
    this.gain?.disconnect(); // the shared AudioContext stays alive for the countdown sounds
    this.buffers.clear();
  }

  // ------------------------------------------------------------------

  private quiet() {
    this.ignorePauseUntil = Date.now() + 800;
  }

  private level() {
    return this.track ? bgmLevel(this.track) * this.scale : 0;
  }

  private stopNow() {
    this.track = null;
    this.quiet();
    this.el?.pause();
    try {
      this.source?.stop();
    } catch {
      /* already stopped */
    }
    this.source = null;
  }

  private play(track: string, fadeIn: number) {
    this.track = track;
    if (this.mode === 'buffer') {
      void this.playBuffer(track, 0, fadeIn);
      return;
    }
    const el = this.el;
    if (!el) return;
    this.quiet();
    el.src = urlOf(track);
    el.loop = !once(track);
    el.muted = this.muted;
    el.volume = 0;
    const p = el.play();
    p?.catch(() => {
      if (this.track === track) this.toBuffer();
    });
    this.fadeTo(this.level(), fadeIn);
  }

  /** Switch to Web Audio playback, continuing from where the element was. */
  private toBuffer() {
    if (this.mode === 'buffer' || !this.track) return;
    this.mode = 'buffer';
    const at = this.el?.currentTime ?? 0;
    this.quiet();
    this.el?.pause();
    void this.playBuffer(this.track, at, 0.4);
  }

  private load(track: string): Promise<AudioBuffer> {
    let p = this.buffers.get(track);
    if (!p) {
      const ctx = this.ctx;
      if (!ctx) return Promise.reject(new Error('no audio context'));
      p = fetch(urlOf(track))
        .then((r) => r.arrayBuffer())
        .then((b) => ctx.decodeAudioData(b));
      // keep memory low, but never drop the playing track or the one being switched to: the three latest
      // (QA 5 N2: a prefetch evicted the track about to start → seconds of silence)
      this.buffers.set(track, p);
      for (const k of [...this.buffers.keys()].slice(0, -3)) if (k !== this.track) this.buffers.delete(k);
      p.catch(() => this.buffers.delete(track));
    }
    return p;
  }

  private async playBuffer(track: string, offset: number, fadeIn: number, cross = false) {
    const ctx = this.ctx ?? unlockAudio();
    if (!ctx) return;
    this.ctx = ctx;
    if (!this.gain) {
      this.gain = ctx.createGain();
      this.gain.connect(masterBus(ctx));
    }
    let buf: AudioBuffer;
    try {
      buf = await this.load(track);
    } catch {
      return;
    }
    if (this.track !== track || this.disposed) return;
    if (cross && this.source && this.gain) {
      // hand the playing theme to its own fade-out, and give the new one a fresh gain
      const old = this.source;
      const g = this.gain;
      const t0 = ctx.currentTime;
      g.gain.cancelScheduledValues(t0);
      g.gain.setValueAtTime(g.gain.value, t0);
      g.gain.linearRampToValueAtTime(0, t0 + fadeIn);
      try {
        old.stop(t0 + fadeIn + 0.05);
      } catch {
        /* already stopped */
      }
      old.onended = () => g.disconnect();
      this.gain = ctx.createGain();
      this.gain.connect(masterBus(ctx));
    } else {
      try {
        this.source?.stop();
      } catch {
        /* ignore */
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = !once(track);
    const lp = BGM_LOOPS[track];
    if (lp && lp[1] <= buf.duration) {
      src.loopStart = lp[0];
      src.loopEnd = lp[1];
    }
    src.connect(this.gain);
    const t = ctx.currentTime;
    this.gain.gain.cancelScheduledValues(t);
    this.gain.gain.setValueAtTime(0, t);
    this.gain.gain.linearRampToValueAtTime(this.muted ? 0 : bgmLevel(track) * this.scale, t + fadeIn);
    src.start(t, lp && lp[1] <= buf.duration && offset >= lp[1] ? lp[0] + ((offset - lp[1]) % (lp[1] - lp[0])) : offset % buf.duration);
    this.source = src;
  }

  private fadeTo(v: number, seconds: number) {
    if (this.mode === 'buffer') {
      if (!this.gain || !this.ctx) return;
      const t = this.ctx.currentTime;
      this.gain.gain.cancelScheduledValues(t);
      this.gain.gain.setValueAtTime(this.gain.gain.value, t);
      this.gain.gain.linearRampToValueAtTime(this.muted ? 0 : v, t + seconds);
      return;
    }
    // Element volume steps (ignored on iOS, where the element always plays at full level).
    const el = this.el;
    if (!el) return;
    if (this.fadeTimer) clearInterval(this.fadeTimer);
    const from = el.volume;
    const steps = Math.max(1, Math.round((seconds * 1000) / 50));
    let k = 0;
    this.fadeTimer = setInterval(() => {
      k++;
      el.volume = Math.min(1, Math.max(0, from + ((v - from) * k) / steps));
      if (k >= steps && this.fadeTimer) clearInterval(this.fadeTimer);
    }, 50);
  }
}
