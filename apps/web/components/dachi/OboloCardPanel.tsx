'use client';

import { externalLink, oboloCardPath, type OboloCardAsk, type OboloCardView } from '@obolo/shared';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { OBOLO_CARD_EVENT, oboloCardUnlocked, type OboloCardIntro } from '@/lib/oboloCard/unlock';
import { cardPng, OboloCardFace } from './OboloCardFace';
import { OboloScan } from './OboloScan';

/** the card's link (shared, and in its round code): LINE opens it in the phone's browser (client 2026-12-01, shared externalBrowser) */
export const oboloCardUrl = (token: string) => externalLink(`${window.location.origin}${oboloCardPath(token)}`);
const MINCHO = '"Shippori Mincho", "Hiragino Mincho ProN", serif';
const btn = 'rounded-full border border-[#d9b45a]/40 bg-[#d9b45a]/10 px-4 py-2 text-[13px] font-bold text-[#f6ecd0]';

/** wake lock while the card is shown big (so the screen does not dim while it is read), where the browser has it */
function useAwake(on: boolean) {
  useEffect(() => {
    if (!on) return;
    let lock: { release(): Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } };
    void nav.wakeLock
      ?.request('screen')
      .then((l) => (lock = l))
      .catch(() => undefined);
    return () => void lock?.release().catch(() => undefined);
  }, [on]);
}

/** the requests waiting for you: their look and name, 〔ダチになる〕 / 〔ことわる〕 / block */
export function Asks({ asks, onAnswer }: { asks: OboloCardAsk[]; onAnswer: (a: OboloCardAsk, answer: 'yes' | 'no' | 'block') => void }) {
  const [blocking, setBlocking] = useState<string | null>(null);
  if (!asks.length) return null;
  return (
    <div className="mt-4 space-y-2" data-testid="obolo-card-asks">
      {asks.map((a) => (
        <div key={a.id} className="rounded-2xl border border-[#d9b45a]/40 bg-[#d9b45a]/10 p-3">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-[#1b1636] ring-1 ring-[#d9b45a]/70">
              {a.who.icon || a.who.pic ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={(a.who.icon ?? a.who.pic)!} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-[#f3e2b0]">{[...a.who.displayName][0]}</span>
              )}
            </div>
            <p className="min-w-0 flex-1 text-left text-[14px] leading-snug text-[#f6ecd0]">
              {a.who.displayName}が、オボロカードを開きました。ダチになる？
            </p>
          </div>
          {blocking === a.id ? (
            <div className="mt-2 text-center">
              <p className="text-[12px] text-white/70">{a.who.displayName}をブロックすると、カードもメールも電話も、おたがいに届かなくなります</p>
              <div className="mt-2 flex justify-center gap-2">
                <button onClick={() => onAnswer(a, 'block')} className="rounded-full bg-rose-500/25 px-4 py-1.5 text-[12px] font-bold text-rose-100">
                  ブロックする
                </button>
                <button onClick={() => setBlocking(null)} className="rounded-full bg-white/10 px-4 py-1.5 text-[12px]">
                  やめる
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-2 flex items-center justify-center gap-2">
              <button onClick={() => onAnswer(a, 'yes')} className="rounded-full border border-amber-200 bg-amber-200/20 px-5 py-1.5 text-[13px] font-bold text-amber-50">
                ダチになる
              </button>
              <button onClick={() => onAnswer(a, 'no')} className="rounded-full bg-white/10 px-4 py-1.5 text-[13px] text-white/80">
                ことわる
              </button>
              <button onClick={() => setBlocking(a.id)} className="px-2 py-1.5 text-[11px] text-white/45 underline">
                ブロック
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * オボロカード (client 2026-11-29) — in place of the one-time 〔ダチの招待状〕: your card (your space look, your name, the
 * round code), 〔カードを保存〕 (a PNG), 〔送る〕 (the share sheet with its link), 〔見せる〕 (big, to be read), 〔スキャン〕
 * (read someone's card), 〔カードを作り直す〕 (the old card stops at once), and who pressed 〔ダチになる〕 on yours.
 * Opens on day 3 once {inviter} is a dachi (lib/oboloCard/unlock.ts). No mana.
 */
export function OboloCardPanel({ intro }: { intro?: OboloCardIntro | null }) {
  const { me } = useAuth();
  const router = useRouter();
  // Me may be from before D04-S005c on the same screen: the server decides (DACHI_CARD_LATER) when it does not say open
  const [late, setLate] = useState(false);
  const open = (oboloCardUnlocked(me) || (me?.journeyDay ?? 0) >= 3) && !late;
  const [card, setCard] = useState<OboloCardView | null>(null);
  const [asks, setAsks] = useState<OboloCardAsk[]>([]);
  const [made, setMade] = useState<string | null>(null);
  const [big, setBig] = useState(false);
  const [scan, setScan] = useState(false);
  const [renew, setRenew] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useAwake(big);

  useEffect(() => {
    if (!open) return;
    getApi()
      .oboloCard()
      .then(setCard)
      .catch((e: unknown) => (e instanceof ApiError && e.code === 'DACHI_CARD_LATER' ? setLate(true) : setErr('今は、オボロカードを出せませんでした。少したってから、もう一度')));
    const load = () =>
      getApi()
        .oboloCardAsks()
        .then(setAsks)
        .catch(() => undefined);
    void load();
    const t = setInterval(() => document.visibilityState === 'visible' && void load(), 20_000);
    return () => clearInterval(t);
  }, [open]);

  const onCard = useCallback((token: string) => (setScan(false), router.push(oboloCardPath(token))), [router]);

  if (!me) return null;
  if (!open)
    return (
      <section className="card p-5">
        <h3 className="text-sm font-bold text-white/70">オボロカード</h3>
        <p className="mt-1 text-[12px] leading-relaxed text-white/60">3日目、招待してくれた人とダチになったら、あなたのオボロカードができます</p>
      </section>
    );

  const url = card ? oboloCardUrl(card.token) : null;
  const save = async () => {
    if (!card || !url) return;
    const blob = await cardPng(url, card.owner);
    if (!blob) return setErr('今は、保存できませんでした');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'obolo-card.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const send = async () => {
    if (!url) return;
    try {
      if (navigator.share) await navigator.share({ title: 'オボロカード', text: `${me.displayName}のオボロカードです。開いて〔ダチになる〕を押してね`, url });
      else {
        await navigator.clipboard.writeText(url);
        setNote('オボロカードのリンクを、コピーしました');
      }
    } catch {
      /* the share sheet was closed */
    }
  };
  const remake = async () => {
    setRenew(false);
    try {
      setCard(await getApi().renewOboloCard());
      setNote('新しいオボロカードにしました。前のカードは、もう開きません');
    } catch {
      setErr('今は、作り直せませんでした');
    }
  };
  const answer = async (a: OboloCardAsk, ans: 'yes' | 'no' | 'block') => {
    setAsks((x) => x.filter((y) => y.id !== a.id));
    try {
      const who = await getApi().answerOboloCard(a.id, ans);
      if (who) setMade(who.displayName);
    } catch {
      /* gone already */
    }
  };

  return (
    <section className="card p-5" data-testid="obolo-card-panel">
      <h3 className="text-sm font-bold text-white/70">オボロカード</h3>
      {intro?.line && (
        <p className="mt-2 rounded-2xl bg-white/5 px-3 py-2 text-[13px] leading-relaxed text-[#f6ecd0]">
          {intro.speaker ?? me.bati?.name ?? 'バティ'}「{intro.line}」
        </p>
      )}
      <p className="mt-1 text-[12px] leading-relaxed text-white/60">あなたの名刺です。本当に知っている人に見せたり送ったりしてね。読みとった人が〔ダチになる〕を押して、あなたも押したら、ダチです</p>
      <Asks asks={asks} onAnswer={(a, ans) => void answer(a, ans)} />
      {made && (
        <p className="mt-3 text-center text-[13px] text-amber-100" style={{ fontFamily: MINCHO }}>
          {made}と、ダチになりました
        </p>
      )}
      <div className="mt-4">{card && url ? <OboloCardFace url={url} owner={card.owner} /> : <div className="mx-auto aspect-[5/7] w-full max-w-[340px] animate-pulse rounded-[28px] bg-white/5" />}</div>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <button onClick={() => void save()} disabled={!card} className={btn}>
          カードを保存
        </button>
        <button onClick={() => void send()} disabled={!card} className={btn}>
          送る
        </button>
        <button onClick={() => setBig(true)} disabled={!card} className={btn}>
          見せる
        </button>
        <button onClick={() => setScan(true)} className={btn} data-testid="obolo-card-scan">
          スキャン
        </button>
      </div>
      {note && <p className="mt-2 text-center text-[12px] text-white/60">{note}</p>}
      <div className="mt-3 text-center">
        {renew ? (
          <div>
            <p className="text-[12px] text-white/70">作り直すと、今のカードとリンクは、すぐに使えなくなります</p>
            <div className="mt-2 flex justify-center gap-2">
              <button onClick={() => void remake()} className="rounded-full bg-white/15 px-4 py-1.5 text-[12px] font-bold">
                作り直す
              </button>
              <button onClick={() => setRenew(false)} className="rounded-full bg-white/5 px-4 py-1.5 text-[12px]">
                やめる
              </button>
            </div>
          </div>
        ) : (
          <button onClick={() => setRenew(true)} className="text-[11px] text-white/45 underline">
            カードを作り直す
          </button>
        )}
      </div>
      <p className="mt-2 text-center text-[11px] text-white/40">知らない人を名前で探すことは、できません。マナは使いません</p>
      {err && <p className="mt-2 text-center text-xs text-rose-300">{err}</p>}
      {big && card && url && (
        <div className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-[#05040c] px-4" onClick={() => setBig(false)} data-testid="obolo-card-big">
          <OboloCardFace url={url} owner={card.owner} big />
          <p className="mt-4 text-center text-[12px] text-white/60">画面を明るくすると、読みとりやすくなります</p>
          <button className="mt-4 rounded-full bg-white/10 px-8 py-2.5 text-[14px] text-white/80">とじる</button>
        </div>
      )}
      {scan && <OboloScan onCard={onCard} onClose={() => setScan(false)} />}
    </section>
  );
}

/**
 * Listens for the story's `introduceOboloCard()` (lib/oboloCard/unlock.ts) anywhere in the app and shows the card sheet
 * with {bati}'s line. Mounted once in the root layout.
 */
export function OboloCardHost() {
  const [intro, setIntro] = useState<OboloCardIntro | null>(null);
  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault();
      setIntro((e as CustomEvent<OboloCardIntro>).detail ?? {});
    };
    window.addEventListener(OBOLO_CARD_EVENT, on);
    return () => window.removeEventListener(OBOLO_CARD_EVENT, on);
  }, []);
  if (!intro) return null;
  const close = () => {
    setIntro(null);
    intro.onClose?.();
  };
  return (
    <div className="fixed inset-0 z-[150] flex items-end justify-center bg-black/60 p-3" onClick={close}>
      <div className="max-h-[88%] w-full max-w-md overflow-y-auto rounded-3xl bg-[#121a3a] p-2" onClick={(e) => e.stopPropagation()}>
        <OboloCardPanel intro={intro} />
        <button onClick={close} className="mt-2 w-full rounded-full bg-white/10 py-2.5 text-[13px] text-white/80">
          とじる
        </button>
      </div>
    </div>
  );
}
