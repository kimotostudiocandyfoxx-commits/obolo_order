'use client';

import { FACE_BOXES, ART } from '@/lib/moonchat/faceBoxes';
import { GLASSES_IDS, type GlassesId } from '@/lib/profile/glasses';
import { STAND_IN_FIGURE } from './theme';
import type { AnimalId } from '@/lib/profile/animals';
import type { MaskId } from '@/lib/profile/masks';

/**
 * 「おしのびグラス」: eight hand-drawn sunglasses as inline SVG, in the chibi art's own pixel units (the eyes are 82 px apart on the 512x768 art), so they sit on any face
 * by translating to its eye line (lib/moonchat/faceBoxes). Brush look: a round-capped dark frame, a dark lens with a small pale glint, a faint second dry stroke.
 * No glow, no gradients.
 */
const FRAME = '#1d1633';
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

export function GlassesShape({ id, lens = '#2a2350' }: { id: GlassesId; lens?: string }) {
  const common = { stroke: FRAME, strokeWidth: 6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (id === 'visor') {
    return (
      <g>
        <path d="M-80 -4L-97 -2M80 -4L97 -2" fill="none" {...common} strokeWidth={5} />
        <path d="M-70 -20H70Q84 -20 84 -4V6Q84 20 70 20H-70Q-84 20 -84 6V-4Q-84 -20 -70 -20Z" fill={lens} {...common} />
        <path d="M-60 -11H-26" fill="none" stroke="#fff6de" strokeOpacity={0.55} strokeWidth={3.5} strokeLinecap="round" />
      </g>
    );
  }
  const l = LENS[id]!;
  const lensAt = (sx: 1 | -1) => (
    <g transform={`translate(${41 * sx} 0)${l.mirror && sx === 1 ? ' scale(-1 1)' : ''}`}>
      <path d={l.d} fill={lens} {...common} />
      <path d="M-15 -9Q-11 -14 -3 -14" fill="none" stroke="#fff6de" strokeOpacity={0.55} strokeWidth={3.5} strokeLinecap="round" transform={l.mirror ? '' : ''} />
    </g>
  );
  return (
    <g>
      <path d="M-70 -3L-97 -1M70 -3L97 -1" fill="none" {...common} strokeWidth={5} />
      <path d="M-13 -5Q0 -12 13 -5" fill="none" {...common} strokeWidth={5} />
      {lensAt(-1)}{lensAt(1)}
    </g>
  );
}

/* ---- animal ears (left ear drawn, the right one is its mirror) ---- */
type Ear = { kind: 'pointed' | 'floppy' | 'long' | 'round' | 'tuft'; fill: string; inner?: string; r?: number };
const EARS: Record<AnimalId, Ear> = {
  cat: { kind: 'pointed', fill: '#b5a089', inner: '#f3a9b4' }, dog: { kind: 'floppy', fill: '#a8662f' }, fox: { kind: 'pointed', fill: '#ec7a2b', inner: '#fff0d6' },
  rabbit: { kind: 'long', fill: '#efe1cf', inner: '#f4b0bb' }, bear: { kind: 'round', fill: '#8d5b30', inner: '#d9a877' }, panda: { kind: 'round', fill: '#25222e', inner: '#25222e' },
  penguin: { kind: 'round', fill: '#2b3150', r: 17 }, owl: { kind: 'tuft', fill: '#8a6a48' }, otter: { kind: 'round', fill: '#7a5435', inner: '#c9a57a', r: 18 },
  koala: { kind: 'round', fill: '#a4a9b4', inner: '#f0e6e6', r: 33 }, 'red-panda': { kind: 'round', fill: '#b5522a', inner: '#fff0d6' }, hedgehog: { kind: 'round', fill: '#c9a46a', r: 19 },
};
function EarArt({ e }: { e: Ear }) {
  const st = { stroke: FRAME, strokeWidth: 5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  const r = e.r ?? 26;
  switch (e.kind) {
    case 'pointed': return <g><path d="M-22 24L-8 -42L26 14Z" fill={e.fill} {...st} />{e.inner && <path d="M-12 14L-6 -22L12 8Z" fill={e.inner} />}</g>;
    case 'floppy': return <g><path d="M-14 -8C-42 4-36 52-8 56C12 54 20 24 14 -10Z" fill={e.fill} {...st} /></g>;
    case 'long': return <g><path d="M-16 26C-30 -20-14 -68 2 -66C18 -64 20 -16 12 26Z" fill={e.fill} {...st} />{e.inner && <path d="M-8 18C-15 -14-6 -46 2 -46C10 -44 10 -12 5 18Z" fill={e.inner} />}</g>;
    case 'tuft': return <g><path d="M-18 24L-16 -32L-2 -10L12 -36L20 24Z" fill={e.fill} {...st} /></g>;
    default: return <g><circle cx="0" cy={-8} r={r} fill={e.fill} {...st} />{e.inner && <circle cx="0" cy={-6} r={r * 0.55} fill={e.inner} />}</g>;
  }
}
export function EarsShape({ id }: { id: AnimalId }) {
  const e = EARS[id]; if (!e) return null;
  return (
    <g>
      <g transform="translate(-68 -112) rotate(-16)"><EarArt e={e} /></g>
      <g transform="translate(68 -112) scale(-1 1) rotate(-16)"><EarArt e={e} /></g>
    </g>
  );
}

/* ---- full-face masks (local coords, origin = the eye midpoint; the face is about 170 wide and spans y -78 .. 126) ---- */
const EGG = 'M0 -78C50 -78 84 -42 84 10C84 70 46 126 0 126C-46 126 -84 70 -84 10C-84 -42 -50 -78 0 -78Z';
export function MaskShape({ id }: { id: MaskId }) {
  const st = { stroke: FRAME, strokeWidth: 6, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  const eyes = (d: string, fill = FRAME) => <><path d={d} fill={fill} /><path d={d} fill={fill} transform="scale(-1 1)" /></>;
  const slit = 'M-62 -2Q-42 -16 -20 4Q-42 8 -62 -2Z';
  switch (id) {
    case 'kitsune': return (
      <g>
        <path d="M-74 -46L-64 -118L-20 -72Z" fill="#fff6de" {...st} /><path d="M74 -46L64 -118L20 -72Z" fill="#fff6de" {...st} />
        <path d="M-62 -92L-58 -70L-44 -78Z" fill="#e0553a" /><path d="M62 -92L58 -70L44 -78Z" fill="#e0553a" />
        <path d={EGG} fill="#fff6de" {...st} />
        <path d="M-70 40L-34 48M-72 58L-36 62M72 40L36 48M74 58L38 62" stroke="#e0553a" strokeWidth={6} strokeLinecap="round" fill="none" />
        <path d="M0 -62L8 -36L0 -22L-8 -36Z" fill="#e0553a" />
        {eyes(slit)}<circle cx="0" cy="56" r="8" fill="#e0553a" /><path d="M-18 92Q0 104 18 92" stroke={FRAME} strokeWidth={5} fill="none" strokeLinecap="round" />
      </g>);
    case 'oni': return (
      <g>
        <path d="M-52 -66L-42 -122L-14 -76Z" fill="#fff6de" {...st} /><path d="M52 -66L42 -122L14 -76Z" fill="#fff6de" {...st} />
        <path d={EGG} fill="#d8503a" {...st} />
        <path d="M-70 -22L-16 -6M70 -22L16 -6" stroke={FRAME} strokeWidth={11} strokeLinecap="round" />
        {eyes('M-58 6a17 12 0 1 0 34 0a17 12 0 1 0 -34 0Z', '#ffe08a')}<circle cx="-41" cy="6" r="5" fill={FRAME} /><circle cx="41" cy="6" r="5" fill={FRAME} />
        <path d="M-46 84Q0 112 46 84" fill="#2a1020" {...st} /><path d="M-30 90L-24 108L-16 94Z M30 90L24 108L16 94Z" fill="#fff6de" />
        <circle cx="-9" cy="52" r="4" fill={FRAME} /><circle cx="9" cy="52" r="4" fill={FRAME} />
      </g>);
    case 'smile': return (
      <g>
        <path d={EGG} fill="#fff6de" {...st} />
        <path d="M-62 8Q-42 -18 -20 8M20 8Q42 -18 62 8" fill="none" {...st} />
        <circle cx="-52" cy="42" r="15" fill="#f4a0a8" /><circle cx="52" cy="42" r="15" fill="#f4a0a8" />
        <path d="M-40 62Q0 118 40 62Z" fill="#7a2a3a" {...st} />
      </g>);
    case 'cat': return (
      <g>
        <path d="M-78 -30L-66 -112L-18 -70Z" fill="#f2dcb8" {...st} /><path d="M78 -30L66 -112L18 -70Z" fill="#f2dcb8" {...st} />
        <path d="M-64 -88L-60 -68L-46 -76Z" fill="#f3a9b4" /><path d="M64 -88L60 -68L46 -76Z" fill="#f3a9b4" />
        <path d={EGG} fill="#f2dcb8" {...st} />
        {eyes('M-58 4a17 14 0 1 0 34 0a17 14 0 1 0 -34 0Z')}
        <path d="M-9 50L9 50L0 62Z" fill="#f08aa0" {...st} strokeWidth={4} />
        <path d="M-74 66L-34 70M-74 84L-34 78M74 66L34 70M74 84L34 78" stroke={FRAME} strokeWidth={4} strokeLinecap="round" />
        <path d="M-14 74Q0 86 14 74" fill="none" stroke={FRAME} strokeWidth={5} strokeLinecap="round" />
      </g>);
    case 'moon': return (
      <g>
        <path d={EGG} fill="#2c3170" {...st} />
        <path d="M6 -62a22 22 0 1 0 14 38a17 17 0 0 1 -14 -38z" fill="#fff6de" />
        {eyes('M-58 4a17 12 0 1 0 34 0a17 12 0 1 0 -34 0Z', '#fff6de')}<circle cx="-41" cy="4" r="5" fill={FRAME} /><circle cx="41" cy="4" r="5" fill={FRAME} />
        <circle cx="-52" cy="56" r="3.5" fill="#fff6de" /><circle cx="46" cy="70" r="3" fill="#fff6de" /><circle cx="14" cy="96" r="3.5" fill="#fff6de" /><circle cx="-20" cy="84" r="2.5" fill="#fff6de" />
      </g>);
    case 'star': return (
      <g>
        <path d={EGG} fill="#ffd67a" {...st} />
        <path d="M0 -70L9 -48L32 -46L14 -31L20 -9L0 -22L-20 -9L-14 -31L-32 -46L-9 -48Z" fill="#e0553a" {...st} strokeWidth={4} />
        {eyes('M-58 6a15 15 0 1 0 30 0a15 15 0 1 0 -30 0Z')}
        <circle cx="-52" cy="50" r="10" fill="#f08a6a" /><circle cx="52" cy="50" r="10" fill="#f08a6a" />
        <path d="M-18 78Q0 96 18 78" fill="none" stroke={FRAME} strokeWidth={5} strokeLinecap="round" />
      </g>);
    case 'rabbit': return (
      <g>
        <path d="M-58 -62C-84 -130-56 -196-38 -176C-20 -152-26 -98-30 -66Z" fill="#fff6de" {...st} /><path d="M58 -62C84 -130 56 -196 38 -176C20 -152 26 -98 30 -66Z" fill="#fff6de" {...st} />
        <path d="M-52 -90C-62 -128-52 -160-44 -156C-36 -142-38 -108-40 -88Z" fill="#f4b0bb" /><path d="M52 -90C62 -128 52 -160 44 -156C36 -142 38 -108 40 -88Z" fill="#f4b0bb" />
        <path d={EGG} fill="#fff6de" {...st} />
        {eyes('M-56 6a13 15 0 1 0 26 0a13 15 0 1 0 -26 0Z')}<circle cx="0" cy="54" r="8" fill="#f08aa0" />
        <path d="M0 62L0 74M-14 80Q0 90 14 80" fill="none" stroke={FRAME} strokeWidth={5} strokeLinecap="round" />
      </g>);
    default: return (
      <g>
        <path d={EGG} fill="#fff6de" {...st} />
        {eyes('M-58 0Q-42 -12 -24 0Q-42 6 -58 0Z')}
        <circle cx="-50" cy="40" r="11" fill="#f4c0b0" /><circle cx="50" cy="40" r="11" fill="#f4c0b0" />
      </g>);
  }
}
/** a mask drawn alone (the carousel item) */
export function MaskArt({ id, size }: { id: MaskId; size: number }) {
  return <svg width={size} height={size} viewBox="-112 -196 224 340" data-mask={id} aria-hidden><MaskShape id={id} /></svg>;
}

export type Acc = { glasses?: GlassesId | null; wear?: 'eyes' | 'forehead'; ears?: AnimalId | null; mask?: MaskId | null; lens?: string };
/** everything worn on a figure, drawn in art px at the figure's eye line */
export function Accessories({ acc, figure = STAND_IN_FIGURE, scale = 0.92 }: { acc: Acc; figure?: string; scale?: number }) {
  const fb = FACE_BOXES[figure] ?? FACE_BOXES[STAND_IN_FIGURE];
  const cx = (fb.eye[0] + fb.eye[2]) / 2, cy = (fb.eye[1] + fb.eye[3]) / 2, tilt = (Math.atan2(fb.eye[3] - fb.eye[1], fb.eye[2] - fb.eye[0]) * 180) / Math.PI;
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${tilt.toFixed(2)}) scale(${scale})`}>
      {acc.mask ? <MaskShape id={acc.mask} /> : (
        <>
          {acc.ears && <EarsShape id={acc.ears} />}
          {acc.glasses && <g transform={acc.wear === 'forehead' ? 'translate(0 -84) rotate(-6)' : undefined} data-wear={acc.wear ?? 'eyes'}><GlassesShape id={acc.glasses} lens={acc.lens} /></g>}
        </>
      )}
    </g>
  );
}

/** the head of a figure, cropped round, with what is worn on it (`tall` = a taller window that includes the top of the head, for the ears) */
export function FaceCrop({ size, acc, figure = STAND_IN_FIGURE, tall = false, style }: { size: number; acc?: Acc; figure?: string; tall?: boolean; style?: React.CSSProperties }) {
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
