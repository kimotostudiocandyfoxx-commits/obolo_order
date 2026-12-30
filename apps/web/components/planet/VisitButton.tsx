'use client';

import type { CSSProperties } from 'react';
import { NEW_WORLD } from '@/lib/core/newWorld';
import { friendVisitHref } from '@/lib/planet/visitLink';

/** 「たずねる」: a small, quiet flat cream button that opens a friend's plaza (lib/planet/visitLink.ts). No emoji, one word. */
export function VisitButton({ userId, planet = 'jupiter', style, className }: { userId: string; planet?: string; style?: CSSProperties; className?: string }) {
  const href = friendVisitHref(userId, { planet, newWorld: NEW_WORLD });
  if (!href) return null;
  return (
    <a data-visit-friend={userId} href={href} className={className} aria-label="たずねる" style={{ flex: 'none', minWidth: 64, height: 44, padding: '0 12px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: 14, border: '2px solid #cdb98a', background: '#f6ecd2', color: '#3d2a6b', fontWeight: 800, fontSize: 14, textDecoration: 'none', cursor: 'pointer', ...style }}>たずねる</a>
  );
}
