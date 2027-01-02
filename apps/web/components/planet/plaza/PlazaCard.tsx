'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { avatarThumb } from '@/lib/avatar/thumb';
import type { AvatarSpec } from '@/lib/avatar/spec';
import { useKeyNav } from '@/lib/input/parity';
import { getPlazaProvider } from '@/lib/planet/plazas';
import type { CardPhase } from '@/lib/planet/visit';
import type { PlazaVisit } from '@/lib/planet/plaza/usePlazaVisit';
import { KEEP_FLY_MS } from '@/lib/planet/plaza/keepRule';
import type { PlazaCard as Ctl } from '@/lib/planet/plaza/card';
import type { WorkReader } from '@/lib/planet/plaza/rules';

/**
 * The small card of a work met outside: low on the screen, never over the building. Tap = keep, swipe any way = away, the maker's figure at its left = visit them. Same rules as Jupiter's big winged card (lib/planet/plaza/card.ts); the look is the planet's:
 *   <PlazaCard planet="uranus" card={card} visit={v} read={readCraft} face={(w) => spec} paper="…" ink="…" edge="…">{(w) => <picture or sound line of w>}</PlazaCard>
 */
export type PlazaCardProps<W> = { planet: string; card: Ctl<W>; read: WorkReader<W>; /** the taste of the work: a picture, a silent loop, two lines of text */ children?: (w: W) => ReactNode; visit?: PlazaVisit; /** the maker's avatar; none = a plain figure in the edge colour */ face?: (w: W) => AvatarSpec | null; paper?: string; ink?: string; edge?: string; font?: string; bottom?: string };
const SWIPE = 40;
export function PlazaCard<W>({ planet, card, read, children, visit, face, paper = 'rgba(255,251,243,0.97)', ink = '#6b5a4c', edge = '#e5d3ba', font = 'inherit', bottom = 'max(28px, calc(env(safe-area-inset-bottom) + 16px))' }: PlazaCardProps<W>) {
  const c = card.card(), m = card.maker(), box = useRef<HTMLDivElement>(null), down = useRef<{ id: number; x: number; y: number } | null>(null); const [drag, setDrag] = useState<{ x: number; y: number } | null>(null), [note, setNote] = useState<{ key: number; text: string } | null>(null), [fly, setFly] = useState({ x: 0, y: -400 });
  useEffect(() => { setDrag(null); down.current = null; }, [c?.key]);
  useEffect(() => { if (c?.phase !== 'keep') return; const a = document.querySelector('[data-plaza-pouch]')?.getBoundingClientRect(), b = box.current?.getBoundingClientRect(); if (a && b) setFly({ x: a.x + a.width / 2 - b.x - b.width / 2, y: a.y + a.height / 2 - b.y - b.height / 2 }); }, [c?.phase, c?.key]);
  useKeyNav({ onEnter: () => card.tap(), onEsc: () => card.swipe(0, 90), onDir: (d) => card.swipe(d === 'left' ? -90 : d === 'right' ? 90 : 0, d === 'up' ? -90 : d === 'down' ? 90 : 0) }, c?.phase === 'open');
  if (!c && !m) return null;
  const w = c?.work ?? m!.work, r = read(w), mine = r.authorId === 'me', host = visit?.at && getPlazaProvider().get(r.authorId, planet)?.userId === visit.at;
  const visitMaker = () => { if (!visit || !m) return; const phase: CardPhase = !c || c.key !== m.key || c.wrapped ? 'gone' : c.phase === 'open' ? 'settle' : c.phase === 'keep' ? 'keep' : 'dismiss'; const fx = visit.tapMaker(read(m.work).authorId, phase); if (fx.keep) { card.tap(); } if (fx.note) setNote({ key: m.key, text: fx.note }); };
  const far = c?.to ? Math.max(1, Math.hypot(c.to.x, c.to.y)) : 1, tf = c?.phase === 'keep' ? `translate(${fly.x}px,${fly.y}px) scale(.1)` : c?.phase === 'away' && c.to ? `translate(${(c.to.x / far) * 620}px,${(c.to.y / far) * 620}px) rotate(${c.to.x / 12}deg)` : drag ? `translate(${drag.x}px,${drag.y}px) rotate(${drag.x / 30}deg)` : 'none';
  const pill: CSSProperties = { background: paper, color: ink, border: `2px solid ${edge}`, borderRadius: 999, fontWeight: 700, whiteSpace: 'nowrap' };
  return (
    <div data-testid="plaza-card-layer" style={{ position: 'absolute', left: 14, right: 14, bottom, display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 8, pointerEvents: 'none', fontFamily: font, zIndex: 7 }}>
      <style>{'@keyframes pz-in{from{transform:translateY(22px) scale(.9);opacity:0}to{transform:none;opacity:1}}@media (prefers-reduced-motion: reduce){[data-pz-in]{animation:none!important}}'}</style>
      {m && visit && !mine && !host ? <div style={{ position: 'relative', zIndex: 1, flex: 'none', opacity: m.fading ? 0 : 1, transition: 'opacity .4s' }}>
        <button key={m.key} data-ui data-pz-in data-testid="plaza-maker" aria-label={`${read(m.work).authorName}のところへ`} onPointerDown={(e) => e.stopPropagation()} onClick={visitMaker} style={{ width: 66, border: 'none', background: 'transparent', padding: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', fontFamily: 'inherit', cursor: 'pointer', pointerEvents: m.fading ? 'none' : 'auto', animation: 'pz-in .4s .2s both' }}><MakerFace spec={face?.(m.work) ?? null} tint={edge} /><span data-testid="plaza-maker-name" style={{ ...pill, /* over the picture: its canvas is positioned and would paint across the name */ position: 'relative', lineHeight: '17px', fontSize: 12, padding: '1px 8px', marginTop: -6, maxWidth: 84, overflow: 'hidden', textOverflow: 'ellipsis' }}>{read(m.work).authorName}</span></button>
        {note?.key === m.key ? <div data-testid="plaza-note" style={{ ...pill, position: 'absolute', left: 0, bottom: 'calc(100% + 6px)', fontSize: 12, padding: '5px 12px' }}>{note.text}</div> : null}
      </div> : null}
      {c ? <div ref={box} key={c.key} style={{ minWidth: 0, flex: '0 1 300px', transform: tf, opacity: c.phase === 'away' ? 0 : c.phase === 'keep' ? 0.85 : 1, transition: drag && c.phase === 'open' ? 'none' : `transform ${c.phase === 'keep' ? KEEP_FLY_MS : 400}ms cubic-bezier(.4,.1,.3,1), opacity .4s` }}>
        <div data-ui data-pz-in data-testid="plaza-card" data-phase={c.phase} role="button" aria-label={r.title}
          onPointerDown={(e) => { e.stopPropagation(); if (down.current) return; down.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; card.hold('finger', true); e.currentTarget.setPointerCapture?.(e.pointerId); }}
          onPointerMove={(e) => { const d = down.current; if (d && d.id === e.pointerId) setDrag({ x: e.clientX - d.x, y: e.clientY - d.y }); }}
          onPointerUp={(e) => { e.stopPropagation(); const d = down.current; if (!d || d.id !== e.pointerId) return; down.current = null; card.hold('finger', false); const x = e.clientX - d.x, y = e.clientY - d.y; if (Math.hypot(x, y) > SWIPE) card.swipe(x, y); else { setDrag(null); card.tap(); } }}
          onPointerCancel={() => { down.current = null; card.hold('finger', false); setDrag(null); }}
          style={{ position: 'relative', boxSizing: 'border-box', padding: 8, borderRadius: 20, background: paper, color: ink, border: `2px solid ${edge}`, boxShadow: '0 8px 22px rgba(70,60,90,0.22)', textAlign: 'center', pointerEvents: c.phase === 'open' ? 'auto' : 'none', touchAction: 'none', cursor: 'pointer', animation: 'pz-in .35s both', userSelect: 'none' }}>
          {children ? <div style={{ borderRadius: 14, overflow: 'hidden', filter: c.wrapped ? 'blur(7px)' : 'none' }}>{children(w)}</div> : null}
          {c.wrapped ? <span data-testid="plaza-sale" style={{ position: 'absolute', right: 12, top: 10, width: 34, height: 34, borderRadius: 99, display: 'grid', placeItems: 'center', background: '#fff3d2', border: '2.5px solid #d9a94b', color: '#8a5a24', fontWeight: 800, fontSize: 19 }}>8</span> : null}
          <div style={{ fontWeight: 800, fontSize: 15, padding: '4px 4px 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.title}</div>
          {!visit || mine ? <div style={{ fontSize: 12, opacity: 0.8 }}>{r.authorName}</div> : null}
        </div>
      </div> : /* the card's place stays empty, so the maker does not move while they linger */ <div aria-hidden style={{ minWidth: 0, flex: '0 1 300px' }} />}
    </div>
  );
}

/** a member as a small bust, baked on the device from their 3D avatar; a plain figure until it is there */
export function MakerFace({ spec, size = 62, tint = '#e5d3ba' }: { spec: AvatarSpec | null; size?: number; tint?: string }) {
  const cv = useRef<HTMLCanvasElement>(null); const [ok, setOk] = useState(false);
  useEffect(() => { let on = true; setOk(false); if (spec) void avatarThumb(spec, 160, { framing: 'bust' }).then((b) => { const g = on ? cv.current?.getContext('2d') : null; if (!g) return; g.clearRect(0, 0, 160, 160); g.drawImage(b, 0, 0, 160, 160); setOk(true); }).catch(() => undefined); return () => { on = false; }; }, [spec?.animal, spec?.colour, spec?.look]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span aria-hidden style={{ position: 'relative', width: size, height: size, display: 'block' }}>{ok ? null : <svg viewBox="0 0 64 64" width={size} height={size} style={{ position: 'absolute', inset: 0 }}><circle cx="32" cy="24" r="13" fill={tint} /><path d="M10 62c0-16 9-24 22-24s22 8 22 24z" fill={tint} /></svg>}<canvas ref={cv} width={160} height={160} style={{ width: size, height: size, position: 'absolute', inset: 0, opacity: ok ? 1 : 0 }} /></span>;
}
