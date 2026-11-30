'use client';

import { eggMark, lookStepChoices, lookStepsLeftLabel, type BatiEggKind, type LookStepView, type LookStepWho } from '@obolo/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NeoChooser } from '@/components/onboarding/NeoChooser';
import { VoiceField } from '@/components/onboarding/StoryExtras';
import { TEMPLE_PLATE } from '@/components/atelier/temple';
import { getApi } from '@/lib/api';
import { spriteUrl } from '@/lib/onboarding/media';
import { fileToReference } from '@/lib/look';
import { MoonButton } from './MoonButton';

/**
 * Client 2026-11-27 (story M-R334; the rules are shared lookSteps.ts): a look changed step by step.
 *  - LookStepsPanel: {bati}'s 進化 (D03-S005b) and one's own 変身 (D03-S004). Client 2026-11-29 (too wordy, too
 *    complicated): the Moon temple with its water bowl behind (the latest {bati} chat's plate, not blurred), the look it
 *    has now cast above the water like a hologram, and ONE bubble — OBOLON's 「この姿から、どう変身させる？」. At the
 *    bottom the big mic in a fixed place (VoiceField steady + bare: the tap guard; the heard words never move it), the
 *    keyboard beside it, and 「参照画像を見せる」 (one picker): once a picture is chosen OBOLON asks
 *    「、、、この画像の、どの部分を、参照すればいい？」 and the answer is the part of it to use (LookStepBody.part). Each step
 *    takes one step's mana (never shown here). LOOK_STEP_MAX (4, M-R364) steps a round: after the first change a small
 *    「あと3回」 at the screen's edge (lookStepsLeftLabel); the decide key and 〔↶ ひとつ前の姿にもどす〕 small under the
 *    bowl; after the 4th only deciding is left and `limit` is said in the bubble.
 *  - LookPick4Panel: the four first pictures of one's own look (photo → four anime touches, 3 / 4 / 5 / 6 heads).
 * Neither knows about day 2: the labels, the lines and what happens when it is decided come from the caller, so an
 * Obolo Order member's later change (POST /me/look/steps/open first) uses the same panels.
 */
const SERIF = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';

/** the voice block at the bottom (VoiceField steady + bare: the words' place 120 + the mic 96 + its status 24 + pb-5 20) */
const VOICE_BLOCK = 260;

/** the one short line when a picture could not be made or cut cleanly (the API's LOOK_AGAIN) */
const AGAIN = 'うまく描けなかった……もういちど';

export interface StepLine {
  name: string;
  text: string;
  face?: string;
}

type Ref = { mime: 'image/jpeg'; data: string; url: string };

/**
 * Client 2026-11-30 (R28 playtest): a short balance is said plainly, with what to do next — never a silent stop.
 * `ok`: the deciding key's words; `fixing`: it was the deciding itself that ran short (a member's later change).
 */
export const noManaLine = (ok: string, fixing: boolean) =>
  fixing
    ? `、、、マナが足りない。この姿にするには、マナジェムを満たしてから、もう一度〔${ok}〕を押せ。`
    : `、、、マナが足りなくて、もう変身できない。今の姿で決めるなら〔${ok}〕を押せ。`;

const words = (e: unknown, fallback: string, ok = 'この姿にする', fixing = false) => {
  const x = e as { code?: string; message?: string } | null;
  if (x?.code === 'NO_MANA') return noManaLine(ok, fixing);
  if (x?.code === 'MODERATION' || x?.code === 'LOOK_NO_CHANGE' || x?.code === 'LOOK_LOCKED' || x?.code === 'BATI_LOOK_LOCKED' || x?.code === 'LOOK_STEPS_DONE') return x.message || fallback;
  // nothing was taken and nothing counted: the picture could not be made, or not cut cleanly (never shown badly cut)
  if (x?.code === 'LOOK_CUT_FAILED' || x?.code === 'LOOK_STEP_FAILED') return AGAIN;
  if (x?.code === 'PHOTO_NOT_ALLOWED') return 'ここでは、画像は使えません';
  return fallback;
};

/** OBOLON's one question over the look (client 2026-11-29: the only words on the screen) */
export const lookAsk = (who: LookStepWho, bati?: string) => (who === 'bati' ? `${bati || 'バティ'}の姿から、どう変身させる？` : 'この姿から、どう変身させる？');
/** OBOLON, once a reference picture is chosen */
export const REF_ASK = '、、、この画像の、どの部分を、参照すればいい？';

export function LookStepsPanel({
  who,
  counter,
  ok,
  more,
  spell,
  limit,
  image,
  egg,
  batiName,
  noImage = false,
  film = false,
  onSaid,
  onLimit,
  onStep,
  onDone,
}: {
  who: LookStepWho;
  /** 「進化」 / 「変身」: what the small 「あと◯回」 counts (read out by screen readers) */
  counter: string;
  ok: string;
  /** the small send key under the heard words (「変身させる」 / 「進化させる」) */
  more: string;
  /** (no longer shown: client 2026-11-29, no examples on this screen) */
  example?: string;
  /** {bati}'s line as it casts (「いくよ！」) */
  spell?: StepLine;
  /** OBOLON's line after the last step (「、、、今日の魔法は、ここまでだ。」) */
  limit?: StepLine;
  /** the picture before the round's own state arrives */
  image?: string | null;
  /** {bati}'s egg: the small ♀ / ♂ mark beside it */
  egg?: BatiEggKind;
  /** {bati}'s name, for OBOLON's question */
  batiName?: string;
  /** no picture may be used (M-R250, canUseMedia): no 「参照画像を見せる」 */
  noImage?: boolean;
  /** D03-S004: deciding plays the film of the bowl of water (~8 s, 〔スキップ〕) and shows the decided look full screen */
  film?: boolean;
  /** what was said, as said (the chat's bubble) */
  onSaid?: (text: string) => void;
  onLimit?: () => void;
  /** after each step: the new picture and the steps used */
  onStep?: (url: string, used: number) => void;
  /** decided: the picture worn now (null: there was nothing to decide), the steps used, the mana the deciding took */
  onDone: (r: { url: string | null; used: number; mana: number }) => void;
}) {
  const [view, setView] = useState<LookStepView | null>(null);
  const [text, setText] = useState('');
  /** what was said before the reference picture was chosen (the field then answers which part of it) */
  const [held, setHeld] = useState('');
  const [ref, setRef] = useState<Ref | null>(null);
  const [phase, setPhase] = useState<'ask' | 'cast' | 'film' | 'reveal'>('ask');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const told = useRef(false);
  const ended = useRef(false);

  const finish = (r: { url: string | null; used: number; mana: number }) => {
    if (ended.current) return;
    ended.current = true;
    onDone(r);
  };

  useEffect(() => {
    let live = true;
    getApi()
      .lookStepsInfo()
      .then((i) => {
        if (!live) return;
        const v = i[who];
        setView(v);
        // nothing to change (no look of one's own: a preset form) or decided already (a resumed day): on with the story
        if (!v.url || v.fixed) return finish({ url: v.url, used: v.used, mana: 0 });
      })
      .catch(() => setErr('うまく読みこめなかった……'));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [who]);

  const used = view?.used ?? 0;
  const leftLabel = lookStepsLeftLabel({ used, fixed: false });
  const choices = lookStepChoices({ used, fixed: false });
  const last = used > 0 && !choices.again;
  const picture = view?.url ?? image ?? null;

  // OBOLON's line when the last step is used (once, into the chat too)
  useEffect(() => {
    if (last && phase === 'ask' && !told.current) {
      told.current = true;
      onLimit?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last, phase]);

  const cast = async () => {
    const said = text.trim();
    const wish = ref ? held : said;
    const part = ref ? said : '';
    if ((!wish && !ref) || busy || last) return;
    setBusy(true);
    setErr(null);
    setPhase('cast');
    for (const t of [wish, part]) if (t) onSaid?.(t);
    const started = Date.now();
    try {
      const r = await getApi().lookStep({ who, wish, ...(ref ? { image: { mime: ref.mime, data: ref.data }, ...(part ? { part } : {}) } : {}) });
      // the water rises and the light clears: never a flash of a result
      await new Promise((go) => setTimeout(go, Math.max(0, 2600 - (Date.now() - started))));
      setView(r.steps);
      setText('');
      setHeld('');
      setRef(null);
      if (r.steps.url) onStep?.(r.steps.url, r.steps.used);
    } catch (e) {
      setErr(words(e, AGAIN, ok));
    }
    setPhase('ask');
    setBusy(false);
  };

  const goBack = async () => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await getApi().lookStepBack(who);
      setView(r.steps);
      if (r.steps.url) onStep?.(r.steps.url, r.steps.used);
    } catch {
      setErr('うまく戻せなかった……もういちど');
    }
    setBusy(false);
  };

  // decided: the round is closed and the look worn (asked at once, R28: while the film of the bowl of water plays) →
  // (the look full screen →) on. A refusal (a short balance, a lapsed round) is said in the bubble after the film.
  const fixing = useRef<ReturnType<ReturnType<typeof getApi>['lookStepFix']> | null>(null);
  const settle = async () => {
    try {
      const r = await (fixing.current ?? getApi().lookStepFix(who));
      const done = { url: r.steps.url, used: r.steps.used, mana: r.mana };
      if (!film) return finish(done);
      if (r.steps.url) setView(r.steps);
      setPhase('reveal');
      setTimeout(() => finish(done), 2800);
    } catch (e) {
      setErr(words(e, 'うまく決められなかった……もういちど', ok, true));
      setPhase('ask');
      setBusy(false);
    } finally {
      fixing.current = null;
    }
  };
  const decide = () => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    const asked = getApi().lookStepFix(who);
    // (its refusal is said when the film ends: never an unhandled rejection meanwhile)
    asked.catch(() => undefined);
    fixing.current = asked;
    if (film) return setPhase('film');
    void settle();
  };

  const pick = async (f: File) => {
    try {
      const r = await fileToReference(f);
      // what was said already stays the wish; the field now answers which part of the picture
      if (!ref && text.trim()) setHeld(text.trim());
      setText('');
      setRef(r);
      setErr(null);
    } catch {
      setErr('その画像は、読みこめなかった……');
    }
  };

  if (!view || !picture) {
    return (
      <TemplePlate>
        {() => (
          <>
            <p className="absolute inset-x-6 top-[40svh] text-center text-sm tracking-[0.3em] text-amber-100/70" style={{ fontFamily: SERIF }}>
              {err ?? '……'}
            </p>
            {err && (
              <div className="absolute inset-x-0 top-[48svh]">
                <Quiet onClick={() => finish({ url: image ?? null, used: 0, mana: 0 })}>このまま進む</Quiet>
              </div>
            )}
          </>
        )}
      </TemplePlate>
    );
  }

  if (phase === 'film') return <FixFilm picture={picture} onDone={() => void settle()} />;
  if (phase === 'reveal')
    return (
      // 決めた姿が、背景のない大きな絵になって、画面いっぱいに、ドーンと出る
      <div className="absolute inset-0 z-[30] flex items-center justify-center overflow-hidden bg-black/85">
        <span aria-hidden className="absolute inset-0 animate-[fadeIn_0.4s_ease-out] bg-[radial-gradient(circle,rgba(255,220,140,0.38),transparent_62%)]" />
        <span aria-hidden className="mystic-motes absolute inset-0" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={picture} alt="" className="look-boom relative max-h-[86svh] w-[92vw] max-w-lg object-contain" style={{ filter: 'drop-shadow(0 0 46px rgba(255,214,140,0.7))' }} />
      </div>
    );

  const casting = phase === 'cast';
  // the one bubble: OBOLON's question (or what went wrong, {bati}'s spell while it casts, the last step's line)
  const line: StepLine = err
    ? { name: 'OBOLON', text: err }
    : casting && spell
      ? spell
      : last && limit
        ? limit
        : { name: 'OBOLON', text: ref ? REF_ASK : lookAsk(who, batiName) };
  const canSend = !casting && !busy && (!!text.trim() || !!ref);

  return (
    <TemplePlate>
      {(bowl) => {
        const picBottom = bowl.y - bowl.w * 0.06;
        const picH = Math.max(150, Math.min(bowl.H * 0.4, picBottom - 196));
        // R28 playtest (client 2026-11-30): on a short screen (a phone's browser bars) the row under the bowl fell inside
        // the voice block at the bottom and 〔この姿にする〕 could not be pressed — it stays above that block (and in front)
        const rowTop = last ? bowl.y + bowl.w * 0.16 : Math.min(bowl.y + bowl.w * 0.16, bowl.H - VOICE_BLOCK - 40);
        return (
          <>
            {/* the one bubble, OBOLON's small round icon beside it; the reference picture small at its end */}
            <div className="pt-safe absolute inset-x-0 top-[6.5rem] z-10 px-4" style={{ fontFamily: SERIF }}>
              <div className="mx-auto flex max-w-sm items-start gap-2" data-testid="look-bubble">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={line.face ?? spriteUrl('obolon')} alt={line.name} className="h-10 w-10 shrink-0 rounded-full border border-amber-200/40 bg-black/50 object-contain p-0.5" />
                <p key={line.text} className="min-w-0 flex-1 animate-[fadeIn_0.5s_ease-out] rounded-2xl rounded-tl-sm bg-black/55 px-3.5 py-2.5 text-[15px] leading-relaxed text-amber-50 backdrop-blur-sm [text-shadow:0_1px_3px_rgba(0,0,0,0.8)]">
                  {line.text}
                </p>
                {ref && (
                  <div className="relative shrink-0" data-testid="look-ref">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={ref.url} alt="参照画像" className="h-12 w-12 rounded-lg object-cover ring-1 ring-cyan-100/60" />
                    {!casting && (
                      <button type="button" onClick={() => (setRef(null), setText(held), setHeld(''))} aria-label="参照画像をとりけす" className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-black/80 text-[11px] leading-none text-white/80 ring-1 ring-white/30">
                        ×
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* the look it has now, cast above the water like a hologram */}
            <Hologram picture={picture} x={bowl.x} bottom={bowl.H - picBottom} height={picH} beam={bowl.y - picBottom + 6} width={bowl.w} casting={casting}>
              {who === 'bati' && egg && <EggMark egg={egg} className="absolute -right-2 top-[6%]" />}
            </Hologram>

            {/* small, at the screen's edge: 「あと◯回」 once something changed (M-R364) */}
            {leftLabel && (
              <p data-testid="look-steps-left" aria-label={`${counter} ${leftLabel}`} className="absolute right-4 z-10 animate-[fadeIn_0.6s_ease-out] text-[11px] tracking-[0.18em] text-amber-100/75" style={{ top: bowl.y - 8, fontFamily: SERIF }}>
                {leftLabel}
              </p>
            )}

            {/* small, under the bowl: the look before the last step (M-R338) and deciding it */}
            {!casting && (
              <div className={`pointer-events-none absolute inset-x-0 z-20 flex items-center justify-center gap-2 px-4 [&>*]:pointer-events-auto ${last ? 'flex-col' : ''}`} style={{ top: last ? rowTop + 24 : rowTop, fontFamily: SERIF }}>
                {view.canBack && (
                  <button type="button" disabled={busy} onClick={() => void goBack()} data-testid="look-step-back" className="rounded-full border border-white/20 bg-black/45 px-3 py-1.5 text-[11px] tracking-wider text-white/75 backdrop-blur-sm disabled:opacity-40">
                    ↶ ひとつ前の姿にもどす
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={decide}
                  data-testid="look-step-decide"
                  className={`rounded-full border border-amber-200/80 bg-gradient-to-b from-amber-200/25 to-amber-500/10 tracking-widest text-amber-50 shadow-[0_0_18px_rgba(255,210,130,0.25)] backdrop-blur-sm disabled:opacity-40 ${last ? 'px-8 py-3 text-[15px]' : 'px-3.5 py-1.5 text-[12px]'}`}
                >
                  {busy && !casting ? '……' : ok}
                </button>
              </div>
            )}

            {/* the controls: the big mic in a fixed place, the keyboard beside it, the reference picture at its left */}
            {!last && (
              <div inert={casting || undefined} className={`pb-safe pointer-events-none absolute inset-x-0 bottom-0 z-10 px-4 pb-5 transition-opacity ${casting ? 'opacity-40' : ''}`}>
                <div className="mx-auto max-w-sm">
                  <VoiceField
                    steady
                    bare
                    value={text}
                    onChange={setText}
                    placeholder=""
                    maxLength={60}
                    under={
                      canSend && (
                        <button type="button" onClick={() => void cast()} data-testid="look-step-cast" className="mt-0.5 rounded-full border border-amber-200/80 bg-gradient-to-b from-amber-200/30 to-amber-500/10 px-5 py-1.5 text-[13px] tracking-widest text-amber-50 shadow-[0_0_16px_rgba(255,210,130,0.3)]" style={{ fontFamily: SERIF }}>
                          ✦ {more}
                        </button>
                      )
                    }
                    beside={
                      !noImage && (
                        <>
                          <input
                            ref={file}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            data-testid="look-ref-input"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              if (f) void pick(f);
                            }}
                          />
                          <button type="button" onClick={() => file.current?.click()} data-testid="look-ref-button" aria-label="参照画像を見せる" className="relative grid h-11 w-11 place-items-center rounded-full border border-white/25 bg-black/35 text-white/70">
                            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                              <rect x="6.5" y="2.5" width="11" height="19" rx="2.2" />
                              <path d="M8.8 15.5l2.2-2.6 1.7 1.9 1.3-1.4 1.7 2.1" />
                              <circle cx="10.4" cy="9" r="1" />
                              <path d="M11 19h2" />
                            </svg>
                            <span className="absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap text-[9px] tracking-wider text-white/55" style={{ fontFamily: SERIF }}>
                              参照画像を見せる
                            </span>
                          </button>
                        </>
                      )
                    }
                  />
                </div>
              </div>
            )}
          </>
        );
      }}
    </TemplePlate>
  );
}

/** where the bowl of water is on the screen (px), from the temple plate as it covers the screen */
export interface Bowl {
  x: number;
  y: number;
  w: number;
  W: number;
  H: number;
}

/**
 * Client 2026-11-29: the background of the latest {bati} chat (BatiFirstTalk / AtelierChat) — the Moon temple with its
 * water bowl (TEMPLE_PLATE), not blurred, covering the screen; the children are placed by the bowl's place on it.
 */
export function TemplePlate({ children }: { children: (bowl: Bowl) => ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ W: number; H: number } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setSize({ W: el.clientWidth, H: el.clientHeight });
    read();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(read) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);
  const a = TEMPLE_PLATE.aspect;
  const W = size?.W ?? 390;
  const H = size?.H ?? 844;
  // cover: the plate fills the screen, cut at the sides (or top and bottom) evenly
  const pw = W / H > a ? W : H * a;
  const ph = pw / a;
  const ox = (W - pw) / 2;
  const oy = (H - ph) / 2;
  const bowl: Bowl = { x: ox + TEMPLE_PLATE.bowl.u * pw, y: oy + TEMPLE_PLATE.bowl.v * ph, w: TEMPLE_PLATE.bowl.w * pw, W, H };
  return (
    <div ref={box} className="absolute inset-0 z-20 overflow-hidden bg-[#05060f] text-amber-50" data-testid="look-steps">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={TEMPLE_PLATE.src} alt="" aria-hidden className="absolute max-w-none" style={{ left: ox, top: oy, width: pw, height: ph }} />
      {/* the water glows a little: the projector of the look */}
      <span aria-hidden className="holo-pool absolute rounded-[50%]" style={{ left: bowl.x - bowl.w * 0.42, top: bowl.y - bowl.w * 0.1, width: bowl.w * 0.84, height: bowl.w * 0.2 }} />
      {/* a soft dark at the top and the bottom, so the bubble and the controls read (the plate itself stays sharp) */}
      <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/55 to-transparent" />
      <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-black/75 via-black/40 to-transparent" />
      {size && children(bowl)}
    </div>
  );
}

/** the light motes drifting up round the hologram: left (%), size (px), duration (s), delay (s), drift (px), rise (px) */
const MOTES: [number, number, number, number, number, number][] = [
  [8, 3, 5.2, 0, 6, 210],
  [18, 2, 6.8, 1.4, -4, 260],
  [27, 3, 4.6, 2.6, 8, 180],
  [36, 2, 7.4, 0.8, -6, 290],
  [47, 4, 5.8, 3.4, 4, 240],
  [56, 2, 6.2, 1.9, -8, 200],
  [64, 3, 5.0, 4.1, 6, 270],
  [73, 2, 7.0, 0.4, -4, 230],
  [82, 3, 5.6, 2.2, 8, 190],
  [91, 2, 6.4, 3.0, -6, 250],
];

/**
 * The look as a hologram the water casts (client 2026-11-29): slightly see-through, a cyan / gold glow, faint scan lines
 * on the figure only, a beam from the water, light motes drifting up round it, a slow float and sway. Transform and
 * opacity only; prefers-reduced-motion: still (no float, no motes).
 */
export function Hologram({ picture, x, bottom, height, beam, width, casting, children }: { picture: string; x: number; bottom: number; height: number; beam: number; width: number; casting: boolean; children?: ReactNode }) {
  const w = Math.min(height * 0.9, width * 2.1);
  const mask = { WebkitMaskImage: `url("${picture}")`, maskImage: `url("${picture}")`, WebkitMaskSize: 'contain', maskSize: 'contain', WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat', WebkitMaskPosition: 'bottom', maskPosition: 'bottom' } as const;
  return (
    <div className="pointer-events-none absolute" style={{ left: x - w / 2, bottom, width: w, height }} data-testid="look-hologram">
      {/* the beam from the water up to the look */}
      <span aria-hidden className="holo-beam absolute left-[14%] right-[14%]" style={{ bottom: -beam, height: height * 0.7 + beam }} />
      <div className="holo-float absolute inset-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={picture} src={picture} alt="" className={`holo-pic absolute inset-0 h-full w-full object-contain object-bottom ${casting ? 'look-cast' : 'look-arrive'}`} />
        {/* scan lines on the figure only (masked by the picture itself) */}
        <span aria-hidden className="holo-lines absolute inset-0" style={mask} />
        {children}
      </div>
      {MOTES.map(([l, s, d, delay, dx, rise], k) => (
        <span key={k} aria-hidden className="holo-mote absolute" style={{ left: `${l}%`, bottom: -beam * 0.6, width: s, height: s, animationDuration: `${d}s`, animationDelay: `${delay}s`, ['--dx' as string]: `${dx}px`, ['--rise' as string]: `${-rise}px` }} />
      ))}
      {casting && <span aria-hidden className="look-rise absolute inset-x-[6%] bottom-0 top-0 rounded-[45%]" />}
    </div>
  );
}

/**
 * D03-S004 〔映像（映画の場面・約8秒）〕 drawn with light (no painted film yet): the water of the bowl rises and wraps the
 * visitor, light spirals up inside it, it clears, and the still surface shows the decided look. 〔スキップ〕 at the
 * corner; for those who ask for less motion it is a short still.
 */
function FixFilm({ picture, onDone }: { picture: string; onDone: () => void }) {
  const done = useRef(false);
  const end = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };
  useEffect(() => {
    const calm = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(end, calm ? 1800 : 8000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div data-testid="look-fix-film" className="absolute inset-0 z-[30] overflow-hidden bg-[#03040c]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/onboarding/s/d2-moon-in.jpg" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover opacity-35" />
      <span aria-hidden className="mystic-motes absolute inset-0" />
      {/* the water rises and wraps us */}
      <span aria-hidden className="film-water absolute inset-x-0 bottom-0 h-full" />
      {/* light spirals up inside the water */}
      <span aria-hidden className="film-spiral absolute left-1/2 top-1/2 h-[120vmax] w-[120vmax]" />
      {/* it clears: the still surface, the decided look on it */}
      <div className="film-surface absolute inset-x-0 bottom-[14svh] flex flex-col items-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={picture} alt="" className="max-h-[46svh] max-w-[70vw] object-contain" style={{ filter: 'drop-shadow(0 0 30px rgba(190,225,255,0.6))' }} />
        <span aria-hidden className="look-water -mt-3 h-[8svh] w-[80vw] max-w-md rounded-[50%]" />
      </div>
      <button type="button" onClick={end} className="pb-safe absolute bottom-4 right-4 rounded-full border border-white/25 bg-black/40 px-3 py-1 text-[11px] tracking-widest text-white/60">
        スキップ
      </button>
    </div>
  );
}

/** what one's own look screen answered (D03-S004): `f_d03_photo`, `f_d03_card` */
export interface Pick4Flags {
  photo?: 'folder' | 'camera';
  card?: number;
}

export function LookPick4Panel({
  noPhoto = false,
  spell,
  onSaid,
  onChooseForm,
  onDone,
}: {
  /** M-R250: no photo may be used — the wished look is said by voice */
  noPhoto?: boolean;
  spell?: StepLine;
  onSaid?: (text: string) => void;
  /** nothing could be drawn: one of the eight prepared forms instead */
  onChooseForm: (id: string) => Promise<void>;
  /** the base chosen (null: a prepared form) */
  onDone: (url: string | null, flags?: Pick4Flags) => void;
}) {
  const [phase, setPhase] = useState<'ask' | 'making' | 'pick' | 'failed' | 'forms'>('ask');
  const [wish, setWish] = useState('');
  const [cands, setCands] = useState<{ id: string; url: string }[]>([]);
  const [via, setVia] = useState<'folder' | 'camera' | undefined>();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const last = useRef<Parameters<ReturnType<typeof getApi>['lookPick4']>[0] | null>(null);
  const folder = useRef<HTMLInputElement>(null);

  const draw = async (body: Parameters<ReturnType<typeof getApi>['lookPick4']>[0]) => {
    last.current = body;
    setErr(null);
    setPhase('making');
    const started = Date.now();
    try {
      const r = await Promise.race([getApi().lookPick4(body), new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), 180_000))]);
      await new Promise((go) => setTimeout(go, Math.max(0, 3600 - (Date.now() - started))));
      if (!r.candidates.length) return setPhase('failed');
      setCands(r.candidates);
      setPhase('pick');
    } catch (e) {
      setErr(words(e, ''));
      setPhase('failed');
    }
  };

  const choose = async (c: { id: string; url: string }, k: number) => {
    if (busy) return;
    setBusy(true);
    try {
      await getApi().lookStepBase(c.id);
      onDone(c.url, { photo: via, card: k + 1 });
    } catch {
      setErr('うまく決められなかった……もう一度');
      setBusy(false);
    }
  };

  if (phase === 'forms')
    return (
      <NeoChooser
        onChoose={async (id) => {
          await onChooseForm(id);
          onDone(null);
        }}
      />
    );

  if (phase === 'making')
    return (
      <Veil>
        <div className="mx-auto mt-[22svh] flex max-w-sm flex-col gap-4 px-6" style={{ fontFamily: SERIF }}>
          {wish.trim() && <p className="max-w-[85%] self-end rounded-2xl rounded-br-sm bg-amber-200/90 px-3 py-2 text-[15px] text-amber-950">{wish.trim()}</p>}
          {spell && <Said line={spell} />}
          <div className="relative mx-auto mt-4 h-40 w-72" aria-hidden>
            <span className="look-water absolute inset-x-0 bottom-0 h-20 rounded-[50%]" />
            <span className="look-rise absolute inset-x-10 bottom-4 top-0 rounded-[45%]" />
          </div>
        </div>
      </Veil>
    );

  if (phase === 'failed')
    return (
      <Sheet>
        <p className="text-center text-amber-100">{err || AGAIN}</p>
        <div className="mt-4 flex flex-col gap-2">
          <Gold onClick={() => (last.current ? void draw(last.current) : setPhase('ask'))}>もう一度</Gold>
          <Plain onClick={() => setPhase('forms')}>用意された8つの姿から選ぶ</Plain>
        </div>
      </Sheet>
    );

  if (phase === 'pick')
    return (
      <Sheet>
        {/* M-R363 (client 2026-11-29): no 「マナジェム −◯」 over the four (the story's day 2 only uses them; the mana is still taken) */}
        <div className="mt-2 grid grid-cols-2 gap-3">
          {cands.map((c, k) => (
            <button key={c.id} disabled={busy} onClick={() => void choose(c, k)} aria-label={`${k + 1}枚目`} className="overflow-hidden rounded-2xl border border-amber-200/30 bg-white/5 transition active:scale-[0.97] disabled:opacity-60">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.url} alt="" className="aspect-[3/4] w-full object-contain" />
            </button>
          ))}
        </div>
        {err && <p className="mt-2 text-center text-xs text-rose-300">{err}</p>}
      </Sheet>
    );

  // ask: the photo's two ways in, or (no photo) the wished look by voice
  return (
    <Sheet>
      {noPhoto ? (
        <>
          <VoiceField
            steady
            value={wish}
            onChange={setWish}
            placeholder="例「銀色の髪の、星の旅人」"
            maxLength={60}
          />
          <div className="mt-3">
            <Gold
              disabled={!wish.trim()}
              onClick={() => {
                onSaid?.(wish.trim());
                void draw({ wish: wish.trim() });
              }}
            >
              これにする
            </Gold>
          </div>
        </>
      ) : (
        <>
          {/* one picker (client 2026-11-29): the phone's own menu already offers the library, the camera and files */}
          {[folder].map((r, k) => (
            <input
              key={k}
              ref={r}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  const p = await fileToReference(f);
                  const way = 'folder' as const;
                  setVia(way);
                  // the photo is only handed to the painter (never kept here or there)
                  void draw({ photo: { mime: p.mime, data: p.data }, via: way });
                } catch {
                  setErr('その写真は、読みこめなかった……');
                }
              }}
            />
          ))}
          <p className="text-[11px] leading-relaxed text-white/55">自分だけが写っている写真にしてね。ほかの人の顔は使えません。写真は、姿を作るためだけに使い、作ったあとは残しません</p>
          {err && <p className="mt-2 text-xs text-amber-200/80">{err}</p>}
          <div className="mt-3 flex flex-col gap-2">
            <MoonButton onClick={() => folder.current?.click()}>自分の姿を器の水に映す</MoonButton>
          </div>
        </>
      )}
    </Sheet>
  );
}

/** ♀ (the moon egg) / ♂ (the sun egg): a small glowing mark beside {bati} — on the screen only, never in its picture */
export function EggMark({ egg, className = '' }: { egg: BatiEggKind; className?: string }) {
  const m = eggMark(egg);
  return (
    <span
      data-testid="egg-mark"
      aria-label={m === '♀' ? '月のたまごの子' : '太陽のたまごの子'}
      className={`egg-mark grid h-7 w-7 place-items-center rounded-full text-[15px] leading-none ${m === '♀' ? 'text-sky-100' : 'text-amber-100'} ${className}`}
      style={{ textShadow: m === '♀' ? '0 0 10px rgba(190,220,255,0.95)' : '0 0 10px rgba(255,214,140,0.95)' }}
    >
      {m}
    </span>
  );
}

function Said({ line }: { line: StepLine }) {
  return (
    <div className="flex max-w-[88%] animate-[fadeIn_0.5s_ease-out] items-start gap-2 self-start">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {line.face && <img src={line.face} alt="" className="h-9 w-9 shrink-0 object-contain" />}
      <div>
        <p className="text-[10px] tracking-[0.2em] text-amber-100/65">{line.name}</p>
        <p className="rounded-2xl rounded-tl-sm bg-white/10 px-3 py-2 text-[15px] text-amber-50">{line.text}</p>
      </div>
    </div>
  );
}

/** the bowl of water's room: the Moon temple dimmed, a few motes of light (still for those who ask for less motion) */
function Veil({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-20 overflow-hidden bg-black/70 text-amber-50 backdrop-blur-[2px]">
      <span aria-hidden className="mystic-motes absolute inset-0" />
      {children}
    </div>
  );
}

function Sheet({ children }: { children: ReactNode }) {
  return (
    <div className="pb-safe absolute inset-x-0 bottom-0 z-20 max-h-[90svh] overflow-y-auto rounded-t-3xl border-t border-amber-200/30 bg-black/85 px-5 pb-8 pt-5 text-amber-50 backdrop-blur-md">
      <div className="mx-auto max-w-md">{children}</div>
    </div>
  );
}

function Gold({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="w-full rounded-full border border-amber-200/80 bg-gradient-to-b from-amber-200/25 to-amber-500/10 py-3.5 text-[16px] tracking-widest text-amber-50 disabled:opacity-40">
      {children}
    </button>
  );
}

function Plain({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="w-full rounded-full border border-white/30 bg-black/30 py-3 text-sm tracking-wider text-white/85 disabled:opacity-40">
      {children}
    </button>
  );
}

function Quiet({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="mx-auto block py-1 text-xs text-white/50 underline">
      {children}
    </button>
  );
}
