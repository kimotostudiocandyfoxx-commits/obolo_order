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

/**
 * The standing picture's real figure (client 2026-12-11: 「見切れてる・中央じゃない・でかすぎる」): its width / height and
 * where the drawn figure actually is — the alpha bounds (0..1 of the picture), and the head's centre across (the
 * middle of the opaque run in the figure's top rows). Read once per picture from a small canvas; a picture that can't
 * be read (another host without CORS) keeps the old guesses.
 */
export type FigureBounds = { aspect: number; top: number; bottom: number; left: number; right: number; headX: number };
const bounds = new Map<string, FigureBounds | null>();
export function boundsOf(data: Uint8ClampedArray, w: number, h: number, aspect: number): FigureBounds | null {
  const A = 24;
  let top = -1;
  let bottom = -1;
  let left = w;
  let right = -1;
  for (let y = 0; y < h; y++) {
    let any = false;
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > A) {
        any = true;
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }
    if (any) {
      if (top < 0) top = y;
      bottom = y;
    }
  }
  if (top < 0 || right < left) return null;
  // the head: the opaque run across the figure's top 8% (hair, ears and hats included), its middle
  const band = Math.max(1, Math.round((bottom - top) * 0.08));
  let hl = w;
  let hr = -1;
  for (let y = top; y <= Math.min(bottom, top + band); y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3] > A) {
        if (x < hl) hl = x;
        if (x > hr) hr = x;
      }
  return { aspect, top: top / h, bottom: (bottom + 1) / h, left: left / w, right: (right + 1) / w, headX: hr >= hl ? (hl + hr + 1) / 2 / w : (left + right + 1) / 2 / w };
}
function useBounds(look: TalkLook | null): FigureBounds | null | undefined {
  const url = look?.stand;
  const [b, setB] = useState<FigureBounds | null | undefined>(url ? bounds.get(url) : undefined);
  useEffect(() => {
    if (!url) return setB(undefined);
    if (bounds.has(url)) return setB(bounds.get(url));
    let gone = false;
    const done = (v: FigureBounds | null) => {
      bounds.set(url, v);
      if (!gone) setB(v);
    };
    const i = new Image();
    i.crossOrigin = 'anonymous';
    i.onload = () => {
      const aspect = i.naturalWidth / Math.max(1, i.naturalHeight);
      try {
        const W = 96;
        const H = Math.max(1, Math.round(W / aspect));
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const g = c.getContext('2d', { willReadFrequently: true });
        if (!g) return done({ aspect, top: 0, bottom: 1, left: 0, right: 1, headX: 0.5 });
        g.drawImage(i, 0, 0, W, H);
        done(boundsOf(g.getImageData(0, 0, W, H).data, W, H, aspect) ?? { aspect, top: 0, bottom: 1, left: 0, right: 1, headX: 0.5 });
      } catch {
        // a picture from another host without CORS: its size only
        done({ aspect, top: 0, bottom: 1, left: 0, right: 1, headX: 0.5 });
      }
    };
    // another host without CORS refuses a crossOrigin load: read its size alone, without the bounds
    i.onerror = () => {
      const j = new Image();
      j.onload = () => done({ aspect: j.naturalWidth / Math.max(1, j.naturalHeight), top: 0, bottom: 1, left: 0, right: 1, headX: 0.5 });
      j.onerror = () => done(null);
      j.src = url;
    };
    i.src = url;
    return () => {
      gone = true;
    };
  }, [url]);
  return b;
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
@keyframes film-in { from { opacity: 0; transform: translateX(var(--film-from, 0)) scale(1.012) } to { opacity: 1; transform: none } }
@keyframes film-out { from { opacity: 1 } to { opacity: 0 } }
@keyframes film-drift { 0% { transform: translate3d(0,0,0) scale(1) } 100% { transform: translate3d(var(--film-drift-x, -0.4%), -0.3%, 0) scale(1.015) } }
`;

/**
 * How a shot is framed (client 2026-12-11: 「見切れてる・中央じゃない・でかすぎる」 → composed like an anime film):
 * `eyeY` where the eyes sit (about the upper third), `head` how tall the head-top-to-eyes span is (a share of the
 * frame: the head never fills it), `x` where each head is centred across, `wide` the widest a figure may be drawn.
 */
export type FilmFrame = { eyeY: number; head: number; headMax: number; fill: number; whole: number; xs: number[]; wide: number };
export function filmFrame(n: number, land: boolean, sd: 'l' | 'r'): FilmFrame {
  if (n <= 1) return { eyeY: land ? 0.35 : 0.33, head: land ? 0.12 : 0.115, headMax: land ? 0.16 : 0.135, fill: land ? 1.25 : 1.1, whole: land ? 0.52 : 0.36, xs: [sd === 'l' ? (land ? 0.42 : 0.46) : land ? 0.58 : 0.54], wide: land ? 0.6 : 0.92 };
  if (n === 2) return { eyeY: land ? 0.37 : 0.35, head: land ? 0.1 : 0.085, headMax: land ? 0.12 : 0.1, fill: land ? 0.9 : 0.75, whole: land ? 0.42 : 0.3, xs: land ? [0.34, 0.66] : [0.3, 0.7], wide: land ? 0.32 : 0.46 };
  return { eyeY: land ? 0.38 : 0.36, head: land ? 0.085 : 0.07, headMax: land ? 0.1 : 0.085, fill: land ? 0.75 : 0.6, whole: land ? 0.36 : 0.26, xs: land ? [0.26, 0.5, 0.74] : [0.19, 0.5, 0.81], wide: land ? 0.24 : 0.31 };
}

/**
 * One figure's placement in px (pure, tested): the picture's drawn height `s`, its top, and the left of its box (the
 * box is the picture's width, so the head lands on `x`). A person is cut at the chest — the eyes at `eyeY`, the head
 * `head` of the frame tall above them, never wider than `wide`, the head top never above 6% of the frame; a small or
 * round one (OBOLON, {bati}, the sushi) stands whole, `whole` of the frame tall, centred a little above the middle.
 */
export function placeFigure(o: { b: FigureBounds; eyes: number | null; compact: boolean; x: number; f: FilmFrame; w: number; h: number }): { s: number; top: number; left: number } {
  const { b, f, w, h } = o;
  const figH = Math.max(0.05, b.bottom - b.top);
  const figW = Math.max(0.05, b.right - b.left);
  let s: number;
  let top: number;
  if (o.compact) {
    s = (f.whole * h) / figH;
    s = Math.min(s, (f.wide * w) / (figW * b.aspect));
    top = h * Math.min(0.42, f.eyeY + 0.08) - ((b.top + b.bottom) / 2) * s;
  } else {
    // the eyes: the look's own, else a person's usual place (about 6.5% of their height below the top of the head)
    // (a known place right at the top of the picture is the hood or the ears, not the eyes: a chibi on a square canvas
    // has its eyes about 22% down (the ears, the hood), a person about 6.5%)
    const guess = b.top + figH * (b.aspect > 0.75 ? 0.22 : 0.065);
    // (a slim, standing one — a person — has the eyes within the top fifth; a figure's "face" further down is a stage
    // spec's mark for the whole face, the takoyaki pair's)
    const slim = b.aspect <= 0.75;
    const eyes = o.eyes != null && o.eyes > b.top + figH * (slim ? 0.03 : 0.05) && o.eyes < b.top + figH * (slim ? 0.2 : 0.45) ? o.eyes : guess;
    // big enough for a bust-up: the head's own size, and the figure at least `fill` of the frame tall (a chibi's big
    // head alone would leave it whole and small), never wider than the frame allows
    s = Math.max((f.head * h) / (eyes - b.top), (f.fill * h) / figH);
    // …but a big head (a chibi) never larger than `headMax` of the frame: whole and composed rather than pushed in
    s = Math.min(s, (f.headMax * h) / (eyes - b.top), (f.wide * w) / (figW * b.aspect), h * 3.4);
    top = h * f.eyeY - eyes * s;
    // headroom: the hair never touches the frame's top
    const headTop = top + b.top * s;
    if (headTop < h * 0.06) top += h * 0.06 - headTop;
  }
  const imgW = s * b.aspect;
  let left = o.x * w - (b.headX - 0.5) * imgW;
  // a broad figure (arms out, a cape) stays inside the frame: its drawn body between 2% and 98% across
  const bodyL = left - imgW / 2 + b.left * imgW;
  const bodyR = left - imgW / 2 + b.right * imgW;
  if (bodyR - bodyL < w * 0.96) {
    if (bodyL < w * 0.02) left += w * 0.02 - bodyL;
    else if (bodyR > w * 0.98) left -= bodyR - w * 0.98;
  }
  return { s, top, left };
}

/** one person framed by placeFigure (the picture's real bounds) */
function Framed({ p, x, f, talking, listen, face, pose, level, reduced, w, h }: { p: TalkPerson; x: number; f: FilmFrame; talking: boolean; listen: boolean; face?: TalkFace; pose?: string; level?: () => number; reduced: boolean; w: number; h: number }) {
  const b = useBounds(p.look);
  if (b === undefined) return null;
  const box: FigureBounds = b ?? { aspect: 0.6, top: 0, bottom: 1, left: 0, right: 1, headX: 0.5 };
  const compact = isCompact(p, box.aspect);
  const known = p.look?.faces?.normal?.kind === 'image' && p.look.faces.normal.eyesBox ? eyesOf(p) : paintedOf(p) ? eyesOf(p) : null;
  const { s, top, left } = placeFigure({ b: box, eyes: known, compact, x, f, w, h });
  // (Figure draws a wide picture at 58% of the height it is given: given more, it comes out at `s`)
  const given = box.aspect > 0.9 ? s / 0.58 : s;
  const named = pose ? (p.look?.named?.[pose] ?? null) : null;
  return (
    <div className="absolute" style={{ left, top, transform: 'translateX(-50%)', height: given }}>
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
        calm
        film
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
    const sd = n === 1 ? side(who[0].id) : 'l';
    const f = filmFrame(n, land, sd);
    const xs = f.xs;
    const style: CSSProperties = out
      ? { animation: 'film-out .32s ease-out forwards' }
      : reduced
        ? {}
        : ({ animation: 'film-in .5s cubic-bezier(.25,.6,.3,1)', ['--film-from' as string]: n === 1 ? (sd === 'l' ? '-1.2%' : '1.2%') : '0' } as CSSProperties);
    return (
      <div key={`${out ? 'o' : 'i'}${s.key}`} className="pointer-events-none absolute inset-0" style={style}>
        <div className="absolute inset-0" style={reduced ? undefined : ({ animation: 'film-drift 14s ease-in-out infinite alternate', ['--film-drift-x' as string]: sd === 'l' ? '0.4%' : '-0.4%', transformOrigin: `${xs[0] * 100}% 35%` } as CSSProperties)}>
          {who.map((p, k) => (
            <Framed key={p.id} p={p} x={xs[k] ?? 0.5} f={f} w={w} h={h} talking={s.talking && !out} listen={!!s.listen} face={k === 0 || n > 1 ? s.face : undefined} pose={n === 1 ? s.pose : undefined} level={level} reduced={reduced} />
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
