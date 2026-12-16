'use client';

import type { GoodsKind } from '@obolo/shared';
import { useMemo } from 'react';
import { GoodsViewer } from '@/components/goods3d/GoodsViewer';
import { templateOfKind } from '@/lib/goods3d/templates';

/**
 * The shop's showcase: the work you took from the shelf, in 3D (drag to turn, pinch or wheel to come closer, double-tap to
 * go back). It is the shared goods viewer (apps/web/components/goods3d, design/spec/goods-3d.md) with a template for the
 * work's kind and the work's art on it; this file only gives it a box and loads with next/dynamic from TownLab.
 */
export default function Showcase({ kind, art, size }: { kind: GoodsKind; art: string; size: number }) {
  const source = useMemo(() => ({ kind: 'template' as const, template: templateOfKind(kind), art, base: '#f6f3ec' }), [kind, art]);
  return (
    <div style={{ width: size, height: size }}>
      <GoodsViewer source={source} />
    </div>
  );
}
