'use client';
import { useEffect, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { CREAM, FONT, INK } from '@/components/moon/art';
import type { Catalog } from '@/lib/moon3d/itemPlacement';
import type { PlacementController } from '@/lib/moon3d/placementController';

/**
 * The placement edit UI (?place=1): one round brush button (top left) switches the edit mode on and off; in edit mode the spots show their rings on the floor, a tap on a ring or on a placed item opens a small
 * paper sheet with a horizontal row of the catalog's items (a picture and the Japanese name), the chosen one is tried on the spot at once; the check keeps it, the cross takes the saved one off, the arrow turns it.
 * No other text. The sheet sits on the side of the screen the spot is NOT on, so the spot stays in view. Hand-drawn like the plaza's bubbles: cream paper, brown ink line, uneven corners.
 */
const WOBBLE = '54% 46% 52% 48% / 48% 54% 46% 52%';
const paper: CSSProperties = { background: CREAM, border: `2.5px solid ${INK}`, boxShadow: `0 3px 0 ${INK}33`, color: INK, fontFamily: FONT };

function Glyph({ d, size = 24, fill }: { d: string; size?: number; fill?: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><path d={d} fill={fill ?? 'none'} stroke={fill ? 'none' : INK} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
const G = {
  spot: 'M12 3.6C16.6 3.4 20.4 7 20.3 12.1C20.2 16.8 16.6 20.5 11.9 20.3C7.3 20.1 3.6 16.6 3.8 11.8C3.9 7.4 7.4 3.7 12 3.6ZM12 8.5V15.5M8.6 12.1L15.5 11.9',
  check: 'M5 12.6L10 17.6L19.4 6.4',
  bin: 'M5.5 7.2H18.5M9.6 7V4.8H14.4V7M7.4 7.4L8.4 19.4H15.6L16.6 7.4M10.4 11V16M13.6 11V16',
  turn: 'M19 8.5A8 8 0 1 0 19.6 14M19 3.8V8.6H14.2',
};
function RoundBtn({ label, onClick, children, style, big, tint, ...rest }: { label: string; onClick: () => void; children: ReactNode; style?: CSSProperties; big?: boolean; tint?: string } & Record<`data-${string}`, string | undefined>) {
  const s = big ? 52 : 46;
  return (
    <button {...rest} aria-label={label} onClick={onClick} style={{ ...paper, width: s, height: s, padding: 0, borderRadius: WOBBLE, display: 'grid', placeItems: 'center', cursor: 'pointer', flex: 'none', touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent', background: tint ?? CREAM, ...style }}>{children}</button>
  );
}

export function PlacementUI({ controller, catalog, previews, spotY, compact }: { controller: PlacementController; catalog: Catalog; previews: () => Promise<Record<string, string>>; /** the open spot's screen y fraction (0 top .. 1 bottom), or null */ spotY: (spot: string) => number | null; compact: boolean }) {
  const st = useSyncExternalStore(controller.subscribe, controller.state, controller.state);
  const [pics, setPics] = useState<Record<string, string>>({});
  const [flash, setFlash] = useState(false);
  const sheet = st.sheet;
  useEffect(() => { if (sheet && !Object.keys(pics).length) void previews().then(setPics).catch(() => {}); }, [sheet, pics, previews]);
  useEffect(() => { if (!st.error) return; setFlash(true); const t = setTimeout(() => setFlash(false), 2200); return () => clearTimeout(t); }, [st.error]);
  useEffect(() => {
    if (!sheet) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') controller.closeSheet(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [sheet, controller]);
  const top = sheet ? (spotY(sheet.spot) ?? 0.4) > 0.5 : false;
  const pad = compact ? 8 : 14;
  return (
    <>
      <RoundBtn data-place-toggle={st.edit ? 'on' : 'off'} label={st.edit ? 'おわり' : 'かざる'} onClick={() => controller.setEdit(!st.edit)} tint={st.edit ? '#ffe3ea' : CREAM}
        style={{ position: 'absolute', left: 12, top: 'calc(env(safe-area-inset-top, 0px) + 12px)', zIndex: 21 }}>
        <Glyph d={st.edit ? G.check : G.spot} />
      </RoundBtn>
      {flash && (
        <div data-place-error role="status" style={{ ...paper, position: 'absolute', left: 66, top: 'calc(env(safe-area-inset-top, 0px) + 18px)', zIndex: 21, borderRadius: 18, padding: '4px 12px', fontSize: 18, lineHeight: 1.2, fontWeight: 700 }}>!</div>
      )}
      {sheet && (
        <div data-place-sheet data-side={top ? 'top' : 'bottom'} style={{ ...paper, position: 'absolute', left: pad, right: pad, margin: '0 auto', maxWidth: 560, zIndex: 22, borderRadius: '26px 22px 28px 24px / 24px 28px 22px 26px', padding: '10px 10px 8px', ...(top ? { top: `calc(env(safe-area-inset-top, 0px) + ${compact ? 66 : 72}px)` } : { bottom: `calc(env(safe-area-inset-bottom, 0px) + ${pad}px)` }) }}>
          <div data-place-row style={{ display: 'flex', gap: 8, overflowX: 'auto', scrollSnapType: 'x proximity', padding: '4px 2px 8px', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none', touchAction: 'pan-x' }}>
            {catalog.map((c) => {
              const on = sheet.item === c.id;
              return (
                <button key={c.id} data-place-card={c.id} aria-pressed={on} onClick={() => controller.choose(c.id)}
                  style={{ flex: 'none', width: compact ? 84 : 94, scrollSnapAlign: 'center', padding: '4px 2px 5px', border: `2.5px solid ${on ? '#e0798f' : `${INK}33`}`, background: on ? '#fff0f3' : '#fffaf0', borderRadius: '16px 14px 17px 15px / 15px 17px 14px 16px', color: INK, fontFamily: FONT, cursor: 'pointer', display: 'grid', justifyItems: 'center', gap: 1, transform: on ? 'translateY(-2px)' : 'none', transition: 'transform 120ms ease', touchAction: 'manipulation' }}>
                  <span style={{ width: compact ? 62 : 74, height: compact ? 62 : 74, display: 'block' }}>{pics[c.id] ? <img src={pics[c.id]} alt="" width={compact ? 62 : 74} height={compact ? 62 : 74} draggable={false} style={{ display: 'block' }} /> : null}</span>
                  <span style={{ fontSize: compact ? 10 : 11, lineHeight: 1.25, fontWeight: 700, letterSpacing: 0, textWrap: 'balance' as CSSProperties['textWrap'], overflowWrap: 'anywhere' }}>{c.name}</span>
                </button>
              );
            })}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'flex-end', paddingTop: 2 }}>
            {sheet.item && <RoundBtn data-place-turn label="まわす" onClick={() => controller.rotate()}><Glyph d={G.turn} /></RoundBtn>}
            {sheet.saved && <RoundBtn data-place-remove label="かたづける" onClick={() => void controller.removeAt(sheet.spot)}><Glyph d={G.bin} /></RoundBtn>}
            <span style={{ flex: 1 }} />
            <RoundBtn data-place-close label="とじる" onClick={() => controller.closeSheet()}><Glyph d="M7 7L17 17M17 7L7 17" size={20} /></RoundBtn>
            <RoundBtn data-place-ok big label="きめる" tint="#ffd3dd" onClick={() => void controller.confirm()}><Glyph d={G.check} size={28} /></RoundBtn>
          </div>
        </div>
      )}
    </>
  );
}
