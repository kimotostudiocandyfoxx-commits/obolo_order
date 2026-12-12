'use client';

import type { CSSProperties } from 'react';
import { mirrorAngle, type AcGrade } from '@/lib/acHome/grade';

/**
 * Client 2026-12-12 (lit by the scene): the light of the stage laid over a figure's picture — a wash of the key light on
 * its lit side (screen), the far side sinking into the stage's shadow colour (multiply), the whole of it toned toward the
 * painting (soft-light), and the far rows fading into the air. Each overlay is masked by the picture itself, so only the
 * figure takes it. Static: composited once (no per-frame work); sits inside the figure's own box (object-contain, bottom).
 */
export function AcLit({ src, grade, depth, mirror = false }: { src: string; grade: AcGrade; depth: number; mirror?: boolean }) {
  const mask = `url("${src}")`;
  const base: CSSProperties = {
    position: 'absolute',
    inset: 0,
    pointerEvents: 'none',
    WebkitMaskImage: mask,
    maskImage: mask,
    WebkitMaskSize: 'contain',
    maskSize: 'contain',
    WebkitMaskPosition: 'center bottom',
    maskPosition: 'center bottom',
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
  };
  // the overlays sit in the figure's box, which is drawn mirrored with the picture: the light's direction is turned back
  const a = mirrorAngle(grade.from, mirror);
  const haze = grade.hazeK[Math.max(0, Math.min(2, depth))] ?? 0;
  return (
    <>
      <i aria-hidden style={{ ...base, background: grade.tint, mixBlendMode: 'soft-light', opacity: grade.tintK }} />
      <i aria-hidden style={{ ...base, background: `linear-gradient(${a}deg, rgba(0,0,0,0) 38%, ${grade.shade} 100%)`, mixBlendMode: 'multiply', opacity: grade.shadeK }} />
      <i aria-hidden style={{ ...base, background: `linear-gradient(${a}deg, ${grade.light} 0%, rgba(0,0,0,0) 52%)`, mixBlendMode: 'screen', opacity: grade.lightK }} />
      {haze > 0 && <i aria-hidden style={{ ...base, background: grade.haze, opacity: haze }} />}
    </>
  );
}
