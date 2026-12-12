'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { AcForm, AcStage } from '@/lib/acHome/stages';
import { formBox, onScreen, WIDE_FORM_BOX, type AcCover } from '@/lib/acHome/layout';
import { constellationOf, type StarLine } from '@/lib/acHome/constellation';
import { fxOf, quadMatrix, type FxKind } from '@/lib/acHome/fx';
import type { AcMember } from './AcHomeScene';

/**
 * The special member in the planet's own portrait form (client 2026-12-11, design/style-ac/LAYOUT.md) — made by code from
 * their one persona picture, never painted per member (the client: no extra cost for this). Each form sits on the thing
 * painted for it on the stage:
 *   Moon crystal stained glass · Saturn the sky record's label · Jupiter a constellation · Mercury a reflection in the sea ·
 *   Mars the theater's big screen · Venus a figure of light over the clouds · Uranus the big balloon's emblem ·
 *   Pluto a page of the flying book (an engraving) · Neptune inside the giant bubble.
 * Sideways, where the painted place is off the screen (`at` null): a figure of light in the sky (WIDE_FORM_BOX).
 */
export function AcPortrait({
  stage,
  at,
  cover,
  W,
  H,
  member: m,
  onOpen,
}: {
  stage: AcStage;
  at: AcForm | null;
  cover: AcCover;
  W: number;
  H: number;
  member: AcMember;
  onOpen: () => void;
}) {
  const src = m.persona?.stand.src ?? m.fallback ?? null;
  if (!src) return null;
  let left: number;
  let top: number;
  let w: number;
  let h: number;
  if (at) {
    const b = formBox(at, stage.iw / stage.ih);
    const [x0, y0] = onScreen(cover, stage, [b.x, b.y]);
    const [x1, y1] = onScreen(cover, stage, [b.x + b.w, b.y + b.h]);
    [left, top, w, h] = [x0, y0, x1 - x0, y1 - y0];
  } else {
    [left, top, w, h] = [WIDE_FORM_BOX.x * W, WIDE_FORM_BOX.y * H, WIDE_FORM_BOX.w * W, WIDE_FORM_BOX.h * H];
  }
  const form = at?.form ?? 'light';
  let body: ReactNode;
  switch (form) {
    case 'stained': {
      const q = (at as Extract<AcForm, { form: 'stained' }> | null)?.quad;
      body = q ? <Lancet src={src} quad={q.map((p) => onScreen(cover, stage, p)).map(([x, y]) => [x - left, y - top] as const)} /> : <Stained src={src} w={w} h={h} />;
      break;
    }
    case 'label':
      body = <Label src={src} />;
      break;
    case 'constellation':
      body = <Stars src={src} w={w} h={h} />;
      break;
    case 'reflect':
      body = <Reflect src={src} />;
      break;
    case 'screen':
      body = <Screen src={src} quad={(at as Extract<AcForm, { form: 'screen' }>).quad.map((p) => onScreen(cover, stage, p)).map(([x, y]) => [x - left, y - top] as const)} />;
      break;
    case 'emblem':
      body = <Emblem src={src} />;
      break;
    case 'page':
      body = <Page src={src} w={w} h={h} />;
      break;
    case 'bubble':
      body = <Bubble src={src} />;
      break;
    default:
      body = <Light src={src} />;
  }
  // the name just above the form (inside its top for the tall ones)
  const inWindow = form === 'stained' && !!(at as Extract<AcForm, { form: 'stained' }> | null)?.quad;
  const nameTop = inWindow ? (W > H ? Math.max(4, top - 24) : top + h + 6) : form === 'stained' || form === 'light' || form === 'constellation' ? top + h * 0.04 : Math.max(H * 0.1, top - 22);
  return (
    <>
      <button type="button" aria-label={m.name} onClick={onOpen} className="absolute" style={{ left, top, width: w, height: h, zIndex: 2 }} data-testid="ac-portrait" data-form={form}>
        {body}
      </button>
      <span
        className="pointer-events-none absolute flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-[rgba(10,14,44,.62)] px-2 py-[3px] text-[12px] font-bold text-[#f4f1ff] backdrop-blur-[4px]"
        style={{ left: left + w / 2, top: nameTop, zIndex: 62 }}
        data-testid="ac-name"
      >
        <i className="h-[7px] w-[7px] rounded-full" style={{ background: m.dot ?? '#f0d796' }} />
        {m.name}
      </span>
    </>
  );
}

function useFx(src: string, kind: FxKind, w: number, h: number) {
  const [url, setUrl] = useState<string | null>(null);
  // made at a size step (not on every pixel of a resize)
  const sw = Math.round(w / 20) * 20;
  const shh = Math.round(h / 20) * 20;
  useEffect(() => {
    let live = true;
    void fxOf(src, kind, sw, shh).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [src, kind, sw, shh]);
  return url;
}

/** the bust as a picture covering its box (the head near the top) */
const bustStyle = (k = 1.75): CSSProperties => ({ position: 'absolute', left: '50%', top: '4%', height: `${k * 100}%`, maxWidth: 'none', transform: 'translateX(-50%)' });

/** Moon: their bust in the painted window, as crystal glass in lead, light pouring through it and down in rays */
function Stained({ src, w, h }: { src: string; w: number; h: number }) {
  const url = useFx(src, 'stained', w, h);
  const arch = `${w / 2}px ${w / 2}px 4px 4px / ${w * 0.5}px ${w * 0.5}px 4px 4px`;
  return (
    <span className="absolute inset-0 block">
      {/* the light behind the glass and its rays falling into the hall */}
      <span className="ac-twinkle absolute inset-[-30%] block" style={{ background: 'radial-gradient(closest-side, rgba(190,205,255,.55), transparent 75%)' }} />
      <span className="ac-rays absolute block" style={{ left: '-10%', right: '-60%', top: '40%', height: '160%', background: 'linear-gradient(200deg, rgba(200,215,255,.32), rgba(200,215,255,0) 70%)', clipPath: 'polygon(20% 0, 55% 0, 100% 100%, 30% 100%)', mixBlendMode: 'screen' }} />
      <span className="absolute inset-0 block overflow-hidden" style={{ borderRadius: arch, boxShadow: '0 0 0 2px rgba(230,236,255,.85), 0 0 18px rgba(170,190,255,.7)' }}>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" draggable={false} className="absolute inset-0 h-full w-full" style={{ objectFit: 'cover' }} />
        ) : (
          <span className="absolute inset-0 block" style={{ background: 'linear-gradient(180deg,#2a3a8c,#5b3d8f)' }} />
        )}
        <span className="ac-shimmer absolute inset-0 block" style={{ background: 'linear-gradient(115deg, transparent 30%, rgba(255,255,255,.28) 45%, transparent 60%)', backgroundSize: '250% 100%', mixBlendMode: 'screen' }} />
      </span>
    </span>
  );
}

/**
 * Moon (client 2026-12-12: the glass must look built into the wall): their figure as a lancet of stained glass set into
 * the window painted on the hall's left wall — drawn upright in the window's own space and laid onto the painted opening
 * in perspective (quadMatrix), a pointed head under the painted tracery, saddle bars and lead, moonlight shining through
 * from behind, and its coloured light falling down to the right across the hall onto the floor, the way the painting's own
 * rays fall.
 */
function Lancet({ src, quad }: { src: string; quad: readonly (readonly [number, number])[] }) {
  // the window's own space: as tall and narrow as the painted opening
  const top = Math.hypot(quad[1][0] - quad[0][0], quad[1][1] - quad[0][1]);
  const side = (Math.hypot(quad[3][0] - quad[0][0], quad[3][1] - quad[0][1]) + Math.hypot(quad[2][0] - quad[1][0], quad[2][1] - quad[1][1])) / 2;
  const bw = 120;
  const bh = Math.round((bw * side) / Math.max(1, top));
  const url = useFx(src, 'lancet', 60, bh / 2);
  const arch = 'polygon(50% 0, 66% 1.2%, 80% 3.2%, 91% 6%, 98% 9.2%, 100% 11%, 100% 100%, 0 100%, 0 11%, 2% 9.2%, 9% 6%, 20% 3.2%, 34% 1.2%)';
  // where the light falls: from the window's lower half down to the right, widening onto the floor
  const [bl, br] = [quad[3], quad[2]];
  const [ml, mr] = [quad[0].map((v, i) => (v + bl[i]) / 2), quad[1].map((v, i) => (v + br[i]) / 2)];
  const L = side * 1.55;
  const dir = [0.62, 1];
  const end = (p: readonly number[], k: number) => [p[0] + dir[0] * L * k, p[1] + dir[1] * L * k];
  const [e1, e2] = [end(ml, 1.05), end(br, 1)];
  const spread = side * 0.5;
  const ray = [ml, mr, br, [e2[0] + spread, e2[1]], [e1[0] - spread * 0.2, e1[1]], bl].map((p) => `${p[0]},${p[1]}`).join(' ');
  const pool = end([(bl[0] + br[0]) / 2, (bl[1] + br[1]) / 2], 1.08);
  return (
    <span className="pointer-events-none absolute left-0 top-0 block" style={{ width: 0, height: 0, overflow: 'visible' }}>
      {/* the coloured light falling across the hall, and its pool on the floor */}
      <svg width={1} height={1} className="ac-twinkle absolute left-0 top-0 overflow-visible" style={{ mixBlendMode: 'screen', filter: 'blur(3px)' }} aria-hidden>
        <defs>
          <linearGradient id="ac-lancet-ray" gradientUnits="userSpaceOnUse" x1={ml[0]} y1={ml[1]} x2={pool[0]} y2={pool[1]}>
            <stop offset="0" stopColor="rgb(205,218,255)" stopOpacity={0.36} />
            <stop offset="0.45" stopColor="rgb(190,150,255)" stopOpacity={0.17} />
            <stop offset="0.8" stopColor="rgb(255,214,150)" stopOpacity={0.07} />
            <stop offset="1" stopColor="rgb(255,214,150)" stopOpacity={0} />
          </linearGradient>
          <radialGradient id="ac-lancet-pool">
            <stop offset="0" stopColor="rgb(165,185,255)" stopOpacity={0.45} />
            <stop offset="0.5" stopColor="rgb(200,140,255)" stopOpacity={0.2} />
            <stop offset="0.8" stopColor="rgb(255,210,140)" stopOpacity={0.07} />
            <stop offset="1" stopColor="rgb(255,210,140)" stopOpacity={0} />
          </radialGradient>
        </defs>
        <polygon points={ray} fill="url(#ac-lancet-ray)" />
        <ellipse cx={pool[0]} cy={pool[1]} rx={side * 0.75} ry={side * 0.16} fill="url(#ac-lancet-pool)" />
      </svg>
      {/* the glass in the window */}
      <span className="absolute left-0 top-0 block" style={{ width: bw, height: bh, transformOrigin: '0 0', transform: quadMatrix(bw, bh, quad) }}>
        <span className="absolute inset-[-14%] block" style={{ background: 'radial-gradient(closest-side, rgba(190,205,255,.45), transparent 80%)', mixBlendMode: 'screen', filter: 'blur(6px)' }} />
        <span className="absolute inset-0 block overflow-hidden" style={{ clipPath: arch }}>
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="" draggable={false} className="absolute inset-0 h-full w-full" style={{ objectFit: 'cover', opacity: 0.95, filter: 'brightness(1.15) saturate(1.15)' }} />
          ) : (
            <span className="absolute inset-0 block" style={{ background: 'linear-gradient(180deg,#2a3a8c,#5b3d8f)' }} />
          )}
          {/* saddle bars and the lead round the edge */}
          <span className="absolute inset-0 block" style={{ background: `repeating-linear-gradient(180deg, transparent 0 ${Math.round(bh / 6) - 3}px, rgba(22,18,42,.78) ${Math.round(bh / 6) - 3}px ${Math.round(bh / 6)}px)` }} />
          <span className="absolute inset-0 block" style={{ boxShadow: 'inset 0 0 0 3px rgba(22,18,42,.85), inset 0 0 14px rgba(10,8,30,.6)' }} />
          {/* moonlight through the glass from behind (top left), and a slow shimmer */}
          <span className="absolute inset-0 block" style={{ background: 'linear-gradient(160deg, rgba(235,240,255,.35), rgba(235,240,255,0) 45%)', mixBlendMode: 'screen' }} />
          <span className="ac-shimmer absolute inset-0 block" style={{ background: 'linear-gradient(115deg, transparent 30%, rgba(255,255,255,.22) 45%, transparent 60%)', backgroundSize: '250% 100%', mixBlendMode: 'screen' }} />
        </span>
      </span>
    </span>
  );
}

/** Saturn: their face on the sky record's label, turning with it */
function Label({ src }: { src: string }) {
  return (
    <span className="absolute inset-[4%] block overflow-hidden rounded-full" style={{ background: '#f6ead6', boxShadow: '0 0 16px rgba(255,220,240,.6)' }}>
      <span className="ac-spin absolute inset-0 block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" draggable={false} style={{ ...bustStyle(2.2), filter: 'sepia(.15) saturate(1.1)' }} />
      </span>
      <i className="absolute left-1/2 top-1/2 block h-[9%] w-[9%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#2a1e1e]" />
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

/** Mercury: their figure shimmering in the sea, upside down, fading into the water */
function Reflect({ src }: { src: string }) {
  return (
    <span className="absolute inset-0 block overflow-hidden rounded-[50%]" style={{ WebkitMaskImage: 'radial-gradient(closest-side, #000 55%, transparent)', maskImage: 'radial-gradient(closest-side, #000 55%, transparent)' }}>
      <span className="ac-wave absolute inset-0 block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=""
          draggable={false}
          style={{ ...bustStyle(1.05), top: 0, transform: 'translateX(-50%) scaleY(-1)', opacity: 0.72, filter: 'saturate(.8) brightness(1.15) sepia(.2) hue-rotate(150deg)', mixBlendMode: 'screen', WebkitMaskImage: 'linear-gradient(to top, #000 30%, transparent 95%)', maskImage: 'linear-gradient(to top, #000 30%, transparent 95%)' }}
        />
      </span>
      <span className="ac-shimmer absolute inset-0 block" style={{ background: 'repeating-linear-gradient(180deg, rgba(255,255,255,.0) 0 7px, rgba(220,250,255,.22) 8px 9px)', mixBlendMode: 'screen' }} />
    </span>
  );
}

/** Mars: their bust on the theater's big screen, seen at the screen's angle, with scanlines and its glow */
function Screen({ src, quad }: { src: string; quad: readonly (readonly [number, number])[] }) {
  const bw = 400;
  const bh = 260;
  return (
    <span className="absolute left-0 top-0 block" style={{ width: bw, height: bh, transformOrigin: '0 0', transform: quadMatrix(bw, bh, quad) }}>
      <span className="absolute inset-0 block overflow-hidden" style={{ background: '#2a1238', boxShadow: '0 0 40px rgba(255,150,220,.55)' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" draggable={false} style={{ ...bustStyle(2.1), filter: 'saturate(1.1) contrast(1.05)' }} />
        <span className="absolute inset-0 block" style={{ background: 'repeating-linear-gradient(180deg, rgba(0,0,0,.14) 0 2px, transparent 2px 4px)' }} />
        <span className="ac-flicker absolute inset-0 block" style={{ background: 'radial-gradient(ellipse at 50% 40%, rgba(255,210,240,.25), transparent 70%)', mixBlendMode: 'screen' }} />
      </span>
    </span>
  );
}

/** Venus (and any form whose painted place is off the screen): their whole figure as warm light over the clouds */
function Light({ src }: { src: string }) {
  const im: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', objectPosition: '50% 100%' };
  return (
    <span className="ac-float absolute inset-0 block" style={{ animationDuration: '9s' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" draggable={false} style={{ ...im, filter: 'grayscale(1) brightness(1.9) sepia(1) saturate(2.2) blur(10px)', opacity: 0.75, mixBlendMode: 'screen' }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" draggable={false} className="ac-twinkle" style={{ ...im, filter: 'grayscale(1) brightness(1.7) sepia(.9) saturate(1.8)', opacity: 0.8, mixBlendMode: 'screen' }} />
    </span>
  );
}

/** Uranus: their face as the emblem on the big balloon */
function Emblem({ src }: { src: string }) {
  return (
    <span className="absolute inset-[6%] block overflow-hidden rounded-full" style={{ boxShadow: '0 0 0 3px rgba(240,210,150,.9), 0 0 0 6px rgba(255,240,220,.5), 0 0 18px rgba(255,220,190,.6)' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" draggable={false} style={{ ...bustStyle(2.2), filter: 'sepia(.25) saturate(1.05) brightness(1.05)' }} />
      <span className="absolute inset-0 block" style={{ background: 'radial-gradient(circle at 35% 25%, rgba(255,255,255,.35), transparent 50%)' }} />
    </span>
  );
}

/** Pluto: their bust as an engraving printed on the flying book's page, with motes of light rising off it */
function Page({ src, w, h }: { src: string; w: number; h: number }) {
  const url = useFx(src, 'page', w * 0.8, h * 0.9);
  return (
    <span className="absolute inset-0 block" style={{ transform: 'perspective(400px) rotateY(-14deg) rotateZ(-6deg)' }}>
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" draggable={false} className="absolute left-[12%] top-[6%] h-[88%] w-[76%]" style={{ objectFit: 'contain', mixBlendMode: 'multiply', opacity: 0.92 }} />
      )}
      {[0, 1, 2, 3, 4, 5].map((n) => (
        <i key={n} className="ac-rise absolute block h-[4px] w-[4px] rounded-full bg-[#fff6d8]" style={{ left: `${15 + n * 13}%`, bottom: '10%', boxShadow: '0 0 6px #ffe9a8', animationDelay: `${-n * 0.8}s` }} />
      ))}
    </span>
  );
}

/** Neptune: their bust floating inside the giant bubble */
function Bubble({ src }: { src: string }) {
  return (
    <span className="ac-float absolute inset-[14%] block" style={{ animationDuration: '10s' }}>
      <span className="absolute inset-0 block overflow-hidden rounded-full" style={{ WebkitMaskImage: 'radial-gradient(closest-side, #000 70%, transparent)', maskImage: 'radial-gradient(closest-side, #000 70%, transparent)' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" draggable={false} style={{ ...bustStyle(2), opacity: 0.88, filter: 'saturate(.9) brightness(1.08) hue-rotate(-8deg)' }} />
      </span>
      <span className="absolute inset-0 block rounded-full" style={{ background: 'radial-gradient(circle at 32% 26%, rgba(255,255,255,.5), transparent 22%), radial-gradient(closest-side, transparent 80%, rgba(170,220,255,.35))' }} />
    </span>
  );
}
