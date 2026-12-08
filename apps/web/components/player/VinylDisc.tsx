'use client';

import { useEffect, useRef } from 'react';
import { DISC_SETTLE_MS, settleAt, spinOn } from '@/lib/player/disc';
import { discEffectOf, discParticles, type DiscCenter, type DiscEffects } from '@/lib/player/vinyl';

/**
 * Client 2026-12-05: the island's risen record made premium — the round jacket set in a thin glossy black vinyl rim with
 * fine grooves, a still light sheen gliding over the grooves as it spins, the ship's neon glow behind it (breathing with
 * the music, faster on chorus lines). Centre: nothing (the earlier rule: no hole, no dot, no dotted ring) or a tiny
 * refined metal spindle. Around it, only while playing: a few sparse motes themed by the ship (petals, snow glints, embers,
 * sparkles, confetti, bubbles, notes). On pause it eases back upright. Shared: the Mercury
 * ship player and its mini-bar use it too (client 2026-12-05).
 */
export function VinylDisc({
  pic,
  glow,
  playing,
  size,
  chorus = false,
  ship = '',
  center = 'spindle',
  effects = 'themed',
  label,
}: {
  pic: string | null;
  /** client 2026-12-08 (R59): no jacket yet — a printed record label instead of a blank disc (the title round the top, the maker's picture) */
  label?: { title: string; name?: string | null; picture?: string | null };
  glow: string;
  playing: boolean;
  size: number;
  chorus?: boolean;
  /** the player ship (its catalog number): picks the effect motes */
  ship?: string;
  center?: DiscCenter;
  effects?: DiscEffects;
}) {
  const disc = useRef<HTMLDivElement>(null);
  const angle = useRef(0);
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const from = angle.current;
    const t0 = last;
    const tick = (now: number) => {
      if (playing) angle.current = spinOn(angle.current, now - last);
      else {
        const t = (now - t0) / DISC_SETTLE_MS;
        angle.current = settleAt(from, t);
        if (t >= 1) angle.current = 0;
      }
      last = now;
      if (disc.current) disc.current.style.transform = `rotate(${angle.current}deg)`;
      if (playing || angle.current !== 0) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const rim = 0.06; // the vinyl's width, of the diameter (thin: the jacket stays the star)
  const kind = discEffectOf(ship);
  const motes = effects === 'themed' && playing ? discParticles(kind, glow) : [];
  return (
    <div className="relative" style={{ width: size, height: size }} data-testid="vinyl-disc" data-spinning={playing ? '1' : '0'} data-center={center} data-effects={effects}>
      {/* the neon glow behind it, in the ship's light colour, breathing with the music */}
      <div
        className="pointer-events-none absolute rounded-full"
        style={{
          inset: '-38%',
          background: `radial-gradient(closest-side, ${glow}bb 34%, ${glow}55 56%, ${glow}1c 74%, transparent)`,
          filter: 'blur(12px)',
          animation: playing ? `vinylHalo ${chorus ? 1.05 : 2.4}s ease-in-out infinite` : undefined,
          opacity: playing ? 1 : 0.7,
        }}
      />
      {/* the motes (only while playing), sparse */}
      {motes.length > 0 && (
        <div className="pointer-events-none absolute" style={{ inset: '-30%' }} aria-hidden>
          {motes.map((m, i) => (
            <span
              key={i}
              className="absolute block"
              style={{
                left: `${m.x}%`,
                top: `${m.y}%`,
                width: m.size * size * 1.4,
                height: m.size * size * 1.4 * (m.shape === 'petal' ? 0.62 : m.shape === 'confetti' ? 0.45 : 1),
                color: m.color,
                fontSize: m.size * size * 1.4,
                lineHeight: 1,
                borderRadius: m.shape === 'petal' ? '70% 0 70% 0' : m.shape === 'dot' || m.shape === 'bubble' ? '50%' : m.shape === 'confetti' ? 1 : undefined,
                background: m.shape === 'petal' || m.shape === 'dot' || m.shape === 'confetti' ? m.color : undefined,
                border: m.shape === 'bubble' ? `1px solid ${m.color}` : undefined,
                boxShadow: m.shape === 'dot' || m.shape === 'bubble' ? `0 0 ${Math.max(3, m.size * size * 1.6)}px ${m.color}` : undefined,
                textShadow: m.shape === 'glyph' ? `0 0 6px ${m.color}` : undefined,
                opacity: 0,
                animation: `${m.anim} ${m.dur}s ${m.delay}s ease-in-out infinite`,
              }}
            >
              {m.shape === 'glyph' ? m.glyph : null}
            </span>
          ))}
        </div>
      )}
      {/* the record: vinyl rim with grooves, the jacket as its label */}
      <div
        ref={disc}
        className="absolute inset-0 rounded-full"
        data-testid="vinyl-disc-spin"
        style={{
          background: [
            // a few brighter groove bands (track gaps) and fine concentric grooves
            'radial-gradient(circle, transparent 0 46.2%, rgba(255,255,255,.09) 46.8%, transparent 47.6%, transparent 48.4%, rgba(255,255,255,.06) 48.9%, transparent 49.4%)',
            'repeating-radial-gradient(circle at 50% 50%, rgba(255,255,255,.07) 0 0.5px, rgba(0,0,0,0) 0.75px 1.7px)',
            // the vinyl body: deep black with a faint warm-cool falloff
            'radial-gradient(circle at 50% 50%, #17171c 0%, #0b0b0f 70%, #050507 100%)',
          ].join(','),
          boxShadow: `0 10px 28px rgba(0,0,0,.6), 0 0 22px ${glow}66, inset 0 0 0 1px rgba(255,255,255,.12), inset 0 0 ${size * 0.05}px rgba(0,0,0,.9)`,
        }}
      >
        <div className="absolute overflow-hidden rounded-full" style={{ inset: `${rim * 100}%`, boxShadow: '0 0 0 1px rgba(0,0,0,.65), 0 0 6px rgba(0,0,0,.6)' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {pic ? <img src={pic} alt="" className="h-full w-full object-cover" draggable={false} /> : <RecordLabel glow={glow} label={label} size={size * (1 - rim * 2)} />}
        </div>
      </div>
      {/* the light: a still sheen over the grooves (it glides as the record turns under it) and a soft gloss on the label */}
      <div
        className="pointer-events-none absolute inset-0 rounded-full"
        style={{
          background: 'conic-gradient(from 200deg, transparent 0 8%, rgba(255,255,255,.22) 13%, transparent 19%, transparent 52%, rgba(255,255,255,.14) 58%, transparent 64%, transparent 100%)',
          WebkitMaskImage: `radial-gradient(circle, transparent ${(0.5 - rim) * 100 - 0.5}%, #000 ${(0.5 - rim) * 100 + 0.5}%, #000 49.5%, transparent 50%)`,
          maskImage: `radial-gradient(circle, transparent ${(0.5 - rim) * 100 - 0.5}%, #000 ${(0.5 - rim) * 100 + 0.5}%, #000 49.5%, transparent 50%)`,
          mixBlendMode: 'screen',
        }}
      />
      <div
        className="pointer-events-none absolute rounded-full"
        style={{
          inset: `${rim * 100}%`,
          background: 'linear-gradient(140deg, rgba(255,255,255,.22) 0%, rgba(255,255,255,.06) 28%, transparent 46%, transparent 70%, rgba(255,255,255,.05) 100%)',
          mixBlendMode: 'screen',
        }}
      />
      {center === 'spindle' && (
        <i
          className="pointer-events-none absolute block rounded-full"
          data-testid="vinyl-spindle"
          style={{
            width: size * 0.036,
            height: size * 0.036,
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -50%)',
            background: 'radial-gradient(circle at 34% 30%, #ffffff 0%, #e6e9f0 30%, #9aa2b2 68%, #555b68 100%)',
            boxShadow: `0 0 0 ${Math.max(1, size * 0.008)}px rgba(232,236,244,.55), 0 0 0 ${Math.max(1.5, size * 0.016)}px rgba(0,0,0,.35), 0 1px 3px rgba(0,0,0,.7)`,
          }}
        />
      )}
      <style>{VINYL_KEYFRAMES}</style>
    </div>
  );
}

export const VINYL_KEYFRAMES = `
@keyframes vinylHalo { 0%,100% { transform: scale(1); opacity: .85 } 50% { transform: scale(1.07); opacity: 1 } }
@keyframes vinylFall { 0% { opacity: 0; transform: translate(0,-30%) rotate(0deg) } 15% { opacity: .9 } 85% { opacity: .75 } 100% { opacity: 0; transform: translate(40%,260%) rotate(220deg) } }
@keyframes vinylRise { 0% { opacity: 0; transform: translateY(40%) scale(.7) } 20% { opacity: .9 } 80% { opacity: .6 } 100% { opacity: 0; transform: translateY(-260%) scale(1) } }
@keyframes vinylTwinkle { 0%,100% { opacity: 0; transform: scale(.4) rotate(0deg) } 45% { opacity: 1; transform: scale(1) rotate(25deg) } 60% { opacity: .8 } }
@keyframes vinylDrift { 0% { opacity: 0; transform: translate(0,0) } 20% { opacity: .85 } 100% { opacity: 0; transform: translate(-30%,-180%) } }
`;

/** a record's printed label: the ship's colour in rings, the maker's picture in the middle, the title round the top */
function RecordLabel({ glow, label, size }: { glow: string; label?: { title: string; name?: string | null; picture?: string | null }; size: number }) {
  const id = `lbl-${Math.round(size)}-${(label?.title ?? '').length}`;
  return (
    <div
      className="relative h-full w-full"
      data-testid="vinyl-label"
      style={{
        background: [
          'radial-gradient(circle, transparent 0 30%, rgba(255,255,255,.18) 30.6%, transparent 31.4%, transparent 44%, rgba(255,255,255,.12) 44.5%, transparent 45.2%)',
          'repeating-radial-gradient(circle, rgba(255,255,255,.05) 0 1px, transparent 1px 5px)',
          `radial-gradient(circle at 38% 30%, color-mix(in srgb, ${glow} 70%, white 30%) 0%, ${glow} 38%, color-mix(in srgb, ${glow} 45%, #120d22) 100%)`,
        ].join(','),
      }}
    >
      {label?.picture ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={label.picture} alt="" draggable={false} className="absolute object-contain" style={{ left: '22%', top: '24%', width: '56%', height: '56%', filter: 'drop-shadow(0 2px 6px rgba(0,0,0,.45))' }} />
      ) : null}
      {label?.title ? (
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" aria-hidden>
          <defs>
            <path id={id} d="M 50 50 m -38 0 a 38 38 0 1 1 76 0" />
          </defs>
          <text fill="rgba(255,255,255,.92)" fontSize="8.5" fontWeight={800} letterSpacing="1.2" style={{ fontFamily: '"Shippori Mincho","Noto Serif JP",serif', paintOrder: 'stroke', stroke: 'rgba(0,0,0,.35)', strokeWidth: 0.6 }}>
            <textPath href={`#${id}`} startOffset="50%" textAnchor="middle">
              {label.title.length > 16 ? `${label.title.slice(0, 15)}…` : label.title}
            </textPath>
          </text>
          {label.name ? (
            <text x="50" y="88" fill="rgba(255,255,255,.75)" fontSize="5.5" fontWeight={700} textAnchor="middle" letterSpacing="1.5">
              {label.name}
            </text>
          ) : null}
        </svg>
      ) : null}
    </div>
  );
}
