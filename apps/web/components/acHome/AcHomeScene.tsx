'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { AcStageMotion, AC_HERO_CSS } from './AcStageMotion';
import { AC_MAX_SHOWN, acPlan, coverOf, poseSize, tagShifts, type AcPlan, type AcSlot } from '@/lib/acHome/layout';

/** does the member who would be the special one (the last of the most shown) have an AC persona */
export const specialHasPersona = (members: { persona: unknown }[], most = AC_MAX_SHOWN) => !!members[Math.min(members.length, most) - 1]?.persona;
import { palmOf, type AcPersona, type AcPose } from '@/lib/acHome/personas';
import type { AcStage } from '@/lib/acHome/stages';
import { MoonLetter } from '@/components/dachi/MoonLetter';
import { AcItem } from './AcItem';
import { AcPortrait } from './AcPortrait';
import { AcRecord } from './AcRecord';

/**
 * Client 2026-12-11 (step 2 of the AC art, design/style-ac/LAYOUT.md): one home template for the Moon's great hall and
 * every planet with an AC stage (lib/acHome/stages.ts). The painted stage, then the members in rank order by acLayout —
 * 3 on the floor in depth, 2–3 flying (a slow float), the special one in the planet's portrait form — each with the
 * planet's magic floating over the open palm. A member without an AC persona yet stands in the same place in their look
 * of before (`fallback`), with no item. Names under the heads, a tap opens, a long press peeks (as the strollers did).
 * Motion is CSS transforms only; reduced motion: everyone still.
 */
export type AcMember = {
  id: string;
  name: string;
  persona: AcPersona | null;
  /** their standing picture of before, while they have no AC persona */
  fallback?: string | null;
  /** a crowd planet (stage.figures, not full-size): their planet figure picture (the mini, the kororin ball, the rider) */
  figure?: string | null;
  /** a dedicated planet: the planet's own drawing of them (Mercury's ship, Mars's rider), in place of `figure` */
  node?: ReactNode;
  unread?: boolean;
  /** the name tag's dot (the persona's own colour); none: soft gold */
  dot?: string;
};

export function AcHomeScene({
  stage,
  members,
  onOpen,
  onPeek,
  className = 'absolute inset-0',
  children,
  things,
  testId = 'ac-home',
}: {
  stage: AcStage;
  members: AcMember[];
  onOpen: (id: string) => void;
  onPeek?: (id: string) => void;
  className?: string;
  /** over the stage, under the figures (a stage's own extras) */
  children?: ReactNode;
  /** the planet's things where the plan puts them (HomeObjects in its AC mode), drawn among the figures' layers */
  things?: (plan: AcPlan, W: number, H: number) => ReactNode;
  testId?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ W: 0, H: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ W: el.clientWidth, H: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { W, H } = size;
  // the special one (the last shown) goes in the portrait only with an AC persona of their own
  const first = W > 0 ? acPlan(stage, W, H, members.length) : null;
  const plan = W > 0 ? acPlan(stage, W, H, members.length, { portrait: specialHasPersona(members, first?.slots.length) }) : null;
  const slots = plan?.slots ?? [];
  // the portrait (the last slot when there is one) shows the last member shown
  const shown = members.slice(0, slots.length);
  const cover = W > 0 ? coverOf(stage, W, H) : null;
  // a crowd home: name tags side by side move up past each other (tagShifts)
  const crowd = !!stage.figures && stage.figures !== 'fullsize';
  const shifts = crowd && W > 0
    ? tagShifts(shown.map((m, i) => {
        const sl = slots[i];
        if (!sl || sl.role === 'portrait') return { x: -999, y: -999, name: '' };
        return { x: sl.cx * W, y: Math.min((sl.top + sl.h) * H - 6, H - 22), name: m.name };
      }))
    : [];
  return (
    <div ref={box} className={`${className} overflow-hidden`} data-testid={testId} data-ac-count={shown.length}>
      <style>{AC_CSS + (stage.motion ? AC_HERO_CSS : '')}</style>
      {stage.motion ? (
        <AcStageMotion stage={stage} cover={cover} W={W} H={H} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={stage.src} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" style={{ objectPosition: cover ? `${cover.f[0] * 100}% ${cover.f[1] * 100}%` : `${stage.focus[0] * 100}% 40%` }} draggable={false} />
      )}
      {/* the top and the foot a little darker, so the bars and the dock read (the middle keeps the painting) */}
      <div className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(to bottom,rgba(7,11,36,.5) 0%,rgba(7,11,36,0) 20%,rgba(7,11,36,0) 70%,rgba(7,11,36,.45) 100%)' }} />
      {stage.record && cover && <AcRecord stage={stage} cover={cover} W={W} H={H} />}
      {children}
      {plan && cover &&
        shown.map((m, i) => {
          const slot = slots[i];
          if (slot.role === 'portrait')
            return <AcPortrait key={m.id} stage={stage} at={plan.portraitAt} cover={cover} W={W} H={H} member={m} onOpen={() => onOpen(m.id)} />;
          if (stage.figures && stage.figures !== 'fullsize')
            return <AcCrowdFigure key={m.id} slot={slot} member={m} W={W} H={H} stage={stage} onOpen={onOpen} onPeek={onPeek} tagDy={shifts[i] ?? 0} />;
          return <AcFigure key={m.id} slot={slot} member={m} W={W} H={H} item={stage.item} rim={stage.rim} onOpen={onOpen} onPeek={onPeek} />;
        })}
      {plan && things?.(plan, W, H)}
    </div>
  );
}

/** a member on the floor or in the sky */
function AcFigure({
  slot,
  member: m,
  W,
  H,
  item,
  rim: rimColour,
  onOpen,
  onPeek,
}: {
  slot: Extract<AcSlot, { role: 'stand' | 'fly' }>;
  member: AcMember;
  W: number;
  H: number;
  item: AcStage['item'];
  rim: string;
  onOpen: (id: string) => void;
  onPeek?: (id: string) => void;
}) {
  const press = useRef<number | undefined>(undefined);
  const held = useRef(false);
  const pose: AcPose | null = m.persona ? (slot.role === 'fly' ? m.persona.fly ?? m.persona.stand : m.persona.stand) : null;
  const [aspect, setAspect] = useState(pose?.aspect ?? 0.5);
  const src = pose?.src ?? m.fallback ?? null;
  if (!src) return null;
  // a look of before (no AC persona yet) is drawn a quarter smaller, its feet where they were (they are stockier pictures)
  const k = pose ? 1 : 0.75;
  const { w, h } = poseSize({ h: slot.h * k }, pose?.aspect ?? aspect, W, H);
  const left = slot.cx * W - w / 2;
  const top = slot.role === 'stand' ? (slot.top + slot.h) * H - h : slot.top * H + (slot.h * H - h) / 2;
  const palm = pose ? palmOf(pose, slot.mirror) : null;
  const itemSize = Math.max(18, Math.min(64, h * (slot.role === 'fly' ? 0.2 : 0.11)));
  // the far ones a little hazed into the air, so the depth reads
  const haze = slot.role === 'stand' ? [1, 0.96, 0.88][slot.tier] : [0.98, 0.92, 0.86][slot.tier];
  const rim = slot.role === 'stand' && slot.tier === 0 ? 10 : 7;
  // the name under the head: the head is in the top fifth of a standing figure (a flyer's: its top third)
  const nameTop = top + h * (slot.role === 'fly' ? 0.42 : slot.tier === 0 ? 0.3 : 0.24);
  const nameLeft = slot.cx * W + (slot.mirror ? w * 0.06 : -w * 0.06);
  const hit = slot.role === 'fly' ? { l: 0.15, r: 0.15, t: 0.05, b: 0.1 } : { l: 0.22, r: 0.22, t: 0, b: 0 };
  return (
    <>
      <div
        className={`pointer-events-none absolute ${slot.role === 'fly' ? 'ac-float' : ''}`}
        style={{ left, top, width: w, height: h, zIndex: slot.z, animationDelay: `${-slot.tier * 2.3}s`, animationDuration: `${7 + slot.tier * 1.5}s` } as CSSProperties}
        data-testid="ac-figure"
        data-role={slot.role}
        data-tier={slot.tier}
        data-mirror={slot.mirror ? '1' : '0'}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=""
          draggable={false}
          onLoad={(e) => !pose && setAspect(e.currentTarget.naturalWidth / Math.max(1, e.currentTarget.naturalHeight))}
          className="absolute inset-0 h-full w-full object-contain object-bottom"
          style={{
            transform: slot.mirror ? 'scaleX(-1)' : undefined,
            filter: `drop-shadow(0 0 ${rim}px ${rimColour}99) drop-shadow(0 10px 14px rgba(0,0,0,.45)) brightness(${haze})`,
          }}
        />
        {palm && (
          <AcItem glyph={item.glyph} glow={item.glow} size={itemSize} style={{ left: palm[0] * w - itemSize / 2, top: palm[1] * h - itemSize * 0.9 }} />
        )}
      </div>
      {/* the tap: the figure's middle (its empty corners stay free for the ones behind) */}
      <button
        type="button"
        aria-label={m.name}
        className="absolute"
        style={{ left: left + w * hit.l, top: top + h * hit.t, width: w * (1 - hit.l - hit.r), height: Math.min(h * (1 - hit.t - hit.b), H - top - h * hit.t), zIndex: slot.z + 1 }}
        onPointerDown={() => {
          held.current = false;
          if (!onPeek) return;
          press.current = window.setTimeout(() => {
            held.current = true;
            onPeek(m.id);
          }, 520);
        }}
        onPointerUp={() => window.clearTimeout(press.current)}
        onPointerLeave={() => window.clearTimeout(press.current)}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => !held.current && onOpen(m.id)}
        data-testid="ac-tap"
      />
      <span
        className="pointer-events-none absolute flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full border border-[rgba(240,215,150,.32)] bg-[rgba(10,14,44,.62)] px-2 py-[3px] text-[12px] font-bold text-[#f4f1ff] shadow-[0_0_10px_rgba(0,0,0,.35)] backdrop-blur-[4px]"
        style={{ left: nameLeft, top: nameTop, zIndex: 60 + slot.z }}
        data-testid="ac-name"
      >
        <i className="h-[7px] w-[7px] rounded-full" style={{ background: m.dot ?? '#f0d796' }} />
        {m.name}
        {m.unread && <MoonLetter size={16} label="新しい便り" />}
      </span>
    </>
  );
}

/**
 * Client 2026-12-11 (the mini-users mock, "A + 加工" chosen): the code-only blending that sits a planet's mini — a flat
 * anime sticker — into the painted stage: colour a little muted and softer in contrast (toward the painting), a thin
 * rim of the stage's light, a soft contact shadow under the feet. One CSS filter on the picture (composited once by the
 * browser; no per-frame work). The dedicated figures (painted for their planet) keep their colours: only the rim.
 */
export const acMiniFilter = (mode: AcStage['figures'], rim: string, haze: number) =>
  mode === 'dedicated'
    ? `drop-shadow(0 0 5px ${rim}88) brightness(${haze})`
    : `saturate(.78) contrast(.9) brightness(${(haze * 0.98).toFixed(3)}) sepia(.06) drop-shadow(0 0 3px ${rim}aa) drop-shadow(0 0 9px ${rim}44)`;

/** a member on a crowd planet: their planet figure (or the planet's own drawing of them), small, in rows of depth */
function AcCrowdFigure({
  slot,
  member: m,
  W,
  H,
  stage,
  onOpen,
  onPeek,
  tagDy = 0,
}: {
  slot: Extract<AcSlot, { role: 'stand' | 'fly' }>;
  member: AcMember;
  W: number;
  H: number;
  stage: AcStage;
  /** the name tag moved up past a neighbour's (px) */
  tagDy?: number;
  onOpen: (id: string) => void;
  onPeek?: (id: string) => void;
}) {
  const press = useRef<number | undefined>(undefined);
  const held = useRef(false);
  const src = m.node ? null : m.figure ?? m.fallback ?? null;
  const [aspect, setAspect] = useState(stage.figAspect ?? 1);
  if (!src && !m.node) return null;
  const h = slot.h * H;
  const w = h * (m.node ? stage.figAspect ?? 1 : aspect);
  const left = slot.cx * W - w / 2;
  const top = slot.top * H;
  const haze = [1, 0.94, 0.86][slot.tier] ?? 0.86;
  const float = slot.role === 'fly' || stage.figures === 'dedicated' && !!stage.floaters;
  return (
    <>
      {slot.role === 'stand' && (
        <i className="pointer-events-none absolute block rounded-[50%]" style={{ left: left + w * 0.2, top: top + h - h * 0.05, width: w * 0.6, height: Math.max(4, h * 0.07), background: 'rgba(5,8,24,.45)', filter: 'blur(5px)', zIndex: slot.z - 1 }} />
      )}
      <div
        className={`pointer-events-none absolute ${float ? 'ac-float' : 'ac-bob'}`}
        style={{ left, top, width: w, height: h, zIndex: slot.z, animationDelay: `${-(slot.cx * 7 + slot.tier) % 5}s`, animationDuration: float ? `${7 + slot.tier * 1.5}s` : `${3 + slot.tier * 0.6}s` } as CSSProperties}
        data-testid="ac-figure"
        data-role={slot.role}
        data-tier={slot.tier}
        data-mode={stage.figures}
      >
        {m.node ? (
          <div className="absolute inset-0" style={{ filter: acMiniFilter(stage.figures, stage.rim, haze) }}>{m.node}</div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src!}
            alt=""
            draggable={false}
            onLoad={(e) => setAspect(e.currentTarget.naturalWidth / Math.max(1, e.currentTarget.naturalHeight))}
            className="absolute inset-0 h-full w-full object-contain object-bottom"
            style={{ filter: acMiniFilter(stage.figures, stage.rim, haze) }}
          />
        )}
      </div>
      <button
        type="button"
        aria-label={m.name}
        className="absolute"
        style={{ left: left + w * 0.12, top: top + h * 0.08, width: w * 0.76, height: Math.min(h * 0.9, H - top), zIndex: slot.z + 1 }}
        onPointerDown={() => {
          held.current = false;
          if (!onPeek) return;
          press.current = window.setTimeout(() => {
            held.current = true;
            onPeek(m.id);
          }, 520);
        }}
        onPointerUp={() => window.clearTimeout(press.current)}
        onPointerLeave={() => window.clearTimeout(press.current)}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => !held.current && onOpen(m.id)}
        data-testid="ac-tap"
      />
      <span
        className="pointer-events-none absolute flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full border border-[rgba(240,215,150,.32)] bg-[rgba(10,14,44,.62)] px-2 py-[2px] text-[11px] font-bold text-[#f4f1ff] shadow-[0_0_10px_rgba(0,0,0,.35)] backdrop-blur-[4px]"
        style={{ left: slot.cx * W, top: Math.min(top + h - 6, H - 22) - tagDy, zIndex: 60 + slot.z }}
        data-testid="ac-name"
      >
        <i className="h-[6px] w-[6px] rounded-full" style={{ background: m.dot ?? '#f0d796' }} />
        {m.name}
        {m.unread && <MoonLetter size={14} label="新しい便り" />}
      </span>
    </>
  );
}

const AC_CSS = `
@keyframes ac-float{0%,100%{transform:translateY(0) rotate(-1deg)}50%{transform:translateY(-10px) rotate(1deg)}}
@keyframes ac-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
@keyframes ac-twinkle{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes ac-spin{to{transform:rotate(360deg)}}
@keyframes ac-shimmer{0%{background-position:120% 0}100%{background-position:-120% 0}}
@keyframes ac-rays{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes ac-wave{0%,100%{transform:skewX(0) scaleX(1)}25%{transform:skewX(2deg) scaleX(1.02)}75%{transform:skewX(-2deg) scaleX(.98)}}
@keyframes ac-flicker{0%,100%{opacity:.7}45%{opacity:1}55%{opacity:.8}}
@keyframes ac-rise{0%{opacity:0;transform:translateY(0)}25%{opacity:1}100%{opacity:0;transform:translateY(-60px)}}
.ac-float{animation:ac-float 8s ease-in-out infinite;will-change:transform}
.ac-spin{animation:ac-spin 14s linear infinite}
.ac-shimmer{animation:ac-shimmer 6s ease-in-out infinite}
.ac-rays{animation:ac-rays 5s ease-in-out infinite}
.ac-wave{animation:ac-wave 5s ease-in-out infinite}
.ac-flicker{animation:ac-flicker 3.6s ease-in-out infinite}
.ac-rise{animation:ac-rise 4s ease-out infinite;opacity:0}
.ac-bob{animation:ac-bob 3.2s ease-in-out infinite}
.ac-twinkle{animation:ac-twinkle 2.8s ease-in-out infinite}
@media (prefers-reduced-motion: reduce){.ac-float,.ac-bob,.ac-twinkle,.ac-spin,.ac-shimmer,.ac-rays,.ac-wave,.ac-flicker{animation:none}.ac-rise{animation:none;opacity:0}}
`;
