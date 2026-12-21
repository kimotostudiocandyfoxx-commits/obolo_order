'use client';

import { type CSSProperties, type ReactNode } from 'react';

/**
 * The composer's painted buttons (mic, keyboard, cancel, and the Bluena ring): flat, hand-painted, slightly deformed; no glow, no emoji,
 * no gradients. Everything is inline SVG with irregular hand-made outlines (a seeded wobble: no filters, so it is cheap on an iPad).
 * Style (owner 12/21, final): cream round buttons, brush-outlined icons, a dry-brush rim.
 * States: idle | pressed | listening (a calm brush ring that pulses: flat, opaque; static when `calm`) | disabled.
 */
export type BtnState = 'idle' | 'pressed' | 'listening' | 'disabled';
export const INK = '#1d1633';
export const CREAM = '#fff6de';
export const CREAM_DEEP = '#f0dfb8';
export const PAINT = '#e8573d';

const rnd = (seed: number) => { let s = seed * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; };
const f = (n: number) => Math.round(n * 10) / 10;

/** a closed, smooth, slightly irregular round outline (Catmull-Rom through jittered points), centred at 50,50 */
export function blobPath(seed: number, r = 44, wobble = 0.05, n = 12, sx = 1, sy = 1): string {
  const R = rnd(seed);
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (R() - 0.5) * 0.12;
    const rr = r * (1 + (R() - 0.5) * 2 * wobble);
    pts.push([50 + Math.cos(a) * rr * sx, 50 + Math.sin(a) * rr * sy]);
  }
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    d += ` C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + 'Z';
}
const BLOB = blobPath(7, 43, 0.045);
const BLOB_RIM = blobPath(19, 45, 0.05);

/** the tiny hand-drawn mic: a chubby capsule, a wobbly cradle, a short stem and a foot (a 24 box) */
export function MicGlyph({ color = INK, fill = 'none', w = 2.1 }: { color?: string; fill?: string; w?: number }) {
  return (
    <g fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
      <path d="M7.4 6.2 C7.3 3.3 9.4 1.9 12.1 2 C14.8 1.9 16.8 3.4 16.7 6.3 L16.8 10.9 C16.9 13.8 14.8 15.3 12 15.2 C9.3 15.3 7.2 13.7 7.3 10.8 Z" fill={fill} />
      <path d="M9.8 6.4 L11.2 6.5 M12.9 6.3 L14.4 6.4 M9.9 9 L11.4 9.1 M12.8 9 L14.3 8.9" strokeWidth={w * 0.55} />
      <path d="M4.6 10.6 C4.3 15.6 7.6 18.6 12.1 18.5 C16.6 18.7 19.9 15.4 19.4 10.4" />
      <path d="M12 18.6 L11.9 21.5 M8.2 21.7 C10.2 21.2 13.9 22 15.9 21.6" />
    </g>
  );
}
/** the chubby keyboard: a wobbly rounded body, three rows of dots / keys and a spacebar */
export function KeyGlyph({ color = INK, w = 2.1 }: { color?: string; w?: number }) {
  const dots: [number, number][] = [[6.6, 9.6], [10, 9.4], [13.6, 9.7], [17.2, 9.5], [8.2, 13], [11.9, 13.2], [15.6, 12.9]];
  return (
    <g fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.8 5.6 C8.4 4.9 15.5 5.2 19.3 5.5 C21.4 5.7 22.2 6.9 22.1 8.9 L22.2 15.2 C22.2 17.3 21.2 18.3 19.3 18.4 C15.4 18.7 8.5 18.6 4.7 18.3 C2.8 18.1 1.9 17.1 1.9 15.1 L1.8 8.8 C1.9 6.9 2.9 5.9 4.8 5.6 Z" />
      {dots.map(([x, y], i) => <path key={i} d={`M${x} ${y} l.1 .05`} strokeWidth={w * 1.45} />)}
      <path d="M7.6 15.7 C10.4 15.9 13.6 15.8 16.4 15.6" strokeWidth={w * 0.95} />
    </g>
  );
}
/** Bluena: the moonstone orb (a crescent inside) resting on a soft cloud, hand-drawn in the same brush linework as the other glyphs (a 24 box). Pure SVG: nothing to load. */
export function BluenaGlyph({ color = INK, fill = '#fffbee', w = 2.1 }: { color?: string; fill?: string; w?: number }) {
  return (
    <g fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
      {/* the moonstone orb: round, with a crescent inside, RESTING on the cloud (its foot just touches the scalloped top) */}
      <path d="M12 2.2 C15.5 2.1 18.2 4.9 18.1 8.4 C18 11.9 15.4 14.6 12 14.5 C8.6 14.6 6 11.9 5.9 8.4 C5.8 4.9 8.5 2.1 12 2.2 Z" fill={fill} />
      <path d="M13.9 4.8 C11.2 4.7 9.3 6.9 9.6 9.3 C9.8 10.8 10.7 11.8 12 12 C10.1 10.6 10.3 7.2 13.9 4.8 Z" fill={color} strokeWidth={w * 0.35} />
      {/* the soft cloud: a low, wide cushion (twice as wide as the orb) with a scalloped top, no shoulders */}
      <path d="M2.4 21.8 C0.9 21.7 1 18.7 2.9 18.4 C3.1 16.3 5.9 15.7 7.3 17 C8.1 15.2 11.5 14.9 12.6 16.7 C14.2 15.4 17.2 15.9 17.5 18.1 C19.7 17.7 22.5 19.1 22.1 20.7 C21.9 21.6 21.1 21.8 20.1 21.8 Z" fill={fill} />
    </g>
  );
}
/** the paper plane of the send button: a wobbly folded plane in the same linework (a 24 box) */
export function PlaneGlyph({ color = INK, w = 2.1 }: { color?: string; w?: number }) {
  return (
    <g fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.9 11.3 C8 8.7 15.2 5.3 21.1 3.3 C19.7 9.1 17.3 15.7 15.5 20.7 C14.3 17.9 12.9 15.3 11.9 13.5 C8.9 12.9 5.7 12.1 2.9 11.3 Z" />
      <path d="M11.9 13.5 C14.5 10.9 17.1 8.2 21.1 3.3" strokeWidth={w * 0.75} />
    </g>
  );
}
/** the chubby phone: a wobbly rounded body, a screen with a tiny mountain and moon, a speaker dash and a home dot (a 24 box) */
export function PhoneGlyph({ color = INK, w = 1.9 }: { color?: string; w?: number }) {
  return (
    <g fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
      <path d="M7.2 2.2 C9.6 1.7 14.5 1.8 16.8 2.2 C18.5 2.5 19.2 3.5 19.1 5.2 L19.2 18.9 C19.2 20.6 18.4 21.6 16.7 21.9 C14.4 22.3 9.7 22.2 7.3 21.9 C5.6 21.6 4.8 20.6 4.9 18.8 L4.8 5.3 C4.8 3.6 5.5 2.6 7.2 2.2 Z" />
      <path d="M7.6 6.3 C10 6 14 6.1 16.4 6.3 L16.5 16 C14 16.3 10 16.2 7.5 16 Z" strokeWidth={w * 0.7} />
      <path d="M8 15.6 L10.7 11.2 L12.6 13.6 L14 12 L16 15.4" strokeWidth={w * 0.75} />
      <path d="M13.9 8.6 l.1 .05" strokeWidth={w * 1.5} />
      <path d="M11 4.2 C11.6 4.1 12.4 4.2 13 4.2" strokeWidth={w * 0.6} />
      <path d="M12 19.2 l.1 .02" strokeWidth={w * 1.3} />
    </g>
  );
}
export function CrossGlyph({ color = INK, w = 2.4 }: { color?: string; w?: number }) {
  return <g fill="none" stroke={color} strokeWidth={w} strokeLinecap="round"><path d="M6.4 6.8 C10 10.2 14 14 17.7 17.4" /><path d="M17.4 6.5 C14 10 10 14 6.5 17.6" /></g>;
}
const StopGlyph = ({ color = CREAM }: { color?: string }) => <path d="M7.5 7.4 C10.4 7 14 7.1 16.6 7.5 C17.2 10.3 17.1 13.6 16.5 16.5 C13.8 17 10.3 16.9 7.6 16.5 C7 13.7 7 10.4 7.5 7.4 Z" fill={color} stroke={color} strokeWidth="1.4" strokeLinejoin="round" />;

const CSS = `
@keyframes bart-ring{0%,100%{transform:scale(1)}50%{transform:scale(1.1)}}
@media (prefers-reduced-motion: reduce){[data-bart-anim]{animation:none!important}}
`;

type ShellProps = {
  kind: 'mic' | 'kb' | 'cancel' | 'bluena' | 'phone' | 'send';
  state?: BtnState;
  size: number;
  calm?: boolean;
  /** what is painted on it: a 24-box glyph (drawn in INK, or cream on the listening paint) */
  glyph: (c: { color: string; fill: string }) => ReactNode;
  /** the label under the icon (とりけし) */
  label?: string;
  style?: CSSProperties;
};

/** the painted body of a button: no event handling (the real <button> sits around it) */
export function BtnArt({ kind, state = 'idle', size, calm, glyph, label }: ShellProps) {
  const live = state === 'listening';
  const pressed = state === 'pressed';
  const body = live ? PAINT : pressed ? CREAM_DEEP : CREAM;
  const iconC = live ? CREAM : INK;
  const gs = size * (kind === 'phone' ? 0.66 : kind === 'bluena' ? 0.62 : kind === 'send' ? 0.56 : 0.5);
  return (
    <svg data-bart data-state={state} width={size} height={size} viewBox="0 0 100 100" style={{ overflow: 'visible', display: 'block', transform: pressed ? 'scale(.94) translateY(2px)' : undefined, transition: 'transform 90ms', opacity: state === 'disabled' ? 0.5 : 1 }} aria-hidden>
      <style>{CSS}</style>
      {live && <path data-ring data-bart-anim d={blobPath(43, 52, 0.04)} fill="none" stroke={PAINT} strokeWidth="5" strokeLinecap="round" strokeDasharray="38 7 20 6 44 5" style={{ transformOrigin: '50px 50px', animation: calm ? undefined : 'bart-ring 1.3s ease-in-out infinite' }} />}
      <path d={BLOB} fill={body} stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
      {/* dry-brush rim: a second, broken, thinner outline slightly off */}
      <path d={BLOB_RIM} fill="none" stroke={INK} strokeWidth="2" strokeLinecap="butt" strokeDasharray="30 9 14 6 40 11 8 7" opacity={live ? 0.55 : 0.7} />
      <svg x={50 - gs / 2} y={label ? 50 - gs * 0.62 : 50 - gs / 2} width={gs} height={gs} viewBox="0 0 24 24" overflow="visible">{glyph({ color: iconC, fill: live ? CREAM : '#fffbee' })}</svg>
      {label && <text x="50" y="80" textAnchor="middle" fontSize="13" fontWeight="700" fill={INK} stroke={body} strokeWidth="3" paintOrder="stroke" style={{ fontFamily: 'inherit' }}>{label}</text>}
    </svg>
  );
}

export const micGlyph = (latched: boolean) => ({ color, fill }: { color: string; fill: string }) => (latched ? <StopGlyph color={color} /> : <MicGlyph color={color} fill={color === CREAM ? 'none' : fill} />);
export const kbGlyph = ({ color }: { color: string; fill: string }) => <KeyGlyph color={color} />;
export const bluenaGlyph = ({ color, fill }: { color: string; fill: string }) => <BluenaGlyph color={color} fill={fill} />;
export const planeGlyph = ({ color }: { color: string; fill: string }) => <PlaneGlyph color={color} />;
export const phoneGlyph = ({ color }: { color: string; fill: string }) => <PhoneGlyph color={color} />;
export const crossGlyph = ({ color }: { color: string; fill: string }) => <CrossGlyph color={color} />;
