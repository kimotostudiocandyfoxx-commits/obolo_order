'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BrowseFolder, BrowseItem } from '@/lib/moon3d/domeBrowse';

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

function SongCard({ it, reduced }: { it: BrowseItem; reduced: boolean }) {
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
  const R = 118, C = 2 * Math.PI * R;
  return (
    <div data-song-card style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
      <div style={{ position: 'relative', width: 270, height: 270 }}>
        <svg width="270" height="270" viewBox="0 0 270 270" style={{ position: 'absolute', inset: 0 }}>
          <circle cx="135" cy="135" r={R} fill="none" stroke={`${CREAM}44`} strokeWidth="7" strokeLinecap="round" strokeDasharray="38 5 22 6 60 4" />
          <circle cx="135" cy="135" r={R} fill="none" stroke={LAV} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${C * p} ${C}`} transform="rotate(-90 135 135)" />
        </svg>
        <div style={{ position: 'absolute', left: 22, top: 22, width: 226, height: 226, borderRadius: '50%', overflow: 'hidden', background: '#d6c7ec', border: `3px solid ${CREAM}`, boxSizing: 'border-box' }}>
          {it.imageUrl && <img src={it.imageUrl} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', animation: playing && !reduced ? 'moonSpin 16s linear infinite' : undefined }} />}
        </div>
      </div>
      <svg data-wave width="270" height="38" viewBox="0 0 270 38" style={{ display: 'block' }}>
        {bars.map((b, i) => <path key={i} d={`M${4 + i * 6.6} ${19 - b * 16} L${4 + i * 6.6} ${19 + b * 16}`} stroke={i / bars.length < p ? LAV : `${CREAM}55`} strokeWidth="3.4" strokeLinecap="round" />)}
      </svg>
      <button data-play aria-label={playing ? 'とめる' : 'さいせい'} onClick={toggle} style={{ width: 62, height: 62, borderRadius: '50%', border: 'none', background: CREAM, boxShadow: `0 3px 0 ${INK}33`, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
        {playing
          ? <svg width="24" height="24" viewBox="0 0 24 24"><path d="M7 4 V20 M17 4 V20" stroke={INK} strokeWidth="4.5" strokeLinecap="round" /></svg>
          : <svg width="24" height="24" viewBox="0 0 24 24"><path d="M8 4.5 L19 12 L8 19.5 Z" fill={INK} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" /></svg>}
      </button>
    </div>
  );
}

export function DomeBrowseOverlay({ opened, hint, reduced, onClose }: { opened: Opened | null; hint: boolean; reduced: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!opened) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClose(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [opened, onClose]);
  return (
    <>
      {hint && !opened && <BrowseHint />}
      {opened && (
        <div data-browse-open={opened.item.kind} onClick={onClose} style={{ position: 'absolute', inset: 0, zIndex: 26, background: 'rgba(14,16,50,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT_FAMILY, color: CREAM, animation: reduced ? undefined : 'moonFade 160ms ease-out' }}>
          <style>{'@keyframes moonFade{from{opacity:0}to{opacity:1}}@keyframes moonSpin{to{transform:rotate(360deg)}}'}</style>
          <button data-browse-close aria-label="もどる" onClick={(e) => { e.stopPropagation(); onClose(); }} style={{ position: 'absolute', left: 16, top: 16, width: 52, height: 52, borderRadius: '50%', border: 'none', background: CREAM, cursor: 'pointer', boxShadow: `0 3px 0 ${INK}33`, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
            <svg width="20" height="20" viewBox="0 0 18 18"><path d="M11 3 L5 9 L11 15" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          <div onClick={(e) => e.stopPropagation()} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, maxWidth: '92vw', maxHeight: '92vh' }}>
            {opened.item.kind === 'art' ? (
              <div style={{ background: CREAM, padding: 12, borderRadius: 6, boxShadow: '0 4px 0 rgba(0,0,0,0.25)', transform: 'rotate(-0.6deg)' }}>
                <img data-art-full src={opened.item.imageUrl} alt={opened.item.title} draggable={false} style={{ display: 'block', maxWidth: 'min(86vw, 640px)', maxHeight: '68vh', objectFit: 'contain', borderRadius: 2 }} />
              </div>
            ) : <SongCard key={opened.item.id} it={opened.item} reduced={reduced} />}
            <div style={{ textAlign: 'center', lineHeight: 1.35 }}>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{opened.item.title}</div>
              <div style={{ fontSize: 14, opacity: 0.8 }}>{opened.item.author}・{opened.folder.title}</div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** a small hand-painted hint (once per viewer): the sideways swipe and the up / down swipe */
function BrowseHint() {
  return (
    <div data-browse-hint style={{ position: 'absolute', left: '50%', bottom: 28, transform: 'translateX(-50%)', zIndex: 18, pointerEvents: 'none', display: 'flex', gap: 14, alignItems: 'center', padding: '8px 18px', borderRadius: 22, background: 'rgba(248,239,216,0.92)', color: INK, fontFamily: FONT_FAMILY, fontSize: 14, boxShadow: `0 3px 0 ${INK}33`, whiteSpace: 'nowrap' }}>
      <svg width="46" height="18" viewBox="0 0 46 18"><path d="M3 9 H43 M10 3 L3 9 L10 15 M36 3 L43 9 L36 15" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <span>よこ：えらぶ</span>
      <svg width="18" height="34" viewBox="0 0 18 34"><path d="M9 3 V31 M3 10 L9 3 L15 10 M3 24 L9 31 L15 24" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <span>たて：フォルダ</span>
    </div>
  );
}

export const hintSeen = (): boolean => { try { return window.localStorage.getItem(HINT_KEY) === '1'; } catch { return false; } };
export const markHintSeen = () => { try { window.localStorage.setItem(HINT_KEY, '1'); } catch { /* private mode: the hint shows again */ } };
