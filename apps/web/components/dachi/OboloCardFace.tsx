'use client';

import type { OboloCardPerson } from '@obolo/shared';
import { useMemo } from 'react';
import { CARD_GOLD, CARD_NIGHT, cardCode, drawCode, FILL, type CardCode } from '@/lib/oboloCard/code';
import { at, drawRing, RING_OUTER, ringParts } from '@/lib/oboloCard/ring';

const MINCHO = '"Shippori Mincho", "Hiragino Mincho ProN", serif';
const LATIN = '"Cormorant Garamond", "Shippori Mincho", serif';
const RING = ringParts();

/** the round code alone (never moves) */
export function RoundCode({ code, className, style }: { code: CardCode; className?: string; style?: React.CSSProperties }) {
  const R = code.radius;
  return (
    <svg viewBox={`${code.cx - R} ${code.cy - R} ${2 * R} ${2 * R}`} className={className} style={style} role="img" aria-label="オボロカードのまるいコード" shapeRendering="geometricPrecision">
      {code.shapes.map((s, i) =>
        s.k === 'circle' ? (
          <circle key={i} cx={s.cx} cy={s.cy} r={s.r} fill={FILL[s.fill]} />
        ) : s.k === 'rrect' ? (
          <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r} fill={FILL[s.fill]} />
        ) : (
          <polygon key={i} points={s.pts.map((p) => p.join(',')).join(' ')} fill={FILL[s.fill]} />
        ),
      )}
    </svg>
  );
}

/** the magic circle / constellation ring (gold); it turns slowly unless the reader asked for less motion */
export function CardRing({ className }: { className?: string }) {
  return (
    <svg viewBox={`${-RING_OUTER} ${-RING_OUTER} ${2 * RING_OUTER} ${2 * RING_OUTER}`} className={`${className ?? ''} motion-safe:animate-[spin_160s_linear_infinite]`} aria-hidden fill="none" stroke={CARD_GOLD}>
      <defs>
        <filter id="obolo-ring-glow" x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="1.2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g filter="url(#obolo-ring-glow)">
        {RING.circles.map((c, i) => (
          <circle key={i} r={c.r} strokeWidth={c.w} strokeDasharray={c.dash?.join(' ')} />
        ))}
        {RING.ticks.map((t, i) => {
          const [x1, y1] = at(t.a, t.r1);
          const [x2, y2] = at(t.a, t.r2);
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={t.w} />;
        })}
        <g strokeWidth={0.4} opacity={0.55}>
          {RING.lines.map(([x1, y1, x2, y2], i) => (
            <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />
          ))}
        </g>
        <g fill={CARD_GOLD} stroke="none">
          {RING.dots.map((d, i) => (
            <circle key={i} cx={d.x} cy={d.y} r={d.r} />
          ))}
          {RING.stars.map((s, i) => (
            <polygon key={i} points={s.pts.map((p) => p.join(',')).join(' ')} />
          ))}
        </g>
      </g>
    </svg>
  );
}

/** the look in its gold ring (the first letter of the name when there is no look yet) */
function Look({ who, size }: { who: OboloCardPerson; size: number }) {
  const src = who.icon ?? who.pic;
  return (
    <div className="shrink-0 overflow-hidden rounded-full bg-[#1b1636] ring-2 ring-[#d9b45a]/80" style={{ width: size, height: size }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-[#f3e2b0]" style={{ fontFamily: MINCHO, fontSize: size * 0.42 }}>
          {[...who.displayName][0] ?? '？'}
        </span>
      )}
    </div>
  );
}

/**
 * オボロカード (client 2026-11-29): a name card — the member's space look, their name, and the round code of their card's
 * link in the turning gold ring. `big` = 〔見せる〕 (full width, to be read across a table).
 */
export function OboloCardFace({ url, owner, big }: { url: string; owner: OboloCardPerson; big?: boolean }) {
  const code = useMemo(() => cardCode(url), [url]);
  return (
    <div
      className={`relative mx-auto w-full overflow-hidden rounded-[28px] border border-[#d9b45a]/50 p-5 text-[#f6ecd0] shadow-[0_0_40px_rgba(217,180,90,0.18)] ${big ? 'max-w-[440px]' : 'max-w-[340px]'}`}
      style={{ background: `radial-gradient(120% 80% at 50% 0%, #2a2150 0%, #141030 45%, ${CARD_NIGHT} 100%)` }}
      data-testid="obolo-card"
    >
      <div className="pointer-events-none absolute inset-2 rounded-[22px] border border-[#d9b45a]/20" />
      <p className="text-center text-[11px] tracking-[0.5em] text-[#d9b45a]" style={{ fontFamily: LATIN }}>
        OBOLO CARD
      </p>
      <div className="mt-3 flex items-center justify-center gap-3">
        <Look who={owner} size={big ? 64 : 52} />
        <div className="min-w-0">
          <p className="text-[10px] tracking-[0.3em] text-[#d9b45a]/80" style={{ fontFamily: MINCHO }}>
            オボロカード
          </p>
          <p className="truncate text-[20px] font-semibold leading-tight" style={{ fontFamily: MINCHO }}>
            {owner.displayName}
          </p>
        </div>
      </div>
      <div className="relative mx-auto mt-4 aspect-square w-full">
        <CardRing className="absolute inset-0 h-full w-full" />
        {/* the code: a standard QR code, still — only the ring around it turns */}
        <RoundCode code={code} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_0_14px_rgba(255,236,190,0.35)]" style={{ width: `${(100 / RING_OUTER) * 100}%`, height: `${(100 / RING_OUTER) * 100}%` }} />
      </div>
      <p className="mt-3 text-center text-[11px] text-[#f6ecd0]/60" style={{ fontFamily: MINCHO }}>
        読みとって〔ダチになる〕を押してね
      </p>
    </div>
  );
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement | null>((ok) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => ok(img);
    img.onerror = () => ok(null);
    img.src = src;
  });

/** 〔カードを保存〕: the card as a PNG (canvas — the same code and ring, the ring still) */
export async function cardPng(url: string, owner: OboloCardPerson): Promise<Blob | null> {
  const W = 1080;
  const H = 1500;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  const bg = ctx.createRadialGradient(W / 2, 0, 0, W / 2, 0, H);
  bg.addColorStop(0, '#2a2150');
  bg.addColorStop(0.45, '#141030');
  bg.addColorStop(1, CARD_NIGHT);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(0, 0, W, H, 80);
  ctx.fill();
  ctx.strokeStyle = 'rgba(217,180,90,0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(24, 24, W - 48, H - 48, 64);
  ctx.stroke();
  try {
    await document.fonts?.ready;
  } catch {
    /* the fonts as they are */
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = CARD_GOLD;
  ctx.font = `500 34px ${LATIN}`;
  ctx.fillText('O B O L O   C A R D', W / 2, 120);
  // the look and the name
  const L = 150;
  const lx = W / 2 - L / 2;
  const ly = 170;
  const src = owner.icon ?? owner.pic;
  const img = src ? await loadImage(src) : null;
  ctx.save();
  ctx.beginPath();
  ctx.arc(W / 2, ly + L / 2, L / 2, 0, Math.PI * 2);
  ctx.fillStyle = '#1b1636';
  ctx.fill();
  ctx.clip();
  if (img) ctx.drawImage(img, lx, ly, L, L);
  else {
    ctx.fillStyle = '#f3e2b0';
    ctx.font = `600 70px ${MINCHO}`;
    ctx.fillText([...owner.displayName][0] ?? '？', W / 2, ly + L / 2 + 25);
  }
  ctx.restore();
  ctx.strokeStyle = CARD_GOLD;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(W / 2, ly + L / 2, L / 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(217,180,90,0.85)';
  ctx.font = `500 28px ${MINCHO}`;
  ctx.fillText('オボロカード', W / 2, ly + L + 56);
  ctx.fillStyle = '#f6ecd0';
  ctx.font = `600 58px ${MINCHO}`;
  ctx.fillText(owner.displayName, W / 2, ly + L + 128, W - 160);
  // the ring and the code
  const cy = 950;
  const scale = 440 / RING_OUTER;
  drawRing(ctx, W / 2, cy, scale, CARD_GOLD);
  drawCode(ctx, cardCode(url), W / 2, cy, 200 * scale);
  ctx.fillStyle = 'rgba(246,236,208,0.6)';
  ctx.font = `500 28px ${MINCHO}`;
  ctx.fillText('読みとって〔ダチになる〕を押してね', W / 2, H - 44);
  const out = await new Promise<Blob | null>((ok) => {
    try {
      cv.toBlob(ok, 'image/png');
    } catch {
      ok(null);
    }
  });
  if (out || !img) return out;
  // a look from another place that the canvas may not keep: the card without it
  return cardPng(url, { ...owner, icon: null, pic: null });
}
