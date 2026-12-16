'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { InkButton, playSe } from '@/components/brushui';
import { GoodsMock } from '@/components/planetTemplate/five/GoodsMock';
import { BRUSH_FACE } from '@/lib/brushui/tokens';
import { BASE, SLOT_H, SLOT_W, type Interior, type Item, type Shop } from './shopData';

const Showcase = dynamic(() => import('./Showcase'), { ssr: false });

/** inside a shop: the painted room (one template), the maker's works on its shelves, the maker's mini at the counter */
export function ShopInside({ lay, shop, greet, held, setHeld, say, onExit, me }: { lay: Interior; shop: Shop; greet: boolean; held: Item | null; setHeld: (i: Item | null) => void; say: (m: string) => void; onExit: () => void; me: HTMLCanvasElement }) {
  const box = useRef<HTMLDivElement>(null);
  const meBox = useRef<HTMLDivElement>(null);
  // you, in front of the counter: the rig canvas the town's loop draws into while you are inside
  useEffect(() => {
    const el = meBox.current;
    if (!el) return;
    me.style.width = '100%';
    me.style.height = '100%';
    me.style.display = 'block';
    el.appendChild(me);
    return () => void (me.parentElement === el && el.removeChild(me));
  }, [me]);
  const [size, setSize] = useState<{ W: number; H: number }>({ W: 390, H: 844 });
  const [from, setFrom] = useState<{ x: number; y: number; w: number } | null>(null);
  const [up, setUp] = useState(false);
  const [hearts, setHearts] = useState<Record<string, number>>({});
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const f = () => setSize({ W: el.clientWidth, H: el.clientHeight });
    f();
    const ro = new ResizeObserver(f);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // the room is shown full height (cropped at the sides on a phone; on a wide screen, a soft copy fills the sides)
  const rh = size.H;
  const rw = rh * lay.aspect;
  const left = (size.W - rw) / 2;
  const at = (fx: number, fy: number) => [left + fx * rw, fy * rh] as const;
  const [kx, ky] = at(lay.keeper.x, lay.keeper.y);
  const pick = (it: Item, sx: number, sy: number, sw: number) => {
    playSe('appear');
    setFrom({ x: sx, y: sy, w: sw });
    setHeld(it);
    setUp(false);
    requestAnimationFrame(() => requestAnimationFrame(() => setUp(true)));
  };
  const put = () => {
    setUp(false);
    window.setTimeout(() => setHeld(null), 260);
  };
  const showW = Math.round(Math.min(size.W * 0.92, size.H * 0.56, 460));
  return (
    <div ref={box} className="absolute inset-0 z-[40] overflow-hidden" style={{ background: '#e9d6c0' }} data-testid="utown-shop">
      <img src={`${BASE}/${lay.src}`} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" style={{ filter: 'blur(18px) brightness(1.04)', transform: 'scale(1.1)' }} />
      <img src={`${BASE}/${lay.src}`} alt="" className="absolute top-0" style={{ left, width: rw, height: rh, maxWidth: 'none' }} />
      {/* the maker's mini at the counter, waving */}
      <img src={shop.keeper} alt="" className="absolute" style={{ left: kx, top: ky, height: lay.keeper.h * rh, maxWidth: 'none', transform: 'translate(-50%, -100%)', transformOrigin: '50% 100%', animation: 'utKeep 1.1s ease-in-out infinite alternate' }} />
      {/* the counter's front, drawn over the keeper so they stand behind it */}
      {lay.counter ? (
        <img
          src={`${BASE}/${lay.src}`}
          alt=""
          aria-hidden
          className="pointer-events-none absolute top-0"
          style={{ left, width: rw, height: rh, maxWidth: 'none', clipPath: `inset(${lay.counter[1] * 100}% ${(1 - lay.counter[2]) * 100}% ${(1 - lay.counter[3]) * 100}% ${lay.counter[0] * 100}%)` }}
        />
      ) : null}
      <div ref={meBox} aria-hidden className="pointer-events-none absolute z-[42]" style={{ opacity: held ? 0 : 1, transition: 'opacity .25s', left: Math.max(8, size.W * 0.5 - Math.min(size.H * 0.5, 300) * 0.5 * (SLOT_W / SLOT_H) - size.W * 0.18), bottom: -Math.min(size.H * 0.5, 300) * 0.06, height: Math.min(size.H * 0.5, 300), width: Math.min(size.H * 0.5, 300) * (SLOT_W / SLOT_H) }} data-testid="utown-me" />
      {greet && !held ? (
        <div className="absolute z-[41]" style={{ left: Math.min(size.W - 120, Math.max(120, kx - 40)), top: ky - lay.keeper.h * rh - 8, transform: 'translate(-50%, -100%)', fontFamily: BRUSH_FACE, color: '#3b2140', background: 'rgba(255,248,236,.95)', borderRadius: 16, padding: '8px 14px', boxShadow: '0 3px 10px rgba(80,40,70,.2)', width: 'max-content', maxWidth: 230, fontSize: 'calc(14px * var(--bu, 1))' }}>
          いらっしゃいませ！ゆっくり見ていってね
        </div>
      ) : null}
      {/* the works on the shelves */}
      {lay.slots.map((s, i) => {
        const it = shop.items[i % shop.items.length];
        const [sx, sy] = at(s.x, s.y);
        const w = s.w * rw;
        const off = held?.id === it.id;
        return (
          <button
            key={i}
            type="button"
            className="absolute"
            style={{ left: sx, top: sy, transform: 'translate(-50%, -100%)', opacity: off ? 0 : 1, transition: 'opacity .2s' }}
            onClick={(e) => {
              const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
              const b = box.current!.getBoundingClientRect();
              pick(it, r.left - b.left + r.width / 2, r.top - b.top + r.height / 2, w);
            }}
            aria-label={it.title}
            data-testid="utown-item"
          >
            <GoodsMock kind={it.kind} art={it.art} width={w} />
          </button>
        );
      })}
      {/* the work in your hands: it floats up from its shelf, turns a little, shows big */}
      {held && from ? (
        <div className="absolute inset-0 z-[45]" role="dialog" onClick={put} style={{ background: up ? 'rgba(40,24,48,.35)' : 'rgba(40,24,48,0)', transition: 'background .35s' }}>
          {/* the showcase: the work in 3D (drag to turn, pinch to come closer); a tap outside puts it back */}
          <div
            className="absolute"
            onClick={(e) => e.stopPropagation()}
            style={{
              left: up ? size.W / 2 : from.x,
              top: up ? size.H * 0.4 : from.y,
              transform: `translate(-50%, -50%) scale(${up ? 1 : from.w / showW})`,
              transition: 'left .4s cubic-bezier(.2,.9,.3,1.1), top .4s cubic-bezier(.2,.9,.3,1.1), transform .4s cubic-bezier(.2,.9,.3,1.1)',
            }}
          >
            <div className="absolute inset-[6%] rounded-full" style={{ background: 'radial-gradient(closest-side, rgba(255,246,230,.9), rgba(255,246,230,0))' }} />
            <Showcase key={held.id} kind={held.kind} art={held.art} size={showW} />
            <div className="pointer-events-none absolute inset-x-0 -bottom-1 text-center" style={{ fontFamily: BRUSH_FACE, color: '#fff4e2', fontSize: 'calc(12px * var(--bu, 1))', opacity: 0.9 }}>
              ドラッグでまわす ・ ピンチで近づく
            </div>
          </div>
          <div
            className="absolute inset-x-4 text-center"
            style={{ bottom: 'max(20px, env(safe-area-inset-bottom))', opacity: up ? 1 : 0, transform: `translateY(${up ? 0 : 20}px)`, transition: 'opacity .3s .2s, transform .3s .2s' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 rounded-2xl px-4 py-3" style={{ background: 'rgba(255,248,236,.94)', color: '#3b2140', fontFamily: BRUSH_FACE, maxWidth: 360 }}>
              <div style={{ fontSize: 'calc(19px * var(--bu, 1))' }}>{held.title}</div>
              <div style={{ fontSize: 'calc(12px * var(--bu, 1))', opacity: 0.75 }}>{shop.maker} ・ {held.kind}</div>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <InkButton size="sm" variant="secondary" onClick={() => say(`${shop.maker}のページへ`)}>
                作った人
              </InkButton>
              <InkButton size="sm" variant="secondary" onClick={() => { say('あとで見るに入れたよ'); put(); }}>
                あとで見る
              </InkButton>
              <InkButton size="sm" onClick={() => { setHearts((h) => ({ ...h, [held.id]: (h[held.id] ?? 0) + 1 })); say('応援したよ'); }}>
                応援 {hearts[held.id] ? `×${hearts[held.id]}` : ''}
              </InkButton>
              <InkButton size="sm" onClick={() => { say('ブルーナに入れたよ'); put(); }}>
                ブルーナに入れる
              </InkButton>
            </div>
          </div>
        </div>
      ) : null}
      <div className="absolute left-3 z-[46]" style={{ top: 'max(12px, env(safe-area-inset-top))' }}>
        <InkButton size="sm" variant="secondary" sound="cancel" onClick={onExit}>
          お店を出る
        </InkButton>
      </div>
      <div className="pointer-events-none absolute inset-x-0 z-[44] text-center" style={{ top: 'calc(max(12px, env(safe-area-inset-top)) + 52px)', fontFamily: BRUSH_FACE, color: '#3b2140', textShadow: '0 0 6px #fff8ec', fontSize: 'calc(16px * var(--bu, 1))' }}>
        {shop.name}
      </div>
      {!held ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-6 z-[44] text-center" style={{ fontFamily: BRUSH_FACE, color: '#3b2140', textShadow: '0 0 6px #fff8ec' }}>
          棚の作品をタップで手に取る
        </div>
      ) : null}
      <style>{`@keyframes utKeep{from{transform:translate(-50%,-100%) rotate(-3deg)}to{transform:translate(-50%,-100%) rotate(3deg) translateY(-2px)}}@keyframes utFloat{from{margin-top:0}to{margin-top:-8px}}`}</style>
    </div>
  );
}
