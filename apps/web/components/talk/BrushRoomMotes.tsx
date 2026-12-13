'use client';

/**
 * client 2026-12-13 (筆 round 2) — the 筆 room's air: a few brush motes drifting up behind the people (the brush library's
 * motes, the Moon palette), so the room is a living painting. Behind the figures and the words; nothing at all with
 * reduced motion. Ported from /lab/chat-brush.
 */
import { useEffect } from 'react';
import { BrushLayer, useBrush } from '@/components/brush';

export function BrushRoomMotes({ zIndex = 5, rate = 1.4 }: { zIndex?: number; rate?: number }) {
  const brush = useBrush();
  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    brush.motes({ dir: -Math.PI / 2, rate, speed: 14 });
    return () => brush.motes(null);
  }, [brush, rate]);
  return <BrushLayer ref={brush.ref} planet="moon" zIndex={zIndex} max={60} />;
}
