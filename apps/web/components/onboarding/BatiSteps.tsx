'use client';

import { useEffect, useState } from 'react';
import { demoBati, eggSvg } from '@/lib/look';
import { type BatiEggKind, type BatiFormView } from '@obolo/shared';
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

/** what the hatching hands back: one picture (the stand-in, a {bati} born before the gacha), or the four forms to pick from */
export type HatchResult = string | { url: string; /** the mana the birth took (shown small) */ mana?: number } | HatchForms;
/** client 2026-12-01 (the food gacha): the forms born from the food, and how the tapped one becomes {bati} */
export interface HatchForms {
  forms: BatiFormView[];
  pick: (id: string) => Promise<{ url: string; mana?: number }>;
}
const isForms = (r: HatchResult): r is HatchForms => typeof r === 'object' && !!r && 'forms' in r && Array.isArray(r.forms) && r.forms.length > 0;

/** where the four orbs float and the forms stand (percent of the screen: two by two above the bowl) */
const SPOTS: { left: number; top: number }[] = [
  { left: 27, top: 25 },
  { left: 73, top: 25 },
  { left: 27, top: 53 },
  { left: 73, top: 53 },
];
/** the shortest ritual (the orbs must be seen rising before they burst), and the time between two bursts */
const RISE_MS = 5200;
const BURST_GAP_MS = 650;

/**
 * Client 2026-12-01: the food gacha's ritual over the Moon water bowl (s/egg-bowl-hatch-<egg>: the shell burst open,
 * an empty ball of light). Four orbs of light rise out of the ball and breathe while the forms are painted (≈30 s); when
 * they are there the orbs burst one by one into the four forms, each with its funny name. The member taps one: the others
 * fade, it comes to the middle in a soft flash, and that is {bati} (〔タップ〕 goes on, as before).
 * `forms` null = still painting. `onPick` makes the tapped one {bati} (the API's pick) and resolves with its picture.
 */
export function BatiGacha({ egg, forms, onPick, onDone, light, bg }: { egg?: BatiEggKind; forms: BatiFormView[] | null; onPick: (id: string) => Promise<string>; onDone: (url: string) => void; /** the ball of light's height (percent from the top) */ light?: number; /** H1 (半月編): the picture behind (default: the egg's burst shell at the bowl) */ bg?: string }) {
  const [risen, setRisen] = useState(false);
  const [minDone, setMinDone] = useState(false);
  const [burst, setBurst] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [born, setBorn] = useState<string | null>(null);
  const [err, setErr] = useState(false);
  const from = light ?? (egg === 'sun' ? 55 : 44);
  useEffect(() => {
    const a = requestAnimationFrame(() => requestAnimationFrame(() => setRisen(true)));
    const t = setTimeout(() => setMinDone(true), RISE_MS);
    return () => {
      cancelAnimationFrame(a);
      clearTimeout(t);
    };
  }, []);
  // the forms are there and the orbs have risen: they burst one by one
  const count = forms?.length ?? 0;
  useEffect(() => {
    if (!minDone || !count || burst >= count) return;
    const t = setTimeout(() => setBurst((b) => b + 1), burst === 0 ? 200 : BURST_GAP_MS);
    return () => clearTimeout(t);
  }, [minDone, count, burst]);
  const all = count > 0 && burst >= count;
  const pick = async (f: BatiFormView) => {
    if (!all || chosen) return;
    setChosen(f.id);
    setErr(false);
    try {
      const [url] = await Promise.all([onPick(f.id), new Promise((r) => setTimeout(r, 900))]);
      setBorn((url as string) || f.url);
    } catch {
      setChosen(null);
      setErr(true);
    }
  };
  const picked = forms?.find((f) => f.id === chosen);
  return (
    <div className="absolute inset-0 z-20 overflow-hidden bg-black animate-[fadeIn_0.3s_ease-out]" data-testid="bati-gacha">
      {egg && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={bg ?? `/onboarding/s/egg-bowl-hatch-${egg}.jpg`} alt="" className={`absolute inset-0 h-full w-full object-cover transition-[opacity,filter] duration-1000 ${all ? 'opacity-45 blur-[2px]' : ''}`} />
      )}
      <span className="mystic-motes absolute inset-0" />
      {/* the four orbs: out of the ball of light, up to their places; breathing while the forms are painted */}
      {SPOTS.slice(0, Math.max(count, 4)).map((s, i) => {
        const gone = i < burst;
        const at = risen ? s : { left: 50, top: from };
        return (
          <span
            key={`orb${i}`}
            className={`pointer-events-none absolute h-[13svh] w-[13svh] rounded-full ${gone ? 'orb-burst' : risen ? 'orb-breath' : ''}`}
            style={{
              left: `${at.left}%`,
              top: `${at.top}%`,
              transform: 'translate(-50%, -50%)',
              transition: gone ? undefined : `left 2.6s cubic-bezier(.3,.7,.2,1) ${i * 0.35}s, top 2.6s cubic-bezier(.3,.7,.2,1) ${i * 0.35}s, opacity 1s ${i * 0.35}s`,
              opacity: risen && !(count > 0 && i >= count) ? 1 : 0,
              animationDelay: gone ? '0s' : `${i * 0.3}s`,
              background: 'radial-gradient(circle, rgba(255,255,255,0.98) 0%, rgba(255,236,190,0.85) 28%, rgba(255,214,140,0.35) 55%, transparent 72%)',
              boxShadow: '0 0 40px 10px rgba(255,220,150,0.35)',
            }}
          />
        );
      })}
      {/* the forms, each where its orb burst, with its name */}
      {!born &&
        forms?.slice(0, burst).map((f, i) => {
          const s = SPOTS[i % SPOTS.length];
          const me = chosen === f.id;
          const away = !!chosen && !me;
          return (
            <button
              key={f.id}
              data-testid="bati-form"
              onClick={() => void pick(f)}
              disabled={!all || !!chosen}
              className="absolute flex w-[44vw] max-w-[200px] flex-col items-center transition-all duration-700"
              style={{ left: me ? '50%' : `${s.left}%`, top: me ? '46%' : `${s.top}%`, opacity: away ? 0 : 1, transform: `translate(-50%, -50%) scale(${me ? 1.35 : 1})` }}
            >
              <span className="form-pop flex h-[22svh] w-full items-end justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url} alt={f.name} className="max-h-full max-w-full object-contain" style={{ filter: 'drop-shadow(0 0 18px rgba(255,220,150,0.55))' }} />
              </span>
              <span className="mt-1 line-clamp-2 max-w-full rounded-2xl bg-black/45 px-2.5 py-0.5 text-center text-[13px] leading-snug tracking-wider text-amber-50 [text-shadow:0_0_8px_rgba(255,214,140,0.7)]">{f.name}</span>
            </button>
          );
        })}
      {chosen && !born && <span className="pointer-events-none absolute inset-0 animate-[softFlash_0.9s_ease-out_both] bg-white" />}
      {/* the newborn: the light follows its own outline (no frame), the ♀ / ♂ mark beside it, its name and its joke */}
      {born && (
        <button className="absolute inset-0 flex flex-col items-center justify-center gap-3" onClick={() => onDone(born)}>
          <span className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={born} alt="" className="relative h-[42svh] w-auto animate-[spriteIn_0.6s_ease-out] object-contain" style={{ filter: 'drop-shadow(0 0 34px rgba(255,220,150,0.6))' }} />
            {egg && <EggMark egg={egg} className="absolute -right-3 top-2" />}
          </span>
          {picked && <span className="text-lg tracking-[0.2em] text-amber-50 [text-shadow:0_0_10px_rgba(255,214,140,0.8)]">{picked.name}</span>}
          {picked?.line && <span className="max-w-[80vw] text-center text-sm text-white/75 [text-shadow:0_1px_3px_#000]">{picked.line}</span>}
          <span className="mt-2 animate-pulse text-xs text-white/60">タップ</span>
        </button>
      )}
      {all && !chosen && !born && <p className="pointer-events-none absolute inset-x-0 bottom-[9svh] animate-pulse text-center text-sm tracking-[0.3em] text-amber-100 [text-shadow:0_0_8px_#000]">ひとつ、えらぶ</p>}
      {err && <p className="absolute inset-x-0 bottom-[5svh] text-center text-sm text-rose-300">うまく受け取れなかった……もう一度</p>}
    </div>
  );
}

/**
 * The egg hatches over the Moon temple's water bowl (s/egg-bowl-hatch-<egg>: the shell burst open, an empty ball of
 * light, 2026-11-30). Client 2026-12-01: the food gacha (BatiGacha) — four orbs, four forms, one tapped. A single picture
 * (the stand-in when nothing could be painted, or a {bati} from before) hatches as before: the light breathing, a white
 * flash, and {bati} comes out.
 */
export function HatchStep({ food, egg, onHatch, onDone, fallback }: { food: string; egg?: BatiEggKind; onHatch: () => Promise<HatchResult>; onDone: (url: string) => void; /** the neutral stand-in when nothing was drawn in time (client 2026-11-27: a food character, never an old animal body) */ fallback?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [gacha, setGacha] = useState<HatchForms | null>(null);
  const [stage, setStage] = useState<'wobble' | 'flash' | 'born'>('wobble');
  useEffect(() => {
    let live = true;
    const started = Date.now();
    // never stuck in the light: a failure or a very slow drawing hatches the drawn stand-in
    Promise.race([onHatch().catch(() => ''), new Promise<HatchResult>((r) => setTimeout(() => r(''), 80_000))]).then((got) => {
      if (!live) return;
      if (isForms(got)) return setGacha(got);
      const u = typeof got === 'string' ? got : got.url;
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

  // the ritual starts at once (the orbs rise while the forms are painted); a single picture ends it the old way
  if (egg && (gacha || (stage === 'wobble' && !url))) return <BatiGacha egg={egg} forms={gacha?.forms ?? null} onPick={async (id) => (await gacha!.pick(id)).url} onDone={onDone} />;

  return (
    <button
      className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-5 overflow-hidden bg-black animate-[fadeIn_0.3s_ease-out]"
      onClick={() => stage === 'born' && url && onDone(url)}
      disabled={stage !== 'born'}
    >
      {egg && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/onboarding/s/egg-bowl-hatch-${egg}.jpg`} alt="" className={`absolute inset-0 h-full w-full object-cover ${stage === 'wobble' ? 'animate-pulse' : 'opacity-50 blur-sm'}`} />
      )}
      {stage !== 'born' ? (
        egg ? (
          <span className="pointer-events-none absolute left-1/2 h-[30svh] w-[30svh] -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full bg-amber-100/25 blur-2xl" style={{ top: egg === 'sun' ? '55%' : '44%' }} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={eggSvg(food)} alt="" className="h-[42svh] w-auto animate-[shake_0.5s_ease-in-out_infinite] drop-shadow-[0_0_40px_rgba(255,230,180,0.6)]" />
        )
      ) : (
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
      {/* M-R363 (client 2026-11-29): no 「マナジェム −◯」 at the birth (day 2; the mana is still taken) */}
      {stage === 'born' && <p className="animate-pulse text-xs text-white/60">タップ</p>}
    </button>
  );
}
