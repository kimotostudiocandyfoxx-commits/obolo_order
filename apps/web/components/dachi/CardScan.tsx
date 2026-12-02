'use client';

import type { OboloCardAsk, OboloCardPeek } from '@obolo/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ApiError, getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cardTokenFromFile } from '@/lib/oboloCard/readImage';
import { oboloCardUnlocked } from '@/lib/oboloCard/unlock';
import { OboloCardMini } from './OboloCardMini';
import { Asks } from './OboloCardPanel';
import { OboloScan } from './OboloScan';

const MINCHO = '"Shippori Mincho", "Hiragino Mincho ProN", serif';

/** the button's own picture: a small card with the round code on it */
export function CardGlyph({ size = 22 }: { size?: number }) {
  return (
    <svg viewBox="0 0 22 28" width={size} height={(size * 28) / 22} aria-hidden>
      <rect x="1" y="1" width="20" height="26" rx="4" fill="#15113a" stroke="#d9b45a" strokeWidth="1.4" />
      <circle cx="11" cy="15.5" r="6.6" fill="none" stroke="#d9b45a" strokeWidth="0.9" opacity=".8" />
      <g fill="#fff3d6">
        <rect x="7.4" y="11.9" width="2.6" height="2.6" rx=".5" />
        <rect x="12" y="11.9" width="2.6" height="2.6" rx=".5" />
        <rect x="7.4" y="16.5" width="2.6" height="2.6" rx=".5" />
        <circle cx="13.3" cy="17.8" r="1" />
      </g>
      <circle cx="11" cy="5.6" r="1.6" fill="#d9b45a" />
    </svg>
  );
}

/** the requests waiting for you (polled while the page is seen) */
function useAsks(on: boolean) {
  const [asks, setAsks] = useState<OboloCardAsk[]>([]);
  useEffect(() => {
    if (!on) return;
    const load = () =>
      getApi()
        .oboloCardAsks()
        .then(setAsks)
        .catch(() => undefined);
    void load();
    const t = setInterval(() => document.visibilityState === 'visible' && void load(), 30_000);
    return () => clearInterval(t);
  }, [on]);
  return [asks, setAsks] as const;
}

/**
 * M-R366 (D04-S007): the small オボロカード-shaped button at the top of the Moon home, at the right of the {bati}・ダチ
 * banner — there from day 3 on (once the card is open). Its sheet reads someone's card: with the camera, or from a picture
 * of the card that was sent. A dot when someone pressed 〔ダチになる〕 on yours.
 */
export function CardScanButton({ glint = false }: { glint?: boolean }) {
  const { me } = useAuth();
  const open = !!me && (oboloCardUnlocked(me) || me.journeyDay >= 3);
  const [sheet, setSheet] = useState(false);
  const [asks, setAsks] = useAsks(open);
  if (!open) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setSheet(true)}
        aria-label="オボロカードを読み込む"
        className={`relative ml-2 grid h-[28px] w-[24px] shrink-0 place-items-center rounded-[6px] ${glint ? 'card-glint' : ''}`}
        data-testid="card-scan-button"
      >
        <CardGlyph />
        {asks.length > 0 && <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-sky-300 shadow-[0_0_6px_rgba(125,211,252,.9)]" />}
      </button>
      {/* over everything (the banner sits in the talk's header, under its mic dock) */}
      {sheet && createPortal(<CardScanSheet asks={asks} onAsks={setAsks} onClose={() => setSheet(false)} />, document.body)}
    </>
  );
}

/**
 * The reading sheet: 〔カメラで読む〕 (OboloScan) or 〔画像を読み込む〕 (a picture file, jsQR — lib/oboloCard/readImage); the
 * card read shows its owner and 〔ダチになる〕 (POST /dachi/card/:token/ask — the owner is asked, and only when they press
 * 〔ダチになる〕 too are you dachi; the limits of the mutual dachi stand: 30 waiting, 20 a day, 30 days after a no). Your own
 * small card to show, and the requests waiting for you.
 */
export function CardScanSheet({ asks, onAsks, onClose }: { asks: OboloCardAsk[]; onAsks: (a: OboloCardAsk[]) => void; onClose: () => void }) {
  const [camera, setCamera] = useState(false);
  const [mine, setMine] = useState(false);
  const [peek, setPeek] = useState<{ token: string; view: OboloCardPeek } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [made, setMade] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const read = useCallback(async (token: string) => {
    setCamera(false);
    setNote(null);
    try {
      setPeek({ token, view: await getApi().peekOboloCard(token) });
    } catch {
      setNote('このオボロカードは、もう開きません');
    }
  }, []);
  const onCamera = useCallback((token: string) => void read(token), [read]);
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    setNote(null);
    const token = await cardTokenFromFile(f);
    setBusy(false);
    if (file.current) file.current.value = '';
    if (!token) return setNote('この画像から、オボロカードを読みとれませんでした');
    await read(token);
  };
  const ask = async () => {
    if (!peek) return;
    setBusy(true);
    setNote(null);
    try {
      setPeek({ ...peek, view: await getApi().askOboloCard(peek.token) });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'DACHI_CARD_FULL') setNote('今は、たくさんの人が返事を待っています。少したってから、もう一度');
      else if (e instanceof ApiError && e.status === 429) setNote('今日は、もうたくさん送りました。また明日');
      else setNote('今は、ダチの申しこみを送れませんでした');
    }
    setBusy(false);
  };
  const answer = async (a: OboloCardAsk, ans: 'yes' | 'no' | 'block') => {
    onAsks(asks.filter((y) => y.id !== a.id));
    try {
      const who = await getApi().answerOboloCard(a.id, ans);
      if (who) setMade(who.displayName);
    } catch {
      /* gone already */
    }
  };

  const v = peek?.view;
  const face = v?.owner.pic ?? v?.owner.icon;
  // client 2026-12-02 (「シンプルかつ神秘的な UI」): the whole screen at night — a slow gold ring, thin line marks, the
  // letters in gold Mincho; no emoji, no boxes
  const sigil = 'group relative flex h-[118px] w-[118px] flex-col items-center justify-center gap-2 rounded-full border border-[#d9b45a]/45 bg-[radial-gradient(circle_at_50%_35%,rgba(217,180,90,0.16),rgba(10,12,34,0.6)_70%)] text-[13px] tracking-[0.25em] text-[#f6ecd0] shadow-[0_0_28px_rgba(217,180,90,0.18)] transition active:scale-95 disabled:opacity-40';
  return (
    <div className="fixed inset-0 z-[240] flex flex-col items-center overflow-hidden bg-[radial-gradient(120%_80%_at_50%_30%,#1a2050_0%,#0a0d26_55%,#04050f_100%)] text-[#f6ecd0] animate-[fadeIn_0.35s_ease-out]" data-testid="card-scan-sheet" style={{ fontFamily: MINCHO }}>
      <span aria-hidden className="mystic-motes pointer-events-none absolute inset-0" />
      {/* the slow ring behind everything */}
      <svg aria-hidden viewBox="0 0 200 200" className="card-ring pointer-events-none absolute left-1/2 top-[40%] h-[130vw] max-h-[620px] w-[130vw] max-w-[620px] -translate-x-1/2 -translate-y-1/2 opacity-40">
        <circle cx="100" cy="100" r="96" fill="none" stroke="#d9b45a" strokeWidth="0.35" />
        <circle cx="100" cy="100" r="88" fill="none" stroke="#d9b45a" strokeWidth="0.2" strokeDasharray="1 3" />
        {Array.from({ length: 24 }, (_, k) => (
          <line key={k} x1="100" y1="4" x2="100" y2={k % 6 === 0 ? 12 : 8} stroke="#d9b45a" strokeWidth={k % 6 === 0 ? 0.6 : 0.3} transform={`rotate(${k * 15} 100 100)`} />
        ))}
        <circle cx="100" cy="100" r="60" fill="none" stroke="#d9b45a" strokeWidth="0.2" />
      </svg>
      <button type="button" onClick={onClose} aria-label="とじる" className="pt-safe absolute right-3 top-3 z-10 grid h-11 w-11 place-items-center text-[22px] font-light text-[#f6ecd0]/70" data-testid="card-scan-close">
        ×
      </button>
      <div className="pt-safe pb-safe relative z-[1] flex h-full w-full max-w-md flex-col items-center overflow-y-auto px-6">
        <p className="mt-16 text-[10px] tracking-[0.7em] text-[#d9b45a]/80">OBOLO CARD</p>
        <p className="mt-2 text-[22px] tracking-[0.35em] [text-shadow:0_0_18px_rgba(217,180,90,0.45)]">オボロカード</p>
        <span aria-hidden className="mt-3 h-px w-24 bg-gradient-to-r from-transparent via-[#d9b45a]/70 to-transparent" />
        {v ? (
          <div className="mt-10 flex flex-col items-center gap-4 text-center" data-testid="card-scan-peek" data-state={v.state}>
            <div className="relative grid h-32 w-32 place-items-center">
              <span aria-hidden className="card-ring absolute inset-0 rounded-full border border-dashed border-[#d9b45a]/50" />
              {face ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={face} alt="" className="h-24 w-24 rounded-full object-cover ring-1 ring-[#d9b45a]/80 shadow-[0_0_30px_rgba(217,180,90,0.35)]" />
              ) : (
                <span className="flex h-24 w-24 items-center justify-center rounded-full bg-[#1b1636] text-[30px] ring-1 ring-[#d9b45a]/80">{[...v.owner.displayName][0]}</span>
              )}
            </div>
            <p className="text-[18px] tracking-[0.2em]">{v.owner.displayName}</p>
            {v.state === 'open' && (
              <>
                <button disabled={busy} onClick={() => void ask()} className="mt-2 rounded-full border border-[#d9b45a]/80 bg-[#d9b45a]/15 px-10 py-3 text-[15px] tracking-[0.35em] shadow-[0_0_28px_rgba(217,180,90,0.35)] transition active:scale-95 disabled:opacity-50" data-testid="card-scan-ask">
                  ダチになる
                </button>
                <p className="text-[11px] leading-relaxed text-[#f6ecd0]/50">{v.owner.displayName}も〔ダチになる〕を押したら、ダチです</p>
              </>
            )}
            {v.state === 'sent' && <p className="text-[13px] leading-relaxed text-[#f6ecd0]/80">{v.owner.displayName}に、聞いています。<br />{v.owner.displayName}も〔ダチになる〕を押したら、ダチです</p>}
            {v.state === 'dachi' && <p className="text-[13px] text-[#f6ecd0]/80">{v.owner.displayName}とは、もうダチです</p>}
            {v.state === 'mine' && <p className="text-[13px] text-[#f6ecd0]/80">これは、あなたのオボロカードです</p>}
            {v.state === 'later' && <p className="text-[13px] text-[#f6ecd0]/80">今は、{v.owner.displayName}にダチの申しこみを送れません</p>}
            <button onClick={() => setPeek(null)} className="mt-1 text-[12px] tracking-[0.15em] text-[#f6ecd0]/45">
              ほかのカードを読む
            </button>
          </div>
        ) : (
          <>
            <p className="mt-8 text-center text-[12.5px] leading-relaxed tracking-[0.12em] text-[#f6ecd0]/65">相手のオボロカードを読みこむと、<br />ダチの申しこみが送れます</p>
            <div className="mt-8 flex justify-center gap-6">
              <button onClick={() => setCamera(true)} className={sigil} data-testid="card-scan-camera">
                <svg viewBox="0 0 32 32" className="h-8 w-8" fill="none" stroke="#d9b45a" strokeWidth="1.2" strokeLinecap="round" aria-hidden>
                  <path d="M4 10V6a2 2 0 0 1 2-2h4M22 4h4a2 2 0 0 1 2 2v4M28 22v4a2 2 0 0 1-2 2h-4M10 28H6a2 2 0 0 1-2-2v-4" />
                  <circle cx="16" cy="16" r="5" />
                  <circle cx="16" cy="16" r="1.2" fill="#d9b45a" />
                </svg>
                カメラ
              </button>
              <button disabled={busy} onClick={() => file.current?.click()} className={sigil} data-testid="card-scan-image">
                <svg viewBox="0 0 32 32" className="h-8 w-8" fill="none" stroke="#d9b45a" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <rect x="5" y="6" width="22" height="20" rx="2.5" />
                  <path d="M5 21l6-6 5 5 3-3 8 8" />
                  <circle cx="21" cy="12" r="2" />
                </svg>
                {busy ? '読んでいます' : '画像から'}
              </button>
              <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} data-testid="card-scan-file" />
            </div>
          </>
        )}
        {note && <p className="mt-5 text-center text-[12px] tracking-[0.08em] text-rose-200/90">{note}</p>}
        {made && <p className="mt-5 text-center text-[13px] tracking-[0.15em] text-[#f3dc9a]">{made}と、ダチになりました</p>}
        <div className="w-full">
          <Asks asks={asks} onAnswer={(a, ans) => void answer(a, ans)} />
        </div>
        <div className="mt-auto flex w-full flex-col items-center pb-8 pt-10">
          <button onClick={() => setMine(true)} className="flex items-center gap-2.5 rounded-full border border-[#d9b45a]/55 bg-[#d9b45a]/[0.07] px-7 py-3 text-[13.5px] tracking-[0.25em] shadow-[0_0_22px_rgba(217,180,90,0.18)] transition active:scale-95" data-testid="card-scan-mine">
            <CardGlyph size={16} />
            自分のカードを見せる
          </button>
        </div>
      </div>
      {/* over the sheet: a tap in them is theirs (it does not close the sheet) */}
      <div onClick={(e) => e.stopPropagation()}>
        {camera && <OboloScan onCard={onCamera} onClose={() => setCamera(false)} />}
        {mine && <OboloCardMini onClose={() => setMine(false)} />}
      </div>
    </div>
  );
}
