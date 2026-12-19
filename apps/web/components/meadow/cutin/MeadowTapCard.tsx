'use client';

import { cardFxOf } from '@/components/frame/FrameDeco';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playSe } from '@/lib/brushui/sound';
import { useKeyNav } from '@/lib/input/parity';
import { useUiScale } from '@/lib/meadow/useUiScale';
import { isForSale, onPurchase, saleVariantOf } from '@/lib/work/sale';
import { placeCard, placeCardFixed, uiScaleOf, type Box } from '@/lib/meadow/cardPlace';
import { SWIPE_PX } from '@/lib/meadow/cutinLayout';
import { cardPriceOf, friendNameOf, workNo, workSrcOf, workTitleOf } from '@/lib/meadow/cutinWork';
import { keepFriend, type MeadowState } from '@/lib/meadow/world';
import type { MeadowTapAnchor, MeadowView } from '../MeadowCanvas';
import { BAND_CSS, CutinTitle } from './CutinBand';
import { GILD_CSS } from './GildedThumb';
import { CardReveal, FX_CSS } from './CardReveal';
import { CARD_BEATS, TITLE_DELAY, cardMixOf, pickCardStyle, type AnyStyle } from '@/lib/meadow/cardStyle';
import { MAGIC_CSS, MagicReveal } from './MagicReveal';
import { FRAME_CSS, FRAME_GEO, WingedContainer, frameBox } from '@/components/frame';
import { titleFamily, titleWeight } from '@/components/frame/fonts';
import { useFrameShape } from '@/lib/frame/shape';
import { BrushDabs, THUMB_CSS } from './ThumbRing';
import { currentPlanet, planetTheme } from '@/lib/planet/current';
import { playSong, stopSong } from '@/lib/planet/songPlayer';
import type { CardPhase, VisitEffects } from '@/lib/planet/visit';

/**
 * Tap feedback of the meadow, pattern A (client 2026-12-18): tap a friend -> it flies over (the meadow draws the brush pop from its magic circle)
 * -> a BIG round card of its work in a gilded hand-painted frame (GildedThumb), the title unrolling across its lower edge on a dark ink brush line,
 * a small name chip. No bust-up, no face. Where it sits is computed (lib/meadow/cardPlace): as large as fits (up to ~80 % of the width), upper-centre
 * first, clear of the hero, every nearby friend and the top HUD (positions from MeadowView.obstacles()).
 *   tap the card (or the friend again) = keep to Bluena: the card flies into the pouch on a brush trail, the count shows +1 at once, a 2 s 「もどす」 chip
 *     (no undo: keeping is final)
 *   swipe the card (> 40 px, any direction) = dismiss without keeping: it is thrown the way the finger went (with its speed, a little spin), shrinking and fading
 * Each new card starts from a clean state at its own computed spot (nothing carries over from a swiped one). Tap another friend = the card swaps.
 * `?cutin=gold` plays the gold brush cut-in first (the card waits); `?cutin=off` shows the old small preview card instead (nothing of this).
 */
type Phase = 'settle' | 'keep' | 'dismiss';
type Card = { /** a for-sale work whose wrap has been opened (the mock purchase) */ unwrapped?: boolean; zoom?: { dx: number; dy: number; k: number }; fx: AnyStyle | 'frame'; obst?: string; id: number; who: number; key: string; from: { x: number; y: number }; foot: { x: number; y: number }; accent: string; cx: number; cy: number; d: number; phase: Phase; throwTo?: { x: number; y: number; rot: number; ms: number } };

/** ?keep=auto (default, owner 2026-12-19): the card shows for a short beat, then the work is AUTOMATICALLY kept to Bluena unless the user swipes the card away; ?keep=tap = the old manual keep (tap the card) */
export const keepModeOf = (search: string): 'auto' | 'tap' => (new URLSearchParams(search).get('keep') === 'tap' ? 'tap' : 'auto');
/** the glanceable beat before the auto-keep (ms): about 1 s, shorter with reduced motion */
export const AUTO_KEEP_MS = 3000; // owner 12/19: the tap card shows for 3 s
export const AUTO_KEEP_CALM_MS = 2000;
/** a for-sale work's card stays 5 s (never kept or bought by itself: it just closes) */
export const SALE_CARD_MS = 5000;

const fin = (v: number, d: number) => (Number.isFinite(v) ? v : d);
const FONT = "'Zen Maru Gothic','Hiragino Maru Gothic ProN','Hiragino Kaku Gothic ProN',sans-serif";

/** the mini user at the card's lower left (R-PLAY-13): who made the work, their name below; tapping it flies to their plaza */
export type CardMini = { userId: string; name: string };
/** how long the mini stays after its card has gone (kept or swiped), so the second tap is easy to reach (ms) */
export const MINI_LINGER_MS = 2200;
type Mini = { key: string; who: number; user: CardMini; x: number; y: number; s: number; head: string | null; note?: string; left?: boolean };

const NEWMINI = cardFxOf() !== 'old';
const priceOfCard = (wk: { price?: number | null } | null, c: { id: number; who: number }) => cardPriceOf(wk, c.id, c.who);

export function MeadowTapCard({ st, view, hidden = false, onPending, workOf, miniOf, onVisit }: { st: MeadowState; view?: React.MutableRefObject<MeadowView | null>; hidden?: boolean; onPending?: (n: number) => void; /** the user behind a friend figure (null = no mini) */ miniOf?: (who: number, friendId: number) => CardMini | null; /** the mini was tapped: the visit flow (lib/planet/visit.ts) answers whether to keep the work now, or a calm note */ onVisit?: (userId: string, card: CardPhase, from?: { src: string; box: { x: number; y: number; w: number; h: number } } | null) => VisitEffects; /** sky exploration: the butterfly's real post (an island's tagged posts); default the meadow's mock work */ workOf?: (friendId: number, who: number) => { id?: string; src: string; title: string; name: string; /** 8 = for sale (flat 8 yen), null / undefined = a normal work */ price?: number | null } | null }) {
  const shape = useFrameShape();
  const uiK = useUiScale();
  const [card, setCard] = useState<Card | null>(null);
  const [mini, setMini] = useState<Mini | null>(null);
  const miniRef = useRef<Mini | null>(null);
  miniRef.current = mini;
  const miniBtn = useRef<HTMLButtonElement>(null);
  const miniOfRef = useRef(miniOf);
  miniOfRef.current = miniOf;
  const onVisitRef = useRef(onVisit);
  onVisitRef.current = onVisit;
  const [size, setSize] = useState({ w: 390, h: 844 });
  const [pouch, setPouch] = useState({ x: 34, y: 34 });
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const cardRef = useRef<Card | null>(null);
  cardRef.current = card;
  const timers = useRef<number[]>([]);
  const downAt = useRef<{ x: number; y: number } | null>(null);
  const track = useRef<{ x: number; y: number; t: number }[]>([]);
  const lastFx = useRef<AnyStyle | 'frame' | null>(null);
  const cb = useRef(onPending);
  cb.current = onPending;

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  useEffect(() => {
    const measure = () => {
      setSize({ w: window.innerWidth, h: window.innerHeight });
      const el = document.querySelector('[data-meadow-pouch]');
      const r = el?.getBoundingClientRect();
      if (r && r.width) setPouch({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const workOfRef = useRef(workOf);
  workOfRef.current = workOf;
  const startKeep = useCallback(() => {
    const c = cardRef.current;
    if (!c || c.phase !== 'settle') return;
    // a FOR-SALE work: the first tap unwraps it (the mock purchase, hook onPurchase); it is a normal card after that (tap = keep)
    const wk0 = workOfRef.current?.(c.id, c.who) ?? null;
    const price = priceOfCard(wk0, c);
    if (c.fx === 'frame' && isForSale(price) && !c.unwrapped) {
      playSe('reward');
      void onPurchase({ id: wk0?.id ?? workNo(c.id, c.who), price });
      setCard({ ...c, unwrapped: true });
      return;
    }
    playSe('confirm');
    // keeping is final: the keep reaches the meadow at once; the pouch count shows +1 until the meadow's own count catches up
    cb.current?.(1);
    keepFriend(st, c.id);
    setDrag(null);
    setCard({ ...c, phase: 'keep' });
    clearTimers();
    timers.current = [window.setTimeout(() => (cb.current?.(0), setCard(null)), 650)];
  }, [st]);

  /** thrown away the way the finger went: direction and speed from the last few pointer samples */
  const dismiss = useCallback(
    (vx: number, vy: number, dx: number, dy: number) => {
      const c = cardRef.current;
      if (!c || c.phase !== 'settle') return;
      playSe('swipe');
      // the friend stays; the preview is dropped so tapping it again opens the card again (not a keep)
      if (st.preview === c.id) st.preview = null;
      const sp = Math.hypot(vx, vy);
      let ux = dx, uy = dy;
      if (sp > 0.15) (ux = vx), (uy = vy);
      const l = Math.hypot(ux, uy) || 1;
      const far = Math.max(window.innerWidth, window.innerHeight) * 1.15;
      const speed = Math.max(0.9, Math.min(3, sp));
      const ms = Math.round(Math.max(380, 700 / speed));
      setDrag(null);
      setCard({ ...c, phase: 'dismiss', throwTo: { x: (ux / l) * far + dx, y: (uy / l) * far + dy, rot: Math.max(-28, Math.min(28, (ux / l) * 14 + vx * 6)), ms } });
      clearTimers();
      timers.current = [window.setTimeout(() => setCard(null), ms + 80)];
    },
    [st],
  );


  // keyboard / remote (input parity): Enter or Space = tap (keep / unwrap), Esc = throw it away downwards, arrows = flick that way
  useKeyNav({
    onEnter: () => startKeep(),
    onEsc: () => dismiss(0, 1.2, 0, 90),
    onDir: (d) => dismiss(d === 'left' ? -1.2 : d === 'right' ? 1.2 : 0, d === 'up' ? -1.2 : d === 'down' ? 1.2 : 0, d === 'left' ? -90 : d === 'right' ? 90 : 0, d === 'up' ? -90 : d === 'down' ? 90 : 0),
  }, !!card && card.phase === 'settle');

  // the auto-keep beat: a for-sale work is never auto-kept (the card stays until the explicit unwrap or a swipe); a finger on the card holds the beat
  const autoOn = useMemo(() => keepModeOf(window.location.search) === 'auto', []);
  const calm = useMemo(() => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  const saleOf = (c: Card) => c.fx === 'frame' && isForSale(priceOfCard(workOfRef.current?.(c.id, c.who) ?? null, c)) && !c.unwrapped;
  useEffect(() => {
    if (!autoOn || !card || card.phase !== 'settle') return;
    let t = 0;
    if (saleOf(card)) {
      // a for-sale card: 5 s, then it closes on its own (thrown down, not kept, nothing bought); a finger on it holds it
      const armSale = (ms: number) => { t = window.setTimeout(() => { const c = cardRef.current; if (!c || c.phase !== 'settle' || c.key !== card.key) return; if (downAt.current) return armSale(250); dismiss(0, 1.2, 0, 90); }, ms); };
      armSale(SALE_CARD_MS);
      return () => window.clearTimeout(t);
    }
    const arm = (ms: number) => {
      t = window.setTimeout(() => {
        const c = cardRef.current;
        if (!c || c.phase !== 'settle' || c.key !== card.key) return;
        if (downAt.current) return arm(250); // a finger is on the card: wait for the tap or the swipe
        startKeep();
      }, ms);
    };
    arm(calm ? AUTO_KEEP_CALM_MS : AUTO_KEEP_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOn, card?.key, card?.phase, card?.unwrapped]);

  // a song planet (Mercury): the card plays an automatic sample, 3 s (a work for sale: its 5 s teaser); it fades out on a keep, a swipe
  // or when the card goes (DECISIONS §3a, R-PLAY-03). The whole song is only where works are enjoyed (rooms, Showtime)
  useEffect(() => {
    const smp = currentPlanet().sample;
    if (!smp || !card) return void stopSong();
    if (card.phase !== 'settle') return void stopSong(card.phase === 'keep' ? 450 : 250);
    const wk = workOfRef.current?.(card.id, card.who) ?? null;
    const sale = saleOf(card);
    void playSong(wk?.src ?? workSrcOf(workNo(card.id, card.who)), { kind: 'sample', sec: sale ? smp.saleSec : smp.tapSec });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card?.key, card?.phase]);
  useEffect(() => () => stopSong(), []);

  useEffect(() => {
    const onTap = (e: Event) => {
      const a = (e as CustomEvent<MeadowTapAnchor>).detail;
      if (!a) return;
      const cur = cardRef.current;
      if (a.phase === 'end') {
        // the player left before choosing: the card goes (a keep / dismiss in progress finishes by itself)
        if (cur && cur.id === a.friendId && cur.phase === 'settle') (autoOn && !saleOf(cur) ? startKeep() : setCard(null)); // auto: leaving is not a swipe, so it is kept
        return;
      }
      if (a.phase !== 'start') return;
      if (cur && cur.id === a.friendId && cur.phase !== 'dismiss') return;
      // another friend tapped during the beat: the current one is kept at once (auto mode; a for-sale work never is) and the new card opens
      if (autoOn && cur && cur.phase === 'settle' && cur.id !== a.friendId && !saleOf(cur)) (playSe('confirm'), keepFriend(st, cur.id));
      clearTimers();
      const screen = { w: window.innerWidth, h: window.innerHeight };
      const o = view?.current?.obstacles();
      const hard: Box[] = o ? [o.hero] : [{ x: screen.w / 2 - 100, y: screen.h * 0.6, w: 200, h: 200 }];
      const soft: Box[] = o ? o.friends.filter((f) => f.id !== a.friendId && f.h >= 70) : [];
      const boxes = [...hard, ...soft];
      const fx = pickCardStyle(cardMixOf(window.location.search), lastFx.current);
      const place = fx === 'frame' && !/[?&]cardplace=free/.test(window.location.search) ? placeCardFixed(screen) : placeCard(screen, hard, soft, { frame: fx === 'frame' });
      // the card zooms out of the friend's small floating frame (its place and size from the idle frames), else from the tap anchor
      const small = view?.current?.frames().find((f) => f.id === a.friendId);
      // sounds tied to the beats: a whoosh as it leaves the friend, a chime as the frame lands
      lastFx.current = fx;
      for (const [ms, id] of CARD_BEATS[fx]) timers.current.push(window.setTimeout(() => playSe(id), ms));
      setDrag(null);
      downAt.current = null;
      const mu = miniOfRef.current?.(a.who, a.friendId) ?? null;
      const key = `t${Date.now()}`;
      // the mini sits off the ring's lower-left edge (outside the picture, under the left wing), its name below it
      const ms = Math.round(Math.max(64, Math.min(92, place.d * 0.36)) * Math.min(1.5, Math.max(1, uiScaleOf(screen))));
      setMini(mu ? { key, who: a.who, user: mu, x: place.cx - place.d * (NEWMINI ? 0.62 : 0.6), y: place.cy + place.d * (NEWMINI ? 0.34 : 0.36), s: NEWMINI ? Math.round(ms * 1.22) : ms, head: view?.current?.headCard?.(a.who) ?? null } : null);
      setCard({ zoom: small ? { dx: small.x - place.cx, dy: small.y - place.cy, k: Math.max(0.12, small.d / place.d) } : { dx: fin(a.screenX, screen.w / 2) - place.cx, dy: fin(a.screenY, screen.h / 2) - place.cy, k: 0.2 }, fx, obst: JSON.stringify(boxes.map((b) => [Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h)])), id: a.friendId, who: a.who, key, from: { x: fin(a.screenX, screen.w / 2), y: fin(a.screenY, screen.h / 2) }, foot: { x: fin(a.screenX, screen.w / 2), y: fin(a.screenY, screen.h / 2) + Math.max(24, fin(a.screenY - a.headTopY, 60) * 0.9) }, accent: a.accent, ...place, phase: 'settle' });
    };
    const onKeepReq = (e: Event) => {
      const id = (e as CustomEvent<{ id: number }>).detail?.id;
      const cur = cardRef.current;
      if (cur && cur.id === id) startKeep();
      else if (id != null) keepFriend(st, id);
    };
    window.addEventListener('meadow:friendTap', onTap);
    window.addEventListener('meadow:keepRequest', onKeepReq);
    return () => {
      window.removeEventListener('meadow:friendTap', onTap);
      window.removeEventListener('meadow:keepRequest', onKeepReq);
    };
  }, [startKeep, st, view, autoOn]);
  useEffect(() => () => clearTimers(), []);
  // a new plaza (a new meadow state): nothing carries over
  useEffect(() => () => (setCard(null), setMini(null)), [st]);
  // the mini lingers a little after its card has gone, then leaves by itself
  useEffect(() => {
    if (!mini || card) return;
    const t = window.setTimeout(() => setMini((m) => (m && m.key === mini.key ? { ...m, left: true } : m)), MINI_LINGER_MS);
    const t2 = window.setTimeout(() => setMini((m) => (m && m.key === mini.key ? null : m)), MINI_LINGER_MS + 400);
    return () => (window.clearTimeout(t), window.clearTimeout(t2));
  }, [mini?.key, !card]); // eslint-disable-line react-hooks/exhaustive-deps
  // the head card may not be baked at the first tap: ask again shortly
  useEffect(() => {
    if (!mini || mini.head) return;
    const t = window.setInterval(() => { const h = view?.current?.headCard?.(mini.who) ?? null; if (h) setMini((m) => (m && m.key === mini.key ? { ...m, head: h } : m)); }, 300);
    return () => window.clearInterval(t);
  }, [mini?.key, mini?.head]); // eslint-disable-line react-hooks/exhaustive-deps
  // input parity: Tab while the mini is up focuses it (before the meadow's focus ring takes Tab); Enter on it = the second tap
  useEffect(() => {
    if (!mini || mini.left) return;
    const kd = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || document.activeElement === miniBtn.current || !miniBtn.current) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      miniBtn.current.focus();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  }, [mini?.key, mini?.left]); // eslint-disable-line react-hooks/exhaustive-deps
  const tapMini = () => {
    const m = miniRef.current;
    if (!m || !onVisitRef.current) return;
    const c = cardRef.current;
    // the work on the card: kept as the visit starts unless it was swiped away (a for-sale work is never kept by this tap)
    const phase: CardPhase = !c || c.key !== m.key ? 'gone' : c.phase === 'settle' && saleOf(c) ? 'gone' : c.phase;
    // the bust itself (picture + where it is): the escort lifts it out of the card (components/transition/escortFx.ts)
    const r = miniBtn.current?.getBoundingClientRect();
    const fx = onVisitRef.current(m.user.userId, phase, m.head && r ? { src: m.head, box: { x: r.x, y: r.y, w: r.width, h: r.height } } : null);
    if (fx.keep) startKeep();
    if (fx.note) {
      playSe('swipe');
      setMini({ ...m, note: fx.note });
    } else if (fx.wipe) {
      playSe('confirm');
      setMini(null);
      // a card that is not flying to the pouch (a for-sale work, an already swiped one) steps aside for the take-off
      if (!fx.keep && cardRef.current?.phase === 'settle') (clearTimers(), setCard(null));
    }
  };
  // the friend's small floating frame is away while its big card is up, and comes back when the card goes
  const openId = useRef<number | null>(null);
  useEffect(() => {
    const id = card?.id ?? null;
    if (openId.current != null && openId.current !== id) window.dispatchEvent(new CustomEvent('meadow:cardclose', { detail: { id: openId.current } }));
    if (id != null && openId.current !== id) window.dispatchEvent(new CustomEvent('meadow:cardopen', { detail: { id } }));
    openId.current = id;
  }, [card?.id]);
  useEffect(() => () => { if (openId.current != null) window.dispatchEvent(new CustomEvent('meadow:cardclose', { detail: { id: openId.current } })); }, []);

  const miniEl = mini && !hidden ? (
    <div key={`m${mini.key}`} style={{ position: 'absolute', left: mini.x - mini.s / 2, top: mini.y - mini.s / 2, width: mini.s, zIndex: 8, pointerEvents: mini.left ? 'none' : 'auto', opacity: mini.left ? 0 : 1, transition: 'opacity .4s', animation: 'cm-rise .5s .3s cubic-bezier(.25,1.2,.4,1) both' }} data-testid="tapcard-mini" data-user={mini.user.userId}>
      <button
        ref={miniBtn}
        type="button"
        aria-label={`${mini.user.name}のところへ`}
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        onClick={(e) => (e.stopPropagation(), tapMini())}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') (e.preventDefault(), e.stopPropagation(), tapMini()); }}
        className="cm-mini"
        style={{ position: 'relative', width: mini.s, height: mini.s, padding: 0, border: 'none', borderRadius: 18, background: 'transparent', cursor: 'pointer', touchAction: 'none' }}
      >
        {NEWMINI ? (
          <>
            {/* R131: the friend sharp and opaque on a small flat cloud patch: a brown ink outline (four hard-offset drop-shadows, no blur), a flat ground shadow */}
            <span aria-hidden style={{ position: 'absolute', left: '8%', right: '8%', bottom: '-2%', height: '17%', borderRadius: '50%', background: '#fff4dc', border: '2px solid #b99a6e', boxSizing: 'border-box' }} />
            <span aria-hidden style={{ position: 'absolute', left: '22%', right: '22%', bottom: '3%', height: '8%', borderRadius: '50%', background: 'rgba(110,80,50,.22)' }} />
            {mini.head && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mini.head} alt="" draggable={false} className="cm-hop" style={{ position: 'absolute', inset: '0 0 6% 0', width: '100%', height: '94%', objectFit: 'contain', pointerEvents: 'none', filter: 'drop-shadow(1.6px 0 0 #5b3a22) drop-shadow(-1.6px 0 0 #5b3a22) drop-shadow(0 1.6px 0 #5b3a22) drop-shadow(0 -1.6px 0 #5b3a22)' }} />
            )}
          </>
        ) : (
          <>
            <span aria-hidden style={{ position: 'absolute', left: '18%', right: '18%', bottom: '2%', height: '14%', borderRadius: '50%', background: 'rgba(70,50,40,.16)', filter: 'blur(2px)' }} />
            {mini.head && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mini.head} alt="" draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none', WebkitMaskImage: 'linear-gradient(to bottom, #000 72%, transparent 97%)', maskImage: 'linear-gradient(to bottom, #000 72%, transparent 97%)' }} />
            )}
          </>
        )}
      </button>
      <div data-testid="tapcard-mini-name" style={{ position: 'absolute', left: '50%', top: mini.s - 6, transform: 'translateX(-50%)', whiteSpace: 'nowrap', padding: `${Math.round(2 * uiK)}px ${Math.round(9 * uiK)}px`, borderRadius: 999, background: '#fff6e6', border: '2px solid #b77f24', color: '#4a3a2a', font: `${titleWeight(planetTheme())} ${Math.round(13 * uiK)}px ${titleFamily(planetTheme())}`, pointerEvents: 'none' }}>{mini.user.name}</div>
      {mini.note && (
        <div data-testid="tapcard-mini-note" style={{ position: 'absolute', left: -6, top: mini.s + 22 * uiK, whiteSpace: 'nowrap', padding: '6px 12px', borderRadius: 14, background: '#fffaf0', border: '2px solid #6b4a2e33', boxShadow: '0 2px 0 #d9c49a', color: '#6b4a2e', font: `700 ${Math.round(12 * uiK)}px "M PLUS Rounded 1c", system-ui, sans-serif`, pointerEvents: 'none', animation: 'cm-fade .3s both' }}>{mini.note}</div>
      )}
    </div>
  ) : null;
  const MINI_CSS = '@keyframes cm-rise{from{transform:translateY(10px) scale(.86);opacity:0}to{transform:none;opacity:1}}@keyframes cm-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}.cm-mini{animation:cm-bob 2.4s ease-in-out infinite}.cm-mini:focus-visible{outline:3px solid #6b4a2e;outline-offset:3px}@media (prefers-reduced-motion: reduce){.cm-mini{animation:none}[data-testid=tapcard-mini]{animation:none!important}}@keyframes cm-fade{from{opacity:0}to{opacity:1}}@keyframes cm-hop{0%{transform:translateY(24%) scaleY(.82)}45%{transform:translateY(-9%) scaleY(1.06)}70%{transform:translateY(2%) scaleY(.97)}100%{transform:none}}.cm-hop{transform-origin:50% 100%;animation:cm-hop .55s .32s cubic-bezier(.3,1.1,.4,1) both}@media (prefers-reduced-motion: reduce){.cm-hop{animation:none}}';
  if (!card)
    return miniEl ? (
      <div style={{ position: 'absolute', inset: 0, zIndex: 7, pointerEvents: 'none', overflow: 'hidden' }}>
        <style>{MINI_CSS}</style>
        {miniEl}
      </div>
    ) : null;
  const { cx, cy, d } = card;
  const n = workNo(card.id, card.who);
  const kept = card.phase === 'keep';
  const gone = kept || card.phase === 'dismiss';
  let tf = 'none';
  let tr = 'transform .55s cubic-bezier(.4,.1,.3,1), opacity .5s';
  if (drag && card.phase === 'settle') (tf = `translate(${drag.dx}px, ${drag.dy}px) rotate(${drag.dx / 30}deg)`), (tr = 'none');
  if (kept) tf = `translate(${pouch.x - cx}px, ${pouch.y - cy}px) scale(.1)`;
  if (card.phase === 'dismiss' && card.throwTo) {
    tf = `translate(${card.throwTo.x}px, ${card.throwTo.y}px) rotate(${card.throwTo.rot}deg) scale(.55)`;
    tr = `transform ${card.throwTo.ms}ms cubic-bezier(.35,.05,.7,.75), opacity ${card.throwTo.ms}ms cubic-bezier(.5,0,.9,.6)`;
  }
  const stop = (e: React.PointerEvent) => e.stopPropagation();
  const wk = workOf?.(card.id, card.who) ?? null;
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 7, pointerEvents: 'none', overflow: 'hidden', visibility: hidden ? 'hidden' : 'visible' }} data-testid="meadow-tapcard" data-phase={card.phase} data-card={`${Math.round(cx)},${Math.round(cy)},${d}`} data-fx={card.fx} data-obst={card.obst}>
      <style>{THUMB_CSS + GILD_CSS + FX_CSS + MAGIC_CSS + BAND_CSS + FRAME_CSS + '@keyframes wf-zoom{0%{transform:translate(var(--zx),var(--zy)) scale(var(--zk));opacity:.85}55%{opacity:1}72%{transform:scale(1.06)}100%{transform:none;opacity:1}}' + '@keyframes mc-ripple{from{transform:translate(-50%,-50%) scale(.2);opacity:.9}to{transform:translate(-50%,-50%) scale(1.6);opacity:0}}'}</style>
      {/* a soft impact ripple on the grass under the friend (a flat painted ellipse; transform / opacity only) */}
      <span key={`r${card.key}`} aria-hidden style={{ position: 'absolute', left: card.foot.x, top: card.foot.y, width: 120, height: 44, borderRadius: '50%', border: '4px solid #fff6e6', opacity: 0, animation: 'mc-ripple .75s ease-out both' }} />
      <div key={card.key} style={{ position: 'absolute', inset: 0, transformOrigin: `${cx}px ${cy}px`, transform: tf, opacity: card.phase === 'dismiss' ? 0 : gone ? 0.9 : 1, transition: tr }}>
        {card.fx === 'frame' ? (
          <>
            <div key={`z${card.key}`} style={{ position: 'absolute', left: cx - frameBox(d).w / 2, top: cy - d * FRAME_GEO.ring.cy, width: frameBox(d).w, height: frameBox(d).h, transformOrigin: `${frameBox(d).w / 2}px ${d * FRAME_GEO.ring.cy}px`, ['--zx' as string]: `${card.zoom?.dx ?? 0}px`, ['--zy' as string]: `${card.zoom?.dy ?? 0}px`, ['--zk' as string]: card.zoom?.k ?? 0.2, animation: 'wf-zoom .62s cubic-bezier(.22,1.12,.3,1) both', pointerEvents: 'none' } as React.CSSProperties}>
              <WingedContainer d={d} src={wk?.src ?? workSrcOf(n)} title={wk?.title ?? workTitleOf(n)} shape={shape} theme={planetTheme()} speed={0.55} bob={false} sale={isForSale(priceOfCard(wk, card)) ? saleVariantOf(typeof window === 'undefined' ? '' : window.location.search) : false} unwrap={!!card.unwrapped} />
            </div>
            <BrushDabs key={`d${card.key}`} cx={cx} cy={cy} r={d / 2 + 10} n={10} seed={card.id + 3} />
          </>
        ) : (
          <>
            {typeof card.fx === 'number' ? <MagicReveal fx={card.fx} cx={cx} cy={cy} d={d} src={wk?.src ?? workSrcOf(n)} accent={card.accent} from={card.from} seed={card.id + 3} /> : <CardReveal fx={Number(card.fx.slice(3)) as 1 | 2 | 3 | 4 | 5 | 6} cx={cx} cy={cy} d={d} src={wk?.src ?? workSrcOf(n)} accent={card.accent} from={card.from} seed={card.id + 3} />}
            <CutinTitle cx={cx} top={cy + d / 2 - 36} title={wk?.title ?? workTitleOf(n)} shown={99} out={false} seed={card.id + 1} unroll brush delay={TITLE_DELAY[card.fx]} />
            <div style={{ position: 'absolute', left: cx - 46 * uiK, top: cy - d / 2 - 22 * uiK, width: 92 * uiK, textAlign: 'center', padding: '3px 0', borderRadius: 12, background: '#fff6e6', color: '#4a3a2a', font: `${titleWeight(planetTheme())} ${15 * uiK}px ${titleFamily(planetTheme())}`, border: '2px solid #b77f24', pointerEvents: 'none', animation: 'cb-fade .3s .45s both' }} data-testid="tapcard-name">{wk?.name ?? friendNameOf(card.who)}</div>
          </>
        )}
        {/* the touch area: the round card and its title */}
        <div
          style={{ position: 'absolute', left: cx - (card.fx === 'frame' ? d * 0.9 : d / 2 + 10), top: cy - d / 2 - 10, width: card.fx === 'frame' ? d * 1.8 : d + 20, height: d + 20 + (card.fx === 'frame' ? d * 0.12 : 40), pointerEvents: card.phase === 'settle' ? 'auto' : 'none', touchAction: 'none', cursor: 'pointer' }}
          onPointerDown={(e) => { stop(e); downAt.current = { x: e.clientX, y: e.clientY }; track.current = [{ x: e.clientX, y: e.clientY, t: performance.now() }]; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
          onPointerMove={(e) => { stop(e); const a = downAt.current; if (!a) return; track.current.push({ x: e.clientX, y: e.clientY, t: performance.now() }); if (track.current.length > 6) track.current.shift(); setDrag({ dx: e.clientX - a.x, dy: e.clientY - a.y }); }}
          onPointerUp={(e) => {
            stop(e);
            const a = downAt.current;
            downAt.current = null;
            if (!a) return;
            const dx = e.clientX - a.x, dy = e.clientY - a.y;
            if (Math.hypot(dx, dy) > SWIPE_PX) {
              const tk = track.current;
              const p0 = tk[0], p1 = tk[tk.length - 1];
              const dt = Math.max(16, (p1?.t ?? 0) - (p0?.t ?? 0));
              dismiss(((p1?.x ?? 0) - (p0?.x ?? 0)) / dt, ((p1?.y ?? 0) - (p0?.y ?? 0)) / dt, dx, dy);
            } else (setDrag(null), startKeep());
          }}
          onPointerCancel={(e) => { stop(e); downAt.current = null; setDrag(null); }}
          data-testid="tapcard-hit"
        />
      </div>
      {card.phase === 'keep' && (
        <svg width={size.w} height={size.h} style={{ position: 'absolute', inset: 0 }} aria-hidden>
          <path d={`M${cx} ${cy} Q${(cx + pouch.x) / 2 - 60} ${(cy + pouch.y) / 2 - 60} ${pouch.x} ${pouch.y}`} fill="none" stroke="#fff6e6" strokeWidth="6" strokeLinecap="round" strokeDasharray="1 12" />
        </svg>
      )}
      {kept && <BrushDabs key={`k${card.key}`} cx={pouch.x} cy={pouch.y} r={30} n={16} seed={card.id + 11} />}
      <style>{MINI_CSS}</style>
      {miniEl}
    </div>
  );
}
