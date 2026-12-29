'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BrowseFolder, BrowseItem } from '@/lib/moon3d/domeBrowse';
import { BrushButton } from '@/components/bluena/BrushButton';
import { PL, plBox, plPanel, plText, type TypeSet } from '@/lib/bluena/planetariumTheme';
import { PlButton } from './PlButton';
import type { BrowseUi, DomeBrowser } from './DomeBrowser';
import { FURN_TEXT, canFly } from '@/lib/moon3d/furniture';

/**
 * The flat parts of the seated browser: the opened item (art = the whole uncropped picture in a paper frame; song = a round player card with a progress ring,
 * play / pause and a flat brush waveform) and the first-time hint. The thumbnails on the glass are circles, so the opened art shows what the circle cropped.
 * Song audio: the item's own audioUrl through one HTMLAudioElement here. The Mercury song player (lib/planet/songPlayer.ts) is a per-planet singleton tied to the
 * planet's `sample` rules and has no pause / progress API, so it is not reused yet; `onPlayHook` is where the core player plugs in. If the file cannot play, a silent
 * timer drives the ring so the card still reads (placeholder).
 */
const INK = '#5b4630', CREAM = '#f8efd8', LAV = '#8f8be0';
const FONT_FAMILY = '"Hiragino Maru Gothic ProN","Zen Maru Gothic","Yu Gothic","Noto Sans JP",sans-serif';
const HINT_KEY = 'moon3d.browseHint1';

export type Opened = { folder: BrowseFolder; item: BrowseItem };

/** deterministic brush waveform heights 0..1 */
export function waveBars(id: string, n = 40): number[] {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  const out: number[] = [];
  let s = h >>> 0;
  for (let i = 0; i < n; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const r = s / 4294967296; out.push(0.22 + 0.78 * (0.5 + 0.5 * Math.sin(i * 0.55 + (h % 7))) * (0.55 + 0.45 * r)); }
  return out;
}

function SongCard({ it, reduced, pl }: { it: BrowseItem; reduced: boolean; pl?: TypeSet | null }) {
  const [playing, setPlaying] = useState(false);
  const [p, setP] = useState(0);
  const au = useRef<HTMLAudioElement | null>(null);
  const sim = useRef<number | null>(null);
  const bars = useMemo(() => waveBars(it.id), [it.id]);
  useEffect(() => () => { au.current?.pause(); au.current = null; if (sim.current) window.clearInterval(sim.current); }, []);
  const toggle = () => {
    if (playing) { au.current?.pause(); if (sim.current) window.clearInterval(sim.current); sim.current = null; setPlaying(false); return; }
    setPlaying(true);
    const startSim = () => { if (sim.current) return; sim.current = window.setInterval(() => setP((v) => (v >= 1 ? 0 : v + 0.1 / 30)), 100); };
    if (!it.audioUrl) return startSim();
    if (!au.current) {
      const a = new Audio(it.audioUrl);
      a.preload = 'auto';
      a.addEventListener('timeupdate', () => { if (a.duration > 0) setP(a.currentTime / a.duration); });
      a.addEventListener('ended', () => { setPlaying(false); setP(0); });
      au.current = a;
    }
    au.current.play().catch(startSim);
  };
  const R = 118, C = 2 * Math.PI * R, track = pl ? PL.brass : `${CREAM}44`, prog = pl ? PL.champagne : LAV, idle = pl ? `${PL.ivory2}55` : `${CREAM}55`;
  return (
    <div data-song-card style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
      <div style={{ position: 'relative', width: 270, height: 270 }}>
        <svg width="270" height="270" viewBox="0 0 270 270" style={{ position: 'absolute', inset: 0 }}>
          <circle cx="135" cy="135" r={R} fill="none" stroke={track} strokeWidth={pl ? 1 : 7} strokeLinecap="round" strokeDasharray={pl ? undefined : "38 5 22 6 60 4"} />
          <circle cx="135" cy="135" r={R} fill="none" stroke={prog} strokeWidth={pl ? 1.5 : 8} strokeLinecap="round" strokeDasharray={`${C * p} ${C}`} transform="rotate(-90 135 135)" />
        </svg>
        <div style={{ position: 'absolute', left: 22, top: 22, width: 226, height: 226, borderRadius: '50%', overflow: 'hidden', background: '#d6c7ec', border: pl ? 'none' : `3px solid ${CREAM}`, boxSizing: 'border-box' }}>
          {it.imageUrl && <img src={it.imageUrl} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', animation: playing && !reduced ? 'moonSpin 16s linear infinite' : undefined }} />}
        </div>
      </div>
      <svg data-wave width="270" height="38" viewBox="0 0 270 38" style={{ display: 'block' }}>
        {bars.map((b, i) => <path key={i} d={`M${4 + i * 6.6} ${19 - b * 16} L${4 + i * 6.6} ${19 + b * 16}`} stroke={i / bars.length < p ? prog : idle} strokeWidth={pl ? 1.4 : 3.4} strokeLinecap="round" />)}
      </svg>
      <button data-play aria-label={playing ? 'とめる' : 'さいせい'} onClick={toggle} style={{ width: 62, height: 62, borderRadius: '50%', border: pl ? `1px solid ${PL.champagne}` : 'none', background: pl ? 'rgba(5,5,15,0.6)' : CREAM, boxShadow: pl ? 'none' : `0 3px 0 ${INK}33`, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
        {playing
          ? <svg width="24" height="24" viewBox="0 0 24 24"><path d="M8 5 V19 M16 5 V19" stroke={pl ? PL.ivory : INK} strokeWidth={pl ? 1.3 : 4.5} strokeLinecap="round" /></svg>
          : <svg width="24" height="24" viewBox="0 0 24 24"><path d="M9 5 L19 12 L9 19 Z" fill={pl ? 'none' : INK} stroke={pl ? PL.ivory : INK} strokeWidth={pl ? 1.3 : 2.4} strokeLinejoin="round" /></svg>}
      </button>
    </div>
  );
}

const pill = (extra: React.CSSProperties = {}): React.CSSProperties => ({ height: 44, padding: '0 16px', borderRadius: 22, border: 'none', background: CREAM, color: INK, fontFamily: FONT_FAMILY, fontSize: 15, fontWeight: 700, boxShadow: `0 3px 0 ${INK}33`, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, ...extra });
const round = (size: number, extra: React.CSSProperties = {}): React.CSSProperties => ({ width: size, height: size, borderRadius: '50%', border: 'none', background: CREAM, boxShadow: `0 3px 0 ${INK}33`, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, ...extra });

/** the editing buttons: enter / leave edit, the new-folder circle, copy / move, undo (5 s), delete an empty folder, back out of a bundle, rename */
function EditUi({ ui, api, rename, onRenameDone, accent, pl }: { pl?: TypeSet | null; accent?: string | null; ui: BrowseUi; api: DomeBrowser; rename: { folder: number; title: string } | null; onRenameDone: () => void }) {
  const [, tick] = useState(0);
  const [toast, setToast] = useState('');
  const [name, setName] = useState('');
  useEffect(() => { if (!ui.undoAt) return; const iv = window.setInterval(() => tick((n) => n + 1), 200); return () => window.clearInterval(iv); }, [ui.undoAt]);
  useEffect(() => { if (!ui.toast) return; setToast(ui.toast); const t = window.setTimeout(() => setToast(''), 1800); return () => window.clearTimeout(t); }, [ui.toast, ui]);
  useEffect(() => { if (rename) setName(rename.title); }, [rename]);
  const left = Math.max(0, ui.undoAt - performance.now());
  if (pl) {
    const tb = (x: React.CSSProperties = {}) => plBox(pl, { height: 44, ...x });
    return (
      <>
        <div style={{ position: 'absolute', right: 12, top: 12, zIndex: 22, display: 'flex', gap: 8 }}>
          {ui.edit ? <button data-edit-done onClick={() => api.setEdit(false)} style={tb()}>Done<span style={{ fontFamily: pl.ja, fontWeight: pl.jaWeight, fontSize: 11, letterSpacing: '0.2em', color: PL.quiet, textTransform: 'none' }}>おわり</span></button>
            : <PlButton data-edit-on glyph="pencil" label="へんしゅう" onClick={() => api.setEdit(true)} />}
        </div>
        <div style={{ position: 'absolute', left: '50%', bottom: 24, transform: 'translateX(-50%)', zIndex: 21, display: 'flex', gap: 10, alignItems: 'center' }}>
          {ui.edit && <button data-mode onClick={() => api.setMode(ui.mode === 'copy' ? 'move' : 'copy')} style={tb()}>{ui.mode === 'copy' ? 'Copy' : 'Move'}<span style={{ fontFamily: pl.ja, fontWeight: pl.jaWeight, fontSize: 11, color: PL.quiet, textTransform: 'none' }}>{ui.mode === 'copy' ? 'コピー' : 'うつす'}</span></button>}
          {ui.edit && <PlButton data-new-folder glyph="plus" label="あたらしいフォルダ" onClick={() => api.addFolder()} />}
          {ui.edit && ui.focus.user && ui.focus.empty && <button data-delete-folder onClick={() => api.deleteFocused()} style={tb()}>Remove folder<span style={{ fontFamily: pl.ja, fontWeight: pl.jaWeight, fontSize: 11, color: PL.quiet, textTransform: 'none' }}>けす</span></button>}
          {left > 0 && <button data-undo onClick={() => api.undo()} style={tb({ position: 'relative', overflow: 'hidden' })}>Undo<span style={{ fontFamily: pl.ja, fontWeight: pl.jaWeight, fontSize: 11, color: PL.quiet, textTransform: 'none' }}>もどす</span><span style={{ position: 'absolute', left: 0, bottom: 0, height: 1, width: `${(left / 5000) * 100}%`, background: PL.champagne }} /></button>}
        </div>
        {toast && <div data-toast role="status" style={{ position: 'absolute', left: '50%', top: 24, transform: 'translateX(-50%)', zIndex: 23, background: 'rgba(8,8,24,0.82)', color: PL.ivory, fontFamily: pl.ja, fontWeight: pl.jaWeight, fontSize: 13, letterSpacing: '0.25em', padding: '9px 18px', borderTop: `1px solid ${PL.champagne}`, borderBottom: `1px solid ${PL.champagne}`, whiteSpace: 'nowrap' }}>{toast}</div>}
        {rename && (
          <div data-rename onClick={onRenameDone} style={{ position: 'absolute', inset: 0, zIndex: 27, background: 'rgba(3,3,12,0.78)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <form onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); api.rename(rename.folder, name); onRenameDone(); }} style={{ ...plPanel({ display: 'flex', gap: 14, alignItems: 'center' }) }}>
              <input autoFocus value={name} maxLength={12} onChange={(e) => setName(e.target.value)} aria-label="フォルダのなまえ" style={{ width: 190, height: 44, border: 'none', borderBottom: `1px solid ${PL.champagne}`, padding: '0 4px', fontSize: 18, fontFamily: pl.ja, color: PL.ivory, background: 'transparent', outline: 'none' }} />
              <button type="submit" style={plText(pl)}>OK</button>
            </form>
          </div>
        )}
      </>
    );
  }
  return (
    <>
      <style>{'@keyframes moonPop{from{transform:scale(.8);opacity:0}to{transform:scale(1);opacity:1}}'}</style>
      <div style={{ position: 'absolute', right: 16, top: 16, zIndex: 22, display: 'flex', gap: 10 }}>
        {ui.edit
          ? <button data-edit-done onClick={() => api.setEdit(false)} style={pill()}>おわり</button>
          : <BrushButton data-edit-on accent={accent} glyph="pencil" label="へんしゅう" size={54} onClick={() => api.setEdit(true)} />}
      </div>
      <div style={{ position: 'absolute', left: '50%', bottom: 24, transform: 'translateX(-50%)', zIndex: 21, display: 'flex', gap: 12, alignItems: 'center' }}>
        {ui.edit && <button data-mode onClick={() => api.setMode(ui.mode === 'copy' ? 'move' : 'copy')} style={pill()}>{ui.mode === 'copy' ? 'コピー' : 'うつす'}<span style={{ opacity: 0.5, fontSize: 12 }}>⇄</span></button>}
        {ui.edit && (
          <button data-new-folder aria-label="あたらしいフォルダ" onClick={() => api.addFolder()} style={{ ...round(58), border: `3px dashed ${INK}77`, background: CREAM }}>
            <svg width="26" height="26" viewBox="0 0 26 26"><path d="M13 4 V22 M4 13 H22" stroke={INK} strokeWidth="4" strokeLinecap="round" /></svg>
          </button>
        )}
        {ui.edit && ui.focus.user && ui.focus.empty && <button data-delete-folder onClick={() => api.deleteFocused()} style={pill()}>このフォルダをけす</button>}
        {left > 0 && (
          <button data-undo onClick={() => api.undo()} style={pill({ position: 'relative', overflow: 'hidden' })}>
            もどす
            <span style={{ position: 'absolute', left: 0, bottom: 0, height: 4, width: `${(left / 5000) * 100}%`, background: LAV, borderRadius: 2 }} />
          </button>
        )}
      </div>
      {toast && <div data-toast style={{ position: 'absolute', left: '50%', top: 22, transform: 'translateX(-50%)', zIndex: 23, background: CREAM, color: INK, fontFamily: FONT_FAMILY, fontSize: 14, padding: '8px 16px', borderRadius: 18, boxShadow: `0 3px 0 ${INK}33`, whiteSpace: 'nowrap' }}>{toast}</div>}
      {rename && (
        <div data-rename onClick={onRenameDone} style={{ position: 'absolute', inset: 0, zIndex: 27, background: 'rgba(14,16,50,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); api.rename(rename.folder, name); onRenameDone(); }} style={{ background: CREAM, borderRadius: 22, padding: 18, display: 'flex', gap: 10, alignItems: 'center', boxShadow: `0 4px 0 ${INK}44` }}>
            <input autoFocus value={name} maxLength={12} onChange={(e) => setName(e.target.value)} aria-label="フォルダのなまえ" style={{ width: 190, height: 44, border: `2px solid ${INK}55`, borderRadius: 14, padding: '0 12px', fontSize: 18, fontFamily: FONT_FAMILY, color: INK, background: '#fffaf0', outline: 'none' }} />
            <button type="submit" style={pill({ background: LAV, color: '#fff' })}>OK</button>
          </form>
        </div>
      )}
    </>
  );
}

/** the opened item (art: the whole picture in a paper frame; song: the round player). Used by the seated browser and by the compact Bluena sheet (`fixed` = cover the whole screen) */
export function OpenedView({ opened, reduced, onClose, fixed, pl, onFly }: { pl?: TypeSet | null; opened: Opened; reduced: boolean; onClose: () => void; fixed?: boolean; /** "とばす": fly this own work to its planet through the Moon's furniture (the page walks the hero to the piece); omitted = no button */ onFly?: (item: BrowseItem) => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClose(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [opened, onClose]);
  return (
    <div data-browse-open={opened.item.kind} onClick={onClose} style={{ position: fixed ? 'fixed' : 'absolute', inset: 0, zIndex: 26, background: pl ? 'rgba(3,3,12,0.9)' : 'rgba(14,16,50,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: pl ? pl.ja : FONT_FAMILY, color: pl ? PL.ivory : CREAM, animation: reduced ? undefined : 'moonFade 160ms ease-out' }}>
      <style>{'@keyframes moonFade{from{opacity:0}to{opacity:1}}@keyframes moonSpin{to{transform:rotate(360deg)}}'}</style>
      {pl ? <PlButton data-browse-close glyph="back" label="もどる" onClick={(e) => { e.stopPropagation(); onClose(); }} style={{ position: 'absolute', left: 12, top: 12 }} />
        : <BrushButton data-browse-close glyph="back" label="もどる" size={54} onClick={(e) => { e.stopPropagation(); onClose(); }} style={{ position: 'absolute', left: 14, top: 14 }} />}
      <div onClick={(e) => e.stopPropagation()} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, maxWidth: '92vw', maxHeight: '92vh' }}>
        {opened.item.kind === 'art' ? (
          <div style={pl ? { padding: 10, border: `1px solid ${PL.brass}`, background: PL.ink0 } : { background: CREAM, padding: 12, borderRadius: 6, boxShadow: '0 4px 0 rgba(0,0,0,0.25)', transform: 'rotate(-0.6deg)' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img data-art-full src={opened.item.imageUrl} alt={opened.item.title} draggable={false} style={{ display: 'block', maxWidth: 'min(86vw, 640px)', maxHeight: '68vh', objectFit: 'contain', borderRadius: 2 }} />
          </div>
        ) : <SongCard key={opened.item.id} it={opened.item} reduced={reduced} pl={pl} />}
        <div style={{ textAlign: 'center', lineHeight: 1.35 }}>
          <div style={pl ? { fontSize: 20, fontWeight: pl.titleWeight, fontFamily: pl.title, letterSpacing: '0.18em' } : { fontSize: 22, fontWeight: 700 }}>{opened.item.title}</div>
          <div style={{ fontSize: 14, opacity: pl ? 1 : 0.8, color: pl ? PL.quiet : undefined }}>{opened.item.author}・{opened.folder.title}</div>
        </div>
        {onFly && canFly({ id: opened.item.id, kind: opened.item.kind, mine: !!opened.item.mine, posted: opened.item.fly === 'posted' || opened.item.fly === 'back' }).ok && (
          <button data-fly-button onClick={(e) => { e.stopPropagation(); onFly(opened.item); }} style={pl ? { minWidth: 132, height: 56, border: `1px solid ${PL.brass}`, background: 'rgba(5,5,15,0.55)', color: PL.ivory, fontFamily: pl.ja, fontWeight: pl.jaWeight, fontSize: 16, letterSpacing: '0.3em', cursor: 'pointer' } : pill({ background: LAV, color: '#fff', minHeight: 56, minWidth: 132 })}>{FURN_TEXT.fly}</button>
        )}
      </div>
    </div>
  );
}

export function DomeBrowseOverlay({ opened, hint, reduced, onClose, ui, api, rename, onRenameDone, accent, pl, onFly }: { onFly?: (item: BrowseItem) => void; pl?: TypeSet | null; accent?: string | null; opened: Opened | null; hint: boolean; reduced: boolean; onClose: () => void; ui?: BrowseUi | null; api?: DomeBrowser | null; rename?: { folder: number; title: string } | null; onRenameDone?: () => void }) {
  return (
    <>
      {ui && api && !opened && <EditUi ui={ui} api={api} rename={rename ?? null} onRenameDone={onRenameDone ?? (() => undefined)} accent={accent} pl={pl} />}
      {hint && !opened && !(ui?.edit) && <BrowseHint pl={pl} />}
      {opened && <OpenedView opened={opened} reduced={reduced} onClose={onClose} pl={pl} onFly={onFly} />}
    </>
  );
}

/** a small hand-painted hint (once per viewer): the sideways swipe and the up / down swipe */
function BrowseHint({ pl }: { pl?: TypeSet | null }) {
  if (pl) return <div data-browse-hint style={{ position: 'absolute', left: '50%', bottom: 190, transform: 'translateX(-50%)', zIndex: 18, pointerEvents: 'none', color: PL.ivory2, fontFamily: pl.ja, fontWeight: pl.jaWeight, fontSize: 12, letterSpacing: '0.3em', padding: '8px 4px', borderTop: `1px solid ${PL.brass}`, borderBottom: `1px solid ${PL.brass}`, whiteSpace: 'nowrap', background: 'rgba(5,5,15,0.5)' }}>よこ えらぶ ・ たて フォルダ ・ ながおし へんしゅう</div>;
  return (
    <div data-browse-hint style={{ position: 'absolute', left: '50%', bottom: 92, transform: 'translateX(-50%)', zIndex: 18, pointerEvents: 'none', display: 'flex', gap: 14, alignItems: 'center', padding: '8px 18px', borderRadius: 22, background: 'rgba(248,239,216,0.92)', color: INK, fontFamily: FONT_FAMILY, fontSize: 14, boxShadow: `0 3px 0 ${INK}33`, whiteSpace: 'nowrap' }}>
      <svg width="46" height="18" viewBox="0 0 46 18"><path d="M3 9 H43 M10 3 L3 9 L10 15 M36 3 L43 9 L36 15" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <span>よこ：えらぶ</span>
      <svg width="18" height="34" viewBox="0 0 18 34"><path d="M9 3 V31 M3 10 L9 3 L15 10 M3 24 L9 31 L15 24" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <span>たて：フォルダ</span>
      <span style={{ opacity: 0.75 }}>ながおし：へんしゅう</span>
    </div>
  );
}

export const hintSeen = (): boolean => { try { return window.localStorage.getItem(HINT_KEY) === '1'; } catch { return false; } };
export const markHintSeen = () => { try { window.localStorage.setItem(HINT_KEY, '1'); } catch { /* private mode: the hint shows again */ } };
