'use client';
import type { CSSProperties } from 'react';
import { C, CmdButton, Crescent, FONT, Icon, MoonWindow } from './MoonWindow';
import type { LogEntry } from '@/lib/chatstage/script';

export const hdrBtn: CSSProperties = { pointerEvents: 'auto', width: 44, height: 44, border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', borderRadius: 22, WebkitTapHighlightColor: 'transparent', touchAction: 'manipulation' };
export const field: CSSProperties = { boxSizing: 'border-box', border: `2px solid ${C.lav}`, borderRadius: 12, background: C.cream, color: C.night, fontFamily: FONT, fontSize: 16, lineHeight: 1.5, padding: '9px 12px', outline: 'none', userSelect: 'text', WebkitUserSelect: 'text' };
export const roundBtn: CSSProperties = { flex: 'none', width: 48, height: 48, borderRadius: 24, border: 'none', background: C.cream, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent' };
export const itemBtn: CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 48, borderRadius: 12, color: C.cream, fontFamily: FONT, fontSize: 17, fontWeight: 700, letterSpacing: '.04em', cursor: 'pointer', touchAction: 'manipulation' };

/** the moon: flat night sky, a few star dots, a far moon disc, a flat grey-lilac ground with craters. No gradients that glow, no blur. */
export function Backdrop({ w, h, horizon }: { w: number; h: number; horizon: number }) {
  const stars = Array.from({ length: 26 }, (_, i) => ({ x: ((i * 97 + 31) % 100) / 100 * w, y: ((i * 53 + 17) % 100) / 100 * horizon * 0.8, r: 0.8 + ((i * 7) % 3) * 0.5 }));
  const cr = [[0.18, 0.1, 54, 12], [0.7, 0.2, 80, 16], [0.42, 0.34, 40, 9], [0.88, 0.52, 60, 12], [0.1, 0.62, 90, 18], [0.55, 0.78, 110, 20]];
  return (
    <svg aria-hidden width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }}>
      <rect width={w} height={h} fill={C.sky} />
      {stars.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={C.cream} opacity={0.55} />)}
      <circle cx={w * 0.8} cy={horizon * 0.34} r={Math.min(w, 420) * 0.09} fill="#f4ecd2" />
      <circle cx={w * 0.8 - Math.min(w, 420) * 0.025} cy={horizon * 0.34 - 4} r={Math.min(w, 420) * 0.085} fill={C.sky} opacity={0.0} />
      <path d={`M0 ${horizon} Q ${w * 0.5} ${horizon - 26} ${w} ${horizon} L ${w} ${h} L 0 ${h} Z`} fill={C.ground} />
      {cr.map(([x, y, rw, rh], i) => <ellipse key={i} cx={x * w} cy={horizon + 14 + y * (h - horizon)} rx={rw as number} ry={rh as number} fill={C.groundDark} />)}
    </svg>
  );
}

const WHO: Record<string, string> = {};
export function LogWindow({ h, log, names, onClose, top, bottom }: { h: number; log: LogEntry[]; names: Record<string, string>; onClose: () => void; top: number; bottom: number }) {
  void WHO; void bottom;
  return (
    <div data-log role="dialog" aria-label="きろく" style={{ position: 'absolute', inset: 0, background: 'rgba(15,11,36,.72)', zIndex: 20 }}>
      <MoonWindow seed="log" style={{ position: 'absolute', left: 10, right: 10, top: top + 6, height: h, padding: 0 }}>
        <div style={{ height: h, display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', padding: '8px 8px 4px 16px', gap: 8 }}><Crescent size={16} /><div style={{ flex: 1, fontSize: 17, fontWeight: 700 }}>きろく</div><button aria-label="とじる" data-log-close onClick={onClose} style={{ ...hdrBtn, background: C.cream }}>{Icon.back(C.night)}</button></div>
          <div data-log-list style={{ flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '4px 14px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {log.length === 0 && <div style={{ color: C.dim, fontSize: 15, padding: 8 }}>まだ なにもないよ</div>}
            {log.filter((l) => !(l.kind === 'song' && l.sub === 'end')).map((l) => {
              const me = l.who === 'me';
              return (
                <div key={l.id} style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '82%' }}>
                  <div style={{ fontSize: 12, color: C.lav, margin: '0 4px 2px', textAlign: me ? 'right' : 'left' }}>{names[l.who] ?? l.who}</div>
                  <div style={{ background: me ? C.lav : C.cream, color: C.night, borderRadius: 14, padding: '8px 12px', fontSize: 15, lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                    {l.kind === 'song' && <span style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12, marginBottom: 2 }}>{Icon.note(C.night)}{l.sub}</span>}
                    {l.kind === 'work' && <span style={{ fontSize: 12, display: 'block' }}>{l.sub}</span>}
                    {l.kind === 'image' || l.kind === 'video' ? <span>{l.kind === 'image' ? 'がぞう' : 'どうが'}</span> : l.text}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </MoonWindow>
      <style>{'.cs-spin{display:inline-block;animation:cs-rot 1.2s linear infinite}@keyframes cs-rot{to{transform:rotate(360deg)}}@media (prefers-reduced-motion: reduce){.cs-spin{animation:none}}'}</style>
    </div>
  );
}
void CmdButton;
