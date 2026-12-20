'use client';

import { PaintIcon, PaperPlate, accentOf, tokenSize, uiVariant } from './paperUi';
import { islandLabel } from '@/lib/planet/plazas';
import { BluenaMark } from '@/components/bluena/BluenaMark';
import { islandWorkOf as islandWorkOfPosts } from '@/lib/sky/islandWorks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES } from '@/lib/trip3d/categoryTrees';
import { dashTo, gate, steps, type MeadowInput } from '@/lib/meadow/world';
import { MeadowCanvas, type MeadowView } from '@/components/meadow/MeadowCanvas';
import { CENTRE } from '@/lib/sky/posts';
import type { IslandScene } from '@/lib/sky/island';
import { inRing, ringKey, swapAt, takeHome, type RingTree } from '@/lib/sky/ring';
import { firstTime, loadFollowed, setFollowed } from '@/lib/sky/store';
import { playSe } from '@/lib/brushui/sound';
import { syncKept } from '@/lib/sky/kept';
import { MeadowTapCard } from '@/components/meadow/cutin/MeadowTapCard';
import { currentPlanet } from '@/lib/planet/current';
import { rendererOf, sceneReady } from '@/components/sky/SkyWipe';
import { runEscort, setEscortTarget, visitFxOf } from '@/components/transition/escortFx';
import { VISIT_NEXT_KEY, canVisit, friendsOnlyNote, getPlazaProvider, userIdOfName } from '@/lib/planet/plazas';
import dynamic from 'next/dynamic';
import { InkWipe } from '@/components/trip3d/InkWipe';
import { WindowHandoff } from '@/components/transition/WindowHandoff';
import { exitFxOf } from '@/components/transition/exitFx';
import { DIVE_PALETTES, DoorDive, diveReady, diveSlow, diveTiming, enterFxOf, type DiveDir } from '@/components/transition/DoorDive';
const ENTERFX = typeof window === 'undefined' ? 'dive' : enterFxOf(window.location.search);
import { DOOR_FRONT, dashToTree } from '@/lib/oshi/approach';
import { MeadowFocus } from '@/components/meadow/cutin/MeadowFocus';
import { SOFA_SOLID, SOFA_SPOT, showtimeOn } from '@/components/showtime/meadowSofa';
import { samePiece, seatSolid, seatSpotOf, seatTrees, visibleSeats, type SeatSpot } from '@/components/showtime/seat';
import { hasFresh, itemsFromPosts, type ShowSourceSpec } from '@/lib/showtime/source';
import { SELF_ID } from '@/lib/showtime/jupiterProvider';
import { showFlags } from '@/lib/showtime/flags';
/** Showtime at an island tree's seat (components/showtime/seat.ts): only that tree's posts */
const Showtime = dynamic(() => import('@/components/showtime/Showtime').then((m) => m.Showtime), { ssr: false });
const WIPE_LILAC = ['#cdbde0', '#fbf3e6', '#b9a7d0'];
/** inside an oshi tree: its curated gallery (components/oshi); ?treepanel=old|a|b keeps the panels for comparison */
const OshiTreeRoom = dynamic(() => import('@/components/oshi/OshiTreeRoom').then((m) => m.OshiTreeRoom), { ssr: false });
const WIPE_GOLD = ['#d9a94b', '#fff1d0', '#c98a4e'];
import { SwapPicker, TreePanel, type PanelTree } from './IslandParts';
import { Icon, INK, PAPER, ACCENT, PaintedEmpty, Phrased, round, stop, token, useHoldSteer, useHudScale, TOP } from './ui';

/**
 * An island scene (sky exploration phase 1): the home meadow's renderer and rules on an island's layout (lib/sky/island.ts). The big
 * category tree in the middle, 8 sub-concept trees round it with their butterflies (posts). Tap a butterfly: the meadow's tap card (pattern A, MeadowTapCard);
 * tap a tree: inside it (its curated gallery, components/oshi; ?treepanel=old|a|b keeps the old panel with 推す / 持ち帰る and the swap
 * picker). Keeping is final (no undo). The gate / the last stepping cloud: back to the sky; the home token: straight home.
 */
const catName = (id: string) => CATEGORIES.find((c) => c.id === id)?.name ?? id;

export function IslandLab({ sc, ring, setRing, onLeave, onHome, flash, member, hold = false }: { /** preloaded out of sight (seamless landing): built, a few frames drawn, then held until shown */ hold?: boolean; sc: IslandScene; ring: RingTree[]; setRing: (r: RingTree[]) => void; onLeave: () => void; onHome: () => void; flash: (s: string) => void; member: string }) {
  const st = sc.st;
  const inp = useRef<MeadowInput>({ hold: false, dx: 0, dz: 0, amt: 0 });
  const view = useRef<MeadowView | null>(null);
  const [panel, setPanel] = useState<number | null>(null);
  // tapping a tree goes inside it (unless ?treepanel=old|a|b): the island canvas closes while inside (one WebGL context), the wipe covers the swap
  const treePanelFlag = useMemo(() => ['old', 'a', 'b'].includes(new URLSearchParams(window.location.search).get('treepanel') ?? ''), []);
  const [inside, setInside] = useState(false);
  const wantIn = useRef(false);
  const [wipe, setWipe] = useState(0);
  const returned = useRef(false);
  // through a door: the door dive (components/transition/DoorDive, ?enterfx=wipe = the old wipe); the skylight exit keeps the wipe
  const [diveRun, setDiveRun] = useState(0);
  const diveDir = useRef<DiveDir>('in');
  const diveFocus = useRef<{ x: number; y: number } | null>(null);
  const diveReadyRef = useRef<(() => boolean) | undefined>(undefined);
  const pullOut = useRef<number | null>(null);
  const diveUid = useRef<number | null>(null);
  // the window exit (?exitfx=new): the daylight hand-off with edge strokes, the camera coming down from the crown of the tree it left
  const [handRun, setHandRun] = useState(0);
  const pullCrown = useRef<number | null>(null);
  const goIn = (v: boolean, door?: number | 'window') => {
    wantIn.current = v;
    if (!v && door === 'window' && exitFxOf(window.location.search) === 'new') {
      if (diveUid.current != null && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) pullCrown.current = diveUid.current;
      diveReadyRef.current = diveReady('out', rendererOf('meadow'), (since) => sceneReady('meadow', since));
      return void setHandRun((r) => r + 1);
    }
    if (ENTERFX !== 'dive' || door == null || door === 'window') return void setWipe((w) => w + 1);
    diveDir.current = v ? 'in' : 'out';
    if (v) {
      diveUid.current = door;
      const at = view.current?.dive?.(door, 'in', (diveTiming.pushMs + diveTiming.coverMs * 0.7) * diveSlow()) ?? null;
      const W = window.innerWidth, H = window.innerHeight;
      diveFocus.current = at ? { x: at.x * 0.4 + W * 0.5 * 0.6, y: at.y * 0.4 + H * 0.53 * 0.6 } : null;
    } else pullOut.current = door;
    diveReadyRef.current = diveReady(v ? 'in' : 'out', rendererOf('meadow'), (since) => sceneReady('meadow', since));
    setDiveRun((r) => r + 1);
  };
  const [swap, setSwap] = useState<RingTree | null>(null);
  // the people's idle frames carry the island's own works (the same posts their cards open)
  const islandWorkOf = useMemo(() => islandWorkOfPosts(sc.posts), [sc]);
  // the tree seats: sit = Showtime with ONLY that sub tree's posts (<= 88 h); none: a calm note instead
  const seatSpots = useMemo(() => seatTrees(st.trees).map(seatSpotOf), [st]);
  // the seats are solid wherever they are drawn (walk round them; only a tap sits)
  useEffect(() => { st.solids = showtimeOn() ? [...seatSpots.map(seatSolid), SOFA_SOLID] : []; }, [st, seatSpots]);
  const [seatAt, setSeatAt] = useState<null | { spot: SeatSpot; source: ShowSourceSpec }>(null);
  const [seated, setSeated] = useState(false);
  const wantSeat = useRef(false);
  const [seatWipe, setSeatWipe] = useState(0);
  const [seatEmpty, setSeatEmpty] = useState<string | null>(null);
  /** the sofa by the island's big centre tree (owner 12/20: like My Tree's at home): Showtime with the centre tree's posts */
  const [onSofa, setOnSofa] = useState(false);
  const sitSofa = () => {
    if (wantSeat.current || inside || !showtimeOn()) return;
    const source: ShowSourceSpec = { kind: 'tree', id: CENTRE, word: sc.island.word, items: itemsFromPosts(sc.byTree.get(CENTRE) ?? [], sc.island.id) };
    if (showFlags(window.location.search).empty || !hasFresh(source, { dachi: [], oshi: [], oshiTree: [] }, Date.now(), SELF_ID)) {
      setSeatEmpty(`${sc.island.word}の木は いま ねむっているみたい`);
      window.setTimeout(() => setSeatEmpty(null), 2600);
      return;
    }
    setOnSofa(true);
    setSeatAt({ spot: { ...SOFA_SPOT, uid: 0 } as SeatSpot, source });
    wantSeat.current = true;
    setSeatWipe((w) => w + 1);
  };
  const sitTree = (uid: number) => {
    if (wantSeat.current || inside) return;
    const t = st.trees.find((x) => x.uid === uid);
    const sb = sc.subOf(uid);
    if (!t || !sb) return;
    setOnSofa(false);
    const source: ShowSourceSpec = { kind: 'tree', id: sb.id, word: sb.word, items: itemsFromPosts(sc.byTree.get(sb.id) ?? [], sc.island.id) };
    if (showFlags(window.location.search).empty || !hasFresh(source, { dachi: [], oshi: [], oshiTree: [] }, Date.now(), SELF_ID)) {
      setSeatEmpty(`${sb.word}の木は いま ねむっているみたい`);
      window.setTimeout(() => setSeatEmpty(null), 2600);
      return;
    }
    setSeatAt({ spot: seatSpotOf(t), source });
    wantSeat.current = true;
    setSeatWipe((w) => w + 1);
  };
  const [followed, setFollowedS] = useState(() => loadFollowed());
  const [hud, setHud] = useState({ n: 0, atGate: false, stats: '' });
  // set only on a change (audit #3: no re-render 5 times a second while nothing moves)
  const setHudIf = (h: typeof hud) => setHud((o) => (o.n === h.n && o.atGate === h.atGate && o.stats === h.stats ? o : h));
  const [pending, setPending] = useState(0);
  const left = useRef(false);
  const visit = useMemo(() => Date.now().toString(36), []);
  const [hint, setHint] = useState('');
  const hs = useHudScale();
  useEffect(() => {
    // the real gestures, as few words as possible (client: tapping a tree opens its gallery)
    const t0 = window.setTimeout(() => firstTime('island') && setHint(treePanelFlag ? 'ちょうをタップで作品\n木をタップで推す' : 'ちょうをタップで作品\n木をタップで中へ'), 3200);
    const t1 = window.setTimeout(() => setHint(''), 10000);
    return () => (window.clearTimeout(t0), window.clearTimeout(t1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const debug = useMemo(() => new URLSearchParams(window.location.search).get('debug') === '1', []);
  useEffect(() => {
    st.speedMul = 2;
    let seen = -1, n = 0;
    const id = window.setInterval(() => {
      const s = view.current?.stats();
      // keeps go into the trip-wide Bluena list (by post: the same post kept again on another visit counts once); the stored list is
      // read only when this scene's keeps changed
      if (st.collected.length !== seen) (seen = st.collected.length), (n = syncKept('post', st.collected.map((id) => sc.posts.get(id)?.id ?? `${sc.island.id}-f${id}-${visit}`)));
      // (owner 12/19: walking into a seat never sits; seats are solid and only a tap or Enter sits)
      setHudIf({ n, atGate: st.atGate, stats: debug && s ? `${s.calls} calls / ${(s.tris / 1000).toFixed(1)}k tris / fps ${Math.round(s.fps)} / dpr ${s.dpr}` : '' });
    }, 200);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st]);
  // a wooden sign over the island's gate: the island's name and the way back up (そらへ), following the gate on the screen
  const gateSign = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const g = gate();
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const el = gateSign.current, pr = view.current?.project;
      if (!el || !pr) return;
      const p = pr(g.x, 4.6, g.z);
      const on = p.z < 1 && p.y > 70 && p.y < window.innerHeight - 30;
      el.style.opacity = on ? '1' : '0';
      el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const lastTap = useRef<{ id: number; t: number } | null>(null);
  /** a tree's DOOR was tapped (the only way in, owner 12/19; the centre tree's door too): the panel, then dash to the door and go in */
  const enterDoor = (uid: number) => {
    setPanel(uid);
    // dash to stand right in front of the door, then go in (client R123)
    const t = st.trees.find((x) => x.uid === uid) ?? st.trees.find((x) => x.kind === 'home');
    if (!treePanelFlag && t) dashToTree(st, t, () => goIn(true, t.uid), window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, DOOR_FRONT);
    else if (!treePanelFlag) goIn(true);
  };
  const doorRef = useRef(enterDoor);
  doorRef.current = enterDoor;
  const seatNearRef = useRef<() => boolean>(() => false);
  useEffect(() => {
    // the keyboard / remote focus ring's Enter on a door (MeadowFocus) is a door tap
    // (an Enter by a door with nothing focused, `near`, yields to a seat right by the player: seat > door)
    const h = (e: Event) => { const d = (e as CustomEvent<{ uid: number; near?: boolean }>).detail; if (d && !(d.near && seatNearRef.current())) doorRef.current(d.uid); };
    window.addEventListener('meadow:doorTap', h);
    return () => window.removeEventListener('meadow:doorTap', h);
  }, []);
  const touch = useHoldSteer(inp, () => view.current?.anchor() ?? { x: window.innerWidth / 2, y: window.innerHeight * 0.7 }, (x, y, press) => {
    const p = view.current?.pick(x, y);
    if (p?.kind === 'friend') {
      const now = performance.now();
      const dbl = lastTap.current?.id === p.id && now - lastTap.current.t < 450;
      lastTap.current = { id: p.id, t: now };
      if (st.preview === p.id || dbl) window.dispatchEvent(new CustomEvent('meadow:keepRequest', { detail: { id: p.id } }));
      else dashTo(st, p.id);
    } else if (p?.kind === 'seat') {
      // a real tap on the seat only: the press began on the same seat and never steered
      if (!press.steered && samePiece(view.current?.pick(press.x, press.y), p)) sitTree(p.uid);
    } else if (p?.kind === 'sofa') {
      if (!press.steered && samePiece(view.current?.pick(press.x, press.y), p)) sitSofa();
    } else if (p?.kind === 'tree' || p?.kind === 'home') enterDoor(p.kind === 'tree' ? p.uid : 0);
    else view.current?.fx(x, y);
  });
  seatNearRef.current = () => { const n = visibleSeats(seatSpots, st.x, st.z)[0]; return !!n && Math.hypot(n.x - st.x, n.z - st.z) < 3.5; };
  useEffect(() => {
    // input parity: Enter sits on the nearest shown tree seat when the player is right by it
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || seated || inside) return;
      const near = visibleSeats(seatSpots, st.x, st.z)[0];
      if (near && Math.hypot(near.x - st.x, near.z - st.z) < 3.5) sitTree(near.uid);
      else if (Math.hypot(st.x - SOFA_SPOT.x, st.z - SOFA_SPOT.z) < 4.5) sitSofa();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seated, inside, seatSpots]);
  // the tree on the panel as a ring entry (a sub tree carries its sub id and word; the big tree is the category's own tree)
  const sub = panel != null ? sc.subOf(panel) : null;
  const tree: RingTree | null = panel == null ? null : sub ? { categoryId: sc.island.id, subId: sub.id, word: sub.word, pushedAt: Date.now() } : { categoryId: sc.island.id, pushedAt: Date.now() };
  const spot = panel != null ? st.trees.find((t) => t.uid === panel) : null;
  const posts = panel == null ? [] : sc.byTree.get(sub ? sub.id : CENTRE) ?? [];
  const pt: PanelTree | null = tree && spot ? { word: sub ? sub.word : sc.island.word, island: sc.island.word, crown: spot.crown ?? sc.island.crown, posts, sleep: !!spot.sleep, centre: !sub, followed: followed.has(ringKey(tree)), inRing: inRing(ring, tree) } : null;
  const commit = (next: RingTree[], text: string, planted: RingTree) => {
    // client: no undo chip; the planting sound and a short note are the feedback. Taking a tree home also pushes it, but only once it
    // is really planted (a cancelled swap picker leaves it as it was)
    setFollowed(ringKey(planted), true);
    setFollowedS(loadFollowed());
    playSe('reward');
    flash(text);
    setRing(next);
  };
  const follow = () => {
    if (!tree) return;
    const on = !followed.has(ringKey(tree));
    setFollowed(ringKey(tree), on);
    setFollowedS(loadFollowed());
    playSe(on ? 'confirm' : 'cancel');
    flash(on ? `${pt!.word}を推したよ` : `${pt!.word}を推すのをやめたよ`);
  };
  const take = () => {
    if (!tree) return;
    const r = takeHome(ring, tree);
    if (r.kind === 'dup') return flash('もう庭にあるよ');
    if (r.kind === 'full') return (setSwap(tree), setPanel(null));
    commit(r.ring, `${pt!.word}の木を庭に植えたよ`, tree);
    setPanel(null);
  };
  const pick = (i: number) => {
    if (!swap) return;
    const r = swapAt(ring, i, swap);
    if (!r) return flash('もう庭にあるよ');
    commit(r.ring, r.removed ? `${r.removed.word ?? catName(r.removed.categoryId)}と入れかえたよ` : `${swap.word ?? catName(swap.categoryId)}の木を庭に植えたよ`, swap);
    setSwap(null);
  };
  return (
    <div style={{ position: 'absolute', inset: 0, touchAction: 'none' }} {...touch} data-island={sc.island.id}>
      {!inside && !seated && <MeadowCanvas paused={hold} st={st} inp={inp} selfMini={2} member={member} island={{ centreFan: 1.35, arrive: !returned.current, workOf: islandWorkOf, srcs: sc.srcs }} onView={(v) => { view.current = v; if (pullOut.current != null) { v.dive?.(pullOut.current, 'out', 950 * diveSlow()); pullOut.current = null; } if (pullCrown.current != null) v.dive?.(pullCrown.current, 'out', 1500 * diveSlow(), 'crown'); /* (kept until the hand-off ends: a remount gets it too) */ }} soar={() => { if (!left.current) (left.current = true), onLeave(); }} />}
      {!inside && !seated && <MeadowFocus view={view} />}
      <div style={{ position: 'absolute', top: TOP, left: 12, display: 'flex', gap: 8, alignItems: 'center', pointerEvents: 'none', transform: `scale(${hs})`, transformOrigin: '0 0' }}>
        <div data-meadow-pouch style={{ ...round, width: 56, height: 56, position: 'relative' }}>
          <BluenaMark size={47} />
          <span style={{ position: 'absolute', right: -6, bottom: -4, minWidth: 20, height: 20, borderRadius: 99, background: ACCENT, color: '#fff', fontSize: 12, fontWeight: 800, display: 'grid', placeItems: 'center', padding: '0 5px', border: `2px solid ${PAPER}` }}>{hud.n + pending}</span>
        </div>
        {uiVariant() === 'old' ? <div style={{ ...token, fontSize: 14, padding: '8px 12px', background: '#e3b072', color: '#4a2e18', borderColor: '#6b4a2e66' }}>{islandLabel(sc.island.word, currentPlanet().id)}</div> : <PaperPlate size="m" accent={accentOf(member)} icon={<PaintIcon k="island" size={20} />} data-island-title>{islandLabel(sc.island.word, currentPlanet().id)}</PaperPlate>}
      </div>
      <div style={{ position: 'absolute', right: 14, top: TOP, display: 'flex', flexDirection: 'column', gap: 10, transform: `scale(${hs})`, transformOrigin: '100% 0' }}>
        <button aria-label="おうち" data-token="home" onPointerDown={stop} onClick={onHome} style={{ ...round, width: tokenSize(44), height: tokenSize(44) }}><Icon k="home" /></button>
        <button aria-label="そらへ" data-token="sky" onPointerDown={stop} onClick={onLeave} style={{ ...round, width: tokenSize(44), height: tokenSize(44) }}><Icon k="sky" /></button>
      </div>
      <div ref={gateSign} data-gate-sign style={{ position: 'absolute', left: 0, top: 0, opacity: 0, pointerEvents: 'none', transition: 'opacity .3s', textAlign: 'center' }}>
        {uiVariant() === 'old' ? (<>
        <div style={{ background: 'linear-gradient(#e3b072, #c98b55)', color: '#4a2e18', border: '2px solid #6b4a2e', borderRadius: 12, padding: '4px 10px', fontWeight: 800, fontSize: 13, whiteSpace: 'nowrap', boxShadow: '0 2px 0 #8a5a33' }}>{islandLabel(sc.island.word, currentPlanet().id)}</div>
        <div style={{ marginTop: 3, display: 'inline-flex', alignItems: 'center', gap: 4, background: PAPER, color: INK, border: `2px solid ${INK}33`, borderRadius: 999, padding: '2px 9px', fontSize: 11, fontWeight: 700 }}><Icon k="sky" size={14} />この先 そらへ</div>
        </>) : (<>
        <PaperPlate size="s" accent={accentOf(member)}>{islandLabel(sc.island.word, currentPlanet().id)}</PaperPlate>
        <div style={{ marginTop: 4 }}><PaperPlate size="s" icon={<PaintIcon k="sky" size={16} />}>この先 そらへ</PaperPlate></div>
        </>)}
      </div>
      {hint && panel == null && <div onPointerDown={(e) => (e.stopPropagation(), setHint(''))} data-hint style={{ ...token, position: 'absolute', top: `calc(${TOP} + ${62 * hs}px)`, left: '50%', transform: 'translateX(-50%)', fontSize: 13 * hs, padding: '9px 14px', maxWidth: 'calc(100% - 120px)', whiteSpace: 'normal', textAlign: 'center', lineHeight: 1.5, borderRadius: 16, background: '#fffaf0' }}><Phrased text={hint} /></div>}
      {hud.atGate && panel == null && (
        <button onPointerDown={stop} onClick={() => ((left.current = true), onLeave())} style={{ ...token, ...(uiVariant() === 'old' ? {} : { minHeight: 56, fontFamily: '"Kaisei Decol", serif' }), position: 'absolute', top: `calc(${TOP} + ${64 * hs}px)`, left: '50%', transform: `translateX(-50%) scale(${hs})`, transformOrigin: '50% 0', fontSize: 15, padding: '10px 18px' }}>そらへもどる</button>
      )}
      <MeadowTapCard st={st} view={view} hidden={panel != null || !!swap} onPending={setPending} workOf={islandWorkOf}
        // every post's maker has a plaza (owner 12/19): the card's mini flies there; SkyLab brings you home first, then MeadowLab opens it
        miniOf={(_who, id) => { const p = sc.posts.get(id); const u = p?.name ? getPlazaProvider().get(userIdOfName(p.name), currentPlanet().id) : null; return u ? { userId: u.userId, name: u.displayName } : null; }}
        onVisit={(userId, card, from) => {
          const u = getPlazaProvider().get(userId, currentPlanet().id);
          const ok = canVisit(u);
          if (!ok.ok) return u && ok.reason === 'friendsOnly' ? { note: friendsOnlyNote(u) } : {};
          try { sessionStorage.setItem(VISIT_NEXT_KEY, userId); } catch { /* private window: you land at home */ }
          // the escort: the friend takes the hero off the island; at the streaks' peak SkyLab swaps to the plaza underneath (its own wipe is hidden)
          const v = view.current, hero = visitFxOf(window.location.search) === 'escort' ? v?.heroCard?.() : null, hb = hero ? v?.heroBox?.() : null;
          if (hero && hb && v) {
            v.setHero?.(false);
            let cover: unknown = null;
            setEscortTarget(null);
            runEscort({
              hero: { ...hero, box: hb, back: v.heroCard?.('back')?.src ?? null }, friend: from ?? null, palette: currentPlanet().world.style === 'reef' ? ['#5fc6c3', '#f4e3c3', '#f6b7c9', '#b9ecd9', '#fff6e6'] : ['#d9a94b', '#fff1d0', '#8fb8e8', '#c98a4e', '#f3ead0'],
              reduced: !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, slow: Number(new URLSearchParams(window.location.search).get('escortslow')) || 1,
              onPeak: () => ((cover = rendererOf('meadow')), onHome()), ready: () => sceneReady('meadow', cover), stage: document.querySelector('canvas')?.parentElement as HTMLElement | null,
            });
          } else window.setTimeout(onHome, card === 'settle' ? 380 : 60);
          return { keep: card === 'settle', wipe: true };
        }} />
      {pt && treePanelFlag && <TreePanel t={pt} onFollow={follow} onTake={take} onClose={() => setPanel(null)} />}
      {inside && pt && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 30 }} onPointerDown={(e) => e.stopPropagation()}>
          <OshiTreeRoom treeId={sub ? sub.id : sc.island.id} word={pt.word} crown={pt.crown} pushed={pt.followed} onPush={follow} member={member} onExit={(via) => goIn(false, via === 'window' ? 'window' : diveUid.current ?? undefined)} />
        </div>
      )}
      <InkWipe run={wipe} onCovered={() => { setInside(wantIn.current); if (!wantIn.current) (setPanel(null), (returned.current = true)); }} colors={WIPE_GOLD} />
      <WindowHandoff run={handRun} ready={diveReadyRef.current} palette={DIVE_PALETTES[currentPlanet().id] ?? DIVE_PALETTES.jupiter} onCovered={() => { setInside(false); setPanel(null); returned.current = true; }} onDone={() => (pullCrown.current = null)} />
      <DoorDive run={diveRun} dir={diveDir.current} ready={diveReadyRef.current} focus={() => view.current?.diveAt?.() ?? diveFocus.current} palette={DIVE_PALETTES[currentPlanet().id] ?? DIVE_PALETTES.jupiter} onCovered={() => { view.current?.endDive?.(); setInside(wantIn.current); if (!wantIn.current) (setPanel(null), (returned.current = true)); }} />
      {seated && seatAt && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 31 }} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          <Showtime trees={st.trees} pushed={[]} source={seatAt.source} seat={onSofa ? undefined : { x: seatAt.spot.x, z: seatAt.spot.z, yaw: seatAt.spot.yaw, treeUid: seatAt.spot.uid }}
            onExit={() => { const sp = seatAt.spot; Object.assign(st, { x: sp.x + Math.sin(sp.yaw) * (onSofa ? 3.4 : 2.6), z: sp.z + Math.cos(sp.yaw) * (onSofa ? 3.4 : 2.6), vx: 0, vz: 0, face: 0 }); wantSeat.current = false; setSeatWipe((w) => w + 1); }} />
        </div>
      )}
      <InkWipe run={seatWipe} onCovered={() => { setSeated(wantSeat.current); if (!wantSeat.current) (setSeatAt(null), (returned.current = true)); }} colors={WIPE_LILAC} />
      {seatEmpty && !seated && <div data-testid="seat-empty" style={{ ...token, position: 'absolute', left: '50%', top: '38%', transform: 'translate(-50%,-50%)', borderRadius: 20, padding: '10px 16px', background: '#fffaf0', whiteSpace: 'normal', maxWidth: 'calc(100% - 48px)', pointerEvents: 'none' }}><PaintedEmpty text={seatEmpty} /></div>}
      {swap && <SwapPicker ring={ring} incoming={{ word: swap.word ?? sc.island.word, crown: '#8fd06e' }} name={catName} onPick={pick} onCancel={() => setSwap(null)} />}
      {debug && <div style={{ ...token, position: 'absolute', left: 12, right: 70, bottom: 14, fontSize: 11, borderRadius: 10, pointerEvents: 'none', color: INK }} data-stats>{hud.stats}</div>}
    </div>
  );
}
