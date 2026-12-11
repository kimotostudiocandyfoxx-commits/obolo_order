'use client';

import { canInvite, externalLink, INVITE_GIFT_JPY, INVITE_GIFT_MANA, type InviteGiftPay, type MyInviteView, onFirstTrip, STARTER_GEM_MANA } from '@obolo/shared';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { HoldMic } from '@/components/dachi/HoldMic';
import { WALLET_CHANGED } from '@/components/ManaGemSheet';
import { StoryPlayer } from '@/components/onboarding/StoryPlayer';
import { ApiError, getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n/client';
import type { StoryVars } from '@/lib/onboarding/script';
import { INVITE_INTRO_ANSWER, INVITE_INTRO_FLAG, SYS004 } from '@/lib/onboarding/sys004';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Invite-only: members make invitation links. Client 2026-11-29 (M-R355): only from the day after the Eclipse (shared
 * canInvite — hidden before), and an invitation is a gift: 88 yen (Stripe, one-time) or 88 mana becomes the friend's
 * first mana gem; the inviter's words are the letter MONBAN hands over with it on day 2. An unused one can be taken back
 * (the 88 comes back as mana). The first time the screen is opened, SYS-S004 「招待状を、贈る」 plays once.
 * Email delivery is PLACEHOLDER (P-AUTH-2): copy & send the link.
 */
export function InviteCard() {
  const { m } = useI18n();
  const { me, setMe } = useAuth();
  const [open, setOpen] = useState(false);
  const [intro, setIntro] = useState(false);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [list, setList] = useState<MyInviteView[]>([]);
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  // a short voice note of your own (M-R212): it arrives in their {inviter} thread when you become dachi on Saturn
  const [voice, setVoice] = useState<{ mediaId: string; seconds: number } | null>(null);
  const [voiceOn, setVoiceOn] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const destroy = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => destroy.current?.(), []);

  const allowed = !!me && (me.canInvite ?? canInvite(me));
  // client 2026-12-01: with 88 mana or more, the gift is paid from mana first (the yen button is the other way)
  const [mana, setMana] = useState<number | null>(null);
  useEffect(() => {
    if (!open) return;
    const load = () =>
      getApi()
        .wallet()
        .then((w) => setMana(w.manaBalance))
        .catch(() => setMana(null));
    void load();
    window.addEventListener(WALLET_CHANGED, load);
    return () => window.removeEventListener(WALLET_CHANGED, load);
  }, [open]);
  const manaEnough = mana !== null && mana >= INVITE_GIFT_MANA;

  useEffect(() => {
    if (!allowed) return;
    getApi()
      .myInvites()
      .then(setList)
      .catch(() => undefined);
  }, [allowed]);

  if (!me || !allowed) return null;

  const put = (inv: MyInviteView) => setList((l) => [inv, ...l.filter((x) => x.code !== inv.code)]);
  const reset = () => {
    setEmail('');
    setMessage('');
    setVoice(null);
    setVoiceOn(false);
  };

  // 〔招待状を書く〕: the first time, SYS-S004 plays (once; the flag is kept), then the screen
  const openScreen = () => {
    setDone(null);
    if (me.story?.[`sys.${INVITE_INTRO_FLAG}`]) setOpen(true);
    else setIntro(true);
  };
  const introEnded = (answers: Record<string, string>) => {
    setIntro(false);
    getApi()
      .saveSysStory({ [INVITE_INTRO_FLAG]: '1' })
      .then(setMe)
      .catch(() => undefined);
    if (answers[INVITE_INTRO_ANSWER] !== 'later') setOpen(true);
  };

  const confirm = async (sessionId: string) => {
    for (let k = 0; k < 8; k++) {
      try {
        return await getApi().confirmInviteGift(sessionId);
      } catch (e) {
        if (!(e instanceof ApiError && e.code === 'NOT_PAID')) throw e;
        await sleep(1500);
      }
    }
    throw new Error('支払いの確認に時間がかかっています。少しあとで、この画面を開き直してください（支払いが済んでいれば、招待状が使えるようになります）。');
  };

  const send = async (pay: InviteGiftPay) => {
    setBusy(true);
    setErr(null);
    try {
      const r = await getApi().createInvite(email.trim(), message, voice ?? undefined, pay);
      put(r.invite);
      if (r.manaBalance !== undefined) window.dispatchEvent(new CustomEvent(WALLET_CHANGED, { detail: { manaBalance: r.manaBalance } }));
      if (!r.checkout) {
        reset();
        setDone(r.invite.code);
        setOpen(false);
        return;
      }
      const c = r.checkout;
      const { loadStripe } = await import('@stripe/stripe-js');
      const stripe = await loadStripe(c.publishableKey);
      if (!stripe) throw new Error('Stripe を読み込めませんでした');
      const ec = await stripe.createEmbeddedCheckoutPage({
        fetchClientSecret: async () => c.clientSecret,
        onComplete: () => {
          destroy.current?.();
          destroy.current = undefined;
          setPaying(false);
          setBusy(true);
          confirm(c.sessionId)
            .then((inv) => {
              put(inv);
              reset();
              setDone(inv.code);
              setOpen(false);
            })
            .catch((e: unknown) => setErr(e instanceof Error ? e.message : String(e)))
            .finally(() => setBusy(false));
        },
      });
      destroy.current = () => ec.destroy();
      setPaying(true);
      if (box.current) ec.mount(box.current);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : e instanceof Error ? e.message : m.common.error);
    } finally {
      setBusy(false);
    }
  };

  const stopPaying = () => {
    destroy.current?.();
    destroy.current = undefined;
    setPaying(false);
  };

  const cancel = async (i: MyInviteView) => {
    const paid = i.status !== 'awaiting_payment' && (i.gift === 'stripe' || i.gift === 'mana');
    if (!window.confirm(paid ? `この招待状を取り消しますか？　${INVITE_GIFT_MANA}マナが戻ります（お金は戻りません）` : 'この招待状を取り消しますか？')) return;
    try {
      const r = await getApi().cancelInvite(i.code);
      setList((l) => l.map((x) => (x.code === i.code ? r.invite : x)));
      if (r.manaBack) window.dispatchEvent(new Event(WALLET_CHANGED));
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : m.common.error);
    }
  };

  // LINE opens it in the phone's browser (client 2026-12-01, shared externalBrowser)
  const link = (code: string) => externalLink(`${window.location.origin}/invite/${code}`);
  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(link(code));
      setCopied(code);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      prompt('URL', link(code));
    }
  };

  const vars: StoryVars = { name: me.displayName, neo: me.displayName, inviter: me.invitedByName ?? '', kimorinStar: true, story: me.story };

  return (
    <section className="card p-5">
      {intro && (
        // M-R355: SYS-S004 「招待状を、贈る」, once — KIMORIN's jab, OBOLON's 「払うんじゃない…贈るんだ」, then 〔招待状を書く／あとで〕
        <div className="fixed inset-0 z-[70] bg-black">
          <StoryPlayer steps={SYS004} vars={vars} initial={null} onProgress={() => undefined} onName={async () => undefined} onEnd={introEnded} autoStart />
        </div>
      )}
      <h3 className="text-sm font-bold text-white/70">{m.earth.invite}</h3>
      <p className="mt-1 text-[11px] text-white/45">
        {INVITE_GIFT_JPY}円が、友だちの最初のマナジェム（{STARTER_GEM_MANA}マナ）になります。会費ではなく、贈りものです。
      </p>

      {!open ? (
        <button className="btn btn-primary mt-3 w-full text-sm" onClick={openScreen}>
          招待状を書く
        </button>
      ) : (
        <form onSubmit={(e: FormEvent) => e.preventDefault()} className="mt-3 flex flex-wrap gap-2">
          <input className="input w-full" type="email" required placeholder={m.earth.email} value={email} onChange={(e) => setEmail(e.target.value)} disabled={paying} />
          {/* the inviter's own words: the letter MONBAN hands over with the mana gem on day 2 (M-R355) */}
          <textarea
            className="input w-full resize-none text-sm"
            rows={2}
            maxLength={60}
            placeholder="手紙（ひとこと）。2日目に、マナジェムと一緒に届きます（なくてもいい）"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            disabled={paying}
          />
          {/* optional: hold to record a short voice note (≤ 60 s), listen back, keep it */}
          {!paying && (
            <div className="w-full">
              {voice ? (
                <p className="flex items-center gap-2 text-xs text-white/60">
                  声のメモ（{Math.max(1, Math.round(voice.seconds))}秒）をつけました
                  <button type="button" className="rounded-full bg-white/10 px-2.5 py-1 text-[11px]" onClick={() => setVoice(null)}>
                    けす
                  </button>
                </p>
              ) : voiceOn ? (
                <div className="-mx-3">
                  <HoldMic
                    sendLabel="つける"
                    hint="マイクをタップして話してね（もう一度タップで終わる）。届いた人が土星でダチになった時に聞けます"
                    onSend={async (blob, seconds) => {
                      const up = await getApi().uploadVoice(blob);
                      setVoice({ mediaId: up.id, seconds: Math.max(0.1, Math.round(seconds * 10) / 10) });
                      setVoiceOn(false);
                    }}
                  />
                </div>
              ) : (
                <button type="button" className="text-xs text-white/50 underline-offset-2 hover:underline" onClick={() => setVoiceOn(true)}>
                  声のメモもつける（なくてもいい）
                </button>
              )}
            </div>
          )}
          {!paying && (
            <div className="w-full">
              <div className="grid w-full grid-cols-2 gap-2">
                {/* enough mana: the mana way comes first and is the main button */}
                <button
                  type="button"
                  className={`btn ${manaEnough ? 'btn-primary' : 'btn-ghost'} !px-3 text-sm ${manaEnough ? 'order-1' : 'order-2'}`}
                  disabled={busy || !email || (mana !== null && !manaEnough)}
                  onClick={() => void send('mana')}
                >
                  {INVITE_GIFT_MANA}マナで贈る
                </button>
                <button
                  type="button"
                  className={`btn ${manaEnough ? 'btn-ghost' : 'btn-primary'} !px-3 text-sm ${manaEnough ? 'order-2' : 'order-1'}`}
                  disabled={busy || !email}
                  onClick={() => void send('stripe')}
                >
                  {INVITE_GIFT_JPY}円で贈る
                </button>
              </div>
              {/* M-R455: the balance is not shown on the first trip */}
              {mana !== null && !onFirstTrip(me) && (
                <p className="mt-1 text-center text-[11px] text-white/50" data-testid="invite-mana-note">
                  {manaEnough ? `いまのマナ ${mana}（${INVITE_GIFT_MANA}マナがマナジェムに変わって、手紙と一緒に届きます）` : `いまのマナ ${mana}　あと${INVITE_GIFT_MANA - mana}マナで、マナからも贈れます`}
                </p>
              )}
            </div>
          )}
          {!paying && (
            <button type="button" className="w-full py-1 text-xs text-white/45" onClick={() => setOpen(false)} disabled={busy}>
              あとで
            </button>
          )}
        </form>
      )}
      {/* Stripe Embedded Checkout mounts here (a one-time 88 yen) */}
      <div ref={box} className={paying ? 'mt-3 overflow-hidden rounded-2xl bg-white' : 'hidden'} />
      {paying && (
        <button className="mt-2 w-full py-1 text-xs text-white/50" onClick={stopPaying}>
          やめる（招待状は「支払い待ち」のまま残ります。取り消せます）
        </button>
      )}
      {done && (
        <div className="mt-3 rounded-2xl bg-white/5 p-3 text-center">
          <p className="text-[13px] text-white/80">招待状ができました。リンクを、友だちに送ってください</p>
          <button className="btn btn-primary mt-2 !px-4 text-sm" onClick={() => void copy(done)}>
            {copied === done ? m.earth.inviteCopied : m.earth.inviteCopy}
          </button>
        </div>
      )}
      {err && <p className="mt-2 text-sm text-rose-300">{err}</p>}
      {list.length > 0 && (
        <ul className="mt-3 divide-y divide-white/5">
          {list.map((i) => (
            <li key={i.code} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <span className="min-w-0 flex-1 break-all text-[13px] leading-snug text-white/80">
                {i.email}
                {i.voice && <span className="ml-1.5 text-[11px] text-white/45">声つき</span>}
              </span>
              <span className="chip bg-white/10 text-white/60">{m.earth.inviteStatus[i.status] ?? i.status}</span>
              {i.status === 'pending' && (
                <button className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold" onClick={() => void copy(i.code)}>
                  {copied === i.code ? m.earth.inviteCopied : m.earth.inviteCopy}
                </button>
              )}
              {i.cancellable && (
                <button className="rounded-full px-2 py-1 text-[11px] text-white/45" onClick={() => void cancel(i)}>
                  取り消す
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
