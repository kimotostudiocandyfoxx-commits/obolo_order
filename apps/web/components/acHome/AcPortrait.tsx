'use client';

import { useEffect, useState } from 'react';
import type { AcPortraitForm, AcStage } from '@/lib/acHome/stages';
import { constellationOf, type StarLine } from '@/lib/acHome/constellation';
import { AcItem } from './AcItem';
import type { AcMember } from './AcHomeScene';

/**
 * The special member in the planet's own portrait form (client 2026-12-11): the Moon — a crystal stained-glass window;
 * Jupiter — a constellation drawn from their outline; any other planet until its own form — a glowing framed portrait.
 * A new form is one more case here and its name in AcPortraitForm (lib/acHome/stages.ts).
 */
export function AcPortrait({
  form,
  box,
  W,
  H,
  member: m,
  item,
  onOpen,
}: {
  form: AcPortraitForm;
  box: AcStage['portraitBox'];
  W: number;
  H: number;
  member: AcMember;
  item: AcStage['item'];
  onOpen: () => void;
}) {
  const src = m.persona?.stand.src ?? m.fallback ?? null;
  if (!src) return null;
  const left = box.x * W;
  const top = box.y * H;
  const w = box.w * W;
  const h = box.h * H;
  return (
    <>
    <button
      type="button"
      aria-label={m.name}
      onClick={onOpen}
      className="absolute"
      style={{ left, top, width: w, height: h, zIndex: 2 }}
      data-testid="ac-portrait"
      data-form={form}
    >
      {form === 'stained' ? <Stained src={src} w={w} /> : form === 'constellation' ? <Stars src={src} w={w} h={h} /> : <Framed src={src} />}
      {form !== 'constellation' && m.persona && <AcItem glyph={item.glyph} glow={item.glow} size={Math.max(18, h * 0.12)} style={{ right: -h * 0.02, top: h * 0.02 }} />}
    </button>
    {/* the name over everything (the floor's figures may stand in front of the portrait): just inside its top */}
    <span
      className="pointer-events-none absolute flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-[rgba(10,14,44,.62)] px-2 py-[3px] text-[12px] font-bold text-[#f4f1ff] backdrop-blur-[4px]"
      style={{ left: left + w / 2, top: top + (form === 'stained' ? h * 0.06 : 0), zIndex: 62 }}
      data-testid="ac-name"
    >
      <i className="h-[7px] w-[7px] rounded-full" style={{ background: m.dot ?? '#f0d796' }} />
      {m.name}
    </span>
    </>
  );
}

/** the Moon: their bust in an arched window of crystal glass — leading lines over it, the glass's colours, a glow behind */
function Stained({ src, w }: { src: string; w: number }) {
  const arch = `${w / 2}px ${w / 2}px 6px 6px / ${w * 0.55}px ${w * 0.55}px 6px 6px`;
  return (
    <span className="absolute inset-0 block" style={{ borderRadius: arch, boxShadow: '0 0 28px rgba(170,190,255,.55), inset 0 0 0 3px rgba(240,215,150,.85), inset 0 0 0 6px rgba(30,24,60,.8)' }}>
      <span className="absolute inset-[6px] block overflow-hidden" style={{ borderRadius: arch, background: 'linear-gradient(180deg,#2a3a8c,#5b3d8f 55%,#1c6a8a)' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" draggable={false} className="absolute left-1/2 top-[4%] h-[175%] max-w-none -translate-x-1/2" style={{ filter: 'saturate(1.5) contrast(1.15) brightness(1.08)', opacity: 0.92 }} />
        {/* the glass's colours in panes and the lead between them */}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          <defs>
            <pattern id="ac-lead" width="22" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(12)">
              <path d="M0 0l11 7 11-7M11 7v11M0 18l11-4 11 4" fill="none" stroke="rgba(28,22,48,.75)" strokeWidth="1.1" />
            </pattern>
            <linearGradient id="ac-glass" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#7fb0ff" stopOpacity=".28" />
              <stop offset=".5" stopColor="#d9a7ff" stopOpacity=".18" />
              <stop offset="1" stopColor="#ffd98a" stopOpacity=".3" />
            </linearGradient>
          </defs>
          <rect width="100" height="100" fill="url(#ac-glass)" style={{ mixBlendMode: 'overlay' }} />
          <rect width="100" height="100" fill="url(#ac-lead)" />
        </svg>
        <span className="absolute inset-0 block" style={{ background: 'radial-gradient(ellipse at 50% 20%, rgba(255,255,255,.28), transparent 60%)' }} />
      </span>
    </span>
  );
}

/** Jupiter: their outline as stars joined by faint lines, their picture a ghost behind */
function Stars({ src, w, h }: { src: string; w: number; h: number }) {
  const [lines, setLines] = useState<StarLine | null>(null);
  useEffect(() => {
    let live = true;
    void constellationOf(src).then((l) => live && setLines(l));
    return () => {
      live = false;
    };
  }, [src]);
  // the figure contained in the box, at the bottom
  const aspect = lines?.aspect ?? 0.6;
  const fh = Math.min(h, w / aspect);
  const fw = fh * aspect;
  const ox = (w - fw) / 2;
  const oy = h - fh;
  const pts = (lines?.points ?? []).map(([x, y]) => [ox + x * fw, oy + y * fh] as const);
  return (
    <span className="absolute inset-0 block">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" draggable={false} className="absolute" style={{ left: ox, top: oy, width: fw, height: fh, opacity: 0.26, filter: 'grayscale(1) brightness(2) blur(0.6px)', mixBlendMode: 'screen' }} />
      <svg width={w} height={h} className="absolute inset-0 overflow-visible">
        <polygon points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="rgba(230,238,255,.8)" strokeWidth={1.3} style={{ filter: 'drop-shadow(0 0 3px #bcd2ff)' }} />
        {pts.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i % 4 === 0 ? 3.4 : 2.2} fill="#fff" className="ac-twinkle" style={{ filter: 'drop-shadow(0 0 4px #cfe0ff)', animationDelay: `${-(i % 7) * 0.4}s` }} />
        ))}
      </svg>
    </span>
  );
}

/** any other planet for now: a glowing oval portrait (their bust) */
function Framed({ src }: { src: string }) {
  return (
    <span className="absolute inset-0 block overflow-hidden rounded-[50%]" style={{ boxShadow: '0 0 26px rgba(255,225,160,.55), inset 0 0 0 3px rgba(240,215,150,.9)' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" draggable={false} className="absolute left-1/2 top-[6%] h-[170%] max-w-none -translate-x-1/2" />
    </span>
  );
}
