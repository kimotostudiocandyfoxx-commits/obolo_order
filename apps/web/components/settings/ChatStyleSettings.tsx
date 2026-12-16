'use client';

import { useEffect, useRef, useState } from 'react';
import { getApi } from '@/lib/api';
import type { ChatStyleView } from '@/lib/api/types';
import { CHAT_STYLE_LABEL, CHAT_STYLE_NOTE, chatStyleDefaultHere, chatStylesHere, isFreeChatStyle, SAMPLE_PEOPLE, samplePoseUrl, saveChatStyle, type ChatStyle } from '@/lib/talk/chatStyle';
import { BigLyric, MANGA_FONT_HREF, MangaBackdrop } from '@/components/talk/StyleFx';
import { FONT_HREF as RUNE_FONT_HREF } from '@/components/talk/RuneText';
import { formatMana } from '@obolo/shared';

/** the preview's lines, one per pose level (a sample person, nothing painted) */
const SAMPLE_LINES: Record<1 | 2 | 3, string> = { 1: 'おはよう。今日もいい日になるよ', 2: 'えっ、それ本当に!?', 3: 'まかせて、ぜったい届ける!' };
const SAMPLE_NAMES: Record<string, string> = { p1: 'みお', p2: 'ソウタ', p3: 'ナギ', p4: 'レン', p5: 'ハルカ', p6: 'ゲン', p7: 'ふみ', p8: 'ユウ' };
const PREVIEW_STEP_MS = 2600;

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * client 2026-12-13 — settings 「チャットの演出」: アニメ (free, the chat as it is), 神々しい and バトル漫画 bought like
 * sticker sets — the price paints your own three poses once; everyone in a chat sees you in the style you chose. Each
 * can be tried first in sample poses (synthetic people, nothing painted, nothing charged). After a new look,
 * 〔ポーズを描きなおす〕 paints them again at the paintings' cost only.
 */
export function ChatStyleSettings() {
  const [v, setV] = useState<ChatStyleView | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [ask, setAsk] = useState<{ style: 'divine' | 'manga'; what: 'buy' | 'repaint' } | null>(null);
  const [preview, setPreview] = useState<'divine' | 'manga' | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    getApi()
      .chatStyleState()
      .then((x) => {
        setV(x);
        saveChatStyle(x.style);
      })
      .catch(() => undefined);
  }, []);
  // still painting: look again now and then
  useEffect(() => {
    if (!v || !Object.values(v.painting).some(Boolean)) return;
    const t = window.setTimeout(() => getApi().chatStyleState().then(setV).catch(() => undefined), 20_000);
    return () => window.clearTimeout(t);
  }, [v]);
  const run = async (key: string, f: () => Promise<ChatStyleView>) => {
    setBusy(key);
    setErr('');
    try {
      const x = await f();
      setV(x);
      saveChatStyle(x.style);
    } catch (e) {
      setErr(e instanceof Error && e.message ? e.message : 'うまくいかなかった。もう一回ためしてね');
    } finally {
      setBusy(null);
      setAsk(null);
    }
  };
  const style = v?.style ?? chatStyleDefaultHere();
  return (
    <section className="mt-4 rounded-3xl border border-white/10 bg-white/5 p-4" data-testid="settings-chat-style">
      <h2 className="text-sm font-black">チャットの演出</h2>
      <p className="mt-1 text-[11px] leading-relaxed text-white/50">ダチやグループで、あなたがこの演出で登場します。みんなにも、あなたの言葉はこの演出で見えます。</p>
      <div className="mt-3 grid gap-2">
        {chatStylesHere().map((s) => {
          const paid = s === 'divine' || s === 'manga' ? s : null;
          const owned = isFreeChatStyle(s) || (!!paid && !!v?.owned.includes(paid));
          const on = style === s;
          return (
            <div key={s} className={`rounded-2xl border p-3 ${on ? 'border-amber-200/70 bg-amber-100/10' : 'border-white/12 bg-white/[.03]'}`} data-testid={`chat-style-${s}`} data-on={on ? '1' : undefined}>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[14px] font-black">
                    {CHAT_STYLE_LABEL[s]}
                    {isFreeChatStyle(s) && <span className="ml-2 text-[11px] font-bold text-white/45">{s === chatStyleDefaultHere() ? 'はじめから・無料' : '無料'}</span>}
                  </p>
                  <p className="mt-0.5 text-[11px] text-white/55">{CHAT_STYLE_NOTE[s]}</p>
                </div>
                {on ? (
                  <span className="shrink-0 rounded-full bg-amber-200/90 px-3 py-1.5 text-[12px] font-black text-[#2a1d05]">使っている</span>
                ) : owned ? (
                  <button disabled={!!busy} onClick={() => run(`use-${s}`, () => getApi().chooseChatStyle(s))} className="min-h-[40px] shrink-0 rounded-full border border-white/30 px-4 text-[13px] font-bold text-white/90">
                    これにする
                  </button>
                ) : null}
              </div>
              {paid && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <button onClick={() => setPreview(paid)} className="min-h-[40px] rounded-full border border-sky-200/40 px-4 text-[12px] font-bold text-sky-100" data-testid={`chat-style-try-${paid}`}>
                    ためしに見る
                  </button>
                  {!owned && v && (
                    <button disabled={!!busy} onClick={() => setAsk({ style: paid, what: 'buy' })} className="min-h-[40px] rounded-full bg-amber-200/90 px-4 text-[12px] font-black text-[#2a1d05]" data-testid={`chat-style-buy-${paid}`}>
                      {formatMana(v.price[paid].buy)}マナで手に入れる
                    </button>
                  )}
                  {owned && v?.painting[paid] && <span className="self-center text-[11px] text-white/60">あなたのポーズを描いているところ。できるまでは、いまの姿で登場します</span>}
                  {owned && v && !v.painting[paid] && v.redo[paid] === 'retry' && (
                    <button disabled={!!busy} onClick={() => run(`redo-${paid}`, () => getApi().repaintChatStyle(paid))} className="min-h-[40px] rounded-full border border-white/30 px-4 text-[12px] font-bold text-white/85">
                      ポーズをもう一度描く（マナはいりません）
                    </button>
                  )}
                  {owned && v && !v.painting[paid] && v.redo[paid] === 'repaint' && (
                    <button disabled={!!busy} onClick={() => setAsk({ style: paid, what: 'repaint' })} className="min-h-[40px] rounded-full border border-white/30 px-4 text-[12px] font-bold text-white/85" data-testid={`chat-style-repaint-${paid}`}>
                      いまの姿でポーズを描きなおす（{formatMana(v.price[paid].repaint)}マナ）
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {err && <p className="mt-2 text-[12px] text-rose-200">{err}</p>}
      {ask && v && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center" onClick={() => setAsk(null)}>
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#141a3a] p-5" onClick={(e) => e.stopPropagation()} data-testid="chat-style-confirm">
            <p className="text-[15px] font-black">{ask.what === 'buy' ? `「${CHAT_STYLE_LABEL[ask.style]}」を手に入れる` : `「${CHAT_STYLE_LABEL[ask.style]}」のポーズを描きなおす`}</p>
            <p className="mt-2 text-[12px] leading-relaxed text-white/65">
              {ask.what === 'buy'
                ? 'いまのあなたの姿から、ふだん・おどろき・必殺わざの3つのポーズを描きます。できあがったら、チャットのみんなにこの演出で見えます。'
                : 'いまの姿で、3つのポーズを描きなおします。描くのにかかる分だけのマナです。'}
            </p>
            <p className="mt-3 text-[13px] font-black text-amber-100">使うマナ {formatMana(ask.what === 'buy' ? v.price[ask.style].buy : v.price[ask.style].repaint)}</p>
            <div className="mt-4 flex gap-2">
              <button onClick={() => setAsk(null)} className="min-h-[44px] flex-1 rounded-full border border-white/25 text-[13px] text-white/80">
                やめる
              </button>
              <button
                disabled={!!busy}
                onClick={() => run(`${ask.what}-${ask.style}`, () => (ask.what === 'buy' ? getApi().buyChatStyle(ask.style) : getApi().repaintChatStyle(ask.style)))}
                className="min-h-[44px] flex-1 rounded-full bg-amber-200/90 text-[13px] font-black text-[#2a1d05]"
                data-testid="chat-style-yes"
              >
                {busy ? '…' : 'OK'}
              </button>
            </div>
          </div>
        </div>
      )}
      {preview && <StylePreview style={preview} onClose={() => setPreview(null)} />}
    </section>
  );
}

/** the try-before-buy: a sample person (synthetic) in the style's three poses with its words, nothing painted */
function StylePreview({ style, onClose }: { style: 'divine' | 'manga'; onClose: () => void }) {
  const [who, setWho] = useState(0);
  const [t0, setT0] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const still = reducedMotion();
  const raf = useRef(0);
  useEffect(() => {
    if (still) return;
    const tick = () => {
      setNow(Date.now());
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [still]);
  const p = SAMPLE_PEOPLE[who % SAMPLE_PEOPLE.length];
  const el = now - t0;
  const level = (still ? 1 : (Math.floor(el / PREVIEW_STEP_MS) % 3) + 1) as 1 | 2 | 3;
  const ms = el % PREVIEW_STEP_MS;
  const text = SAMPLE_LINES[level];
  const hue = [45, 8, 220, 270, 140, 0, 32, 285][who % 8];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose} data-testid="chat-style-preview" data-style={style}>
      <link rel="stylesheet" href={style === 'manga' ? MANGA_FONT_HREF : RUNE_FONT_HREF} precedence="default" />
      <div className="relative h-[min(78svh,640px)] w-full max-w-md overflow-hidden rounded-3xl border border-white/15" style={{ background: style === 'divine' ? 'radial-gradient(ellipse at 50% 30%,#3a2a6a,#0c0a24 70%)' : '#f4efe4' }} onClick={(e) => e.stopPropagation()}>
        {style === 'manga' && <MangaBackdrop level={level} t={el / 1000} still={still} />}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={`${p}-${level}`} src={samplePoseUrl(style as ChatStyle, p, level) ?? ''} alt="" className="absolute bottom-[4%] left-1/2 h-[64%] -translate-x-1/2 object-contain" style={style === 'manga' ? { filter: 'drop-shadow(2.6px 0 0 #0d0a12) drop-shadow(-2.6px 0 0 #0d0a12) drop-shadow(0 2.6px 0 #0d0a12) drop-shadow(0 -2.6px 0 #0d0a12)' } : undefined} />
        <div className="absolute inset-x-3 top-[6%]">
          <BigLyric text={text} name={SAMPLE_NAMES[p]} ms={still ? 1e7 : ms} msPerChar={70} level={level} hue={hue} style={style} still={still} />
        </div>
        <p className="absolute left-3 top-3 rounded-full bg-black/45 px-3 py-1 text-[11px] font-bold text-white/85">ためしに見る（見本の人）</p>
        <div className="absolute inset-x-3 bottom-3 flex gap-2">
          <button
            onClick={() => {
              setWho((x) => x + 1);
              setT0(Date.now());
            }}
            className="min-h-[44px] flex-1 rounded-full border border-white/30 bg-black/40 text-[13px] font-bold text-white"
          >
            ほかの人で見る
          </button>
          <button onClick={onClose} className="min-h-[44px] flex-1 rounded-full bg-white/90 text-[13px] font-black text-[#141a3a]">
            とじる
          </button>
        </div>
      </div>
    </div>
  );
}
