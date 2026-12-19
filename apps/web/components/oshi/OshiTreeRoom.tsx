'use client';

import { BluenaMark } from '@/components/bluena/BluenaMark';
import { useKeyNav } from '@/lib/input/parity';
import { useEffect, useMemo, useRef, useState } from 'react';
import { playSe } from '@/lib/brushui/sound';
import { EXIT_PULL_PX, layoutFor, snapFloor } from '@/lib/interior/ring';
import { keepToInbox, loadSettings, saveSettings } from '@/lib/interior/store';
import { bestAndRotating, galleryOf, isLongExit, startFloor, type OshiPost, type Selector } from '@/lib/oshi/gallery';
import { planetFeeds, toOshiPost } from '@/lib/planet/feeds';
import { setFrameShape, useFrameShape } from '@/lib/frame/shape';
import { FRAME_CSS, FRAME_GEO, THEMES, WingedContainer, themeOf } from '@/components/frame';
import { titleFamily, titleWeight } from '@/components/frame/fonts';
import { BrushDabs, THUMB_CSS } from '@/components/meadow/cutin/ThumbRing';
import { createRoomScene, type Rect, type RoomApi } from '@/components/interior/roomScene';
import { InteriorCard } from '@/components/interior/InteriorCard';
import { DownChevron, HAND_CSS, SwipeHint } from '@/components/interior/Hand';
import { FONT, Glyph, INK, PAPER, ShapeCorner, hudScale } from '@/components/interior/ui';
import { currentPlanet, planetTheme } from '@/lib/planet/current';
import { isForSale } from '@/lib/work/sale';
import { playSong, stopSong } from '@/lib/planet/songPlayer';
import { SongLyric } from '@/components/frame/SongLyric';

/**
 * Inside an OSHI TREE (design/spec/oshi-tree-gallery.md): the tree's curated gallery, built on the My Tree room engine
 * (components/interior/roomScene: carousel ring per floor, the winged frame kit, the shared round / square setting).
 * Outside, the butterflies round the tree are the newest posts (collect); inside are the tree's best 88 (enjoy), on floors by popularity:
 * the TOP floor holds the best. No rank numbers anywhere (client). Read-only: no edit, pin or move.
 *   entering: the room opens at the entrance floor and RISES floor by floor to the top (a reveal; a touch skips to the top; reduced
 *     motion jumps there)
 *   swipe sideways = turn; swipe DOWN = the floor above, UP = the floor below; push UP past the lowest floor = out; from ANY floor a long
 *     upward pull (half the screen) = out at once (so leaving never takes many swipes)
 *   tap a side work = to the front; tap the front work = card A (tap = keep to Bluena, no undo; swipe = away)
 *   no flyers inside (owner 12/19): the room shows only the ring of the 88 curated works; fresh posts are seen in the plaza / sky / Showtime
 *   one 推す heart (top right); the tree's uchiwa word hangs at the entrance (shown on entering and on the entrance floor)
 *   long-press the room = round / square (the shared setting)
 * Lab: /lab/trip-jupiter?world=meadow&start=oshitree&tree=ramen[&debug=1]
 */
const PX_PER_SLOT = 105;
const PX_PER_FLOOR = 300;
const LONG_MS = 450;
const wordCss = () => {
  const w = themeOf(planetTheme()).font?.word;
  return w ? `@font-face{font-family:'${w.family}';src:url(${w.url}) format('woff2');font-display:swap}` : '';
};
const wordFamily = () => `'${themeOf(planetTheme()).font?.word.family ?? 'JupiterWord'}','Zen Maru Gothic',sans-serif`;

export type OshiTreeProps = {
  treeId: string;
  word: string;
  crown: string;
  pushed: boolean;
  onPush: () => void;
  onExit: () => void;
  member?: string;
  /** the tree's posts (default: the lab mock) and the selector of the 88 (default: 44 best by keeps + 44 rotating) */
  posts?: OshiPost[];
  select?: Selector;
};

/** the skylight exit's length (roomScene exitWindow; lab ?cinems= stretches both for frame captures) */
const CINE_MS = (typeof window !== 'undefined' && Number(new URLSearchParams(window.location.search).get('cinems'))) || 1450;

export function OshiTreeRoom({ treeId, word, crown, pushed, onPush, onExit, member = 'p2', posts: given, select = bestAndRotating }: OshiTreeProps) {
  const now = useMemo(() => Date.now(), []);
  // the current planet's feed (PlanetKit: today Jupiter's mock for every planet)
  const posts = useMemo(() => given ?? planetFeeds().treePosts(treeId, now).map(toOshiPost), [given, treeId, now]);
  const tiers = useMemo(() => galleryOf(posts, now, select), [posts, now, select]);
  const byId = useMemo(() => new Map(posts.map((p) => [p.id, p] as const)), [posts]);
  const shape = useFrameShape();
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<RoomApi | null>(null);
  const [floor, setFloor] = useState(0);
  const topFloor = startFloor(tiers);
  const [pullTop, setPullTop] = useState(0);
  const [front, setFront] = useState<{ floor: number; slot: number } | null>(null);
  const [frontRect, setFrontRect] = useState<Rect | null>(null);
  const [card, setCard] = useState<{ id: string; from: { x: number; y: number } } | null>(null);
  const [kept, setKept] = useState(0);
  const [pull, setPull] = useState(0);
  const [wordOn, setWordOn] = useState(true);
  const [hint, setHint] = useState<'' | 'side' | 'updown'>('');
  const [heartPop, setHeartPop] = useState(0);
  const [stats, setStats] = useState('');
  const debug = useMemo(() => new URLSearchParams(window.location.search).get('debug') === '1', []);
  const seenHints = useRef(loadSettings().hints);
  // the exit through the skylight (owner 12/19): the camera glides to the window, the sashes open, on into the daylight, then the wipe;
  // a touch skips it; reduced motion = a quick fade to daylight
  const [cine, setCine] = useState<'' | 'run' | 'fade'>('');
  const skipCine = useRef<(() => void) | null>(null);
  const left = useRef(false);
  const leave = () => { if (!left.current) (left.current = true), onExit(); };
  const windowExit = () => {
    const a = api.current;
    if (!a || cine) return;
    playSe('transition');
    const reduce = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !a.exitWindow) {
      setCine('fade');
      return void window.setTimeout(leave, 260);
    }
    setCine('run');
    skipCine.current = a.exitWindow(leave);
  };

  // the scene: the tree's colour on the walls; floors named by ranks; it opens on the top floor (the best)
  useEffect(() => {
    const a = createRoomScene(host.current!, { member, tint: crown, tintK: 0.5, numberSigns: false, skylight: true, onFront: setFront, onFloor: setFloor });
    api.current = a;
    a.setShape(shape);
    // no floor names (no rank numbers): the plates stay hidden
    a.setWorks(tiers.map((t) => ({ name: '', items: t.posts.map((p) => ({ id: p.id, image: p.image, price: p.price, wrap: true })) })), { stage: 6 });
    // it opens at the entrance (the bottom floor); the user climbs by swiping (no automatic rise, client R123)
    a.jumpFloor(0);
    return () => {
      a.dispose();
      api.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => api.current?.setShape(shape), [shape]);

  // the tree's word: big on entering, then it rests on the entrance floor
  useEffect(() => {
    const t = window.setTimeout(() => setWordOn(false), 4200);
    return () => window.clearTimeout(t);
  }, []);
  // first visit: the hand hints (shared with My Tree: seen once per viewer)
  useEffect(() => {
    if (seenHints.current || !tiers.length) return;
    let n = 0;
    const t0 = window.setTimeout(() => !seenHints.current && setHint('side'), 1600);
    const id = window.setInterval(() => {
      if (seenHints.current) return void window.clearInterval(id);
      n++;
      setHint(n >= 6 ? '' : n % 2 && tiers.length > 1 ? 'updown' : 'side');
    }, 3200);
    return () => (window.clearTimeout(t0), window.clearInterval(id));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const hintsDone = () => {
    if (seenHints.current) return;
    seenHints.current = true;
    setHint('');
    saveSettings({ hints: true });
  };
  useEffect(() => {
    const id = window.setInterval(() => {
      const a = api.current;
      if (!a) return;
      const f = a.front();
      setFrontRect((prev) => { const r = f ? a.slotRect(f.floor, f.slot) : null; return r && prev && r.x === prev.x && r.y === prev.y && r.w === prev.w && r.h === prev.h ? prev : r; });
      if (debug) {
        const s = a.stats();
        setStats(`fps ${Math.round(s.fps)} / ${s.calls} calls / ${(s.tris / 1000).toFixed(1)}k tris / dpr ${s.dpr} / atlases ${s.atlases} / floors ${tiers.length}`);
      }
    }, 120);
    return () => window.clearInterval(id);
  }, [debug, tiers.length]);

  const cur = tiers[floor];
  const frontPost = front && tiers[front.floor] ? tiers[front.floor].posts[front.slot] ?? null : null;

  // a song planet (Mercury): the room is an enjoy place, so the front work's WHOLE song plays (a for-sale work a visitor has not bought:
  // its 5 s teaser), after a short settle so turning the ring does not stutter; it fades when the front changes or the room closes
  const songKey = frontPost?.id ?? '';
  useEffect(() => {
    const smp = currentPlanet().sample;
    if (!smp || !frontPost) return void stopSong();
    const w = frontPost;
    const t = window.setTimeout(() => void playSong(w.image, isForSale(w.price) ? { kind: 'sample', sec: smp.saleSec } : { kind: 'full' }), 650);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [songKey]);
  useEffect(() => () => stopSong(), []);

  // ---- gestures (the My Tree room's, read-only) ----------------------------------------------------------------------------------
  type G = { x: number; y: number; t: number; id: number; axis: '' | 'h' | 'v'; lx: number; ly: number; lt: number; vx: number; vy: number; f0: number; pick: { floor: number; slot: number } | null; timer: number | null };
  const g = useRef<G | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (card) return;
    hintsDone();
    const a = api.current;
    const pick = a?.pick(e.clientX, e.clientY) ?? null;
    const s: G = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, axis: '', lx: e.clientX, ly: e.clientY, lt: performance.now(), vx: 0, vy: 0, f0: a?.floor() ?? 0, pick, timer: null };
    g.current = s;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);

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
      s.axis = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
    }
    if (s.axis === 'h') a.turnBy(-mx / PX_PER_SLOT);
    else if (s.axis === 'v') {
      // the room follows the finger: down = the floor above; pushing up on the entrance floor = out
      if (s.f0 === 0 && dy < 0) (a.setPull(-dy), setPull(-dy));
      else if (s.f0 === topFloor && dy > 0) {
        // the top floor: one more swipe the same way goes up and out through the skylight
        a.liftBy(my / PX_PER_FLOOR);
        setPullTop(dy);
      } else {
        a.liftBy(my / PX_PER_FLOOR);
        // a long upward pull on a higher floor: the door shows, release = out
        setPull(dy < 0 && isLongExit(dy * 1.4, H) ? EXIT_PULL_PX + 1 : 0);
      }
    }
  };
  const onUp = (e: React.PointerEvent) => {
    const s = g.current;
    g.current = null;
    const a = api.current;
    if (!s || !a) return;
    if (s.timer) clearTimeout(s.timer);
    const dy = e.clientY - s.y;
    if (!s.axis && performance.now() - s.t < LONG_MS) {
      const p = s.pick;
      if (!p) return;
      const fr = a.front();
      if (fr && fr.floor === p.floor && fr.slot === p.slot) openCard(tiers[p.floor]?.posts[p.slot]?.id, a.slotRect(p.floor, p.slot));
      else (playSe('tap'), a.turnTo(p.slot));
      return;
    }
    if (s.axis === 'h') (a.releaseTurn((-s.vx * 1000) / PX_PER_SLOT), playSe('swipe'));
    else if (s.axis === 'v') {
      if (s.f0 === 0 && dy < 0) {
        a.setPull(0);
        setPull(0);
        if (-dy > EXIT_PULL_PX) (playSe('transition'), onExit());
        return;
      }
      if (s.f0 === topFloor && dy > 0) {
        setPullTop(0);
        if (dy > EXIT_PULL_PX * 0.75 || s.vy > 0.6) return void windowExit();
        return void a.goFloor(topFloor);
      }
      if (isLongExit(dy, H)) {
        setPull(0);
        playSe('transition');
        return onExit();
      }
      setPull(0);
      const f = snapFloor(s.f0, -dy, -s.vy, tiers.length);
      if (f !== s.f0) playSe('swipe');
      a.goFloor(f);
    }
  };
  const openCard = (id: string | undefined, r: Rect | null) => {
    if (!id) return;
    playSe('appear');
    api.current?.hideWork(id, true);
    api.current?.setSignsHidden(true);
    setCard({ id, from: r ? { x: r.x + r.w / 2, y: r.y + r.h / 2 } : { x: window.innerWidth / 2, y: window.innerHeight / 2 } });
  };
  const cardPost = card ? byId.get(card.id) ?? null : null;
  // keyboard / remote / wheel (input parity): left / right turn the ring, up / down change floor (down past the entrance floor = out), Enter or Space opens the front work, Esc leaves
  useKeyNav({
    onDir: (d) => {
      const a = api.current, f = a?.front();
      if (!a || !f) return;
      const n = tiers[f.floor]?.posts.length ?? 0;
      if (d === 'left' || d === 'right') n > 1 && a.turnTo((f.slot + (d === 'right' ? 1 : -1) + n) % n);
      else if (d === 'up') f.floor < tiers.length - 1 && (playSe('swipe'), a.goFloor(f.floor + 1));
      else f.floor > 0 ? (playSe('swipe'), a.goFloor(f.floor - 1)) : (playSe('transition'), onExit());
    },
    onEnter: () => { const f = api.current?.front(); if (f) openCard(tiers[f.floor]?.posts[f.slot]?.id, api.current?.slotRect(f.floor, f.slot) ?? null); },
    onEsc: () => (playSe('transition'), onExit()),
  }, !card);
  const push = () => {
    playSe(pushed ? 'cancel' : 'confirm');
    setHeartPop((n) => n + 1);
    onPush();
  };

  const fr = frontRect;
  const top = 'max(12px, env(safe-area-inset-top))';
  const bottom = 'max(12px, env(safe-area-inset-bottom))';
  const W = typeof window !== 'undefined' ? window.innerWidth : 390;
  const H = typeof window !== 'undefined' ? window.innerHeight : 844;
  const hk = hudScale();
  const showWord = true;
  const lay = layoutFor(cur?.posts.length ?? 0);

  return (
    <div
      style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#5d3b1f', touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', fontFamily: FONT }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onContextMenu={(e) => e.preventDefault()}
      data-testid="oshi-room"
      data-tree={treeId}
      data-floor={floor}
      data-floors={tiers.length}
      data-front={frontPost?.id ?? ''}
      data-layout={lay.mode}
      data-cine={cine ? '1' : undefined}
    >
      <style>{THUMB_CSS + HAND_CSS + FRAME_CSS + wordCss() + `@keyframes or-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}@keyframes or-pop{0%{transform:scale(1)}40%{transform:scale(1.3)}100%{transform:scale(1)}}@keyframes or-word{0%{opacity:0;transform:translateY(-10px) rotate(-4deg) scale(.8)}100%{opacity:1;transform:rotate(-3deg)}}@keyframes or-sway{0%,100%{rotate:-3deg}50%{rotate:2deg}}@keyframes or-day{from{opacity:0}to{opacity:1}}[data-cine] > :not([data-keep]):not(style){opacity:0 !important;transition:opacity .3s}`}</style>
      <div ref={host} data-keep style={{ position: 'absolute', inset: 0 }} />
      {cine && (
        <div
          data-keep          style={{ position: 'absolute', inset: 0, zIndex: 40, pointerEvents: 'auto' }}
          onPointerDown={(e) => (e.stopPropagation(), skipCine.current ? skipCine.current() : leave())}
          data-testid="oshi-window-exit"
        >
          {/* the daylight the camera flies into (painted sky wash, no glow); it covers the last third, then the scene wipe takes over */}
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg,#8fc3f2 0%,#cfe2f6 55%,#fde6c8 100%)', opacity: 0, animation: cine === 'fade' ? 'or-day .25s ease-out both' : `or-day ${CINE_MS * 0.34}ms ${CINE_MS * 0.66}ms ease-in both` }} />
        </div>
      )}

      {/* the front work: rank + title on the kit's cream plate, tiny silver dabs (no glow) */}
      {fr && frontPost && !card && (
        <div key={frontPost.id} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          <BrushDabs cx={fr.x + fr.w / 2} cy={fr.y + fr.h / 2} r={Math.max(fr.w, fr.h) * 0.62} n={14} seed={frontPost.id.length * 7 + (front?.slot ?? 0)} />
          {!(frontPost.price != null && frontPost.price > 0) && (() => {
            const D = fr.w, P = FRAME_GEO.plate, th = themeOf(planetTheme()).plate;
            const n = [...frontPost.title].length;
            const fs = Math.max(11, Math.min(D * 0.09, (D * P.w * 0.95) / (Math.max(3, n) * 1.05)));
            return (
              <div style={{ position: 'absolute', left: fr.x + D / 2 - (D * P.w * 1.25) / 2, top: fr.y + D * P.y - 2, width: D * P.w * 1.25, height: D * P.h + 4, borderRadius: 99, background: `linear-gradient(180deg,${th.bg[0]},${th.bg[1]})`, border: `1.5px solid ${th.border}`, boxShadow: '0 2px 3px rgba(80,50,20,.28), inset 0 1px 0 #fff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: th.ink, font: `${titleWeight(planetTheme())} ${fs}px ${titleFamily(planetTheme())}`, whiteSpace: 'nowrap', overflow: 'hidden', animation: 'or-in .3s both' }} data-testid="oshi-front-title">
                {frontPost.title}
              </div>
            );
          })()}
          {/* song planets: the line being sung, one line under the plate (owner 12/19) */}
          <SongLyric cx={fr.x + fr.w / 2} top={fr.y + fr.w * FRAME_GEO.plate.y + fr.w * FRAME_GEO.plate.h + 12} maxW={Math.min(window.innerWidth - 32, fr.w * 1.6)} />
        </div>
      )}

      {/* the tree's word: a painted uchiwa at the entrance (big on entering; it rests on the entrance floor) */}
      <div style={{ position: 'absolute', top: `calc(${top} + 52px)`, left: 0, right: 0, display: 'flex', justifyContent: 'center', pointerEvents: 'none', opacity: showWord && !card ? 1 : 0, transform: wordOn ? `scale(${hk})` : `scale(${0.52 * hk}) translateY(-92px)`, transformOrigin: '50% 0', transition: 'opacity .6s, transform .8s cubic-bezier(.3,1.3,.5,1)' }} data-testid="oshi-word" data-shown={showWord ? '1' : '0'}>
        <div style={{ position: 'relative', width: 132, height: 160, animation: 'or-word .6s .2s both, or-sway 4s 1s ease-in-out infinite', transformOrigin: '50% 100%' }}>
          <div style={{ position: 'absolute', left: 62, top: 112, width: 8, height: 46, borderRadius: 4, background: 'linear-gradient(90deg,#b57b42,#e0a865)' }} />
          <div style={{ position: 'absolute', left: 6, top: 0, width: 120, height: 120, borderRadius: '50%', background: `radial-gradient(circle at 40% 35%, #fffaf0, ${crown}55 80%)`, border: `5px solid ${crown}`, boxShadow: '0 4px 8px rgba(60,35,10,.28), inset 0 0 0 3px #fff6e0', display: 'grid', placeItems: 'center', padding: 10, boxSizing: 'border-box' }}>
            <span style={{ font: `400 ${Math.round(Math.min(36, 92 / Math.max(2, [...word].length) * 1.05))}px ${wordFamily()}`, color: '#3a2410', lineHeight: 1.08, textAlign: 'center', whiteSpace: 'nowrap' }}>{word}</span>
          </div>
        </div>
      </div>

      {/* top-left: the pouch (Bluena); top-right: the one 推す heart */}
      <div style={{ position: 'absolute', top, left: 12, pointerEvents: 'none' }}>
        <div data-interior-pouch style={{ transform: `scale(${hk})`, transformOrigin: '0 0', width: 56, height: 56, borderRadius: 99, background: PAPER, border: `2px solid ${INK}22`, boxShadow: '0 2px 0 #d9c49a', display: 'grid', placeItems: 'center', position: 'relative' }}>
          <BluenaMark size={47} />
          {kept > 0 && <span style={{ position: 'absolute', right: -6, bottom: -4, minWidth: 20, height: 20, borderRadius: 99, background: '#f4a98a', color: '#fff', fontSize: 12, fontWeight: 800, display: 'grid', placeItems: 'center', padding: '0 5px', border: `2px solid ${PAPER}` }}>{kept}</span>}
        </div>
      </div>
      <button aria-label={pushed ? '推すのをやめる' : '推す'} onPointerDown={(e) => e.stopPropagation()} onClick={push} data-testid="oshi-heart" data-on={pushed ? '1' : '0'} style={{ position: 'absolute', top, right: 12, transform: `scale(${hk})`, transformOrigin: '100% 0', width: 48, height: 48, borderRadius: 99, background: PAPER, border: `2px solid ${pushed ? '#e08a74' : `${INK}22`}`, boxShadow: '0 2px 0 #d9c49a', display: 'grid', placeItems: 'center', padding: 0 }}>
        <svg key={heartPop} width="28" height="28" viewBox="0 0 24 24" style={{ animation: heartPop ? 'or-pop .4s both' : 'none' }} aria-hidden>
          <path d="M12 20.6C5.2 15.6 3 12.2 3 9.2 3 6.6 5 4.8 7.4 4.8c1.9 0 3.5 1 4.6 2.7 1.1-1.7 2.7-2.7 4.6-2.7C19 4.8 21 6.6 21 9.2c0 3-2.2 6.4-9 11.4z" fill={pushed ? '#f08a73' : '#fff6de'} stroke={pushed ? '#c4573f' : INK} strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      </button>

      {tiers.length > 1 && (
        <div style={{ position: 'absolute', right: 9, top: '50%', transform: `translateY(-50%) scale(${hk})`, transformOrigin: '100% 50%', display: 'flex', flexDirection: 'column-reverse', alignItems: 'center', gap: 7, pointerEvents: 'none' }} data-testid="oshi-floors">
          {tiers.map((t, i) => (
            <span key={t.floor} style={{ width: i === floor ? 10 : 6, height: i === floor ? 10 : 6, borderRadius: 99, background: i === floor ? '#f2c66a' : `${PAPER}cc`, border: `1.5px solid ${INK}55`, transition: 'all .25s' }} />
          ))}
        </div>
      )}
      {pull > 16 && (
        <div style={{ position: 'absolute', bottom: `calc(${bottom} + 40px)`, left: 0, right: 0, margin: '0 auto', width: 52, height: 52, borderRadius: 99, display: 'grid', placeItems: 'center', background: pull > EXIT_PULL_PX ? '#f7d9a6' : PAPER, border: `2px solid ${INK}33`, transform: `scale(${(0.8 + Math.min(1, pull / EXIT_PULL_PX) * 0.3) * hk})`, pointerEvents: 'none' }} data-testid="oshi-pull">
          <Glyph k="door" size={28} />
        </div>
      )}
      {/* the top floor: the skylight is the way out (a swipe down there goes up through it) */}
      {floor === topFloor && tiers.length > 0 && !card && (pullTop > 16 || !seenHints.current) && (
        <div style={{ position: 'absolute', top: `calc(${top} + 54px)`, left: 0, right: 0, margin: '0 auto', width: 54, height: 54, borderRadius: 99, display: 'grid', placeItems: 'center', background: pullTop > EXIT_PULL_PX * 0.75 ? '#f7d9a6' : `${PAPER}e6`, border: `2px solid ${INK}33`, transform: `scale(${(0.85 + Math.min(1, pullTop / EXIT_PULL_PX) * 0.3) * hk})`, pointerEvents: 'none', zIndex: 3 }} data-testid="oshi-skylight-cue">
          <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden>
            <circle cx="12" cy="12" r="9" fill="#cfe4f6" stroke={INK} strokeWidth="2" />
            <path d="M4 15c3-2 5-2 8 0s5 2 8 0" fill="#9fd46a" stroke="none" />
            <path d="M12 3v18M3 12h18" stroke={INK} strokeWidth="1.6" />
            <path d="M8.5 8.5L12 5l3.5 3.5" fill="none" stroke="#c4573f" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      )}
      {tiers.length === 0 && (
        <div style={{ position: 'absolute', left: 24, right: 24, top: '30%', textAlign: 'center', pointerEvents: 'none' }} data-testid="oshi-empty">
          <div style={{ display: 'inline-block', padding: '12px 18px', background: PAPER, color: INK, borderRadius: 18, border: `2px solid ${INK}33`, font: `800 15px ${FONT}` }}>まだ飾られた作品がないよ</div>
        </div>
      )}
      {hint && <SwipeHint kind={hint === 'side' ? 'side' : 'updown'} x={W / 2} y={H * (hint === 'side' ? 0.62 : 0.4)} />}
      {!seenHints.current && floor === 0 && !card && tiers.length > 0 && <DownChevron bottom={`calc(${bottom} + 48px)`} up />}

      {!card && <ShapeCorner shape={shape} onPick={(k) => (setFrameShape(k), playSe('confirm'))} bottom={`calc(${bottom} + 2px)`} k={hk} testid="oshi-shape" />}
      {debug && <div style={{ position: 'absolute', left: 10, right: 60, bottom: `calc(${bottom} + 4px)`, padding: '4px 8px', borderRadius: 8, background: `${PAPER}e6`, color: INK, font: `600 11px ${FONT}`, pointerEvents: 'none' }} data-testid="oshi-stats">{stats}</div>}

      {card && cardPost && (
        <InteriorCard
          key={card.id}
          work={{ id: cardPost.id, title: cardPost.title, image: cardPost.image, pinned: false, price: cardPost.price }}
          from={card.from}
          owner={false}
          shape={shape}
          author={cardPost.authorName}
          onClose={() => {
            api.current?.hideWork(card.id, false);
            api.current?.setSignsHidden(false);
            setCard(null);
          }}
          onKeep={(id) => (keepToInbox(id, Date.now()), setKept((k) => k + 1))}
          onPin={() => undefined}
          onRecall={() => undefined}
        />
      )}
    </div>
  );
}
