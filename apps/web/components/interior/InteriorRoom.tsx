'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playSe } from '@/lib/brushui/sound';
import { NOTICE, canMove, deleteFloor, floorOfWork, moveFloor, moveToFloor, moveWork, movingIn, recallWork, renameFloor, roomView, stageFor, syncRoom, togglePin, type RoomState } from '@/lib/interior/model';
import { EXIT_PULL_PX, layoutFor, scrubIndex, snapFloor } from '@/lib/interior/ring';
import { OWNER_NAMES, type MockOwner } from '@/lib/interior/mock';
import { keepToInbox, lastSeen, loadRoom, markSeen, resetRoom, saveRoom, unkeep } from '@/lib/interior/store';
import { BrushDabs, THUMB_CSS } from '@/components/meadow/cutin/ThumbRing';
import { createRoomScene, type RoomApi, type Rect } from './roomScene';
import { InteriorCard } from './InteriorCard';
import { FloorSheet } from './FloorSheet';
import { BrushChip, FONT, Glyph, INK, PAPER, Stroke } from './ui';

/**
 * Inside My Tree: the owner's exhibition room, phase 1 (design/spec/mytree-interior.md "as built").
 * Floors are the owner's FOLDERS (any count per floor, max 8 floors, max 88 works in all): floor 1 is the entry. A horizontal swipe turns
 * the floor's carousel (a ring up to 12 works, a cover-flow window with a scrubber beyond); a vertical swipe changes floor (page snap);
 * tap the front work = the big round card (visitor: keep to Bluena; owner: pin / 月へもどす); swipe down on floor 1 = out by the door.
 * Owner edit mode: move front / back, pin, move to another floor (or a new one), 月へもどす, and the floor sheet (rename, reorder, delete).
 * Moving in: works that passed 88 h since the last visit arrive on 'ついたばかり' and fly in through the window (max 3).
 * Lab: ?visit=friend1|friend2 (visitor), ?works=0 (empty nook), ?movein=replay, ?interior=reset (fresh mock), ?debug=1 (draw calls).
 */
const PLANET = 'jupiter';
const PX_PER_SLOT = 105;
const PX_PER_FLOOR = 300;
const UNDO_MS = 4000;

type Undo = { prev: RoomState; label: string; key: number };

export function InteriorRoom({ visitKey, member = 'p2', onExit }: { visitKey?: string | null; member?: string; onExit: () => void }) {
  const q = useMemo(() => new URLSearchParams(window.location.search), []);
  const owner: MockOwner = visitKey === 'friend1' || visitKey === 'friend2' ? visitKey : q.get('works') === '0' ? 'empty' : 'me';
  const isOwner = owner === 'me' || owner === 'empty';
  const now = useMemo(() => Date.now(), []);
  const [state, setState] = useState<RoomState>(() => {
    if (q.get('interior') === 'reset') resetRoom();
    return syncRoom(loadRoom(owner, now), PLANET, now);
  });
  const view = useMemo(() => roomView(state, PLANET, now), [state, now]);
  const tier = Math.max(1, view.floors.length);
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<RoomApi | null>(null);
  const [front, setFront] = useState<{ floor: number; slot: number } | null>(null);
  const [floor, setFloor] = useState(0);
  const [frontRect, setFrontRect] = useState<Rect | null>(null);
  const [card, setCard] = useState<{ id: string; from: { x: number; y: number } } | null>(null);
  const [edit, setEdit] = useState(false);
  const [sheet, setSheet] = useState<null | 'list' | 'pick'>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [toast, setToast] = useState('');
  const [pull, setPull] = useState(0);
  const [kept, setKept] = useState(0);
  const [stats, setStats] = useState('');
  const [scrub, setScrub] = useState<number | null>(null);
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

  // the scene (one WebGL context; the meadow is closed while we are here)
  // moving in: read once per visit (pure: the last visit is marked in the effect, so StrictMode's double effects cannot lose it)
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
    const a = createRoomScene(host.current!, { member, onFront: setFront, onFloor: setFloor });
    api.current = a;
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
    a.setWorks(view.floors.map((f) => ({ name: f.name, items: f.works.map((w) => ({ id: w.id, image: w.image })) })), { hide: e?.ids ?? [], stage: Math.max(1, stageFor(view.total)) });
    // the first visit after works moved in: start on their floor, facing them, and play the flights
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

  const cur = view.floors[floor];
  const frontWork = front && view.floors[front.floor] ? view.floors[front.floor].works[front.slot] ?? null : null;
  const layout = layoutFor(cur?.works.length ?? 0);

  // ---- gestures: horizontal = turn, vertical = floors (page snap), down on floor 1 = out; tap = open / turn to ----------------------
  const g = useRef<{ x: number; y: number; t: number; id: number; axis: '' | 'h' | 'v'; lx: number; ly: number; lt: number; vx: number; vy: number; f0: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (card || sheet) return;
    g.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, axis: '', lx: e.clientX, ly: e.clientY, lt: performance.now(), vx: 0, vy: 0, f0: api.current?.floor() ?? 0 };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const s = g.current;
    const a = api.current;
    if (!s || !a || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.axis && Math.hypot(dx, dy) > 10) s.axis = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
    const t = performance.now(), dt = Math.max(1, t - s.lt);
    const mx = e.clientX - s.lx, my = e.clientY - s.ly;
    s.vx = s.vx * 0.6 + (mx / dt) * 0.4;
    s.vy = s.vy * 0.6 + (my / dt) * 0.4;
    s.lx = e.clientX;
    s.ly = e.clientY;
    s.lt = t;
    if (s.axis === 'h') a.turnBy(-mx / PX_PER_SLOT);
    else if (s.axis === 'v') {
      if (s.f0 === 0 && dy > 0) {
        a.setPull(dy);
        setPull(dy);
      } else a.liftBy(-my / PX_PER_FLOOR);
    }
  };
  const onUp = (e: React.PointerEvent) => {
    const s = g.current;
    g.current = null;
    const a = api.current;
    if (!s || !a) return;
    const dy = e.clientY - s.y;
    if (!s.axis && performance.now() - s.t < 350) {
      const p = a.pick(e.clientX, e.clientY);
      if (!p) return;
      const fr = a.front();
      if (fr && fr.floor === p.floor && fr.slot === p.slot) openCard(p.floor, p.slot);
      else (playSe('tap'), a.turnTo(p.slot));
      return;
    }
    if (s.axis === 'h') {
      a.releaseTurn((-s.vx * 1000) / PX_PER_SLOT);
      playSe('swipe');
    } else if (s.axis === 'v') {
      if (s.f0 === 0 && dy > 0) {
        a.setPull(0);
        setPull(0);
        if (dy > EXIT_PULL_PX) leave();
        return;
      }
      const f = snapFloor(s.f0, dy, s.vy, tier);
      if (f !== s.f0) playSe('swipe');
      a.goFloor(f);
    }
  };
  const leave = () => {
    playSe('transition');
    onExit();
  };
  const goFloor = (f: number) => {
    playSe('tap');
    api.current?.goFloor(f);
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
  /** after a change, keep the work in front (its new floor and place) */
  const follow = (next: RoomState, id: string) => {
    const at = floorOfWork(syncRoom(next, PLANET, now), id);
    const a = api.current;
    if (!at || !a) return;
    const other = at.floor !== a.floor();
    if (other) a.goFloor(at.floor);
    window.setTimeout(() => api.current?.turnTo(at.index), other ? 80 : 30);
  };
  const pin = (id: string) => {
    const next = togglePin(state, id);
    const p = next.works.find((x) => x.id === id)?.pinned;
    playSe(p ? 'confirm' : 'cancel');
    commit(next);
    follow(next, id);
    flash(p ? 'ピンでとめたよ（この階の先頭）' : 'ピンをはずしたよ');
  };
  const move = (id: string, dir: -1 | 1) => {
    if (!canMove(state, id, dir)) return;
    playSe('tap');
    const next = moveWork(state, id, dir);
    commit(next);
    follow(next, id);
  };
  const toFloor = (target: string | 'new', name?: string) => {
    if (!frontWork) return;
    const r = moveToFloor(state, frontWork.id, target, name);
    setSheet(null);
    if (!r.ok) return flash(r.reason === 'max-floors' ? NOTICE.maxFloors : 'うごかせなかったよ');
    playSe('confirm');
    const prev = state;
    commit(r.state);
    follow(r.state, frontWork.id);
    const f = syncRoom(r.state, PLANET, now).floors.find((x) => x.id === r.floorId);
    setUndo({ prev, label: `「${f?.name ?? ''}」へうつしたよ`, key: Date.now() });
  };
  const recall = async (id: string) => {
    setCard(null);
    const prev = state;
    playSe('swipe');
    await api.current?.recallFx(id);
    commit(recallWork(prev, id));
    setUndo({ prev, label: NOTICE.recalled, key: Date.now() });
  };
  const delFloor = (id: string) => {
    const prev = state;
    const name = state.floors.find((f) => f.id === id)?.name ?? '';
    commit(deleteFloor(state, id));
    setUndo({ prev, label: `「${name}」をなくしたよ`, key: Date.now() });
    playSe('swipe');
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

  // the window layout's scrubber (13+ works on a floor)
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
  const whose = isOwner ? 'マイツリー' : `${OWNER_NAMES[owner]}のツリー`;

  return (
    <div
      style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#5d3b1f', touchAction: 'none', userSelect: 'none', fontFamily: FONT }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      data-testid="interior-room"
      data-floor={floor}
      data-floors={view.floors.length}
      data-works={view.total}
      data-front={frontWork?.id ?? ''}
    >
      <style>{THUMB_CSS + '@keyframes ir-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}@keyframes ir-bar{from{transform:scaleX(1)}to{transform:scaleX(0)}}'}</style>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />

      {/* the front work: its title on an ink brush plate under the frame, tiny silver dabs round it (no glow) */}
      {fr && frontWork && !card && (
        <div key={frontWork.id} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          <BrushDabs cx={fr.x + fr.w / 2} cy={fr.y + fr.h / 2} r={Math.max(fr.w, fr.h) * 0.62} n={14} seed={frontWork.id.length * 13 + (front?.slot ?? 0)} />
          <div style={{ position: 'absolute', left: fr.x + fr.w / 2 - 90, top: fr.y + fr.h + 6, width: 180, height: 40, animation: 'ir-in .3s both' }} data-testid="interior-front-title">
            <Stroke seed={frontWork.title.length * 7 + 3} w={196} h={40} x={-8} fill="#3a2410" opacity={0.9} />
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, color: '#fff4d8', font: `800 16px ${FONT}`, whiteSpace: 'nowrap' }}>
              {frontWork.pinned && <span style={{ display: 'inline-grid', placeItems: 'center', width: 20, height: 20, borderRadius: 99, background: PAPER }}><Glyph k="pin" size={15} /></span>}
              {frontWork.title}
            </div>
          </div>
        </div>
      )}

      {view.total === 0 && (
        <div style={{ position: 'absolute', left: 24, right: 24, top: '19%', textAlign: 'center', pointerEvents: 'none', animation: 'ir-in .5s .4s both' }} data-testid="interior-empty">
          <div style={{ display: 'inline-block', padding: '12px 18px', background: PAPER, color: INK, borderRadius: 18, border: `2px solid ${INK}33`, boxShadow: '0 3px 0 #d9c49a', font: `800 15px ${FONT}`, lineHeight: 1.5 }}>
            {NOTICE.empty}
            <div style={{ font: `600 12px ${FONT}`, opacity: 0.8 }}>いまは まどの外を とんでいるよ</div>
          </div>
        </div>
      )}

      {/* top-left: the pouch (Bluena); top-centre: whose room, the floor's number and name */}
      <div style={{ position: 'absolute', top, left: 12, pointerEvents: 'none' }}>
        <div data-interior-pouch style={{ width: 44, height: 44, borderRadius: 99, background: PAPER, border: `2px solid ${INK}22`, boxShadow: '0 2px 0 #d9c49a', display: 'grid', placeItems: 'center', position: 'relative' }}>
          <Glyph k="pouch" size={24} />
          <span style={{ position: 'absolute', right: -6, bottom: -4, minWidth: 20, height: 20, borderRadius: 99, background: '#f4a98a', color: '#fff', fontSize: 12, fontWeight: 800, display: 'grid', placeItems: 'center', padding: '0 5px', border: `2px solid ${PAPER}` }}>{kept}</span>
        </div>
      </div>
      <div style={{ position: 'absolute', top, left: '50%', transform: 'translateX(-50%)', width: 200, height: 48, pointerEvents: 'none' }}>
        <Stroke seed={17} w={200} h={48} fill="#3a2410" opacity={0.82} />
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#fff4d8', textAlign: 'center', lineHeight: 1.15 }} data-testid="interior-title">
          <div>
            <div style={{ font: `700 11px ${FONT}`, opacity: 0.85 }}>{whose} ・ {floor + 1}かい</div>
            <div style={{ font: `800 16px ${FONT}` }}>{cur?.name ?? 'ちいさなへや'}</div>
          </div>
        </div>
      </div>
      {isOwner && (
        <button aria-label="月の部屋" onPointerDown={(e) => e.stopPropagation()} onClick={() => flash('月の部屋は じゅんびちゅう')} data-testid="interior-moon" style={{ position: 'absolute', top, right: 12, width: 44, height: 44, borderRadius: 99, background: PAPER, border: `2px solid ${INK}22`, boxShadow: '0 2px 0 #d9c49a', display: 'grid', placeItems: 'center', padding: 0 }}>
          <Glyph k="moon" size={24} />
        </button>
      )}

      {/* right edge: the floor ladder (one rung per floor, floor 1 at the bottom; tap = go there) */}
      {view.floors.length > 1 && (
        <div style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', display: 'flex', flexDirection: 'column-reverse', alignItems: 'center', gap: 6, padding: '8px 5px', borderRadius: 999, background: `${PAPER}d9`, border: `2px solid ${INK}22` }} onPointerDown={(e) => e.stopPropagation()} data-testid="interior-floors">
          {view.floors.map((f, i) => (
            <button key={f.id} aria-label={`${i + 1}かい ${f.name}`} onClick={() => goFloor(i)} style={{ width: 28, height: 28, borderRadius: 99, border: '2px solid #d9a94b', background: i === floor ? '#f2c66a' : PAPER, color: INK, font: `800 12px ${FONT}`, padding: 0, display: 'grid', placeItems: 'center' }}>
              {i + 1}
            </button>
          ))}
        </div>
      )}

      {pull > 16 && (
        <div style={{ position: 'absolute', top: 'calc(max(12px, env(safe-area-inset-top)) + 60px)', left: '50%', transform: 'translateX(-50%)', display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 99, background: pull > EXIT_PULL_PX ? '#f7d9a6' : PAPER, border: `2px solid ${INK}33`, color: INK, font: `800 13px ${FONT}`, pointerEvents: 'none', whiteSpace: 'nowrap' }} data-testid="interior-pull">
          <Glyph k="door" size={18} />
          {pull > EXIT_PULL_PX ? 'はなすと そとへ' : 'したへひっぱると そとへ'}
        </div>
      )}

      {/* the window layout's scrubber: a slim bar with the position (13+ works on this floor) */}
      {cur && layout.mode === 'window' && !card && (
        <div style={{ position: 'absolute', left: 64, right: 64, bottom: `calc(${bottom} + 60px)`, display: 'flex', alignItems: 'center', gap: 8 }} onPointerDown={(e) => e.stopPropagation()} data-testid="interior-scrubber">
          <div
            ref={scrubBar}
            onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); scrubAt(e.clientX); }}
            onPointerMove={(e) => e.buttons && scrubAt(e.clientX)}
            onPointerUp={() => setScrub(null)}
            style={{ position: 'relative', flex: 1, height: 30, touchAction: 'none' }}
          >
            <div style={{ position: 'absolute', left: 0, right: 0, top: 13, height: 5, borderRadius: 99, background: `${PAPER}cc`, border: `1px solid ${INK}33`, pointerEvents: 'none' }} />
            <div style={{ position: 'absolute', top: 6, left: `calc(${(frontIdx / Math.max(1, cur.works.length - 1)) * 100}% - 9px)`, width: 18, height: 18, borderRadius: 99, background: '#f2c66a', border: `2px solid ${INK}88`, transition: scrub == null ? 'left .25s' : 'none', pointerEvents: 'none' }} />
          </div>
          <span style={{ minWidth: 52, padding: '3px 8px', borderRadius: 99, background: PAPER, color: INK, font: `800 12px ${FONT}`, textAlign: 'center', border: `2px solid ${INK}22` }}>{frontIdx + 1} / {cur.works.length}</span>
        </div>
      )}

      {/* owner edit row (acts on the front work) */}
      {isOwner && edit && frontWork && !card && (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: `calc(${bottom} + ${layout.mode === 'window' ? 98 : 62}px)`, display: 'flex', justifyContent: 'center', gap: 6, flexWrap: 'wrap', padding: '0 8px', animation: 'ir-in .25s both' }} data-testid="interior-edit">
          <BrushChip onClick={() => move(frontWork.id, -1)} disabled={!canMove(state, frontWork.id, -1)} testid="edit-left"><Glyph k="left" />まえへ</BrushChip>
          <BrushChip onClick={() => pin(frontWork.id)} active={frontWork.pinned} testid="edit-pin"><Glyph k="pin" />{frontWork.pinned ? 'はずす' : 'ピン'}</BrushChip>
          <BrushChip onClick={() => move(frontWork.id, 1)} disabled={!canMove(state, frontWork.id, 1)} testid="edit-right">うしろへ<Glyph k="right" /></BrushChip>
          <BrushChip onClick={() => (playSe('tap'), setSheet('pick'))} testid="edit-floor"><Glyph k="up" />べつの階へ</BrushChip>
          <BrushChip onClick={() => void recall(frontWork.id)} testid="edit-recall"><Glyph k="moon" />月へもどす</BrushChip>
        </div>
      )}

      {/* bottom bar: the door (left), the floors (folders), edit (owner) / from the start (visitor) */}
      <div style={{ position: 'absolute', left: 10, right: 10, bottom, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <BrushChip onClick={leave} testid="interior-door" big><Glyph k="door" />とびら</BrushChip>
        <BrushChip onClick={() => (playSe('tap'), setSheet('list'))} testid="interior-floor-list" big><Glyph k="newest" />階</BrushChip>
        {isOwner ? (
          <BrushChip onClick={() => (playSe('tap'), setEdit((v) => !v))} active={edit} testid="interior-edit-toggle" big>{edit ? <><Glyph k="check" />おわる</> : <><Glyph k="edit" />ならべかえ</>}</BrushChip>
        ) : (
          <BrushChip onClick={() => (playSe('tap'), api.current?.goFloor(0), window.setTimeout(() => api.current?.turnTo(0), 80))} testid="interior-newest" big>はじめから</BrushChip>
        )}
      </div>

      {undo && (
        <div key={undo.key} style={{ position: 'absolute', left: 0, right: 0, margin: '0 auto', width: 'fit-content', bottom: `calc(${bottom} + 150px)`, display: 'flex', alignItems: 'center', gap: 10, padding: '6px 6px 6px 16px', borderRadius: 99, background: PAPER, border: `2px solid ${INK}33`, boxShadow: '0 3px 0 #d9c49a', color: INK, font: `800 14px ${FONT}`, whiteSpace: 'nowrap', animation: 'ir-in .25s both', overflow: 'hidden', maxWidth: 'calc(100% - 20px)' }} onPointerDown={(e) => e.stopPropagation()} data-testid="interior-undo">
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{undo.label}</span>
          <BrushChip onClick={doUndo} testid="interior-undo-btn">もどす</BrushChip>
          <span style={{ position: 'absolute', left: 14, right: 14, bottom: 3, height: 3, borderRadius: 2, background: '#d9a94b', transformOrigin: 'left', animation: `ir-bar ${UNDO_MS}ms linear both` }} />
        </div>
      )}

      {toast && <div style={{ position: 'absolute', top: '14%', left: 0, right: 0, margin: '0 auto', width: 'fit-content', maxWidth: 'calc(100% - 24px)', padding: '9px 16px', borderRadius: 99, background: PAPER, border: `2px solid ${INK}33`, boxShadow: '0 2px 0 #d9c49a', color: INK, font: `800 14px ${FONT}`, whiteSpace: 'nowrap', pointerEvents: 'none', animation: 'ir-in .25s both' }} data-testid="interior-toast">{toast}</div>}
      {debug && <div style={{ position: 'absolute', left: 10, right: 60, top: 'calc(max(12px, env(safe-area-inset-top)) + 54px)', padding: '4px 8px', borderRadius: 8, background: `${PAPER}e6`, color: INK, font: `600 11px ${FONT}`, pointerEvents: 'none' }} data-testid="interior-stats">{stats}</div>}

      {sheet && (
        <FloorSheet
          mode={sheet}
          floors={view.floors}
          current={floor}
          owner={isOwner && (edit || sheet === 'pick')}
          onClose={() => setSheet(null)}
          onJump={(f) => (setSheet(null), goFloor(f))}
          onRename={(id, n) => (commit(renameFloor(state, id, n)), playSe('confirm'))}
          onMove={(id, d) => {
            const i = state.floors.findIndex((f) => f.id === id);
            commit(moveFloor(state, id, d));
            playSe('tap');
            if (i === floor) api.current?.goFloor(i + d);
          }}
          onDelete={delFloor}
          onPick={toFloor}
        />
      )}
      {card && cardWork && (
        <InteriorCard
          key={card.id}
          work={cardWork}
          from={card.from}
          owner={isOwner}
          author={isOwner ? 'わたしの作品' : OWNER_NAMES[owner]}
          onClose={() => setCard(null)}
          onKeep={(id) => (keepToInbox(id, Date.now()), setKept((k) => k + 1))}
          onUnkeep={(id) => (unkeep(id), setKept((k) => Math.max(0, k - 1)))}
          onPin={pin}
          onRecall={(id) => void recall(id)}
        />
      )}
    </div>
  );
}
