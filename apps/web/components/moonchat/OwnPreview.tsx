'use client';

import { useEffect, useRef } from 'react';
import type { RenderPlan } from '@/lib/moonchat/adapter';
import type { StickerPack } from '@/lib/moonchat/stickers';
import { resolveSticker } from '@/lib/moonchat/stickers';
import { PREVIEW, edgePoints, wipePolys, type PreviewMachine, type PreviewPlan } from '@/lib/moonchat/preview';
import { FlatFigure } from './FlatFigure';
import { TypeLine } from './TypeLine';
import { useFeetFrac } from './opaque';

/**
 * The own-line preview layer (lib/moonchat/preview.ts): YOUR figure, grounded exactly like the friend's (feet on the floor line, flat shadow),
 * playing the sticker you chose, with your line's text in the style the friend sees. One animation-frame loop reads the machine and writes
 * CSS variables on the chat root (the friend's figure / name / timeline read them) plus this layer's clip / opacity / push-in, so React renders
 * only at the start and the end. The wipe is a flat, opaque, jagged dry-brush edge: no glow, no blur, no translucent haze.
 */
const CREAM = '#fff6de';
const NIGHT = '#1d1633';
export type OwnPreviewProps = {
  machine: PreviewMachine;
  plan: PreviewPlan;
  /** the line as the friend sees it */
  rp: RenderPlan;
  lineKey: string;
  host: HTMLElement | null;
  figId: string;
  pack: StickerPack | null;
  name: string;
  calm: boolean;
  geo: { figLeft: number; figW: number; figH: number; floorY: number; text: { left: number; top: number; width: number; height: number }; base: number };
  onDone: () => void;
};

export function OwnPreview({ machine, plan, rp, lineKey, host, figId, pack, name, calm, geo, onDone }: OwnPreviewProps) {
  const layer = useRef<HTMLDivElement>(null);
  const push = useRef<HTMLDivElement>(null);
  const band = useRef<SVGSVGElement>(null);
  const feetFrac = useFeetFrac(resolveSticker(pack, 'neutral')?.still.url ?? `/lab/chibi2d/${figId}.webp`);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    let raf = 0;
    const fade = plan.kind === 'fade';
    const loop = () => {
      const f = machine.tick();
      if (f.phase === 'idle') {
        for (const v of ['--pv-fc', '--pv-fo', '--pv-to']) host?.style.removeProperty(v);
        done.current();
        return;
      }
      raf = requestAnimationFrame(loop);
      const el = layer.current;
      if (!el) return;
      if (fade) {
        el.style.opacity = String(f.own);
        el.style.clipPath = 'none';
        host?.style.setProperty('--pv-fo', String(1 - f.own));
        host?.style.setProperty('--pv-to', String(1 - f.own));
      } else {
        const w = wipePolys(f.own);
        el.style.clipPath = w.own;
        host?.style.setProperty('--pv-fc', w.friend);
        host?.style.setProperty('--pv-to', f.own > 0.5 ? '0' : '1');
        if (band.current) band.current.style.display = f.own > 0.001 && f.own < 0.999 ? 'block' : 'none';
        if (band.current) {
          band.current.querySelectorAll('polyline').forEach((pl, i) => pl.setAttribute('points', edgePoints(f.own).map((p) => `${(p[0] + (i - 1) * 1.3).toFixed(2)},${p[1]}`).join(' ')));
        }
      }
      if (push.current) push.current.style.transform = plan.push ? `scale(${(1 + PREVIEW.push * f.push).toFixed(4)})` : 'none';
    };
    // the first frame already hides nothing: the machine starts at own = 0
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); for (const v of ['--pv-fc', '--pv-fo', '--pv-to']) host?.style.removeProperty(v); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [machine, plan, host]);
  const { figLeft, figW, figH, floorY, text: T, base } = geo;
  const figTop = floorY - figH * feetFrac;
  const textPlan: RenderPlan = { ...rp, seconds: Math.max(0.3, Math.min(rp.seconds, (plan.holdMs * 0.7) / 1000)) };
  return (
    <>
    <div ref={layer} data-own-preview data-kind={plan.kind} style={{ position: 'absolute', inset: 0, zIndex: 4, pointerEvents: 'none', clipPath: plan.kind === 'fade' ? 'none' : 'polygon(-1% 0%,-1% 0%,-1% 100%)', opacity: plan.kind === 'fade' ? 0 : 1 }}>
      <div ref={push} style={{ position: 'absolute', inset: 0, transformOrigin: `${figLeft + figW / 2}px ${floorY}px`, willChange: 'transform' }}>
        <div style={{ position: 'absolute', left: figLeft, top: figTop, width: figW, height: figH, transformOrigin: '50% 100%' }}>
          <div aria-hidden data-ground-shadow style={{ position: 'absolute', left: '14%', right: '14%', bottom: (1 - feetFrac) * figH - figH * 0.03, height: figH * 0.06, borderRadius: '50%', background: '#0b0820', opacity: 0.42 }} />
          <FlatFigure id={figId} h={figH} plan={plan.sticker || plan.kind === 'echo' ? rp : null} lineKey={lineKey} calm={calm} stickers={pack} />
        </div>
        <b style={{ position: 'absolute', left: figLeft + figW / 2, transform: 'translateX(-50%)', top: Math.max(8, figTop - 30), fontSize: 16, color: CREAM, WebkitTextStroke: `4px ${NIGHT}`, paintOrder: 'stroke fill' }}>{name}</b>
        <div style={{ position: 'absolute', left: T.left, top: T.top, width: T.width, height: T.height, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', padding: '0 4px 6px', overflow: 'hidden' }}>
          <div data-own-text><TypeLine plan={textPlan} base={base} calm={calm} atOnce={calm} tone="them" /></div>
        </div>
        <span data-skip style={{ position: 'absolute', right: 14, top: 10, fontSize: 12, color: CREAM, WebkitTextStroke: `3px ${NIGHT}`, paintOrder: 'stroke fill' }}>とばす</span>
      </div>
    </div>
    {plan.kind !== 'fade' && (
        <svg ref={band} aria-hidden data-brush-band viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'none', overflow: 'visible', zIndex: 4, pointerEvents: 'none' }}>
          <polyline fill="none" stroke={NIGHT} strokeWidth="26" strokeLinejoin="miter" vectorEffect="non-scaling-stroke" points="" />
          <polyline fill="none" stroke={CREAM} strokeWidth="16" strokeLinejoin="miter" vectorEffect="non-scaling-stroke" points="" />
          <polyline fill="none" stroke="#e7c76a" strokeWidth="5" strokeLinejoin="miter" vectorEffect="non-scaling-stroke" points="" />
        </svg>
    )}
    </>
  );
}
