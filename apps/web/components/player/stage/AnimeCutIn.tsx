'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type Ref } from 'react';
import { LyricBurst } from '../LyricBurst';
import { GoldStorm, InkStroke, useUiTokens, warmGoldStorm } from '@/components/brushui';
import { pick } from '@/lib/brushui/sprites';
import { BRUSH_FACE, mix } from '@/lib/brushui/tokens';
import { lookOf, useShowPlanet } from './showPlanet';
import { bustCrop, useHead } from '@/lib/talk/figureBox';

/** client 2026-12-08 (chat cut-ins): the band's colours and its decoration, by the line's mood (shows leave it out) */
export type CutBand = { c: string; b0: string; b1: string; edge: string; deco: 'sparkle' | 'speed' | 'glow' | 'pop' | 'rune' };

/**
 * The anime-style cut-in (client 2026-12-07: the race's hologram was too faint → 「アニメのカットインみたいな感じ」),
 * shared by the Saturn record race and Jupiter's ショータイム: a dark band in the member's colour slides across with
 * focus lines and a white flash and a little shake, the character's close-up inside it, their name in bold and their
 * words popping in on the beat (LyricBurst; the caller's frame loop writes `--said` on `wordsRef`); after ~0.8 s the
 * band narrows to a strip so the play behind stays visible; `out` slides it away. Pre-made CSS only (transforms move).
 */
export function AnimeCutIn({
  out,
  name,
  face,
  colour,
  words,
  wordsKey,
  wordsRef,
  zoom = 1,
  style,
  testId,
  rap = false,
  bust = false,
  band,
  special = false,
}: {
  out: boolean;
  name: string;
  /** the close-up: their chibi (else their figure); none: a soft disc */
  face: string | null;
  colour: string;
  words: string;
  /** a new key per phrase re-runs the pop-in */
  wordsKey: string;
  wordsRef?: Ref<HTMLDivElement>;
  zoom?: number;
  /** where it sits (top / left / height / zIndex) */
  style?: CSSProperties;
  testId?: string;
  /** the words are a rap line (the record race), not a work's title: cut by word to pop in on the beat */
  rap?: boolean;
  /**
   * client 2026-12-08 (chat): the character as a BUST-UP — chest up, the face big, cropped by where the figure's head and
   * neck are (else the centred upper part); the head may rise above the band's top, the bottom edge stays clean
   */
  bust?: boolean;
  /** client 2026-12-08 (chat): the band's colours and decoration by the mood (over the planet's) */
  band?: CutBand;
  /**
   * client 2026-12-14: a SPECIAL moment (a chat's climax, a big reveal): opens with the gold brush-storm. Off for every
   * everyday cut-in (shows, ordinary chat lines) — design/quality/kit.md 「特別な瞬間のカットイン」
   */
  special?: boolean;
}) {
  // client 2026-12-08: the band's dark ends and edge lines in the open show's planet colours (none known: gold-and-violet)
  const planetLook = lookOf(useShowPlanet());
  const look = band ? { b0: band.b0, b1: band.b1, edge: band.edge } : planetLook;
  const head = useHead(bust ? face : null);
  // the band's paint: the member's (or the mood's) colour pushed towards night ink, its edge the colour itself lightened
  // stage 1: the band is the planet's night ink (the kit's tokens: the same paint as every button and panel there), its
  // top edge the member's colour — a chat mood (band) keeps its own colour, pushed to night
  const tk = useUiTokens();
  const base = /^#[0-9a-f]{6}$/i.test(band?.c ?? colour) ? (band?.c ?? colour) : tk.light;
  const bandInk = band ? mix(base, '#0b0716', 0.66) : tk.ink;
  // stage 3 (2026-12-14): the top edge is the member's own colour as paint (no cream-gold line across every cut-in)
  const edgeInk = mix(base, '#0b0716', 0.12);
  const crop = bust ? bustCrop(head) : null;
  // a picture without its own cut-out (a member's photo face) gets a soft round vignette instead of standing on the band
  const [opaque, setOpaque] = useState(false);
  useLayoutEffect(() => setOpaque(false), [face]);
  // a long name shrinks to fit its room (down to 60%, never under 20 px) before it is ever cut with "…"
  const nameRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const el = nameRef.current;
      if (!el) return;
      el.style.fontSize = '';
      const room = el.clientWidth;
      const need = el.scrollWidth;
      if (room > 0 && need > room) {
        const px = parseFloat(getComputedStyle(el).fontSize) || 0;
        // never below ~20 px before the strip's scale, so a phone keeps the name ≥ 16 px when the band narrows
        // (a narrow band beside a screen — Mars's drive-in on a wide screen — may go smaller rather than cut the name)
        const floor = room < 300 ? Math.max(px * 0.3, 12) : Math.max(px * 0.6, 20);
        if (px) el.style.fontSize = `${Math.max(floor, (px * room) / need - 0.5)}px`;
      }
    };
    fit();
    // the serif arrives late on a first visit and is wider than its fallback: fit again once it is in
    let live = true;
    document.fonts?.ready.then(() => live && fit());
    return () => {
      live = false;
    };
  }, [name, zoom]);
  // audit 2026-12-07 (one rule for every show): the cut-in never sits on the thing the show is about — whatever the show
  // marks with `data-cut-focus` (the open book, the cabinet's screen, the big screen and the posing figure, the radio's
  // screen). It moves above or below it where there is room; where there is none (a phone held upright, the focus filling
  // the screen) it shows its flash and name, then slides away after ~1.3 s instead of staying ~2.8 s.
  const cutRef = useRef<HTMLDivElement>(null);
  const [early, setEarly] = useState(false);
  // leaving early: every word is put in at once first, so the title is never cut short (Mars stopped at 「ゲート・」)
  const [allIn, setAllIn] = useState(false);
  // stage 1 (C3, 「KIMORINの、」 left hanging when the show's beat clock stalls — no sound, a silent phone): a work's title
  // is always whole after 1.4 s, whatever the caller's --said says (a rap line keeps following the beat)
  useEffect(() => {
    if (rap) return;
    const k = window.setTimeout(() => setAllIn(true), 1400);
    return () => window.clearTimeout(k);
  }, [rap, wordsKey]);
  // client 2026-12-14: the gold brush-storm (thousands of small gold strokes piled up as focus lines towards the character,
  // breaking away after ~0.8 s as the band narrows to its strip) is for SPECIAL moments only — `special` (a chat's climax,
  // design/quality/kit.md). Everyday cut-ins (shows, ordinary chat lines) keep the plain slab (client: 「普段使いには派手すぎ」);
  // reduced motion keeps the plain slab too.
  const gold = !!special && !reducedMotionNow();
  const [goldRun] = useState(() => Date.now() % 100000 || 1);
  const [goldOut, setGoldOut] = useState(false);
  useEffect(() => {
    if (!gold) return;
    warmGoldStorm();
    const k = window.setTimeout(() => setGoldOut(true), 900);
    return () => window.clearTimeout(k);
  }, [gold]);
  const [moveTop, setMoveTop] = useState<number | null>(null);
  const [moveH, setMoveH] = useState<number | null>(null);
  useLayoutEffect(() => {
    let away = 0;
    let all = 0;
    const settle = () => {
      const el = cutRef.current;
      const host = el?.offsetParent as HTMLElement | null;
      if (!el || !host) return;
      const focus = [...document.querySelectorAll<HTMLElement>('[data-cut-focus]')]
        .map((f) => f.getBoundingClientRect())
        .filter((r) => r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < innerHeight);
      if (!focus.length) return;
      const hr = host.getBoundingClientRect();
      const h = el.offsetHeight;
      const t0 = el.offsetTop;
      const x0 = el.offsetLeft;
      const x1 = x0 + el.offsetWidth;
      // only what shares the band's columns counts (a wide screen sets the band beside the focus: nothing to move)
      const rs = focus
        .map((r) => ({ top: r.top - hr.top, bottom: r.bottom - hr.top, left: r.left - hr.left, right: r.right - hr.left }))
        .filter((r) => r.left < x1 - 6 && r.right > x0 + 6);
      if (!rs.length) return;
      // the free gaps in the band's columns: above the first focus, between two (the big screen and the figure under it),
      // below the last (audit 2: the focus used to count as one block from the top one's top to the bottom one's bottom)
      const merged: { top: number; bottom: number }[] = [];
      for (const r of [...rs].sort((a, b) => a.top - b.top)) {
        const m = merged[merged.length - 1];
        if (m && r.top <= m.bottom + 6) m.bottom = Math.max(m.bottom, r.bottom);
        else merged.push({ top: r.top, bottom: r.bottom });
      }
      const hits = (t: number, hh = h) => merged.some((m) => t < m.bottom - 6 && t + hh > m.top + 6);
      if (!hits(t0)) return;
      const minTop = 52;
      const maxBottom = hr.height - 64;
      const gaps: { a: number; b: number }[] = [];
      let from = minTop;
      for (const m of merged) {
        gaps.push({ a: from, b: m.top - 8 });
        from = Math.max(from, m.bottom + 8);
      }
      gaps.push({ a: from, b: maxBottom });
      const open = gaps.filter((g) => g.b - g.a > 0);
      // the whole band in a gap (nearest to where it sits), else a slimmer band (never under 140 px) in the biggest gap
      const full = open.filter((g) => g.b - g.a >= h).map((g) => Math.min(Math.max(t0, g.a), g.b - h));
      const big = open.sort((x, y) => y.b - y.a - (x.b - x.a))[0];
      if (full.length) {
        full.sort((a, b) => Math.abs(a - t0) - Math.abs(b - t0));
        setMoveTop(full[0]);
      } else if (big && big.b - big.a >= 140) {
        setMoveH(big.b - big.a);
        setMoveTop(big.a);
      } else if (!away) {
        all = window.setTimeout(() => setAllIn(true), 700);
        away = window.setTimeout(() => setEarly(true), 2000);
      }
    };
    settle();
    // the focus may still be flying in: look once more when it has landed
    const again = window.setTimeout(settle, 450);
    return () => {
      window.clearTimeout(again);
      window.clearTimeout(away);
      window.clearTimeout(all);
    };
  }, [zoom]);
  return (
    <>
      {/* audit 2: hoisted into <head> once and kept (React 19's precedence): a <style> mounted with every cut-in made the
          browser restyle and re-lay out the whole page under the show (~200 ms on a slow phone, once per cut-in) */}
      <style href="anime-cut-in" precedence="default">
        {CUT_CSS}
      </style>
      <div
        ref={cutRef}
        className={`rcCut${out || early ? ' rcOut' : ''}${allIn ? ' rcAll' : ''}`}
        style={{ ...style, ...(moveTop != null ? { top: moveTop } : {}), ...(moveH != null ? { height: moveH } : {}), ['--c' as string]: band?.c ?? colour, ...(look ? { ['--b0' as string]: look.b0, ['--b1' as string]: look.b1, ['--ed' as string]: look.edge } : {}) } as CSSProperties}
        data-testid={testId}
        aria-live="polite"
      >
        {/* stage 1 of the polish (client 2026-12-14, C3): the band is a slab of paint (the brush kit's stroke) in the
            member's colour pushed to night ink, a light stroke riding its top edge — no flat ribbon, no rays, no flash */}
        {gold && (
          <div className="rcGold" aria-hidden data-testid={testId ? `${testId}-gold` : undefined}>
            <GoldStorm run={goldRun} focus={[0.22, 0.5]} clear={[0.12, 0.26]} out={out || early || goldOut} formS={0.26} bleed={false} />
          </div>
        )}
        <div className="rcBand" aria-hidden>
          <InkStroke sprite={pick('slab', name)} h={220} colour={bandInk} opacity={0.94} style={gold ? { top: '14%', marginTop: 0, height: '72%', left: '30%', width: '72%' } : { top: '8%', marginTop: 0, height: '84%' }} />
          <InkStroke sprite={pick('band', `${name}-edge`)} h={24} colour={edgeInk} opacity={0.95} style={gold ? { top: 'calc(14% - 8px)', marginTop: 0, left: '34%', width: '62%' } : { top: 'calc(8% - 8px)', marginTop: 0, left: '6%', width: '82%' }} />
        </div>
        {band && <div className={`rcDeco rcDeco-${band.deco}`} aria-hidden />}
        <div className="rcBody" style={{ zoom }}>
          <div className={`rcFace${opaque ? ' rcRound' : ''}${crop && !opaque ? ' rcBust' : ''}`}>
            {face ? (
              <img
                src={face}
                alt=""
                draggable={false}
                onLoad={(e) => setOpaque(isOpaqueCorner(e.currentTarget))}
                // the crop's span fills the band's height and a quarter above it (the head breaks out of the top); the
                // head's middle on the face column's middle
                style={crop && !opaque ? { height: `${125 / (crop.bottom - crop.top)}%`, top: `${-25 - (crop.top * 125) / (crop.bottom - crop.top)}%`, bottom: 'auto', ['--hx' as string]: `${-crop.cx * 100}%` } : undefined}
              />
            ) : (
              <div className="rcNoFace" />
            )}
          </div>
          <div className="rcText">
            <div ref={nameRef} className="rcName" style={{ fontFamily: BRUSH_FACE }}>{name}</div>
            <div ref={wordsRef} className="rcWords" style={{ ['--said' as string]: '0' } as CSSProperties}>
              <LyricBurst key={wordsKey} text={words} colour={colour} accent="#ffffff" title={!rap} lines={rap ? 3 : 2} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

const reducedMotionNow = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Whether a loaded picture has no transparency at its corners (a square photo, not a cut-out). A picture the page may
 * not read (another host without CORS) counts as a cut-out: the chibis, the usual case, all carry alpha.
 */
export function isOpaqueCorner(img: HTMLImageElement): boolean {
  try {
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 8;
    const x = c.getContext('2d');
    if (!x) return false;
    x.drawImage(img, 0, 0, 8, 8);
    const d = x.getImageData(0, 0, 8, 8).data;
    const corner = (px: number, py: number) => d[(py * 8 + px) * 4 + 3];
    return [corner(0, 0), corner(7, 0), corner(0, 7), corner(7, 7)].every((a) => a > 240);
  } catch {
    return false;
  }
}

// audit 2026-12-07 (金星のショー, 4× CPU): the zooming face (its drop-shadow) and the band each on their own layer, so
// their filter and gradient are drawn once and only moved — they were re-drawn every frame of the 3 s zoom
const CUT_CSS = `
.rcCut{position:absolute;right:0;height:clamp(150px,30vh,300px);pointer-events:none;transition:top .3s cubic-bezier(.3,0,.2,1);animation:rcIn .32s cubic-bezier(.2,1.25,.35,1) both}
.rcCut.rcOut{animation:rcAway .36s cubic-bezier(.6,0,.8,.4) both}
@keyframes rcIn{from{transform:translateX(-112%)}to{transform:none}}
@keyframes rcAway{from{transform:none;opacity:1}to{transform:translateX(112%);opacity:.6}}
.rcBand{position:absolute;inset:0 -6%;transform:skewY(-6deg);transform-origin:50% 0;
 animation:rcShake .3s steps(6) both,rcStrip .42s .8s cubic-bezier(.4,0,.2,1) forwards;will-change:transform}
@keyframes rcStrip{to{transform:skewY(-6deg) scaleY(.62)}}
@keyframes rcShake{0%{translate:0 0}25%{translate:-6px 3px}50%{translate:5px -3px}75%{translate:-3px 2px}100%{translate:0 0}}
.rcFlash{display:none}
/* the gold brush-storm: wider and taller than the band, skewed with it, never squashed by the strip (uniform strokes) */
.rcGold{position:absolute;inset:-28% -8%;transform:skewY(-6deg);transform-origin:50% 0;pointer-events:none}
@keyframes rcFlashA{0%{opacity:.55}100%{opacity:0}}
.rcBody{position:absolute;inset:0;display:flex;align-items:center;gap:3%;padding:0 4%;transform-origin:0 0;animation:rcBodyStrip .42s .8s cubic-bezier(.4,0,.2,1) forwards}
@keyframes rcBodyStrip{to{transform:scale(.62)}}
/* client 2026-12-08 (「キャラの背景やキャラが四角く切り取られている」): the close-up is the chibi's own cut-out (every chibi
   carries alpha) — no panel behind it and no crop box: it stands on the band, its head may rise above the band's top
   edge, only its feet fade out where they meet the band's lower edge; a soft round glow in their colour sits behind */
.rcFace{position:relative;flex:0 0 auto;align-self:stretch;width:min(40%,32vh);margin-right:2%;overflow:visible}
.rcFace::before{content:"";position:absolute;left:-18%;right:-18%;top:-6%;bottom:-6%;
 background:radial-gradient(closest-side,color-mix(in srgb,var(--c) 55%,#fff8ea) 0%,color-mix(in srgb,var(--c) 30%,transparent) 50%,transparent 100%);opacity:.5}
.rcFace img{position:absolute;left:50%;bottom:0;height:128%;width:auto;max-width:108%;object-fit:contain;object-position:50% 100%;
 transform:translateX(-50%) scale(1);transform-origin:50% 100%;animation:rcZoom 3.2s ease-out both;will-change:transform;
 -webkit-mask-image:linear-gradient(to bottom,#000 78%,transparent 100%);mask-image:linear-gradient(to bottom,#000 78%,transparent 100%);
 filter:drop-shadow(0 6px 10px rgba(0,0,0,.45))}
@keyframes rcZoom{from{transform:translateX(-50%) scale(.96)}to{transform:translateX(-50%) scale(1.06)}}
/* client 2026-12-08 (chat): the bust-up — the picture placed by its crop, free above the band, clipped clean at its bottom */
.rcBust{clip-path:inset(-60% -45% 0 -45%)}
.rcBust img{max-width:none;width:auto;-webkit-mask-image:none;mask-image:none;transform:translateX(var(--hx,-50%));transform-origin:50% 30%;animation:rcBustZoom 3.2s ease-out both}
@keyframes rcBustZoom{from{transform:translateX(var(--hx,-50%)) scale(.97)}to{transform:translateX(var(--hx,-50%)) scale(1.05)}}
.rcBust::before{top:-20%;bottom:0}
/* the mood's decoration over the band (under the character): sparkles, speed lines, a soft glow, pop dots, runes */
.rcDeco{position:absolute;inset:0 -6%;transform:skewY(-6deg);transform-origin:50% 0;pointer-events:none;mix-blend-mode:screen;overflow:hidden}
.rcDeco-sparkle{background:radial-gradient(2px 2px at 12% 30%,#fff,transparent 70%),radial-gradient(3px 3px at 68% 22%,#fff8d8,transparent 70%),radial-gradient(2px 2px at 84% 70%,#fff,transparent 70%),radial-gradient(4px 4px at 42% 78%,#ffe6f2,transparent 70%),radial-gradient(2px 2px at 92% 40%,#fff,transparent 70%);animation:rcTw 1.4s ease-in-out infinite alternate}
@keyframes rcTw{from{opacity:.45}to{opacity:1}}
.rcDeco-speed{background:repeating-linear-gradient(90deg,rgba(255,255,255,0) 0 22px,rgba(220,250,255,.55) 22px 24px,rgba(255,255,255,0) 24px 61px);animation:rcSpd .35s linear infinite}
@keyframes rcSpd{from{background-position:0 0}to{background-position:-61px 0}}
.rcDeco-glow{display:none}
.rcDeco-pop{background:radial-gradient(circle at 20% 30%,rgba(255,255,255,.5) 0 5px,transparent 6px),radial-gradient(circle at 75% 65%,rgba(255,255,255,.4) 0 7px,transparent 8px),radial-gradient(circle at 55% 25%,rgba(255,240,180,.5) 0 4px,transparent 5px);background-size:120px 90px;animation:rcSpd 1.2s linear infinite}
.rcDeco-rune{background:radial-gradient(closest-side,transparent 72%,rgba(220,235,255,.5) 73% 74%,transparent 75%) 22% 50%/180px 180px no-repeat,radial-gradient(closest-side,transparent 60%,rgba(220,235,255,.35) 61% 62%,transparent 63%) 22% 50%/130px 130px no-repeat;animation:rcTw 1.8s ease-in-out infinite alternate}
@media (prefers-reduced-motion: reduce){.rcDeco{animation:none!important}.rcBust img{animation:none}}
.rcRound img{height:100%;bottom:0;-webkit-mask-image:radial-gradient(closest-side,#000 70%,transparent 100%);mask-image:radial-gradient(closest-side,#000 70%,transparent 100%);filter:none}
.rcNoFace{position:absolute;inset:12% 8%;border-radius:50%;background:#ffd7ef}
.rcText{min-width:0;flex:1 1 auto;display:flex;flex-direction:column;align-items:flex-start;gap:.2em}
.rcName{font-weight:400;color:#fff8ea;font-size:clamp(26px,7vw,52px);line-height:1.1;letter-spacing:.06em;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis;
 -webkit-text-stroke:.04em #fff8ea;text-shadow:0 3px 0 rgba(0,0,0,.35)}
.rcWords{width:100%}
.rcAll .cyTok{--p:1}
.rcWords .cyLyric{justify-content:flex-start;max-width:100%;font-size:max(18px,calc(clamp(20px,5.4vw,40px) * var(--fit,1)))}
/* client 2026-12-07 (phone: the name and title got tiny once the band narrowed): a narrow screen narrows less, so the
   name stays ≥ 16 px and the words ≥ 14 px on screen */
@media (max-width: 600px){.rcBand{animation:rcShake .3s steps(6) both,rcStripP .42s .8s cubic-bezier(.4,0,.2,1) forwards}.rcBody{animation:rcBodyStripP .42s .8s cubic-bezier(.4,0,.2,1) forwards}}
@keyframes rcStripP{to{transform:skewY(-6deg) scaleY(.78)}}
@keyframes rcBodyStripP{to{transform:scale(.8)}}
@media (max-width: 600px) and (prefers-reduced-motion: reduce){.rcBand{animation:rcStripP .01s .8s forwards}}
@media (prefers-reduced-motion: reduce){.rcFlash{display:none}.rcBand{animation:rcStrip .01s .8s forwards}.rcFace img{animation:none}}
`;
