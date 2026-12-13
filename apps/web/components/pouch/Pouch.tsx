'use client';

/**
 * Client 2026-12-13 (design/pouch/DESIGN.md): the ポーチ — a painted magical bag, not a bank. One balance (yen = mana) for
 * making and buying; 〔8円で観る〕 with one yes the first time; the maker's 売上 private to them.
 * The art: public/pouch/*.png (design/pouch-art-queue.json, the AC painting); until it is painted the drawn fallbacks below
 * stand in (the same colours: night navy velvet, gold thread, warm glow).
 */
import { MANA_GEMS, POUCH_WORDS, WORK_PRICE_JPY, type PouchHistoryRow, type PouchView } from '@obolo/shared';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { getApi } from '@/lib/api';
import { playSample } from '@/lib/planetTemplate/sfx';
import { MAGIC_SERIF } from '../player/controls';
import g from './BatiPouch.module.css';

/** the palette of the pouch: the AC night and its gold */
export const POUCH_INK = { night: '#0d1430', navy: '#16204a', gold: '#f2c66d', goldDeep: '#b9802f', cream: '#fff4dc', glow: '#ffd98a' } as const;
export const POUCH_ART = { closed: '/pouch/pouch-closed.webp', open: '/pouch/pouch-open.webp', coin: '/pouch/coin.webp', mark8: '/pouch/mark8.webp', sheet: '/pouch/sheet.webp' } as const;
/** the pouch changed (a buy, a charge): every pouch on the screen reads it again */
export const POUCH_EVENT = 'obolo:pouch';
export const pouchChanged = () => window.dispatchEvent(new Event(POUCH_EVENT));

const yen = (n: number) => n.toLocaleString('ja-JP');

/** a painted picture, or the drawn stand-in while it is not painted yet */
function Art({ src, fallback, className, style, alt = '' }: { src: string; fallback: ReactNode; className?: string; style?: CSSProperties; alt?: string }) {
  const [bad, setBad] = useState(false);
  if (bad) return <>{fallback}</>;
  return <img src={src} alt={alt} className={className} style={style} draggable={false} onError={() => setBad(true)} />;
}

/** the drawn bag (stand-in): navy velvet, gold cord, a glow at the seam */
export function DrawnBag({ size = 44, open = false }: { size?: number; open?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <radialGradient id="pb-v" cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="#2d3d86" />
          <stop offset="1" stopColor={POUCH_INK.night} />
        </radialGradient>
        <radialGradient id="pb-g" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor={POUCH_INK.glow} stopOpacity=".95" />
          <stop offset="1" stopColor={POUCH_INK.glow} stopOpacity="0" />
        </radialGradient>
      </defs>
      {open && <ellipse cx="32" cy="16" rx="22" ry="14" fill="url(#pb-g)" />}
      <path d="M20 22 C10 30 8 46 14 53 C20 60 44 60 50 53 C56 46 54 30 44 22 Z" fill="url(#pb-v)" stroke={POUCH_INK.goldDeep} strokeWidth="1.4" />
      <path d="M22 22 C26 14 38 14 42 22" fill={open ? POUCH_INK.glow : '#22306b'} stroke={POUCH_INK.gold} strokeWidth="1.6" opacity={open ? 0.9 : 1} />
      <path d="M19 24 Q32 29 45 24" fill="none" stroke={POUCH_INK.gold} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M32 26 l2 5 l5 .4 l-4 3 l1.4 5 l-4.4 -2.8 l-4.4 2.8 l1.4 -5 l-4 -3 l5 -.4 Z" fill={POUCH_INK.gold} opacity=".9" />
      <circle cx="44" cy="25" r="2" fill={POUCH_INK.gold} />
    </svg>
  );
}

/** the gold 「8」 medallion on a work for sale (small, from the start — never a surprise) */
export function Mark8({ size = 22, className, style }: { size?: number; className?: string; style?: CSSProperties }) {
  return (
    <span className={`relative inline-flex items-center justify-center ${className ?? ''}`} style={{ width: size, height: size, ...style }} aria-label={`${WORK_PRICE_JPY}円の作品`} data-testid="pouch-mark8">
      <Art
        src={POUCH_ART.mark8}
        className="absolute inset-0 h-full w-full"
        fallback={<span className="absolute inset-0 rounded-full" style={{ background: `radial-gradient(circle at 35% 30%, #ffe6a8, ${POUCH_INK.gold} 45%, ${POUCH_INK.goldDeep})`, boxShadow: `0 0 8px ${POUCH_INK.glow}aa, inset 0 0 0 2px ${POUCH_INK.night}55` }} />}
      />
      <span className="relative leading-none" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, fontSize: size * 0.56, color: POUCH_INK.cream, textShadow: `0 1px 2px ${POUCH_INK.night}` }}>
        {WORK_PRICE_JPY}
      </span>
    </span>
  );
}

/** the pouch's state for this screen (read again whenever POUCH_EVENT fires) */
export function usePouch(enabled = true) {
  const [view, setView] = useState<PouchView | null>(null);
  const load = useCallback(() => {
    if (!enabled) return;
    void getApi()
      .pouch()
      .then(setView, () => setView(null));
  }, [enabled]);
  useEffect(() => {
    load();
    window.addEventListener(POUCH_EVENT, load);
    return () => window.removeEventListener(POUCH_EVENT, load);
  }, [load]);
  return { view, setView, reload: load };
}

/** the coins and sparkles that fly when something is bought (or charged): a short burst from `at` */
export function CoinBurst({ at, onDone, count = 9 }: { at: { x: number; y: number } | null; onDone?: () => void; count?: number }) {
  useEffect(() => {
    if (!at) return;
    const t = setTimeout(() => onDone?.(), 1100);
    return () => clearTimeout(t);
  }, [at, onDone]);
  if (!at) return null;
  return (
    <div className="pointer-events-none fixed inset-0" style={{ zIndex: 80 }} aria-hidden>
      {Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2 + 0.3;
        const r = 46 + (i % 3) * 18;
        const coin = i % 3 === 0;
        return (
          <span
            key={i}
            className="absolute"
            style={
              {
                left: at.x,
                top: at.y,
                width: coin ? 18 : 7,
                height: coin ? 18 : 7,
                marginLeft: coin ? -9 : -3.5,
                marginTop: coin ? -9 : -3.5,
                borderRadius: 999,
                background: coin ? `radial-gradient(circle at 35% 30%, #fff0c2, ${POUCH_INK.gold} 50%, ${POUCH_INK.goldDeep})` : POUCH_INK.glow,
                boxShadow: `0 0 10px ${POUCH_INK.glow}`,
                '--dx': `${Math.cos(a) * r}px`,
                '--dy': `${Math.sin(a) * r - 30}px`,
                animation: `pouch-burst ${700 + (i % 4) * 90}ms cubic-bezier(.2,.8,.3,1) forwards`,
              } as CSSProperties
            }
          />
        );
      })}
      <style>{`@keyframes pouch-burst{0%{transform:translate(0,0) scale(.4);opacity:1}70%{opacity:1}100%{transform:translate(var(--dx),var(--dy)) scale(1);opacity:0}}`}</style>
    </div>
  );
}

/** the small glowing bag in a corner: tap to open the pouch */
export function PouchButton({ view, onOpen, className, style }: { view: PouchView | null; onOpen: () => void; className?: string; style?: CSSProperties }) {
  const last = useRef<number | null>(null);
  const [bump, setBump] = useState(false);
  useEffect(() => {
    if (view && last.current !== null && last.current !== view.yen) {
      setBump(true);
      const t = setTimeout(() => setBump(false), 700);
      last.current = view.yen;
      return () => clearTimeout(t);
    }
    if (view) last.current = view.yen;
  }, [view]);
  if (!view?.on) return null;
  return (
    <button type="button" onClick={onOpen} className={`group relative flex flex-col items-center ${className ?? ''}`} style={style} aria-label={`${POUCH_WORDS.name}（${yen(view.yen)}円分）`} data-testid="pouch-button">
      <span className="pointer-events-none absolute inset-[-8px] rounded-full" style={{ background: `radial-gradient(circle, ${POUCH_INK.glow}55, transparent 65%)`, animation: 'pouch-breathe 3.2s ease-in-out infinite' }} />
      <span className="relative block h-12 w-12 transition-transform duration-300" style={{ transform: bump ? 'scale(1.18) rotate(-6deg)' : undefined }}>
        <Art src={POUCH_ART.closed} className="h-full w-full object-contain" style={{ filter: `drop-shadow(0 0 6px ${POUCH_INK.glow}88)` }} fallback={<DrawnBag size={48} />} />
      </span>
      <span className="relative -mt-1 rounded-full px-2 text-[11px] leading-[18px]" style={{ fontFamily: MAGIC_SERIF, color: POUCH_INK.cream, background: `${POUCH_INK.night}cc`, boxShadow: `0 0 0 1px ${POUCH_INK.gold}66` }} data-testid="pouch-yen">
        {yen(view.yen)}
      </span>
      <style>{`@keyframes pouch-breathe{0%,100%{opacity:.55;transform:scale(.92)}50%{opacity:1;transform:scale(1.06)}}`}</style>
    </button>
  );
}

const HISTORY_MARK: Record<PouchHistoryRow['kind'], string> = { charge: '+', gift: '+', sale: '+', buy: '−', make: '−', other: '·' };

/**
 * the open pouch: what is in it (big), 〔チャージ〕, 〔売上〕 (private: your own page), the last moves. A painted sheet over
 * the screen; the open bag pours light at the top.
 */
export function PouchSheet({ view, onClose, onChange, tester = false }: { view: PouchView; onClose: () => void; onChange: (v: PouchView) => void; tester?: boolean }) {
  const [charging, setCharging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [burst, setBurst] = useState<{ x: number; y: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const charge = async (gem: 'gem88' | 'gem888' | 'gem8888', e: React.MouseEvent) => {
    if (busy) return;
    if (!tester) {
      setNote('チャージは、もうすぐできるようになるよ');
      return;
    }
    const at = { x: e.clientX, y: e.clientY };
    setBusy(true);
    try {
      const v = await getApi().pouchTestCharge(gem);
      onChange(v);
      setBurst(at);
      playSample('confirm');
      pouchChanged();
      setCharging(false);
    } catch {
      setNote('うまくいかなかったよ。もう一度ためしてね');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="fixed inset-0 flex items-end justify-center sm:items-center" style={{ zIndex: 70, background: 'radial-gradient(ellipse at 50% 30%, rgba(30,24,60,.55), rgba(4,4,14,.82))' }} onClick={onClose} data-testid="pouch-sheet">
      <div className="relative w-full max-w-[440px] px-3 pb-[calc(env(safe-area-inset-bottom)+12px)]" onClick={(e) => e.stopPropagation()} style={{ animation: 'pouch-rise 420ms cubic-bezier(.2,.9,.3,1.1)' }}>
        {/* the open bag above the sheet, pouring light */}
        <div className="pointer-events-none relative z-[2] mx-auto -mb-10 h-36 w-36">
          <span className="absolute inset-[-30%] rounded-full" style={{ background: `radial-gradient(circle, ${POUCH_INK.glow}66, transparent 60%)` }} />
          <Art src={POUCH_ART.open} className="relative h-full w-full object-contain" fallback={<span className="relative flex h-full w-full items-center justify-center"><DrawnBag size={120} open /></span>} />
        </div>
        <div className="relative overflow-hidden rounded-[18px] px-5 pb-5 pt-12" style={{ background: `linear-gradient(175deg, ${POUCH_INK.navy}, ${POUCH_INK.night} 70%)`, boxShadow: `0 0 0 1.5px ${POUCH_INK.gold}aa, 0 0 0 5px ${POUCH_INK.night}, 0 0 0 6px ${POUCH_INK.goldDeep}66, 0 20px 60px rgba(0,0,0,.6)` }}>
          <img src={POUCH_ART.sheet} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-fill opacity-95" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />
          <div className="relative text-center">
            <div className="text-[12px] tracking-[0.5em]" style={{ fontFamily: MAGIC_SERIF, color: POUCH_INK.gold }}>
              {POUCH_WORDS.name}
            </div>
            <div className="mt-1 flex items-baseline justify-center gap-1.5" style={{ fontFamily: MAGIC_SERIF, color: POUCH_INK.cream, textShadow: `0 0 18px ${POUCH_INK.glow}88` }}>
              <span className="text-[44px] font-bold leading-none" data-testid="pouch-sheet-yen">
                {yen(view.yen)}
              </span>
              <span className="text-[16px]">円分</span>
            </div>
            <div className="mt-1 text-[11px] text-white/55">作るのにも、作品を買うのにも使えるよ</div>
          </div>

          <div className="relative mt-4 grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => setCharging((c) => !c)} className="min-h-[50px] rounded-full text-[16px] font-bold" style={{ fontFamily: MAGIC_SERIF, background: `linear-gradient(180deg, #ffe39c, ${POUCH_INK.gold} 55%, ${POUCH_INK.goldDeep})`, color: POUCH_INK.night, boxShadow: `0 0 16px ${POUCH_INK.glow}66` }} data-testid="pouch-charge">
              {POUCH_WORDS.charge}
            </button>
            <Link href="/pouch/sales" className="flex min-h-[50px] items-center justify-center gap-2 rounded-full text-[15px]" style={{ fontFamily: MAGIC_SERIF, color: POUCH_INK.cream, border: `1.5px solid ${POUCH_INK.gold}99`, background: `${POUCH_INK.night}aa` }} data-testid="pouch-sales-link">
              {POUCH_WORDS.earnings}
              <span className="text-[13px]" style={{ color: POUCH_INK.gold }}>
                {yen(view.earningsYen)}円
              </span>
            </Link>
          </div>

          {charging && (
            <div className="relative mt-3 grid grid-cols-3 gap-2" data-testid="pouch-packs">
              {MANA_GEMS.map((g) => (
                <button key={g.id} type="button" disabled={busy} onClick={(e) => void charge(g.id, e)} className="flex flex-col items-center rounded-[12px] px-1 py-2.5 transition-transform active:scale-95" style={{ background: `${POUCH_INK.night}cc`, border: `1px solid ${POUCH_INK.gold}77` }} data-testid={`pouch-pack-${g.id}`}>
                  <Art src={POUCH_ART.coin} className="h-8 w-8 object-contain" fallback={<span className="h-7 w-7 rounded-full" style={{ background: `radial-gradient(circle at 35% 30%, #fff0c2, ${POUCH_INK.gold} 50%, ${POUCH_INK.goldDeep})` }} />} />
                  <span className="mt-1 text-[15px] font-bold" style={{ fontFamily: MAGIC_SERIF, color: POUCH_INK.cream }}>
                    {yen(g.priceJpy)}円
                  </span>
                </button>
              ))}
              {view.chargeLeftYen !== null && (
                <div className="col-span-3 text-center text-[11px] text-white/55" data-testid="pouch-charge-left">
                  チャージできるのは {POUCH_WORDS.monthLeft(view.chargeLeftYen, view.cycleEndsAt)}
                </div>
              )}
              {tester && <div className="col-span-3 text-center text-[10px] text-white/45">テスターのチャージ：お金はかからないよ</div>}
            </div>
          )}
          {note && <div className="relative mt-2 text-center text-[12px]" style={{ color: POUCH_INK.glow }}>{note}</div>}

          <div className="relative mt-4">
            <div className="mb-1.5 text-[11px] tracking-[0.3em]" style={{ fontFamily: MAGIC_SERIF, color: `${POUCH_INK.gold}cc` }}>
              さいきんの動き
            </div>
            {view.history.length ? (
              <ul className="max-h-[28vh] space-y-1 overflow-y-auto pr-1" data-testid="pouch-history">
                {view.history.map((h, i) => (
                  <li key={i} className="flex items-center justify-between rounded-[10px] px-3 py-1.5 text-[13px]" style={{ background: 'rgba(255,240,210,.05)' }}>
                    <span className="text-white/80">{h.label}</span>
                    <span style={{ fontFamily: MAGIC_SERIF, color: h.yen > 0 ? POUCH_INK.glow : 'rgba(255,244,220,.75)' }}>
                      {HISTORY_MARK[h.kind] === '·' ? '' : h.yen > 0 ? '+' : '−'}
                      {yen(Math.abs(h.yen))}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="py-3 text-center text-[12px] text-white/45">まだなにもないよ</div>
            )}
          </div>
          {view.monthLeftYen !== null && (
            // client 2026-12-13: the limit by school age, over the member's own cycle (until the next refill day) — gently
            <div className="relative mt-3 text-center text-[11px] text-white/55" data-testid="pouch-month-left">
              使えるのは {POUCH_WORDS.monthLeft(view.monthLeftYen, view.cycleEndsAt)}
            </div>
          )}
          <MarketNote view={view} tester={tester} onChange={onChange} />
          <button type="button" onClick={onClose} className="relative mt-4 block w-full text-center text-[13px] text-white/60" data-testid="pouch-close">
            とじる
          </button>
        </div>
      </div>
      <CoinBurst at={burst} onDone={() => setBurst(null)} />
      <style>{`@keyframes pouch-rise{0%{transform:translateY(40px);opacity:0}100%{transform:none;opacity:1}}`}</style>
    </div>
  );
}

/**
 * client 2026-12-13, by age: under 13 a quiet line (no market); junior high the 「保護者の同意」 step before selling (a
 * placeholder until the real flow — a tester can set or clear their own to try it); nothing for everyone else.
 */
function MarketNote({ view, tester, onChange }: { view: PouchView; tester: boolean; onChange: (v: PouchView) => void }) {
  const [busy, setBusy] = useState(false);
  const [soon, setSoon] = useState(false);
  if (view.market === 'none') {
    return (
      <div className="relative mt-3 rounded-[12px] px-3 py-2.5 text-center text-[12px] text-white/70" style={{ background: 'rgba(255,240,210,.05)', border: `1px solid ${POUCH_INK.gold}33` }} data-testid="pouch-no-market">
        {POUCH_WORDS.noMarket}
      </div>
    );
  }
  if (view.market !== 'junior') return null;
  const toggle = async () => {
    if (!tester) {
      setSoon(true);
      return;
    }
    setBusy(true);
    try {
      onChange(await getApi().pouchTestGuardian(!view.guardianConsent));
      pouchChanged();
    } catch {
      setSoon(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="relative mt-3 rounded-[12px] px-3 py-2.5 text-center" style={{ background: 'rgba(255,240,210,.05)', border: `1px solid ${POUCH_INK.gold}55` }} data-testid="pouch-guardian">
      <div className="text-[12px] text-white/80">{view.guardianConsent ? POUCH_WORDS.consentDone : POUCH_WORDS.needConsent}</div>
      {(!view.guardianConsent || tester) && (
        <button type="button" disabled={busy} onClick={() => void toggle()} className="mt-2 min-h-[40px] rounded-full px-5 text-[13px]" style={{ fontFamily: MAGIC_SERIF, color: POUCH_INK.cream, border: `1.5px solid ${POUCH_INK.gold}99`, background: `${POUCH_INK.night}aa` }} data-testid="pouch-guardian-step">
          {view.guardianConsent ? '同意をはずす（テスト）' : POUCH_WORDS.consentStep}
        </button>
      )}
      {soon && <div className="mt-1.5 text-[11px]" style={{ color: POUCH_INK.glow }}>{POUCH_WORDS.consentSoon}</div>}
      {tester && <div className="mt-1 text-[10px] text-white/40">テスター：同意を試せます（本物の手続きはあとで）</div>}
    </div>
  );
}

/**
 * client 2026-12-13: the pouch lives in Bati's corner (bottom right) — a small painted bag on Bati's disc with what is in
 * it at a glance; tap to open the pouch. Nothing while the pouch is off for this member.
 */
export function BatiPouch({ tester = false, size = 36 }: { tester?: boolean; size?: number }) {
  const pouch = usePouch();
  const [open, setOpen] = useState(false);
  const v = pouch.view;
  if (!v?.on) return null;
  return (
    <>
      <button
        type="button"
        onClick={(e) => (e.stopPropagation(), setOpen(true))}
        className={g.root}
        aria-label={`${POUCH_WORDS.name}（${yen(v.yen)}円分）`}
        data-testid="bati-pouch"
      >
        {/* client 2026-12-13: a mysterious glow at Bati's feet — breathing aura, rising paint motes, a shimmer, a brighten on press */}
        <span className={g.auraViolet} aria-hidden />
        <span className={g.aura} aria-hidden />
        <span className={g.press} aria-hidden />
        <span className={g.motes} aria-hidden>
          <i className={g.mote} />
          <i className={g.mote} />
          <i className={g.mote} />
          <i className={g.mote} />
          <i className={g.mote} />
        </span>
        <span className={g.bag} style={{ width: size, height: size }}>
          <Art src={POUCH_ART.closed} className="h-full w-full object-contain" style={{ filter: `drop-shadow(0 0 5px ${POUCH_INK.glow}88)` }} fallback={<DrawnBag size={size} />} />
          <span className={g.shimmer} aria-hidden />
        </span>
        <span className="relative -mt-1 rounded-full px-1.5 text-[10px] leading-[16px]" style={{ fontFamily: MAGIC_SERIF, color: POUCH_INK.cream, background: `${POUCH_INK.night}cc`, boxShadow: `0 0 0 1px ${POUCH_INK.gold}66` }} data-testid="bati-pouch-yen">
          {yen(v.yen)}
        </span>
      </button>
      {open && typeof document !== 'undefined' && createPortal(<PouchSheet view={v} onClose={() => setOpen(false)} onChange={pouch.setView} tester={tester} />, document.body)}
    </>
  );
}

/**
 * 〔8円で観る〕: one tap. The first time a small yes is asked (remembered after). Short of money: the pouch opens to
 * チャージ. Bought: coins fly and `onOwned` plays it.
 */
export function BuyButton({ kind, workId, price = WORK_PRICE_JPY, onOwned, onShort, className }: { kind: Parameters<ReturnType<typeof getApi>['pouchBuy']>[0]; workId: string; price?: number; onOwned: () => void; onShort?: () => void; className?: string }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [burst, setBurst] = useState<{ x: number; y: number } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const at = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const buy = async (confirm: boolean) => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      await getApi().pouchBuy(kind, workId, confirm);
      setAsk(false);
      playSample('confirm');
      setBurst(at.current);
      pouchChanged();
      setTimeout(onOwned, 650);
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'POUCH_CONFIRM') setAsk(true);
      else if (code === 'POUCH_SHORT') {
        setMsg(POUCH_WORDS.short);
        onShort?.();
      } else setMsg((e as Error).message || 'うまくいかなかったよ');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={(e) => {
          at.current = { x: e.clientX, y: e.clientY };
          void buy(false);
        }}
        className={`relative flex min-h-[46px] items-center justify-center gap-2 overflow-hidden rounded-full px-4 text-[15px] font-bold ${className ?? ''}`}
        style={{ fontFamily: MAGIC_SERIF, background: `linear-gradient(180deg, #ffe39c, ${POUCH_INK.gold} 55%, ${POUCH_INK.goldDeep})`, color: POUCH_INK.night, boxShadow: `0 0 18px ${POUCH_INK.glow}88` }}
        data-testid="pouch-buy"
      >
        <span className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(100deg, transparent 30%, rgba(255,255,255,.55) 50%, transparent 70%)', backgroundSize: '250% 100%', animation: 'pouch-sheen 2.8s ease-in-out infinite' }} />
        <Mark8 size={22} className="relative" />
        <span className="relative">{POUCH_WORDS.buy(price)}</span>
        <style>{`@keyframes pouch-sheen{0%{background-position:120% 0}60%,100%{background-position:-120% 0}}`}</style>
      </button>
      {msg && <div className="mt-1 text-center text-[11px]" style={{ color: POUCH_INK.glow }}>{msg}</div>}
      {ask && (
        <div className="fixed inset-0 flex items-center justify-center px-6" style={{ zIndex: 75, background: 'rgba(4,4,14,.7)' }} onClick={() => setAsk(false)} data-testid="pouch-confirm">
          <div className="w-full max-w-[340px] rounded-[16px] px-5 pb-4 pt-5 text-center" onClick={(e) => e.stopPropagation()} style={{ background: `linear-gradient(175deg, ${POUCH_INK.navy}, ${POUCH_INK.night})`, boxShadow: `0 0 0 1.5px ${POUCH_INK.gold}aa, 0 0 30px ${POUCH_INK.glow}33` }}>
            <div className="mx-auto h-16 w-16">
              <Art src={POUCH_ART.closed} className="h-full w-full object-contain" fallback={<DrawnBag size={64} />} />
            </div>
            <div className="mt-2 text-[14px] leading-relaxed text-[#fff4dc]" style={{ fontFamily: MAGIC_SERIF }}>
              {POUCH_WORDS.confirmFirst(price)}
            </div>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => setAsk(false)} className="min-h-[44px] flex-1 rounded-full text-[14px] text-white/75" style={{ border: '1px solid rgba(255,240,220,.3)' }}>
                やめる
              </button>
              <button type="button" onClick={() => void buy(true)} className="min-h-[44px] flex-[1.4] rounded-full text-[15px] font-bold" style={{ fontFamily: MAGIC_SERIF, background: `linear-gradient(180deg, #ffe39c, ${POUCH_INK.gold} 55%, ${POUCH_INK.goldDeep})`, color: POUCH_INK.night }} data-testid="pouch-confirm-yes">
                観る
              </button>
            </div>
          </div>
        </div>
      )}
      <CoinBurst at={burst} onDone={() => setBurst(null)} />
    </>
  );
}
