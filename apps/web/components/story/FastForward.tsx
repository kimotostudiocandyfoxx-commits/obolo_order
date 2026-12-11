'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { audioCtx, masterBus } from '@/lib/onboarding/audio';
import { stillUrl } from '@/lib/onboarding/media';
import { fastTimeline, type FastCut, type FastPlanet } from '@/lib/onboarding/fast';
import { setObjectArt, setObjectBox, type SetKind } from '@/lib/planetTemplate/homeSet';

/** a cut's picture: the app's own art by its path, or a story still */
const cutSrc = (image: string) => (image.startsWith('/') ? image : stillUrl(image));
const SET_KINDS: readonly SetKind[] = ['ride', 'mine', 'seat'];

/**
 * client 2026-12-11 (「最新の作ったやつに」): the cut's newest home on top of its clean plate — the stage set's seat, vehicle
 * and own place put back where the home itself puts them (lib/planetTemplate/homeSet), or the resident's own figure
 */
function CutLayers({ cut }: { cut: FastCut }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const on = () => setBox({ w: window.innerWidth, h: window.innerHeight });
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  if (!box) return null;
  return (
    <>
      {cut.set &&
        SET_KINDS.map((k) => {
          const b = setObjectBox(cut.set!, 'p', k, box.w, box.h);
          // eslint-disable-next-line @next/next/no-img-element
          return <img key={k} src={setObjectArt(cut.set!, 'p', k)} alt="" className="pointer-events-none absolute" style={{ left: b.l, top: b.t, width: b.w, height: b.h, objectFit: 'contain', objectPosition: 'bottom' }} />;
        })}
      {cut.fig && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={cut.fig} alt="" className="pointer-events-none absolute bottom-[14%] left-1/2 h-[46%] -translate-x-1/2 object-contain [filter:drop-shadow(0_6px_14px_rgba(0,0,0,.55))]" />
      )}
    </>
  );
}

/**
 * M-FAST-S002 (M-R460; script wip/P05m/c01.md): the fast-forward through Pluto, Neptune and Uranus. Plays by itself —
 * no taps, no skip — like a video tape on fast-forward: scan lines and a rolling noise band, the ×N mark in the top
 * right (×2 → ×64), KIMORIN's 「〇〇、はい！」 over each cut and a character's line cut off behind it. From Neptune the
 * colours split; on Uranus the picture smears sideways and a big ▶▶ sits in the middle. A tape whirr grows planet by
 * planet. `muted`: the story's 音を消す. Calls onDone once the last cut is through.
 */
export function FastForward({ onDone, muted = false }: { onDone: () => void; muted?: boolean }) {
  const line = useMemo(() => fastTimeline(), []);
  const [k, setK] = useState(0);
  const done = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  // reduced motion: the same order and words, the effects calm (no shake, no smear)
  const [calm, setCalm] = useState(false);
  useEffect(() => setCalm(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false), []);

  // the cuts, one after another on their own clock (a hidden tab keeps its place: timers wait while hidden)
  useEffect(() => {
    if (k >= line.length) {
      if (!done.current) {
        done.current = true;
        onDoneRef.current();
      }
      return;
    }
    const t = setTimeout(() => setK((n) => n + 1), line[k].s * 1000);
    return () => clearTimeout(t);
  }, [k, line]);

  // the next pictures are fetched ahead (a fast cut must not flash black)
  useEffect(() => {
    for (const c of line.slice(k + 1, k + 6)) {
      const img = new Image();
      img.src = cutSrc(c.cut.image);
    }
  }, [k, line]);

  const planet: FastPlanet = line[Math.min(k, line.length - 1)]?.planet ?? 'pluto';
  useTapeWhirr(planet, muted || k >= line.length);

  const now = line[Math.min(k, line.length - 1)];
  if (!now) return null;
  const level = planet === 'pluto' ? 0 : planet === 'neptune' ? 1 : 2;
  return (
    <div className="fixed inset-0 z-40 overflow-hidden bg-black select-none" aria-live="off" data-testid="fast-forward">
      {/* the picture (from Neptune the colours split; on Uranus it smears sideways) */}
      <div
        key={k}
        className="absolute inset-0 bg-cover bg-center"
        style={{
          backgroundImage: `url(${cutSrc(now.cut.image)})`,
          filter: level >= 1 ? `saturate(1.25) contrast(1.08)` : 'contrast(1.05)',
          transform: !calm && level === 2 ? `translateX(${(k % 2 ? -1 : 1) * 2.5}%) scaleX(1.06)` : undefined,
        }}
      />
      {level >= 1 && (
        <>
          <div
            className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-40 mix-blend-screen"
            style={{ backgroundImage: `url(${cutSrc(now.cut.image)})`, transform: `translateX(${level === 2 ? 9 : 5}px)`, filter: 'sepia(1) hue-rotate(-50deg) saturate(4)' }}
          />
          <div
            className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-35 mix-blend-screen"
            style={{ backgroundImage: `url(${cutSrc(now.cut.image)})`, transform: `translateX(-${level === 2 ? 9 : 5}px)`, filter: 'sepia(1) hue-rotate(150deg) saturate(4)' }}
          />
        </>
      )}
      <div key={`l${k}`} className="pointer-events-none absolute inset-0">
        <CutLayers cut={now.cut} />
      </div>
      {level === 2 && !calm && <div className="pointer-events-none absolute inset-0" style={{ backdropFilter: 'blur(1.5px)' }} />}
      {/* scan lines and the rolling noise band of a tape on fast-forward */}
      <div
        className="pointer-events-none absolute inset-0 opacity-50"
        style={{ backgroundImage: 'repeating-linear-gradient(0deg, rgba(0,0,0,.45) 0 1px, transparent 1px 3px)' }}
      />
      {!calm && <div className="ff-band pointer-events-none absolute inset-x-0 h-[14%]" style={{ animationDuration: `${[1.6, 0.9, 0.5][level]}s` }} />}
      <div className="pointer-events-none absolute inset-0" style={{ boxShadow: 'inset 0 0 120px rgba(0,0,0,.85)' }} />

      {/* the ×N mark */}
      <div className="absolute right-4 top-[max(16px,env(safe-area-inset-top))] font-mono text-[22px] font-bold tracking-wider text-white [text-shadow:0_0_6px_rgba(0,0,0,.9),2px_0_0_rgba(255,40,80,.6),-2px_0_0_rgba(40,200,255,.6)]">
        ▶▶ ×{now.badge}
      </div>
      {level === 2 && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-[120px] font-black text-white/80 [text-shadow:0_0_24px_rgba(0,0,0,.8)]">▶▶</div>
      )}

      {/* a character's line, cut off behind KIMORIN */}
      {now.cut.clip && (
        <div className="absolute inset-x-6 top-[30%] text-center text-[15px] text-white/85 [text-shadow:0_1px_4px_#000]">
          {now.cut.clip.who}「{now.cut.clip.text}—」
        </div>
      )}
      {/* KIMORIN's 「〇〇、はい！」 */}
      <div className="absolute inset-x-4 bottom-[max(56px,calc(env(safe-area-inset-bottom)+40px))] text-center">
        <div className="mb-1 text-[12px] tracking-[0.3em] text-white/70 [text-shadow:0_1px_3px_#000]">KIMORIN</div>
        <div className="text-[28px] font-bold leading-tight text-white [text-shadow:0_2px_8px_rgba(0,0,0,.9)]">{now.cut.name}、はい！</div>
      </div>
      <style>{`
        .ff-band { background: linear-gradient(180deg, transparent, rgba(255,255,255,.18) 30%, rgba(255,255,255,.08) 60%, transparent);
          animation-name: ff-roll; animation-timing-function: linear; animation-iteration-count: infinite; top: -14%; }
        @keyframes ff-roll { from { transform: translateY(0); } to { transform: translateY(820%); } }
      `}</style>
    </div>
  );
}

/** a tape whirr (filtered noise) that grows louder and higher planet by planet; silent when muted */
function useTapeWhirr(planet: FastPlanet, off: boolean) {
  const nodes = useRef<{ src: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode } | null>(null);
  useEffect(() => {
    const c = audioCtx();
    if (!c) return;
    const len = c.sampleRate * 2;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 6;
    const gain = c.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(masterBus(c));
    src.start();
    nodes.current = { src, filter, gain };
    return () => {
      try {
        gain.gain.setTargetAtTime(0, c.currentTime, 0.05);
        src.stop(c.currentTime + 0.3);
      } catch {
        /* already stopped */
      }
      nodes.current = null;
    };
  }, []);
  useEffect(() => {
    const n = nodes.current;
    const c = audioCtx();
    if (!n || !c) return;
    const lvl = planet === 'pluto' ? 0 : planet === 'neptune' ? 1 : 2;
    n.filter.frequency.setTargetAtTime([900, 1500, 2400][lvl], c.currentTime, 0.2);
    n.gain.gain.setTargetAtTime(off ? 0 : [0.05, 0.09, 0.14][lvl], c.currentTime, 0.2);
  }, [planet, off]);
}
