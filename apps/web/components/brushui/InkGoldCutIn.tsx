'use client';

/**
 * The gold cut-in (client 2026-12-14, 「カットインはもっと迫力を。小さい筆が大量にゴッホのように重なって…暗めの金と明るめの金と
 * 白めの金…キャラクターを中心に集中線のように」): the whole screen is painted in a blink with thousands of small gold strokes
 * laid like focus lines towards the character in the middle (GoldStorm), the character pops in inside the clear oval, the
 * title sits on a calm cream plate of paint under it in dark ink lettering (always readable over the storm). It holds
 * (`ms`), then the strokes break away outward and the character and plate lift off; a tap anywhere skips it.
 * prefers-reduced-motion, or `plain`: the quieter InkCutIn instead.
 *   <InkGoldCutIn run={n} title="ミナト★の新作" sub="火星のシアターで上映中" image="/…/stand.webp" onDone={…} />
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { haptic } from '@/lib/brushui/haptics';
import { playSe } from '@/lib/brushui/sound';
import { pick } from '@/lib/brushui/sprites';
import { BRUSH_FACE, PLAIN_FACE } from '@/lib/brushui/tokens';
import { GoldStorm, warmGoldStorm } from './GoldStorm';
import { ScaledStroke } from './InkButton';
import { InkCutIn } from './InkCutIn';

/** the plate's paint and lettering: warm cream and night-brown ink (contrast ≈ 14:1) */
export const GOLD_PLATE = '#f4e8c8';
export const GOLD_INK = '#1d1308';
export const GOLD_INK_SOFT = '#4a3618';

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function InkGoldCutIn({ run, title, sub, image, ms = 2400, plain, onDone, children }: { run: number; title: ReactNode; sub?: ReactNode; image?: string; ms?: number; plain?: boolean; onDone?: () => void; children?: ReactNode }) {
  const [phase, setPhase] = useState<'off' | 'in' | 'out'>('off');
  const [quiet, setQuiet] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  // the painter and brush sheets made on an idle moment, so the first cut-in starts at once
  useEffect(() => warmGoldStorm(), []);
  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const finish = () => {
    clear();
    setPhase('off');
    done.current?.();
  };
  useEffect(() => {
    if (!run) return;
    const q = plain || reduced();
    setQuiet(q);
    if (q) return;
    playSe('cutin');
    haptic('confirm');
    setPhase('in');
    clear();
    timers.current = [
      setTimeout(() => setPhase('out'), ms),
      // the storm's onGone ends it; this is only the net under it (a lost WebGL context, a tab put away)
      setTimeout(finish, ms + 1400),
    ];
    return clear;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, ms, plain]);
  if (quiet) return <InkCutIn run={run} title={title} sub={sub} image={image} ms={ms} onDone={onDone}>{children}</InkCutIn>;
  if (phase === 'off') return null;
  const skip = () => {
    if (phase !== 'in') return;
    clear();
    setPhase('out');
    timers.current = [setTimeout(finish, 1200)];
  };
  const key = typeof title === 'string' ? title : 'gold';
  const leaving = phase === 'out';
  // the character's middle and the clear oval round it; without a picture the focus is the plate itself
  const focus: [number, number] = image ? [0.5, 0.4] : [0.5, 0.5];
  const clearOval: [number, number] = image ? [0.27, 0.2] : [0.4, 0.09];
  return (
    <div role="dialog" aria-label={typeof title === 'string' ? title : undefined} onPointerDown={skip} data-testid="gold-cutin" style={{ position: 'fixed', inset: 0, zIndex: 70, touchAction: 'manipulation', overflow: 'hidden' }}>
      {/* a warm dark veil under the paint, so the gold reads as pigment over a calmed scene */}
      <div aria-hidden style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 42%, rgba(20,12,4,.28), rgba(20,12,4,.55))', opacity: leaving ? 0 : 1, transition: `opacity ${leaving ? 420 : 160}ms` }} />
      {/* a pool of dark umber ink behind the character, so it stands clear of the scene inside the oval (a shade, never light) */}
      <div aria-hidden style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse ${clearOval[0] * 230}% ${clearOval[1] * 230}% at ${focus[0] * 100}% ${focus[1] * 100}%, rgba(24,14,4,.78) 0%, rgba(24,14,4,.62) 45%, rgba(24,14,4,0) 100%)`, opacity: leaving ? 0 : 1, transition: `opacity ${leaving ? 360 : 200}ms` }} />
      <GoldStorm run={run} focus={focus} clear={clearOval} out={leaving} onGone={finish} testId="gold-cutin-storm" />
      {image && (
        <img
          src={image}
          alt=""
          draggable={false}
          className="gc-fig"
          data-out={leaving ? '1' : undefined}
          style={{ position: 'absolute', left: '50%', top: `${focus[1] * 100}%`, height: 'min(40vh, calc(330px * var(--bu, 1)))', width: 'auto', maxWidth: '62vw', objectFit: 'contain', filter: 'drop-shadow(0 8px 14px rgba(10,6,2,.5))' }}
        />
      )}
      <div className="gc-plate" data-out={leaving ? '1' : undefined} style={{ position: 'absolute', left: '50%', top: image ? `calc(${focus[1] * 100}% + min(20vh, calc(165px * var(--bu, 1))) + 6px)` : '50%', width: 'min(92vw, calc(560px * var(--bu, 1)))' }}>
        <div aria-hidden style={{ position: 'absolute', inset: 'calc(-14px * var(--bu, 1)) -6% calc(-12px * var(--bu, 1))' }}>
          <ScaledStroke sprite={pick('slab', key)} colour={GOLD_PLATE} h={120} opacity={0.97} />
        </div>
        <div style={{ position: 'relative', textAlign: 'center', color: GOLD_INK, padding: 'calc(10px * var(--bu, 1)) calc(18px * var(--bu, 1))' }}>
          <div style={{ fontFamily: BRUSH_FACE, fontSize: 'calc(min(32px, 7.6vw) * var(--bu, 1))', letterSpacing: '0.04em', lineHeight: 1.2, WebkitTextStroke: `0.035em ${GOLD_INK}`, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' }}>{title}</div>
          {sub && <div style={{ marginTop: 'calc(4px * var(--bu, 1))', fontFamily: PLAIN_FACE, fontWeight: 700, fontSize: 'calc(13.5px * var(--bu, 1))', letterSpacing: '0.06em', color: GOLD_INK_SOFT }}>{sub}</div>}
          {children}
        </div>
      </div>
      <style href="brushui-goldcut" precedence="default">{GOLD_CUT_CSS}</style>
    </div>
  );
}

export const GOLD_CUT_CSS = `
.gc-fig{transform:translate(-50%,-50%);animation:gc-fig-in 300ms 150ms cubic-bezier(.2,1.3,.35,1) both}
.gc-fig[data-out]{animation:gc-fig-out 320ms cubic-bezier(.6,0,.8,.4) forwards}
@keyframes gc-fig-in{from{opacity:0;transform:translate(-50%,-50%) scale(.82)}to{opacity:1;transform:translate(-50%,-50%) scale(1)}}
@keyframes gc-fig-out{from{opacity:1;transform:translate(-50%,-50%) scale(1)}to{opacity:0;transform:translate(-50%,-50%) scale(1.08)}}
.gc-plate{transform:translate(-50%,0);animation:gc-plate-in 340ms 210ms cubic-bezier(.2,.8,.2,1) both}
.gc-plate[data-out]{animation:gc-plate-out 260ms cubic-bezier(.6,0,.8,.4) forwards}
@keyframes gc-plate-in{from{clip-path:inset(-30% 100% -30% -10%)}to{clip-path:inset(-30% -10% -30% -10%)}}
@keyframes gc-plate-out{from{opacity:1;transform:translate(-50%,0)}to{opacity:0;transform:translate(-50%,10px)}}
`;
