'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { InkCoach, useUiScale } from '@/components/brushui';
import { coverOf, onScreen } from '@/lib/acHome/layout';
import type { AcPlace, AcStage } from '@/lib/acHome/stages';
import { PICKER_COACH_KEY, PICKER_PLANETS, SKY_SPOT, planetPicture, type PickerPlanet } from '@/lib/planetPicker/config';

/**
 * The planet painted in a home's sky as a button (client 2026-12-16): tapping it opens the planet picker. Laid over the
 * painting where the body is (lib/planetPicker/config SKY_SPOT, through the home's own cover maths), never smaller than
 * 44 px. So that it is found: now and then a broken ring of ink opens round it (a CSS animation, mostly at rest; off
 * with reduced motion), and the first time a one-line hint in the brush face points at it.
 * Put it inside the home's box (AcHomeScene's children): it measures that box itself.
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
  if (!size || size.W === 0) return <span ref={probe} hidden />;
  const cover = coverOf(stage, size.W, size.H);
  const sp = SKY_SPOT[place];
  const [x, y] = onScreen(cover, stage, [sp.cx, sp.cy]);
  const r = Math.max(22, sp.r * stage.iw * cover.s);
  // the painted body may sit partly off the screen: the tap area stays where it is, the hint is kept inside
  const half = Math.min(196 * bu, size.W / 2 - 4);
  const cx = Math.max(half, Math.min(size.W - half, x));
  const below = y - r < 120;
  return (
    <>
      <span ref={probe} hidden />
      <style>{`
@keyframes sky-spot-ring { 0%, 78% { transform: scale(.86) rotate(0deg); opacity: 0 } 84% { opacity: .75 } 100% { transform: scale(1.22) rotate(24deg); opacity: 0 } }
@media (prefers-reduced-motion: reduce) { .sky-spot-ring { animation: none !important; opacity: 0 !important } }
`}</style>
      <button
        type="button"
        aria-label="空の星から、ほかの惑星へ"
        data-testid="sky-planet"
        onClick={() => {
          seen();
          onOpen({ x, y, r });
        }}
        style={{ position: 'absolute', left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: '50%', border: 0, padding: 0, background: 'transparent', cursor: 'pointer', zIndex: 60, touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent', display: hidden ? 'none' : 'block' }}
      >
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
        <InkCoach text="空の星にさわると、旅に出られるよ" at={{ x: cx, y: below ? y + r + 6 : y - r - 6 }} point={below ? 270 : 90} onNext={seen} style={below ? { transform: 'translate(-50%, 0)' } : undefined} />
      )}
    </>
  );
}
