'use client';

import { titleFamily, titleWeight } from '@/components/frame/fonts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playSe } from '@/lib/brushui/sound';
import { FLOOR_PRESETS, NAME_MAX, NOTICE, cleanName, floorOfWork, movingIn, placeWork, recallWork, renameFloor, roomView, stageFor, syncRoom, togglePin, type RoomState } from '@/lib/interior/model';
import { EXIT_PULL_PX, layoutFor, scrubIndex, snapFloor } from '@/lib/interior/ring';
import { OWNER_NAMES, type MockOwner } from '@/lib/interior/mock';
import { keepToInbox, lastSeen, loadRoom, loadSettings, markSeen, resetRoom, saveRoom, saveSettings, type InteriorSettings } from '@/lib/interior/store';
import { setFrameShape, useFrameShape } from '@/lib/frame/shape';
import { FRAME_CSS, FRAME_GEO, THEMES, WingedContainer, frameBox } from '@/components/frame';
import { BrushDabs, THUMB_CSS } from '@/components/meadow/cutin/ThumbRing';
import { createRoomScene, type RoomApi, type Rect } from './roomScene';
import { InteriorCard } from './InteriorCard';
import { DownChevron, HAND_CSS, SwipeHint } from './Hand';
import { FONT, Glyph, INK, PAPER, Stroke } from './ui';

/**
 * Inside My Tree: the owner's exhibition room (design/spec/mytree-interior.md "as built"). GESTURE-FIRST (client 2026-12-18: as few
 * buttons and words as possible):
 *   swipe sideways = turn the floor's carousel; swipe DOWN = the floor above, UP = the floor below (the room follows the finger; the name
 *     plate shows for a moment, then fades)
 *   tap a side work = bring it to the front; tap the front work = the big card (visitor: tap = keep, swipe = away; owner: swipe up = pin,
 *     long-press = pin / Moon icons)
 *   push UP past floor 1 (the lowest floor) = out by the door (a door icon grows at the bottom)
 *   long-press the room (not a work) = round / square works (the viewer's setting)
 *   OWNER edit: long-press a work = every frame wiggles and the work lifts onto the finger. Drop it on another place of the ring to reorder;
 *     hold it at the top / bottom edge to change floor (at the top floor, the + plate makes a new floor); hold it at the left / right edge
 *     to turn the ring; drop it on the Moon (top right) or flick it up = back to the Moon (undo icon). Long-press the floor plate = rename.
 *     Tap the room (or the check) to stop. A floor emptied by moves disappears.
 * First visit: a painted hand shows the two swipes, and a soft up-chevron at the bottom of floor 1 shows the way out (once per viewer).
 * Lab: ?visit=friend1|friend2, ?works=0, ?movein=replay, ?interior=reset, ?hints=1 (show the hints again), ?shape=square, ?debug=1.
 */
const PLANET = 'jupiter';
const PX_PER_SLOT = 105;
const PX_PER_FLOOR = 300;
const UNDO_MS = 4000;
const LONG_MS = 450;
const EDGE_PX = 56;
const EDGE_HOLD_MS = 550;

type Undo = { prev: RoomState; key: number };
type Drag = { id: string; floor: number; x: number; y: number; img: string; edge: '' | 'top' | 'bottom' | 'left' | 'right'; edgeT: number };

export function InteriorRoom({ visitKey, member = 'p2', onExit }: { visitKey?: string | null; member?: string; onExit: () => void }) {
  const q = useMemo(() => new URLSearchParams(window.location.search), []);
  const owner: MockOwner = visitKey === 'friend1' || visitKey === 'friend2' ? visitKey : q.get('works') === '0' ? 'empty' : 'me';
  const isOwner = owner === 'me' || owner === 'empty';
  const now = useMemo(() => Date.now(), []);
  const [state, setState] = useState<RoomState>(() => {
    if (q.get('interior') === 'reset') resetRoom();
    return syncRoom(loadRoom(owner, now), PLANET, now);
  });
  const [settings, setSettings] = useState<InteriorSettings>(() => {
    const s = loadSettings();
    return { ...s, hints: q.get('hints') === '1' ? false : s.hints };
  });
  // round / square: the shared winged-frame setting (lib/frame/shape, key obolo.frameShape), the same in every place that shows works
  const shape = useFrameShape();
  const view = useMemo(() => roomView(state, PLANET, now), [state, now]);
  const tier = Math.max(1, view.floors.length);
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<RoomApi | null>(null);
  const [front, setFront] = useState<{ floor: number; slot: number } | null>(null);
  const [floor, setFloor] = useState(0);
  const [frontRect, setFrontRect] = useState<Rect | null>(null);
  const [card, setCard] = useState<{ id: string; from: { x: number; y: number } } | null>(null);
  const [edit, setEdit] = useState(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  dragRef.current = drag;
  const [undo, setUndo] = useState<Undo | null>(null);
  const [toast, setToast] = useState('');
  const [pull, setPull] = useState(0);
  const [kept, setKept] = useState(0);
  const [stats, setStats] = useState('');
  const [scrub, setScrub] = useState<number | null>(null);
  const [plate, setPlate] = useState(0);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [shapeMenu, setShapeMenu] = useState<{ x: number; y: number } | null>(null);
  const [hint, setHint] = useState<'' | 'side' | 'updown'>('');
  const debug = q.get('debug') === '1';

  const commit = useCallback((next: RoomState) => {
    const s = syncRoom(next, PLANET, now);
    setState(s);
    saveRoom(owner, s);
  }, [owner, now]);
  const flash = (s: string, ms = 2400) => {
    setToast(s);
    window.setTimeout(() => setToast((t) => (t === s ? '' : t)), ms);
  };
  const setShape = (sh: 'round' | 'square') => {
    setFrameShape(sh);
    playSe('confirm');
  };
  useEffect(() => api.current?.setShape(shape), [shape]);

  // moving in: read once per visit (pure; the last visit is marked in the effect, so StrictMode's double effects cannot lose it)
  const [arrivals] = useState(() => {
    if (!isOwner) return null;
    if (q.get('movein') === 'replay') markSeen(now - 12 * 3600_000);
    const m = movingIn(state.works, PLANET, lastSeen(now), now);
    if (!m.animated.length) return null;
    const at = floorOfWork(state, m.animated[m.animated.length - 1].id);
    return at ? { floor: at.floor, slot: at.index, ids: m.animated.map((w) => w.id), silent: m.silent.length } : null;
  });
  const played = useRef<RoomApi | null>(null);
  const [ready, setReady] = useState(0);
  useEffect(() => {
    const a = createRoomScene(host.current!, { member, onFront: setFront, onFloor: (f) => (setFloor(f), setPlate((p) => p + 1)) });
    api.current = a;
    a.setShape(shape);
    setFloor(0);
    if (isOwner) markSeen(now);
    setReady((r) => r + 1);
    return () => {
      a.dispose();
      api.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // data -> scene
  useEffect(() => {
    const a = api.current;
    if (!a) return;
    const e = played.current !== a ? arrivals : null;
    played.current = a;
    a.setWorks(view.floors.map((f) => ({ name: f.name, items: f.works.map((w) => ({ id: w.id, image: w.image })) })), { hide: [...(e?.ids ?? []), ...(dragRef.current ? [dragRef.current.id] : [])], stage: Math.max(1, stageFor(view.total)) });
    if (e) {
      a.jumpFloor(e.floor);
      a.turnTo(e.slot, true);
      void a.flyIn(e.ids);
      window.setTimeout(() => {
        playSe('appear');
        flash(`${e.ids.length}つの作品が ひっこしてきたよ${e.silent ? `（ほか${e.silent}つも）` : ''}`, 3800);
      }, 650);
    }
  }, [view, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const hintsSeen = useRef(false);
  // first visit: the hand shows the sideways swipe, then the up / down swipe (once per viewer)
  useEffect(() => {
    if (settings.hints || view.total === 0) return;
    // the two hints take turns until the first touch (at most ~20 s)
    let n = 0;
    const t0 = window.setTimeout(() => !hintsSeen.current && setHint('side'), 1200);
    const id = window.setInterval(() => {
      if (hintsSeen.current) return void window.clearInterval(id);
      n++;
      setHint(n >= 6 ? '' : n % 2 && view.floors.length > 1 ? 'updown' : 'side');
      if (n >= 6) window.clearInterval(id);
    }, 3200);
    return () => (window.clearTimeout(t0), window.clearInterval(id));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const hintsDone = () => {
    hintsSeen.current = true;
    if (settings.hints) return;
    setHint('');
    const s = { ...settings, hints: true };
    setSettings(s);
    saveSettings(s);
  };

  // the front frame's screen rect (title plate, sparkles) and the debug numbers
  useEffect(() => {
    const id = window.setInterval(() => {
      const a = api.current;
      if (!a) return;
      const f = a.front();
      setFrontRect(f ? a.slotRect(f.floor, f.slot) : null);
      if (debug) {
        const s = a.stats();
        setStats(`fps ${Math.round(s.fps)} / ${s.calls} calls / ${(s.tris / 1000).toFixed(1)}k tris / dpr ${s.dpr} / atlases ${s.atlases} / floors ${tier} / works ${view.total}`);
      }
    }, 120);
    return () => window.clearInterval(id);
  }, [debug, tier, view.total]);

  // the floor plate shows for a moment after a floor change (always while editing)
  const [plateOn, setPlateOn] = useState(true);
  useEffect(() => {
    setPlateOn(true);
    const t = window.setTimeout(() => setPlateOn(false), 1700);
    return () => window.clearTimeout(t);
  }, [plate]);

  const cur = view.floors[floor];
  const frontWork = front && view.floors[front.floor] ? view.floors[front.floor].works[front.slot] ?? null : null;
  const layout = layoutFor(cur?.works.length ?? 0);

  // ---- edit mode: drag a work --------------------------------------------------------------------------------------------------
  const startDrag = (fl: number, slot: number, x: number, y: number) => {
    const w = view.floors[fl]?.works[slot];
    if (!w || !api.current) return;
    playSe('appear');
    setEdit(true);
    api.current.setWiggle(true);
    api.current.hideWork(w.id, true);
    setDrag({ id: w.id, floor: fl, x, y, img: w.image, edge: '', edgeT: 0 });
  };
  const moonAt = () => ({ x: window.innerWidth - 40, y: 96 });
  const newFloorAt = () => ({ x: window.innerWidth / 2, y: 104 });
  const atTop = floor >= view.floors.length - 1;
  // the edges: hold at the top / bottom = floors, left / right = turn
  useEffect(() => {
    if (!drag) return;
    const id = window.setInterval(() => {
      const d = dragRef.current;
      const a = api.current;
      if (!d || !a) return;
      const W = window.innerWidth, H = window.innerHeight;
      const edge = d.y < EDGE_PX + 70 && Math.abs(d.x - W / 2) > 70 && d.x < W - 80 ? 'top' : d.y > H - EDGE_PX ? 'bottom' : d.x < EDGE_PX * 0.7 ? 'left' : d.x > W - EDGE_PX * 0.7 && d.y > 150 ? 'right' : '';
      const t = edge && edge === d.edge ? d.edgeT + 100 : 0;
      if (edge && t >= EDGE_HOLD_MS) {
        const f = a.floor();
        if (edge === 'top' && f < view.floors.length - 1) a.goFloor(f + 1);
        else if (edge === 'bottom' && f > 0) a.goFloor(f - 1);
        else if (edge === 'left') a.turnBy1(-1);
        else if (edge === 'right') a.turnBy1(1);
        setDrag({ ...d, edge, edgeT: edge === 'top' || edge === 'bottom' ? -400 : 0 });
      } else if (edge !== d.edge || t !== d.edgeT) setDrag({ ...d, edge, edgeT: t });
    }, 100);
    return () => window.clearInterval(id);
  }, [!!drag, view.floors.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const drop = (x: number, y: number, vy: number) => {
    const d = dragRef.current;
    const a = api.current;
    setDrag(null);
    if (!d || !a) return;
    a.hideWork(d.id, false);
    const near = (p: { x: number; y: number }, r: number) => Math.hypot(x - p.x, y - p.y) < r;
    // back to the Moon: dropped on the Moon, or flicked up
    if (near(moonAt(), 58) || (vy < -1.4 && !near(newFloorAt(), 70))) return void recall(d.id);
    const f = a.floor();
    if (atTop && near(newFloorAt(), 70)) {
      const r = placeWork(state, d.id, 'new', 0);
      if (!r.ok) return flash(NOTICE.maxFloors);
      playSe('confirm');
      commit(r.state);
      follow(r.state, d.id);
      return;
    }
    // a place on the ring: the nearest visible frame to the finger takes the work (the others make room)
    let best: { k: number; dist: number } | null = null;
    for (const k of a.visible()) {
      const r = a.slotRect(f, k);
      if (!r || y < r.y - 90 || y > r.y + r.h + 90) continue;
      const dist = Math.abs(x - (r.x + r.w / 2));
      if (!best || dist < best.dist) best = { k, dist };
    }
    const target = view.floors[f];
    if (!best || !target) return void playSe('cancel');
    const r = placeWork(state, d.id, target.id, best.k);
    if (!r.ok) return;
    playSe('confirm');
    commit(r.state);
    follow(r.state, d.id);
  };
  const stopEdit = () => {
    setEdit(false);
    api.current?.setWiggle(false);
    setRenaming(null);
  };

  // ---- gestures ---------------------------------------------------------------------------------------------------------------
  type G = { x: number; y: number; t: number; id: number; axis: '' | 'h' | 'v' | 'drag'; lx: number; ly: number; lt: number; vx: number; vy: number; f0: number; pick: { floor: number; slot: number } | null; timer: number | null };
  const g = useRef<G | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (card) return;
    hintsDone();
    setShapeMenu(null);
    const a = api.current;
    const pick = a?.pick(e.clientX, e.clientY) ?? null;
    const s: G = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, axis: '', lx: e.clientX, ly: e.clientY, lt: performance.now(), vx: 0, vy: 0, f0: a?.floor() ?? 0, pick, timer: null };
    g.current = s;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    // a long-press: on a work (owner) = lift it; on the room = round / square
    s.timer = window.setTimeout(() => {
      const c = g.current;
      if (!c || c !== s || c.axis) return;
      c.timer = null;
      if (pick && isOwner) {
        c.axis = 'drag';
        startDrag(pick.floor, pick.slot, c.lx, c.ly);
      } else if (!pick) {
        playSe('appear');
        setShapeMenu({ x: c.lx, y: c.ly });
        g.current = null;
      }
    }, LONG_MS);
  };
  const onMove = (e: React.PointerEvent) => {
    const s = g.current;
    const a = api.current;
    if (!s || !a || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    const t = performance.now(), dt = Math.max(1, t - s.lt);
    const mx = e.clientX - s.lx, my = e.clientY - s.ly;
    s.vx = s.vx * 0.6 + (mx / dt) * 0.4;
    s.vy = s.vy * 0.6 + (my / dt) * 0.4;
    s.lx = e.clientX;
    s.ly = e.clientY;
    s.lt = t;
    if (!s.axis && Math.hypot(dx, dy) > 10) {
      if (s.timer) (clearTimeout(s.timer), (s.timer = null));
      // editing: pressing a work and moving picks it up at once
      if (edit && s.pick && isOwner) {
        s.axis = 'drag';
        startDrag(s.pick.floor, s.pick.slot, e.clientX, e.clientY);
        return;
      }
      s.axis = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
    }
    if (s.axis === 'drag') {
      const d = dragRef.current;
      if (d) setDrag({ ...d, x: e.clientX, y: e.clientY });
    } else if (s.axis === 'h') a.turnBy(-mx / PX_PER_SLOT);
    else if (s.axis === 'v') {
      // the room follows the finger: pulling DOWN brings the floor above into view (client 2026-12-18); pushing UP on floor 1 = out
      if (s.f0 === 0 && dy < 0 && !edit) {
        a.setPull(-dy);
        setPull(-dy);
      } else a.liftBy(my / PX_PER_FLOOR);
    }
  };
  const onUp = (e: React.PointerEvent) => {
    const s = g.current;
    g.current = null;
    const a = api.current;
    if (!s || !a) return;
    if (s.timer) clearTimeout(s.timer);
    const dy = e.clientY - s.y;
    if (s.axis === 'drag') return drop(e.clientX, e.clientY, s.vy);
    if (!s.axis && performance.now() - s.t < LONG_MS) {
      const p = s.pick;
      if (!p) {
        if (edit) stopEdit();
        return;
      }
      const fr = a.front();
      if (fr && fr.floor === p.floor && fr.slot === p.slot && !edit) openCard(p.floor, p.slot);
      else (playSe('tap'), a.turnTo(p.slot));
      return;
    }
    if (s.axis === 'h') {
      a.releaseTurn((-s.vx * 1000) / PX_PER_SLOT);
      playSe('swipe');
    } else if (s.axis === 'v') {
      if (s.f0 === 0 && dy < 0 && !edit) {
        a.setPull(0);
        setPull(0);
        if (-dy > EXIT_PULL_PX) leave();
        return;
      }
      // snapFloor counts finger-up as "next floor up": mirrored, so finger-down = the floor above
      const f = snapFloor(s.f0, -dy, -s.vy, tier);
      if (f !== s.f0) playSe('swipe');
      a.goFloor(f);
    }
  };
  const leave = () => {
    playSe('transition');
    onExit();
  };

  const openCard = (f: number, slot: number) => {
    const w = view.floors[f]?.works[slot];
    const r = api.current?.slotRect(f, slot);
    if (!w) return;
    playSe('appear');
    setCard({ id: w.id, from: r ? { x: r.x + r.w / 2, y: r.y + r.h / 2 } : { x: window.innerWidth / 2, y: window.innerHeight / 2 } });
  };
  const cardWork = card ? state.works.find((w) => w.id === card.id) ?? null : null;

  // ---- owner actions --------------------------------------------------------------------------------------------------------------
  const follow = (next: RoomState, id: string) => {
    const at = floorOfWork(syncRoom(next, PLANET, now), id);
    if (!at) return;
    // after the scene has the new data (a new floor must exist before the camera can go there)
    window.setTimeout(() => {
      const a = api.current;
      if (!a) return;
      const other = at.floor !== a.floor();
      if (other) a.goFloor(at.floor);
      window.setTimeout(() => api.current?.turnTo(at.index), other ? 80 : 0);
    }, 60);
  };
  const pin = (id: string) => {
    const next = togglePin(state, id);
    playSe(next.works.find((x) => x.id === id)?.pinned ? 'confirm' : 'cancel');
    commit(next);
    follow(next, id);
  };
  const recall = async (id: string) => {
    setCard(null);
    const prev = state;
    playSe('swipe');
    await api.current?.recallFx(id);
    commit(recallWork(prev, id));
    setUndo({ prev, key: Date.now() });
  };
  useEffect(() => {
    if (!undo) return;
    const t = window.setTimeout(() => setUndo((u) => (u?.key === undo.key ? null : u)), UNDO_MS);
    return () => window.clearTimeout(t);
  }, [undo]);
  const doUndo = () => {
    if (!undo) return;
    playSe('cancel');
    commit(undo.prev);
    setUndo(null);
  };
  // rename: long-press the floor plate (editing)
  const plateDown = useRef<number | null>(null);
  const onPlateDown = (e: React.PointerEvent) => {
    if (!isOwner || !cur) return;
    e.stopPropagation();
    plateDown.current = window.setTimeout(() => (playSe('appear'), setRenaming(cur.id), setDraft(cur.name)), LONG_MS);
  };
  const onPlateUp = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (plateDown.current) clearTimeout(plateDown.current);
  };
  const applyName = () => {
    if (renaming && cleanName(draft)) (commit(renameFloor(state, renaming, draft)), playSe('confirm'));
    setRenaming(null);
  };

  // the window layout's scrubber (13+ works on a floor): a slim bar, no numbers
  const scrubBar = useRef<HTMLDivElement>(null);
  const scrubAt = (x: number) => {
    const r = scrubBar.current?.getBoundingClientRect();
    if (!r || !cur) return;
    const k = scrubIndex((x - r.left) / r.width, cur.works.length);
    if (k !== scrub) api.current?.turnTo(k);
    setScrub(k);
  };
  const frontIdx = scrub ?? (front && front.floor === floor ? front.slot : 0);

  const fr = frontRect;
  const top = 'max(12px, env(safe-area-inset-top))';
  const bottom = 'max(12px, env(safe-area-inset-bottom))';
  const showPlate = (plateOn || edit || !!renaming) && !card && !!cur;
  const nearMoon = !!drag && Math.hypot(drag.x - moonAt().x, drag.y - moonAt().y) < 58;
  const nearNew = !!drag && atTop && Math.hypot(drag.x - newFloorAt().x, drag.y - newFloorAt().y) < 70;

  return (
    <div
      style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#5d3b1f', touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', fontFamily: FONT }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onContextMenu={(e) => e.preventDefault()}
      data-testid="interior-room"
      data-floor={floor}
      data-floors={view.floors.length}
      data-works={view.total}
      data-front={frontWork?.id ?? ''}
      data-edit={edit ? '1' : '0'}
      data-shape={shape}
    >
      <style>{THUMB_CSS + HAND_CSS + FRAME_CSS + '@keyframes ir-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}@keyframes ir-ring{from{stroke-dashoffset:0}to{stroke-dashoffset:126}}@keyframes ir-bob{0%,100%{transform:translate(-50%,-50%) rotate(-6deg)}50%{transform:translate(-50%,-56%) rotate(4deg)}}'}</style>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />

      {/* the front work: its title on an ink brush plate under the frame, tiny silver dabs round it (no glow) */}
      {fr && frontWork && !card && !drag && (
        <div key={frontWork.id} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          <BrushDabs cx={fr.x + fr.w / 2} cy={fr.y + fr.h / 2} r={Math.max(fr.w, fr.h) * 0.62} n={14} seed={frontWork.id.length * 13 + (front?.slot ?? 0)} />
          {(() => {
            // the kit's cream name plate, hanging over the front frame's lower edge (FRAME_GEO.plate, in ring diameters)
            const D = fr.w, P = FRAME_GEO.plate, th = THEMES.jupiter.plate;
            const n = [...frontWork.title].length;
            const room = D * P.w * 1.1 - (frontWork.pinned ? D * 0.1 : 0);
            const fs = Math.max(10, Math.min(D * 0.09, room / (Math.max(3, n) * 1.05)));
            return (
              <div style={{ position: 'absolute', left: fr.x + D / 2, top: fr.y + D * P.y - 2, translate: '-50% 0', minWidth: D * P.w * 1.25, minHeight: D * P.h + 4, boxSizing: 'border-box', borderRadius: 99, background: `linear-gradient(180deg,${th.bg[0]},${th.bg[1]})`, border: `1.5px solid ${th.border}`, boxShadow: '0 2px 3px rgba(80,50,20,.28), inset 0 1px 0 #fff', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, padding: '2px 14px', color: th.ink, font: `${titleWeight('jupiter')} ${fs}px ${titleFamily('jupiter')}`, whiteSpace: 'nowrap', animation: 'ir-in .3s both' }} data-testid="interior-front-title">
                {frontWork.pinned && <Glyph k="pin" size={Math.round(fs * 1.05)} />}
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{frontWork.title}</span>
              </div>
            );
          })()}
        </div>
      )}

      {view.total === 0 && (
        <div style={{ position: 'absolute', left: 24, right: 24, top: '19%', textAlign: 'center', pointerEvents: 'none', animation: 'ir-in .5s .4s both' }} data-testid="interior-empty">
          <div style={{ display: 'inline-block', padding: '12px 18px', background: PAPER, color: INK, borderRadius: 18, border: `2px solid ${INK}33`, boxShadow: '0 3px 0 #d9c49a', font: `800 15px ${FONT}`, lineHeight: 1.5 }}>{NOTICE.empty}</div>
        </div>
      )}

      {/* top-left: the pouch (Bluena) */}
      <div style={{ position: 'absolute', top, left: 12, pointerEvents: 'none' }}>
        <div data-interior-pouch style={{ width: 44, height: 44, borderRadius: 99, background: PAPER, border: `2px solid ${INK}22`, boxShadow: '0 2px 0 #d9c49a', display: 'grid', placeItems: 'center', position: 'relative' }}>
          <Glyph k="pouch" size={24} />
          {kept > 0 && <span style={{ position: 'absolute', right: -6, bottom: -4, minWidth: 20, height: 20, borderRadius: 99, background: '#f4a98a', color: '#fff', fontSize: 12, fontWeight: 800, display: 'grid', placeItems: 'center', padding: '0 5px', border: `2px solid ${PAPER}` }}>{kept}</span>}
        </div>
      </div>

      {/* the floor's painted name plate: shows for a moment after a floor change (stays while editing; long-press = rename) */}
      <div
        onPointerDown={onPlateDown}
        onPointerUp={onPlateUp}
        onPointerCancel={onPlateUp}
        style={{ position: 'absolute', top, left: '50%', marginLeft: -88, width: 176, height: 46, opacity: showPlate ? 1 : 0, transform: showPlate ? 'none' : 'translateY(-6px)', transition: 'opacity .5s, transform .5s', pointerEvents: showPlate && isOwner && edit ? 'auto' : 'none' }}
        data-testid="interior-plate"
        data-shown={showPlate ? '1' : '0'}
      >
        <Stroke seed={17 + floor} w={176} h={46} fill="#3a2410" opacity={0.85} />
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, color: '#fff4d8', font: `800 17px ${FONT}`, whiteSpace: 'nowrap' }}>
          <span style={{ width: 24, height: 24, borderRadius: 99, background: '#c98a4e', display: 'grid', placeItems: 'center', font: `800 13px ${FONT}` }}>{floor + 1}</span>
          {cur?.name}
        </div>
      </div>

      {/* right edge: a quiet floor indicator (dots, not buttons) */}
      {view.floors.length > 1 && (
        <div style={{ position: 'absolute', right: 9, top: '50%', transform: 'translateY(-50%)', display: 'flex', flexDirection: 'column-reverse', alignItems: 'center', gap: 7, pointerEvents: 'none' }} data-testid="interior-floors">
          {view.floors.map((f, i) => (
            <span key={f.id} style={{ width: i === floor ? 10 : 6, height: i === floor ? 10 : 6, borderRadius: 99, background: i === floor ? '#f2c66a' : `${PAPER}cc`, border: `1.5px solid ${INK}55`, transition: 'all .25s' }} />
          ))}
        </div>
      )}

      {pull > 16 && (
        <div style={{ position: 'absolute', bottom: `calc(${bottom} + 40px)`, left: 0, right: 0, margin: '0 auto', width: 52, height: 52, borderRadius: 99, display: 'grid', placeItems: 'center', background: pull > EXIT_PULL_PX ? '#f7d9a6' : PAPER, border: `2px solid ${INK}33`, transform: `scale(${0.8 + Math.min(1, pull / EXIT_PULL_PX) * 0.3})`, pointerEvents: 'none' }} data-testid="interior-pull">
          <Glyph k="door" size={28} />
        </div>
      )}

      {/* the window layout's scrubber: a slim bar (13+ works on this floor) */}
      {cur && layout.mode === 'window' && !card && !drag && (
        <div onPointerDown={(e) => e.stopPropagation()} style={{ position: 'absolute', left: 70, right: 70, bottom: `calc(${bottom} + 8px)` }} data-testid="interior-scrubber">
          <div
            ref={scrubBar}
            onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); scrubAt(e.clientX); }}
            onPointerMove={(e) => e.buttons && scrubAt(e.clientX)}
            onPointerUp={() => setScrub(null)}
            style={{ position: 'relative', height: 30, touchAction: 'none' }}
          >
            <div style={{ position: 'absolute', left: 0, right: 0, top: 13, height: 4, borderRadius: 99, background: `${PAPER}aa`, pointerEvents: 'none' }} />
            <div style={{ position: 'absolute', top: 7, left: `calc(${(frontIdx / Math.max(1, cur.works.length - 1)) * 100}% - 8px)`, width: 16, height: 16, borderRadius: 99, background: '#f2c66a', border: `2px solid ${INK}88`, transition: scrub == null ? 'left .25s' : 'none', pointerEvents: 'none' }} />
          </div>
        </div>
      )}

      {/* first visit: the hand, and the chevron to the door on floor 1 */}
      {hint && <SwipeHint kind={hint === 'side' ? 'side' : 'updown'} x={window.innerWidth / 2} y={window.innerHeight * (hint === 'side' ? 0.62 : 0.4)} />}
      {!settings.hints && floor === 0 && !card && view.total > 0 && <DownChevron bottom={`calc(${bottom} + 48px)`} up />}

      {/* editing: the check (done), the Moon target and the new-floor target while a work is lifted */}
      {edit && !drag && !renaming && (
        <button aria-label="おわる" onPointerDown={(e) => e.stopPropagation()} onClick={stopEdit} data-testid="interior-edit-done" style={{ position: 'absolute', top, right: 12, width: 44, height: 44, borderRadius: 99, background: '#f7d9a6', border: '2px solid #d9a94b', display: 'grid', placeItems: 'center', padding: 0, animation: 'ir-in .25s both' }}>
          <Glyph k="check" size={24} />
        </button>
      )}
      {drag && (
        <>
          <div style={{ position: 'absolute', left: moonAt().x - 28, top: moonAt().y - 28, width: 56, height: 56, borderRadius: 99, background: nearMoon ? '#f4e3a6' : PAPER, border: `2px solid ${nearMoon ? '#d9a94b' : `${INK}33`}`, display: 'grid', placeItems: 'center', transform: nearMoon ? 'scale(1.18)' : 'none', transition: 'transform .15s', pointerEvents: 'none', animation: 'ir-in .2s both' }} data-testid="interior-moon-target">
            <Glyph k="moon" size={30} />
          </div>
          {atTop && (
            <div style={{ position: 'absolute', left: newFloorAt().x - 60, top: newFloorAt().y - 34, width: 120, height: 68, borderRadius: 18, border: `3px dashed ${nearNew ? '#d9a94b' : `${PAPER}cc`}`, background: nearNew ? '#f7d9a6aa' : '#fff6de33', display: 'grid', placeItems: 'center', pointerEvents: 'none', animation: 'ir-in .2s both' }} data-testid="interior-newfloor-target">
              <Glyph k="plus" size={30} />
            </div>
          )}
          {/* the lifted work rides on the finger: the kit frame (a padlock while it hovers the Moon: it would become private) */}
          <div style={{ position: 'absolute', left: drag.x - frameBox(84).w / 2, top: drag.y - 30 - 84 * FRAME_GEO.ring.cy, transform: 'rotate(-6deg)', filter: 'drop-shadow(0 10px 10px rgba(50,28,10,.35))', pointerEvents: 'none' }} data-testid="interior-drag">
            <WingedContainer d={84} src={drag.img} theme="jupiter" shape={shape} small locked={nearMoon} speed={0.35} />
          </div>
        </>
      )}

      {/* rename (long-press the plate while editing): a short field and preset chips */}
      {renaming && (
        <div onPointerDown={(e) => e.stopPropagation()} style={{ position: 'absolute', left: 12, right: 12, top: 'calc(max(12px, env(safe-area-inset-top)) + 54px)', padding: 10, borderRadius: 20, background: PAPER, border: `2px solid ${INK}33`, boxShadow: '0 3px 0 #d9c49a', animation: 'ir-in .25s both' }} data-testid="interior-rename">
          <div style={{ display: 'flex', gap: 8 }}>
            <input autoFocus value={draft} maxLength={NAME_MAX} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && applyName()} data-testid="floor-name-input" style={{ flex: 1, minWidth: 0, height: 44, borderRadius: 14, border: `2px solid ${INK}33`, background: '#fffdf6', color: INK, font: `800 16px ${FONT}`, padding: '0 12px' }} />
            <button aria-label="OK" onClick={applyName} data-testid="floor-name-ok" style={{ width: 44, height: 44, borderRadius: 99, background: '#f7d9a6', border: '2px solid #d9a94b', display: 'grid', placeItems: 'center', padding: 0 }}><Glyph k="check" size={22} /></button>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
            {FLOOR_PRESETS.map((p) => (
              <button key={p} onClick={() => setDraft(p)} style={{ height: 32, padding: '0 10px', borderRadius: 99, border: `2px solid ${draft === p ? '#d9a94b' : `${INK}22`}`, background: draft === p ? '#f7d9a6' : PAPER, color: INK, font: `700 13px ${FONT}` }}>{p}</button>
            ))}
          </div>
        </div>
      )}

      {/* long-press the room: round / square works (icons only) */}
      {shapeMenu && (
        <div onPointerDown={(e) => e.stopPropagation()} style={{ position: 'absolute', left: Math.min(window.innerWidth - 130, Math.max(10, shapeMenu.x - 60)), top: Math.max(70, shapeMenu.y - 76), display: 'flex', gap: 12, padding: 8, borderRadius: 99, background: `${PAPER}f0`, border: `2px solid ${INK}33`, boxShadow: '0 3px 0 #d9c49a', animation: 'ir-in .2s both' }} data-testid="interior-shape-menu">
          {(['round', 'square'] as const).map((k) => (
            <button key={k} aria-label={k === 'round' ? 'まる' : 'しかく'} onClick={() => (setShape(k), setShapeMenu(null))} data-testid={`shape-${k}`} style={{ width: 48, height: 48, borderRadius: 99, background: shape === k ? '#f7d9a6' : PAPER, border: `2px solid ${shape === k ? '#d9a94b' : `${INK}22`}`, display: 'grid', placeItems: 'center', padding: 0 }}>
              <Glyph k={k === 'round' ? 'circle' : 'square'} size={26} />
            </button>
          ))}
        </div>
      )}

      {/* recall undo: an icon with a running ring */}
      {undo && (
        <button key={undo.key} aria-label="もどす" onPointerDown={(e) => e.stopPropagation()} onClick={doUndo} data-testid="interior-undo" style={{ position: 'absolute', left: 0, right: 0, margin: '0 auto', bottom: `calc(${bottom} + 46px)`, width: 52, height: 52, borderRadius: 99, background: PAPER, border: `2px solid ${INK}33`, boxShadow: '0 3px 0 #d9c49a', display: 'grid', placeItems: 'center', padding: 0, animation: 'ir-in .25s both' }}>
          <Glyph k="undo" size={26} />
          <svg width="52" height="52" viewBox="0 0 52 52" style={{ position: 'absolute', inset: -2, transform: 'rotate(-90deg)' }} aria-hidden>
            <circle cx="26" cy="26" r="20" fill="none" stroke="#d9a94b" strokeWidth="3" strokeDasharray="126" style={{ animation: `ir-ring ${UNDO_MS}ms linear both` }} />
          </svg>
        </button>
      )}

      {toast && <div style={{ position: 'absolute', top: '14%', left: 0, right: 0, margin: '0 auto', width: 'fit-content', maxWidth: 'calc(100% - 24px)', padding: '9px 16px', borderRadius: 99, background: PAPER, border: `2px solid ${INK}33`, boxShadow: '0 2px 0 #d9c49a', color: INK, font: `800 14px ${FONT}`, whiteSpace: 'nowrap', pointerEvents: 'none', animation: 'ir-in .25s both' }} data-testid="interior-toast">{toast}</div>}
      {debug && <div style={{ position: 'absolute', left: 10, right: 60, bottom: `calc(${bottom} + 40px)`, padding: '4px 8px', borderRadius: 8, background: `${PAPER}e6`, color: INK, font: `600 11px ${FONT}`, pointerEvents: 'none' }} data-testid="interior-stats">{stats}</div>}

      {card && cardWork && (
        <InteriorCard
          key={card.id}
          work={cardWork}
          from={card.from}
          owner={isOwner}
          shape={shape}
          author={isOwner ? 'わたし' : OWNER_NAMES[owner]}
          onClose={() => setCard(null)}
          onKeep={(id) => (keepToInbox(id, Date.now()), setKept((k) => k + 1))}
          onPin={pin}
          onRecall={(id) => void recall(id)}
        />
      )}
    </div>
  );
}
