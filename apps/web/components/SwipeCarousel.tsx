'use client';

import { useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';

/** the glide to the nearest item (and the ease a caller's own inner transforms use, so they move together) */
export const CAROUSEL_EASE = 'cubic-bezier(.22,.9,.24,1)';

export interface CarouselSlot {
  /** the item's index */
  k: number;
  /** its place from the centre, in items (fractional while dragging; wrapped round to −n/2…n/2) */
  rel: number;
  /** |rel| */
  a: number;
  /** the item the carousel rests on (false while the finger holds it) */
  centre: boolean;
  /** the transition for the caller's own transforms: 'none' while dragging or when the item jumps round the back */
  ease: (props: string) => string;
}

/**
 * A horizontal carousel that goes round (client 2026-12-01, the own-look gacha's planets: 「横にスクロールした時の触り心地を
 * もっといい感じに」): the chosen item big in the middle, the others either side. The items follow the finger, and on
 * release glide to the nearest one — a flick carries on by its speed (up to 3 items); a tap on a side item brings it in.
 * An item going round the back (from one end to the other) jumps without a slide. Keys are the items' own, so nothing
 * remounts while it turns. Shared by the gacha's planets (LookGacha PlanetCarousel) and {bati}'s スペルブック.
 *
 * `render` draws an item's inside (its size by `a`, a highlight on the `centre`); the carousel places it, fades the far
 * ones and stacks the near ones on top.
 */
export function SwipeCarousel<T>({
  items,
  keyOf,
  labelOf,
  at,
  onAt,
  render,
  step = 0.21,
  reach = 2.5,
  className = '',
  style,
  testid,
}: {
  items: readonly T[];
  keyOf: (item: T) => string;
  labelOf: (item: T) => string;
  /** the chosen item */
  at: number;
  /** another item chosen (by a swipe, a flick or a tap): its index, already wrapped round */
  onAt?: (k: number) => void;
  render: (item: T, slot: CarouselSlot) => ReactNode;
  /** the distance between two items, as a part of the carousel's width */
  step?: number;
  /** how many items either side are shown (and can be tapped) */
  reach?: number;
  className?: string;
  style?: CSSProperties;
  testid?: string;
}) {
  const n = items.length;
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; id: number; samples: { x: number; t: number }[]; moved: boolean } | null>(null);
  const [dx, setDx] = useState<number | null>(null);
  const suppressClick = useRef(false);
  const lastRel = useRef(new Map<string, number>());
  const px = () => (box.current?.clientWidth ?? 360) * step;
  const go = (k: number) => onAt?.(((k % n) + n) % n);
  const pos = at - (dx ?? 0) / px();
  const end = (e: ReactPointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) {
      setDx(null);
      return;
    }
    suppressClick.current = true;
    setTimeout(() => (suppressClick.current = false), 50);
    const s = d.samples.filter((q) => performance.now() - q.t < 120);
    const v = s.length > 1 ? (s[s.length - 1].x - s[0].x) / Math.max(16, s[s.length - 1].t - s[0].t) : 0; // px per ms
    const flick = Math.max(-3, Math.min(3, (-v * 240) / px()));
    const target = Math.round(at - (e.clientX - d.x) / px() + flick);
    setDx(null);
    if (target !== at && onAt) {
      go(target);
      navigator.vibrate?.(8);
    }
  };
  return (
    <div
      ref={box}
      className={`relative touch-pan-y select-none ${className}`}
      style={style}
      data-testid={testid}
      onPointerDown={(e) => {
        if (!onAt) return;
        drag.current = { x: e.clientX, id: e.pointerId, samples: [{ x: e.clientX, t: performance.now() }], moved: false };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        const m = e.clientX - d.x;
        if (!d.moved && Math.abs(m) > 6) {
          d.moved = true;
          (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);
        }
        d.samples.push({ x: e.clientX, t: performance.now() });
        if (d.samples.length > 8) d.samples.shift();
        if (d.moved) setDx(m);
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      {items.map((item, k) => {
        const key = keyOf(item);
        let rel = k - pos;
        rel = ((((rel + n / 2) % n) + n) % n) - n / 2;
        const a = Math.abs(rel);
        const prev = lastRel.current.get(key);
        lastRel.current.set(key, rel);
        const still = dx !== null || (prev !== undefined && Math.abs(prev - rel) > n / 2);
        const ease = (props: string) => (still ? 'none' : props.split(',').map((p) => `${p.trim()} 0.5s ${CAROUSEL_EASE}`).join(', '));
        const centre = dx === null && ((Math.round(pos) % n) + n) % n === k;
        const far = a > reach;
        return (
          <button
            key={key}
            type="button"
            aria-label={labelOf(item)}
            aria-current={centre || undefined}
            tabIndex={far ? -1 : 0}
            onClick={() => {
              if (suppressClick.current) return;
              if (k !== at) go(k);
            }}
            className="absolute left-1/2 top-1/2 flex flex-col items-center"
            style={{
              transform: `translate(calc(-50% + ${rel * px()}px), -50%)`,
              opacity: a > reach + 0.1 ? 0 : a <= 1 ? 1 - 0.2 * a : Math.max(0, 0.8 - 0.3 * (a - 1)),
              zIndex: 10 - Math.round(a * 2),
              transition: still ? 'none' : `transform 0.5s ${CAROUSEL_EASE}, opacity 0.4s ease-out`,
              pointerEvents: far ? 'none' : undefined,
            }}
          >
            {render(item, { k, rel, a, centre, ease })}
          </button>
        );
      })}
    </div>
  );
}
