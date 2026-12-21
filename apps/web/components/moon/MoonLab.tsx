'use client';

import { batiLook } from '@/lib/bati/looks';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatRingFriend, ChatThread, ChatThreadSummary } from '@/lib/core/chat/types';
import { lightMode } from '@/lib/perf/lightMode';
import { buildMoonWorld, ME, type BluenaItem } from '@/lib/moon/moonMock';
import { layoutRing } from '@/lib/moon/ringLayout';
import { COMPASS, MY_NAME, vectorToward, walkTarget } from '@/lib/moon/compass';
import { Avatar, CREAM, FONT, Figure, INK, UnreadBadge } from './art';
import { BluenaButton } from './Bluena';
import { ChatThread as ChatView } from './ChatThread';
import { Sofa } from './Sofa';

/**
 * /lab/moon: the new Moon screen, first version, dummy data only (?data=mock, the default; not wired to the core).
 * Centre: big Bati. Friends stand around it by how recently you chatted. The sofa opens the chat history. Tap a friend to chat.
 * Drag (or arrow keys) to walk: toward a planet's compass direction its My~ rises from below; walking in is a placeholder
 * transition to /lab/planet/<id>. Bluena is one small button in the corner (also inside chats).
 * Spec: design/spec/moon-core/MOON-UI.md. Query: ?data=mock  ?walk=jupiter:0.6 (preset walk)  ?nav=0 (no navigation)  ?light=1
 */
const STAGE_BG = '/talk/bg-moon-plaza-wide.webp';

export function MoonLab() {
  const light = useMemo(() => lightMode(), []);
  const params = useMemo(() => (typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search)), []);
  const data = params.get('data') ?? 'mock'; // only the mock exists in this version; core is not wired
  const world = useMemo(() => buildMoonWorld(), []);
  const api = world.api;
  const stageRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1180, h: 820 });
  const [friends, setFriends] = useState<ChatRingFriend[]>([]);
  const [groups, setGroups] = useState<ChatThreadSummary[]>([]);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [rev, setRev] = useState(0);
  const [sofa, setSofa] = useState(false);
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [stream, setStream] = useState(0);
  const [walk, setWalk] = useState({ dx: 0, dy: 0 });
  const [entering, setEntering] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const bluenaPick = useRef<((it: BluenaItem) => void) | null>(null);
  const suppress = useRef(false);
  const drag = useRef<{ x: number; y: number; moved: boolean; dist: number; last: { x: number; y: number } } | null>(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // the ring: pages of 12 (the core's cursor), loaded as far as the layout may ask
  const loadRing = useCallback(async () => {
    const all: ChatRingFriend[] = [];
    let cursor: string | undefined;
    let total = 0;
    do {
      const r = await api.ring({ cursor, limit: 12 });
      all.push(...r.items);
      total = r.unreadTotal;
      cursor = r.nextCursor ?? undefined;
    } while (cursor);
    setFriends(all);
    setUnreadTotal(total);
    const t = await api.threads({ type: 'group', limit: 10 });
    setGroups(t.items);
  }, [api]);
  const changed = useCallback(() => { void loadRing(); setRev((r) => r + 1); }, [loadRing]);
  useEffect(() => { void loadRing(); }, [loadRing]);
  useEffect(() => { const iv = setInterval(() => void loadRing(), 2500); return () => clearInterval(iv); }, [loadRing]);

  const placed = useMemo(() => layoutRing(friends, { streamStep: stream, groups: Math.min(2, groups.length) }), [friends, stream, groups.length]);

  const open = useCallback(async (t: Promise<ChatThread>) => { const th = await t; setSofa(false); setThread(th); }, []);

  // walking
  const R = Math.min(size.w, size.h) * 0.42;
  const wt = useMemo(() => walkTarget(walk.dx, walk.dy), [walk.dx, walk.dy]);
  const enter = useCallback((planet: string) => {
    setEntering(planet);
    // placeholder transition: the existing escort flight is wired later
    if (params.get('nav') !== '0') window.setTimeout(() => { window.location.href = `/lab/planet/${planet}`; }, 900);
  }, [params]);
  useEffect(() => {
    const w = params.get('walk');
    if (w) { const [p, r] = w.split(':'); if (COMPASS[p]) { const v = vectorToward(p, Number(r) || 0.6); setWalk({ dx: v.dx, dy: v.dy }); } }
  }, [params]);
  // arrow keys walk too (iPad keyboard / desktop)
  useEffect(() => {
    const keys = new Set<string>();
    let raf = 0;
    const step = () => {
      setWalk((w) => {
        const dx = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
        const dy = (keys.has('ArrowDown') ? 1 : 0) - (keys.has('ArrowUp') ? 1 : 0);
        if (!dx && !dy) { const l = Math.hypot(w.dx, w.dy); return l < 0.01 ? { dx: 0, dy: 0 } : { dx: w.dx * 0.8, dy: w.dy * 0.8 }; }
        const k = 0.03, n = Math.hypot(dx, dy);
        const nx = w.dx + (dx / n) * k, ny = w.dy + (dy / n) * k, l = Math.hypot(nx, ny);
        return l > 1 ? { dx: nx / l, dy: ny / l } : { dx: nx, dy: ny };
      });
      raf = requestAnimationFrame(step);
    };
    const dn = (e: KeyboardEvent) => { if (e.key.startsWith('Arrow') && !(e.target instanceof HTMLInputElement)) { keys.add(e.key); if (!raf) raf = requestAnimationFrame(step); } };
    const up = (e: KeyboardEvent) => { keys.delete(e.key); };
    window.addEventListener('keydown', dn);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', dn); window.removeEventListener('keyup', up); cancelAnimationFrame(raf); };
  }, []);
  useEffect(() => { if (wt.entered && wt.planet && !entering && !drag.current) enter(wt.planet); }, [wt, entering, enter]);

  const onDown = (e: React.PointerEvent) => {
    if (thread || entering) return;
    drag.current = { x: e.clientX, y: e.clientY, moved: false, dist: 0, last: { x: e.clientX, y: e.clientY } };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 10) return;
    if (!d.moved) { d.moved = true; try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* */ } }
    d.dist += Math.hypot(e.clientX - d.last.x, e.clientY - d.last.y);
    d.last = { x: e.clientX, y: e.clientY };
    const l = Math.hypot(dx, dy) / R;
    setWalk(l > 1 ? { dx: dx / (Math.hypot(dx, dy)), dy: dy / Math.hypot(dx, dy) } : { dx: dx / R, dy: dy / R });
    // walking outward brings new faces into the far ring
    setStream(Math.floor(d.dist / (R * 2.2)));
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    suppress.current = true;
    window.setTimeout(() => { suppress.current = false; }, 50);
    const t = walkTarget(walk.dx, walk.dy);
    if (t.entered && t.planet) { enter(t.planet); return; }
    // let go: walk back to the middle
    let raf = 0;
    const back = () => { setWalk((w) => { const l = Math.hypot(w.dx, w.dy); if (l < 0.02) { return { dx: 0, dy: 0 }; } raf = requestAnimationFrame(back); return { dx: w.dx * 0.86, dy: w.dy * 0.86 }; }); };
    raf = requestAnimationFrame(back);
    void raf;
  };
  const guardTap = (f: () => void) => () => { if (suppress.current) return; f(); };

  const compact = size.w < 700;
  const { w, h } = size;
  const parX = -walk.dx * w * 0.035, parY = -walk.dy * h * 0.03;
  const u = Math.min(h, w * 0.75); // figure scale: on a tall phone the figures are sized from the width
  const sofaPx = Math.min(u * 0.2, w * 0.22);
  const batiH = Math.min(h * 0.44, (w * 0.5) / 1.467);

  return (
    <div data-moon-lab data-data={data} style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: '#101a3a', fontFamily: FONT, color: INK, touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}>
      <div ref={stageRef} data-stage onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onClick={() => { if (sofa && !suppress.current) setSofa(false); }} style={{ position: 'absolute', inset: 0 }}>
        <div style={{ position: 'absolute', inset: -60, transform: `translate(${parX}px, ${parY}px)`, willChange: walk.dx || walk.dy ? 'transform' : undefined }}>
          <div style={{ position: 'absolute', inset: 60, backgroundImage: `url(${STAGE_BG})`, backgroundSize: 'cover', backgroundPosition: 'center 70%' }} />
          <div style={{ position: 'absolute', inset: 60 }}>
            {/* friends, far to near (the lower on screen, the later drawn) */}
            {[...placed.friends].sort((a, b) => a.y - b.y).map((p, i) => {
              const fh = p.h * u;
              return (
                <button key={p.friend.userId} data-friend={p.friend.userId} data-band={p.band} onClick={guardTap(() => void open(api.openDm(p.friend.userId)))} aria-label={p.friend.displayName}
                  style={{ position: 'absolute', left: `${p.x * 100}%`, top: `${p.y * 100}%`, transform: 'translate(-50%, -100%)', border: 'none', background: 'none', padding: 0, cursor: 'pointer', animation: light ? undefined : `moonbob ${2.6 + (i % 5) * 0.37}s ease-in-out ${(i % 7) * -0.4}s infinite`, zIndex: Math.round(p.y * 100) }}>
                  <Figure userId={p.friend.userId} h={fh} />
                  <div style={{ position: 'absolute', left: '50%', bottom: -fh * 0.02, transform: 'translateX(-50%)', width: fh * 0.5, height: fh * 0.07, borderRadius: '50%', background: '#00000026', zIndex: -1 }} />
                  <UnreadBadge n={p.friend.unread} size={Math.max(20, fh * 0.14)} style={{ position: 'absolute', left: '50%', marginLeft: fh * 0.08, top: -fh * 0.02 }} />
                </button>
              );
            })}
            {/* groups: a small cluster of heads and one badge */}
            {placed.groups.map((g, i) => {
              const t = groups[i];
              if (!t) return null;
              const s = g.h * u * 0.5;
              return (
                <button key={t.id} data-group={t.id} onClick={guardTap(() => void open(api.thread(t.id)))} aria-label={t.name ?? ''} style={{ position: 'absolute', left: `${g.x * 100}%`, top: `${g.y * 100}%`, width: s * 2.1, height: s * 1.7, transform: 'translate(-50%, -100%)', border: 'none', background: 'none', padding: 0, cursor: 'pointer', zIndex: Math.round(g.y * 100) }}>
                  {t.members.slice(0, 3).map((m, k) => <Avatar key={m.userId} userId={m.userId} size={s} style={{ position: 'absolute', left: k * s * 0.55, top: k === 1 ? 0 : s * 0.5 }} />)}
                  <UnreadBadge n={t.unread} size={Math.max(18, s * 0.5)} style={{ position: 'absolute', right: -4, top: -8 }} />
                </button>
              );
            })}
            {/* the centre: big Bati alone */}
            <button data-bati onClick={guardTap(() => void open(api.openBati()))} aria-label="バティ" style={{ position: 'absolute', left: '50%', top: '79%', transform: 'translate(-50%, -100%)', border: 'none', background: 'none', padding: 0, cursor: 'pointer', zIndex: 56 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={batiLook('moon').image} alt="" draggable={false} style={{ height: batiH, width: 'auto', maxWidth: '100%', display: 'block', animation: light ? undefined : 'moonbob2 3.4s ease-in-out infinite' }} />
            </button>
            {/* the sofa (lower right of the centre) = the chat history list */}
            <button data-sofa-btn onClick={guardTap(() => setSofa((v) => !v))} aria-label="ソファ" style={{ position: 'absolute', left: '60%', top: '82%', width: sofaPx, transform: 'translate(0, -100%)', border: 'none', background: 'none', padding: 0, cursor: 'pointer', zIndex: 57 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/atelier/sofa.webp" alt="" draggable={false} style={{ width: '100%', display: 'block' }} />
              <UnreadBadge n={unreadTotal} size={Math.max(24, sofaPx * 0.15)} style={{ position: 'absolute', right: 2, top: -6 }} />
            </button>
          </div>
        </div>
        {/* My~ rises from below toward its compass direction, one at a time */}
        {wt.planet && (
          <div data-my={wt.planet} data-progress={wt.progress.toFixed(2)} style={{ position: 'absolute', left: wt.planet === 'mercury' ? '4%' : '14%', bottom: 0, width: compact ? 150 : 250, height: compact ? 250 : 420, transform: `translateY(${(1 - wt.progress) * 105}%)`, zIndex: 58, pointerEvents: 'none' }}>
            <div style={{ width: '100%', height: '100%', borderRadius: '26px 26px 0 0', background: `url(/planets/hv-${wt.planet}.webp) center/cover`, border: `4px solid ${CREAM}`, borderBottom: 'none', boxSizing: 'border-box', position: 'relative' }}>
              <div style={{ position: 'absolute', left: 0, right: 0, bottom: 14, textAlign: 'center' }}>
                <span style={{ background: CREAM, color: INK, borderRadius: 999, padding: '5px 16px', fontSize: 17, fontWeight: 800 }}>{MY_NAME[wt.planet]}</span>
              </div>
            </div>
          </div>
        )}
        {/* unread of everything, top: none (the sofa carries it). a short note for Bluena-less things */}
        {note && <div style={{ position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)', background: CREAM, borderRadius: 999, padding: '6px 16px', fontSize: 15 }}>{note}</div>}
      </div>

      {sofa && <Sofa api={api} rev={rev} onClose={() => setSofa(false)} onOpen={(t) => void open(api.thread(t.id))} />}
      {thread && <ChatView key={thread.id} api={api} friendApi={world.friendApi} thread={thread} bati={thread.type === 'bati'} compact={compact} onBack={() => { setThread(null); changed(); }} onChanged={changed} bluenaPick={bluenaPick} />}
      <BluenaButton onPick={thread ? (it) => bluenaPick.current?.(it) : undefined} />
      {entering && (
        <div data-entering={entering} style={{ position: 'absolute', inset: 0, zIndex: 90, background: CREAM, display: 'grid', placeItems: 'center', animation: 'moonfade 0.6s ease-out both', fontSize: 22, fontWeight: 800 }}>
          {MY_NAME[entering]}
        </div>
      )}
      <style>{`@keyframes moonbob{0%,100%{transform:translate(-50%,-100%)}50%{transform:translate(-50%,calc(-100% - 5px))}}
@keyframes moonbob2{0%,100%{transform:none}50%{transform:translateY(-5px)}}
@keyframes moonfade{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion: reduce){[data-moon-lab] *{animation:none !important}}`}</style>
    </div>
  );
}
