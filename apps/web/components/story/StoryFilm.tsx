'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { TalkFace, TalkLook } from '@obolo/shared';
import { Figure } from '@/components/talk/Figure';
import type { TalkPerson } from '@/components/talk/TalkScene';
import { charSpec } from './Stage';

/**
 * client 2026-12-11 (アニメ映画のように): the story's talk as a film — the one speaking large, bust-up (chest up), the
 * scene behind softly out of focus; each new speaker a cut to the other side of the screen (shot / reverse shot), the
 * camera drifting a little while they talk. Two or three saying a line together stand in one shot. Instead of the old
 * side-by-side row where the speaker only grew a little ("looks cheap").
 *
 * The figures are the row's own looks (TalkPerson: the painted cast, the talk cast, {bati}, your look), drawn by Figure
 * (mouth, blink, poses); this only frames them. The words stay TalkScene's (its subtitles / bubbles) over this layer.
 */

export type FilmShot = {
  /** who is in the shot (one, or the speakers of a joint line) */
  ids: string[];
  /** the one(s) speaking now (their mouths move with the voice) */
  talking: boolean;
  /** the line's face and named pose, for the one speaking */
  face?: TalkFace;
  pose?: string;
  /** a cut key: a new line by the same speaker keeps the shot (no re-cut) */
  key: string;
  /** listening (your line in first person: we see the one you talk to, quiet) */
  listen?: boolean;
};

/** where a person's eyes are in their picture (0..1 from the top): the talk looks' eye patch, the painted cast's spec */
export function eyesOf(p: TalkPerson): number {
  const n = p.look?.faces?.normal;
  if (n?.kind === 'image' && n.eyesBox) return n.eyesBox.y + n.eyesBox.h * 0.5;
  const of = p.look?.of;
  if (paintedOf(p)) return charSpec(of!).face;
  return 0.14;
}

/** a painted story picture (lib/story: the cast's sprites by name), not the talk cast or a picture of its own */
const paintedOf = (p: TalkPerson): string | null => {
  const of = p.look?.of;
  return of && !of.startsWith('http') && !of.startsWith('/') && !of.startsWith('data:') && !of.startsWith('cast-') ? of : null;
};

/** a small or round one (OBOLON, {bati}, the sushi, a blob): seen whole, not cut at the chest */
export function isCompact(p: TalkPerson, aspect: number | undefined): boolean {
  const painted = paintedOf(p);
  if (painted) {
    const s = charSpec(painted);
    return s.face >= 0.38 || (s.bustMax ?? 0) >= 1.3;
  }
  // the talk cast (KIMORIN, the NEO stand-in): people, on square canvases
  if (p.look?.of?.startsWith('cast-')) return false;
  // a picture of its own (your look, {bati}): a wide one is a round creature
  return aspect !== undefined && aspect > 0.9;
}

/** the frame's size (the screen) */
function useFrame() {
  const [f, setF] = useState({ w: 390, h: 844 });
  useEffect(() => {
    const on = () => setF({ w: window.innerWidth, h: window.innerHeight });
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return f;
}

/** the standing picture's width / height (a wide one is a round creature) */
const aspects = new Map<string, number>();
function useAspect(look: TalkLook | null): number | undefined {
  const url = look?.stand;
  const [a, setA] = useState<number | undefined>(url ? aspects.get(url) : undefined);
  useEffect(() => {
    if (!url) return setA(undefined);
    if (aspects.has(url)) return setA(aspects.get(url));
    const i = new Image();
    i.onload = () => {
      const r = i.naturalWidth / Math.max(1, i.naturalHeight);
      aspects.set(url, r);
      setA(r);
    };
    i.src = url;
  }, [url]);
  return a;
}

function useReduced() {
  const [r, setR] = useState(false);
  useEffect(() => {
    const m = window.matchMedia('(prefers-reduced-motion: reduce)');
    setR(m.matches);
    const on = () => setR(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return r;
}

const FILM_CSS = `
@keyframes film-in { from { opacity: 0; transform: translateX(var(--film-from, 0)) scale(1.035) } to { opacity: 1; transform: none } }
@keyframes film-out { from { opacity: 1 } to { opacity: 0 } }
@keyframes film-drift { 0% { transform: translate3d(0,0,0) scale(1) } 100% { transform: translate3d(var(--film-drift-x, -0.8%), -0.6%, 0) scale(1.035) } }
`;

/** one person framed: their eyes at `eyeY` of the frame, cut at the chest (a round one whole) */
function Framed({ p, x, eyeY, bustH, wholeH, maxW, talking, listen, face, pose, level, reduced, frameH }: { p: TalkPerson; x: number; eyeY: number; bustH: number; wholeH: number; /** px: the widest the drawn picture may be (a broad one is not pushed in past the frame) */ maxW: number; talking: boolean; listen: boolean; face?: TalkFace; pose?: string; level?: () => number; reduced: boolean; frameH: number }) {
  const aspect = useAspect(p.look);
  const compact = isCompact(p, aspect);
  const wide = aspect !== undefined && aspect > 0.9;
  // the drawn height: a person cut at the chest is drawn tall (most of them below the frame); a round one whole
  // (a broad picture — the radish, the gorillas — no wider than the frame allows: its face stays whole)
  // (the talk cast's square canvases hold a narrower figure: only the painted pictures are held to the frame's width)
  // (a wide canvas is mostly empty around the figure: not held)
  const fitted = paintedOf(p) && aspect && aspect < 0.9 ? maxW / aspect : Infinity;
  const want = Math.min(compact ? wholeH : bustH, fitted);
  // (Figure draws a wide picture at 58% of the height it is given: given more, it comes out at `want`)
  const given = wide ? want / 0.58 : want;
  const eyes = compact ? Math.min(0.5, Math.max(0.3, eyesOf(p))) : eyesOf(p);
  const top = frameH * eyeY - eyes * want;
  const named = pose ? (p.look?.named?.[pose] ?? null) : null;
  return (
    <div className="absolute" style={{ left: `${x * 100}%`, top, transform: 'translateX(-50%)', height: given }}>
      <Figure
        look={p.look}
        height={given}
        face={face ?? 'normal'}
        named={named}
        state={talking ? 'talk' : listen ? 'listen' : 'idle'}
        level={talking ? level : undefined}
        reduced={reduced}
        poise={p.poise}
        halo={p.halo}
        calm={!talking}
        style={{ filter: 'drop-shadow(0 10px 28px rgba(4,6,24,.5))' }}
      />
    </div>
  );
}

export function StoryFilm({ people, shot, level, side }: { people: TalkPerson[]; shot: FilmShot | null; level?: () => number; /** which side this speaker's shot is on (shot / reverse shot) */ side: (id: string) => 'l' | 'r' }) {
  const { w, h } = useFrame();
  const reduced = useReduced();
  const land = w > h;
  // the shot before this one, kept a moment to dissolve out
  const [prev, setPrev] = useState<FilmShot | null>(null);
  const last = useRef<FilmShot | null>(shot);
  useEffect(() => {
    const was = last.current;
    last.current = shot;
    if (!was || was.key === shot?.key || reduced) return;
    setPrev(was);
    const t = setTimeout(() => setPrev(null), 320);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shot?.key]);

  const render = (s: FilmShot, out: boolean) => {
    const who = s.ids.map((id) => people.find((p) => p.id === id)).filter((p): p is TalkPerson => !!p && !!p.look);
    if (!who.length) return null;
    const n = who.length;
    // the eyes at about the upper third; a group a little lower (they stand smaller, side by side)
    const eyeY = land ? (n > 1 ? 0.36 : 0.34) : n > 1 ? 0.33 : 0.3;
    // the drawn height of a figure cut at the chest: its chest near the words, its head well inside the frame
    const bustH = h * (n === 1 ? (land ? 1.75 : 1.62) : n === 2 ? (land ? 1.2 : 0.95) : land ? 1 : 0.78);
    const wholeH = h * (n === 1 ? (land ? 0.6 : 0.5) : 0.4);
    const sd = n === 1 ? side(who[0].id) : 'l';
    const maxW = w * (n === 1 ? (land ? 0.9 : 1.7) : land ? 0.5 : 0.8);
    const xs = n === 1 ? [sd === 'l' ? (land ? 0.36 : 0.44) : land ? 0.64 : 0.56] : n === 2 ? [land ? 0.33 : 0.3, land ? 0.67 : 0.7] : [0.2, 0.5, 0.8];
    const style: CSSProperties = out
      ? { animation: 'film-out .32s ease-out forwards' }
      : reduced
        ? {}
        : ({ animation: 'film-in .42s cubic-bezier(.2,.8,.2,1)', ['--film-from' as string]: n === 1 ? (sd === 'l' ? '-3%' : '3%') : '0' } as CSSProperties);
    return (
      <div key={`${out ? 'o' : 'i'}${s.key}`} className="pointer-events-none absolute inset-0" style={style}>
        <div className="absolute inset-0" style={reduced ? undefined : ({ animation: 'film-drift 9s ease-in-out infinite alternate', ['--film-drift-x' as string]: sd === 'l' ? '0.8%' : '-0.8%', transformOrigin: `${xs[0] * 100}% 35%` } as CSSProperties)}>
          {who.map((p, k) => (
            <Framed key={p.id} p={p} x={xs[k] ?? 0.5} eyeY={eyeY} bustH={bustH} wholeH={wholeH} maxW={maxW} frameH={h} talking={s.talking && !out} listen={!!s.listen} face={k === 0 || n > 1 ? s.face : undefined} pose={n === 1 ? s.pose : undefined} level={level} reduced={reduced} />
          ))}
        </div>
      </div>
    );
  };

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      // the figures fade out below the chest (the words sit there)
      style={{ WebkitMaskImage: 'linear-gradient(to bottom, #000 0%, #000 64%, transparent 88%)', maskImage: 'linear-gradient(to bottom, #000 0%, #000 64%, transparent 88%)' }}
      aria-hidden
      data-testid="story-film"
    >
      <style>{FILM_CSS}</style>
      {prev && render(prev, true)}
      {shot && render(shot, false)}
    </div>
  );
}
