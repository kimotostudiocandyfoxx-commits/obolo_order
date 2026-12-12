'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RpgCutIn } from '@/components/talk/RpgCutIn';
import { CrystalBubble, FONT_HREF, RuneText } from '@/components/talk/RuneText';
import { audioCtx, masterBus, unlockAudio } from '@/lib/onboarding/audio';
import { lineSeconds, melodyBus, melodyOf, playMelody, timbreOf, type Timbre } from '@/lib/talk/melody';
import type { PoseLevel } from '@/lib/talk/poseLevel';
import { isTalkMuted } from '@/lib/talk/talkSound';

/**
 * client 2026-12-12 — the chat style lab (synthetic people only): ordinary chat delivered absurdly majestically.
 * Each line: the speaker strikes a pose (L1 elegant / L2 dramatic / L3 special move with the RPG cut-in) and the
 * bubble types while the line sings as a little melody in the persona's instrument (lib/talk/melody).
 * In the real chat the level comes from the chat's own escalation (lib/talk/poseLevel ← chatFx fxPlan); here the
 * demo's levels are written out so every level shows.
 *
 * /lab/chat-style — tap ▶ to play with sound. ?t=12.3 freezes the frame at 12.3 s (the recording drives
 * window.__seek(t) and window.__renderAudio() renders the whole demo's sound offline as a WAV).
 */

type Cast = { id: string; pid: string; name: string; type: string; hue: number };
const CAST: Cast[] = [
  { id: 'p1', pid: 'p1-teen-girl__oracle', name: 'みお', type: 'oracle', hue: 45 },
  { id: 'p4', pid: 'p4-man-20s__battlemage', name: 'けんと', type: 'battlemage', hue: 350 },
  { id: 'p8', pid: 'p8-nb-20s__bard', name: 'るい', type: 'bard', hue: 275 },
  { id: 'p6', pid: 'p6-man-50s__archmage', name: 'ひろし', type: 'archmage', hue: 15 },
];
type Line = { who: string; text: string; level: PoseLevel; move?: string; bg?: string };
const SCRIPT: Line[] = [
  { who: 'p1', text: 'ねえ、今日のお昼なに食べた？', level: 1 },
  { who: 'p4', text: 'コンビニのおにぎり。', level: 1 },
  { who: 'p8', text: 'ツナマヨ？', level: 1 },
  { who: 'p4', text: '……シャケ！', level: 2, bg: 'bg-surprise-b' },
  { who: 'p1', text: 'しぶい！最高じゃん！', level: 2, bg: 'bg-celebrate' },
  { who: 'p6', text: 'わしは、カップ麺を三分待てずに食べた。', level: 1 },
  { who: 'p8', text: 'それ、ただの固い麺じゃん（笑）', level: 2, bg: 'bg-laugh' },
  { who: 'p1', text: 'でも、みんなでしゃべるの大好き。', level: 2, bg: 'bg-love' },
  { who: 'p6', text: '月の魔法で、テスト範囲を覚えるのじゃ。', level: 2, bg: 'bg-magic' },
  { who: 'p4', text: 'あした、テストあるの忘れてた！！！', level: 3, move: '秘奥義・忘却ノ審判', bg: 'bg-surprise' },
];
const MS_PER_CHAR = 60;
const CUT = 1.7; // the cut-in before an L3 line
const HOLD = 1.1; // the pause after a line

type Beat = { line: Line; cast: Cast; t0: number; textAt: number; end: number; timbre: Timbre };
function timeline(): { beats: Beat[]; total: number } {
  let t = 0.6;
  const beats = SCRIPT.map((line) => {
    const cast = CAST.find((c) => c.id === line.who)!;
    const t0 = t;
    const textAt = t0 + (line.level === 3 ? CUT : 0.35);
    const end = textAt + lineSeconds(line.text, MS_PER_CHAR) + HOLD;
    t = end;
    return { line, cast, t0, textAt, end, timbre: timbreOf(cast.type, cast.id) };
  });
  return { beats, total: t + 0.6 };
}

const pose = (c: Cast, lv: PoseLevel) => `/lab/chatstyle/${c.id}-l${lv}.webp`;
const stand = (c: Cast) => `/ac/personas/${c.id}-stand.webp`;

/** the whole demo's sound, rendered offline (for the recording) → a 16-bit WAV as base64 */
async function renderWav(): Promise<string> {
  const { beats, total } = timeline();
  const rate = 44100;
  const c = new OfflineAudioContext(2, Math.ceil(total * rate) + rate, rate);
  const bus = melodyBus(c, c.destination, 1.6);
  for (const b of beats) playMelody(c, bus, melodyOf(b.line.text, b.cast.id, MS_PER_CHAR), b.timbre, b.textAt);
  const buf = await c.startRendering();
  const n = buf.length;
  const data = new DataView(new ArrayBuffer(44 + n * 4));
  const w = (o: number, s: string) => [...s].forEach((ch, i) => data.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF');
  data.setUint32(4, 36 + n * 4, true);
  w(8, 'WAVEfmt ');
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 2, true);
  data.setUint32(24, rate, true);
  data.setUint32(28, rate * 4, true);
  data.setUint16(32, 4, true);
  data.setUint16(34, 16, true);
  w(36, 'data');
  data.setUint32(40, n * 4, true);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  for (let i = 0; i < n; i++) {
    data.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 0x7fff, true);
    data.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 0x7fff, true);
  }
  let s = '';
  const bytes = new Uint8Array(data.buffer);
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export default function ChatStyleLab() {
  const { beats, total } = useMemo(timeline, []);
  const [t, setT] = useState(() => {
    if (typeof window === 'undefined') return 0;
    const q = new URLSearchParams(window.location.search).get('t');
    return q ? Number(q) : 0;
  });
  const [playing, setPlaying] = useState(false);
  const [reduced, setReduced] = useState(false);
  useEffect(() => setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches), []);
  const raf = useRef(0);

  useEffect(() => {
    const w = window as unknown as { __seek?: (x: number) => void; __renderAudio?: () => Promise<string>; __total?: number };
    w.__seek = (x: number) => setT(x);
    w.__renderAudio = renderWav;
    w.__total = total;
  }, [total]);

  const play = useCallback(() => {
    const c = unlockAudio() ?? audioCtx();
    const start = performance.now();
    if (c && !isTalkMuted()) {
      const bus = melodyBus(c, masterBus(c));
      const at = c.currentTime + 0.05;
      for (const b of beats) playMelody(c, bus, melodyOf(b.line.text, b.cast.id, MS_PER_CHAR), b.timbre, at + b.textAt);
    }
    setPlaying(true);
    const tick = () => {
      const x = (performance.now() - start) / 1000;
      setT(x);
      if (x < total) raf.current = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(tick);
  }, [beats, total]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const idx = Math.max(0, beats.findIndex((b) => t < b.end));
  const beat = beats[idx] ?? beats[beats.length - 1];
  const { line, cast } = beat;
  const inCut = line.level === 3 && t >= beat.t0 && t < beat.textAt + 0.15;
  const enter = Math.min(1, Math.max(0, (t - beat.t0) / 0.35));
  const others = CAST.filter((c) => c.id !== cast.id);
  const bob = (i: number) => Math.sin(t * 1.3 + i * 1.7) * 6;

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black">
      <link rel="stylesheet" href={FONT_HREF} precedence="default" />
      {/* every picture loaded up front, so a jump in time (the recording) never shows a half-loaded frame */}
      <div className="hidden" aria-hidden>
        {CAST.flatMap((c) => [1, 2, 3].map((lv) => <link key={`${c.id}${lv}`} rel="preload" as="image" href={pose(c, lv as PoseLevel)} />))}
        {SCRIPT.filter((l) => l.bg).map((l) => <link key={l.bg} rel="preload" as="image" href={`/lab/chatstyle/mood/${l.bg}.webp`} />)}
      </div>
      <div className="relative h-full max-h-[932px] w-full max-w-[430px] overflow-hidden" style={{ aspectRatio: '430 / 932' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/talk/bg-moon-plaza.webp" alt="" className="absolute inset-0 h-full w-full object-cover" />
        {/* the mood backdrop of a lively line (AC: divine / mystical, people-free) */}
        {line.bg && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`bg${idx}`}
            src={`/lab/chatstyle/mood/${line.bg}.webp`}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            style={{ opacity: Math.min(enter, Math.max(0, Math.min(1, (beat.end - t) / 0.4))), transform: `scale(${1.06 - 0.06 * Math.min(1, (t - beat.t0) / 4)})` }}
          />
        )}
        <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.45), transparent 40%)' }} />

        {/* the others float in the sky, small */}
        {others.map((c, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={c.id}
            src={stand(c)}
            alt={c.name}
            className="absolute h-[17%] select-none"
            style={{ left: `${[8, 64, 36][i]}%`, top: `${[24, 20, 33][i]}%`, transform: `translateY(${bob(i)}px)`, filter: 'drop-shadow(0 0 10px rgba(190,200,255,0.55)) brightness(0.92)', opacity: 0.92 }}
          />
        ))}

        {/* the speaker lands in the middle and strikes the pose */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={`${idx}`}
          src={pose(cast, line.level)}
          onError={(e) => ((e.target as HTMLImageElement).src = stand(cast))}
          alt={cast.name}
          className="absolute bottom-[3%] left-1/2 h-[62%] max-w-none select-none"
          style={{
            transform: `translateX(-50%) translateY(${(1 - enter) * 24}px) scale(${0.94 + 0.06 * enter + (line.level === 2 ? 0.02 * Math.sin(t * 6) : 0)})`,
            opacity: enter,
            filter: `drop-shadow(0 0 ${line.level === 1 ? 12 : 22}px hsl(${cast.hue} 85% 65% / 0.75))`,
          }}
        />
        {/* a glow pool at the feet */}
        <div className="absolute bottom-[1%] left-1/2 h-[6%] w-[60%] -translate-x-1/2 rounded-[50%]" style={{ background: `radial-gradient(closest-side, hsl(${cast.hue} 90% 70% / ${0.55 * enter}), transparent)` }} />

        {/* the bubble: crystal glass, the line written in glowing ink in step with its melody */}
        {t >= beat.textAt && (
          <div className="absolute inset-x-5 top-[9%]">
            <CrystalBubble name={cast.name} hue={cast.hue} level={line.level}>
              <RuneText text={line.text} ms={(t - beat.textAt) * 1000} msPerChar={MS_PER_CHAR} hue={cast.hue} level={line.level} still={reduced} />
            </CrystalBubble>
          </div>
        )}

        {inCut && <RpgCutIn p={(t - beat.t0) / (CUT + 0.15)} pose={pose(cast, 3)} name={cast.name} shout={line.move ?? ''} hue={cast.hue} />}

        {!playing && t === 0 && (
          <button type="button" onClick={play} className="absolute inset-x-0 bottom-[38%] mx-auto w-fit rounded-full border border-[#f5d27a] bg-black/70 px-6 py-3 text-[15px] font-bold text-[#f5d27a]">
            ▶ 再生（音あり）
          </button>
        )}
      </div>
    </div>
  );
}
