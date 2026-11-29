'use client';

import { useEffect, useState } from 'react';
import { demoBati, eggSvg } from '@/lib/look';
import { formatMana, type BatiEggKind } from '@obolo/shared';
import { eggFile } from '@/lib/onboarding/egg';
import { VoiceField } from './StoryExtras';
import { EggMark } from '@/components/look/LookSteps';

/** Day 2 on the Moon: the favourite food the Bati is born from (examples from the story, 2026-10-14). */

/** OBOLON's line when the answer is not a food fit for a {bati} (docs/story-rewrite/バティの性格の決め方.md §2-1, M-R217) */
export const SEED_REASK = 'OBOLON「、、、食べられるものを、言ってみろ。」';

export function EggStep({ onEgg, submit = 'これにする' }: { onEgg: (food: string) => Promise<void>; submit?: string }) {
  const [food, setFood] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const go = async () => {
    const f = food.trim();
    if (!f) return;
    setBusy(true);
    setErr(null);
    try {
      await onEgg(f);
    } catch (e) {
      // M-R217: a seed not fit to be born from — OBOLON asks again (no personality is decided)
      const code = (e as { code?: string } | null)?.code;
      setErr(code === 'MODERATION' || code === 'SEED_REASK' ? SEED_REASK : 'うまく受け取れなかった……もう一度');
      setBusy(false);
    }
  };
  return (
    <div className="pb-safe absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black via-black/85 to-transparent px-6 pt-20">
      <div className="mx-auto mb-4 flex max-w-sm animate-[fadeUp_0.6s_ease-out] flex-col gap-3">
        <VoiceField steady value={food} onChange={setFood} placeholder="例：おにぎり／カレー／いちご／ラーメン" maxLength={30} />
        {/* answered by voice (the mic button), or 〔文字で答える〕; the words are kept as said (M-R207) */}
        <button onClick={go} disabled={!food.trim() || busy} className="rounded-full border border-amber-200/80 bg-gradient-to-b from-amber-200/25 to-amber-500/10 py-3.5 text-lg tracking-widest text-amber-50 disabled:opacity-40">
          {busy ? '……' : submit}
        </button>
        {/* its place kept (client playtest 2026-11-29: a line appearing under the mic lifted it under the finger) */}
        <p className={`line-clamp-2 min-h-[2.5rem] text-center text-sm ${err === SEED_REASK ? 'text-amber-100' : 'text-rose-300'}`}>{err}</p>
      </div>
    </div>
  );
}

/** The egg wobbles and cracks while the Bati is generated, then the newborn appears. */
/**
 * The egg hatches on the last picture of its cracking film (the same film-like egg, QA 5 N28 / QA 6 R9): no second
 * wobble, only the light breathing until {bati} is made, a white flash, and {bati} comes out.
 */
export function HatchStep({ food, egg, onHatch, onDone, fallback }: { food: string; egg?: BatiEggKind; onHatch: () => Promise<string | { url: string; mana?: number }>; onDone: (url: string) => void; /** the neutral stand-in when nothing was drawn in time (client 2026-11-27: a food character, never an old animal body) */ fallback?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [stage, setStage] = useState<'wobble' | 'flash' | 'born'>('wobble');
  // client 2026-11-27: the birth picture's mana, small, like every other charge (none for the stand-in)
  const [mana, setMana] = useState(0);
  useEffect(() => {
    let live = true;
    const started = Date.now();
    // never stuck in the light: a failure or a very slow drawing hatches the drawn stand-in
    Promise.race([onHatch().catch(() => ''), new Promise<string>((r) => setTimeout(() => r(''), 80_000))]).then((got) => {
      const u = typeof got === 'string' ? got : got.url;
      if (typeof got !== 'string' && got.mana) setMana(got.mana);
      const wait = Math.max(0, 3200 - (Date.now() - started));
      setTimeout(() => {
        if (!live) return;
        // not drawn in time: the egg's own plain body stands in (the real one lands on the account later)
        setUrl(u || fallback || (egg ? `/onboarding/bati-stand-${eggFile(egg)}.webp` : demoBati(food)));
        setStage('flash');
        setTimeout(() => live && setStage('born'), 700);
      }, wait);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <button
      className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-5 overflow-hidden bg-black animate-[fadeIn_0.3s_ease-out]"
      onClick={() => stage === 'born' && url && onDone(url)}
      disabled={stage !== 'born'}
    >
      {egg && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/onboarding/s/d2-egg-${eggFile(egg)}-cracked.jpg`}
          alt=""
          className={`absolute inset-0 h-full w-full object-cover ${stage === 'wobble' ? 'animate-pulse' : 'opacity-50 blur-sm'}`}
          style={{ filter: stage === 'wobble' ? 'drop-shadow(0 0 40px rgba(255,230,180,0.6)) brightness(1.08)' : undefined }}
        />
      )}
      {stage !== 'born' ? (
        egg ? (
          <span className="pointer-events-none absolute left-1/2 top-[42%] h-[30svh] w-[30svh] -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full bg-amber-100/25 blur-2xl" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={eggSvg(food)} alt="" className="h-[42svh] w-auto animate-[shake_0.5s_ease-in-out_infinite] drop-shadow-[0_0_40px_rgba(255,230,180,0.6)]" />
        )
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        // M-R334 (client 2026-11-27): no square frame round the newborn — the light follows its own outline; beside it,
        // small, the ♀ (moon egg) / ♂ (sun egg) mark (on the screen only, never drawn into the picture)
        <span className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url!} alt="" className="relative h-[42svh] w-auto animate-[spriteIn_0.6s_ease-out] object-contain" style={{ filter: 'drop-shadow(0 0 34px rgba(255,220,150,0.6))' }} />
          {egg && <EggMark egg={egg} className="absolute -right-3 top-2" />}
        </span>
      )}
      {/* no sudden light (QA 14 R52): a soft rise to less than half white */}
      {stage === 'flash' && <span className="pointer-events-none absolute inset-0 animate-[softFlash_0.9s_ease-out_both] bg-white" />}
      <p className={`relative tracking-[0.3em] text-amber-100 [text-shadow:0_0_8px_#000] ${egg && stage !== 'born' ? 'mt-auto mb-[16svh]' : ''}`}>{stage === 'born' || egg ? '' : 'たまごが動いている……'}</p>
      {stage === 'born' && mana > 0 && (
        <p data-testid="birth-mana" className="pt-safe absolute left-4 top-14 animate-[fadeIn_0.6s_ease-out] text-[10px] tracking-[0.12em] text-amber-200/60 [font-family:'Shippori_Mincho','Hiragino_Mincho_ProN','Yu_Mincho','Noto_Serif_JP',serif]">マナジェム −{formatMana(mana)}</p>
      )}
      {stage === 'born' && <p className="animate-pulse text-xs text-white/60">タップ</p>}
    </button>
  );
}
