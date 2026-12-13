'use client';

import { BrushSweep } from '@/components/brush/BrushSweep';
import { styleMoodPlate } from '@/lib/talk/chatStyle';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import type { FxSettings } from '@/lib/talk/chatFx';
import { beatRecipe, type ArmKind, type Ladder, type Recent, type Recipe, type Sfx } from '@/lib/talk/beatRecipe';
import { headOf, type Head } from '@/lib/talk/figureBox';
import { isTalkMuted } from '@/lib/talk/talkSound';
import { CHATFX_ART, chatfxArt } from '@/lib/talk/chatfxArt';
import { jitter } from '@/lib/talk/variety';

/**
 * client 2026-12-08 — a strong moment ON THE STAGE (lib/talk/beatRecipe.ts): the layers of its recipe drawn over the
 * speaker where they stand — a face overlay on the face (gag eyes and a giant mouth, heroic sparkling eyes, streams of
 * tears, ガーン shadow lines, sweat, blush), arm swaps at the shoulders (muscle / demon / robot / rune, the skin and the
 * sleeve tinted to the person), particles, the speaker's entrance (pop, slide, flex-shake, sparkle-flash), a short sound
 * (made in code, quiet, never with the talk's sound off) — and, under the people, the mood's backdrop (TalkScene
 * `behind`). Each lasts 2–4 s and crossfades away. Reduced motion: still pictures, no shake, no flash.
 */
export type Beat = { key: string; who: string; recipe: Recipe; ms: number };

const RECENT_KEY = 'obolo.fx.beatRecent';
const readRecent = (): Recent => {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '{}') as Recent;
  } catch {
    return {};
  }
};
const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** the beat to play now; `fire` makes a recipe for a line (remembering the variants used: no recent repeat) */
export function useBeat() {
  const [now, setNow] = useState<Beat | null>(null);
  const fire = useCallback((o: { text: string; who: string; level: Pick<FxSettings, 'gag' | 'show'>; ladder: Ladder; seed?: number }) => {
    const recent = readRecent();
    const recipe = beatRecipe(o.text, { level: o.level, ladder: o.ladder, recent });
    if (!recipe.layers && !recipe.snap) return null;
    // remember what was used, per layer (the last 4)
    const add = (k: keyof Recent, id?: string) => id && (recent[k] = [id, ...(recent[k] ?? []).filter((x) => x !== id)].slice(0, 4));
    add('face', recipe.face && `${recipe.face.kind}:${recipe.face.variant}`);
    add('arms', recipe.arms && `${recipe.arms.kind}:${recipe.arms.variant}`);
    add('backdrop', recipe.backdrop && `${recipe.backdrop.kind}:${recipe.backdrop.variant}`);
    add('entrance', `in:${recipe.entrance}`);
    add('sfx', recipe.sfx && `sfx:${recipe.sfx}`);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
    } catch {
      /* private mode */
    }
    const beat = { key: `b${Date.now()}`, who: o.who, recipe, ms: o.ladder === 'L3' ? 3600 : o.ladder === 'L2' ? 2700 : 1600 };
    setNow(beat);
    return recipe;
  }, []);
  const clear = useCallback(() => setNow(null), []);
  return { now, fire, clear };
}

/** where the speaker's figure is on the screen, with its head and shoulders (measured from its picture) */
type Place = { rect: DOMRect; head: Head | null; img: HTMLImageElement };
function useSpeaker(who: string | null, key: string | undefined): Place | null {
  const [p, setP] = useState<Place | null>(null);
  useEffect(() => {
    if (!who) return setP(null);
    let live = true;
    const find = () => {
      const host = document.querySelector<HTMLElement>(`[data-talk-person="${CSS.escape(who)}"]`);
      const img = host ? [...host.querySelectorAll('img')].find((i) => i.getBoundingClientRect().height > 40) : null;
      if (!img) return;
      void headOf(img.currentSrc || img.src).then((head) => live && setP({ rect: img.getBoundingClientRect(), head, img }));
    };
    find();
    // the camera may still be moving in: measure again as it lands
    const a = window.setTimeout(find, 420);
    const b = window.setTimeout(find, 900);
    return () => {
      live = false;
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, [who, key]);
  return p;
}

/** a point of the figure's picture (fractions) on the screen */
const at = (pl: Place, fx: number, fy: number) => ({ x: pl.rect.left + fx * pl.rect.width, y: pl.rect.top + fy * pl.rect.height });

/** the front layers (over the people): face overlay, arms, particles, the entrance */
export function BeatLayer({ beat, onDone }: { beat: Beat | null; onDone: () => void }) {
  const pl = useSpeaker(beat?.who ?? null, beat?.key);
  const [out, setOut] = useState(false);
  useEffect(() => {
    if (!beat) return;
    setOut(false);
    const a = window.setTimeout(() => setOut(true), beat.ms - 500);
    const b = window.setTimeout(onDone, beat.ms);
    if (beat.recipe.sfx && !isTalkMuted()) playBeatSfx(beat.recipe.sfx);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat?.key]);
  // the speaker's entrance and the camera's snap (the figure itself moves: Web Animations, nothing re-rendered)
  useEffect(() => {
    if (!beat || reduced()) return;
    const host = document.querySelector<HTMLElement>(`[data-talk-person="${CSS.escape(beat.who)}"] > div`);
    if (!host) return;
    const r = beat.recipe;
    const frames: Record<string, Keyframe[]> = {
      pop: [{ transform: 'scale(1)' }, { transform: 'scale(1.1)', offset: 0.25 }, { transform: 'scale(1)' }],
      slide: [{ transform: 'translateX(-14%)', opacity: 0.4 }, { transform: 'translateX(0)', opacity: 1 }],
      'flex-shake': [{ transform: 'rotate(0)' }, { transform: 'rotate(-3deg) scale(1.06)', offset: 0.2 }, { transform: 'rotate(3deg) scale(1.08)', offset: 0.4 }, { transform: 'rotate(-2deg) scale(1.06)', offset: 0.6 }, { transform: 'rotate(0) scale(1)' }],
      'sparkle-flash': [{ filter: 'brightness(1)' }, { filter: 'brightness(1.6) drop-shadow(0 0 18px #fff3c4)', offset: 0.2 }, { filter: 'brightness(1)' }],
    };
    const anims = [host.animate(frames[r.entrance], { duration: jitter(r.entrance === 'flex-shake' ? 900 : 620, 0.12), easing: 'cubic-bezier(.2,1.2,.4,1)' })];
    // L2 / L3: the speaker comes forward — big for impact (the "ギュン")
    if (r.snap) anims.push(host.animate([{ scale: '1' }, { scale: r.ladder === 'L3' ? '1.16' : '1.1', offset: 0.18 }, { scale: r.ladder === 'L3' ? '1.16' : '1.1', offset: 0.8 }, { scale: '1' }], { duration: beat.ms, easing: 'cubic-bezier(.2,.9,.2,1)' }));
    return () => anims.forEach((a) => a.cancel());
  }, [beat?.key]);
  if (!beat) return null;
  const r = beat.recipe;
  return (
    <div className="pointer-events-none fixed inset-0 z-[29] overflow-hidden" style={{ opacity: out ? 0 : 1, transition: 'opacity .45s ease' }} data-testid="beat" data-beat={`${r.ladder}|${r.face?.kind ?? '-'}|${r.arms?.kind ?? '-'}|${r.backdrop?.kind ?? '-'}|${r.particles?.kind ?? '-'}|${r.entrance}`}>
      <style href="beat-layer" precedence="default">{BEAT_CSS}</style>
      {r.particles && <ParticleField kind={r.particles.kind} count={r.particles.count} hue={r.particles.hue} k={beat.key} />}
      {pl && r.arms && <Arms kind={r.arms.kind} variant={r.arms.variant} pl={pl} />}
      {pl && r.face && <FaceOverlay kind={r.face.kind} variant={r.face.variant} pl={pl} />}
    </div>
  );
}

/** the backdrop under the people (TalkScene `behind`): painted when its picture exists, else drawn in code */
export function BeatBackdrop({
  beat,
  styled = false,
  brush = false,
}: {
  beat: Beat | null;
  /** client 2026-12-13: 神々しい / バトル漫画 — the chat style's own mood plates */
  styled?: boolean;
  /** client 2026-12-13 (筆): the brush room — a dramatic beat (L3) brings its backdrop in under a paint-over of ink that
   *  covers the BACKGROUND only (this layer sits under the people and the words), never the whole screen */
  brush?: boolean;
}) {
  const [out, setOut] = useState(false);
  const [inked, setInked] = useState(0);
  // reduced motion is read after mount (the server render cannot know it — reading it in render broke hydration)
  const [still, setStill] = useState(true);
  useEffect(() => setStill(reduced()), []);
  const [shown, setShown] = useState(true);
  useEffect(() => {
    if (!beat) return;
    setOut(false);
    const ink = brush && beat.recipe.ladder === 'L3' && !reduced();
    setShown(!ink);
    if (ink) setInked((n) => n + 1);
    const a = window.setTimeout(() => setOut(true), beat.ms - 900);
    return () => window.clearTimeout(a);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat?.key]);
  const b = beat?.recipe.backdrop;
  if (!beat || !b) return null;
  // the second look is its own painting when there is one (<id>-b), else the first one varied (VARIANT_LOOK)
  const art = (styled ? styleMoodPlate(b.kind, variantIndex(b.kind, b.variant) === 1) : null) ?? chatfxArt(`bg-${b.kind}`, variantIndex(b.kind, b.variant) === 1 ? 'b' : 'a');
  return (
    // client 2026-12-13 (「背景が突然ふわっといい感じで変わった方がいい」): a soft cross-fade in and out, never a cut
    <div className="absolute inset-0" style={{ opacity: out ? 0 : 1, transition: 'opacity .9s cubic-bezier(.4,0,.2,1)' }} data-testid="beat-backdrop" data-backdrop={`${b.kind}:${b.variant}`} data-inked={inked && !shown ? 1 : undefined}>
      <style href="beat-layer" precedence="default">{BEAT_CSS}</style>
      <div className="absolute inset-0" style={{ opacity: shown ? 1 : 0, transition: shown ? 'opacity .35s ease' : 'none', animation: shown && !inked ? 'beat-soft .9s cubic-bezier(.4,0,.2,1) both' : undefined }}>
      {art ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={art}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          // one painting, three looks: its own, mirrored with a warmer light, framed higher and cooler
          style={{ objectPosition: VARIANT_LOOK[variantIndex(b.kind, b.variant)].pos, transform: VARIANT_LOOK[variantIndex(b.kind, b.variant)].flip ? 'scaleX(-1)' : undefined, filter: VARIANT_LOOK[variantIndex(b.kind, b.variant)].filter, animation: still ? undefined : 'beat-push 4s ease-out both' }}
        />
      ) : (
        <div className={`absolute inset-0 bd-${b.kind} bd-${b.kind}-${b.variant}`} />
      )}
      {/* the code-made life on it (rays turning, rain, a lightning flash, rising lights) */}
      <div className={`absolute inset-0 bdl-${b.kind}`} />
      <div className="absolute inset-0" style={{ background: 'linear-gradient(to bottom,rgba(7,11,36,.25),rgba(7,11,36,0) 30%,rgba(7,11,36,0) 60%,rgba(7,11,36,.55))' }} />
      </div>
      {brush && inked > 0 && <BrushSweep run={inked} planet="moon" ms={1300} zIndex={2} onCovered={() => setShown(true)} />}
    </div>
  );
}

const VARIANT_LOOK = [
  { pos: 'center 30%', flip: false, filter: undefined },
  { pos: 'center 40%', flip: true, filter: 'hue-rotate(-12deg) saturate(1.08) brightness(1.04)' },
  { pos: 'center 18%', flip: false, filter: 'hue-rotate(14deg) saturate(.95)' },
] as const;
const BD_VARIANTS: Record<string, string[]> = { celebrate: ['clouds', 'fireworks', 'golden'], storm: ['thunder', 'lamp', 'sea'], love: ['lanterns', 'blossom', 'glow'], surprise: ['impact', 'lines', 'flash'], magic: ['circle', 'aurora', 'starfall'], laugh: ['pop', 'streamers', 'bubbles'] };
const variantIndex = (kind: string, v: string) => Math.max(0, (BD_VARIANTS[kind] ?? []).indexOf(v)) % 3;

// ── face overlays (vector: crisp at any size, one stroke weight, the temple palette) ──

function FaceOverlay({ kind, variant, pl }: { kind: string; variant: string; pl: Place }) {
  const h = pl.head;
  const top = h?.top ?? 0.04;
  const neck = h?.neck ?? 0.3;
  const cx = h?.headCx ?? 0.5;
  const hw = (h?.headW ?? 0.3) * pl.rect.width;
  const hh = (neck - top) * pl.rect.height;
  const eyeY = top + (neck - top) * 0.52;
  const c = at(pl, cx, eyeY);
  // the gag faces are bigger than the face itself (the head "scales up", the mouth overflows): 2.2× at the face
  const big = kind === 'gagmouth' || kind === 'heroic' ? 2.2 : 1.5;
  const art = chatfxArt(kind === 'gagmouth' ? 'fx-gag-face' : kind === 'heroic' ? 'fx-heroic-eyes' : kind === 'tears' ? 'fx-tears' : '', variant);
  // a painted part is square with its eyes in the middle (tears: at the top) — centred on the eyes; the vector ones
  // keep their own frame (eyes a third down)
  const side = hw * big;
  const box: CSSProperties = art
    ? { position: 'absolute', left: c.x - side / 2, top: kind === 'tears' ? c.y - side * 0.08 : c.y - side / 2, width: side, height: side }
    : { position: 'absolute', left: c.x - side / 2, top: c.y - hh * 0.55 * (big / 1.5), width: side, height: hh * 1.6 * (big / 1.5) };
  return (
    <div style={box} className="beat-face" data-face={kind}>
      {art ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={art} alt="" className="absolute inset-0 h-full w-full object-contain" style={{ animation: 'beat-pop .45s cubic-bezier(.2,1.8,.4,1) both' }} />
      ) : (
        <svg viewBox="0 0 150 160" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          {kind === 'gagmouth' && (
            <g style={{ animation: 'beat-pop .4s cubic-bezier(.2,1.8,.4,1) both', transformOrigin: '75px 60px' }}>
              {variant === 'a' ? (
                <>
                  <circle cx="52" cy="52" r="5" fill="#16122a" />
                  <circle cx="98" cy="52" r="5" fill="#16122a" />
                </>
              ) : (
                <path d="M40 54q12-12 24 0M86 54q12-12 24 0" stroke="#16122a" strokeWidth="5" fill="none" strokeLinecap="round" />
              )}
              {/* the giant mouth, overflowing the face */}
              <path d="M30 78 Q75 70 120 78 Q118 150 75 156 Q32 150 30 78Z" fill="#2a0f22" stroke="#16122a" strokeWidth="3.5" strokeLinejoin="round" />
              <path d="M36 82 Q75 76 114 82 L112 92 Q75 87 38 92Z" fill="#fff8f0" />
              <path d="M50 130 Q75 116 100 130 Q92 150 75 151 Q58 150 50 130Z" fill="#ff7d9c" />
            </g>
          )}
          {kind === 'heroic' && (
            <g>
              {[52, 98].map((x) => (
                <g key={x} style={{ animation: 'beat-pop .5s cubic-bezier(.2,1.8,.4,1) both', transformOrigin: `${x}px 56px` }}>
                  <ellipse cx={x} cy="56" rx="15" ry="18" fill="#fff" stroke="#16122a" strokeWidth="3" />
                  <ellipse cx={x} cy="59" rx="10" ry="13" fill="url(#beatIris)" />
                  <path d={`M${x - 2} 44 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z`} fill="#fff" />
                  <circle cx={x + 5} cy="64" r="2.5" fill="#fff" />
                </g>
              ))}
              <path d="M34 34 l22 6 M116 34 l-22 6" stroke="#16122a" strokeWidth="5" strokeLinecap="round" />
              {variant === 'b' && [0, 1, 2, 3, 4, 5].map((k) => <path key={k} d="M75 56 l0 -64" stroke="#fff3c4" strokeWidth="2" opacity=".75" transform={`rotate(${k * 60} 75 56)`} style={{ animation: `beat-ray .9s ${k * 0.05}s ease-out both` }} />)}
              <defs>
                <radialGradient id="beatIris" cx=".5" cy=".4" r=".7">
                  <stop offset="0" stopColor="#ffe9a6" />
                  <stop offset=".5" stopColor="#f2b64a" />
                  <stop offset="1" stopColor="#7a4a10" />
                </radialGradient>
              </defs>
            </g>
          )}
          {kind === 'tears' &&
            [52, 98].map((x, i) => (
              <g key={x}>
                <path d={`M${x} 62 C ${x + (i ? 10 : -10)} 100, ${x + (i ? 22 : -22)} 130, ${x + (i ? 26 : -26)} 170`} stroke="url(#beatTear)" strokeWidth={variant === 'a' ? 12 : 8} fill="none" strokeLinecap="round" className="beat-tear" />
                <defs>
                  <linearGradient id="beatTear" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#e8f6ff" />
                    <stop offset="1" stopColor="#7cc4ff" stopOpacity=".7" />
                  </linearGradient>
                </defs>
              </g>
            ))}
          {kind === 'gaan' && (
            <g style={{ animation: 'beat-drop .5s ease-out both' }}>
              <rect x="20" y="4" width="110" height="60" fill="url(#beatShade)" />
              {Array.from({ length: variant === 'a' ? 9 : 13 }, (_, k) => (
                <line key={k} x1={26 + k * (100 / (variant === 'a' ? 8 : 12))} y1="2" x2={26 + k * (100 / (variant === 'a' ? 8 : 12))} y2={34 + ((k * 7) % 18)} stroke="#1a1640" strokeWidth="2.4" strokeLinecap="round" />
              ))}
              <defs>
                <linearGradient id="beatShade" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#1a1640" stopOpacity=".55" />
                  <stop offset="1" stopColor="#1a1640" stopOpacity="0" />
                </linearGradient>
              </defs>
            </g>
          )}
          {kind === 'sweat' &&
            (variant === 'a' ? [[124, 30, 1], [136, 52, 0.6]] : [[122, 26, 0.9], [26, 34, 0.7], [134, 56, 0.55]]).map(([x, y, s], k) => (
              <path key={k} d={`M${x} ${y} q ${9 * s} ${14 * s} 0 ${20 * s} q ${-9 * s} ${-6 * s} 0 ${-20 * s}z`} fill="#bfe6ff" stroke="#3b6fb0" strokeWidth="2" style={{ animation: `beat-slip 1.6s ${k * 0.15}s ease-in both` }} />
            ))}
          {kind === 'blush' &&
            [40, 110].map((x) => (
              <g key={x} style={{ animation: 'beat-in .5s ease-out both' }}>
                <ellipse cx={x} cy="80" rx="16" ry="8" fill="#ff8fb1" opacity={variant === 'a' ? 0.55 : 0.4} />
                {[-8, 0, 8].map((d) => (
                  <line key={d} x1={x + d - 3} y1="84" x2={x + d + 3} y2="76" stroke="#ff5f8f" strokeWidth="2" strokeLinecap="round" opacity=".8" />
                ))}
              </g>
            ))}
        </svg>
      )}
    </div>
  );
}

// ── arm swaps (painted: skin and sleeve tinted to the person) ──

const SINGLE: ArmKind[] = ['muscle-thumbs', 'muscle-ok', 'muscle-peace', 'muscle-fist'];
function Arms({ kind, variant, pl }: { kind: ArmKind; variant: string; pl: Place }) {
  const src = chatfxArt(`arm-${kind.replace('muscle-', 'muscle-')}`, variant);
  // (the robot's chrome is never tinted; the others take the person's skin and clothes)
  const tinted = useTinted(src, pl, kind !== 'robot');
  if (!src || !tinted) return null;
  const h = pl.head;
  const sy = h?.shoulder ?? 0.33;
  const sl = h?.shoulderL ?? 0.3;
  const sr = h?.shoulderR ?? 0.7;
  const s1 = at(pl, sl, sy);
  const s2 = at(pl, sr, sy);
  const span = Math.max(40, s2.x - s1.x);
  const single = SINGLE.includes(kind);
  // a pair: centred on the body, about 2.4 shoulders wide; one arm: from the shoulder on the side away from the other
  const w = single ? span * 1.5 : span * 2.5;
  const style: CSSProperties = single ? { left: s2.x - w * 0.18, top: s1.y - w * 0.62, width: w, height: w } : { left: (s1.x + s2.x) / 2 - w / 2, top: s1.y - w * 0.32, width: w, height: w };
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={tinted} alt="" className="beat-arms absolute object-contain" style={{ ...style, animation: 'beat-boing .55s cubic-bezier(.2,1.8,.4,1) both' }} data-arms={kind} />
  );
}

/** the arm picture tinted to the person: the skin by their neck's colour, the white cuff by their clothes' (cached) */
const TINTS = new Map<string, string>();
function useTinted(src: string | null, pl: Place, tint = true): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!src) return;
    if (!tint) return setUrl(src);
    const skin = sampleAt(pl.img, pl.head?.headCx ?? 0.5, ((pl.head?.neck ?? 0.3) + (pl.head?.top ?? 0.05)) / 2 + 0.02);
    const cloth = sampleAt(pl.img, pl.head?.headCx ?? 0.5, (pl.head?.shoulder ?? 0.35) + 0.08);
    const key = `${src}|${skin.join(',')}|${cloth.join(',')}`;
    if (TINTS.has(key)) return setUrl(TINTS.get(key)!);
    let live = true;
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const g = c.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height);
        const p = d.data;
        // the art's own skin (a light warm neutral) → theirs, by the ratio of the two; near-white low-saturation = the cuff
        const ref = [232, 196, 170];
        for (let i = 0; i < p.length; i += 4) {
          if (p[i + 3] < 8) continue;
          const [r, gg, b] = [p[i], p[i + 1], p[i + 2]];
          const mx = Math.max(r, gg, b);
          const mn = Math.min(r, gg, b);
          const lum = (r + gg + b) / 3;
          if (mn > 200 && mx - mn < 22) {
            const k = lum / 255;
            p[i] = cloth[0] * k;
            p[i + 1] = cloth[1] * k;
            p[i + 2] = cloth[2] * k;
          } else if (r > gg && gg > b && r - b > 25) {
            p[i] = Math.min(255, (r * skin[0]) / ref[0]);
            p[i + 1] = Math.min(255, (gg * skin[1]) / ref[1]);
            p[i + 2] = Math.min(255, (b * skin[2]) / ref[2]);
          }
        }
        g.putImageData(d, 0, 0);
        const out = c.toDataURL('image/webp', 0.9);
        TINTS.set(key, out);
        if (live) setUrl(out);
      } catch {
        if (live) setUrl(src);
      }
    };
    img.onerror = () => live && setUrl(null);
    img.src = src;
    return () => {
      live = false;
    };
  }, [src, pl.img, pl.head, tint]);
  return url;
}
function sampleAt(img: HTMLImageElement, fx: number, fy: number): [number, number, number] {
  try {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = Math.max(1, Math.round((32 * img.naturalHeight) / Math.max(1, img.naturalWidth)));
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, c.width, c.height);
    const x = Math.min(c.width - 1, Math.max(0, Math.round(fx * c.width)));
    const y = Math.min(c.height - 1, Math.max(0, Math.round(fy * c.height)));
    const d = g.getImageData(x, y, 1, 1).data;
    return d[3] > 40 ? [d[0], d[1], d[2]] : [232, 196, 170];
  } catch {
    return [232, 196, 170];
  }
}

// ── particles (code: counts, hues, angles and timings varied each time) ──

function ParticleField({ kind, count, hue, k }: { kind: string; count: number; hue: number; k: string }) {
  const seed = useRef(0);
  seed.current = [...k].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 7);
  const rnd = (i: number) => {
    const x = Math.sin(seed.current * 13.7 + i * 91.3) * 43758.5453;
    return x - Math.floor(x);
  };
  const n = reduced() ? Math.min(6, count) : count;
  return (
    <div className="absolute inset-0" data-particles={kind} style={{ filter: `hue-rotate(${hue}deg)` }}>
      {Array.from({ length: n }, (_, i) => {
        const x = rnd(i) * 100;
        const d = 1.2 + rnd(i + 50) * 1.4;
        const delay = rnd(i + 99) * 0.6;
        const size = 6 + rnd(i + 7) * 10;
        const common: CSSProperties = { left: `${x}%`, animationDuration: `${d}s`, animationDelay: `${delay}s`, ['--r' as string]: `${(rnd(i + 3) - 0.5) * 720}deg`, ['--dx' as string]: `${(rnd(i + 11) - 0.5) * 80}px` };
        if (kind === 'confetti') return <span key={i} className="pt pt-confetti" style={{ ...common, width: size * 0.6, height: size, background: ['#f2c14e', '#ff9fc4', '#9fe3c8', '#9fc8ff', '#fff3c4'][i % 5] }} />;
        if (kind === 'petals') return <span key={i} className="pt pt-confetti" style={{ ...common, width: size, height: size * 0.7, borderRadius: '60% 0 60% 0', background: 'linear-gradient(135deg,#ffe0ec,#ff9fc4)' }} />;
        if (kind === 'hearts') return <span key={i} className="pt pt-rise" style={{ ...common, fontSize: size + 6, color: '#ff9fc4', textShadow: '0 0 10px rgba(255,160,200,.7)' }}>♥</span>;
        if (kind === 'rain') return <span key={i} className="pt pt-rain" style={{ ...common, width: 1.5, height: 18 + size, background: 'linear-gradient(to bottom,rgba(200,220,255,0),rgba(200,220,255,.8))', animationDuration: `${0.5 + rnd(i) * 0.4}s` }} />;
        if (kind === 'sparkles') return <span key={i} className="pt pt-twinkle" style={{ ...common, top: `${10 + rnd(i + 21) * 60}%`, width: size, height: size, background: 'radial-gradient(circle,#fff 0 18%,rgba(255,243,196,.8) 30%,transparent 70%)' }} />;
        if (kind === 'speed') return <span key={i} className="pt pt-speed" style={{ ...common, top: `${rnd(i + 31) * 100}%`, left: 0, width: '100%', height: 1.5, opacity: 0.5 + rnd(i) * 0.4 }} />;
        return (
          <span key={i} className="pt pt-pop" style={{ ...common, top: `${18 + rnd(i + 41) * 40}%`, fontSize: 22 + size * 1.4, fontWeight: 900, color: '#fff3c4', WebkitTextStroke: '2px #1a1640', paintOrder: 'stroke fill' }}>
            {i % 3 === 0 ? '？' : '！'}
          </span>
        );
      }).slice(0, kind === 'marks' ? 3 : undefined)}
    </div>
  );
}

// ── sounds (made in code: quiet, short) ──

let ac: AudioContext | null = null;
function playBeatSfx(kind: Sfx) {
  try {
    ac ??= new AudioContext();
    const t = ac.currentTime;
    const out = ac.createGain();
    out.gain.value = 0.12;
    out.connect(ac.destination);
    const tone = (f: number, d: number, type: OscillatorType, at0 = 0, glide?: number) => {
      const o = ac!.createOscillator();
      const e = ac!.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, t + at0);
      if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + at0 + d);
      e.gain.setValueAtTime(0, t + at0);
      e.gain.linearRampToValueAtTime(0.6, t + at0 + 0.01);
      e.gain.exponentialRampToValueAtTime(0.001, t + at0 + d);
      o.connect(e).connect(out);
      o.start(t + at0);
      o.stop(t + at0 + d + 0.05);
    };
    const noise = (d: number, from: number, to: number) => {
      const buf = ac!.createBuffer(1, Math.floor(ac!.sampleRate * d), ac!.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length);
      const src = ac!.createBufferSource();
      src.buffer = buf;
      const f = ac!.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(from, t);
      f.frequency.exponentialRampToValueAtTime(to, t + d);
      src.connect(f).connect(out);
      src.start(t);
    };
    if (kind === 'bell') [1046, 1568, 2093].forEach((f, i) => tone(jitter(f, 0.02), 1.2, 'sine', i * 0.09));
    else if (kind === 'chime') [1318, 1976].forEach((f, i) => tone(f, 0.9, 'sine', i * 0.07));
    else if (kind === 'thunder') noise(1.6, 900, 80);
    else if (kind === 'whoosh') noise(0.45, 400, 3200);
    else if (kind === 'pop') tone(jitter(620, 0.1), 0.12, 'sine', 0, 1200);
    else tone(220, 0.38, 'triangle', 0, 520);
  } catch {
    /* no sound here */
  }
}

const BEAT_CSS = `
@keyframes beat-in{from{opacity:0}to{opacity:1}}
@keyframes beat-soft{from{opacity:0;transform:scale(1.025)}to{opacity:1;transform:scale(1)}}
@keyframes beat-push{from{transform:scale(1.06)}to{transform:scale(1)}}
@keyframes beat-pop{0%{transform:scale(.2);opacity:0}70%{transform:scale(1.08);opacity:1}100%{transform:scale(1)}}
@keyframes beat-boing{0%{transform:scale(.3) translateY(20%);opacity:0;filter:brightness(2)}60%{transform:scale(1.08);opacity:1;filter:brightness(1.2)}100%{transform:none;filter:none}}
@keyframes beat-ray{from{opacity:0;stroke-dasharray:0 80}to{opacity:.75;stroke-dasharray:80 0}}
@keyframes beat-drop{from{transform:translateY(-14px);opacity:0}to{transform:none;opacity:1}}
@keyframes beat-slip{0%{transform:translateY(-6px);opacity:0}30%{opacity:1}100%{transform:translateY(16px);opacity:.2}}
.beat-tear{stroke-dasharray:14 10;animation:beat-flow .5s linear infinite}
@keyframes beat-flow{to{stroke-dashoffset:-24}}
.beat-arms{filter:drop-shadow(0 6px 10px rgba(0,0,0,.35))}
.pt{position:absolute;top:-6%;display:block;animation-name:pt-fall;animation-timing-function:linear;animation-fill-mode:both}
.pt-confetti{animation-name:pt-fall;border-radius:2px}
@keyframes pt-fall{from{transform:translate(0,0) rotate(0)}to{transform:translate(var(--dx),112vh) rotate(var(--r))}}
.pt-rise{top:auto;bottom:-6%;animation-name:pt-rise;animation-timing-function:ease-out}
@keyframes pt-rise{from{transform:translateY(0) scale(.6);opacity:0}20%{opacity:1}to{transform:translate(var(--dx),-80vh) scale(1.1);opacity:0}}
.pt-rain{animation-name:pt-rain;animation-iteration-count:4}
@keyframes pt-rain{from{transform:translateY(0)}to{transform:translateY(110vh)}}
.pt-twinkle{animation-name:pt-tw;animation-timing-function:ease-in-out;border-radius:50%}
@keyframes pt-tw{0%,100%{transform:scale(.2);opacity:0}50%{transform:scale(1.2) rotate(45deg);opacity:1}}
.pt-speed{background:linear-gradient(90deg,transparent,rgba(220,250,255,.9),transparent);animation-name:pt-speed;animation-timing-function:ease-in}
@keyframes pt-speed{from{transform:translateX(-100%)}to{transform:translateX(100%)}}
.pt-pop{animation-name:beat-pop;animation-timing-function:cubic-bezier(.2,1.8,.4,1)}
/* backdrops drawn in code (until / beside the painted ones): the temple palette, soft and premium */
.bd-celebrate{background:radial-gradient(80% 50% at 50% 8%,rgba(255,236,190,.95),rgba(255,190,150,.5) 40%,rgba(80,40,90,.0) 75%),linear-gradient(180deg,#f7d9a8 0%,#d99ab8 45%,#2a1d4a 100%)}
.bd-celebrate-fireworks{background:radial-gradient(circle at 25% 22%,rgba(255,220,140,.9) 0 2%,rgba(255,200,120,.35) 8%,transparent 16%),radial-gradient(circle at 72% 30%,rgba(255,160,200,.9) 0 2%,rgba(255,140,190,.35) 9%,transparent 17%),linear-gradient(180deg,#0e1240,#1d1650 60%,#0a0b24)}
.bd-celebrate-golden{background:radial-gradient(70% 60% at 50% 0%,rgba(255,226,150,.95),rgba(220,160,60,.35) 50%,transparent 80%),linear-gradient(180deg,#e9c27a,#7a4a20 70%,#1b1030)}
.bdl-celebrate{background:repeating-conic-gradient(from -10deg at 50% -10%,rgba(255,250,230,.22) 0 3deg,transparent 3deg 12deg);mask-image:linear-gradient(180deg,#000 10%,transparent 75%);animation:bd-turn 8s linear infinite;transform-origin:50% -10%}
@keyframes bd-turn{to{transform:rotate(8deg)}}
.bd-storm{background:linear-gradient(180deg,#1a2040 0%,#232b4f 40%,#0b0f22 100%)}
.bd-storm-lamp{background:radial-gradient(30% 22% at 70% 40%,rgba(255,214,140,.45),transparent 70%),linear-gradient(180deg,#151a33,#0b0e1f)}
.bd-storm-sea{background:linear-gradient(180deg,#3a4566 0%,#6b6f86 45%,#2a3048 55%,#141a2c 100%)}
.bdl-storm{background:repeating-linear-gradient(100deg,transparent 0 18px,rgba(200,215,255,.18) 18px 19px);animation:bd-rain .4s linear infinite,bd-flash 3.4s .6s ease-out 1}
@keyframes bd-rain{to{background-position:-30px 60px}}
@keyframes bd-flash{0%,100%{box-shadow:inset 0 0 0 9999px rgba(255,255,255,0)}4%{box-shadow:inset 0 0 0 9999px rgba(230,240,255,.55)}8%{box-shadow:inset 0 0 0 9999px rgba(255,255,255,0)}12%{box-shadow:inset 0 0 0 9999px rgba(230,240,255,.35)}20%{box-shadow:inset 0 0 0 9999px rgba(255,255,255,0)}}
.bd-love{background:radial-gradient(70% 50% at 50% 30%,rgba(255,200,220,.85),rgba(255,170,190,.35) 50%,transparent 80%),linear-gradient(180deg,#f3c1cf,#a76c9a 55%,#2b1a3e)}
.bd-love-blossom{background:radial-gradient(60% 45% at 50% 25%,rgba(255,226,236,.9),rgba(240,170,200,.3) 55%,transparent 80%),linear-gradient(180deg,#fbe1ea,#c07aa0 60%,#2b1a3e)}
.bd-love-glow{background:radial-gradient(50% 40% at 50% 40%,rgba(255,214,190,.8),transparent 70%),linear-gradient(180deg,#5a3360,#2b1a3e)}
.bdl-love{background:radial-gradient(circle at 20% 70%,rgba(255,220,180,.45) 0 6px,transparent 7px),radial-gradient(circle at 80% 60%,rgba(255,220,180,.4) 0 8px,transparent 9px),radial-gradient(circle at 60% 85%,rgba(255,200,220,.4) 0 5px,transparent 6px);background-size:100% 100%;animation:bd-rise 4s ease-out both}
@keyframes bd-rise{from{background-position:0 40px}to{background-position:0 -60px}}
.bd-surprise{background:repeating-conic-gradient(from 0deg at 50% 32%,#f4f8ff 0 2.2deg,#152060 2.2deg 9deg)}
.bd-surprise-lines{background:repeating-conic-gradient(from 3deg at 50% 30%,#dff6ff 0 1.6deg,#0c1440 1.6deg 7deg)}
.bd-surprise-flash{background:radial-gradient(circle at 50% 32%,#fff 0 8%,#bfe8ff 18%,#13205c 60%)}
.bdl-surprise{background:radial-gradient(circle at 50% 32%,rgba(255,255,255,.9) 0 6%,transparent 26%);animation:beat-pop .5s ease-out both}
.bd-magic{background:radial-gradient(60% 40% at 50% 30%,rgba(160,200,255,.35),transparent 70%),linear-gradient(180deg,#0b1440,#141c56 50%,#070a22)}
.bd-magic-aurora{background:linear-gradient(170deg,rgba(120,255,220,.35),transparent 40%),linear-gradient(190deg,rgba(170,140,255,.35),transparent 50%),linear-gradient(180deg,#081232,#05081c)}
.bd-magic-starfall{background:radial-gradient(1px 1px at 20% 20%,#fff,transparent),radial-gradient(1.5px 1.5px at 70% 15%,#fff,transparent),radial-gradient(1px 1px at 45% 40%,#fff,transparent),linear-gradient(180deg,#0a1038,#060920)}
.bdl-magic{background:radial-gradient(closest-side,transparent 74%,rgba(210,230,255,.5) 75% 76%,transparent 77%) 50% 26%/70vmin 70vmin no-repeat,radial-gradient(closest-side,transparent 60%,rgba(210,230,255,.35) 61% 62%,transparent 63%) 50% 26%/52vmin 52vmin no-repeat;animation:bd-spin 9s linear infinite}
@keyframes bd-spin{to{filter:hue-rotate(40deg)}}
.bd-laugh{background:linear-gradient(180deg,#ffd9a8,#ffb0c8 50%,#7a64c8)}
.bd-laugh-streamers{background:linear-gradient(180deg,#bfe6ff,#ffd0e6 55%,#6a5ab8)}
.bd-laugh-bubbles{background:radial-gradient(circle at 30% 30%,rgba(255,255,255,.6) 0 12px,transparent 13px),radial-gradient(circle at 70% 45%,rgba(255,255,255,.5) 0 18px,transparent 19px),linear-gradient(180deg,#ffe6b0,#ff9fc4 60%,#6a5ab8)}
.bdl-laugh{}
@media (prefers-reduced-motion: reduce){.pt,.bdl-celebrate,.bdl-storm,.bdl-love,.bdl-magic,.beat-tear{animation:none!important}}
`;

export { CHATFX_ART };
