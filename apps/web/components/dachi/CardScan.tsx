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
  return (
    <div className="fixed inset-0 z-[240] flex items-end justify-center bg-black/60 p-3" onClick={onClose} data-testid="card-scan-sheet">
      <div className="pb-safe w-full max-w-md rounded-3xl border border-[#d9b45a]/30 bg-[#121a3a] p-5 text-[#f6ecd0]" onClick={(e) => e.stopPropagation()} style={{ fontFamily: MINCHO }}>
        <p className="text-center text-[12px] tracking-[0.45em] text-[#d9b45a]">オボロカード</p>
        {v ? (
          <div className="mt-4 flex flex-col items-center gap-3 text-center" data-testid="card-scan-peek" data-state={v.state}>
            {face ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={face} alt="" className="h-20 w-20 rounded-full object-cover ring-2 ring-[#d9b45a]/70" />
            ) : (
              <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[#1b1636] text-[30px] ring-2 ring-[#d9b45a]/70">{[...v.owner.displayName][0]}</span>
            )}
            {v.state === 'open' && (
              <>
                <p className="text-[15px]">{v.owner.displayName}の、オボロカードです</p>
                <button disabled={busy} onClick={() => void ask()} className="rounded-full border border-amber-200 bg-amber-200/15 px-8 py-2.5 text-[15px] tracking-[0.2em] shadow-[0_0_24px_rgba(255,214,140,0.4)] disabled:opacity-50" data-testid="card-scan-ask">
                  ダチになる
                </button>
                <p className="text-[11px] text-white/50">{v.owner.displayName}も〔ダチになる〕を押したら、ダチです</p>
              </>
            )}
            {v.state === 'sent' && <p className="text-[14px] leading-relaxed">{v.owner.displayName}に、聞いています。<br />{v.owner.displayName}も〔ダチになる〕を押したら、ダチです</p>}
            {v.state === 'dachi' && <p className="text-[14px]">{v.owner.displayName}とは、もうダチです</p>}
            {v.state === 'mine' && <p className="text-[14px]">これは、あなたのオボロカードです</p>}
            {v.state === 'later' && <p className="text-[14px]">今は、{v.owner.displayName}にダチの申しこみを送れません</p>}
            <button onClick={() => setPeek(null)} className="text-[12px] text-white/50 underline">
              ほかのカードを読む
            </button>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button onClick={() => setCamera(true)} className="rounded-2xl border border-[#d9b45a]/40 bg-[#d9b45a]/10 px-3 py-4 text-[14px]" data-testid="card-scan-camera">
              <span className="block text-[22px]">📷</span>
              カメラで読む
            </button>
            <button disabled={busy} onClick={() => file.current?.click()} className="rounded-2xl border border-[#d9b45a]/40 bg-[#d9b45a]/10 px-3 py-4 text-[14px] disabled:opacity-50" data-testid="card-scan-image">
              <span className="block text-[22px]">🖼</span>
              {busy ? '読んでいます…' : '画像を読み込む'}
            </button>
            <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} data-testid="card-scan-file" />
          </div>
        )}
        {note && <p className="mt-3 text-center text-[12px] text-rose-200">{note}</p>}
        {made && <p className="mt-3 text-center text-[13px] text-amber-100">{made}と、ダチになりました</p>}
        <Asks asks={asks} onAnswer={(a, ans) => void answer(a, ans)} />
        <div className="mt-4 flex justify-center gap-2">
          <button onClick={() => setMine(true)} className="rounded-full border border-[#d9b45a]/40 px-4 py-2 text-[12px]" data-testid="card-scan-mine">
            自分のカードを見せる
          </button>
          <button onClick={onClose} className="rounded-full bg-white/10 px-6 py-2 text-[12px] text-white/80">
            とじる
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
