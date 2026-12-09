'use client';

import { bluenaSearch, ruleBluenaQuery, type BluenaIndexed, type BluenaKind, type BluenaQuery } from '@obolo/shared';
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { getApi } from '@/lib/api';
import { PLANET_COLOR, PLANET_NAME } from '@/lib/finds/works';
import { arcWidth, cardAfterSwipe, cardMode, cardPlace, dealDelay } from '@/lib/bluena/cardLayout';
import { shelfKindOf, SHELF_WORD, type ShelfKind } from '@/lib/bluena/find';
import type { Found } from '@/lib/finds/works';
import type { Work } from '@/components/atelier/work';
import { KindMark } from '@/components/atelier/WorkCard';
import { playSfx } from '@/components/dachi/ChatFx';
import { SpokenVoice } from '@/components/dachi/SpokenVoice';
import { MicGlyph } from '@/components/dachi/HoldMic';
import { usePartner } from '@/lib/partner';

const DISPLAY = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", serif';
const RUNE: Record<ShelfKind, string> = { all: '✶', song: '♪', art: '◈', video: '▶', book: '❖', game: '◆', photo: '◐' };

/** PROVISIONAL wording (client 2026-12-09: Bluena's search, mic-first) */
export const BLUENA_ASK_WORDS = {
  bati: 'なに探してる？',
  idle: 'タップして、さがしたいものを話してね',
  placeholder: 'バティにさがしてもらう（例：この前の夜っぽい曲）',
  label: 'バティにさがしてもらう',
} as const;

/** a work as the search sees it (its spell's words are its caption; colour / mood words in them become tags) */
export function indexOf(x: Found & { stars?: number }): BluenaIndexed {
  const prompt = (x.work as { prompt?: string }).prompt ?? '';
  const q = ruleBluenaQuery(`${x.title} ${prompt}`);
  return {
    title: x.title || prompt,
    kind: (shelfKindOf(x.work.kind) ?? 'art') as BluenaKind,
    planet: x.planet,
    createdAt: x.createdAt,
    caption: prompt,
    tags: [...(q.moods ?? []), ...(q.colours ?? [])],
    star: (x.stars ?? 0) > 0,
  };
}

/**
 * client 2026-12-08 — Bluena's picker in a talk: the orb opens with light and the works orbit as floating cards on a
 * ring (a 3D-ish carousel): swipe to spin, tap the front card to lift it — a closer look, 〔見る〕 and 〔これを送る〕 (the
 * hand-over follows in the talk). Rune chips for the kinds, tiny planet glyphs for the planets, ★ ones glow. 〔バティに
 * さがしてもらう〕 is a quiet line at the bottom: the words become a filter (the rules at once, the model's answer when it
 * comes) and the matches are laid out on the same ring. Reduced motion: a still fan of cards. Fast: at most 14 on the
 * ring, transforms only.
 */
export function BluenaCarousel({ items, onSend, onView, onClose }: { items: (Found & { stars: number })[]; onSend: (w: Work) => void; onView: (x: Found) => void; onClose: () => void }) {
  const [kind, setKind] = useState<ShelfKind>('all');
  const [planet, setPlanet] = useState<string | null>(null);
  const [star, setStar] = useState(false);
  /** the card in the middle (peek layout) */
  const [cur, setCur] = useState(0);
  const [dragX, setDragX] = useState(0);
  /** client 2026-12-09: the planet filter folds into one 「星」 chip; its sigils open below it */
  const [starsOpen, setStarsOpen] = useState(false);
  const [vw, setVw] = useState(390);
  useEffect(() => {
    const on = () => setVw(window.innerWidth);
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  const wide = vw >= 700;
  const [lift, setLift] = useState<number | null>(null);
  const [ask, setAsk] = useState('');
  /** client 2026-12-09: ⌨ tapped — the typing line instead of the big mic */
  const [typingAsk, setTypingAsk] = useState(false);
  const partner = usePartner();
  const [asked, setAsked] = useState<{ text: string; query: BluenaQuery; by: 'model' | 'rules' | 'thinking' } | null>(null);
  const reduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => playSfx('chime'), []);
  const indexed = useMemo(() => items.map((x) => ({ x, i: indexOf(x) })), [items]);
  const shown = useMemo(() => {
    let list = indexed;
    if (asked) {
      const find = (q: BluenaQuery) => new Set(bluenaSearch(list.map((r) => ({ ...r.i, ref: r })), q).map((r) => r.ref));
      let hit = find(asked.query);
      // nothing of that kind: the nearest of any kind (the line says so)
      if (!hit.size && asked.query.kinds?.length) hit = find({ ...asked.query, kinds: undefined });
      list = list.filter((r) => hit.has(r));
    }
    return list.filter((r) => (kind === 'all' || r.i.kind === kind) && (!planet || r.x.planet === planet) && (!star || r.i.star)).slice(0, 14);
  }, [indexed, kind, planet, star, asked]);
  const kinds = useMemo(() => ['all', ...new Set(indexed.map((r) => r.i.kind))] as ShelfKind[], [indexed]);
  const planets = useMemo(() => [...new Set(indexed.map((r) => r.x.planet))].filter(Boolean), [indexed]);
  const n = shown.length;
  const mode = cardMode(n, wide);
  // an arc always fits the screen (the outer cards never cut by the edge)
  const W = mode === 'arc' ? arcWidth(n, vw, 186) : wide ? 186 : 138;
  const H = Math.round(W * 1.36);
  // a new set of results is dealt in again (the count registers), the middle back to the first
  const dealKey = useMemo(() => shown.map((r) => r.x.id).join('|'), [shown]);
  useEffect(() => setCur(0), [dealKey]);
  // swiping (peek): the cards follow the finger, then settle on whole cards
  const drag = useRef<{ x: number; moved: boolean } | null>(null);
  const down = (e: RPointerEvent) => {
    // (no pointer capture: a tap must still reach the card under the finger)
    drag.current = { x: e.clientX, moved: false };
  };
  const move = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d || mode === 'arc') return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 6) d.moved = true;
    setDragX(dx);
  };
  const up = () => {
    const d = drag.current;
    if (!d) return;
    if (d.moved) setCur((c) => cardAfterSwipe(c, n, dragX, W));
    setDragX(0);
    // the click that follows a swipe is ignored (moved), then the drag is forgotten
    setTimeout(() => (drag.current = null), 0);
  };
  const runAsk = async (said?: string) => {
    const text = (said ?? ask).trim();
    if (!text) return;
    setLift(null);
    setCur(0);
    // the rules answer at once; the model's filter replaces it when it comes
    setAsked({ text, query: ruleBluenaQuery(text), by: 'thinking' });
    try {
      const r = await getApi().bluenaQuery(text);
      setAsked((a) => (a?.text === text ? { text, query: r.query, by: r.by } : a));
    } catch {
      setAsked((a) => (a?.text === text ? { ...a, by: 'rules' } : a));
    }
  };
  const lifted = lift != null ? shown[lift] : null;
  return (
    <div className="pointer-events-auto relative flex min-h-0 flex-1 flex-col" data-testid="bluena-carousel">
      <style>{CAROUSEL_CSS}</style>
      {/* the rune chips (kinds), the planet glyphs, ★ */}
      <div className="no-scrollbar flex shrink-0 gap-1.5 overflow-x-auto px-4 pt-2" role="tablist" aria-label="しゅるい">
        {kinds.map((k) => (
          <button key={k} role="tab" aria-selected={kind === k} onClick={() => (setKind(k), setLift(null), setCur(0))} className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-bold transition ${kind === k ? 'border-[rgba(240,215,150,.75)] bg-[rgba(240,215,150,.16)] text-[#f6eccd] shadow-[0_0_12px_rgba(240,215,150,.25)]' : 'border-[rgba(210,220,255,.22)] bg-[rgba(10,14,44,.55)] text-[#dfe4ff]/85'}`}>
            <span aria-hidden className="text-[13px] opacity-80">{RUNE[k]}</span>
            {SHELF_WORD[k]}
          </button>
        ))}
        {planets.length > 1 && (
          <button onClick={() => setStarsOpen((v) => !v)} aria-expanded={starsOpen} aria-label="星でしぼる" data-testid="bluena-star-chip" className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-bold transition ${planet || starsOpen ? 'border-[rgba(240,215,150,.75)] bg-[rgba(240,215,150,.16)] text-[#f6eccd] shadow-[0_0_12px_rgba(240,215,150,.25)]' : 'border-[rgba(210,220,255,.22)] bg-[rgba(10,14,44,.55)] text-[#dfe4ff]/85'}`}>
            <OrbitSigil className="h-[15px] w-[15px] opacity-85" color={planet ? PLANET_COLOR[planet as never] : undefined} />
            {planet ? (PLANET_NAME[planet as never] ?? '星') : '星'}
          </button>
        )}
        <button onClick={() => setStar((v) => !v)} aria-pressed={star} aria-label="お気に入りだけ" className={`h-9 w-9 shrink-0 rounded-full border text-[14px] ${star ? 'border-amber-200/70 bg-amber-300/20 shadow-[0_0_12px_rgba(255,214,140,.45)]' : 'border-[rgba(210,220,255,.22)] bg-[rgba(10,14,44,.55)]'}`}>
          <span className="text-amber-300">★</span>
        </button>
      </div>
      {planets.length > 1 && starsOpen && (
        <div className="no-scrollbar flex shrink-0 gap-1.5 overflow-x-auto px-4 pt-2" aria-label="星" data-testid="bluena-planets" style={{ animation: 'chips-in .28s ease-out both' }}>
          <button onClick={() => (setPlanet(null), setCur(0))} aria-pressed={!planet} className={`flex h-8 shrink-0 items-center rounded-full border px-3 text-[12px] font-bold ${!planet ? 'border-[rgba(240,215,150,.6)] text-[#f6eccd]' : 'border-[rgba(210,220,255,.18)] text-[#dfe4ff]/70'}`}>
            ぜんぶの星
          </button>
          {planets.map((p) => (
            <button key={p} onClick={() => (setPlanet((x) => (x === p ? null : p)), setCur(0))} aria-pressed={planet === p} className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12px] font-bold transition ${planet === p ? 'text-[#f6eccd]' : 'border-[rgba(210,220,255,.18)] bg-[rgba(10,14,44,.5)] text-[#dfe4ff]/80'}`} style={planet === p ? { borderColor: PLANET_COLOR[p as never], boxShadow: `0 0 12px color-mix(in srgb, ${PLANET_COLOR[p as never]} 45%, transparent)`, background: 'rgba(10,14,44,.7)' } : undefined}>
              <OrbitSigil className="h-[14px] w-[14px]" color={PLANET_COLOR[p as never]} />
              {PLANET_NAME[p as never] ?? p}
            </button>
          ))}
        </div>
      )}
      {asked && (
        <p className="shrink-0 px-6 pt-2 text-center text-[12.5px] text-[#f6eccd]" style={{ fontFamily: DISPLAY }} data-testid="bluena-asked">
          {asked.by === 'thinking'
            ? 'バティがさがしてる…'
            : shown.length && asked.query.kinds?.length && !shown.some((r) => asked.query.kinds!.includes(r.i.kind))
              ? `バティ：ぴったりのはなかったけど、近いのはこれかな（${shown.length}こ）`
              : `バティ：「${asked.text}」、${shown.length}こ見つけたよ`}
          <button onClick={() => (setAsked(null), setAsk(''))} className="ml-2 text-[11px] text-[#c9cdf0]/70 underline">
            もどす
          </button>
        </p>
      )}
      {/* the cards: client 2026-12-09 — several found show at a glance (an arc on a wide screen, neighbours peeking
          on a phone), dealt in one by one */}
      <div className="relative min-h-0 flex-1 touch-pan-y select-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-testid="bluena-cards" data-mode={mode}>
        <div className="carousel-orb absolute left-1/2 top-[46%] h-24 w-24 -translate-x-1/2 -translate-y-1/2" aria-hidden />
        {!shown.length && <p className="absolute inset-x-0 top-[44%] text-center text-[13px] text-[#dfe4ff]/75">{asked ? 'みつからなかった。ことばを変えてみて' : 'ここに、つくった作品と★した作品がならぶよ'}</p>}
        <div className="absolute left-1/2 top-[46%] h-0 w-0">
          {shown.map((r, k) => {
            const pl = cardPlace(k, n, mode, cur, W, dragX, wide ? 1.3 : 1);
            const isFront = mode === 'arc' || k === cur;
            const img = r.x.image && !r.x.image.startsWith('idb:') ? r.x.image : null;
            return (
              <button
                key={`${dealKey}:${r.x.kind}:${r.x.id}`}
                onClick={() => {
                  if (drag.current?.moved) return;
                  if (!pl.tappable) return;
                  if (!isFront) return setCur(k);
                  setLift(k);
                  playSfx('chime');
                }}
                className="carousel-card absolute"
                style={{
                  transform: `translate(-50%,-50%) translate(${pl.x}px, ${pl.y}px) rotate(${pl.rotate}deg) scale(${pl.scale})`,
                  transition: dragX ? 'none' : 'transform .5s cubic-bezier(.2,.8,.2,1), opacity .4s',
                  zIndex: pl.z,
                  pointerEvents: pl.opacity === 0 ? 'none' : undefined,
                  ['--pc' as string]: PLANET_COLOR[r.x.planet] ?? '#c9d6ff',
                  ['--d' as string]: `${(k % 5) * 0.35}s`,
                  ['--deal' as string]: reduced ? '0s' : `${dealDelay(k)}s`,
                  opacity: lift != null && lift !== k ? 0.35 * pl.opacity : pl.opacity,
                }}
                aria-label={r.i.title}
                aria-current={isFront && mode === 'peek' ? 'true' : undefined}
                data-testid="carousel-card"
              >
                <span className="card-deal block">
                  <span className={`relative block overflow-hidden rounded-[16px] ${r.i.star ? 'card-star' : ''}`} style={{ width: W, height: H }}>
                    {img ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={img} alt="" className="h-full w-full object-cover" draggable={false} />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_50%_35%,rgba(120,140,230,.28),rgba(12,16,48,.92)_70%)]" style={{ color: PLANET_COLOR[r.x.planet] }}>
                        <KindMark kind={r.x.work.kind} className="h-12 w-12" />
                      </span>
                    )}
                    <span className="absolute inset-x-0 bottom-0 bg-[linear-gradient(transparent,rgba(6,8,28,.92))] px-2.5 pb-2 pt-6 text-left text-[12px] font-bold leading-tight text-[#f4f1ff]">
                      <span className="line-clamp-2">{r.i.title}</span>
                    </span>
                    {r.i.star && <span className="absolute right-1.5 top-1 text-[12px] text-amber-300 drop-shadow-[0_0_6px_rgba(255,214,140,.9)]">★</span>}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        {/* how many, and which one (peek) */}
        {n > 1 && (
          <div className="pointer-events-none absolute inset-x-0 flex flex-col items-center gap-1.5" data-testid="bluena-count" style={{ top: `calc(46% + ${Math.round(H / 2) + 30}px)`, animation: 'chips-in .4s ease-out .25s both' }}>
            {mode === 'peek' && (
              <span className="flex items-center gap-1.5" aria-hidden>
                {shown.slice(0, 9).map((r, k) => (
                  <span key={r.x.id} className={`block rounded-full transition-all ${k === cur ? 'h-1.5 w-4 bg-[#efd79a] shadow-[0_0_8px_rgba(239,215,154,.7)]' : 'h-1.5 w-1.5 bg-[#dfe4ff]/40'}`} />
                ))}
                {n > 9 && <span className="text-[10px] text-[#dfe4ff]/60">…</span>}
              </span>
            )}
            <span className="text-[13px] tracking-[0.14em] text-[#f6eccd]/90 [text-shadow:0_1px_6px_rgba(0,0,0,.6)]" style={{ fontFamily: DISPLAY }}>
              {mode === 'peek' ? `${cur + 1} / ${n}` : `${n}こ`}
            </span>
          </div>
        )}
      </div>
      {/* the lifted card: a closer look, 〔見る〕 〔これを送る〕 */}
      {lifted && (
        <div className="absolute inset-0 z-[60] flex items-center justify-center bg-[rgba(5,7,24,.55)]" onClick={() => setLift(null)} data-testid="carousel-lifted">
          <div onClick={(e) => e.stopPropagation()} className="w-[min(78vw,300px)] overflow-hidden rounded-[22px] border border-[rgba(240,215,150,.45)] bg-[linear-gradient(180deg,rgba(28,34,82,.96),rgba(10,13,40,.98))] shadow-[0_0_40px_rgba(160,180,255,.3)]" style={{ animation: 'card-lift .35s cubic-bezier(.2,1.2,.4,1) both' }}>
            <div className="relative aspect-[3/4] w-full bg-[#0f1438]">
              {lifted.x.image && !lifted.x.image.startsWith('idb:') ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={lifted.x.image} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full w-full items-center justify-center" style={{ color: PLANET_COLOR[lifted.x.planet] }}>
                  <KindMark kind={lifted.x.work.kind} className="h-16 w-16" />
                </span>
              )}
            </div>
            <p className="truncate px-4 pt-3 text-[16px] text-[#f6eccd]" style={{ fontFamily: DISPLAY }}>
              {lifted.i.title}
            </p>
            <div className="flex gap-2 p-3">
              <button onClick={() => onView(lifted.x)} className="h-12 flex-1 rounded-full border border-white/20 text-[14px] font-bold text-[#dfe4ff]">
                見る
              </button>
              <button onClick={() => (onSend(lifted.x.work), onClose())} className="h-12 flex-[1.6] rounded-full text-[15px] font-black text-[#1a1430]" style={{ background: 'linear-gradient(180deg,#fff6dc,#e9d7a6)', boxShadow: '0 0 18px rgba(255,220,150,.35)' }} data-testid="carousel-send">
                これを送る
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ask {bati}: client 2026-12-09 — mic-first, the same composer as every talk (the big moon mic, the words live);
          a small {bati} beside it asks what you are looking for; ⌨ for typing */}
      {typingAsk ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runAsk();
          }}
          className="pb-safe mx-4 mb-3 flex h-12 shrink-0 items-center gap-2 rounded-full border border-[rgba(240,215,150,.28)] bg-[rgba(10,14,44,.62)] px-2 pl-3 backdrop-blur"
        >
          <span aria-hidden className="text-[15px] text-[#efd79a]">✦</span>
          <input autoFocus value={ask} onChange={(e) => setAsk(e.target.value)} placeholder={BLUENA_ASK_WORDS.placeholder} aria-label={BLUENA_ASK_WORDS.label} className="min-w-0 flex-1 bg-transparent text-[16px] text-[#f4f1ff] outline-none placeholder:text-[#b9bde6]/55" data-testid="bluena-ask" />
          {ask.trim() ? (
            <button type="submit" className="h-9 shrink-0 rounded-full bg-[rgba(240,215,150,.9)] px-3 text-[12.5px] font-black text-[#1a1430]">
              さがす
            </button>
          ) : (
            <button type="button" onClick={() => setTypingAsk(false)} aria-label="マイクでたのむ" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#efd79a]">
              <MicGlyph className="h-[18px] w-[18px]" />
            </button>
          )}
        </form>
      ) : (
        <div className="shrink-0" data-testid="bluena-ask-mic">
          <SpokenVoice
            maxLength={120}
            idleText={BLUENA_ASK_WORDS.idle}
            onSpoken={async (t) => {
              setAsk(t);
              await runAsk(t);
            }}
            left={
              // client 2026-12-09: the small {bati} asks from above its head — the bubble never slips under the big mic
              <span className="relative block" aria-hidden>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={partner.face} alt="" className="h-12 w-12 object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,.5)]" />
                <span className="absolute bottom-full left-0 mb-1 whitespace-nowrap rounded-2xl rounded-bl-sm border border-[rgba(240,215,150,.35)] bg-[rgba(16,22,64,.78)] px-2.5 py-1.5 text-[11.5px] font-bold leading-snug text-[#f6eccd] backdrop-blur">{BLUENA_ASK_WORDS.bati}</span>
              </span>
            }
            right={
              <button onClick={() => setTypingAsk(true)} aria-label="文字でさがす" className="grid h-11 w-11 place-items-center rounded-full border border-[rgba(210,220,255,.22)] bg-[rgba(16,22,64,.46)] text-[15px] text-[#f4f1ff] backdrop-blur-[10px]">
                ⌨
              </button>
            }
          />
        </div>
      )}
    </div>
  );
}

const CAROUSEL_CSS = `
.carousel-card{backface-visibility:hidden;transition:opacity .3s}
.carousel-card .card-deal>span{box-shadow:0 0 0 1px color-mix(in srgb,var(--pc) 55%,transparent),0 10px 26px rgba(0,0,0,.5),0 0 18px color-mix(in srgb,var(--pc) 25%,transparent);animation:card-float 4.2s ease-in-out var(--d) infinite}
.card-star{box-shadow:0 0 0 1.5px rgba(255,214,140,.9),0 10px 26px rgba(0,0,0,.5),0 0 22px rgba(255,214,140,.55)!important}
@keyframes card-float{0%,100%{translate:0 0}50%{translate:0 -6px}}
@keyframes card-deal{from{transform:translateY(46px) rotate(-6deg) scale(.82);opacity:0}to{transform:none;opacity:1}}
.card-deal{animation:card-deal .5s cubic-bezier(.2,1.1,.35,1) var(--deal) both}
@keyframes chips-in{from{transform:translateY(-6px);opacity:0}to{transform:none;opacity:1}}
@keyframes card-lift{from{transform:scale(.7) translateY(30px);opacity:0}to{transform:none;opacity:1}}
.carousel-orb{border-radius:50%;background:radial-gradient(circle,rgba(220,235,255,.55),rgba(140,170,255,.18) 45%,transparent 70%);animation:orb-open 1s ease-out both,orb-breathe 3.6s 1s ease-in-out infinite}
@keyframes orb-open{from{transform:translate(-50%,-50%) scale(.2);opacity:0;filter:brightness(2.4)}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
@keyframes orb-breathe{0%,100%{opacity:.75}50%{opacity:1}}
@media (prefers-reduced-motion: reduce){.card-deal,.carousel-card .card-deal>span,.carousel-orb{animation:none}}
`;

/** a small orbit sigil (a planet on its ring) — the 「星」 chip and each planet's chip, in the rune style */
function OrbitSigil({ className, color }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinecap="round">
      <ellipse cx="10" cy="10" rx="8.6" ry="3.4" transform="rotate(-22 10 10)" opacity={0.75} />
      <circle cx="10" cy="10" r="4.1" fill={color ?? 'none'} fillOpacity={color ? 0.85 : 0} />
      <path d="M10 1.2v1.6M10 17.2v1.6M1.2 10h1.6M17.2 10h1.6" opacity={0.55} />
    </svg>
  );
}
