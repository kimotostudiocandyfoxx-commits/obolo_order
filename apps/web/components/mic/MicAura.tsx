'use client';

import { useEffect, useRef } from 'react';

/**
 * The voice's light around the mic (client 2026-12-01: 「他のアプリは声の大きさが見える」 — in the app's own look, not a bar
 * or a waveform): a soft golden ring that swells and brightens with the voice, a halo behind it, and a few motes of
 * light drifting round. Quiet → it settles small and dim. Put it INSIDE the mic button (which is `relative`): it only
 * draws past the button's edge (pointer-events: none) and never moves or resizes the mic (the tap guard counts on a
 * mic that stays put).
 *
 * Cheap: one rAF loop per listening mic that writes transform / opacity on three layers (compositor only, no React
 * render per frame), eased (fast attack, slow release), stopped once it has settled after the take. With
 * prefers-reduced-motion it does not animate: the ring's brightness follows the level, nothing swells or drifts.
 *
 * `level`: 0..1 (lib/useDictation `level` — the recorder's real loudness, or the recogniser's activity).
 */
export function MicAura({ level, active, spread = 1, light = false, testId = 'mic-aura' }: { level: number | null; active: boolean; spread?: number; light?: boolean; testId?: string }) {
  const ring = useRef<HTMLSpanElement>(null);
  const halo = useRef<HTMLSpanElement>(null);
  const motes = useRef<HTMLSpanElement>(null);
  const root = useRef<HTMLSpanElement>(null);
  const want = useRef(0);
  want.current = active ? Math.max(0, Math.min(1, level ?? 0)) : 0;
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    const reduce = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let cur = 0;
    let last = 0;
    let raf = 0;
    const paint = (v: number, on: boolean) => {
      const r = ring.current;
      const h = halo.current;
      const m = motes.current;
      if (!r || !h || !m) return;
      root.current?.setAttribute('data-level', v.toFixed(2));
      if (reduce) {
        r.style.opacity = on ? (0.35 + v * 0.6).toFixed(3) : '0';
        h.style.opacity = on ? (0.15 + v * 0.55).toFixed(3) : '0';
        m.style.opacity = '0';
        return;
      }
      r.style.transform = `scale(${(1.04 + v * 0.36).toFixed(4)})`;
      r.style.opacity = on || v > 0.01 ? (0.3 + v * 0.7).toFixed(3) : '0';
      h.style.transform = `scale(${(0.86 + v * 0.5).toFixed(4)})`;
      h.style.opacity = on || v > 0.01 ? (0.12 + v * 0.75).toFixed(3) : '0';
      m.style.transform = `scale(${(0.94 + v * 0.3).toFixed(4)})`;
      m.style.opacity = on ? (0.25 + v * 0.75).toFixed(3) : (v * 0.8).toFixed(3);
    };
    if (reduce) {
      // no loop: painted when the level changes (below)
      paint(want.current, activeRef.current);
      const id = setInterval(() => paint(want.current, activeRef.current), 120);
      return () => clearInterval(id);
    }
    const frame = (t: number) => {
      const dt = last ? Math.min(100, t - last) : 16;
      last = t;
      const target = want.current;
      // a voice comes up quickly, light fades slowly
      const tau = target > cur ? 70 : 280;
      cur += (target - cur) * (1 - Math.exp(-dt / tau));
      paint(cur, activeRef.current);
      if (!activeRef.current && cur < 0.004) {
        paint(0, false);
        raf = 0;
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!raf) {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    };
    kick();
    // a take starting again after the loop went to sleep
    const wake = setInterval(() => activeRef.current && kick(), 250);
    return () => {
      clearInterval(wake);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const gold = light ? '217,146,40' : '255,214,140';
  const s = (px: number) => `${-px * spread}px`;
  return (
    <span ref={root} aria-hidden data-testid={testId} data-active={active ? '1' : '0'} className="mic-aura pointer-events-none absolute inset-0" style={{ zIndex: 0 }}>
      <span
        ref={halo}
        className="absolute rounded-full"
        style={{ inset: s(26), opacity: 0, background: `radial-gradient(circle, rgba(${gold},0.42) 0%, rgba(${gold},0.16) 42%, transparent 70%)`, willChange: 'transform, opacity' }}
      />
      <span
        ref={ring}
        className="absolute rounded-full"
        style={{ inset: s(5), opacity: 0, border: `1.5px solid rgba(${gold},0.85)`, boxShadow: `0 0 14px rgba(${gold},0.55), inset 0 0 10px rgba(${gold},0.35)`, willChange: 'transform, opacity' }}
      />
      <span ref={motes} className="absolute" style={{ inset: s(16), opacity: 0, willChange: 'transform, opacity' }}>
        <span className="mic-aura-drift absolute inset-0">
          {MOTES.map((m, i) => (
            <i
              key={i}
              className="mic-aura-mote absolute rounded-full"
              style={{
                left: `${50 + 50 * Math.cos(m.a)}%`,
                top: `${50 + 50 * Math.sin(m.a)}%`,
                width: m.r,
                height: m.r,
                margin: -m.r / 2,
                background: `rgba(${light ? '235,170,60' : '255,236,190'},0.95)`,
                boxShadow: `0 0 6px rgba(${gold},0.9)`,
                animationDelay: `${m.d}s`,
              }}
            />
          ))}
        </span>
      </span>
    </span>
  );
}

/** five motes at uneven places round the ring (angle, size px, twinkle delay s) */
const MOTES = [
  { a: -1.2, r: 4, d: 0 },
  { a: 0.35, r: 3, d: 0.9 },
  { a: 1.5, r: 3.5, d: 1.7 },
  { a: 2.6, r: 2.5, d: 0.4 },
  { a: 3.9, r: 3, d: 1.2 },
];
