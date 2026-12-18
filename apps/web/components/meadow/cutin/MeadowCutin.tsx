'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { playSe } from '@/lib/brushui/sound';
import { CUTIN_D, wideBandRect, friendBox, cutinMode, createCutinGuard, layoutCutin, type Layout, type Rect } from '@/lib/meadow/cutinLayout';
import { friendNameOf, workNo, workSrcOf, workTitleOf } from '@/lib/meadow/cutinWork';
import type { MeadowTapAnchor } from '../MeadowCanvas';
import { cutColourOf, tonesOf, type Tones } from '@/lib/meadow/cutinPalette';
import { BAND_CSS, BAND_FACE, BAND_FACE_TALK, CutinBand, CutinTitle } from './CutinBand';
import { BrushDabs, THUMB_CSS, ThumbRing } from './ThumbRing';

/**
 * The friend-tap cut-in of the meadow (client 2026-12-18, style D = the moon-silver rune anime band, chosen from /lab/cutin-gallery):
 * on `meadow:friendTap` 'start' a slim band near the top of the screen shows the friend (4.3-head 2D pose, mouth moving with the typed
 * title) saying the work's title, with a round brush-ringed thumbnail of the work on its top edge, a little right of the centre, and
 * tiny white / silver paint dabs around it. ~2 s, then it leaves by itself. Pointer events: none (the meadow stays playable). Taps while
 * one is playing are ignored. `?cutin=gold` turns it on (the default feedback is the big card, MeadowTapCard); off by default.
 * The band is a NEW standalone component (CutinBand: plain DOM + CSS, the look of style D); the old chat AnimeCutIn was too tangled to reuse.
 */
const TOTAL = 2100;
const OUT_AT = 1750;
const TYPE_MS = 1000;
const HUD_TOP = 60;

type Shot = { tones: Tones; key: string; name: string; title: string; src: string; layout: Layout; band: Rect; from: { x: number; y: number }; seed: number };

const shownLive = (ms: number) => ms > 250 && ms < 250 + TYPE_MS;
const clipTitle = (t: string) => ([...t].length > 26 ? [...t].slice(0, 25).join('') + '…' : t);

export function MeadowCutin({ onActive }: { onActive?: (on: boolean) => void }) {
  const on = useMemo(() => typeof window !== 'undefined' && cutinMode(window.location.search) === 'gold', []);
  const guard = useRef(createCutinGuard({ ms: TOTAL }));
  const [shot, setShot] = useState<Shot | null>(null);
  const [out, setOut] = useState(false);
  const [talk, setTalk] = useState(false);
  const [shown, setShown] = useState(0);
  const cb = useRef(onActive);
  cb.current = onActive;
  const titleRef = useRef('');
  titleRef.current = shot?.title ?? '';

  useEffect(() => {
    if (!on) return;
    // the two mouth frames, ready before the first tap
    for (const s of [BAND_FACE, BAND_FACE_TALK]) new Image().src = s;
    const h = (e: Event) => {
      const a = (e as CustomEvent<MeadowTapAnchor>).detail;
      if (!a || a.phase !== 'start') return;
      if (!guard.current.tryStart(Date.now())) return;
      const screen = { w: window.innerWidth, h: window.innerHeight };
      const friend = friendBox(a);
      const band = wideBandRect(screen, HUD_TOP, CUTIN_D);
      const layout = layoutCutin('centre', { screen, friend, hud: [{ x: 0, y: 0, w: screen.w, h: HUD_TOP }], band, d: CUTIN_D });
      const n = workNo(a.friendId, a.who);
      playSe('cutin');
      setOut(false);
      setShown(0);
      setShot({ tones: tonesOf(cutColourOf(window.location.search), a.accent), key: `m${Date.now()}`, name: friendNameOf(a.who), title: clipTitle(workTitleOf(n)), src: workSrcOf(n), layout, band, from: { x: a.ringX, y: a.ringY }, seed: a.friendId + 1 });
    };
    window.addEventListener('meadow:friendTap', h);
    return () => window.removeEventListener('meadow:friendTap', h);
  }, [on]);

  useEffect(() => {
    if (!shot) return;
    cb.current?.(true);
    const t0 = performance.now();
    let raf = 0;
    let lastMouth = -1;
    // the title types over TYPE_MS (LyricBurst reads --said); the mouth opens on every other ~130 ms beat while it types
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0 - 250) / TYPE_MS));
      setShown(Math.ceil(k * [...(titleRef.current)].length));
      const beat = shownLive(t - t0) ? Math.floor((t - t0) / 130) : -2;
      if (beat !== lastMouth) {
        lastMouth = beat;
        setTalk(beat >= 0 && beat % 2 === 0);
      }
      if (t - t0 < TOTAL) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    const a = window.setTimeout(() => setOut(true), OUT_AT);
    const b = window.setTimeout(() => (setShot(null), cb.current?.(false)), TOTAL);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, [shot?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!on || !shot) return null;
  const { layout, band } = shot;
  const ring = layout.thumb.d + 14;
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, zIndex: 6, pointerEvents: 'none', overflow: 'hidden' }} data-testid="meadow-cutin">
      <style>{THUMB_CSS + BAND_CSS}</style>
      <CutinBand band={band} name={shot.name} talk={talk} out={out} seed={shot.seed} tones={shot.tones} />
      <ThumbRing cx={layout.thumb.cx} cy={layout.thumb.cy} d={layout.thumb.d} src={shot.src} from={shot.from} out={out} />
      <CutinTitle cx={layout.thumb.cx} top={layout.thumb.cy + layout.thumb.d / 2 - 28} title={shot.title} shown={shown} out={out} seed={shot.seed} />
      {!out && <BrushDabs cx={layout.thumb.cx} cy={layout.thumb.cy} r={ring / 2 + 2} n={30} seed={shot.seed * 13} />}
    </div>
  );
}
