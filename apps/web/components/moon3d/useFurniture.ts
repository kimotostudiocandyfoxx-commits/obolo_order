'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FURN_TEXT, canFly, errText, furnitureById, furnitureOfKind, pickerItems, statesOf, type FurnitureDef, type FurnitureState } from '@/lib/moon3d/furniture';
import { launch, launchIdle, type LaunchEffect, type LaunchEvent, type LaunchState } from '@/lib/moon3d/furnitureLaunch';
import type { FurnitureSource, LaunchItem } from '@/lib/moon3d/furnitureSource';
import { postWork } from '@/lib/works/post';
import type { Phase } from '@/lib/moon3d/stateMachine';
import { browserKv, canPlace, loadLayout, rotate as rotateLayout, saveLayout, swapVariant, type FurnLayout } from '@/lib/moon3d/furnitureLayout';
import type { MoonWorld } from './moonWorld';

/**
 * The page side of the furniture (design/spec/moon-core/FURNITURE-LAUNCH.md): the picker's state, the launch sequence (lib/moon3d/furnitureLaunch.ts) wired to the world (the hero's walk, the hover, the fly-away) and
 * to the core call (lib/works/post.ts), and the one minimal line shown at the end ("とんでいった" / the error / the quiet line of a sleeping piece).
 *   open(id)            a tap on a piece: an awake one opens its picker (own, unposted works of its kind); a sleeping one shows its quiet line
 *   start(item)         the launch: from the picker, or from a Bluena item's "とばす" (any phase: a seated member is stood up first, the launch starts when the plaza is back)
 */
export type Line = { text: string; tone: 'ok' | 'quiet' | 'error' } | null;
export type FurnitureApi = {
  picker: { furniture: FurnitureDef; items: LaunchItem[]; loading: boolean } | null;
  line: Line;
  phase: LaunchState['phase'];
  busy: boolean;
  /** the edit mode ("かざる"): a tap on a piece opens its edit sheet (turn / swap design) instead of the launch picker */
  edit: boolean;
  setEdit: (v: boolean) => void;
  layout: FurnLayout;
  sheet: FurnitureDef | null;
  rotate: (planet: string, steps: number) => void;
  swap: (planet: string, variant: number) => void;
  /** a try to put a piece on a spot: only its own planet's spot is accepted; anything else shows the guide line and changes nothing */
  tryPlace: (planet: string, spot: string) => boolean;
  open: (id: string) => void;
  close: () => void;
  start: (item: LaunchItem) => void;
};
const LINE_MS = { ok: 2200, error: 2800, quiet: 2200 } as const;

export function useFurniture(o: { world: () => MoonWorld | null; phase: Phase; source: FurnitureSource; states?: Record<string, FurnitureState>; enabled: boolean; startEdit?: boolean }): FurnitureApi {
  const [picker, setPicker] = useState<FurnitureApi['picker']>(null);
  const [line, setLine] = useState<Line>(null);
  const [lp, setLp] = useState<LaunchState['phase']>('idle');
  const [edit, setEditState] = useState(!!o.startEdit);
  const editRef = useRef(edit); editRef.current = edit;
  const [layout, setLayoutState] = useState<FurnLayout>(() => loadLayout(browserKv()));
  const layoutRef = useRef(layout); layoutRef.current = layout;
  const [sheet, setSheet] = useState<FurnitureDef | null>(null);
  const st = useRef<LaunchState>(launchIdle);
  const states = o.states ?? statesOf();
  const statesRef = useRef(states); statesRef.current = states;
  const pending = useRef<{ item: LaunchItem } | null>(null);
  const timer = useRef<number | null>(null);
  const phaseRef = useRef(o.phase); phaseRef.current = o.phase;
  const showLine = useCallback((l: Line, ms: number) => {
    setLine(l);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = l ? window.setTimeout(() => { setLine(null); timer.current = null; }, ms) : null;
  }, []);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

  const send = useCallback((e: LaunchEvent) => {
    const r = launch(st.current, e);
    st.current = r.state; setLp(r.state.phase);
    runEffect(r.effect);
    if (r.state.phase === 'done') showLine({ text: FURN_TEXT.done, tone: 'ok' }, LINE_MS.ok);
    if (r.state.phase === 'error') { o.world()?.furniture?.hover(null); showLine({ text: errText(r.state.err ?? 'OTHER'), tone: 'error' }, LINE_MS.error); window.setTimeout(() => { if (st.current.phase === 'error') { st.current = launch(st.current, { t: 'dismiss' }).state; setLp(st.current.phase); } }, LINE_MS.error); }
    if (r.state.phase === 'done') window.setTimeout(() => { if (st.current.phase === 'done') { st.current = launch(st.current, { t: 'dismiss' }).state; setLp(st.current.phase); } }, 400);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showLine]);
  const sendRef = useRef(send); sendRef.current = send;

  function runEffect(ef: LaunchEffect) {
    const w = o.world()?.furniture;
    if (ef.type === 'walk') {
      const ok = w?.goTo(ef.furniture, { done: () => sendRef.current({ t: 'arrived' }), cancel: () => sendRef.current({ t: 'cancel' }) });
      if (!ok) { st.current = { ...st.current, phase: 'idle' }; setLp('idle'); showLine({ text: errText('OTHER'), tone: 'error' }, LINE_MS.error); }
    } else if (ef.type === 'post') {
      const it = st.current.item;
      w?.hover(st.current.furniture, { kind: it?.kind ?? 'art' });
      void postWork(ef.id).then((r) => sendRef.current(r.ok ? { t: 'post', ok: true } : { t: 'post', ok: false, code: r.code }));
    } else if (ef.type === 'fly') {
      if (w) w.fly(ef.furniture, { kind: ef.item.kind }, () => sendRef.current({ t: 'flown' })); else sendRef.current({ t: 'flown' });
    }
  }

  const begin = useCallback((item: LaunchItem) => {
    const c = canFly(item, statesRef.current), fid = c.ok ? c.furniture.id : furnitureOfKind(item.kind)?.id ?? 'none';
    sendRef.current({ t: 'start', furniture: fid, item, online: typeof navigator === 'undefined' ? true : navigator.onLine, states: statesRef.current });
  }, []);
  const start = useCallback((item: LaunchItem) => {
    setPicker(null);
    const w = o.world();
    if (!o.enabled || !w) return;
    if (phaseRef.current === 'plaza') { begin(item); return; }
    // seated / loading the dome: stand up first, the launch starts when the plaza is back
    pending.current = { item };
    w.stand();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [begin, o.enabled]);
  useEffect(() => {
    if (o.phase === 'plaza' && pending.current) { const p = pending.current; pending.current = null; begin(p.item); }
  }, [o.phase, begin]);

  const applyLayout = useCallback((l: FurnLayout) => {
    if (l === layoutRef.current) return;
    layoutRef.current = l; setLayoutState(l); saveLayout(browserKv(), l);
    o.world()?.furniture?.setLayout(l);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const rotate = useCallback((planet: string, steps: number) => applyLayout(rotateLayout(layoutRef.current, planet, steps)), [applyLayout]);
  const swap = useCallback((planet: string, variant: number) => applyLayout(swapVariant(layoutRef.current, planet, variant)), [applyLayout]);
  const tryPlace = useCallback((planet: string, spot: string) => {
    const c = canPlace(planet, spot);
    if (!c.ok) showLine({ text: FURN_TEXT.wrongSpot, tone: 'error' }, LINE_MS.error);
    return c.ok;
  }, [showLine]);
  const setEdit = useCallback((v: boolean) => { setEditState(v); if (!v) setSheet(null); else setPicker(null); }, []);
  // the world is built after the first render: give it the stored layout once it exists
  useEffect(() => { const t = window.setInterval(() => { const w = o.world()?.furniture; if (w) { w.setLayout(layoutRef.current); window.clearInterval(t); } }, 300); return () => window.clearInterval(t); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (o.phase !== 'plaza') { setSheet(null); } }, [o.phase]);

  const open = useCallback((id: string) => {
    const f = furnitureById(id);
    if (!f || !o.enabled || st.current.phase === 'walking' || st.current.phase === 'posting' || st.current.phase === 'flying') return;
    if (editRef.current) { setPicker(null); setLine(null); setSheet(f); return; }
    if (statesRef.current[id] !== 'active') { setPicker(null); showLine({ text: FURN_TEXT.sleeping, tone: 'quiet' }, LINE_MS.quiet); return; }
    setLine(null);
    setPicker({ furniture: f, items: [], loading: true });
    void o.source.list().then((all) => setPicker((p) => (p && p.furniture.id === id ? { furniture: f, items: pickerItems(f, all, statesRef.current), loading: false } : p)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o.enabled, o.source, showLine]);
  const close = useCallback(() => { setPicker(null); setSheet(null); }, []);
  return { picker, line, phase: lp, edit, setEdit, layout, sheet, rotate, swap, tryPlace, busy: lp === 'walking' || lp === 'posting' || lp === 'flying', open, close, start };
}
