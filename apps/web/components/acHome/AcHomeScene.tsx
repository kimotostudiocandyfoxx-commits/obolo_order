'use client';

import { BATI_PAD, batiBox } from '@/lib/planetTemplate/viewport';

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { AcHomeBrush } from './AcHomeBrush';
import { AcInkLayers } from './AcInkLayers';
import type { InkFigureBox } from '@/lib/acHome/inkBands';
import { AcStageBits } from './AcStageBits';
import { AcStageFlow } from './AcStageFlow';
import { AC_MAX_SHOWN, acPlan, coverOf, horizonY, movedSlot, poseSize, type AcPlan, type AcSlot } from '@/lib/acHome/layout';

/** does the member who would be the special one (the last of the most shown) have an AC persona */
export const specialHasPersona = (members: { persona: unknown }[], most = AC_MAX_SHOWN) => !!members[Math.min(members.length, most) - 1]?.persona;
import { palmOf, type AcPersona, type AcPose } from '@/lib/acHome/personas';
import type { AcStage } from '@/lib/acHome/stages';
import type { BrushPlanet } from '@/lib/brush/palette';
import { MoonLetter } from '@/components/dachi/MoonLetter';
import { AcItem } from './AcItem';
import { AcLit } from './AcLit';
import { gradeFilter, type AcAura, type AcGrade } from '@/lib/acHome/grade';
import { AcPortrait } from './AcPortrait';
import { AcRecord } from './AcRecord';
import { AcNameTag } from './AcNameTag';
import { AcSkyClouds } from './AcSkyClouds';
import { AcLiving } from './AcLiving';
import { SKY_CLOUDS } from '@/lib/acHome/skyClouds';
import { hashOf, hoodAllHere, hoodKororinHere, hoodMemberOf, hoodPictures, type HoodPictures } from '@/lib/kororin/hoodMember';
import { useSlimeDom } from '@/lib/kororin/slimeDom';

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
  /**
   * client 2026-12-12 (本番：木星の羽がパタパタしなくなった): the planet's own way of drawing the figure picture (Jupiter's
   * flapping wings, Neptune's glass bubble — the hooks of the homes of before), in place of the plain picture
   */
  draw?: (src: string) => ReactNode;
  unread?: boolean;
  /** the name tag's dot (the persona's own colour); none: soft gold */
  dot?: string;
  /** a cast character (their own painted figure stays theirs: Saturn's hooded ball is for members) */
  cast?: boolean;
};

export function AcHomeScene({
  stage,
  members,
  onOpen,
  onPeek,
  className = 'absolute inset-0',
  children,
  things,
  own = null,
  sky = null,
  testId = 'ac-home',
  life = 'drift',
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
  /**
   * client 2026-12-16 (one layout on every planet): YOUR mini, at its fixed marked spot (a ring at its feet, its own tag
   * colour) on a crowd home — a tap on it calls `onOpen(own.id)` like a tap on anyone, and it cannot be moved
   */
  own?: AcMember | null;
  /** the planet in the sky as a button (SkyPlanetSpot): laid over everything in the home's box */
  sky?: ReactNode;
  testId?: string;
  /**
   * client 2026-12-12 (本番：前は動いていた): the crowd's own little life of the homes of before (motion.ts) — `drift` a
   * gentle wander on its spot, `sail` Mercury's ships rocking along the sea, `floor` Saturn's kororins rolling a little
   */
  life?: 'drift' | 'sail' | 'floor';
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
  // client 2026-12-12 (本番：ドラッグで動かせなくなった): a member can be moved with the finger again (tap opens, a 9 px move
  // drags, a long press peeks); where they were let go is kept while the home is open
  const [moved, setMoved] = useState<Record<string, { dx: number; dy: number }>>({});
  const touch = useTouch(onOpen, onPeek, (id, dx, dy) => setMoved((m) => ({ ...m, [id]: { dx, dy } })), (id) => moved[id] ?? { dx: 0, dy: 0 });
  // the special one (the last shown) goes in the portrait only with an AC persona of their own
  const first = W > 0 ? acPlan(stage, W, H, members.length, { own: !!own }) : null;
  const plan = W > 0 ? acPlan(stage, W, H, members.length, { portrait: specialHasPersona(members, first?.slots.length), own: !!own }) : null;
  const slots = plan?.slots ?? [];
  // the portrait (the last slot when there is one) shows the last member shown
  const shown = members.slice(0, slots.length);
  const cover = W > 0 ? coverOf(stage, W, H) : null;
  // (shared layout round 2: the name tags are placed together by AcNameTag's shared placer, lib/acHome/tagPlace.ts)
  const hz = W > 0 ? horizonY(stage, W, H) : 0;
  // a living home shows its clean plate (the traced elements taken out; AcLiving paints them again)
  const still = useMemo(() => (stage.living?.plate ? { ...stage, src: stage.living.plate } : stage), [stage]);
  const at = (id: string, sl: AcSlot) => (sl.role === 'portrait' || !moved[id] ? sl : movedSlot(sl, moved[id].dx, moved[id].dy, hz, W, H));
  return (
    <div ref={box} className={`${className} overflow-hidden`} data-testid={testId} data-ac-count={shown.length}>
      <style>{AC_CSS}</style>
      {/* client 2026-12-13 (ホームの動画はやめる): the painting, then its own motion in WebGL (no video: no load jump, full detail) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={still.src} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" style={{ objectPosition: cover ? `${cover.f[0] * 100}% ${cover.f[1] * 100}%` : `${stage.focus[0] * 100}% 40%` }} draggable={false} />
      {stage.flow && <AcStageFlow stage={still} flow={stage.flow} pos={cover ? [cover.f[0], cover.f[1]] : [stage.focus[0], 0.4]} />}
      {/* client 2026-12-13 (空の雲が本当に流れるように): the painting's own clouds drifting over a clean sky */}
      {cover && SKY_CLOUDS[brushPlanetOf(stage)] && <AcSkyClouds stage={stage} clouds={SKY_CLOUDS[brushPlanetOf(stage)]!} cover={cover} place={brushPlanetOf(stage)} />}
      {/* client 2026-12-14 (生きている絵): the painting's traced elements painted again with the WebGL brush, and the added life */}
      {stage.living && cover && <AcLiving living={stage.living} cover={cover} />}
      {stage.bits && cover && <AcStageBits stage={stage} cover={cover} />}
      {/* the top and the foot a little darker, so the bars and the dock read (the middle keeps the painting) */}
      <div className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(to bottom,rgba(7,11,36,.5) 0%,rgba(7,11,36,0) 20%,rgba(7,11,36,0) 70%,rgba(7,11,36,.45) 100%)' }} />
      {stage.record && cover && <AcRecord stage={stage} cover={cover} W={W} H={H} />}
      {(stage.fx || stage.motes) && cover && W > 0 && <AcHomeBrush stage={stage} cover={cover} W={W} H={H} planet={brushPlanetOf(stage)} />}
      {children}
      {/* client 2026-12-13 (ホーム第3弾): the members' ink in their own depth (before the figures: an equal z stays under them) */}
      {stage.fx?.ink && plan && cover && <AcInkLayers figures={inkFigures(stage, shown, slots.map((sl, i) => at(shown[i]?.id ?? '', sl)), W, H)} planet={brushPlanetOf(stage)} W={W} H={H} />}
      {plan && cover &&
        shown.map((m, i) => {
          const slot = at(m.id, slots[i]);
          if (slot.role === 'portrait')
            return <AcPortrait key={m.id} stage={stage} at={plan.portraitAt} cover={cover} W={W} H={H} member={m} onOpen={() => onOpen(m.id)} />;
          if (stage.figures && stage.figures !== 'fullsize')
            return <AcCrowdFigure key={m.id} slot={slot} member={m} W={W} H={H} stage={stage} touch={touch(m.id)} dragging={touch.active === m.id} life={life} />;
          return <AcFigure key={m.id} slot={slot} member={m} W={W} H={H} item={stage.item} rim={stage.rim} grade={stage.grade} aura={stage.fx?.ink ? undefined : stage.aura} circle={!!stage.fx?.circles} inkFloat={stage.fx?.ink === 'aura'} touch={touch(m.id)} />;
        })}
      {plan && cover && own && plan.own && (
        <AcCrowdFigure
          key={`own-${own.id}`}
          slot={{ role: 'stand', tier: 0, cx: plan.own.cx, top: plan.own.feet - plan.own.h, h: plan.own.h, mirror: false, z: 31 }}
          member={own}
          W={W}
          H={H}
          stage={stage}
          touch={touch(own.id)}
          life={life}
          isOwn
        />
      )}
      {plan && things?.(plan, W, H)}
      {sky}
      {/* the few living dabs that pass in front of the figures (falling leaves, snow): canvas2D, under the name tags */}
      {stage.living?.layers.some((l) => l.kind !== 'traced' && l.front) && cover && <AcLiving living={stage.living} cover={cover} front z={55} />}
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
  grade,
  aura,
  circle,
  inkFloat,
  touch,
}: {
  slot: Extract<AcSlot, { role: 'stand' | 'fly' }>;
  member: AcMember;
  W: number;
  H: number;
  item: AcStage['item'];
  rim: string;
  grade?: AcGrade;
  aura?: AcAura;
  /** client 2026-12-13: a small magic circle in the member's own colour under their feet (the Moon) */
  circle?: boolean;
  /** client 2026-12-13 (月：浮いている人はふわふわ、墨のオーラ): a flyer floats with gentle variation (ac-moonfloat) */
  inkFloat?: boolean;
  touch: TouchHandlers;
}) {
  const pose: AcPose | null = m.persona ? (slot.role === 'fly' ? m.persona.fly ?? m.persona.stand : m.persona.stand) : null;
  const [aspect, setAspect] = useState(pose?.aspect ?? 0.5);
  const body = useRef<HTMLDivElement>(null);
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
  const tap = tapInside(left + w * hit.l, top + h * hit.t, w * (1 - hit.l - hit.r), Math.min(h * (1 - hit.t - hit.b), H - top - h * hit.t), W, H);
  return (
    <>
      <div
        ref={body}
        className={`pointer-events-none absolute ${slot.role === 'fly' ? (inkFloat ? 'ac-moonfloat' : 'ac-float') : ''}`}
        style={{ left, top, width: w, height: h, zIndex: slot.z, animationDelay: `${-(slot.tier * 2.3 + slot.cx * 9)}s`, animationDuration: inkFloat && slot.role === 'fly' ? `${13 + slot.tier * 2}s` : `${7 + slot.tier * 1.5}s` } as CSSProperties}
        data-testid="ac-figure"
        data-fid={m.id}
        data-dot={m.dot}
        data-role={slot.role}
        data-tier={slot.tier}
        data-mirror={slot.mirror ? '1' : '0'}
      >
        {circle && <AcMemberCircle colour={m.dot ?? aura?.ring ?? '#f0d796'} w={w} h={h} tier={slot.tier} seed={m.id} fly={slot.role === 'fly'} />}
        {aura && <AcAuraFx aura={aura} slot={slot} w={w} h={h} seed={m.id} />}
        <div className="absolute inset-0" style={{ transform: slot.mirror ? 'scaleX(-1)' : undefined }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt=""
            draggable={false}
            onLoad={(e) => !pose && setAspect(e.currentTarget.naturalWidth / Math.max(1, e.currentTarget.naturalHeight))}
            className="absolute inset-0 h-full w-full object-contain object-bottom"
            style={{
              filter: grade
                ? `${gradeFilter(grade, slot.tier, slot.mirror, slot.tier === 0 ? 2.2 : 1.6)} drop-shadow(0 10px 14px rgba(0,0,0,.4))`
                : `drop-shadow(0 0 ${rim}px ${rimColour}99) drop-shadow(0 10px 14px rgba(0,0,0,.45)) brightness(${haze})`,
            }}
          />
          {grade && <AcLit src={src} grade={grade} depth={slot.role === 'fly' ? Math.min(2, slot.tier + 1) : slot.tier} mirror={slot.mirror} />}
        </div>
        {palm && (
          <AcItem glyph={item.glyph} glow={item.glow} size={itemSize} style={{ left: palm[0] * w - itemSize / 2, top: palm[1] * h - itemSize * 0.9 }} />
        )}
      </div>
      {/* the tap: the figure's middle (its empty corners stay free for the ones behind), inside the screen, clear of Bati */}
      <button
        type="button"
        aria-label={m.name}
        className="absolute"
        style={{ left: tap.x, top: tap.y, width: tap.w, height: tap.h, zIndex: slot.z + 1, clipPath: clearOfBati(tap.x, tap.y, tap.w, tap.h, W, H) }}
        {...touch}
        data-testid="ac-tap"
      />
      {/* client 2026-12-13 (名前タグがキャラと一緒に動く): under the head of the figure as drawn now (its float) */}
      <AcNameTag follow={body} at={{ x: nameLeft, y: nameTop }} ax={(nameLeft - left) / w} ay={(nameTop - top) / h} name={m.name} dot={m.dot} size={13.5} z={60 + slot.z} H={H}>
        {m.unread && <MoonLetter size={16} label="新しい便り" />}
      </AcNameTag>
    </>
  );
}

/** each shown member's box (px) and depth, for their ink layers — the same sizes the figures are drawn at */
function inkFigures(stage: AcStage, members: AcMember[], slots: AcSlot[], W: number, H: number): InkFigureBox[] {
  const out: InkFigureBox[] = [];
  members.forEach((m, i) => {
    const sl = slots[i];
    if (!sl || sl.role === 'portrait') return;
    const crowd = !!stage.figures && stage.figures !== 'fullsize';
    const pose = crowd ? null : m.persona ? (sl.role === 'fly' ? m.persona.fly ?? m.persona.stand : m.persona.stand) : null;
    const h = sl.h * H * (crowd || pose ? 1 : 0.75);
    const w = h * (crowd ? stage.figAspect ?? 1 : pose?.aspect ?? 0.5);
    const top = crowd ? sl.top * H : sl.role === 'stand' ? (sl.top + sl.h) * H - h : sl.top * H + (sl.h * H - h) / 2;
    out.push({ fid: m.id, z: sl.z, left: sl.cx * W - w / 2, top, w, h });
  });
  return out;
}

/** the brush palette for a stage (its painting's planet) */
const brushPlanetOf = (stage: AcStage): BrushPlanet => (/(\w+)\.webp$/.exec(stage.src)?.[1] ?? 'moon') as BrushPlanet;

/**
 * Client 2026-12-13 (月のホームのユーザーの下にイメージカラーの錬成陣 / 人が浮いてる時点で魔法なので、もっとド派手にキラキラ):
 * a magic circle in the member's own colour under their feet (a standing member on the floor, a floating one in the air
 * under them) — laid flat and seen at a slant. Layers, all static colours moved by CSS only (no per-frame filter):
 *  · the outer ring (Bati's painted circle as a mask, the member's colour) turning one way;
 *  · an inner ring (the same circle, smaller, moon-silver) turning the other way;
 *  · eight rune glints round the ring lighting one after another;
 *  · a soft pillar of light rising from the circle behind the figure, breathing;
 *  · a few motes rising off it.
 * Beautiful, not noisy: the far ones are fainter and lose the pillar. Reduced motion: the circle still, no glints or motes.
 */
function AcMemberCircle({ colour, w, h, tier, seed, fly }: { colour: string; w: number; h: number; tier: number; seed: string; fly?: boolean }) {
  let n = 0;
  for (const c of seed) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  const size = w * (fly ? [0.95, 0.9, 0.85] : [1.55, 1.35, 1.2])[tier];
  const flat = 0.34;
  const mask = 'url(/bati/magic-circle.webp)';
  const ring = (k: number, tint: string, dur: number, dir: 'normal' | 'reverse', op: number) => (
    <span
      className="ac-cspin absolute block"
      style={{
        left: (size * (1 - k)) / 2,
        top: (size * (1 - k)) / 2,
        width: size * k,
        height: size * k,
        background: `radial-gradient(circle, ${tint}cc 0%, ${tint} 62%, #fffaf0 100%)`,
        WebkitMaskImage: mask,
        maskImage: mask,
        WebkitMaskSize: 'contain',
        maskSize: 'contain',
        WebkitMaskRepeat: 'no-repeat',
        maskRepeat: 'no-repeat',
        WebkitMaskPosition: 'center',
        maskPosition: 'center',
        opacity: op,
        willChange: 'transform',
        animationDuration: `${dur}s`,
        animationDirection: dir,
      }}
    />
  );
  const fade = [1, 0.78, 0.6][tier];
  const glints = tier < 2 ? 8 : 5;
  const feet = fly ? h * 0.97 : h; // a floating figure: the circle just under their feet
  return (
    <span aria-hidden className="pointer-events-none absolute block" style={{ left: (w - size) / 2, top: feet - size * flat * 0.5, width: size, height: size * flat, opacity: fade }}>
      {/* the pillar of light (behind the figure, which is drawn after this) */}
      {tier < 2 && (
        <span
          className="ac-pillar absolute block"
          style={{
            left: size * 0.22,
            width: size * 0.56,
            bottom: size * flat * 0.5,
            height: h * (fly ? 0.45 : 0.62),
            background: `linear-gradient(to top, ${colour}66 0%, ${colour}22 45%, transparent 100%)`,
            borderRadius: '50% 50% 0 0 / 30% 30% 0 0',
            willChange: 'transform, opacity',
            animationDelay: `${-(n % 40) / 10}s`,
          }}
        />
      )}
      <span className="ac-cbreathe absolute inset-0 block" style={{ animationDelay: `${-(n % 50) / 10}s` }}>
        {/* the glow under the circle: a static soft ellipse (no filter on the turning rings — they stay on their own GPU layers) */}
        <span className="absolute block rounded-[50%]" style={{ left: size * 0.04, right: size * 0.04, top: '8%', bottom: '8%', background: `radial-gradient(ellipse at center, ${colour}55 0%, ${colour}22 50%, transparent 72%)` }} />
        <span className="absolute left-0 top-1/2 block" style={{ width: size, height: size, marginTop: -size / 2, transform: `scaleY(${flat})` }}>
          {ring(1, colour, 34 + (n % 10), n % 2 ? 'reverse' : 'normal', fly ? 0.55 : 0.95)}
          {ring(0.62, '#e8eeff', 22 + (n % 7), n % 2 ? 'normal' : 'reverse', fly ? 0.7 : 0.85)}
          {/* the runes light one after another round the ring */}
          {Array.from({ length: glints }, (_, i) => {
            const a = (i / glints) * Math.PI * 2 + (n % 7);
            return (
              <i
                key={i}
                className="ac-glint absolute block rounded-full"
                style={{
                  left: size / 2 + Math.cos(a) * size * 0.43 - 4,
                  top: size / 2 + Math.sin(a) * size * 0.43 - 4,
                  width: 8,
                  height: 8,
                  background: '#fffaf0',
                  boxShadow: `0 0 10px 3px ${colour}, 0 0 3px 1px #fff`,
                  animationDelay: `${(i / glints) * 3.2 + (n % 13) / 10}s`,
                }}
              />
            );
          })}
        </span>
      </span>
      {/* a few motes rising off the circle */}
      {tier < 2 &&
        Array.from({ length: tier ? 3 : 5 }, (_, i) => (
          <i
            key={i}
            className="ac-cmote absolute block rounded-full"
            style={{
              left: size * (0.22 + ((n >> (i * 3)) % 56) / 100),
              top: size * flat * 0.45,
              width: 4,
              height: 4,
              background: '#fffaf0',
              boxShadow: `0 0 8px 2px ${colour}`,
              animationDelay: `${i * 1.1 + (n % 9) / 10}s`,
              animationDuration: `${4.6 + (i % 3)}s`,
            }}
          />
        ))}
    </span>
  );
}

/**
 * Client 2026-12-12 (月：背景に合った魔法の光が各キャラから出てる): the temple's magic around a full-size member — a soft
 * aura breathing behind them, a pool of light where they stand with a faint rune ring turning in it, and a few motes
 * rising off them. Behind the picture, static colours; the motion is CSS (reduced motion: still, no motes).
 */
function AcAuraFx({ aura, slot, w, h, seed }: { aura: AcAura; slot: Extract<AcSlot, { role: 'stand' | 'fly' }>; w: number; h: number; seed: string }) {
  const stand = slot.role === 'stand';
  const far = slot.tier >= 2;
  // a steady scatter per member (no Math.random: the same on every render)
  let n = 0;
  for (const c of seed) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  const rnd = () => ((n = (n * 1103515245 + 12345) >>> 0) % 1000) / 1000;
  const motes = far ? 2 : stand && slot.tier === 0 ? 9 : 6;
  return (
    <>
      <i
        aria-hidden
        className="ac-aura pointer-events-none absolute block rounded-[50%]"
        style={{ left: -w * 0.28, top: -h * 0.04, width: w * 1.56, height: h * (stand ? 1.04 : 1.0), background: `radial-gradient(ellipse at 50% 50%, ${aura.glow} 0%, ${aura.glow.replace(/[\d.]+\)$/, '0.18)')} 45%, rgba(0,0,0,0) 70%)`, filter: 'blur(10px)' }}
      />
      {stand && (
        <>
          <i
            aria-hidden
            className="pointer-events-none absolute block rounded-[50%]"
            style={{ left: -w * 0.1, top: h * 0.94, width: w * 1.2, height: Math.max(8, h * 0.1), background: `radial-gradient(ellipse at 50% 50%, ${aura.pool} 0%, rgba(0,0,0,0) 70%)`, mixBlendMode: 'screen', filter: 'blur(2px)' }}
          />
          <svg aria-hidden className="pointer-events-none absolute overflow-visible" style={{ left: w * 0.1, top: h * 0.962, width: w * 0.8, height: Math.max(5, h * 0.06) }} viewBox="0 0 100 20" preserveAspectRatio="none">
            <ellipse className="ac-rune" cx="50" cy="10" rx="48" ry="8.5" fill="none" stroke={aura.ring} strokeWidth="0.8" strokeDasharray="2 3 7 3" vectorEffect="non-scaling-stroke" />
            <ellipse cx="50" cy="10" rx="36" ry="6.2" fill="none" stroke={aura.ring} strokeWidth="0.5" opacity="0.6" vectorEffect="non-scaling-stroke" />
          </svg>
        </>
      )}
      {Array.from({ length: motes }, (_, i) => {
        const x = 0.05 + rnd() * 0.9;
        const y = stand ? 0.45 + rnd() * 0.45 : 0.3 + rnd() * 0.5;
        const size = (slot.tier === 0 ? 3 : 2) + rnd() * 3;
        return (
          <i
            key={i}
            aria-hidden
            className="ac-mote pointer-events-none absolute block rounded-full"
            style={{ left: x * w, top: y * h, width: size, height: size, background: aura.mote, boxShadow: `0 0 6px 1px ${aura.mote}`, animationDelay: `${-rnd() * 6}s`, animationDuration: `${5 + rnd() * 3}s` }}
          />
        );
      })}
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

/**
 * Client 2026-12-12: the crowd figure's filter in its own stage's light (lib/acHome/grade.ts). A mini or a kororin is
 * toned toward the painting (and the overlays of AcLit light it); a dedicated figure, painted for its planet, keeps its
 * colours — only the rim of the light and the depth.
 */
export const acCrowdFilter = (stage: AcStage, depth: number) => {
  const g = stage.grade;
  if (!g) return acMiniFilter(stage.figures, stage.rim, [1, 0.94, 0.86][depth] ?? 0.86);
  if (stage.figures === 'dedicated')
    return `${gradeFilter({ ...g, sat: 1, con: 1 }, depth, false, 1.2)}${stage.hover ? ` drop-shadow(0 0 7px ${stage.hover.neon}55)` : ''}`;
  return gradeFilter(g, depth, false, 1.2);
};

/**
 * Client 2026-12-12 (遠近法をがっつり): a far figure is drawn small, but its tap stays easy — at least 44×44 px around it
 * (centred on the figure, kept inside the screen).
 */
export function hitBox(left: number, top: number, w: number, h: number, H: number, z: number, W = Infinity): CSSProperties {
  const bw = Math.max(44, w * 0.76);
  const bh = Math.max(44, Math.min(h * 0.9, H - top));
  const cx = left + w / 2;
  const cy = top + h * 0.53;
  // shared layout round 2: kept inside the screen at the sides too (KIMORIN's ran past the left edge) and clear of Bati
  const x = Math.min(Math.max(cx - bw / 2, 0), Math.max(0, W - bw));
  const y = Math.min(H - bh, cy - bh / 2);
  return { left: x, top: y, width: bw, height: bh, zIndex: z + 1, clipPath: Number.isFinite(W) ? clearOfBati(x, y, bw, bh, W, H) : undefined };
}

/** shared layout round 2: a figure's tap area cut to the screen (a figure standing half off the edge keeps its tap on it) */
export function tapInside(x: number, y: number, w: number, h: number, W: number, H: number): { x: number; y: number; w: number; h: number } {
  const l = Math.max(0, x);
  const t = Math.max(0, y);
  const r = Math.min(W, x + w);
  const b = Math.min(H, y + h);
  return { x: l, y: t, w: Math.max(0, r - l), h: Math.max(0, b - t) };
}
/** a name tag a little smaller and softer the farther its figure stands (still readable: the brush font reads small) */
export const tagSize = (tier: number) => (tier >= 3 ? 10.5 : tier === 2 ? 11.5 : 13);
export const tagOpacity = (tier: number) => (tier >= 3 ? 0.86 : tier === 2 ? 0.93 : 1);

/** a member on a crowd planet: their planet figure (or the planet's own drawing of them), small, in rows of depth */
function AcCrowdFigure({
  slot,
  member: m,
  W,
  H,
  stage,
  touch,
  tagDy = 0,
  dragging = false,
  life = 'drift',
  isOwn = false,
}: {
  slot: Extract<AcSlot, { role: 'stand' | 'fly' }>;
  member: AcMember;
  W: number;
  H: number;
  stage: AcStage;
  /** client 2026-12-16: your own mini — a ring of ink at its feet and its own tag colour; it stays on its spot */
  isOwn?: boolean;
  /** the name tag moved up past a neighbour's (px) */
  tagDy?: number;
  touch: TouchHandlers;
  /** held by the finger now: a little larger, over the others */
  dragging?: boolean;
  life?: 'drift' | 'sail' | 'floor';
}) {
  // client 2026-12-16 (このコロリンを最新版として): Saturn's kororins as the hooded galaxy ball in the member's colour
  // and their slime motion — the newest switch (〔コスモス後〕, testers); everyone else keeps the painted ball and its hop
  const kororin = stage.figures === 'kororin' && !m.node;
  const [newest, setNewest] = useState(false);
  useEffect(() => setNewest(kororin && hoodKororinHere()), [kororin]);
  // the cast keep their own painted kororin (they still move as slimes)
  const hoodOn = newest && (!m.cast || hoodAllHere());
  const [hood, setHood] = useState<HoodPictures | null>(null);
  const [blink, setBlink] = useState(false);
  useEffect(() => {
    if (!hoodOn) return;
    let dead = false;
    hoodPictures(hoodMemberOf(m.name || m.id, m.dot)).then((p) => !dead && setHood(p), () => undefined);
    return () => {
      dead = true;
    };
  }, [hoodOn, m.name, m.id, m.dot]);
  // a blink now and then (each kororin on its own rhythm), a double blink sometimes
  useEffect(() => {
    if (!hood) return;
    let t = 0;
    const seed = hashOf(m.name || m.id);
    let n = 0;
    const next = () => {
      n++;
      const wait = 2200 + ((seed >>> (n % 16)) % 2600);
      t = window.setTimeout(() => {
        setBlink(true);
        t = window.setTimeout(() => {
          setBlink(false);
          if ((seed + n) % 5 === 0) t = window.setTimeout(() => (setBlink(true), (t = window.setTimeout(() => (setBlink(false), next()), 110))), 150);
          else next();
        }, 120);
      }, wait);
    };
    next();
    return () => window.clearTimeout(t);
  }, [hood, m.name, m.id]);
  const src = m.node ? null : (hood ? (blink ? hood.blink : hood.open) : null) ?? m.figure ?? m.fallback ?? null;
  const [aspect, setAspect] = useState(stage.figAspect ?? 1);
  const body = useRef<HTMLDivElement>(null);
  const slimeOn = newest && stage.idle === 'hop' && !dragging;
  const slime = useSlimeDom(body, hashOf(m.name || m.id) % 100000, slimeOn);
  if (!src && !m.node) return null;
  const h = slot.h * H;
  const w = h * (m.node ? stage.figAspect ?? 1 : aspect);
  const left = slot.cx * W - w / 2;
  const top = slot.top * H;
  const float = slot.role === 'fly' || stage.figures === 'dedicated' && !!stage.floaters;
  return (
    <>
      {isOwn && (
        // the own mark: a thin double ring of pale ink on the floor round the feet (painted, not lit)
        <i
          aria-hidden
          data-testid="ac-own-ring"
          className="pointer-events-none absolute block rounded-[50%]"
          style={{ left: left + w * 0.06, top: top + h - h * 0.1, width: w * 0.88, height: Math.max(8, h * 0.17), border: '2px solid rgba(255,226,170,.92)', outline: '1px solid rgba(255,226,170,.5)', outlineOffset: 3, zIndex: slot.z - 1 }}
        />
      )}
      {slot.role === 'stand' && (
        <i className="pointer-events-none absolute block rounded-[50%]" style={{ left: left + w * 0.2, top: top + h - h * 0.05, width: w * 0.6, height: Math.max(4, h * 0.07), background: stage.grade?.contact ?? 'rgba(5,8,24,.45)', filter: 'blur(5px)', zIndex: slot.z - 1 }} />
      )}
      {stage.hover && <AcHover hover={stage.hover} left={left} top={top} w={w} h={h} z={slot.z} H={H} fly={slot.role === 'fly'} delay={-(slot.cx * 7 + slot.tier) % 5} move={float ? 'ac-float' : 'ac-bob'} duration={float ? `${7 + slot.tier * 1.5}s` : `${3 + slot.tier * 0.6}s`} />}
      <div
        className={`pointer-events-none absolute ${float ? 'ac-float' : 'ac-bob'}`}
        style={{ left, top, width: w, height: h, zIndex: dragging ? 95 : slot.z, animationDelay: `${-(slot.cx * 7 + slot.tier) % 5}s`, animationDuration: float ? `${7 + slot.tier * 1.5}s` : `${3 + slot.tier * 0.6}s` } as CSSProperties}
        data-testid="ac-figure"
        data-fid={m.id}
        data-dot={m.dot}
        data-role={slot.role}
        data-tier={slot.tier}
        data-own={isOwn ? '1' : undefined}
        data-mode={stage.figures}
      >
        {/* client 2026-12-13 (ミニキャラ自体も動いて): the planet's own idle (stage.idle) in place of the old little life; held
            by the finger: still */}
        <div className="ac-enter absolute inset-0"><div ref={body} className={`absolute inset-0 ${dragging || slimeOn ? '' : stage.idle ? `ac-idle-${stage.idle}` : `ac-life-${life}`}`} data-idle={slimeOn ? 'slime' : stage.idle} data-hood={hood ? '1' : undefined} data-cast={m.cast ? '1' : undefined} style={{ animationDelay: `${-((slot.cx * 13 + slot.tier * 3) % 9)}s`, animationDuration: stage.idle ? `${IDLE_SECONDS[stage.idle] * (1 + slot.tier * 0.12 + ((slot.cx * 7) % 1) * 0.2)}s` : undefined, transformOrigin: '50% 90%' }}>
        {m.node ? (
          <div className="absolute inset-0" style={{ filter: acCrowdFilter(stage, slot.tier) }}>{m.node}</div>
        ) : m.draw && src ? (
          <>
            {/* the picture's own shape, measured (its drawing — the wings, the bubble — fills the same box) */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" aria-hidden className="pointer-events-none absolute h-px w-px opacity-0" onLoad={(e) => setAspect(e.currentTarget.naturalWidth / Math.max(1, e.currentTarget.naturalHeight))} />
            <div className="absolute inset-0" style={{ filter: acCrowdFilter(stage, slot.tier) }}>{m.draw(src)}</div>
          </>
        ) : (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src!}
              alt=""
              draggable={false}
              onLoad={(e) => setAspect(e.currentTarget.naturalWidth / Math.max(1, e.currentTarget.naturalHeight))}
              className="absolute inset-0 h-full w-full object-contain object-bottom"
              style={{ filter: acCrowdFilter(stage, slot.tier) }}
            />
            {stage.grade && <AcLit src={src!} grade={stage.figures === 'dedicated' ? { ...stage.grade, tintK: 0, shadeK: stage.grade.shadeK * 0.6 } : stage.grade} depth={slot.tier} />}
          </>
        )}
        </div></div>
      </div>
      {/* shared layout round 2 (海王星：泡の中の人がタップできるように見えない): now and then a painted ink ring opens round a
          bubble, one figure after another, so the people inside read as something to touch */}
      {stage.idle === 'bubble' && !dragging && (
        <i
          aria-hidden
          className="ac-tapring pointer-events-none absolute block rounded-full"
          style={{ left: left + w / 2 - Math.max(w, h) * 0.55, top: top + h / 2 - Math.max(w, h) * 0.55, width: Math.max(w, h) * 1.1, height: Math.max(w, h) * 1.1, zIndex: slot.z + 1, animationDelay: `${1.5 + ((slot.cx * 23 + slot.tier * 5) % 9)}s` }}
        />
      )}
      <button
        type="button"
        aria-label={m.name}
        className="absolute"
        style={hitBox(left, top, w, h, H, dragging ? 95 : slot.z, W)}
        {...touch}
        onPointerDownCapture={() => {
          slime.current?.poke(0, 0.6);
          // Mercury's jelly squeezes and rings under a tap (components/mercury/JellyFigure listens)
          window.dispatchEvent(new CustomEvent('ac-figure-poke', { detail: m.id }));
        }}
        data-testid={isOwn ? 'ac-own-tap' : 'ac-tap'}
      />
      {/* client 2026-12-13 (名前タグがキャラと一緒に動く): hung under the feet of the figure as drawn now (its idle, float and drag) */}
      <AcNameTag follow={body} at={{ x: slot.cx * W, y: top + h + 1 - tagDy }} dy={1 - tagDy} name={m.name} dot={m.dot} size={tagSize(slot.tier)} opacity={tagOpacity(slot.tier)} z={60 + slot.z} H={H}>
        {isOwn && <span style={{ fontSize: '.72em', opacity: 0.85, letterSpacing: '.04em' }}>（じぶん）</span>}
        {m.unread && <MoonLetter size={14} label="新しい便り" />}
      </AcNameTag>
    </>
  );
}

/**
 * Client 2026-12-12 (Mars: keep the full-size riders, blend them as if on a UFO): under the rider's own disc a glowing
 * energy saucer in the neon palette (pulsing softly), a faint tractor-beam cone below it, shimmer rings, and the glow's
 * reflection on the wet floor. Behind the figure; static gradients (only opacity / transform animate); reduced motion:
 * still.
 */
function AcHover({ hover, left, top, w, h, z, H, fly, delay, move, duration }: { hover: NonNullable<AcStage['hover']>; left: number; top: number; w: number; h: number; z: number; H: number; fly: boolean; delay: number; move: string; duration: string }) {
  const cx = left + w / 2;
  const discY = top + h * 0.95;
  const sw = w * 1.05;
  // a floater's beam reaches down toward the floor; a standing one's light pools right under it
  const beamH = fly ? Math.min(h * 0.9, H - discY - 8) : h * 0.12;
  const reflY = discY + beamH;
  return (
    <>
      {beamH > 6 && (
        <i
          aria-hidden
          className="ac-beam pointer-events-none absolute block"
          style={{
            left: cx - sw * 0.32,
            top: discY,
            width: sw * 0.64,
            height: beamH,
            background: `linear-gradient(to bottom, ${hover.beam}66, ${hover.beam}18 70%, transparent)`,
            clipPath: 'polygon(30% 0, 70% 0, 100% 100%, 0 100%)',
            filter: 'blur(3px)',
            zIndex: z - 2,
            animationDelay: `${delay}s`,
          }}
        />
      )}
      <i
        aria-hidden
        className="pointer-events-none absolute block rounded-[50%]"
        style={{ left: cx - sw * 0.6, top: reflY - h * 0.03, width: sw * 1.2, height: Math.max(6, h * 0.07), background: `radial-gradient(closest-side, ${hover.neon}66, ${hover.neon}22 60%, transparent)`, filter: 'blur(6px)', zIndex: z - 3 }}
      />
      {/* the saucer rides with the figure (the same float) */}
      <div className={`pointer-events-none absolute ${move}`} style={{ left, top, width: w, height: h, zIndex: z - 1, animationDelay: `${delay}s`, animationDuration: duration }}>
        <i
          aria-hidden
          className="ac-saucer pointer-events-none absolute block rounded-[50%]"
          style={{
            left: w / 2 - sw / 2,
            top: h * 0.95 - h * 0.045,
            width: sw,
            height: Math.max(8, h * 0.09),
            background: `radial-gradient(closest-side, ${hover.core}cc, ${hover.neon}99 45%, ${hover.neon}33 75%, transparent)`,
            boxShadow: `0 0 ${Math.round(w * 0.18)}px ${hover.neon}66`,
            mixBlendMode: 'screen',
            animationDelay: `${delay}s`,
          }}
        />
        <i
          aria-hidden
          className="ac-ripple pointer-events-none absolute block rounded-[50%] border"
          style={{ left: w / 2 - sw * 0.45, top: h * 0.95 - h * 0.02, width: sw * 0.9, height: Math.max(6, h * 0.05), borderColor: `${hover.core}88`, animationDelay: `${delay}s` }}
        />
      </div>
    </>
  );
}

/** the touch of a member on the home: a tap opens, a 9 px move drags them, a long press (still) peeks */
export type TouchHandlers = {
  onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onContextMenu: (e: React.MouseEvent) => void;
  onClick: () => void;
};
/** the drag threshold of the homes of before (isDrag: a 9 px move) */
const DRAG_PX = 9;
function useTouch(
  onOpen: (id: string) => void,
  onPeek: ((id: string) => void) | undefined,
  onMove: (id: string, dx: number, dy: number) => void,
  base: (id: string) => { dx: number; dy: number },
) {
  const st = useRef<{ id: string; pid: number; x: number; y: number; bx: number; by: number; moved: boolean; held: boolean; timer?: number } | null>(null);
  const skip = useRef<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const make = (id: string): TouchHandlers => ({
    onPointerDown: (e) => {
      if (e.button > 0 || !e.isPrimary) return;
      const b = base(id);
      skip.current = null;
      st.current = { id, pid: e.pointerId, x: e.clientX, y: e.clientY, bx: b.dx, by: b.dy, moved: false, held: false };
      if (onPeek)
        st.current.timer = window.setTimeout(() => {
          const d = st.current;
          if (!d || d.moved || d.id !== id) return;
          d.held = true;
          onPeek(id);
        }, 520);
    },
    onPointerMove: (e) => {
      const d = st.current;
      if (!d || d.id !== id || d.pid !== e.pointerId || d.held) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) >= DRAG_PX) {
        d.moved = true;
        window.clearTimeout(d.timer);
        setActive(id);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // a synthetic event has no capture
        }
      }
      if (d.moved) onMove(id, d.bx + dx, d.by + dy);
    },
    onPointerUp: (e) => {
      const d = st.current;
      if (!d || d.id !== id || d.pid !== e.pointerId) return;
      window.clearTimeout(d.timer);
      if (d.moved || d.held) skip.current = id;
      st.current = null;
      setActive(null);
    },
    onPointerCancel: () => {
      const d = st.current;
      if (d) window.clearTimeout(d.timer);
      st.current = null;
      setActive(null);
    },
    onContextMenu: (e) => e.preventDefault(),
    onClick: () => {
      if (skip.current === id) {
        skip.current = null;
        return;
      }
      onOpen(id);
    },
  });
  return Object.assign(make, { active });
}

/** client 2026-12-13: each idle's loop (seconds; a little longer the farther, varied per spot so no two move together) */
const IDLE_SECONDS: Record<NonNullable<AcStage['idle']>, number> = { hop: 2.6, flutter: 21, glide: 12, sway: 9, balloon: 11, bubble: 10, page: 8, hover: 7 };

const AC_CSS = `
@keyframes ac-cspin{to{transform:rotate(360deg)}}
@keyframes ac-cbreathe{0%,100%{opacity:.78}50%{opacity:1}}
@keyframes ac-glint{0%,62%,100%{opacity:.12;transform:scale(.6)}8%{opacity:1;transform:scale(1.25)}22%{opacity:.35;transform:scale(.85)}}
@keyframes ac-pillar{0%,100%{opacity:.45;transform:scaleX(.92)}50%{opacity:.85;transform:scaleX(1.04)}}
@keyframes ac-cmote{0%{opacity:0;transform:translateY(0) scale(.8)}18%{opacity:1}100%{opacity:0;transform:translateY(-120px) scale(.4)}}
.ac-glint{animation:ac-glint 3.2s ease-in-out infinite;opacity:.12}
.ac-pillar{animation:ac-pillar 5.5s ease-in-out infinite;transform-origin:50% 100%}
.ac-cmote{animation:ac-cmote 5s ease-out infinite;opacity:0}
.ac-cspin{animation:ac-cspin 40s linear infinite}
.ac-cbreathe{animation:ac-cbreathe 6s ease-in-out infinite}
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
@keyframes ac-life-drift{0%,100%{transform:translate(0,0)}25%{transform:translate(5px,-2px)}50%{transform:translate(-3px,1px)}75%{transform:translate(-6px,-2px)}}
@keyframes ac-life-sail{0%,100%{transform:translateX(-12px) rotate(-2deg)}50%{transform:translateX(12px) rotate(2deg)}}
@keyframes ac-life-floor{0%,100%{transform:translateX(-4px) rotate(-7deg)}50%{transform:translateX(4px) rotate(7deg)}}
@keyframes ac-enter{from{opacity:0;transform:translateY(10px) scale(.94)}to{opacity:1;transform:none}}
.ac-enter{animation:ac-enter .7s ease-out both}
@keyframes ac-tapring{0%{opacity:0;transform:scale(.78) rotate(0deg)}4%{opacity:.75}16%{opacity:0;transform:scale(1.22) rotate(14deg)}100%{opacity:0;transform:scale(1.22) rotate(14deg)}}
.ac-tapring{opacity:0;border:3px solid rgba(232,246,255,.9);border-left-color:rgba(160,214,232,.8);border-bottom-width:4px;animation:ac-tapring 9s cubic-bezier(.2,.7,.3,1) infinite;-webkit-mask-image:conic-gradient(from 20deg,#000 0 68deg,transparent 84deg 98deg,#000 112deg 236deg,rgba(0,0,0,.45) 250deg,transparent 268deg 284deg,#000 300deg);mask-image:conic-gradient(from 20deg,#000 0 68deg,transparent 84deg 98deg,#000 112deg 236deg,rgba(0,0,0,.45) 250deg,transparent 268deg 284deg,#000 300deg);filter:drop-shadow(0 1px 1px rgba(10,30,60,.55))}
.ac-life-drift{animation:ac-life-drift 9s ease-in-out infinite}
.ac-life-sail{animation:ac-life-sail 11s ease-in-out infinite}
.ac-life-floor{animation:ac-life-floor 4.6s ease-in-out infinite}
[data-testid=ac-tap]{touch-action:none;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
@keyframes ac-aura{0%,100%{opacity:.75;transform:scale(1)}50%{opacity:1;transform:scale(1.03)}}
@keyframes ac-mote{0%{opacity:0;transform:translateY(0)}20%{opacity:.9}100%{opacity:0;transform:translateY(-70px)}}
@keyframes ac-rune{to{stroke-dashoffset:-60}}
.ac-aura{animation:ac-aura 6s ease-in-out infinite}
.ac-mote{animation:ac-mote 6s ease-out infinite;opacity:0}
.ac-rune{animation:ac-rune 9s linear infinite}
@keyframes ac-saucer{0%,100%{opacity:.8;transform:scaleX(1)}50%{opacity:1;transform:scaleX(1.06)}}
@keyframes ac-beam{0%,100%{opacity:.55}50%{opacity:.9}}
@keyframes ac-ripple{0%{opacity:.7;transform:scale(.7)}100%{opacity:0;transform:scale(1.25)}}
.ac-saucer{animation:ac-saucer 3.4s ease-in-out infinite}
.ac-beam{animation:ac-beam 4.2s ease-in-out infinite}
.ac-ripple{animation:ac-ripple 3s ease-out infinite;opacity:0}
@keyframes ac-idle-hop{0%{transform:translateY(0) scale(1.12,.86)}9%{transform:translateY(0) scale(1,1)}55%{transform:translateY(0) scale(1,1)}63%{transform:translateY(0) scale(1.08,.92)}69%{transform:translateY(-4px) scale(.92,1.1)}84%{transform:translateY(-30%) scale(.97,1.04)}94%{transform:translateY(-5px) scale(.96,1.06)}100%{transform:translateY(0) scale(1.12,.86)}}
@keyframes ac-idle-flutter{0%,100%{transform:translate(0,0) rotate(-3deg)}17%{transform:translate(38px,-22px) rotate(4deg)}33%{transform:translate(62px,6px) rotate(-2deg)}50%{transform:translate(24px,30px) rotate(3deg)}67%{transform:translate(-30px,14px) rotate(-4deg)}83%{transform:translate(-48px,-18px) rotate(2deg)}}
@keyframes ac-idle-glide{0%,100%{transform:translate(-16px,0) rotate(-3deg)}25%{transform:translate(0,-5px) rotate(0)}50%{transform:translate(16px,0) rotate(3deg)}75%{transform:translate(0,4px) rotate(0)}}
@keyframes ac-idle-sway{0%,100%{transform:translate(-10px,0) rotate(-2deg)}50%{transform:translate(10px,-6px) rotate(2deg)}}
@keyframes ac-idle-balloon{0%,100%{transform:translate(0,0) rotate(-1.5deg)}30%{transform:translate(6px,-18px) rotate(1deg)}60%{transform:translate(-4px,-8px) rotate(2deg)}80%{transform:translate(-8px,-14px) rotate(-1deg)}}
@keyframes ac-idle-bubble{0%,100%{transform:translate(0,0) scale(1,1)}25%{transform:translate(8px,-10px) scale(1.03,.97)}50%{transform:translate(-2px,-18px) scale(.97,1.03)}75%{transform:translate(-9px,-7px) scale(1.02,.98)}}
@keyframes ac-idle-page{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-12px) rotate(3deg)}}
@keyframes ac-idle-hover{0%,100%{transform:translate(0,0) rotate(-2.5deg)}22%{transform:translate(5px,-9px) rotate(-.5deg)}48%{transform:translate(8px,-3px) rotate(2.5deg)}70%{transform:translate(1px,-12px) rotate(1deg)}86%{transform:translate(-5px,-4px) rotate(-1.5deg)}}
@keyframes ac-moonfloat{0%,100%{transform:translate(0,0) rotate(-1deg)}20%{transform:translate(6px,-14px) rotate(1deg)}45%{transform:translate(-4px,-22px) rotate(2.5deg)}70%{transform:translate(-9px,-6px) rotate(-1.5deg)}85%{transform:translate(-3px,4px) rotate(-.5deg)}}
.ac-idle-hop{animation:ac-idle-hop 2.6s linear infinite;transform-origin:50% 100%!important;will-change:transform}
.ac-idle-flutter{animation:ac-idle-flutter 21s ease-in-out infinite;will-change:transform}
.ac-idle-glide{animation:ac-idle-glide 12s ease-in-out infinite;will-change:transform}
.ac-idle-sway{animation:ac-idle-sway 9s ease-in-out infinite;will-change:transform}
.ac-idle-balloon{animation:ac-idle-balloon 11s ease-in-out infinite;will-change:transform}
.ac-idle-bubble{animation:ac-idle-bubble 10s ease-in-out infinite;will-change:transform}
.ac-idle-page{animation:ac-idle-page 8s ease-in-out infinite;will-change:transform}
.ac-idle-hover{animation:ac-idle-hover 7s ease-in-out infinite;will-change:transform}
.ac-moonfloat{animation:ac-moonfloat 13s ease-in-out infinite;will-change:transform}
@media (prefers-reduced-motion: reduce){.ac-idle-hop,.ac-idle-flutter,.ac-idle-glide,.ac-idle-sway,.ac-idle-balloon,.ac-idle-bubble,.ac-idle-page,.ac-idle-hover,.ac-moonfloat,.ac-pillar,.ac-cspin,.ac-cbreathe,.ac-enter,.ac-life-drift,.ac-life-sail,.ac-life-floor,.ac-float,.ac-bob,.ac-twinkle,.ac-spin,.ac-shimmer,.ac-rays,.ac-wave,.ac-flicker,.ac-aura,.ac-rune,.ac-saucer,.ac-beam{animation:none}.ac-rise,.ac-mote,.ac-ripple,.ac-glint,.ac-cmote,.ac-tapring{animation:none;opacity:0}}
`;

/**
 * Stage 2 leftover (2026-12-14: the inviter stands under Bati's corner on every home): a figure's tap area never takes
 * Bati's corner (the keys and Bati, lib/planetTemplate/viewport batiBox, with a small pad) — the corner is cut out of
 * the area (clip-path also cuts where a touch lands), the rest of the figure stays tappable.
 */
export function clearOfBati(x: number, y: number, w: number, h: number, W: number, H: number): string | undefined {
  const B = batiBox(W, H);
  const pad = BATI_PAD;
  const l = Math.max(x, B.l - pad) - x;
  const t = Math.max(y, B.t - pad) - y;
  const r = Math.min(x + w, W) - x;
  const b = Math.min(y + h, H) - y;
  if (l >= w || t >= h || r <= l || b <= t || B.l - pad >= x + w || B.t - pad >= y + h) return undefined;
  // the corner reaches the area's right and bottom edges (it sits at the screen's bottom right): an L-shaped area
  const px = (v: number) => `${Math.max(0, v).toFixed(1)}px`;
  return `polygon(0 0, 100% 0, 100% ${px(t)}, ${px(l)} ${px(t)}, ${px(l)} 100%, 0 100%)`;
}
