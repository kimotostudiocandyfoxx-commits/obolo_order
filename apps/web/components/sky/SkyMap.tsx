'use client';

import { islandLabel } from '@/lib/planet/plazas';
import { skyHomeName } from '@/lib/planet/plazas';
import { currentPlanet } from '@/lib/planet/current';
import { useMemo, useState } from 'react';
import { bearingDeg, compassWord } from '@/lib/sky/islands';
import { identityOf } from '@/lib/sky/field';
import type { Discovered } from '@/lib/sky/store';
import { Compass, FONT, INK, PAPER, PAPER2, PaintedEmpty, sheet, stop, token } from './ui';

/**
 * The sky map: a painted parchment cloud map, north up like the sky view, centred on you. The endless field is too big to draw, so the
 * map shows the islands you have DISCOVERED near you (flown close to) and home (on the map, or an arrow at its rim pointing home).
 * Visited: full colour and a check; not yet: dimmer; one of its kind's trees in your garden: a small ribbon. Tap a pin: a card with
 * direction / seconds and ここへ飛ぶ (autopilot).
 */
const Check = () => <svg width="12" height="10" viewBox="0 0 12 10" aria-hidden><path d="M1 5l3.5 3.5L11 1.5" fill="none" stroke="#4f9a4a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const Ribbon = () => <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden><path d="M1 1l8 4-8 4zM1 1v10" fill="#e8705a" stroke="#b0503e" strokeWidth="1" /></svg>;

export function SkyMap({ me, discovered, visited, pushedIslands, speed = 84, onFly, onClose }: { me: { x: number; z: number }; discovered: Discovered[]; visited: Set<string>; pushedIslands: Set<string>; speed?: number; onFly: (id: string) => void; onClose: () => void }) {
  const [pick, setPick] = useState<string | null>(null);
  const S = 340, half = S / 2 - 28;
  // the nearest discovered islands (at most 28), and a scale that fits them (700 .. 2600 units from you to the rim)
  const near = useMemo(() => discovered.map((d) => ({ ...d, d: Math.hypot(d.x - me.x, d.z - me.z) })).filter((d) => d.d < 1400).sort((a, b) => a.d - b.d).slice(0, 24), [discovered, me.x, me.z]);
  const homeD = Math.hypot(me.x, me.z);
  const span = Math.min(1500, Math.max(500, ...near.map((p) => p.d * 1.08), homeD < 1500 ? homeD * 1.08 : 0));
  const k = half / span;
  // no pile-ups: a pin too close on the map to a nearer one is left out (nearest first)
  const pins: typeof near = [];
  for (const p of near) if (!pins.some((q) => Math.hypot((q.x - p.x) * k, (q.z - p.z) * k) < 34)) pins.push(p);
  const X = (x: number) => S / 2 + (x - me.x) * k, Y = (z: number) => S / 2 + (z - me.z) * k;
  const homeOn = homeD <= span;
  const ha = Math.atan2(-me.z, -me.x);
  const isl = pick ? pins.find((p) => p.id === pick) : null;
  const word = isl ? identityOf(isl.id)?.word ?? '' : '';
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
          <circle cx={S / 2} cy={S / 2} r={half + 10} fill="none" stroke={`${INK}22`} strokeWidth={2} strokeDasharray="2 6" />
          {homeOn ? (
            <g transform={`translate(${X(0)},${Y(0)})`} data-pin="home">
              <line x1={0} y1={0} x2={S / 2 - X(0)} y2={S / 2 - Y(0)} stroke={`${INK}55`} strokeWidth={2} strokeDasharray="1 7" strokeLinecap="round" />
              <ellipse cx={0} cy={6} rx={20} ry={10} fill="#a9d97a" stroke={INK} strokeWidth={1.5} />
              <path d="M-8 6v-11a8 8 0 0 1 16 0v11" fill="none" stroke="#a8673c" strokeWidth={4} strokeLinecap="round" />
              <text y={28} textAnchor="middle" fontSize={11} fontWeight={800} fill={INK} fontFamily={FONT}>{skyHomeName(currentPlanet().id)}</text>
            </g>
          ) : (
            <g transform={`translate(${S / 2 + Math.cos(ha) * (half + 2)},${S / 2 + Math.sin(ha) * (half + 2)})`} data-pin="home">
              <path d="M0 0l-12 -6v12z" transform={`rotate(${(ha * 180) / Math.PI + 180})`} fill="#a8673c" />
              <text y={-10} textAnchor="middle" fontSize={10} fontWeight={800} fill={INK} fontFamily={FONT}>{skyHomeName(currentPlanet().id)}</text>
            </g>
          )}
          {pins.map((p) => {
            const v = visited.has(p.id), idt = identityOf(p.id);
            if (!idt) return null;
            return (
              <g key={p.id} transform={`translate(${X(p.x)},${Y(p.z)})`} opacity={v ? 1 : 0.62} onPointerDown={(e) => (e.stopPropagation(), setPick(p.id))} style={{ cursor: 'pointer' }} data-pin={p.id}>
                <circle r={26} fill="transparent" />
                <ellipse cx={0} cy={9} rx={16} ry={7} fill="#a9d97a" stroke={INK} strokeWidth={1.3} />
                <path d="M0 9v-12" stroke="#a8673c" strokeWidth={2.6} />
                <ellipse cx={0} cy={-11} rx={19} ry={12} fill={pick === p.id ? '#fffaf0' : PAPER} stroke={idt.accent} strokeWidth={3} />
                <text y={-7.5} textAnchor="middle" fontSize={idt.word.length > 3 ? 8.5 : 10} fontWeight={800} fill={INK} fontFamily={FONT}>{idt.word}</text>
                {v && <path d="M12 15l4 4 6-7" fill="none" stroke="#4f9a4a" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />}
                {pushedIslands.has(idt.id) && <path d="M-21 -24l8 4-8 4zM-21 -24v13" fill="#e8705a" stroke="#b0503e" strokeWidth={1} />}
              </g>
            );
          })}
          <g transform={`translate(${S / 2},${S / 2})`}>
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
              <div style={{ fontWeight: 800, fontSize: 15 }}>{islandLabel(word, currentPlanet().id)}</div>
              <div style={{ fontSize: 12, opacity: 0.8 }}>{compassWord(bearingDeg(me.x, me.z, isl.x, isl.z))}へ{Math.max(1, Math.round(isl.d / speed))}秒</div>
            </div>
            <button onClick={() => onFly(isl.id)} style={{ ...token, background: '#8cc06a', color: '#fff', fontSize: 14, padding: '10px 14px' }}>ここへ飛ぶ</button>
          </div>
        ) : (
          pins.length ? <div style={{ marginTop: 10, textAlign: 'center', fontSize: 12, opacity: 0.75 }}>島をタップで、そこへ飛ぶよ</div> : <div style={{ marginTop: 8 }}><PaintedEmpty text="まだ島を見つけていないよ" size={56} /></div>
        )}
        <div style={{ textAlign: 'center', marginTop: 10, display: 'flex', gap: 10, justifyContent: 'center' }}>
          <button onClick={() => onFly('home')} style={{ ...token, fontSize: 14, padding: '9px 16px' }}>ホームへ飛ぶ</button>
          <button onClick={onClose} style={{ ...token, fontSize: 14, padding: '9px 22px' }}>とじる</button>
        </div>
      </div>
    </div>
  );
}
