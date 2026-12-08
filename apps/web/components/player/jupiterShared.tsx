'use client';

import type { CSSProperties, Ref } from 'react';
import { audioCtx, unlockAudio } from '@/lib/onboarding/audio';
import { showBus } from '@/lib/player/showBus';
import { synthBeat } from '@/lib/player/cypher/beats';
import { downbeatOf, loopOf } from '@/lib/player/cypher/modes';
import { galleryPic } from '@/lib/player/galleryPlace';
import type { JupiterBeat } from '@/lib/player/jupiter/show';
import type { Shades } from '@/lib/player/jupiter/shades';
import { artTitleOf } from '@/lib/planetTemplate/jupiter';
import type { FigureWings, HomeWork } from '@obolo/shared';
import { AnimeCutIn } from './stage';

/** shared by Jupiter's 森の旅 (JupiterShow) and パーティー (JupiterParty) */

export interface ShowArt {
  /** the maker */
  id: string;
  name: string;
  /** the maker's close-up for the cut-in (their chibi; else their figure / face) */
  face: string | null;
  /** the maker's own Jupiter butterfly figure (null: the generic butterfly) */
  figure?: string | null;
  /** where the figure's wings meet its body (measured when it was painted; the home cuts its wings the same way) */
  wings?: FigureWings | null;
  work: HomeWork;
}

export const SHOW_ASSET = '/planets/jupiter/show';
export const FRAME_PIC = `${SHOW_ASSET}/frame.webp`;

/** the beat on the shared audio clock: the intro once, then its loop, into the app's master limiter; it dips under a voice */
export class ShowBeat {
  private src: AudioBufferSourceNode | null = null;
  private out: GainNode | null = null;
  private level = 1;
  buf: AudioBuffer | null = null;
  /** audio time of bar 0 (the first bar after the intro) */
  t0 = 0;
  constructor(private beat: JupiterBeat) {}
  async prepare(): Promise<boolean> {
    const c = audioCtx();
    if (!c) return false;
    const b = this.beat.mode.beat;
    if (b.src) {
      try {
        const r = await fetch(b.src);
        if (r.ok) this.buf = await c.decodeAudioData(await r.arrayBuffer());
      } catch {
        // the placeholder below
      }
    }
    if (!this.buf) {
      const [l, r] = synthBeat(this.beat.mode, c.sampleRate);
      const buf = c.createBuffer(2, l.length, c.sampleRate);
      buf.copyToChannel(new Float32Array(l), 0);
      buf.copyToChannel(new Float32Array(r), 1);
      this.buf = buf;
    }
    return true;
  }
  start(): number {
    const c = unlockAudio();
    if (!c || !this.buf) return 0;
    this.stop();
    const b = this.beat.mode.beat;
    const out = c.createGain();
    this.level = Math.pow(10, b.gainDb / 20) * 0.8;
    out.gain.value = this.level;
    out.connect(showBus(c));
    const s = c.createBufferSource();
    s.buffer = this.buf;
    const lp = loopOf(b);
    s.loop = true;
    s.loopStart = lp.from;
    s.loopEnd = Math.min(lp.to, this.buf.duration);
    s.connect(out);
    const at = c.currentTime + 0.12;
    s.start(at);
    this.src = s;
    this.out = out;
    this.t0 = at + downbeatOf(b);
    return this.t0;
  }
  /** a small smooth dip (dB) from `from` to `to` (audio times) — the voice sits on top */
  duck(from: number, to: number, db = -4) {
    const c = audioCtx();
    if (!c || !this.out) return;
    const g = this.out.gain;
    const low = this.level * Math.pow(10, db / 20);
    g.setTargetAtTime(low, Math.max(c.currentTime, from - 0.12), 0.08);
    g.setTargetAtTime(this.level, Math.max(c.currentTime, to), 0.3);
  }
  fade(sec = 0.6) {
    const c = audioCtx();
    if (!c || !this.out) return;
    this.out.gain.cancelScheduledValues(c.currentTime);
    this.out.gain.setTargetAtTime(0, c.currentTime, sec / 3);
  }
  stop() {
    try {
      this.src?.stop();
    } catch {
      /* already stopped */
    }
    this.src?.disconnect();
    this.out?.disconnect();
    this.src = null;
    this.out = null;
  }
}

/** party sunglasses drawn over a chibi picture at its measured eye line (lib: shades) */
export function Sunglasses({ s, colour = '#ffd36b' }: { s: Shades; colour?: string }) {
  const w = `${s.w * 100}%`;
  return (
    <svg
      viewBox="0 0 100 34"
      aria-hidden
      style={{ position: 'absolute', left: `${(s.cx - s.w / 2) * 100}%`, top: `${s.y * 100}%`, width: w, transform: 'translateY(-50%)', overflow: 'visible', pointerEvents: 'none' }}
    >
      <defs>
        <linearGradient id="jsLens" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3a2a5a" />
          <stop offset=".55" stopColor="#0d0b14" />
          <stop offset="1" stopColor="#24183a" />
        </linearGradient>
      </defs>
      <path d="M43 9 Q50 4 57 9" stroke={colour} strokeWidth="4" fill="none" strokeLinecap="round" />
      <rect x="1" y="3" width="43" height="26" rx="11" fill="url(#jsLens)" stroke={colour} strokeWidth="3.5" />
      <rect x="56" y="3" width="43" height="26" rx="11" fill="url(#jsLens)" stroke={colour} strokeWidth="3.5" />
      <path d="M8 10 L18 10" stroke="rgba(255,255,255,.75)" strokeWidth="3" strokeLinecap="round" />
      <path d="M63 10 L73 10" stroke="rgba(255,255,255,.75)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** the reveal: the artwork bursts out in a gold frame with light rays, the maker's cut-in under it */
export function ArtReveal({
  art,
  k,
  out,
  wide,
  colour,
  zoom,
  wordsRef,
  frameStyle,
}: {
  art: ShowArt;
  k: number;
  out: boolean;
  wide: boolean;
  colour: string;
  zoom: number;
  wordsRef: Ref<HTMLDivElement>;
  /** パーティー: the frame sits higher (the throne is below) */
  frameStyle?: CSSProperties;
}) {
  const pic = galleryPic('jupiter', art.work);
  if (!pic) return null;
  return (
    <div key={k} className={`${out ? 'jsReveal jsOut' : 'jsReveal'}${wide ? ' jsWide' : ''}`} style={{ zIndex: 4 }} data-testid="show-reveal">
      <div className="jsRays" style={{ ['--c' as string]: colour } as CSSProperties} aria-hidden />
      <div className="jsFrame" style={frameStyle}>
        <img className="jsArt" src={pic} alt={artTitleOf(art.work)} draggable={false} />
        <img className="jsGold" src={FRAME_PIC} alt="" draggable={false} onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />
      </div>
      <AnimeCutIn
        out={out}
        name={art.name}
        face={art.face}
        colour={colour}
        words={artTitleOf(art.work)}
        wordsKey={`${k}`}
        wordsRef={wordsRef}
        zoom={zoom}
        testId="show-cutin"
        style={wide ? { top: 'auto', bottom: 'calc(env(safe-area-inset-bottom) + 8vh)', left: 0, right: '46vw', zIndex: 5 } : { top: 'auto', bottom: 'calc(env(safe-area-inset-bottom) + 4vh)', left: 0, zIndex: 5 }}
      />
    </div>
  );
}

export const SHOW_CSS = `
body[data-race-cover] > *:not([data-testid=race]):not([data-testid=jupiter-show]):not([data-show-over]){visibility:hidden!important}
.jsReveal{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;background:radial-gradient(circle at 50% 42%,rgba(255,220,140,.28) 0%,rgba(20,10,0,.62) 70%);animation:jsFade .25s ease-out both}
.jsReveal.jsOut{animation:jsAway .36s ease-in both}
@keyframes jsFade{from{opacity:0}to{opacity:1}}
@keyframes jsAway{to{opacity:0}}
.jsRays{position:absolute;left:50%;top:42%;width:170vmax;height:170vmax;margin:-85vmax 0 0 -85vmax;border-radius:50%;
 background:repeating-conic-gradient(from 0deg,rgba(255,236,170,.34) 0deg 6deg,rgba(255,236,170,0) 6deg 18deg);
 -webkit-mask:radial-gradient(circle,#000 0%,#000 18%,transparent 60%);mask:radial-gradient(circle,#000 0%,#000 18%,transparent 60%);
 animation:jsSpin 14s linear infinite}
@keyframes jsSpin{to{transform:rotate(360deg)}}
.jsFrame{position:relative;width:min(74vw,52vh,520px);aspect-ratio:1;margin-top:-14vh;animation:jsBurst .5s cubic-bezier(.2,1.4,.35,1) both}
@keyframes jsBurst{0%{transform:scale(.2) rotate(-8deg);opacity:0}60%{opacity:1}100%{transform:none;opacity:1}}
.jsArt{position:absolute;left:18%;top:18%;width:65%;height:60%;object-fit:contain;background:#20140a;border-radius:4px}
.jsGold{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
/* sideways: the frame on the right, the cut-in band on the left */
.jsWide{justify-content:flex-end}
.jsWide .jsFrame{width:min(72vh,42vw,600px);margin:0 6vw 0 0}
.jsWide .jsRays{left:72%}
@media (prefers-reduced-motion: reduce){.jsRays{animation:none}.jsFrame{animation:jsFade .2s both}}
`;
