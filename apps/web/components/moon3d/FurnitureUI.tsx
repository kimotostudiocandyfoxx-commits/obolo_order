'use client';

import { useEffect } from 'react';
import { CREAM, FONT, INK } from '@/components/moon/art';
import { FURN_TEXT, spotOf, type FurnitureTheme } from '@/lib/moon3d/furniture';
import { entryOf, themeOf } from '@/lib/moon3d/furnitureLayout';
import { ROT_STEPS } from '@/lib/moon3d/itemPlacement';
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

/** the Japanese name of each design: the only text on a design chip (minimal words) */
const THEME_JA: Record<FurnitureTheme, string> = { plant: 'うえき', bonsai: 'ぼんさい', jelly: 'くらげのランプ', musicbox: 'オルゴール', record: 'レコード', radio: 'ラジオ', books: 'ほん', projector: 'えいしゃ', crystal: 'クリスタル', arcade: 'ゲーム' };
const WOBBLE = '54% 46% 52% 48% / 48% 54% 46% 52%';
const round = (size: number): React.CSSProperties => ({ width: size, height: size, padding: 0, borderRadius: WOBBLE, background: CREAM, border: `2.5px solid ${INK}`, boxShadow: `0 3px 0 ${INK}33`, color: INK, display: 'grid', placeItems: 'center', cursor: 'pointer', flex: 'none' });

/** the edit button ("かざる": the decoration placement's own word) at the top right; in edit mode a tap on a piece opens its edit sheet */
export function FurnitureEditButton({ api }: { api: FurnitureApi }) {
  return (
    <button data-furn-edit={api.edit ? 'on' : 'off'} aria-label={api.edit ? FURN_TEXT.editDone : FURN_TEXT.edit} aria-pressed={api.edit} onClick={() => api.setEdit(!api.edit)} style={{ ...round(46), background: api.edit ? '#ffe3ea' : CREAM, position: 'absolute', right: 12, top: 'calc(env(safe-area-inset-top, 0px) + 12px)', zIndex: 21 }}>
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden><path d={api.edit ? 'M5 12.6L10 17.6L19.4 6.4' : 'M12 3.6C16.6 3.4 20.4 7 20.3 12.1C20.2 16.8 16.6 20.5 11.9 20.3C7.3 20.1 3.6 16.6 3.8 11.8C3.9 7.4 7.4 3.7 12 3.6ZM12 8.5V15.5M8.6 12.1L15.5 11.9'} fill="none" stroke={INK} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  );
}

/** the edit sheet of one piece: turn it by 45 degrees either way (the same 8 steps as every decoration), choose another design of the SAME planet; the spot is this planet's own and cannot be changed */
export function FurnitureEditSheet({ api, compact }: { api: FurnitureApi; compact: boolean }) {
  const f = api.sheet;
  useEffect(() => {
    if (!f) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') api.close(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [f, api]);
  if (!f) return null;
  const pl = PLANETS[f.planet], e = entryOf(api.layout, f), cur = themeOf(api.layout, f), spot = spotOf(f);
  const turn = (d: number) => <button data-furn-turn={d > 0 ? 'right' : 'left'} aria-label={FURN_TEXT.turnR} onClick={() => api.rotate(f.planet, d)} style={round(56)}>
    <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden style={{ transform: d > 0 ? undefined : 'scaleX(-1)' }}><path d="M19 8.5A8 8 0 1 0 19.6 14M19 3.8V8.6H14.2" fill="none" stroke={INK} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </button>;
  return (
    <div data-furn-sheet={f.planet} data-rot={e.rot} data-spot={spot.id} style={{ position: 'absolute', left: compact ? 8 : 14, right: compact ? 8 : 14, bottom: compact ? 18 : 32, margin: '0 auto', maxWidth: 420, zIndex: 35, background: CREAM, border: `2.5px solid ${INK}`, boxShadow: `0 3px 0 ${INK}33`, borderRadius: '26px 22px 28px 24px / 24px 28px 22px 26px', padding: '12px 14px 14px', fontFamily: FONT, color: INK, textAlign: 'center', touchAction: 'manipulation' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 8 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/ui/planets/wc/${pl.id}-256.webp`} alt="" draggable={false} width={32} height={32} onError={(ev) => { (ev.currentTarget as HTMLImageElement).style.display = 'none'; }} />
        <b style={{ fontSize: 20 }}>{pl.nameJa}</b>
        <span data-furn-steps aria-hidden style={{ display: 'inline-flex', gap: 3 }}>{Array.from({ length: ROT_STEPS }, (_, i) => <i key={i} style={{ width: 8, height: 8, borderRadius: 4, background: i === e.rot ? INK : `${INK}33` }} />)}</span>
      </div>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}>
        {turn(-1)}
        {f.variants.map((t, i) => (
          <button key={t} data-furn-variant={i} aria-pressed={t === cur} onClick={() => api.swap(f.planet, i)} style={{ minWidth: 76, height: 56, padding: '0 10px', borderRadius: 20, border: `2.5px solid ${INK}${t === cur ? '' : '55'}`, background: t === cur ? '#ffe3ea' : '#fffaf0', color: INK, fontFamily: FONT, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>{THEME_JA[t]}</button>
        ))}
        {turn(1)}
        <button data-furn-sheet-close aria-label="おわり" onClick={api.close} style={round(56)}><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden><path d="M5 12.6L10 17.6L19.4 6.4" fill="none" stroke={INK} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
      </div>
    </div>
  );
}
