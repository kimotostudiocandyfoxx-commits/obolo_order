'use client';

import { useEffect, useRef } from 'react';
import type { RenderPlan } from '@/lib/moonchat/adapter';
import type { StickerPack } from '@/lib/moonchat/stickers';
import { resolveSticker } from '@/lib/moonchat/stickers';
import { bubblePath, type BubbleGeo, type PreviewMachine, type PreviewPlan } from '@/lib/moonchat/preview';
import { FlatFigure } from './FlatFigure';
import type { McSpec } from '@/lib/memberColor/previewFlag';
import type { Acc } from '@/components/profile/Glasses';
import { TypeLine } from './TypeLine';
import { useFeetFrac } from './opaque';

/**
 * The own-line preview (lib/moonchat/preview.ts), as a tall SPEECH BUBBLE from the right (owner 12/21: the old preview swapped YOUR figure into the middle where the chat partner stands;
 * it overlapped and was confusing). The friend does not move. A hand-painted panel (a flat dark-indigo shape with a wobbly edge, a small tail pointing toward the friend / the middle of the
 * screen, a cream dry-brush line along the rim) slides in from the right edge; YOUR figure, grounded on a flat shadow, plays the chosen motion sticker inside it with your line's text under
 * it; then the bubble slides away. One animation-frame loop reads the machine and writes a transform / opacity on the panel: React renders only at the start and the end.
 * Reduced effects: no slide, the panel is faded in and out in place. Everything is opaque paint: no glow, no blur, no translucent haze.
 */
const CREAM = '#fff6de';
const NIGHT = '#1d1633';
const PANEL = '#2c2352';
const GOLD = '#e7c76a';
export type OwnPreviewProps = {
  machine: PreviewMachine;
  plan: PreviewPlan;
  /** the line as the friend sees it */
  rp: RenderPlan;
  lineKey: string;
  /** kept for the host's own use (the old layer wrote CSS variables on it); the bubble does not touch the friend any more */
  host?: HTMLElement | null;
  figId: string;
  /** the saved profile's look on this figure (recoloured robe + ears + sunglasses); absent = the plain chibi */
  look?: { mc: McSpec | null; acc: Acc | null; figureUrl?: string | null } | null;
  pack: StickerPack | null;
  name: string;
  calm: boolean;
  geo: BubbleGeo;
  /** the chat's body font size (px) */
  base: number;
  onDone: () => void;
};

export function OwnPreview({ machine, plan, rp, lineKey, figId, look, pack, name, calm, geo, base, onDone }: OwnPreviewProps) {
  const layer = useRef<HTMLDivElement>(null);
  const feetFrac = useFeetFrac(resolveSticker(pack, 'neutral')?.still.url ?? `/lab/chibi2d/${figId}.webp`);
  const done = useRef(onDone);
  done.current = onDone;
  const fade = plan.kind === 'fade';
  const { hiddenX } = geo;
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const f = machine.tick();
      if (f.phase === 'idle') { done.current(); return; }
      raf = requestAnimationFrame(loop);
      const el = layer.current;
      if (!el) return;
      if (fade) el.style.opacity = String(f.own);
      else el.style.transform = `translate3d(${((1 - f.own) * hiddenX).toFixed(1)}px,0,0)`;
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [machine, plan, fade, hiddenX]);
  const { width: W, height: H, fig, text: T, tailY, tailLen } = geo;
  const d = bubblePath(W, H, tailY, tailLen);
  const figH = fig.height, figW = (figH * 512) / 768;
  const figTop = fig.top + fig.height - figH * feetFrac; // the feet stand on the figure box's bottom edge (footPad above the bubble's bottom)
  const textPlan: RenderPlan = { ...rp, seconds: Math.max(0.3, Math.min(rp.seconds, (plan.holdMs * 0.7) / 1000)) };
  return (
    <div
      ref={layer}
      data-own-preview
      data-kind={plan.kind}
      data-bubble
      style={{
        position: 'absolute', left: geo.left, top: geo.top, width: W, height: H, zIndex: 6, pointerEvents: 'none',
        transform: fade ? 'none' : `translate3d(${hiddenX}px,0,0)`, opacity: fade ? 0 : 1, willChange: fade ? 'opacity' : 'transform',
      }}
    >
      <svg width={W + tailLen + 8} height={H + 8} viewBox={`-4 -4 ${W + tailLen + 8} ${H + 8}`} style={{ position: 'absolute', left: -4, top: -4, overflow: 'visible' }} aria-hidden>
        <path d={d} fill={NIGHT} stroke={NIGHT} strokeWidth={9} strokeLinejoin="round" />
        <path d={d} fill={PANEL} stroke={CREAM} strokeWidth={4} strokeLinejoin="round" />
        {/* the dry-brush line: a broken gold stroke just inside the rim */}
        <path d={d} fill="none" stroke={GOLD} strokeWidth={2.2} strokeDasharray="22 7 9 7 40 9" strokeLinecap="round" transform={`translate(${W / 2} ${H / 2}) scale(${(W - 16) / W} ${(H - 16) / H}) translate(${-W / 2} ${-H / 2})`} />
      </svg>
      <div style={{ position: 'absolute', left: fig.left, top: fig.top, width: fig.width, height: fig.height, overflow: 'hidden' }}>
        <div style={{ position: 'absolute', left: (fig.width - figW) / 2, top: figTop - fig.top, width: figW, height: figH, transformOrigin: '50% 100%' }}>
          <div aria-hidden data-ground-shadow style={{ position: 'absolute', left: '14%', right: '14%', bottom: (1 - feetFrac) * figH - figH * 0.03, height: figH * 0.06, borderRadius: '50%', background: '#0b0820', opacity: 0.5 }} />
          <FlatFigure id={figId} h={figH} plan={plan.sticker || plan.kind === 'echo' ? rp : null} lineKey={lineKey} calm={calm} stickers={pack} mc={look?.mc ?? null} acc={look?.acc ?? null} figureUrl={look?.figureUrl ?? null} />
        </div>
      </div>
      <b style={{ position: 'absolute', left: fig.left + 6, top: fig.top + 2, fontSize: 14, color: CREAM, WebkitTextStroke: `3px ${NIGHT}`, paintOrder: 'stroke fill' }}>{name}</b>
      <div data-own-text style={{ position: 'absolute', left: T.left, top: T.top, width: T.width, height: T.height, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', padding: '0 2px 4px', overflow: 'hidden', textAlign: 'center' }}>
        <TypeLine plan={textPlan} base={Math.max(19, Math.min(base * 1.0, geo.compact ? 25 : 32))} calm={calm} atOnce={calm} tone="them" />
      </div>
    </div>
  );
}
