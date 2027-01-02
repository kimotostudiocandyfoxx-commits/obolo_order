'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { InkCoach, useUiScale } from '@/components/brushui';
import { coverOf, onScreen } from '@/lib/acHome/layout';
import type { AcPlace, AcStage } from '@/lib/acHome/stages';
import { GLOBE_SCALE, PICKER_COACH_KEY, PICKER_PLANETS, SKY_SPOT, SKY_SPRITE, planetPicture, type PickerPlanet } from '@/lib/planetPicker/config';

/**
 * The planet painted in a home's sky as a button (client 2026-12-16): tapping it opens the planet picker. Laid over the
 * painting where the body is (lib/planetPicker/config SKY_SPOT, through the home's own cover maths), never smaller than
 * 44 px. So that it is found: now and then a broken ring of ink opens round it (a CSS animation, mostly at rest; off
 * with reduced motion), and the first time a one-line hint in the brush face points at it.
 * Put it inside the home's box (AcHomeScene's children): it measures that box itself.
 * Its tap area sits UNDER the home's figures and objects (z 2; they are 3 and up): on a wide screen the spot is big (r is a fraction of the painting's width) and used to cover the
 * seat / the vehicle, so a tap on the record cart opened the picker (e2e/saturn.spec.ts, ipad-landscape). A tap on the bare sky still opens it.
 */
export function SkyPlanetSpot({ stage, place, onOpen, hidden = false }: { stage: Pick<AcStage, 'iw' | 'ih' | 'focus' | 'focusWide'>; place: AcPlace; onOpen: (from: { x: number; y: number; r: number }) => void; hidden?: boolean }) {
  const probe = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState<{ W: number; H: number } | null>(null);
  const [coach, setCoach] = useState(false);
  const bu = useUiScale();
  useLayoutEffect(() => {
    const el = probe.current?.parentElement;
    if (!el) return;
    const read = () => setSize({ W: el.clientWidth, H: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    try {
      setCoach(!localStorage.getItem(PICKER_COACH_KEY));
    } catch {
      /* no storage: no hint */
    }
  }, []);
  // only this home's own globe is fetched ahead (one small picture, when the page is idle): the picker opens on it at
  // once; the other eight load when the picker first opens
  useEffect(() => {
    if (!(PICKER_PLANETS as readonly string[]).includes(place)) return;
    const t = setTimeout(() => {
      new Image().src = planetPicture(place as PickerPlanet);
    }, 2500);
    return () => clearTimeout(t);
  }, [place]);
  const seen = () => {
    setCoach(false);
    try {
      localStorage.setItem(PICKER_COACH_KEY, '1');
    } catch {
      /* fine */
    }
  };
  // the one-line hint never takes a tap from what is under it (the seat, a mini): it goes by itself after a few seconds
  useEffect(() => {
    if (!coach) return;
    const t = setTimeout(seen, 9000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coach]);
  if (!size || size.W === 0) return <span ref={probe} hidden />;
  const cover = coverOf(stage, size.W, size.H);
  const sp = SKY_SPOT[place];
  const [x, y] = onScreen(cover, stage, [sp.cx, sp.cy]);
  // never smaller than 88 px across (design/spec/home-layout.md)
  const r = Math.max(44, sp.r * stage.iw * cover.s);
  const sprite = SKY_SPRITE[place];
  const sr = sprite ? Math.max(22, sprite.r * stage.iw * cover.s) : 0;
  // the painted body may sit partly off the screen: the tap area stays where it is, the hint is kept inside
  const half = Math.min(196 * bu, size.W / 2 - 4);
  const cx = Math.max(half, Math.min(size.W - half, x));
  const below = y - r < 120;
  return (
    <>
      <span ref={probe} hidden />
      <style>{`
@keyframes sky-spot-ring { 0%, 78% { transform: scale(.86) rotate(0deg); opacity: 0 } 84% { opacity: .75 } 100% { transform: scale(1.22) rotate(24deg); opacity: 0 } }
@keyframes sky-spot-float { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-3%) } }
@media (prefers-reduced-motion: reduce) { .sky-spot-ring { animation: none !important; opacity: 0 !important } .sky-spot-sprite { animation: none !important } }
`}</style>
      <button
        type="button"
        aria-label="空の星から、ほかの惑星へ"
        data-testid="sky-planet"
        onClick={() => {
          seen();
          onOpen({ x, y, r });
        }}
        style={{ position: 'absolute', left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: '50%', border: 0, padding: 0, background: 'transparent', cursor: 'pointer', zIndex: 2, touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent', display: hidden ? 'none' : 'block' }}
      >
        {/* where the sky's painting has no planet to touch: the picker's own globe, drawn here (a plain picture, no light) */}
        {sprite && (
          <span
            aria-hidden
            className="sky-spot-sprite"
            style={{ position: 'absolute', left: '50%', top: '50%', width: sr * 2, height: sr * 2, marginLeft: -sr, marginTop: -sr, pointerEvents: 'none', animation: 'sky-spot-float 7s ease-in-out infinite' }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={planetPicture(sprite.planet)} alt="" draggable={false} data-testid="sky-sprite" style={{ width: '100%', height: '100%', objectFit: 'contain', transform: `scale(${GLOBE_SCALE[sprite.planet]})` }} />
          </span>
        )}
        {/* a broken ring of pale ink, opening now and then (9 s a turn, 2 s of it seen) */}
        <span
          aria-hidden
          className="sky-spot-ring"
          style={{
            position: 'absolute',
            inset: '-7%',
            borderRadius: '50%',
            background: 'conic-gradient(from 20deg, rgba(255,248,234,.9) 0 62deg, transparent 62deg 88deg, rgba(255,248,234,.75) 88deg 196deg, transparent 196deg 231deg, rgba(255,248,234,.85) 231deg 322deg, transparent 322deg 360deg)',
            WebkitMaskImage: 'radial-gradient(circle, transparent 0 64%, #000 66% 69%, transparent 71%)',
            maskImage: 'radial-gradient(circle, transparent 0 64%, #000 66% 69%, transparent 71%)',
            animation: 'sky-spot-ring 9s ease-out 2.5s infinite both',
            pointerEvents: 'none',
          }}
        />
      </button>
      {coach && !hidden && (
        <InkCoach text="空の星にさわると、旅に出られるよ" at={{ x: cx, y: below ? y + r + 6 : y - r - 6 }} point={below ? 270 : 90} onNext={seen} style={{ pointerEvents: 'none', ...(below ? { transform: 'translate(-50%, 0)' } : {}) }} />
      )}
    </>
  );
}
