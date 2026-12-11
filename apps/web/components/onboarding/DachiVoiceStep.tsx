'use client';

import type { DachiThreadView } from '@obolo/shared';
import { useEffect, useState } from 'react';
import { DachiThread } from '@/components/dachi/DachiThread';
import { TapVoice } from '@/components/dachi/TapVoice';
import { TalkComposer } from '@/components/talk/TalkComposer';
import { getApi } from '@/lib/api';

/**
 * D04-S005c (M-R212): the first voice message, inside the story. {inviter} becomes a dachi (idempotent: the caption
 * 「{inviter}がダチになった」 is just before), then their thread opens full screen — the first one that is not KIMORIN⭐︎'s:
 * {inviter}'s. M-R343: no MIKIE⭐︎DRILL stand-in before Order — her thread is never the one opened here, and the story
 * does not reach this step when nobody invited (f_inviter). While there is no thread (or it cannot be read) `fallback`
 * ({inviter}'s 「ようこそ。……あなたのつぶやき、聞こえたよ。」 as a text message) is shown instead. Sending a voice message → 'reply'; 〔あとで〕 → 'later'.
 * Works in the demo too (lib/api/demo.ts keeps the threads in this browser). `test` (the review page with no account):
 * no thread can be read, so the fallback gets the mic and the take is sent nowhere.
 */
export function DachiVoiceStep({ fallback, onDone, onOpen, test = false, prompt, words = false, inviter }: { fallback?: { name: string; text: string }; onDone: (answer: 'reply' | 'later') => void; /** M-R352: the talk is open (the オボロカード unlock point) */ onOpen?: () => void; test?: boolean; /** client 2026-12-02: a telop as the talk opens (「一言送ろう」) */ prompt?: string; /** the usual mic: words, not a recorded voice */ words?: boolean; /** client 2026-12-02: the inviter as the story knows them — the stand-in talk when they have no account to talk with (an invitation issued by name only) */ inviter?: { name: string; look?: string; /** M-R407: MIKIE⭐︎DRILL's 「……来た。」 when she is the {inviter} */ hello?: string } }) {
  const [thread, setThread] = useState<DachiThreadView | null | undefined>(undefined);
  const [telop, setTelop] = useState(!!prompt);
  useEffect(() => {
    if (!prompt) return;
    const t = setTimeout(() => setTelop(false), 3200);
    return () => clearTimeout(t);
  }, [prompt]);

  useEffect(() => {
    let live = true;
    void (async () => {
      const api = getApi();
      await api.befriendInviter().catch(() => null);
      const list = await api.dachiThreads().catch(() => [] as DachiThreadView[]);
      if (!live) return;
      setThread(list.find((t) => t.kind !== 'kimorin' && t.kind !== 'mikie') ?? null);
      onOpen?.();
    })();
    return () => {
      live = false;
    };
  }, []);

  return (
    <div className="absolute inset-0 z-[40] flex flex-col overflow-hidden bg-[radial-gradient(130%_70%_at_50%_0%,#1d2a52_0%,#0b1027_55%,#05060f_100%)] text-amber-50">
      {/* room for the story's own corner buttons (the day, the sound; the review page's scene memo), as in the atelier step */}
      <div className="pt-safe shrink-0">
        <div className="h-12" />
      </div>
      <div className="flex items-center justify-end px-3 pb-2">
        <button
          onClick={() => onDone('later')}
          className="rounded-full border border-amber-200/50 bg-black/40 px-4 py-1.5 text-xs tracking-[0.2em] text-amber-100 backdrop-blur"
        >
          あとで
        </button>
      </div>
      {thread === undefined && <p className="py-8 text-center text-xs text-white/40">…</p>}
      {thread === null && fallback && (
        // no thread to open: the script's fallback, as a bubble
        <div className="px-4 pt-2">
          <p className="text-[11px] text-amber-100/70">{fallback.name}</p>
          <p className="mt-1 inline-block rounded-2xl rounded-tl-sm bg-white/10 px-3 py-2 text-[15px] text-amber-50">{fallback.text}</p>
        </div>
      )}
      {thread === null && words && inviter ? (
        <StandInTalk inviter={inviter} onSent={() => setTimeout(() => onDone('reply'), 1200)} />
      ) : (
        thread === null &&
        (test || !fallback) && (
          <div className="mt-auto">
            {/* client 2026-12-11: the 魔方陣 mic, tapped on and tapped off — the same mic as every talk (no holding) */}
            <TapVoice onSend={async () => onDone('reply')} />
          </div>
        )
      )}
      {thread && <DachiThread id={thread.id} thread={thread} wordsOnly={words} onSent={() => setTimeout(() => onDone('reply'), 1200)} />}
      {prompt && telop && (
        <div className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center bg-black/30 animate-[fadeIn_0.6s_ease-out]" data-testid="dachi-prompt">
          <p className="animate-[subIn_3.2s_ease-out_both] text-center text-[clamp(18px,5vw,24px)] tracking-[0.3em] text-amber-50 [text-shadow:0_0_16px_rgba(255,200,110,0.8),0_0_4px_rgba(0,0,0,0.9)]" style={{ fontFamily: '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", serif' }}>
            {prompt}
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * Client 2026-12-02 (「ダチとのチャット画面にならない」): an invitation issued by name only (the operators' invitations of the
 * testers: no inviter account behind it) has no thread to open — the talk is drawn all the same: the inviter at the top,
 * their 「やぁ」, and the usual mic; the word is shown as sent (it reaches nobody: there is nobody to reach).
 */
function StandInTalk({ inviter, onSent }: { inviter: { name: string; look?: string; hello?: string }; onSent: () => void }) {
  const [sent, setSent] = useState<string | null>(null);
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="dachi-standin">
      <div className="flex items-center gap-3 border-b border-white/10 px-4 pb-3">
        <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-[#1b1636] ring-1 ring-amber-200/50">
          {inviter.look ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={inviter.look} alt="" className="h-full w-full object-cover object-top" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-[16px]">{[...inviter.name][0]}</span>
          )}
        </span>
        <p className="text-[15px] font-bold tracking-wide">{inviter.name}</p>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        <div className="flex items-end gap-2">
          <p className="max-w-[75%] rounded-2xl rounded-bl-sm bg-white/10 px-3.5 py-2 text-[15px]">{inviter.hello ?? 'やぁ'}</p>
        </div>
        {sent && (
          <div className="flex justify-end">
            <p className="max-w-[75%] animate-[fadeIn_0.3s_ease-out] rounded-2xl rounded-br-sm bg-amber-200/90 px-3.5 py-2 text-[15px] text-[#2a1600]">{sent}</p>
          </div>
        )}
      </div>
      <div className="pb-safe px-2 pb-3">
        {!sent && (
          <TalkComposer
            micPath="dachi"
            placeholder={`${inviter.name}に送る`}
            onSend={(t) => {
              setSent(t);
              onSent();
            }}
          />
        )}
      </div>
    </div>
  );
}
