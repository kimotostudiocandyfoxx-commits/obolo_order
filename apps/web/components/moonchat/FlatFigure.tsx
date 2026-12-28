'use client';

import { useDefaultFigureUrl } from '@/lib/profile/defaultFigureClient';
import { parseDpToken } from '@/lib/profile/defaultFigure';
import { useEffect, useId, useRef } from 'react';
import { nodAt, type LipTrack } from '@/lib/rig/lipsync';
import { ART, FACE_BOXES } from '@/lib/moonchat/faceBoxes';
import { slotAt, type MarkKind, type RenderPlan } from '@/lib/moonchat/adapter';
import { packUrls, resolveSticker, usablePack, type StickerPack } from '@/lib/moonchat/stickers';
import { lineTrack, mouthAtTime, CLOSED } from '@/lib/moonchat/mouth';
import { flapAt, flapSchedule, FLAP_DWELL_MS, type FlapEvent, type FlapMode } from '@/lib/moonchat/flap';
import { loadSheet, motionClock, shouldPlayMotion } from '@/lib/moonchat/motionPlayer';
import type { McSpec } from '@/lib/memberColor/previewFlag';
import { tintedSheet, useRecolouredState } from '@/lib/memberColor/useRecoloured';
import { Accessories, type Acc } from '@/components/profile/Glasses';
import { addPose, camTarget, idleAt, popAt, motionAt, talkAt } from '@/lib/moonchat/motion';

/**
 * The Moon chat's speaker: the flat ~2.7-head chibi (public/lab/chibi2d/<id>.webp, 512x768) moved by code, plus flat overlays drawn in
 * the picture's own pixel space (SVG, viewBox = the art): a vector mouth that follows the
 * words' lip track (lib/rig/lipsync via lib/moonchat/mouth), cheek blush, tears and the gag marks. One requestAnimationFrame loop writes
 * a few attributes; React renders once per line. `mouth={false}` = the fallback (body bob only, no overlay mouth).
 * One-figure camera: a push-in around the face (lib/moonchat/motion camTarget).
 * Hook for the 3D -> 2D hand-over: the caller animates this component's wrapper (MoonChatView `enterFrom`).
 * NO eye overlays (owner 12/21): the figure never blinks and never closes or covers its eyes (no lids, no squint, no expression swap that shuts them).
 * TODO(stage 2): arm swaps and the painted gag faces (plan.hooks) — only flat marks are drawn today.
 */
export type FlatFigureProps = {
  id: string;
  /** figure height, CSS px */
  h: number;
  /** the line being said now (null = listening / neutral) and a key that changes with each new line */
  plan: RenderPlan | null;
  lineKey: string;
  mouth?: boolean;
  /** the speaker's stickers (one closed-mouth picture per feeling): when given they replace the chibi picture, the lids and the vector mouth; the code only bobs (to the lip track's rhythm), pops and adds marks */
  stickers?: StickerPack | null;
  /** the mouth-flap swap experiment (?flap=raw|head): closed <-> open pictures at the lip track's smoothed timings; emotions without an accepted open picture stay closed */
  flap?: FlapMode;
  /** the minimum time a flap picture stays (ms) */
  flapMs?: number;
  /** a counter: every change skips the motion sticker that is playing (the view bumps it on a tap) */
  skipMotion?: number;
  /** a motion sticker starts / ends playing */
  onMotion?: (playing: boolean) => void;
  /** reduced motion / light mode: breathing only, no camera, no overlay motion beyond the face */
  calm?: boolean;
  /** PREVIEW ONLY (?mc=<id>&robe=whitish|full, lib/memberColor/previewFlag.ts): the robe recoloured in the member colour; null / absent = the original art, nothing loaded */
  mc?: McSpec | null;
  /** what the saved profile puts on the stand-in head (animal ears + round sunglasses, lib/profile/look.ts); drawn as an SVG overlay at the eye line, null = nothing */
  acc?: Acc | null;
  /** the member's own generated figure (512x768, stage 2B): drawn instead of the stand-in picture; the stand-in's mouth / blink overlays and motion stickers do not apply to it (null = the stand-in as before) */
  figureUrl?: string | null;
  /** stage 5D: the member's look is not known yet (the profile / ring has not answered): draw nothing, never the art's own red robe; it fades in when `pending` turns false */
  pending?: boolean;
};

const INK = '#3a2418';
/** the feeling showing at `t` s into the line (the sender's slot, with their per-phrase marks; it holds through the words and a moment after) */
const id0 = (p: RenderPlan | null, t: number): string => (p ? slotAt(p, t) : 'neutral');
const mix = (hex: string, to: string, k: number) => {
  const a = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const b = [1, 3, 5].map((i) => parseInt(to.slice(i, i + 2), 16));
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join('');
};
const seedOf = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 5);

export function FlatFigure({ id, h, plan, lineKey, mouth = false, calm = false, stickers: given = null, flap = 'none', flapMs = FLAP_DWELL_MS, skipMotion = 0, onMotion, mc = null, acc = null, figureUrl = null, pending = false }: FlatFigureProps) {
  const isDp = !!parseDpToken(figureUrl);
  if (isDp) mc = null; // a default animal profile is already in the member colour: never recolour it again
  const stickers = !figureUrl && usablePack(given) ? given : null;
  const mcRef = useRef(mc);
  mcRef.current = mc;
  // the picture shown at rest comes first, so the figure can appear as soon as THAT one is recoloured (never the art's own red for a frame: the figure is held hidden until then, then fades in)
  const restUrl = stickers ? resolveSticker(stickers, 'neutral')?.still.url ?? null : null;
  const urlList = mc ? (stickers ? [...(restUrl ? [restUrl] : []), ...packUrls(stickers, flap !== 'none').filter((u) => u !== restUrl)] : [figureUrl ?? `/lab/chibi2d/${id}.webp`]) : [];
  const { map: tint, settled } = useRecolouredState(urlList, mc);
  // a default animal profile (`dp:` token, Phase D) is composed once per device; the figure stays hidden until that picture is ready
  const dpUrl = useDefaultFigureUrl(figureUrl);
  const shown = !pending && settled && (!isDp || !!dpUrl);
  const fb = FACE_BOXES[id] ?? FACE_BOXES.e01;
  const uid = useId().replace(/:/g, '');
  const w = (h * ART.w) / ART.h;
  const k = h / ART.h;
  const [lx, ly, rx, ry] = fb.eye;
  const [mx, my, mw] = fb.mouth;
  const eyeY = (ly + ry) / 2;
  const lipDark = mix(fb.lip, '#3a1414', 0.55);
  const refs = useRef<Record<string, SVGElement | HTMLElement | null>>({});
  const r = (name: string) => (el: SVGElement | HTMLElement | null) => void (refs.current[name] = el);
  const live = useRef({ plan, lineKey, t0: 0, tr: null as LipTrack | null, flapEv: [] as FlapEvent[] });
  const skipRef = useRef(skipMotion);
  skipRef.current = skipMotion;
  const onMotionRef = useRef(onMotion);
  onMotionRef.current = onMotion;
  live.current.plan = plan;

  // a new line: restart the clock and the lip track (the loop reads `live`)
  useEffect(() => {
    live.current.lineKey = lineKey;
    live.current.t0 = performance.now() / 1000;
    live.current.tr = plan ? lineTrack(plan.text, lineKey, plan.seconds) : null;
    live.current.flapEv = flap !== 'none' && live.current.tr ? flapSchedule(live.current.tr, flapMs) : [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineKey, flap, flapMs]);

  useEffect(() => {
    const seed = seedOf(id);
    const st = { lastBase: null as string | null, lastOpen: false, flapSwap: -1e9, motionId: '', motionT0: 0, motionSkip: skipRef.current, motionLive: false, sheet: null as HTMLImageElement | null, sheetUrl: '', lastWant: null as string | null, swapAt: -1e9, cam: 1, last: performance.now() / 1000, lastDraw: 0, memo: {} as Record<string, string> };
    const set = (name: string, attr: string, v: string) => {
      const key = `${name}.${attr}`;
      if (st.memo[key] === v) return;
      st.memo[key] = v;
      (refs.current[name] as Element | null)?.setAttribute(attr, v);
    };
    const css = (name: string, prop: string, v: string) => {
      const key = `${name}:${prop}`;
      if (st.memo[key] === v) return;
      st.memo[key] = v;
      const el = refs.current[name] as HTMLElement | null;
      if (el) el.style.setProperty(prop, v);
    };
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now() / 1000;
      // 30 a second while something moves, 20 while only breathing (the figure is the only thing animating here)
      const L = live.current;
      const t = now - L.t0;
      const p = L.plan;
      const talking = !!p && !!L.tr && t < L.tr.dur + 0.3 + (p.hold?.s ?? 0);
      if (now - st.lastDraw < (talking ? 1 / 30 : 1 / 20) - 0.004) return;
      const dt = Math.min(0.1, now - st.last);
      st.last = now;
      st.lastDraw = now;
      // body: breathing + the line's reaction + the talk bob
      const m = p ? mouthAtTime(L.tr, t, p.hold) : CLOSED;
      let pose = idleAt(now);
      if (p && !calm) pose = addPose(addPose(pose, motionAt(p.motion, t)), talkAt(m.open, L.tr ? nodAt(L.tr, t) : 0));
      const pop = p && !calm ? Math.max(popAt(t, stickers ? 0.05 : 0.02), popAt(now - st.swapAt, 0.05), popAt(now - st.flapSwap, 0.012)) : 1;
      css('body', 'transform', `translate(${(pose.x * h).toFixed(1)}px, ${(pose.y * h).toFixed(1)}px) rotate(${pose.rot.toFixed(4)}rad) scale(${(pose.sx * pop).toFixed(4)}, ${(pose.sy * pop).toFixed(4)})`);
      // stickers: the picture for this feeling (closed mouth; with ?flap the open one at the smoothed lip timings; a motion sticker plays its sheet)
      let motionShown = false;
      if (stickers) {
        const slot = resolveSticker(stickers, id0(p, t), p?.expr);
        const baseUrl = slot?.still.url ?? null;
        if (baseUrl !== st.lastBase) { if (st.lastBase !== null && t >= 0) st.swapAt = now; st.lastBase = baseUrl; }
        let want = baseUrl;
        const openUrl = flap !== 'none' ? slot?.openMouth?.[flap] : undefined;
        const open = !!openUrl && flapAt(L.flapEv, t);
        if (open && openUrl) want = openUrl;
        if (open !== st.lastOpen) { st.lastOpen = open; st.flapSwap = now; }
        // a motion sticker LOOPS while the line is spoken (the sheet on a canvas); otherwise (idle, after the line, reduced effects, loading, a tap
        // that skipped it) its poster — the first frame — is shown
        const speaking = t >= 0 && !!p && t < Math.max(L.tr?.dur ?? 0, 0.4) + 0.15;
        if (slot?.kind === 'motion' && slot.motion && speaking) {
          if (st.motionId !== slot.id) {
            st.motionId = slot.id; st.motionT0 = now; st.motionSkip = skipRef.current;
            if (st.sheetUrl !== slot.motion.url) { st.sheetUrl = slot.motion.url; st.sheet = null; if (!calm) { const su = slot.motion.url, spec = mcRef.current; void (spec ? tintedSheet(su, spec).then((cv) => cv ?? loadSheet(su)) : loadSheet(su)).then((im) => { if (st.sheetUrl === slot.motion?.url) st.sheet = im as HTMLImageElement | null; }); } }
          }
          if (skipRef.current !== st.motionSkip) st.motionSkip = -1;
          const clk = motionClock({ ...slot.motion, loop: true }, (now - st.motionT0) * 1000);
          const play = shouldPlayMotion({ calm, skipped: st.motionSkip === -1, playing: 0 }) && !!st.sheet;
          if (play && st.sheet) {
            const cv = refs.current['mcanvas'] as HTMLCanvasElement | null;
            const g = cv?.getContext('2d');
            if (cv && g) {
              const m = slot.motion;
              if (cv.width !== m.cellW) { cv.width = m.cellW; cv.height = m.cellH; }
              g.clearRect(0, 0, m.cellW, m.cellH);
              g.drawImage(st.sheet, (clk.frame % m.cols) * m.cellW, Math.floor(clk.frame / m.cols) * m.cellH, m.cellW, m.cellH, 0, 0, m.cellW, m.cellH);
              motionShown = true;
            }
          }
        } else st.motionId = '';
        css('mcanvas', 'display', motionShown ? 'block' : 'none');
        if (motionShown !== st.motionLive) { st.motionLive = motionShown; onMotionRef.current?.(motionShown); }
        for (const u of packUrls(stickers, flap !== 'none')) css(`st:${u}`, 'display', !motionShown && u === want ? 'block' : 'none');
      }
      // camera
      const target = p && !calm ? camTarget(p.cam.push, p.cam.slow, t, p.seconds) : 1;
      st.cam += (target - st.cam) * (1 - Math.exp(-dt * (target > st.cam ? 7 : 2.6)));
      css('cam', 'transform', `scale(${st.cam.toFixed(4)})`);
      // mouth (the vector overlay follows the lip track; closed = the painted smile shows through)
      if (mouth && !stickers) {
        const open = m.open;
        set('mpatch', 'opacity', String(Math.min(1, open * 7).toFixed(2)));
        const rxm = (m.w * mw) / 2;
        const rym = Math.max(0.6, (m.h * mw) / 2);
        set('mshape', 'opacity', open > 0.04 ? '1' : '0');
        set('mshape', 'rx', rxm.toFixed(1));
        set('mshape', 'ry', rym.toFixed(1));
        set('mshape', 'cy', (my + rym * 0.35).toFixed(1));
        set('mtongue', 'rx', (rxm * 0.62).toFixed(1));
        set('mtongue', 'ry', (rym * 0.45).toFixed(1));
        set('mtongue', 'cy', (my + rym * 0.35 + rym * 0.5).toFixed(1));
        set('mtongue', 'opacity', rym > 3.5 ? '0.9' : '0');
      }
      // marks live a little beyond the words
      const markOn = !!p && t >= 0.12 && t < (L.tr?.dur ?? 0) + p.exprHold + 0.8;
      css('marks', 'opacity', markOn ? '1' : '0');
      css('marks', 'transform', markOn ? 'scale(1)' : 'scale(0.6)');
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [id, h, mouth, calm, stickers, flap, lx, ly, rx, ry, mx, my, mw]);

  const marks = plan?.marks ?? [];
  const has = (kk: MarkKind) => marks.includes(kk);
  const skinGrad = `sk${uid}`;
  return (
    <div data-figure={id} data-shown={shown ? '1' : '0'} style={{ position: 'relative', width: w, height: h, pointerEvents: 'none', opacity: shown ? 1 : 0, transition: 'opacity .22s ease-out' }}>
      <div ref={r('cam') as never} style={{ position: 'absolute', inset: 0, transformOrigin: '50% 98%', willChange: 'transform' }}>
        <div ref={r('body') as never} style={{ position: 'absolute', inset: 0, transformOrigin: '50% 98%', willChange: 'transform' }}>
          {marks.includes('lines') && <svg viewBox={`0 0 ${ART.w} ${ART.h}`} width={w} height={h} style={{ position: 'absolute', inset: 0, overflow: 'visible' }} aria-hidden><Burst cx={(lx + rx) / 2} ey={eyeY} /></svg>}
          {stickers ? (
            packUrls(stickers, flap !== 'none').map((u) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={u} ref={r(`st:${u}`) as never} data-sticker src={tint[u] ?? u} alt="" draggable={false} width={w} height={h} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: u === resolveSticker(stickers, 'neutral')?.still.url ? 'block' : 'none' }} />
            ))
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={isDp ? dpUrl ?? undefined : tint[figureUrl ?? `/lab/chibi2d/${id}.webp`] ?? figureUrl ?? `/lab/chibi2d/${id}.webp`} data-generated-figure={figureUrl ? '1' : undefined} crossOrigin={figureUrl && /^https?:/i.test(figureUrl) ? 'anonymous' : undefined} alt="" draggable={false} width={w} height={h} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} />
          )}
          {stickers && <canvas ref={r('mcanvas') as never} data-motion-canvas style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'none' }} />}
          {!figureUrl && acc && (acc.glasses || acc.ears) && (
            <svg viewBox={`0 0 ${ART.w} ${ART.h}`} width={w} height={h} style={{ position: 'absolute', inset: 0 }} aria-hidden data-figure-acc={`${acc.glasses ?? ''}/${acc.ears ?? ''}`}><Accessories acc={acc} figure={id} /></svg>
          )}
          <svg viewBox={`0 0 ${ART.w} ${ART.h}`} width={w} height={h} style={{ position: 'absolute', inset: 0, overflow: 'visible', display: stickers || figureUrl ? 'none' : undefined }} aria-hidden>
            <defs>
              <radialGradient id={skinGrad}>
                <stop offset="0" stopColor={fb.skin} stopOpacity="1" />
                <stop offset="0.82" stopColor={fb.skin} stopOpacity="1" />
                <stop offset="1" stopColor={fb.skin} stopOpacity="0" />
              </radialGradient>
              <radialGradient id={`m${skinGrad}`}>
                <stop offset="0" stopColor={fb.mskin} stopOpacity="1" />
                <stop offset="0.82" stopColor={fb.mskin} stopOpacity="1" />
                <stop offset="1" stopColor={fb.mskin} stopOpacity="0" />
              </radialGradient>
            </defs>
            {has('blush') && [[lx - 6, ly + 36], [rx + 6, ry + 36]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="22" ry="11" fill="#f08a8a" opacity="0.45" />)}
            {mouth && !stickers && (
              <g>
                <ellipse ref={r('mpatch') as never} cx={mx} cy={my + 3} rx={mw / 2 + 9} ry="15" fill={`url(#m${skinGrad})`} opacity="0" />
                <MouthDraw refs={r} mx={mx} my={my} fill={lipDark} stroke={mix(fb.lip, '#3a1414', 0.25)} />
              </g>
            )}
            {/* tears under the eyes */}
            {has('tears') && [lx - 4, rx + 4].map((x, i) => <path key={i} d={`M${x} ${eyeY + 22} C${x - 6} ${eyeY + 44} ${x - 4} ${eyeY + 62} ${x} ${eyeY + 70} C${x + 6} ${eyeY + 62} ${x + 8} ${eyeY + 44} ${x} ${eyeY + 22} Z`} fill="#8fd0f2" opacity="0.85" />)}
          </svg>
          <svg ref={r('marks') as never} viewBox={`0 0 ${ART.w} ${ART.h}`} width={w} height={h} style={{ position: 'absolute', inset: 0, overflow: 'visible', opacity: 0, transformOrigin: `50% ${(eyeY / ART.h) * 100}%`, transition: 'opacity 140ms, transform 220ms cubic-bezier(.3,1.6,.5,1)' }} aria-hidden>
            <Marks kinds={marks} cx={(lx + rx) / 2} ey={eyeY} />
          </svg>
        </div>
      </div>
    </div>
  );
}

/** the open mouth: lip-dark lens, a tongue, a lip-colour rim (sized each frame by the loop through refs) */
function MouthDraw({ refs, mx, my, fill, stroke }: { refs: (n: string) => (el: SVGElement | null) => void; mx: number; my: number; fill: string; stroke: string }) {
  return (
    <g>
      <ellipse ref={refs('mshape') as never} cx={mx} cy={my} rx="0" ry="0" fill={fill} stroke={stroke} strokeWidth="2.4" opacity="0" />
      <ellipse ref={refs('mtongue') as never} cx={mx} cy={my} rx="0" ry="0" fill="#e0707a" opacity="0" />
    </g>
  );
}

const Dab = ({ x, y, s }: { x: number; y: number; s: number }) => <path d={`M${x} ${y - s} L${x + s * 0.35} ${y - s * 0.35} L${x + s} ${y} L${x + s * 0.35} ${y + s * 0.35} L${x} ${y + s} L${x - s * 0.35} ${y + s * 0.35} L${x - s} ${y} L${x - s * 0.35} ${y - s * 0.35} Z`} fill="#fff" stroke="#e7c76a" strokeWidth="1.5" />;

/** the flat gag marks around the head, placed from the eye line (art px) */
function Marks({ kinds, cx, ey }: { kinds: MarkKind[]; cx: number; ey: number }) {
  return (
    <g>
      {kinds.includes('sparkle') && <g><Dab x={cx + 150} y={ey - 120} s={15} /><Dab x={cx - 160} y={ey - 100} s={11} /><Dab x={cx + 118} y={ey - 160} s={8} /><Dab x={cx - 120} y={ey - 150} s={7} /></g>}
      {kinds.includes('heart') && <path transform={`translate(${cx - 190} ${ey - 120}) scale(1.5)`} d="M20 34 C6 24 5 13 12 10 C16 8.5 19 11 20 14 C21 11 24 8.5 28 10 C35 13 34 24 20 34 Z" fill="#ef6f86" />}
      {kinds.includes('sweat') && <path transform={`translate(${cx + 118} ${ey - 120}) scale(1.4)`} d="M20 5 C26 15 30 20 30 25 A10 10 0 0 1 10 25 C10 20 14 15 20 5 Z" fill="#7cc4ee" stroke="#4a8ab0" strokeWidth="1.2" />}
      {kinds.includes('anger') && <g transform={`translate(${cx + 140} ${ey - 130}) scale(1.4)`} stroke="#e8573d" strokeWidth="4" strokeLinecap="round" fill="none"><path d="M10 14 C16 14 16 8 16 8" /><path d="M30 14 C24 14 24 8 24 8" /><path d="M10 26 C16 26 16 32 16 32" /><path d="M30 26 C24 26 24 32 24 32" /></g>}
    </g>
  );
}

/** shock lines BEHIND the head (drawn under the picture so they never cross the hair) */
function Burst({ cx, ey }: { cx: number; ey: number }) {
  return (
    <g stroke="#fff6de" strokeWidth="7" strokeLinecap="round">
      {[-70, -46, -22, 2, 26, 50, 74].map((a) => { const r = ((a - 90) * Math.PI) / 180; return <path key={a} d={`M${(cx + Math.cos(r) * 255).toFixed(0)} ${(ey - 30 + Math.sin(r) * 230).toFixed(0)} L${(cx + Math.cos(r) * 325).toFixed(0)} ${(ey - 30 + Math.sin(r) * 290).toFixed(0)}`} />; })}
    </g>
  );
}
