'use client';

import { useEffect } from 'react';
import { CREAM, FONT, INK } from '@/components/moon/art';
import { FURN_TEXT } from '@/lib/moon3d/furniture';
import { PLANETS } from '@/lib/planet/planets';
import type { FurnitureApi, Line } from './useFurniture';

/**
 * The furniture's page UI (design/spec/moon-core/FURNITURE-LAUNCH.md section 6): the picker of one piece (a flat cream card at the bottom: the planet's name, the member's own works that can fly there as big
 * thumbnails, a back button) and the one minimal line (done / quiet / error). Minimal words, no emoji, no glow; every target is at least 56 px; Escape closes; the line is a polite live region.
 */
const TONE: Record<NonNullable<Line>['tone'], string> = { ok: '#f4b24a', quiet: '#b9bce0', error: '#e0798f' };

export function FurnitureLine({ line, compact }: { line: Line; compact: boolean }) {
  if (!line) return null;
  return (
    <div data-furniture-line={line.tone} role="status" aria-live="polite" style={{ position: 'absolute', left: '50%', top: compact ? '17%' : '14%', transform: 'translateX(-50%)', zIndex: 36, pointerEvents: 'none', background: CREAM, color: INK, fontFamily: FONT, fontSize: 18, fontWeight: 700, padding: '10px 22px', borderRadius: 20, border: `2px solid ${TONE[line.tone]}`, boxShadow: `0 2px 0 ${INK}22`, whiteSpace: 'nowrap' }}>{line.text}</div>
  );
}

export function FurniturePicker({ api, compact, onPick }: { api: FurnitureApi; compact: boolean; onPick: (id: string) => void }) {
  const p = api.picker;
  useEffect(() => {
    if (!p) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') api.close(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [p, api]);
  if (!p) return null;
  const pl = PLANETS[p.furniture.planet], size = compact ? 92 : 112;
  return (
    <div data-furniture-picker={p.furniture.planet} style={{ position: 'absolute', inset: 0, zIndex: 35, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', paddingBottom: compact ? 22 : 40, fontFamily: FONT, color: INK, background: 'rgba(8,10,36,0.34)', touchAction: 'none' }}
      onPointerDown={(e) => { if (e.target === e.currentTarget) api.close(); }}>
      <div style={{ background: CREAM, border: `2px solid ${INK}44`, borderRadius: 24, padding: '14px 16px 16px', boxShadow: `0 3px 0 ${INK}22`, width: compact ? 'min(94vw, 360px)' : 440, textAlign: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 10 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/ui/planets/wc/${pl.id}-256.webp`} alt="" draggable={false} width={36} height={36} onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
          <b data-furniture-title style={{ fontSize: 20, fontWeight: 800 }}>{pl.nameJa}</b>
        </div>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap', minHeight: size + 30, alignContent: 'center' }}>
          {p.loading && <span aria-hidden style={{ opacity: 0.5, alignSelf: 'center' }}>…</span>}
          {!p.loading && p.items.length === 0 && <span data-furniture-empty style={{ alignSelf: 'center', fontSize: 16, opacity: 0.75 }}>{FURN_TEXT.pickerEmpty}</span>}
          {p.items.slice(0, 6).map((it) => (
            <button key={it.id} data-furniture-item={it.id} aria-label={`${it.title} ${FURN_TEXT.fly}`} onClick={() => onPick(it.id)} style={{ width: size, padding: 0, border: `2px solid ${INK}33`, borderRadius: 16, background: '#fffaf0', cursor: 'pointer', fontFamily: FONT, color: INK, overflow: 'hidden' }}>
              <div style={{ width: '100%', height: size - 24, background: it.imageUrl ? `center / cover url(${it.imageUrl})` : `${TONE.ok}55`, display: 'grid', placeItems: 'center' }}>
                {!it.imageUrl && <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden>{it.kind === 'song' ? <><circle cx="17" cy="17" r="13" fill="none" stroke={INK} strokeWidth="2.4" /><circle cx="17" cy="17" r="3.5" fill={INK} /></> : <rect x="5" y="5" width="24" height="24" rx="4" fill="none" stroke={INK} strokeWidth="2.4" />}</svg>}
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, padding: '3px 4px 4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.title}</div>
            </button>
          ))}
        </div>
        <button data-furniture-back onClick={api.close} aria-label="もどる" style={{ marginTop: 12, minWidth: 72, height: 56, borderRadius: 28, border: `2px solid ${INK}44`, background: CREAM, color: INK, cursor: 'pointer', display: 'inline-grid', placeItems: 'center' }}>
          <svg width="20" height="20" viewBox="0 0 18 18" style={{ verticalAlign: 'middle' }}><path d="M11 3 L5 9 L11 15" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>
    </div>
  );
}
