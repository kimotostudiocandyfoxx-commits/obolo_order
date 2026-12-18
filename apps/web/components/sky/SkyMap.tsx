'use client';

import { useState } from 'react';
import { HOME_ISLAND, ISLANDS, SKY_EDGE, SKY_SPEED, bearingDeg, compassWord } from '@/lib/sky/islands';
import { Compass, FONT, INK, PAPER, PAPER2, sheet, stop, token } from './ui';

/**
 * The sky map (sky exploration phase 1): a painted parchment cloud map, north up like the sky view. Home gate, the islands as pins with
 * their fan words (visited: full colour and a check; not yet: dimmer; one of its trees in your garden: a small ribbon), dotted flight
 * lines from home, the compass, and you. Tap a pin: a preview card with ここへ飛ぶ (fly there by autopilot).
 */
const Check = () => <svg width="12" height="10" viewBox="0 0 12 10" aria-hidden><path d="M1 5l3.5 3.5L11 1.5" fill="none" stroke="#4f9a4a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const Ribbon = () => <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden><path d="M1 1l8 4-8 4zM1 1v10" fill="#e8705a" stroke="#b0503e" strokeWidth="1" /></svg>;

export function SkyMap({ me, visited, pushedIslands, onFly, onClose }: { me: { x: number; z: number }; visited: Set<string>; pushedIslands: Set<string>; onFly: (id: string) => void; onClose: () => void }) {
  const [pick, setPick] = useState<string | null>(null);
  const S = 340, k = (S / 2 - 26) / (SKY_EDGE * 0.82);
  const X = (x: number) => S / 2 + x * k, Y = (z: number) => S / 2 + z * k;
  const isl = pick ? ISLANDS.find((i) => i.id === pick) : null;
  const secs = isl ? Math.max(1, Math.round(Math.max(0, Math.hypot(isl.x - me.x, isl.z - me.z) - isl.r) / SKY_SPEED)) : 0;
  return (
    <div onPointerDown={stop} style={{ position: 'absolute', inset: 0, zIndex: 30, background: 'rgba(80,64,110,0.28)', display: 'grid', placeItems: 'center', fontFamily: FONT }} data-sky-map>
      <div style={{ ...sheet, width: 'min(92vw, 372px)', padding: 14, background: `radial-gradient(ellipse at 50% 40%, ${PAPER} 55%, ${PAPER2} 100%)`, position: 'relative' }}>
        <div style={{ textAlign: 'center', fontWeight: 800, fontSize: 17, letterSpacing: 2, marginBottom: 4 }}>そらの地図</div>
        <svg viewBox={`0 0 ${S} ${S}`} style={{ width: '100%', display: 'block' }}>
          {[[60, 80, 26], [280, 60, 22], [300, 270, 30], [70, 290, 24], [190, 170, 18]].map(([x, y, r], i) => (
            <g key={i} opacity={0.35} fill="#dcd6ef">
              <circle cx={x} cy={y} r={r} />
              <circle cx={x + r * 0.9} cy={y + 4} r={r * 0.75} />
              <circle cx={x - r * 0.9} cy={y + 6} r={r * 0.65} />
            </g>
          ))}
          {ISLANDS.map((i) => (
            <line key={i.id} x1={X(0)} y1={Y(0)} x2={X(i.x)} y2={Y(i.z)} stroke={`${INK}66`} strokeWidth={2} strokeDasharray="1 7" strokeLinecap="round" />
          ))}
          <g transform={`translate(${X(HOME_ISLAND.x)},${Y(HOME_ISLAND.z)})`}>
            <ellipse cx={0} cy={6} rx={22} ry={11} fill="#a9d97a" stroke={INK} strokeWidth={1.5} />
            <path d="M-9 6v-12a9 9 0 0 1 18 0v12" fill="none" stroke="#a8673c" strokeWidth={4} strokeLinecap="round" />
            <text y={30} textAnchor="middle" fontSize={11} fontWeight={800} fill={INK} fontFamily={FONT}>マイホーム</text>
          </g>
          {ISLANDS.map((i) => {
            const v = visited.has(i.id);
            return (
              <g key={i.id} transform={`translate(${X(i.x)},${Y(i.z)})`} opacity={v ? 1 : 0.6} onPointerDown={(e) => (e.stopPropagation(), setPick(i.id))} style={{ cursor: 'pointer' }} data-pin={i.id}>
                <circle r={32} fill="transparent" />
                <ellipse cx={0} cy={10} rx={20} ry={9} fill="#a9d97a" stroke={INK} strokeWidth={1.4} />
                <path d="M0 10v-14" stroke="#a8673c" strokeWidth={3} />
                <ellipse cx={0} cy={-14} rx={22} ry={14} fill={pick === i.id ? '#fffaf0' : PAPER} stroke={i.accent} strokeWidth={3.5} />
                <text y={-10} textAnchor="middle" fontSize={i.word.length > 3 ? 9.5 : 11} fontWeight={800} fill={INK} fontFamily={FONT}>{i.word}</text>
                {v && <path d="M14 18l4 4 7-8" fill="none" stroke="#4f9a4a" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />}
                {pushedIslands.has(i.id) && <path d="M-24 -28l9 4.5-9 4.5zM-24 -28v15" fill="#e8705a" stroke="#b0503e" strokeWidth={1} />}
              </g>
            );
          })}
          <g transform={`translate(${X(me.x)},${Y(me.z)})`}>
            <circle r={8} fill="#f6c9d6" stroke={INK} strokeWidth={1.5} />
            <circle r={3} fill={INK} />
          </g>
        </svg>
        <div style={{ position: 'absolute', left: 12, top: 10 }}><Compass size={46} /></div>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', alignItems: 'center', fontSize: 11, marginTop: 2, opacity: 0.85 }}>
          <span><Check /> 行った島</span>
          <span style={{ opacity: 0.6 }}>うすい島: まだ</span>
          <span><Ribbon /> 庭にある木の島</span>
        </div>
        {isl ? (
          <div style={{ marginTop: 10, background: '#fffaf0', borderRadius: 16, border: `2px solid ${INK}22`, padding: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 800, fontSize: 15 }}>{isl.word}の島</div>
              <div style={{ fontSize: 12, opacity: 0.8 }}>{isl.line}・{compassWord(bearingDeg(me.x, me.z, isl.x, isl.z))}へ{secs}秒</div>
            </div>
            <button onClick={() => onFly(isl.id)} style={{ ...token, background: '#8cc06a', color: '#fff', fontSize: 14, padding: '10px 14px' }}>ここへ飛ぶ</button>
          </div>
        ) : (
          <div style={{ marginTop: 10, textAlign: 'center', fontSize: 12, opacity: 0.75 }}>島をタップすると、その島へ飛べるよ</div>
        )}
        <div style={{ textAlign: 'center', marginTop: 10 }}>
          <button onClick={onClose} style={{ ...token, fontSize: 14, padding: '9px 22px' }}>とじる</button>
        </div>
      </div>
    </div>
  );
}
