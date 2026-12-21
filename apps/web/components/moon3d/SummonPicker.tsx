'use client';

import { useCallback, useEffect, useRef, type MutableRefObject } from 'react';
import { UnreadMark } from '@/components/moonmark/UnreadMark';
import { CREAM, FONT, INK } from '@/components/moon/art';
import type { SummonEntry } from '@/lib/moon3d/summon';
import type { PadLabel } from './SummonPad';

/**
 * The DOM over the 3D summon pad (SummonPad.tsx draws the holograms): the tiny hand-lettered NAME under each hologram, the unread crescent above its head (never a number), the
 * small hand-painted よぶ button under the middle name, and the back button. No vertical list anywhere.
 * Positions come from the 3D side every frame as refs (no React render per frame).
 */
export type LabelApi = { apply: (list: PadLabel[]) => void };
type Props = {
  /** the picker is up and swipeable (the pad's phase is 'open') */
  open: boolean;
  alive: SummonEntry[];
  centre: SummonEntry | null;
  onConfirm: () => void;
  onClose: () => void;
  apiRef: MutableRefObject<LabelApi | null>;
  compact: boolean;
};
const chibi = (fig: string) => `/lab/chibi2d/${fig}-t.webp`;
const keyOf = (e: SummonEntry) => e.kind + e.id;

/** a round face: the chibi's head (the top of the picture) or a small cluster of three for a group */
export function Face({ e, size, ring }: { e: SummonEntry; size: number; ring?: boolean }) {
  const base = { width: size, height: size, borderRadius: '50%', overflow: 'hidden', position: 'relative' as const, background: '#e9e4f6', boxShadow: ring ? `0 0 0 3px ${CREAM}, 0 0 0 5px ${INK}88` : `0 0 0 2px ${CREAM}cc`, flex: '0 0 auto' };
  if (e.kind === 'group') {
    const ms = e.members?.length ? e.members : ['e01', 'e02', 'e05'];
    const s = size * 0.56;
    return (
      <div style={base}>
        {ms.slice(0, 3).map((m, i) => (
          <div key={i} style={{ position: 'absolute', width: s, height: s, borderRadius: '50%', overflow: 'hidden', border: `1.5px solid ${CREAM}`, left: [size * 0.22, size * 0.02, size * 0.42][i], top: [size * 0.02, size * 0.42, size * 0.42][i], background: `#e9e4f6 url(${chibi(m)}) 50% 4% / 175% auto no-repeat` }} />
        ))}
      </div>
    );
  }
  return <div style={{ ...base, background: `#e9e4f6 url(${chibi(e.fig)}) 50% 6% / 172% auto no-repeat` }} />;
}

export function SummonPicker({ open, alive, centre, onConfirm, onClose, apiRef, compact }: Props) {
  const els = useRef(new Map<string, HTMLElement>());
  const marks = useRef(new Map<string, HTMLElement>());
  const aliveRef = useRef(alive);
  aliveRef.current = alive;
  const apply = useCallback((list: PadLabel[]) => {
    const seen = new Set<string>();
    for (const l of list) {
      const el = els.current.get(l.id);
      if (!el) continue;
      seen.add(l.id);
      el.style.opacity = String(l.a);
      el.style.transform = `translate(${l.x}px, ${l.y}px)`;
      el.style.setProperty('--c', String(l.c));
      el.style.pointerEvents = 'none';
      const mk = marks.current.get(l.id);
      if (mk) mk.style.transform = `translate(-50%, ${-l.hpx - 4}px) scale(${0.45 + 0.25 * l.c})`;
      const name = el.firstElementChild as HTMLElement | null;
      if (name) name.style.fontSize = `${(compact ? 10 : 11) + 5 * l.c}px`;
    }
    for (const [id, el] of els.current) if (!seen.has(id)) el.style.opacity = '0';
  }, [compact]);
  useEffect(() => { apiRef.current = { apply }; return () => { apiRef.current = null; }; }, [apply, apiRef]);

  return (
    <>
      {open && <BackBtn onClose={onClose} />}
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden', zIndex: 22, writingMode: 'horizontal-tb' }}>
        {alive.map((e) => (
          <div key={keyOf(e)} ref={(el) => { if (el) els.current.set(e.id, el); else els.current.delete(e.id); }} data-holo-label={e.id}
            style={{ position: 'absolute', left: 0, top: 0, opacity: 0, willChange: 'transform, opacity', fontFamily: FONT }}>
            <div style={{ position: 'absolute', left: 0, top: 6, transform: 'translateX(-50%)', whiteSpace: 'nowrap', color: '#3a2f66', textShadow: '0 0 3px #fff, 0 0 3px #fff, 0 1px 0 #fff', letterSpacing: '0.04em', fontSize: 12, fontWeight: 700 }}>{e.name}</div>
            <div ref={(el) => { if (el) marks.current.set(e.id, el); else marks.current.delete(e.id); }} style={{ position: 'absolute', left: 0, top: 0, transformOrigin: '50% 100%', lineHeight: 0 }}>
              {e.unread > 0 && <UnreadMark n={e.unread} scale={1} />}
            </div>
            {centre && centre.id === e.id && centre.kind === e.kind && open && (
              <button data-summon-go onClick={(ev) => { ev.stopPropagation(); onConfirm(); }} onPointerDown={(ev) => ev.stopPropagation()}
                style={{ position: 'absolute', left: 0, top: 30, transform: 'translateX(-50%)', pointerEvents: 'auto', writingMode: 'horizontal-tb', whiteSpace: 'nowrap', width: 'max-content', minWidth: 104, height: 46, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: `2px solid ${INK}77`, background: CREAM, color: INK, borderRadius: 999, padding: '0 26px', fontSize: 18, letterSpacing: '0.12em', fontWeight: 700, fontFamily: FONT, cursor: 'pointer', boxShadow: `0 3px 0 ${INK}33, inset 0 0 0 3px ${CREAM}, inset 0 0 0 4.5px ${INK}33` }}>よぶ</button>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

function BackBtn({ onClose }: { onClose: () => void }) {
  return (
    <button data-summon-close aria-label="もどる" onClick={onClose} style={{ position: 'absolute', left: 16, top: 16, width: 52, height: 52, borderRadius: '50%', border: 'none', background: CREAM, cursor: 'pointer', boxShadow: `0 3px 0 ${INK}33`, zIndex: 26, writingMode: 'horizontal-tb' }}>
      <svg width="20" height="20" viewBox="0 0 18 18"><path d="M11 3 L5 9 L11 15" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  );
}
