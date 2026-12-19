'use client';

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
import dynamic from 'next/dynamic';
import { InkWipe } from '@/components/trip3d/InkWipe';
import { DOOR_FRONT, dashToTree } from '@/lib/oshi/approach';
import { MeadowFocus } from '@/components/meadow/cutin/MeadowFocus';
/** inside an oshi tree: its curated gallery (components/oshi); ?treepanel=old|a|b keeps the panels for comparison */
const OshiTreeRoom = dynamic(() => import('@/components/oshi/OshiTreeRoom').then((m) => m.OshiTreeRoom), { ssr: false });
const WIPE_GOLD = ['#d9a94b', '#fff1d0', '#c98a4e'];
import { SwapPicker, TreePanel, type PanelTree } from './IslandParts';
import { Icon, INK, PAPER, ACCENT, Phrased, round, stop, token, useHoldSteer, useHudScale, TOP } from './ui';

/**
 * An island scene (sky exploration phase 1): the home meadow's renderer and rules on an island's layout (lib/sky/island.ts). The big
 * category tree in the middle, 8 sub-concept trees round it with their butterflies (posts). Tap a butterfly: the meadow's tap card (pattern A, MeadowTapCard);
 * tap a tree: inside it (its curated gallery, components/oshi; ?treepanel=old|a|b keeps the old panel with 推す / 持ち帰る and the swap
 * picker). Keeping is final (no undo). The gate / the last stepping cloud: back to the sky; the home token: straight home.
 */
const catName = (id: string) => CATEGORIES.find((c) => c.id === id)?.name ?? id;

export function IslandLab({ sc, ring, setRing, onLeave, onHome, flash, member }: { sc: IslandScene; ring: RingTree[]; setRing: (r: RingTree[]) => void; onLeave: () => void; onHome: () => void; flash: (s: string) => void; member: string }) {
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
  const goIn = (v: boolean) => ((wantIn.current = v), setWipe((w) => w + 1));
  const [swap, setSwap] = useState<RingTree | null>(null);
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
    if (!treePanelFlag && t) dashToTree(st, t, () => goIn(true), window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, DOOR_FRONT);
    else if (!treePanelFlag) goIn(true);
  };
  const doorRef = useRef(enterDoor);
  doorRef.current = enterDoor;
  useEffect(() => {
    // the keyboard / remote focus ring's Enter on a door (MeadowFocus) is a door tap
    const h = (e: Event) => { const d = (e as CustomEvent<{ uid: number }>).detail; if (d) doorRef.current(d.uid); };
    window.addEventListener('meadow:doorTap', h);
    return () => window.removeEventListener('meadow:doorTap', h);
  }, []);
  const touch = useHoldSteer(inp, () => view.current?.anchor() ?? { x: window.innerWidth / 2, y: window.innerHeight * 0.7 }, (x, y) => {
    const p = view.current?.pick(x, y);
    if (p?.kind === 'friend') {
      const now = performance.now();
      const dbl = lastTap.current?.id === p.id && now - lastTap.current.t < 450;
      lastTap.current = { id: p.id, t: now };
      if (st.preview === p.id || dbl) window.dispatchEvent(new CustomEvent('meadow:keepRequest', { detail: { id: p.id } }));
      else dashTo(st, p.id);
    } else if (p?.kind === 'tree' || p?.kind === 'home') enterDoor(p.kind === 'tree' ? p.uid : 0);
    else view.current?.fx(x, y);
  });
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
      {!inside && <MeadowCanvas st={st} inp={inp} selfMini={2} member={member} island={{ centreFan: 1.35, arrive: !returned.current }} onView={(v) => (view.current = v)} soar={() => { if (!left.current) (left.current = true), onLeave(); }} />}
      {!inside && <MeadowFocus view={view} />}
      <div style={{ position: 'absolute', top: TOP, left: 12, display: 'flex', gap: 8, alignItems: 'center', pointerEvents: 'none', transform: `scale(${hs})`, transformOrigin: '0 0' }}>
        <div data-meadow-pouch style={{ ...round, width: 44, height: 44, position: 'relative' }}>
          <Icon k="pouch" />
          <span style={{ position: 'absolute', right: -6, bottom: -4, minWidth: 20, height: 20, borderRadius: 99, background: ACCENT, color: '#fff', fontSize: 12, fontWeight: 800, display: 'grid', placeItems: 'center', padding: '0 5px', border: `2px solid ${PAPER}` }}>{hud.n + pending}</span>
        </div>
        <div style={{ ...token, fontSize: 14, padding: '8px 12px', background: '#e3b072', color: '#4a2e18', borderColor: '#6b4a2e66' }}>{sc.island.word}の島</div>
      </div>
      <div style={{ position: 'absolute', right: 14, top: TOP, display: 'flex', flexDirection: 'column', gap: 10, transform: `scale(${hs})`, transformOrigin: '100% 0' }}>
        <button aria-label="おうち" data-token="home" onPointerDown={stop} onClick={onHome} style={{ ...round, width: 44, height: 44 }}><Icon k="home" /></button>
        <button aria-label="そらへ" data-token="sky" onPointerDown={stop} onClick={onLeave} style={{ ...round, width: 44, height: 44 }}><Icon k="sky" /></button>
      </div>
      <div ref={gateSign} data-gate-sign style={{ position: 'absolute', left: 0, top: 0, opacity: 0, pointerEvents: 'none', transition: 'opacity .3s', textAlign: 'center' }}>
        <div style={{ background: 'linear-gradient(#e3b072, #c98b55)', color: '#4a2e18', border: '2px solid #6b4a2e', borderRadius: 12, padding: '4px 10px', fontWeight: 800, fontSize: 13, whiteSpace: 'nowrap', boxShadow: '0 2px 0 #8a5a33' }}>{sc.island.word}の島</div>
        <div style={{ marginTop: 3, display: 'inline-flex', alignItems: 'center', gap: 4, background: PAPER, color: INK, border: `2px solid ${INK}33`, borderRadius: 999, padding: '2px 9px', fontSize: 11, fontWeight: 700 }}><Icon k="sky" size={14} />この先 そらへ</div>
      </div>
      {hint && panel == null && <div onPointerDown={(e) => (e.stopPropagation(), setHint(''))} data-hint style={{ ...token, position: 'absolute', top: `calc(${TOP} + ${62 * hs}px)`, left: '50%', transform: 'translateX(-50%)', fontSize: 13 * hs, padding: '9px 14px', maxWidth: 'calc(100% - 120px)', whiteSpace: 'normal', textAlign: 'center', lineHeight: 1.5, borderRadius: 16, background: '#fffaf0' }}><Phrased text={hint} /></div>}
      {hud.atGate && panel == null && (
        <button onPointerDown={stop} onClick={() => ((left.current = true), onLeave())} style={{ ...token, position: 'absolute', top: `calc(${TOP} + ${64 * hs}px)`, left: '50%', transform: `translateX(-50%) scale(${hs})`, transformOrigin: '50% 0', fontSize: 15, padding: '10px 18px' }}>そらへもどる</button>
      )}
      <MeadowTapCard st={st} view={view} hidden={panel != null || !!swap} onPending={setPending} workOf={(id) => { const p = sc.posts.get(id); return p ? { src: p.src, title: p.title, name: p.name } : null; }} />
      {pt && treePanelFlag && <TreePanel t={pt} onFollow={follow} onTake={take} onClose={() => setPanel(null)} />}
      {inside && pt && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 30 }} onPointerDown={(e) => e.stopPropagation()}>
          <OshiTreeRoom treeId={sub ? sub.id : sc.island.id} word={pt.word} crown={pt.crown} pushed={pt.followed} onPush={follow} member={member} onExit={() => goIn(false)} />
        </div>
      )}
      <InkWipe run={wipe} onCovered={() => { setInside(wantIn.current); if (!wantIn.current) (setPanel(null), (returned.current = true)); }} colors={WIPE_GOLD} />
      {swap && <SwapPicker ring={ring} incoming={{ word: swap.word ?? sc.island.word, crown: '#8fd06e' }} name={catName} onPick={pick} onCancel={() => setSwap(null)} />}
      {debug && <div style={{ ...token, position: 'absolute', left: 12, right: 70, bottom: 14, fontSize: 11, borderRadius: 10, pointerEvents: 'none', color: INK }} data-stats>{hud.stats}</div>}
    </div>
  );
}
