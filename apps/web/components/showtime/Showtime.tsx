'use client';

import { BluenaMark } from '@/components/bluena/BluenaMark';
import { useKeyNav } from '@/lib/input/parity';
import { isForSale, onPurchase, saleVariantOf } from '@/lib/work/sale';
import { BrushDabs, THUMB_CSS } from '@/components/meadow/cutin/ThumbRing';
import type { ShowOut } from './stageScene';
import { poolsFor, type ShowSourceSpec } from '@/lib/showtime/source';
import { currentPlanet, planetTheme } from '@/lib/planet/current';
import { playSong, stopSong } from '@/lib/planet/songPlayer';
import { setHandle } from '@/lib/debugHandle';
import { titleFamily, titleWeight } from '@/components/frame/fonts';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { playSe } from '@/lib/brushui/sound';
import { loadKept, syncKept } from '@/lib/sky/kept';
import type { TreeSpot } from '@/lib/meadow/world';
import { INITIAL, showStep, ticking } from '@/lib/showtime/machine';
import { createSortQueue } from '@/lib/showtime/sortQueue';
import { createShowQueue, SOURCE_TAG, type QueueEntry, type SeenMap, type ShowQueue } from '@/lib/showtime/queue';
import { loadSeen, markSeen, resetSeen } from '@/lib/showtime/seen';
import { fxOf, showFlags } from '@/lib/showtime/flags';
import { frameRadiusFor } from '@/lib/showtime/layout';
import { SELF_ID } from '@/lib/showtime/jupiterProvider';
import { createShowAudio } from '@/lib/showtime/audio';
import type { ContentProvider, ProviderCtx, ShowItem, ShowPools } from '@/lib/showtime/types';
import { createStage, type StageApi } from './stageScene';
import { ShowtimeCard } from './ShowtimeCard';
import { DownChevron, HAND_CSS, HandIcon, SwipeHint } from '@/components/interior/Hand';
import { FRAME_CSS, FRAME_GEO, WingedContainer, frameBox } from '@/components/frame';
import { useFrameShape } from '@/lib/frame/shape';
import { planetProvider } from '@/lib/planet/providers';
import { DIVE, diveSlowOf, type Pose } from '@/lib/showtime/dive';
import { useScreenClass } from '@/lib/screen/useScreenClass';
import { tokensFor } from '@/lib/screen/screenClass';

/**
 * SHOWTIME, phase 1 (design/spec/showtime.md "as built"): seated on the sofa next to My Tree, the posts of the people round you play by
 * themselves as round winged pictures. Minimal UI (client rule): gestures first, icons only where unavoidable.
 *   tap anywhere      the controls fade in (close, prev / pause / next, この人の庭へ as a little house) and fade out again after 3 s
 *   tap the picture   card A (tap = keep to Bluena at once, +1, no undo; swipe = skip)
 *   swipe left/right  next / previous
 *   swipe down        stand up (leave the sofa)
 * Ambient: no timeouts, no break reminder, no "are you there"; it pauses only while the tab is hidden (it may run for hours on a big screen).
 */
const FONT = "'Zen Maru Gothic','M PLUS Rounded 1c','Hiragino Maru Gothic ProN',system-ui,sans-serif";
const INK = '#5a4668';
const PAPER = '#fff8ec';
const SCENE = 'showtime';
const keptKey = (id: string) => `${SCENE}:${id}`;
const HINT_KEY = 'showtime-hint-v1';
/** the lab's member look of an author (the meadow friends' six members), stable per author */
const AUTHOR_MEMBERS = ['p1', 'p7', 's03p', 's06', 's13', 'hijab'];
const authorMember = (id: string) => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0; return AUTHOR_MEMBERS[Math.abs(h) % AUTHOR_MEMBERS.length]; };

function Glyph({ k, px = 26 }: { k: 'close' | 'prev' | 'next' | 'pause' | 'play' | 'garden' | 'home'; px?: number }) {
  const p = { fill: 'none', stroke: INK, strokeWidth: 2.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg width={px} height={px} viewBox="0 0 24 24" aria-hidden>
      {k === 'close' && <path {...p} d="M7 7l10 10M17 7L7 17" />}
      {k === 'prev' && <path {...p} d="M15 5l-7 7 7 7" />}
      {k === 'next' && <path {...p} d="M9 5l7 7-7 7" />}
      {k === 'pause' && <path {...p} d="M9 6v12M15 6v12" />}
      {k === 'play' && <path {...p} d="M8 5.5l11 6.5-11 6.5z" fill="#efe2f6" />}
      {k === 'garden' && (<><path {...p} d="M4 12l8-6 8 6" /><path {...p} d="M6 11v8h12v-8" fill="#e8f2d4" /><path {...p} d="M12 19v-4" /><circle cx="12" cy="13" r="1.6" fill={INK} /></>)}
      {k === 'home' && (<><path {...p} d="M4 11l8-6 8 6" /><path {...p} d="M6 10v9h12v-9" fill="#f2e2b8" /><path {...p} d="M10 19v-5h4v5" /></>)}
    </svg>
  );
}
const roundBtn: React.CSSProperties = { width: 52, height: 52, borderRadius: 99, background: `${PAPER}ee`, border: `2px solid ${INK}22`, boxShadow: '0 3px 0 #d8c8e0', display: 'grid', placeItems: 'center', padding: 0, pointerEvents: 'auto' };

/**
 * SORTING mode (激推しモード, design/spec/gekioshi.md): Showtime plays exactly `items` (the works one run collected), once each, in order, and waits for the player:
 * tap = keep (stays collected, next), any swipe = drop (leaves Bluena, next); a for-sale (8 yen) work is wrapped: the card's chip buys it (explicit; `onBuy`), a tap never does.
 * No auto-advance, no previous, no pause; the sofa stands up when the last work is decided (or the player stands up early: the rest stay in 未整理).
 */
export type SortingSpec = { items: ShowItem[]; onKeep: (item: ShowItem) => void; onDrop: (item: ShowItem) => void; onBuy: (item: ShowItem) => void | Promise<void> };
export type ShowtimeProps = {
  /** sorting mode (see SortingSpec): replaces the provider's feed */
  sorting?: SortingSpec;
  trees: TreeSpot[];
  pushed: string[];
  dachi?: ProviderCtx['dachi'];
  treeFlyers?: ProviderCtx['treeFlyers'];
  provider?: ContentProvider;
  /** leave the sofa (after the stand-up) */
  onExit: () => void;
  /** visit the author's garden (lab: ?visit=friend1|friend2); null = the visit is not reachable here */
  onVisit?: (gardenKey: string) => void;
  /** what this sitting plays (lib/showtime/source.ts): the My Tree sofa = mix (default); an oshi tree seat = that tree only */
  source?: ShowSourceSpec;
  /** a seat at an oshi tree: where it stands (the stage sits you there) */
  seat?: { x: number; z: number; yaw: number; treeUid: number };
  /** My Tree's growth stage in this plaza (the player's own, or the visited host's): the stage draws that tree */
  homeStage?: number;
  /**
   * the cinematic entry / exit (lib/showtime/dive.ts): the stage starts at the plaza's hand-off camera; it reports onReady once it has drawn,
   * waits for `revealed` (the plaza closed) before the swing into the seat, and calls onLeaving as the eye rises out (the exit strokes)
   */
  dive?: Pose;
  onReady?: () => void;
  revealed?: boolean;
  onLeaving?: () => void;
};

/** the frame's meta carries the price: a for-sale post flies in its wrapped teaser form (default; the card's first tap unwraps it) */
const saleOf = (meta: string) => { try { const m = JSON.parse(meta) as { s?: number | null }; return isForSale(m.s) ? saleVariantOf(window.location.search) : false; } catch { return false; } };
const unwrappedOf = (meta: string, set: Set<string>) => { try { return set.has((JSON.parse(meta) as { id?: string }).id ?? ''); } catch { return false; } };
export function Showtime({ trees, pushed, dachi, treeFlyers, provider = planetProvider(), onExit, onVisit, source = { kind: 'mix' }, seat, homeStage, dive, onReady, revealed = true, onLeaving, sorting }: ShowtimeProps) {
  const sortRef = useRef(sorting);
  sortRef.current = sorting;
  const revealedRef = useRef(revealed);
  revealedRef.current = revealed;
  const flags = useMemo(() => showFlags(window.location.search), []);
  const reduced = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, []);
  const [st, send] = useReducer(showStep, INITIAL);
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<StageApi | null>(null);
  const queue = useRef<ShowQueue | null>(null);
  const seen = useRef<SeenMap>({});
  const [entry, setEntry] = useState<QueueEntry | null>(null);
  const [tick, setTick] = useState(0);
  const [empty, setEmpty] = useState(false);
  const [ui, setUi] = useState(false);
  const [settled, setSettled] = useState(false);
  const [card, setCard] = useState<ShowItem | null>(null);
  /** fast sorting (client 2026-12-19, default): tap the picture = keep + the next at once, swipe = skip + the next at once; ?showspeed=slow = card A first */
  const fast = useMemo(() => new URLSearchParams(window.location.search).get('showspeed') !== 'slow', []);
  const pendingOut = useRef<{ how: ShowOut; keepTo?: { x: number; y: number } } | null>(null);
  const entryAt = useRef(0);
  const keptNow = useRef(new Set<string>());
  const [kick, setKick] = useState<{ n: number; total: number } | null>(null);
  const kickTimer = useRef(0);
  /** for-sale posts the viewer unwrapped (mock purchase) this session */
  const [unwrapped, setUnwrapped] = useState<Set<string>>(() => new Set());
  const [toast, setToast] = useState('');
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [stats, setStats] = useState('');
  const remain = useRef(0);
  const shown = useRef(0);
  const uiTimer = useRef(0);
  const audio = useMemo(() => createShowAudio(flags.bgm), [flags.bgm]);
  const debug = useMemo(() => new URLSearchParams(window.location.search).get('debug') === '1', []);
  const stRef = useRef(st);
  stRef.current = st;
  // the first-run hint (once per viewer, no words): a painted hand swipes sideways (next / prev), then down (stand up)
  const [hint, setHint] = useState<null | 'side' | 'down'>(null);
  const hintDone = useCallback(() => {
    setHint(null);
    try { localStorage.setItem(HINT_KEY, '1'); } catch { /* private window: it shows again next time */ }
  }, []);
  // the posts' frames: the shared winged wooden frame (components/frame) placed every frame from the stage's 3D flight (?showframe=3d: the 3D placeholder)
  const domFrames = useMemo(() => new URLSearchParams(window.location.search).get('showframe') !== '3d', []);
  const shape = useFrameShape();
  const frameEls = useRef<(HTMLDivElement | null)[]>([null, null]);
  /** the 3D riders' name chips, placed under each rider's base every frame */
  const chipEls = useRef<(HTMLDivElement | null)[]>([null, null]);
  const [frameSrc, setFrameSrc] = useState<{ image: string; title: string; meta: string }[]>([{ image: '', title: '', meta: '' }, { image: '', title: '', meta: '' }]);
  /** the post's creator (their mini on their Bati) arrives and leaves with the frame (client 2026-12-18: the default); ?showauthor=off = the name chip only */
  const withAuthor = useMemo(() => new URLSearchParams(window.location.search).get('showauthor') !== 'off', []);
  /** the creator as a live 3D figure in the stage (default); ?showrider=bake = the old 2D bake for comparison */
  const rider3d = useMemo(() => withAuthor && new URLSearchParams(window.location.search).get('showrider') !== 'bake', [withAuthor]);
  const [minis, setMinis] = useState<Record<string, string>>({});

  // the stage (one WebGL context; the meadow is closed while we sit here)
  useEffect(() => {
    const s = createStage(host.current!, { trees, reduced, domFrames, fast, seat, rider3d, homeStage, dive });
    stage.current = s;
    const dropHandle = setHandle('__showtime', { send, stage: s, queue: () => queue.current });
    return () => {
      dropHandle();
      // (R132 perf: the dispose ends with a forced context loss, a long task: stop drawing now, dispose once the way out has played)
      s.pause();
      stage.current = null;
      const later = () => s.dispose();
      const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      window.setTimeout(() => (ric ? ric(later, { timeout: 2500 }) : later()), 1800);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!domFrames) return;
    let raf = 0;
    const D0 = 200;
    const box = frameBox(D0);
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const ps = stage.current?.framePoses() ?? [];
      for (const p of ps) {
        const el = frameEls.current[p.slot];
        if (!el) continue;
        const ch = chipEls.current[p.slot];
        if (ch) {
          const on = p.visible && p.alpha > 0.3 && !!p.rider;
          ch.style.visibility = on ? 'visible' : 'hidden';
          if (on && p.rider) (ch.style.opacity = String(Math.min(1, (p.alpha - 0.3) / 0.5))), (ch.style.transform = `translate(${p.rider.x}px, ${p.rider.y + 4}px) translateX(-50%)`);
        }
        if (!p.visible || p.alpha <= 0.01) {
          el.style.visibility = 'hidden';
          continue;
        }
        const k = p.d / D0;
        el.style.visibility = 'visible';
        el.style.opacity = String(p.alpha);
        el.style.transform = `translate(${p.x - box.w / 2}px, ${p.y - D0 * FRAME_GEO.ring.cy}px) rotate(${-p.rot}rad) scale(${k})`;
      }
      // the DOM pieces the creator rider's face must stay clear of (the title plate, the for-sale 8 disc), for the stage's layout
      for (const p of ps) {
        const el = frameEls.current[p.slot];
        const rects: { x: number; y: number; w: number; h: number }[] = [];
        if (el && p.visible && p.alpha > 0.01)
          for (const q of el.querySelectorAll('[data-testid=winged-frame-plate], [data-testid=sale-eight]')) {
            const r = q.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) rects.push({ x: r.left, y: r.top, w: r.width, h: r.height });
          }
        stage.current?.setKeepOut(p.slot, rects, el?.dataset.img ?? '');
      }
      setFrameSrc((cur) => (ps.length && ps.some((p, i) => p.image !== cur[i]?.image || p.title !== cur[i]?.title || p.meta !== cur[i]?.meta) ? ps.map((p) => ({ image: p.image, title: p.title, meta: p.meta })) : cur));
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [domFrames]);
  useEffect(() => {
    const r = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', r);
    return () => window.removeEventListener('resize', r);
  }, []);

  // the content, the queue, then sit down
  useEffect(() => {
    let off = false;
    if (flags.resetSeen) resetSeen();
    seen.current = loadSeen();
    void (async () => {
      let q: ShowQueue;
      if (sortRef.current) {
        // sorting: exactly the run's works, no provider, no freshness filter (the entry below is the same cinematic dive / sit as any sitting)
        q = createSortQueue(sortRef.current.items);
      } else {
        const now = Date.now();
        let pools: ShowPools = await provider.load({ planet: provider.planet, selfId: SELF_ID, now, pushed, dachi, treeFlyers });
        if (flags.noDachi) pools = { ...pools, dachi: [] };
        if (flags.empty) pools = { dachi: [], oshi: [], oshiTree: [] };
        if (off) return;
        pools = poolsFor(source, pools);
        q = createShowQueue(pools, { now: () => Date.now(), selfId: SELF_ID, seen: () => seen.current, bumpers: false });
        // (owner 2026-12-19: no words on sitting down: no 「ダチの投稿」 bumper cards between the segments; the order is unchanged)
      }
      queue.current = q;
      send({ type: 'START' });
      if (dive) {
        // the cinematic entry: tell the plaza we are drawn, wait until it has closed (we are on screen), then swing into the seat
        await stage.current?.ready();
        if (off) return;
        // (drawn once: idle until the plaza has handed over, so the two scenes never render in the same frames)
        stage.current?.idle(true);
        onReady?.();
        while (!revealedRef.current && !off) await new Promise((r) => setTimeout(r, 30));
        if (off) return;
        stage.current?.idle(false);
        await stage.current?.sit(DIVE.swing * diveSlowOf(window.location.search));
      } else await stage.current?.sit(1500);
      if (off) return;
      send({ type: 'ENTERED' });
      if (!q.size()) setEmpty(true);
      else setEntry(q.current());
    })();
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // show the current entry
  useEffect(() => {
    const s = stage.current;
    if (!entry || !s) return;
    setSettled(false);
    entryAt.current = performance.now();
    const out = pendingOut.current;
    pendingOut.current = null;
    let off = false;
    if (entry.kind === 'item') {
      const it = entry.item;
      const n = shown.current++;
      remain.current = flags.itemMs;
      // a song planet (Mercury, owner 12/19): each post plays its chorus (~15 s; for sale: the 5 s teaser), and the post stays at least
      // that long before the auto-advance; a keep or a skip moves on at once (the next chorus replaces it). Full songs: rooms and the Moon
      const smp = currentPlanet().sample;
      if (smp) {
        const sec = isForSale(it.price) ? smp.saleSec : smp.showSec;
        remain.current = Math.max(remain.current, sec * 1000);
        void playSong(it.image, { kind: 'sample', sec });
      }
      seen.current = markSeen(seen.current, it.id);
      audio.event({ type: 'post', id: it.id });
      const meta = JSON.stringify({ m: authorMember(it.authorId), n: it.authorName, s: it.price ?? null, id: it.id });
      if (withAuthor && !rider3d) void s.authorCard(authorMember(it.authorId)).then((u) => u && setMinis((c) => (c[authorMember(it.authorId)] ? c : { ...c, [authorMember(it.authorId)]: u })));
      void s.show(it.image, fxOf(n, flags.fx), it.title, meta, out?.how, out?.keepTo).then(() => !off && setSettled(true));
      // the next post's picture, ahead
      const nx = queue.current?.entries()[queue.current.index() + 1];
      if (nx?.kind === 'item') (s.preload(nx.item.image), withAuthor && rider3d && s.preloadRider(authorMember(nx.item.authorId)));
      else {
        const nn = queue.current?.entries()[queue.current.index() + 2];
        if (nn?.kind === 'item') s.preload(nn.item.image);
      }
    } else {
      remain.current = flags.bumperMs;
      stopSong();
      playSe('transition');
      audio.event({ type: 'segment', source: entry.source ?? '' });
      void s.clear();
      setSettled(true);
    }
    return () => {
      off = true;
    };
  }, [entry, tick, flags, audio]);
  useEffect(() => () => stopSong(450), []);

  useEffect(() => {
    if (!settled || entry?.kind !== 'item' || hint) return;
    let seenHint = false;
    try { seenHint = localStorage.getItem(HINT_KEY) === '1' || new URLSearchParams(window.location.search).get('showhint') === '0'; } catch { /* no storage */ }
    if (seenHint && new URLSearchParams(window.location.search).get('showhint') !== '1') return;
    setHint('side');
    const t1 = window.setTimeout(() => setHint((h) => (h ? 'down' : h)), 3400);
    const t2 = window.setTimeout(hintDone, 6800);
    return () => (window.clearTimeout(t1), window.clearTimeout(t2));
    // once: the first settled post
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled]);
  const go = useCallback((dir: 1 | -1, how?: ShowOut, keepTo?: { x: number; y: number }) => {
    const q = queue.current;
    if (!q || !q.size()) return;
    pendingOut.current = how ? { how, keepTo } : null;
    const e = dir > 0 ? q.next() : q.prev();
    setEntry(e);
    setTick((t) => t + 1);
  }, []);

  // keyboard / remote / wheel (input parity): right / left = next / previous, Enter or Space = open the card, Esc = leave; the card handles its own keys
  useKeyNav({
    onDir: (d) => { if (sortRef.current) { if (d === 'right' || d === 'down') (playSe('swipe'), dropNow('skip-left')); return; } if (d === 'right' || d === 'down') (playSe('swipe'), go(1, fast ? 'skip-left' : undefined), showUi()); else if (d === 'left' || d === 'up') (playSe('swipe'), go(-1), showUi()); },
    onEnter: () => { if (!item || stRef.current.phase === 'entering' || stRef.current.phase === 'exiting') return; if (fast) keepNow(); else if (settled) (send({ type: 'OPEN_CARD' }), setCard(item)); },
    onEsc: () => void leave(),
  }, !card);

  // the clock: counts only while playing (and only once the picture has arrived)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (sortRef.current || !ticking(stRef.current) || !settled || card) return;
      remain.current -= 100;
      if (remain.current <= 0) go(1);
    }, 100);
    return () => window.clearInterval(id);
  }, [settled, card, go]);

  // pause only while the tab is hidden (ambient: no other timeouts)
  useEffect(() => {
    const v = () => send({ type: document.hidden ? 'PAUSE' : 'RESUME', reason: 'hidden' });
    document.addEventListener('visibilitychange', v);
    return () => document.removeEventListener('visibilitychange', v);
  }, []);
  useEffect(() => {
    audio.setActive(st.phase === 'playing');
  }, [st.phase, audio]);
  useEffect(() => () => audio.dispose(), [audio]);
  useEffect(() => {
    if (!debug) return;
    const id = window.setInterval(() => {
      const s = stage.current?.stats();
      if (s) setStats(`fps ${Math.round(s.fps)} / ${s.calls} calls / ${(s.tris / 1000).toFixed(1)}k tris / dpr ${s.dpr}`);
    }, 500);
    return () => window.clearInterval(id);
  }, [debug]);

  const showUi = useCallback(() => {
    setUi(true);
    window.clearTimeout(uiTimer.current);
    uiTimer.current = window.setTimeout(() => setUi(false), 3000);
  }, []);
  const flash = (s: string) => {
    setToast(s);
    window.setTimeout(() => setToast((t) => (t === s ? '' : t)), 2200);
  };
  /**
   * fast sorting: keep the shown post (FINAL, no undo) and bring the next at once. Guards: a tap in the first 120 ms of a post is ignored (it was
   * meant for the one before); the same post is never kept twice; a wrapped for-sale post is never kept or bought by a tap (only its unwrap chip).
   */
  function keepNow() {
    if (!item || performance.now() - entryAt.current < 120) return;
    if (isForSale(item.price) && !unwrapped.has(item.id)) return void playSe('cancel');
    if (sortRef.current) {
      // sorting: keep it (a bought work stays bought), then the next at once; the last one stands you up
      sortRef.current.onKeep(item);
      audio.event({ type: 'keep', id: item.id });
      playSe('confirm');
      setKick((k) => ({ n: (k?.n ?? 0) + 1, total: queue.current ? queue.current.size() - queue.current.index() - 1 : 0 }));
      window.clearTimeout(kickTimer.current);
      kickTimer.current = window.setTimeout(() => setKick(null), 1300);
      return advance('keep', { x: 36, y: 42 });
    }
    const already = keptNow.current.has(item.id) || loadKept().includes(keptKey(item.id));
    let total = 0;
    if (!already) {
      keptNow.current.add(item.id);
      total = syncKept(SCENE, [item.id]);
      audio.event({ type: 'keep', id: item.id });
      playSe('confirm');
    } else total = loadKept().length;
    setKick((k) => ({ n: (k?.n ?? 0) + 1, total }));
    window.clearTimeout(kickTimer.current);
    kickTimer.current = window.setTimeout(() => setKick(null), 1300);
    go(1, 'keep', { x: 36, y: 42 });
  }
  /** sorting: the next work, or stand up when that was the last one */
  function advance(how: ShowOut, keepTo?: { x: number; y: number }) {
    const q = queue.current as ReturnType<typeof createSortQueue> | null;
    if (q && q.atEnd()) return void leave();
    go(1, how, keepTo);
  }
  /** sorting: throw the shown work away (it leaves Bluena), then the next */
  function dropNow(how: ShowOut) {
    if (!item || performance.now() - entryAt.current < 120) return;
    sortRef.current?.onDrop(item);
    advance(how);
  }
  const leave = useCallback(async () => {
    if (stRef.current.phase === 'exiting' || stRef.current.phase === 'idle') return;
    send({ type: 'EXIT' });
    setCard(null);
    audio.event({ type: 'leave' });
    if (dive) onLeaving?.();
    await stage.current?.stand(dive ? DIVE.rise * diveSlowOf(window.location.search) : 1100);
    send({ type: 'EXITED' });
    onExit();
  }, [audio, onExit, dive, onLeaving]);

  const item = entry?.kind === 'item' ? entry.item : null;
  const fr = frameRadiusFor(size.w, size.h);
  // the controls keep the screen class's tap minimum (TV 72 css px, seen from the sofa across the room); phones and iPads keep their sizes
  // (from the size known at the first render: the hook's first value is the phone's, which a screen check right after the seat-down saw on TV)
  const tk0 = useScreenClass();
  const tk = useMemo(() => (new URLSearchParams(window.location.search).has('screen') ? tk0 : tokensFor(size.w, size.h)), [tk0, size.w, size.h]);
  const B = (n: number) => Math.max(n, tk.tapMin);
  const G = (n: number) => Math.round((26 * B(n)) / n);
  // the control row sits under the title plate; where the frame fills the height (TV, wide), it stands as a column at the right edge
  const plateBottom = fr.cy + fr.r * 1.62;
  const rowTop = Math.max(size.h * 0.8 - B(52), plateBottom);
  // (portrait phones and iPads keep their row exactly as before)
  const portrait = tk.cls === 'phone' || tk.cls === 'phone-s' || tk.cls === 'tablet';
  const ctlRow: React.CSSProperties = portrait || rowTop + B(52) + 12 <= size.h
    ? { position: 'absolute', left: 0, right: 0, bottom: `max(${Math.round(size.h * 0.2)}px, env(safe-area-inset-bottom))`, ...(!portrait && size.h * 0.8 - B(52) < plateBottom ? { bottom: undefined, top: plateBottom } : {}), display: 'flex', justifyContent: 'center', gap: 18 }
    : { position: 'absolute', right: Math.max(24, tk.gutter), top: '50%', transform: 'translateY(-50%)', display: 'flex', flexDirection: 'column', gap: 18 };
  const visit = () => {
    if (!item) return;
    // every creator has a plaza (owner 12/19): a ダチ by their key, anyone else by their name (lib/planet/plazas.ts userIdOfName)
    const key = item.gardenKey ?? (item.authorId !== 'me' && item.authorName ? `u:${item.authorName}` : null);
    if (key && onVisit) return onVisit(key);
    flash('この人のところへは、まだ行けないよ');
  };

  // gestures on the whole screen
  const down = useRef<{ x: number; y: number; t: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    // a tap during the cinematic entry / exit skips the move (lib/showtime/dive.ts)
    if (dive && (st.phase === 'entering' || st.phase === 'exiting')) return void stage.current?.hurry();
    down.current = { x: e.clientX, y: e.clientY, t: performance.now() };
  };
  const onUp = (e: React.PointerEvent) => {
    const d = down.current;
    down.current = null;
    if (!d || st.phase === 'entering' || st.phase === 'exiting' || card) return;
    if (hint) hintDone();
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.abs(dy) > 90 && dy > Math.abs(dx) * 1.2) return void leave();
    if (fast) {
      // fast sorting: any swipe (but down) = not wanted: thrown that way, the next comes at once
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.2) return (playSe('swipe'), sortRef.current ? dropNow(dx < 0 ? 'skip-left' : 'skip-right') : go(1, dx < 0 ? 'skip-left' : 'skip-right'));
      if (dy < -70 && -dy > Math.abs(dx) * 1.2) return (playSe('swipe'), sortRef.current ? dropNow('skip-up') : go(1, 'skip-up'));
    } else if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.2) return (playSe('swipe'), go(dx < 0 ? 1 : -1), showUi());
    if (Math.hypot(dx, dy) > 14) return;
    // fast: a tap on the round picture keeps it (the next comes at once)
    if (fast && item && Math.hypot(e.clientX - fr.cx, e.clientY - fr.cy) < fr.r * 0.95) return keepNow();
    // slow: a tap on the round picture opens card A
    if (item && settled && Math.hypot(e.clientX - fr.cx, e.clientY - fr.cy) < fr.r * 0.95) {
      send({ type: 'OPEN_CARD' });
      setCard(item);
      return;
    }
    if (ui) (setUi(false), window.clearTimeout(uiTimer.current));
    else showUi();
  };
  const stop = (e: React.PointerEvent) => e.stopPropagation();
  const wrappedNow = !!item && isForSale(item.price) && !unwrapped.has(item.id);
  const unwrap = () => {
    if (!item || !wrappedNow) return;
    playSe('reward');
    void onPurchase({ id: item.id, price: item.price });
    if (sortRef.current) void sortRef.current.onBuy(item);
    setUnwrapped((u) => new Set(u).add(item.id));
    remain.current = flags.itemMs;
  };
  const paused = st.hold.includes('user');
  const keptSet = useMemo(() => new Set(loadKept()), [card]); // eslint-disable-line react-hooks/exhaustive-deps
  const playing = st.phase !== 'entering' && st.phase !== 'exiting' && st.phase !== 'idle';

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#c4bdf0', touchAction: 'none', userSelect: 'none', fontFamily: FONT }} data-testid="showtime" data-phase={st.phase} data-entry={entry ? (entry.kind === 'item' ? `item:${entry.item.source}:${entry.item.id}` : `bumper:${entry.bumper}`) : 'none'} onPointerDown={onDown} onPointerUp={onUp}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />
      {domFrames && (
        <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', visibility: card ? 'hidden' : 'visible' }}>
          <style>{FRAME_CSS}</style>
          {[0, 1].map((i) => (
            <div key={i} ref={(el) => { frameEls.current[i] = el; }} data-testid={`show-frame-${i}`} data-img={frameSrc[i]?.image ?? ''} style={{ position: 'absolute', left: 0, top: 0, transformOrigin: `${frameBox(200).w / 2}px ${200 * FRAME_GEO.ring.cy}px`, visibility: 'hidden', willChange: 'transform, opacity' }}>
              {frameSrc[i]?.image && <WingedContainer d={200} src={frameSrc[i].image} title={frameSrc[i].title} shape={shape} theme={planetTheme()} speed={0.6} delay={i * 0.2} bob={false} sale={saleOf(frameSrc[i].meta)} unwrap={unwrappedOf(frameSrc[i].meta, unwrapped)} />}
              {withAuthor && frameSrc[i]?.meta && (() => {
                const a = JSON.parse(frameSrc[i].meta) as { m: string; n: string };
                const u = minis[a.m];
                // 3D: the figure is drawn by the stage beside the ring's lower left; only its name chip rides here, under it
                if (rider3d) return null; // the 3D rider's name chip is placed from the stage (below)
                // the creator rides in beside the frame's lower left (inside the frame's box, so it arrives, floats and leaves with it)
                return u ? (
                  <div data-testid="show-author-mini" style={{ position: 'absolute', left: -22, top: 104, width: 124, textAlign: 'center' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={u} alt="" draggable={false} style={{ width: 124, height: 124, display: 'block', animation: 'wf-bob 2.6s ease-in-out infinite alternate' }} />
                    <div style={{ marginTop: -6, display: 'inline-block', padding: '2px 8px', borderRadius: 99, background: `${PAPER}ee`, color: INK, font: `${titleWeight(planetTheme())} 11px ${titleFamily(planetTheme())}`, boxShadow: '0 1px 0 #d8c8e0', whiteSpace: 'nowrap' }}>{a.n}</div>
                  </div>
                ) : null;
              })()}
            </div>
          ))}
        </div>
      )}
      <style>{`@keyframes st-in{from{opacity:0;transform:translate(-50%,-50%) scale(.94)}to{opacity:1;transform:translate(-50%,-50%) scale(1)}}@keyframes st-brush{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}@keyframes st-chip{from{opacity:0;transform:translate(-50%,6px)}to{opacity:1;transform:translate(-50%,0)}}`}</style>

      {domFrames && rider3d && [0, 1].map((i) => {
        let n = '';
        try { n = (JSON.parse(frameSrc[i]?.meta || '{}') as { n?: string }).n ?? ''; } catch { /* none */ }
        return (
          <div key={`chip${i}`} ref={(el) => { chipEls.current[i] = el; }} data-testid={`show-author-chip-${i}`} aria-hidden style={{ position: 'absolute', left: 0, top: 0, visibility: 'hidden', pointerEvents: 'none', padding: '2px 10px', borderRadius: 99, background: `${PAPER}ee`, color: INK, font: `${titleWeight(planetTheme())} 13px ${titleFamily(planetTheme())}`, boxShadow: '0 1px 0 #d8c8e0', whiteSpace: 'nowrap' }}>{n}</div>
        );
      })}
      {/* the author: a small name chip under the picture (with its source as a tiny tag) */}
      {item && settled && playing && !card && !withAuthor && (
        <div key={item.id} data-testid="show-author" style={{ position: 'absolute', left: '50%', top: Math.min(fr.cy + fr.r * 1.36, size.h - 46), transform: 'translateX(-50%)', display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', borderRadius: 99, background: `${PAPER}e8`, color: INK, font: `${titleWeight(planetTheme())} 15px ${titleFamily(planetTheme())}`, boxShadow: '0 2px 0 #d8c8e0', animation: 'st-chip .4s both', pointerEvents: 'none', whiteSpace: 'nowrap' }}>
          {item.authorName}
          {entry?.kind === 'item' && entry.lead !== item.source && <span style={{ font: `700 11px ${FONT}`, color: '#8a74a0' }}>{SOURCE_TAG[item.source]}</span>}
        </div>
      )}

      {/* the bumper between segments: a painted paper banner */}
      {entry?.kind === 'bumper' && playing && (
        <div key={`${entry.bumper}${entry.round}${tick}`} data-testid="show-bumper" style={{ position: 'absolute', left: '50%', top: fr.cy, transform: 'translate(-50%,-50%)', width: Math.min(size.w * 0.86, 520), textAlign: 'center', animation: 'st-in .5s both', pointerEvents: 'none' }}>
          <div style={{ position: 'relative', padding: '22px 18px', animation: 'st-brush .7s .05s both' }}>
            <svg viewBox="0 0 400 110" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} aria-hidden>
              <path d="M8 30 C60 8 140 18 200 12 C270 6 340 16 394 24 C400 50 398 76 390 92 C320 104 250 96 196 102 C130 108 60 100 10 92 C2 70 4 48 8 30Z" fill="#fbf1de" stroke="#cdb48a" strokeWidth="2" />
              <path d="M30 86 C120 92 260 84 372 88" stroke="#e2c99a" strokeWidth="5" strokeLinecap="round" fill="none" opacity=".55" />
            </svg>
            <div style={{ position: 'relative', color: '#4a3a2a', font: `900 26px ${FONT}`, letterSpacing: 1 }}>{entry.text}</div>
            {entry.sub && <div style={{ position: 'relative', marginTop: 6, color: '#7a6450', font: `700 13px ${FONT}` }}>{entry.sub}</div>}
          </div>
        </div>
      )}

      {/* the empty state: calm words and the way home */}
      {empty && playing && (
        <div data-testid="show-empty" onPointerDown={stop} onPointerUp={stop} style={{ position: 'absolute', left: '50%', top: '42%', transform: 'translate(-50%,-50%)', width: Math.min(size.w * 0.84, 460), textAlign: 'center', padding: '26px 20px', borderRadius: 28, background: `${PAPER}f0`, boxShadow: '0 3px 0 #d8c8e0', color: INK, animation: 'st-in .5s both' }}>
          <div style={{ font: `900 20px ${FONT}` }}>いまは あたらしい投稿が ないみたい</div>
          <div style={{ marginTop: 8, font: `700 13px ${FONT}`, color: '#8a74a0' }}>しばらく お庭をながめていよう</div>
          <button onClick={() => void leave()} style={{ marginTop: 16, display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 18px 8px 12px', borderRadius: 99, background: '#fff', border: `2px solid ${INK}22`, boxShadow: '0 2px 0 #d8c8e0', color: INK, font: `800 15px ${FONT}`, minHeight: B(44) }}>
            <Glyph k="home" />
            ホームにもどる
          </button>
        </div>
      )}

      {/* the controls: icons only, they fade in on a tap and out after 3 s */}
      {hint && playing && !card && (
        <div aria-hidden data-testid="show-hint" data-kind={hint} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          <style>{HAND_CSS + '@keyframes st-hdown{0%{transform:translateY(-40px);opacity:0}20%{opacity:1}80%{opacity:1}100%{transform:translateY(54px);opacity:0}}'}</style>
          {hint === 'side' ? (
            <SwipeHint kind="side" x={size.w / 2} y={Math.min(size.h - 120, fr.cy + fr.r * 1.75)} />
          ) : (
            <>
              <div style={{ position: 'absolute', left: size.w / 2 - 27, top: Math.min(size.h - 170, fr.cy + fr.r * 1.55), animation: 'st-hdown 1.5s ease-in-out infinite' }}><HandIcon /></div>
              <DownChevron bottom="max(18px, env(safe-area-inset-bottom))" />
            </>
          )}
        </div>
      )}
      {/* fast sorting: the pouch shows for a moment when a post is kept (+1 and a few brush dabs) */}
      {kick && (
        <div key={kick.n} data-testid="show-pouch" style={{ position: 'absolute', left: 12, top: 'max(14px, env(safe-area-inset-top))', width: 56, height: 56, pointerEvents: 'none' }}>
          <style>{THUMB_CSS + '@keyframes st-pp{0%{transform:scale(.7)}40%{transform:scale(1.12)}100%{transform:scale(1)}}@keyframes st-plus1{0%{opacity:0;transform:translateY(6px)}25%{opacity:1;transform:none}100%{opacity:0;transform:translateY(-12px)}}@media (prefers-reduced-motion: reduce){[data-testid=show-pouch] *{animation:none!important}}'}</style>
          <div style={{ width: 56, height: 56, borderRadius: 99, background: PAPER, border: `2px solid ${INK}22`, boxShadow: '0 2px 0 #d8c8e0', display: 'grid', placeItems: 'center', animation: 'st-pp .3s ease-out both' }}>
            <BluenaMark size={47} />
          </div>
          <span style={{ position: 'absolute', right: -8, bottom: -4, minWidth: 20, height: 20, borderRadius: 99, background: '#f4a98a', color: '#fff', font: '800 12px system-ui', display: 'grid', placeItems: 'center', padding: '0 5px', border: `2px solid ${PAPER}` }}>{kick.total}</span>
          <span style={{ position: 'absolute', left: 60, top: 14, padding: '2px 8px', borderRadius: 99, background: '#f4a98a', color: '#fff', font: '900 14px system-ui', border: `2px solid ${PAPER}`, animation: 'st-plus1 .9s ease-out both' }}>+1</span>
          <BrushDabs cx={28} cy={28} r={28} n={12} seed={kick.n + 5} />
        </div>
      )}
      {/* a wrapped for-sale post: tapping the picture does nothing; only this chip unwraps it (the mock purchase) */}
      {fast && wrappedNow && playing && !card && (
        <button aria-label="ひらく" data-testid="show-unwrap" onPointerDown={stop} onPointerUp={stop} onClick={unwrap} style={{ ...roundBtn, position: 'absolute', left: fr.cx + fr.r * 0.78, top: fr.cy + fr.r * 0.62, width: B(50), height: B(50) }}>
          <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden><rect x="4" y="9" width="16" height="11" rx="2" fill="#f6d9a8" stroke={INK} strokeWidth="2" /><path d="M12 9v11M4 13h16" stroke={INK} strokeWidth="2" /><path d="M12 9c-1-3-5-4-5-1s5 1 5 1zm0 0c1-3 5-4 5-1s-5 1-5 1z" fill="#f4a98a" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" /></svg>
        </button>
      )}
      {/* (owner 2026-12-19: no source label at the top either: the tree seat plays that tree's posts without naming it) */}
      <div data-testid="show-controls" data-on={ui ? 1 : 0} style={{ position: 'absolute', inset: 0, opacity: ui && playing && !card ? 1 : 0, transition: 'opacity .35s', pointerEvents: 'none' }}>
        {/* swipe down = stand up: a soft chevron at the top while the controls show */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: 'max(16px, env(safe-area-inset-top))', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
          <svg width="40" height="22" viewBox="0 0 44 26" aria-hidden><path d="M6 6l16 13L38 6" fill="none" stroke="#fff6de" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /><path d="M6 6l16 13L38 6" fill="none" stroke="#6b4a2e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity=".6" /></svg>
        </div>
        <button aria-label="とじる" data-testid="show-close" onPointerDown={stop} onPointerUp={stop} onClick={() => void leave()} style={{ ...roundBtn, position: 'absolute', top: 'max(14px, env(safe-area-inset-top))', right: 14, width: B(46), height: B(46), pointerEvents: ui ? 'auto' : 'none' }}><Glyph k="close" px={G(46)} /></button>
        <div style={{ ...ctlRow, display: sorting ? 'none' : ctlRow.display }}>
          {[
            ['prev', () => go(-1)],
            [paused ? 'play' : 'pause', () => send({ type: 'TOGGLE' })],
            ['next', () => go(1)],
          ].map(([k, f]) => (
            <button key={k as string} aria-label={k as string} data-testid={`show-${k}`} onPointerDown={stop} onPointerUp={stop} onClick={() => ((f as () => void)(), showUi())} style={{ ...roundBtn, width: B(52), height: B(52), pointerEvents: ui ? 'auto' : 'none' }}><Glyph k={k as 'prev'} px={G(52)} /></button>
          ))}
          {item && <button aria-label="この人のところへ" data-testid="show-garden" onPointerDown={stop} onPointerUp={stop} onClick={visit} style={{ ...roundBtn, width: B(52), height: B(52), pointerEvents: ui ? 'auto' : 'none' }}><Glyph k="garden" px={G(52)} /></button>}
        </div>
      </div>
      {paused && playing && !ui && !card && (
        <div aria-hidden style={{ position: 'absolute', top: 'max(16px, env(safe-area-inset-top))', left: 16, opacity: 0.7 }}><Glyph k="pause" /></div>
      )}

      {card && (
        <ShowtimeCard
          item={card}
          cx={fr.cx}
          cy={fr.cy}
          d={Math.round(fr.r * 2)}
          kept={keptSet.has(keptKey(card.id))}
          onKeep={(id) => (syncKept(SCENE, [id]), audio.event({ type: 'keep', id }))}
          onClose={() => (setCard(null), send({ type: 'CLOSE_CARD' }))}
          onSkip={() => (setCard(null), send({ type: 'CLOSE_CARD' }), go(1))}
        />
      )}
      {toast && <div style={{ position: 'absolute', top: '16%', left: '50%', transform: 'translateX(-50%)', padding: '8px 16px', borderRadius: 99, background: `${PAPER}f2`, color: INK, font: `800 14px ${FONT}`, boxShadow: '0 2px 0 #d8c8e0', whiteSpace: 'nowrap', pointerEvents: 'none' }}>{toast}</div>}
      {debug && stats && <div data-testid="show-stats" style={{ position: 'absolute', left: 10, bottom: 10, padding: '4px 8px', borderRadius: 8, background: '#fff8', font: '600 11px system-ui', color: '#333', pointerEvents: 'none' }}>{stats}</div>}
    </div>
  );
}
