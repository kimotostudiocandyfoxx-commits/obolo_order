/**
 * Two-lane song deck for Mercury's ショー (client 2026-12-07): one song plays while the next one is cued, then the two
 * cross like a DJ mix — the incoming song fades up while the outgoing one fades down with its lows swept away (a
 * high-pass filter rising), so the change sounds like a transition, not a cut. Also used by 島めぐり for the hooks,
 * whose loudness follows the distance to the island (`level`).
 *
 * iPhone: an element's volume is ignored there, so every lane goes element → MediaElementSource → high-pass → gain →
 * the shared limiter (masterBus), with crossOrigin="anonymous" so the graph may hear it. A song a host will not share
 * (no CORS) fails to load that way: that lane falls back to a plain element (volume steps; a cut on iPhone). The
 * elements are made once and unlocked in the tap that starts the show (`prime`), so later songs may start by themselves.
 */
import { unlockAudio } from '@/lib/onboarding/audio';
import { showBus } from '@/lib/player/showBus';
import { silentSrc } from './mediaPool';

interface Lane {
  el: HTMLAudioElement;
  gain: GainNode | null;
  hp: BiquadFilterNode | null;
  /** a plain element for a song the graph may not hear (made when needed) */
  plain: HTMLAudioElement | null;
  /** which element is sounding */
  using: HTMLAudioElement;
  url: string;
  level: number;
  timer: ReturnType<typeof setInterval> | null;
}

function makeEl(cors: boolean): HTMLAudioElement {
  const a = new Audio();
  if (cors) a.crossOrigin = 'anonymous';
  a.preload = 'auto';
  a.setAttribute('playsinline', '');
  a.setAttribute('webkit-playsinline', '');
  return a;
}

export class SongDeck {
  private lanes: Lane[] = [];
  private on = 0;
  private ctx: AudioContext | null = null;
  private dead = false;
  /** the sounding song ended (not called for a song crossed away from) */
  onEnd: (() => void) | null = null;

  /** listens to both lanes after their faders (the parade's lights follow the music: `energy`) */
  private an: AnalyserNode | null = null;
  private bins: Uint8Array<ArrayBuffer> | null = null;

  constructor() {
    this.ctx = typeof window === 'undefined' ? null : unlockAudio();
    const c = this.ctx;
    if (c) {
      try {
        this.an = c.createAnalyser();
        this.an.fftSize = 256;
        this.an.smoothingTimeConstant = 0.55;
        this.bins = new Uint8Array(this.an.frequencyBinCount);
        // a silent pull to the destination, so every browser keeps the analyser running
        const mute = c.createGain();
        mute.gain.value = 0;
        this.an.connect(mute).connect(c.destination);
      } catch {
        this.an = null;
      }
    }
    for (let i = 0; i < 2; i++) this.lanes.push(this.lane());
  }

  /**
   * how hard the music is hitting now, 0…1 (the low end: kick and bass). 0 when nothing can be heard by the graph
   * (a song without CORS plays on a plain element) — the caller keeps its own steady pulse then.
   */
  energy(): number {
    if (!this.an || !this.bins || this.dead) return 0;
    this.an.getByteFrequencyData(this.bins);
    let s = 0;
    for (let i = 1; i <= 6; i++) s += this.bins[i];
    return s / (6 * 255);
  }

  private lane(): Lane {
    const el = makeEl(true);
    let gain: GainNode | null = null;
    let hp: BiquadFilterNode | null = null;
    const c = this.ctx;
    if (c) {
      try {
        gain = c.createGain();
        gain.gain.value = 0;
        hp = c.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 10;
        hp.Q.value = 0.7;
        c.createMediaElementSource(el).connect(hp).connect(gain).connect(showBus(c));
        if (this.an) gain.connect(this.an);
      } catch {
        gain = null;
        hp = null;
      }
    }
    const l: Lane = { el, gain, hp, plain: null, using: el, url: '', level: 0, timer: null };
    el.addEventListener('ended', () => this.ended(l));
    el.addEventListener('error', () => this.failed(l));
    return l;
  }

  private ended(l: Lane) {
    if (!this.dead && this.lanes[this.on] === l) this.onEnd?.();
  }

  /** the graph could not hear the song (no CORS): the plain element plays it */
  private failed(l: Lane) {
    if (this.dead || !l.url || l.using !== l.el || !l.el.getAttribute('src')) return;
    const at = l.el.currentTime || 0;
    const p = (l.plain ??= (() => {
      const a = makeEl(false);
      a.addEventListener('ended', () => this.ended(l));
      return a;
    })());
    l.using = p;
    p.src = l.url;
    p.volume = Math.min(1, l.level);
    try {
      p.currentTime = at;
    } catch {
      /* set once it can seek */
    }
    void p.play().catch(() => undefined);
  }

  /** call inside the tap that starts the show: both lanes (and the plain fall-backs) may sound later on */
  prime() {
    unlockAudio();
    for (const l of this.lanes) {
      for (const a of [l.el, (l.plain ??= (() => {
        const p = makeEl(false);
        p.addEventListener('ended', () => this.ended(l));
        return p;
      })())]) {
        if (a.getAttribute('src')) continue;
        try {
          a.src = silentSrc();
          void a.play().then(() => a.getAttribute('src') === silentSrc() && a.pause(), () => undefined);
        } catch {
          /* a later tap may still start it */
        }
      }
    }
  }

  private ramp(l: Lane, to: number, s: number) {
    l.level = to;
    if (l.timer) clearInterval(l.timer);
    l.timer = null;
    if (l.using === l.el && l.gain && this.ctx) {
      const g = l.gain.gain;
      const t = this.ctx.currentTime;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      if (s > 0) g.linearRampToValueAtTime(to, t + s);
      else g.setValueAtTime(to, t);
      return;
    }
    const a = l.using;
    const from = a.volume;
    if (s <= 0) return void (a.volume = Math.max(0, Math.min(1, to)));
    const steps = Math.max(1, Math.round(s * 20));
    let k = 0;
    l.timer = setInterval(() => {
      k++;
      a.volume = Math.max(0, Math.min(1, from + (to - from) * (k / steps)));
      if (k >= steps && l.timer) {
        clearInterval(l.timer);
        l.timer = null;
      }
    }, 50);
  }

  private sweep(l: Lane, to: number, s: number) {
    if (!l.hp || !this.ctx) return;
    const f = l.hp.frequency;
    const t = this.ctx.currentTime;
    f.cancelScheduledValues(t);
    f.setValueAtTime(Math.max(10, f.value), t);
    if (s > 0) f.exponentialRampToValueAtTime(Math.max(10, to), t + s);
    else f.setValueAtTime(to, t);
  }

  private start(l: Lane, url: string, at: number, level: number, fade: number) {
    l.url = url;
    l.using = l.el;
    l.plain?.pause();
    this.sweep(l, 10, 0);
    if (l.gain) l.gain.gain.value = 0;
    l.level = 0;
    l.el.volume = l.gain ? 1 : 0;
    l.el.src = url;
    const seek = () => {
      try {
        if (at > 0) l.el.currentTime = at;
      } catch {
        /* the song starts from its top */
      }
    };
    if (l.el.readyState >= 1) seek();
    else l.el.addEventListener('loadedmetadata', seek, { once: true });
    void l.el.play().catch(() => undefined);
    this.ramp(l, level, fade);
  }

  /** play `url` from `at` seconds right away (the other lane stops) */
  play(url: string, o: { at?: number; level?: number; fade?: number } = {}) {
    if (this.dead) return;
    const other = this.lanes[1 - this.on];
    this.halt(other);
    this.start(this.lanes[this.on], url, o.at ?? 0, o.level ?? 1, o.fade ?? 0.25);
  }

  /** the DJ cross: `url` comes up over `fade` seconds while the sounding song sinks with its lows swept away */
  cross(url: string, o: { at?: number; level?: number; fade?: number } = {}) {
    if (this.dead) return;
    const fade = o.fade ?? 8;
    const out = this.lanes[this.on];
    this.on = 1 - this.on;
    const inc = this.lanes[this.on];
    this.start(inc, url, o.at ?? 0, o.level ?? 1, fade);
    this.ramp(out, 0, fade);
    this.sweep(out, 1400, fade);
    const u = out.url;
    setTimeout(() => {
      if (out.url === u && this.lanes[this.on] !== out) this.halt(out);
    }, fade * 1000 + 120);
  }

  private halt(l: Lane) {
    if (l.timer) clearInterval(l.timer);
    l.timer = null;
    l.url = '';
    l.level = 0;
    if (l.gain) l.gain.gain.value = 0;
    l.el.pause();
    l.plain?.pause();
  }

  /** the sounding song's loudness (0…1) over `s` seconds (島めぐり: the distance to the island) */
  level(to: number, s = 0.15) {
    const l = this.lanes[this.on];
    if (Math.abs(l.level - to) > 0.004) this.ramp(l, to, s);
  }

  get url(): string {
    return this.lanes[this.on].url;
  }
  get time(): number {
    return this.lanes[this.on].using.currentTime || 0;
  }
  get duration(): number | null {
    const d = this.lanes[this.on].using.duration;
    return Number.isFinite(d) && d > 0 ? d : null;
  }
  get paused(): boolean {
    return this.lanes[this.on].using.paused;
  }
  /** a song the browser held back (no tap yet) */
  resume() {
    const a = this.lanes[this.on].using;
    if (a.paused && this.lanes[this.on].url) void a.play().catch(() => undefined);
  }

  /** fade everything out and let the elements go */
  stop(fade = 0.6) {
    if (this.dead) return;
    this.dead = true;
    for (const l of this.lanes) this.ramp(l, 0, fade);
    setTimeout(() => {
      for (const l of this.lanes) {
        this.halt(l);
        for (const a of [l.el, l.plain]) {
          if (!a) continue;
          a.removeAttribute('src');
          try {
            a.load();
          } catch {
            /* gone */
          }
        }
        try {
          l.gain?.disconnect();
        } catch {
          /* already */
        }
      }
    }, fade * 1000 + 80);
  }
}
