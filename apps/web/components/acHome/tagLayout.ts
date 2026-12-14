'use client';

import type { MutableRefObject, RefObject } from 'react';
import { BATI_PAD, batiBox } from '@/lib/planetTemplate/viewport';
import { onScreen, placeTags, spotAt, type Box, type Spot, type TagIn } from '@/lib/acHome/tagPlace';

/**
 * Shared layout round 2: one loop for every name tag on the screen (AcNameTag). Each frame a tag hangs from its figure
 * as drawn now (the hop, the float, the drag); a few times a second the placer (lib/acHome/tagPlace.ts) picks, for all
 * the tags of one home together, which spot around its figure each takes — so no tag sits on another, on a figure, under
 * Bati's corner and keys, or off the screen. A tag keeps its spot unless another clearly wins (no hopping).
 */
type Pos = { ax: number; ay: number; dy: number; H: number; rank: number };
type Entry = { el: HTMLElement; follow: RefObject<HTMLElement | null>; pos: MutableRefObject<Pos>; id: string; w: number; h: number; sized: number; last: string };

const entries = new Set<Entry>();
const spots: Record<string, Spot> = {};
let raf = 0;
let lastPlace = 0;
let lastCount = -1;
let seq = 0;

/** re-pick the spots this often (ms); every frame the tags follow their figures */
const PLACE_MS = 280;

export function registerTag(e: { el: HTMLElement; follow: RefObject<HTMLElement | null>; pos: MutableRefObject<Pos> }): () => void {
  const entry: Entry = { ...e, id: `t${++seq}`, w: 0, h: 0, sized: -1e9, last: '' };
  entries.add(entry);
  if (!raf && typeof window !== 'undefined') raf = requestAnimationFrame(tick);
  return () => {
    entries.delete(entry);
    delete spots[entry.id];
    if (!entries.size && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };
}

/** Bati's corner and keys in the host's own px (the drawn button when it is there, and its box by the rules) */
function batiNogo(host: DOMRect, W: number, H: number): Box[] {
  const out: Box[] = [];
  const els = document.querySelectorAll('[data-testid=bati-assist],[data-testid=bati-dock-panels]');
  els.forEach((n) => {
    const q = n.getBoundingClientRect();
    if (q.width && q.height) out.push({ l: q.left - host.left - BATI_PAD, t: q.top - host.top - BATI_PAD, r: q.right - host.left + BATI_PAD, b: q.bottom - host.top + BATI_PAD });
  });
  if (els.length) {
    const B = batiBox(W, H);
    out.push({ l: B.l - BATI_PAD, t: B.t - BATI_PAD, r: B.r + BATI_PAD, b: B.b + BATI_PAD });
  }
  return out;
}

function tick(now: number) {
  raf = requestAnimationFrame(tick);
  // the tags of each home (their scene box)
  const groups = new Map<HTMLElement, { e: Entry; fig: Box; at: { x: number; y: number } }[]>();
  for (const e of entries) {
    const f = e.follow.current;
    const host = e.el.offsetParent as HTMLElement | null;
    if (!f || !host) continue;
    const r = f.getBoundingClientRect();
    if (!r.width) continue;
    const b = host.getBoundingClientRect();
    if (now - e.sized > 600) {
      e.w = e.el.offsetWidth;
      e.h = e.el.offsetHeight;
      e.sized = now;
    }
    const p = e.pos.current;
    const fig: Box = { l: r.left - b.left, t: r.top - b.top, r: r.right - b.left, b: r.bottom - b.top };
    const at = { x: fig.l + (fig.r - fig.l) * p.ax, y: Math.min(fig.t + (fig.b - fig.t) * p.ay + p.dy, p.H - e.h - 4) };
    const g = groups.get(host) ?? [];
    g.push({ e, fig, at });
    groups.set(host, g);
  }
  const count = entries.size;
  const replace = now - lastPlace > PLACE_MS || count !== lastCount;
  if (replace) {
    lastPlace = now;
    lastCount = count;
  }
  groups.forEach((list, host) => {
    const hb = host.getBoundingClientRect();
    const W = hb.width;
    const H = hb.height;
    const tags: TagIn[] = list.map(({ e, fig, at }) => ({ id: e.id, w: e.w, h: e.h, fig, at, rank: e.pos.current.rank }));
    if (replace) for (const p of placeTags(tags, batiNogo(hb, W, H), W, H, spots)) spots[p.id] = p.spot;
    tags.forEach((t, i) => {
      const s = spots[t.id] ?? 'usual';
      const raw = spotAt(t, s);
      const p = onScreen(raw.x, raw.y, t.w, t.h, W, H);
      const e = list[i].e;
      const v = `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      if (v === e.last) return;
      e.last = v;
      e.el.style.left = `${p.x}px`;
      e.el.style.top = `${p.y}px`;
      e.el.dataset.spot = s;
    });
  });
}
