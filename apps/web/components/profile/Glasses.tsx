'use client';

import { FACE_BOXES, ART } from '@/lib/moonchat/faceBoxes';
import { GLASSES_IDS, type GlassesId } from '@/lib/profile/glasses';
import { useContext } from 'react';
import { STAND_IN_FIGURE, StandInCtx } from './theme';
import type { EarId } from '@/lib/profile/ears';
import type { MaskId } from '@/lib/profile/masks';

/**
 * 「おしのびグラス」: eight hand-drawn sunglasses as inline SVG, in the chibi art's own pixel units (the eyes are 82 px apart on the 512x768 art), so they sit on any face
 * by translating to its eye line (lib/moonchat/faceBoxes). Brush look: a round-capped dark frame, a dark lens with a small pale glint, a faint second dry stroke.
 * No glow, no gradients.
 */
const FRAME = '#1d1633';
const GOLD = '#d9b45a', IVORY = '#f1e8d2', INDIGO = '#2b2f6b', VERM = '#c4473a';
const star = (() => { const p: string[] = []; for (let i = 0; i < 10; i++) { const r = i % 2 ? 14 : 33, a = -Math.PI / 2 + (i * Math.PI) / 5; p.push(`${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r + 2).toFixed(1)}`); } return `M${p.join('L')}Z`; })();
const hex = 'M-30 0L-15 -26L15 -26L30 0L15 26L-15 26Z';
const LENS: Partial<Record<GlassesId, { d: string; mirror?: boolean }>> = {
  round: { d: 'M-29 0a29 29 0 1 0 58 0a29 29 0 1 0 -58 0Z' },
  square: { d: 'M-20 -23H20Q28 -23 28 -15V15Q28 23 20 23H-20Q-28 23 -28 15V-15Q-28 -23 -20 -23Z' },
  cat: { d: 'M-33 -27Q-8 -19 24 -17Q31 0 19 12Q4 22 -14 15Q-30 7 -33 -27Z', mirror: true },
  hexagon: { d: hex },
  heart: { d: 'M0 22C-34 -2 -28 -27 -11 -23C-5 -21.500 0 -17 0 -12C0 -17 5 -21.500 11 -23C28 -27 34 -2 0 22Z' },
  star: { d: star },
  oval: { d: 'M-23 0a23 15 0 1 0 46 0a23 15 0 1 0 -46 0Z' },
};

export function GlassesShape({ id, lens = '#262a5c' }: { id: GlassesId; lens?: string }) {
  if (id.startsWith('xl-')) return <BigGlasses base={id.slice(3)} lens={lens} />;
  const common = { stroke: FRAME, strokeWidth: 5.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const rim = { stroke: GOLD, strokeWidth: 1.6, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, opacity: 0.9 };
  const glint = (x: number, y: number) => <path d={`M${x} ${y}l9 -9M${x + 8} ${y + 4}l6 -6`} fill="none" stroke="#fff6de" strokeOpacity={0.5} strokeWidth={3} strokeLinecap="round" />;
  if (id === 'visor') {
    const d = 'M-70 -20H70Q84 -20 84 -4V6Q84 20 70 20H-70Q-84 20 -84 6V-4Q-84 -20 -70 -20Z';
    return (
      <g>
        <path d="M-80 -4L-97 -2M80 -4L97 -2" fill="none" {...common} strokeWidth={4.5} />
        <path d={d} fill={lens} {...common} /><path d={d} {...rim} transform="scale(.96 .9)" />
        {glint(-60, 6)}{glint(14, 6)}
      </g>
    );
  }
  const l = LENS[id]!;
  const lensAt = (sx: 1 | -1) => (
    <g transform={`translate(${41 * sx} 0)${l.mirror && sx === 1 ? ' scale(-1 1)' : ''}`}>
      <path d={l.d} fill={lens} {...common} /><path d={l.d} {...rim} transform="scale(.88)" />
      {glint(-16, 4)}
    </g>
  );
  return (
    <g>
      <path d="M-70 -3L-97 -1M70 -3L97 -1" fill="none" {...common} strokeWidth={4.5} />
      <path d="M-13 -5Q0 -12 13 -5" fill="none" {...common} strokeWidth={4.5} />
      <path d="M-13 -5Q0 -12 13 -5" fill="none" stroke={GOLD} strokeWidth={1.4} />
      {lensAt(-1)}{lensAt(1)}
    </g>
  );
}

/** oversized / chunky frames: the same lens shapes scaled up (frame scales with them, so they read as thick), lenses nearly touching */
function BigGlasses({ base, lens }: { base: string; lens: string }) {
  const common = { stroke: FRAME, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (base === 'wrap') {
    const d = 'M-70 -20H70Q84 -20 84 -4V6Q84 20 70 20H-70Q-84 20 -84 6V-4Q-84 -20 -70 -20Z';
    return (
      <g transform="scale(1.2 1.75) translate(0 -2)">
        <path d="M-80 -4L-92 -2M80 -4L92 -2" fill="none" {...common} strokeWidth={4} />
        <path d={d} fill={lens} {...common} strokeWidth={4.5} /><path d={d} fill="none" stroke={GOLD} strokeWidth={1.2} transform="scale(.96 .9)" />
        <path d="M-60 6l9-9M-52 10l6-6M14 6l9-9" fill="none" stroke="#fff6de" strokeOpacity={0.5} strokeWidth={2.6} strokeLinecap="round" />
      </g>
    );
  }
  const l = LENS[base as GlassesId]!; const k = 1.75, off = 54;
  const one = (sx: 1 | -1) => (
    <g transform={`translate(${off * sx} 2) scale(${k})${l.mirror && sx === 1 ? ' scale(-1 1)' : ''}`}>
      <path d={l.d} fill={lens} {...common} strokeWidth={5.2} /><path d={l.d} fill="none" stroke={GOLD} strokeWidth={1.3} transform="scale(.88)" />
      <path d="M-16 4l9-9M-8 8l6-6" fill="none" stroke="#fff6de" strokeOpacity={0.5} strokeWidth={2.8} strokeLinecap="round" />
    </g>
  );
  return <g><path d="M-96 0L-112 3M96 0L112 3" fill="none" {...common} strokeWidth={6} />{one(-1)}{one(1)}</g>;
}

/* ---- animal ears (left ear drawn, the right one is its mirror) ---- */
type Ear = { kind: 'pointed' | 'floppy' | 'long' | 'round' | 'tuft' | 'sheep' | 'leaf'; fill: string; inner?: string; r?: number };
const EARS: Record<EarId, Ear> = {
  dog: { kind: 'floppy', fill: '#a8662f' }, cat: { kind: 'pointed', fill: '#b5a089', inner: '#f3a9b4' }, bear: { kind: 'round', fill: '#8d5b30', inner: '#d9a877' },
  rabbit: { kind: 'long', fill: '#efe1cf', inner: '#f4b0bb' }, deer: { kind: 'leaf', fill: '#c98f5a', inner: '#f3b7b0' }, sheep: { kind: 'sheep', fill: '#f1e8d2', inner: '#e6a39c' },
  wolf: { kind: 'pointed', fill: '#8b909c', inner: '#d8d4cc' }, hamster: { kind: 'round', fill: '#d9a45f', inner: '#f3c9c0', r: 20 }, koala: { kind: 'round', fill: '#b9bcc4', inner: '#f0e2e0', r: 30 }, tiger: { kind: 'round', fill: '#e8923a', inner: '#fff0d6', r: 22 },
};
function EarArt({ e }: { e: Ear }) {
  const st = { stroke: FRAME, strokeWidth: 4.5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  const r = e.r ?? 26;
  switch (e.kind) {
    case 'pointed': return <g><path d="M-22 24L-8 -42L26 14Z" fill={e.fill} {...st} />{e.inner && <path d="M-12 14L-6 -22L12 8Z" fill={e.inner} />}</g>;
    case 'floppy': return <g><path d="M-14 -8C-42 4-36 52-8 56C12 54 20 24 14 -10Z" fill={e.fill} {...st} /></g>;
    case 'long': return <g><path d="M-16 26C-30 -20-14 -68 2 -66C18 -64 20 -16 12 26Z" fill={e.fill} {...st} />{e.inner && <path d="M-8 18C-15 -14-6 -46 2 -46C10 -44 10 -12 5 18Z" fill={e.inner} />}</g>;
    case 'sheep': return <g><path d="M-20 -14C-52 -30-58 12-34 18C-48 40-14 52-8 28" fill={e.fill} {...st} /><path d="M-12 4C-36 4-34 34-10 38C4 34 12 14 8 0Z" fill={e.fill} {...st} />{e.inner && <path d="M-6 12C-18 14-18 28-8 30C-2 26 0 18 -2 12Z" fill={e.inner} />}</g>;
    case 'leaf': return <g><path d="M-18 26C-40 6-34 -34-8 -52C14 -44 24 -6 14 26Z" fill={e.fill} {...st} />{e.inner && <path d="M-10 16C-24 2-20 -24-6 -36C8 -28 12 -4 6 16Z" fill={e.inner} />}</g>;
    case 'tuft': return <g><path d="M-18 24L-16 -32L-2 -10L12 -36L20 24Z" fill={e.fill} {...st} /></g>;
    default: return <g><circle cx="0" cy={-8} r={r} fill={e.fill} {...st} />{e.inner && <circle cx="0" cy={-6} r={r * 0.55} fill={e.inner} />}</g>;
  }
}
export function EarsShape({ id }: { id: EarId }) {
  const e = EARS[id as keyof typeof EARS]; if (!e) return null;
  return (
    <g>
      <g transform="translate(-70 -124) rotate(-16)"><EarArt e={e} /></g>
      <g transform="translate(70 -124) scale(-1 1) rotate(-16)"><EarArt e={e} /></g>
    </g>
  );
}

/* ---- full-face masks (local coords, origin = the eye midpoint; the face is about 150 wide and spans y -80 .. 126). Palette: ivory, indigo, gold, vermilion, ink: calm, a little formal (noh / kabuki / festival), not cute ---- */
const EGG = 'M0 -80C44 -80 74 -44 74 6C74 66 42 124 0 126C-42 124 -74 66 -74 6C-74 -44 -44 -80 0 -80Z';
export function MaskShape({ id }: { id: MaskId }) {
  const st = { stroke: FRAME, strokeWidth: 4.5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  const pair = (d: string, fill = FRAME, extra?: { stroke?: string; sw?: number }) => <>
    <path d={d} fill={fill} stroke={extra?.stroke} strokeWidth={extra?.sw} strokeLinejoin="round" /><path d={d} fill={fill} stroke={extra?.stroke} strokeWidth={extra?.sw} strokeLinejoin="round" transform="scale(-1 1)" />
  </>;
  const almond = 'M-56 4Q-38 -14 -16 4Q-36 14 -56 4Z';
  const brush = (d: string, c: string, w = 5) => <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" />;
  switch (id) {
    case 'kitsune': return (
      <g>
        <path d="M-68 -40L-62 -112L-16 -74Z" fill={IVORY} {...st} /><path d="M68 -40L62 -112L16 -74Z" fill={IVORY} {...st} />
        <path d="M-58 -92L-55 -72L-42 -80Z" fill={VERM} /><path d="M58 -92L55 -72L42 -80Z" fill={VERM} />
        <path d={EGG} fill={IVORY} {...st} />
        <path d="M0 -66L7 -44L0 -26L-7 -44Z" fill={VERM} />
        {pair(almond, FRAME)}{pair('M-60 0Q-38 -20 -12 2', 'none', { stroke: VERM, sw: 3.5 })}
        {pair('M-66 40Q-48 38 -30 46M-68 56Q-50 54 -32 60', 'none', { stroke: VERM, sw: 5 })}
        <path d="M-6 56Q0 60 6 56" fill="none" stroke={FRAME} strokeWidth={4} strokeLinecap="round" /><circle cx="0" cy="50" r="5" fill={FRAME} />
      </g>);
    case 'oni': return (
      <g>
        <path d="M-46 -66L-38 -124L-12 -76Z" fill={GOLD} {...st} /><path d="M46 -66L38 -124L12 -76Z" fill={GOLD} {...st} />
        <path d={EGG} fill={VERM} {...st} />
        {brush('M-62 -18L-14 -6M62 -18L14 -6', FRAME, 9)}
        {pair('M-52 6Q-36 -8 -18 6Q-36 16 -52 6Z', GOLD)}<circle cx="-35" cy="5" r="4.5" fill={FRAME} /><circle cx="35" cy="5" r="4.5" fill={FRAME} />
        <path d="M-34 84Q0 98 34 84" fill="none" {...st} /><path d="M-24 88L-19 102L-12 90Z M24 88L19 102L12 90Z" fill={IVORY} stroke={FRAME} strokeWidth={2.5} strokeLinejoin="round" />
        <circle cx="0" cy="-52" r="4" fill={GOLD} /><circle cx="-14" cy="-44" r="3" fill={GOLD} /><circle cx="14" cy="-44" r="3" fill={GOLD} />
      </g>);
    case 'smile': return (
      <g>
        <path d={EGG} fill={IVORY} {...st} />
        <path d="M-70 -20Q-40 -76 0 -70Q40 -76 70 -20Q40 -50 0 -46Q-40 -50 -70 -20Z" fill={INDIGO} stroke={FRAME} strokeWidth={4} strokeLinejoin="round" />
        {pair('M-56 6Q-38 -10 -18 6', 'none', { stroke: FRAME, sw: 4.5 })}
        <path d="M-18 66Q0 78 18 66" fill="none" stroke={VERM} strokeWidth={5} strokeLinecap="round" />
        <circle cx="0" cy="-30" r="4" fill={GOLD} />
      </g>);
    case 'cat': return (
      <g>
        <path d="M-70 -30L-60 -112L-14 -72Z" fill={INDIGO} {...st} /><path d="M70 -30L60 -112L14 -72Z" fill={INDIGO} {...st} />
        <path d="M-58 -92L-54 -74L-40 -80Z" fill={GOLD} /><path d="M58 -92L54 -74L40 -80Z" fill={GOLD} />
        <path d={EGG} fill={INDIGO} {...st} />
        {pair('M-56 4Q-38 -14 -16 4Q-36 14 -56 4Z', GOLD)}{pair('M-36 -8Q-34 4 -36 14', 'none', { stroke: FRAME, sw: 4.5 })}
        <path d="M-7 48L7 48L0 58Z" fill={GOLD} />
        {pair('M-68 66L-30 64M-66 82L-30 74', 'none', { stroke: GOLD, sw: 3 })}
      </g>);
    case 'moon': return (
      <g>
        <path d={EGG} fill={INDIGO} {...st} />
        <path d="M8 -66a24 24 0 1 0 14 40a19 19 0 0 1 -14 -40z" fill={GOLD} stroke={FRAME} strokeWidth={3} />
        {pair(almond, IVORY)}<circle cx="-35" cy="4" r="4.5" fill={FRAME} /><circle cx="35" cy="4" r="4.5" fill={FRAME} />
        <circle cx="-48" cy="52" r="3" fill={GOLD} /><circle cx="42" cy="66" r="3.5" fill={GOLD} /><circle cx="12" cy="98" r="3" fill={GOLD} /><circle cx="-22" cy="84" r="2.4" fill={GOLD} />
      </g>);
    case 'star': return (
      <g>
        <path d={EGG} fill={GOLD} {...st} />
        <path d="M0 -70Q4 -44 22 -40Q4 -36 0 -10Q-4 -36 -22 -40Q-4 -44 0 -70Z" fill={INDIGO} stroke={FRAME} strokeWidth={3} strokeLinejoin="round" />
        {pair(almond, FRAME)}
        {pair('M-62 48Q-44 56 -28 50', 'none', { stroke: INDIGO, sw: 4.5 })}
        <path d="M-14 82Q0 90 14 82" fill="none" stroke={FRAME} strokeWidth={4.5} strokeLinecap="round" />
      </g>);
    case 'rabbit': return (
      <g>
        <path d="M-52 -64C-76 -130-50 -194-34 -174C-20 -150-24 -100-26 -68Z" fill={IVORY} {...st} /><path d="M52 -64C76 -130 50 -194 34 -174C20 -150 24 -100 26 -68Z" fill={IVORY} {...st} />
        <path d="M-46 -92C-54 -130-46 -160-38 -156C-32 -142-34 -110-36 -90Z" fill="#e6a39c" /><path d="M46 -92C54 -130 46 -160 38 -156C32 -142 34 -110 36 -90Z" fill="#e6a39c" />
        <path d={EGG} fill={IVORY} {...st} />
        {pair(almond, FRAME)}{pair('M-60 0Q-38 -20 -12 2', 'none', { stroke: VERM, sw: 3 })}
        <path d="M-6 52Q0 58 6 52" fill="#e6a39c" stroke={FRAME} strokeWidth={3.5} strokeLinecap="round" />
        <path d="M0 58L0 70" stroke={FRAME} strokeWidth={4} strokeLinecap="round" />
      </g>);
    case 'domino': return (
      <g>
        <path fillRule="evenodd" d={'M-84 -6Q-62 -38 -18 -24Q0 -18 18 -24Q62 -38 84 -6Q76 30 40 24Q16 18 0 4Q-16 18 -40 24Q-76 30 -84 -6Z M-56 2Q-38 -14 -16 2Q-36 12 -56 2Z M56 2Q38 -14 16 2Q36 12 56 2Z'} fill={INDIGO} {...st} />
        <path d="M-78 -8Q-60 -30 -20 -20M78 -8Q60 -30 20 -20" fill="none" stroke={GOLD} strokeWidth={2.4} strokeLinecap="round" />
        <circle cx="0" cy="-8" r="4" fill={GOLD} />
        <path d="M84 -6Q104 -30 96 -58Q84 -36 78 -20" fill={GOLD} stroke={FRAME} strokeWidth={3} strokeLinejoin="round" />
      </g>);
    case 'veil': return (
      <g>
        <path d="M-76 28Q0 44 76 28L70 84Q40 128 0 130Q-40 128 -70 84Z" fill={INDIGO} {...st} />
        <path d="M-70 40Q0 56 70 40" fill="none" stroke={GOLD} strokeWidth={2.6} strokeLinecap="round" />
        <path d="M0 78l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill={GOLD} />
        <path d="M-76 30L-96 20M76 30L96 20" stroke={FRAME} strokeWidth={4} strokeLinecap="round" />
      </g>);
    default: return (
      <g>
        <path d={EGG} fill={IVORY} {...st} />
        {pair(almond, FRAME)}
        <path d="M0 -76L0 -28" stroke={VERM} strokeWidth={7} strokeLinecap="round" />
        <circle cx="0" cy="44" r="4" fill={GOLD} />
      </g>);
  }
}
/** a mask drawn alone (the carousel item) */
export function MaskArt({ id, size }: { id: MaskId; size: number }) {
  return <svg width={size} height={size} viewBox="-112 -196 224 340" data-mask={id} aria-hidden><MaskShape id={id} /></svg>;
}

/** the glasses alone (a row item) */
export function GlassesIcon({ id, size, lens }: { id: GlassesId; size: number; lens?: string }) {
  const big = id.startsWith('xl-');
  return <svg width={size} height={size * 0.5} viewBox={big ? '-124 -56 248 112' : '-108 -40 216 80'} aria-hidden data-glasses-icon={id}><GlassesShape id={id} lens={lens} /></svg>;
}
/** a pair of ears alone (a row item) */
export function EarsIcon({ id, size }: { id: EarId; size: number }) {
  return <svg width={size} height={size * 0.62} viewBox="-120 -180 240 150" aria-hidden data-ears-icon={id}><g transform="translate(0 -4)"><EarsShape id={id} /></g></svg>;
}

export type Acc = { glasses?: GlassesId | null; wear?: 'eyes' | 'forehead'; ears?: EarId | null; mask?: MaskId | null; lens?: string };
/** everything worn on a figure, drawn in art px at the figure's eye line */
export function Accessories({ acc, figure = STAND_IN_FIGURE, scale = 0.92 }: { acc: Acc; figure?: string; scale?: number }) {
  const fb = FACE_BOXES[figure] ?? FACE_BOXES[STAND_IN_FIGURE];
  const cx = (fb.eye[0] + fb.eye[2]) / 2, cy = (fb.eye[1] + fb.eye[3]) / 2, tilt = (Math.atan2(fb.eye[3] - fb.eye[1], fb.eye[2] - fb.eye[0]) * 180) / Math.PI;
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${tilt.toFixed(2)}) scale(${scale})`}>
      {acc.ears && <EarsShape id={acc.ears} />}
      {acc.mask && <MaskShape id={acc.mask} />}
      {!acc.mask && acc.glasses && <g transform={acc.wear === 'forehead' ? 'translate(0 -84) rotate(-6)' : undefined} data-wear={acc.wear ?? 'eyes'}><GlassesShape id={acc.glasses} lens={acc.lens} /></g>}
    </g>
  );
}

/** the head of a figure, cropped round, with what is worn on it (`tall` = a taller window that includes the top of the head, for the ears) */
export function FaceCrop({ size, acc, figure: figureProp, tall = false, style }: { size: number; acc?: Acc; figure?: string; tall?: boolean; style?: React.CSSProperties }) {
  const figure = figureProp ?? useContext(StandInCtx);
  const fb = FACE_BOXES[figure] ?? FACE_BOXES[STAND_IN_FIGURE];
  const cx = (fb.eye[0] + fb.eye[2]) / 2, cy = (fb.eye[1] + fb.eye[3]) / 2;
  const win = tall ? 330 : 250, k = size / win, wcx = cx, wcy = tall ? cy - 30 : cy - 6;
  return (
    <div style={{ position: 'relative', width: size, height: size, borderRadius: '50%', overflow: 'hidden', background: '#f3e4c2', flex: 'none', ...style }}>
      <div style={{ position: 'absolute', width: ART.w * k, height: ART.h * k, left: -(wcx - win / 2) * k, top: -(wcy - win / 2) * k }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/lab/chibi2d/${figure}.webp`} alt="" draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
        {acc && (
          <svg viewBox={`0 0 ${ART.w} ${ART.h}`} width="100%" height="100%" style={{ position: 'absolute', inset: 0 }} data-glasses={acc.glasses ?? ''} data-ears={acc.ears ?? ''} aria-hidden>
            <Accessories acc={acc} figure={figure} scale={1} />
          </svg>
        )}
      </div>
    </div>
  );
}
export { GLASSES_IDS };
