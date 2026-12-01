'use client';

import { GACHA_PALETTE, GACHA_PLANETS, gachaArchetype, MAKE_COST, formatMana, type GachaColour, type LookGachaBody, type LookGachaCandidate } from '@obolo/shared';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { NeoChooser } from '@/components/onboarding/NeoChooser';
import { VoiceField } from '@/components/onboarding/StoryExtras';
import { getApi } from '@/lib/api';
import { spriteUrl } from '@/lib/onboarding/media';
import { FixFilm, TemplePlate, type Bowl, type StepLine } from './LookSteps';

/**
 * D03-S004 (client 2026-11-30 / 12-01; the rules are shared lookGacha.ts): one's own space look as a planet gacha, on the
 * Moon temple with its water bowl (TemplePlate).
 *  1. the selfie on the water (client 2026-12-01: an in-app FRONT camera only — no photo library — so the input is a
 *     steady front face): the live picture on the water inside the bowl's gold rim, mirrored like a mirror, an oval face
 *     guide, a ripple; one big shutter orb; the shot shown on the water with 〔これでいい〕〔撮りなおす〕. The picture sent
 *     is not mirrored, and is never kept (only handed to the painter). No photo may be used (`noPhoto`, M-R250) or the
 *     camera is refused / missing: the look in words (OBOLON says why when it was the camera).
 *  2. the favourite colour: glowing magic orbs, one a palette colour and a prismatic おまかせ, floating at different
 *     heights over the bowl; the one touched glows and sinks into the water.
 *  3. the favourite planet: the 9 in a carousel; above the highlighted one its 8 archetypes as dark silhouettes with a
 *     faint rim glow (public/look/gacha/sil), 「？ × 8」, its one line under it.
 *  4. the ritual while the four paint (~30 s): OBOLON's spell, the water glows, four orbs rise and breathe, then crack one
 *     by one into the silhouette of what they hold and the look (nothing is rarer than anything else: no odds).
 *  5. the four with their names; 〔もう一度呼び出す〕 draws four again (a re-roll: its own small mana, the first pull free);
 *     the one tapped is the look — worn and confirmed at once (POST base → fix: the profile look's mana, the
 *     expressions, the back view and the figures as before), the film of the bowl, the look full screen.
 */
const SERIF = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
const AGAIN = 'うまく描けなかった……もういちど';
/** the shortest ritual (the orbs must be seen rising before they crack), and the time between two cracks */
const RISE_MS = 5200;
const CRACK_GAP_MS = 900;
/** how long the silhouette shows before the look comes out of it */
const SIL_MS = 520;

export interface GachaLines {
  camera: StepLine;
  noCamera: StepLine;
  words: StepLine;
  colour: StepLine;
  planet: StepLine;
  spell: StepLine;
  pick: StepLine;
}
/** what the screen answered: `f_d03_photo`, `f_d03_card`, `f_d03_colour`, `f_d03_planet`, `f_d03_pulls` */
export interface GachaFlags {
  photo?: 'camera' | 'words';
  card?: number;
  colour?: string;
  planet?: string;
  pulls?: number;
}

type Phase = 'camera' | 'words' | 'colour' | 'planet' | 'ritual' | 'failed' | 'forms' | 'film' | 'reveal';

const errLine = (e: unknown, fallback: string): string => {
  const x = e as { code?: string; message?: string } | null;
  if (x?.code === 'NO_MANA') return '、、、マナが足りない。マナジェムを満たしてから、もう一度呼び出せ。今の4つから選ぶこともできる。';
  if (x?.code === 'MODERATION' || x?.code === 'LOOK_LOCKED' || x?.code === 'LOOK_STEPS_DONE') return x.message || fallback;
  if (x?.code === 'PHOTO_NOT_ALLOWED') return 'ここでは、写真は使えません';
  return fallback;
};

export function LookGacha({
  lines,
  noPhoto = false,
  onSaid,
  onChooseForm,
  onDone,
}: {
  lines: GachaLines;
  /** M-R250: no photo may be used — the look in words */
  noPhoto?: boolean;
  onSaid?: (text: string) => void;
  /** nothing could be drawn: one of the eight prepared forms instead */
  onChooseForm: (id: string) => Promise<void>;
  /** the look decided (null: a prepared form) */
  onDone: (url: string | null, flags: GachaFlags) => void;
}) {
  const [phase, setPhase] = useState<Phase>(noPhoto ? 'words' : 'camera');
  const [cameraLost, setCameraLost] = useState(false);
  const [photo, setPhoto] = useState<{ mime: 'image/jpeg'; data: string } | null>(null);
  const [wish, setWish] = useState('');
  const [colour, setColour] = useState<string | null>(null);
  const [planet, setPlanet] = useState<string>('earth');
  const [cands, setCands] = useState<LookGachaCandidate[] | null>(null);
  const [pulls, setPulls] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [price, setPrice] = useState<number>(MAKE_COST.lookGacha);
  const [picked, setPicked] = useState<LookGachaCandidate | null>(null);
  const [run, setRun] = useState(0);
  const ended = useRef(false);
  const fixing = useRef<Promise<unknown> | null>(null);

  useEffect(() => {
    getApi()
      .lookStepsInfo()
      .then((i) => i.prices?.gacha && setPrice(i.prices.gacha))
      .catch(() => undefined);
  }, []);

  const flags = (): GachaFlags => ({ photo: photo ? 'camera' : 'words', colour: colour ?? undefined, planet, pulls });
  const finish = (url: string | null, extra: GachaFlags = {}) => {
    if (ended.current) return;
    ended.current = true;
    onDone(url, { ...flags(), ...extra });
  };

  const pull = async () => {
    if (!colour) return;
    const body: LookGachaBody = { colour, planet, ...(photo ? { photo, via: 'camera' as const } : { wish: wish.trim() }) };
    setErr(null);
    setCands(null);
    setPicked(null);
    setRun((n) => n + 1);
    setPhase('ritual');
    try {
      const r = await Promise.race([getApi().lookGacha(body), new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), 180_000))]);
      if (!r.candidates.length) {
        setErr(AGAIN);
        return setPhase('failed');
      }
      setPulls(r.pulls);
      setCands(r.candidates);
    } catch (e) {
      console.warn('look gacha: the pull failed', e);
      const line = errLine(e, AGAIN);
      // a re-roll refused (a short balance): the four of before stay to choose from
      if ((e as { code?: string })?.code === 'NO_MANA' && cands?.length) {
        setCands(cands);
        setErr(line);
        return;
      }
      setErr(line);
      setPhase((e as { code?: string })?.code === 'MODERATION' && !photo ? 'words' : 'failed');
    }
  };

  // tap one → it is the look: the round's picture, decided at once (asked while the film of the bowl plays)
  const choose = (c: LookGachaCandidate) => {
    if (picked) return;
    setPicked(c);
    setErr(null);
    const asked = (async () => {
      await getApi().lookStepBase(c.id);
      return getApi().lookStepFix('self');
    })();
    asked.catch(() => undefined);
    fixing.current = asked;
    setTimeout(() => setPhase('film'), 900);
  };
  const settle = async () => {
    const c = picked;
    try {
      await fixing.current;
      setPhase('reveal');
      setTimeout(() => finish(c?.url ?? null, { card: c && cands ? cands.findIndex((x) => x.id === c.id) + 1 : undefined }), 2800);
    } catch (e) {
      setErr(errLine(e, 'うまく決められなかった……もういちど'));
      setPicked(null);
      setPhase('ritual');
    }
  };

  if (phase === 'forms')
    return (
      <NeoChooser
        onChoose={async (id) => {
          await onChooseForm(id);
          finish(null);
        }}
      />
    );
  if (phase === 'film' && picked) return <FixFilm picture={picked.url} onDone={() => void settle()} />;
  if (phase === 'reveal' && picked)
    return (
      <div className="absolute inset-0 z-[30] flex items-center justify-center overflow-hidden bg-black/85" data-testid="gacha-reveal">
        <span aria-hidden className="absolute inset-0 animate-[fadeIn_0.4s_ease-out] bg-[radial-gradient(circle,rgba(255,220,140,0.38),transparent_62%)]" />
        <span aria-hidden className="mystic-motes absolute inset-0" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={picked.url} alt="" className="look-boom relative max-h-[86svh] w-[92vw] max-w-lg object-contain" style={{ filter: 'drop-shadow(0 0 46px rgba(255,214,140,0.7))' }} />
      </div>
    );

  return (
    <TemplePlate>
      {(bowl) => (
        <div className="absolute inset-0" data-testid="look-gacha" data-phase={phase}>
          {phase === 'camera' && (
            <CameraBowl
              bowl={bowl}
              line={lines.camera}
              onShot={(p) => {
                setPhoto(p);
                setPhase('colour');
              }}
              onLost={() => {
                setCameraLost(true);
                setPhase('words');
              }}
            />
          )}
          {phase === 'words' && (
            <WordsBowl
              line={err ? { name: 'OBOLON', text: err } : cameraLost ? lines.noCamera : lines.words}
              value={wish}
              onChange={setWish}
              onSend={() => {
                const w = wish.trim();
                if (!w) return;
                onSaid?.(w);
                setErr(null);
                setPhase('colour');
              }}
            />
          )}
          {phase === 'colour' && (
            <ColourOrbs
              bowl={bowl}
              line={lines.colour}
              onPick={(c) => {
                setColour(c.id);
                setPhase('planet');
              }}
            />
          )}
          {phase === 'planet' && <PlanetCarousel line={lines.planet} planet={planet} onPlanet={setPlanet} onPull={() => void pull()} />}
          {phase === 'ritual' && (
            <Ritual
              key={run}
              bowl={bowl}
              spell={lines.spell}
              pick={lines.pick}
              err={err}
              cands={cands}
              picked={picked}
              price={price}
              onChoose={choose}
              onAgain={() => void pull()}
            />
          )}
          {phase === 'failed' && (
            <>
              <Bubble line={{ name: 'OBOLON', text: err || AGAIN }} />
              <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col gap-2 px-6 pb-10" style={{ fontFamily: SERIF }}>
                <Gold onClick={() => void pull()}>もう一度</Gold>
                <Plain onClick={() => setPhase('forms')}>用意された8つの姿から選ぶ</Plain>
              </div>
            </>
          )}
        </div>
      )}
    </TemplePlate>
  );
}

/** OBOLON's one bubble at the top (his small round icon beside it) */
function Bubble({ line }: { line: StepLine }) {
  return (
    <div className="pt-safe absolute inset-x-0 top-[5.5rem] z-20 px-4" style={{ fontFamily: SERIF }}>
      <div className="mx-auto flex max-w-sm items-start gap-2" data-testid="gacha-bubble">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={line.face ?? spriteUrl('obolon')} alt={line.name} className="h-10 w-10 shrink-0 rounded-full border border-amber-200/40 bg-black/50 object-contain p-0.5" />
        <p key={line.text} className="min-w-0 flex-1 animate-[fadeIn_0.5s_ease-out] rounded-2xl rounded-tl-sm border border-amber-200/35 bg-black/60 px-3.5 py-2.5 text-[15px] leading-relaxed text-amber-50 backdrop-blur-sm [text-shadow:0_1px_3px_rgba(0,0,0,0.8)]">
          {line.text}
        </p>
      </div>
    </div>
  );
}

// --- 1. the selfie on the water ----------------------------------------------------------------------------------------

/** the round water mirror above the bowl (px): its centre and diameter */
const mirrorOf = (bowl: Bowl) => {
  const d = Math.min(bowl.W * 0.8, bowl.H * 0.42, 420);
  return { cx: bowl.x, cy: Math.max(bowl.H * 0.17 + d / 2 + 70, bowl.y - d * 0.42), d };
};

/** the selfie: the front camera live on the water (mirrored), the shot; the picture sent un-mirrored, 1024 px at most */
function CameraBowl({ bowl, line, onShot, onLost }: { bowl: Bowl; line: StepLine; onShot: (p: { mime: 'image/jpeg'; data: string }) => void; onLost: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [state, setState] = useState<'asking' | 'live' | 'tap' | 'shot'>('asking');
  const [shot, setShot] = useState<{ url: string; data: string } | null>(null);
  const [flash, setFlash] = useState(false);

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };
  const start = async () => {
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!md?.getUserMedia) return onLost();
    try {
      // iOS Safari: the video must be muted and playsinline to play without a tap; the prompt itself needs no gesture
      const s = await md.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false });
      stream.current = s;
      const v = video.current;
      if (!v) return stop();
      v.srcObject = s;
      v.muted = true;
      v.playsInline = true;
      try {
        await v.play();
        setState('live');
      } catch {
        // autoplay refused (a low-power mode): one tap on the water starts it
        setState('tap');
      }
    } catch {
      // refused, no camera, or the camera is busy: the look in words
      stop();
      onLost();
    }
  };
  useEffect(() => {
    void start();
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const take = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    // the middle square of the frame (the face guide's place), not mirrored, at most 1024 px
    const side = Math.min(v.videoWidth, v.videoHeight);
    const out = Math.min(1024, side);
    const c = document.createElement('canvas');
    c.width = out;
    c.height = out;
    const g = c.getContext('2d');
    if (!g) return;
    g.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, out, out);
    const url = c.toDataURL('image/jpeg', 0.9);
    setFlash(true);
    setTimeout(() => setFlash(false), 450);
    setShot({ url, data: url.slice(url.indexOf(',') + 1) });
    setState('shot');
    v.pause();
  };
  const again = () => {
    setShot(null);
    setState('live');
    void video.current?.play().catch(() => setState('tap'));
  };

  const m = mirrorOf(bowl);
  const round: CSSProperties = { left: m.cx - m.d / 2, top: m.cy - m.d / 2, width: m.d, height: m.d };
  return (
    <>
      <Bubble line={line} />
      {/* the water mirror: the bowl's gold rim, the live picture on the water (mirrored like a mirror), a ripple */}
      <div className="absolute z-10 overflow-hidden rounded-full" style={round} data-testid="gacha-camera">
        <span aria-hidden className="absolute inset-0 bg-[radial-gradient(circle,#1d3a66_0%,#0b1630_70%)]" />
        {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
        <video ref={video} playsInline muted autoPlay className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${state === 'live' ? 'opacity-95' : 'opacity-0'}`} style={{ transform: 'scaleX(-1)', filter: 'saturate(0.9) contrast(1.02)' }} />
        {shot && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shot.url} alt="撮った写真" className="absolute inset-0 h-full w-full object-cover" style={{ transform: 'scaleX(-1)' }} />
        )}
        <span aria-hidden className="water-ripple absolute inset-0" />
        <span aria-hidden className="absolute inset-0 rounded-full bg-[radial-gradient(circle,transparent_55%,rgba(10,30,70,0.55)_100%)]" />
        {/* the face guide */}
        {state !== 'shot' && <span aria-hidden className="absolute left-1/2 top-[47%] h-[64%] w-[48%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-2 border-dashed border-amber-100/55" />}
        {state === 'asking' && <p className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-xs tracking-[0.3em] text-sky-100/70" style={{ fontFamily: SERIF }}>……</p>}
        {state === 'tap' && (
          <button type="button" onClick={() => void video.current?.play().then(() => setState('live'))} className="absolute inset-0 text-sm tracking-widest text-sky-50" style={{ fontFamily: SERIF }}>
            水面にふれる
          </button>
        )}
        {flash && <span aria-hidden className="pointer-events-none absolute inset-0 animate-[softFlash_0.45s_ease-out_both] bg-white" />}
      </div>
      <span aria-hidden className="water-rim pointer-events-none absolute z-10 rounded-full" style={round} />
      {/* one big shutter orb, or the shot's two choices */}
      <div className="pb-safe absolute inset-x-0 bottom-0 z-20 flex flex-col items-center px-6 pb-12" style={{ fontFamily: SERIF }}>
        {state === 'shot' ? (
          <div className="flex w-full max-w-sm flex-col gap-2">
            <Gold
              onClick={() => {
                if (!shot) return;
                stop();
                onShot({ mime: 'image/jpeg', data: shot.data });
              }}
            >
              これでいい
            </Gold>
            <Plain onClick={again}>撮りなおす</Plain>
          </div>
        ) : (
          <>
            <button type="button" aria-label="写す" disabled={state !== 'live'} onClick={take} data-testid="gacha-shutter" className="shutter-orb h-[84px] w-[84px] rounded-full disabled:opacity-40" />
            <p className="mt-2 text-[11px] tracking-wider text-white/55">写真は、姿を作るためだけに使い、残しません</p>
          </>
        )}
      </div>
    </>
  );
}

/** the look in words (no photo may be used, or no camera) */
function WordsBowl({ line, value, onChange, onSend }: { line: StepLine; value: string; onChange: (v: string) => void; onSend: () => void }) {
  return (
    <>
      <Bubble line={line} />
      <div className="pb-safe absolute inset-x-0 bottom-0 z-20 px-4 pb-5">
        <div className="mx-auto max-w-sm">
          <VoiceField
            steady
            bare
            value={value}
            onChange={onChange}
            placeholder="例「黒髪のショートで、メガネの高校生」"
            maxLength={60}
            under={
              value.trim() && (
                <button type="button" onClick={onSend} data-testid="gacha-words-send" className="mt-0.5 rounded-full border border-amber-200/80 bg-gradient-to-b from-amber-200/30 to-amber-500/10 px-5 py-1.5 text-[13px] tracking-widest text-amber-50" style={{ fontFamily: SERIF }}>
                  ✦ これにする
                </button>
              )
            }
          />
        </div>
      </div>
    </>
  );
}

// --- 2. the favourite colour: glowing orbs over the bowl --------------------------------------------------------------

/** each orb's place: left (% of the width), height above the bowl (share of the room above it), float time (s) */
const ORB_AT: Record<string, [number, number, number]> = {
  red: [15, 0.64, 5.4],
  orange: [32, 0.76, 6.1],
  omakase: [50, 0.88, 5.8],
  yellow: [68, 0.76, 6.4],
  green: [85, 0.64, 5.6],
  sky: [12, 0.26, 6.0],
  blue: [28, 0.33, 5.2],
  purple: [43, 0.4, 6.6],
  pink: [57, 0.4, 5.9],
  white: [72, 0.33, 6.3],
  black: [88, 0.26, 5.5],
};
const orbFill = (c: GachaColour): string =>
  c.hex
    ? `radial-gradient(circle at 34% 28%, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0.35) 14%, ${c.hex} 42%, color-mix(in srgb, ${c.hex} 60%, #000) 100%)`
    : 'radial-gradient(circle at 34% 28%, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0.2) 16%, transparent 40%), conic-gradient(from 20deg, #ff5a6e, #ffb347, #ffe66d, #7be495, #5ad1ff, #7a7cff, #d77bff, #ff5a6e)';
const orbGlow = (c: GachaColour): string => (c.hex ? (c.id === 'black' ? 'rgba(140,130,200,0.55)' : c.hex) : 'rgba(255,255,255,0.85)');

function ColourOrbs({ bowl, line, onPick }: { bowl: Bowl; line: StepLine; onPick: (c: GachaColour) => void }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [sunk, setSunk] = useState(false);
  const top = 186;
  const room = Math.max(120, bowl.y - bowl.w * 0.08 - top - 30);
  const size = Math.max(46, Math.min(62, bowl.W * 0.14));
  const tap = (c: GachaColour) => {
    if (chosen) return;
    setChosen(c.id);
    setTimeout(() => setSunk(true), 650);
    setTimeout(() => onPick(c), 1900);
  };
  return (
    <>
      <Bubble line={line} />
      <p className="absolute inset-x-0 z-10 text-center text-[12px] tracking-[0.2em] text-amber-50/70" style={{ top: top - 18, fontFamily: SERIF }}>
        服と小物が、その色になる
      </p>
      {GACHA_PALETTE.map((c, k) => {
        const [lx, h, dur] = ORB_AT[c.id] ?? [50, 0.5, 6];
        const me = chosen === c.id;
        const away = !!chosen && !me;
        const x = me && sunk ? bowl.x : (lx / 100) * bowl.W;
        const y = me && sunk ? bowl.y - bowl.w * 0.02 : bowl.y - bowl.w * 0.08 - h * room;
        return (
          <button
            key={c.id}
            type="button"
            data-testid={`gacha-orb-${c.id}`}
            aria-label={c.ja}
            onClick={() => tap(c)}
            className="absolute z-10 flex flex-col items-center"
            style={{
              left: x,
              top: y,
              transform: `translate(-50%, -50%) scale(${me ? (sunk ? 0.25 : 1.28) : 1})`,
              opacity: away ? 0 : me && sunk ? 0 : 1,
              transition: me && sunk ? 'left 1.1s cubic-bezier(.5,0,.6,1), top 1.1s cubic-bezier(.5,0,.6,1), transform 1.1s ease-in, opacity 0.5s 0.9s' : 'transform 0.5s ease-out, opacity 0.6s',
            }}
          >
            <span className="orb-float block rounded-full" style={{ width: size, height: size, background: orbFill(c), boxShadow: `0 0 ${me ? 46 : 22}px ${me ? 14 : 6}px ${orbGlow(c)}`, animationDuration: `${dur}s`, animationDelay: `${-k * 0.7}s`, filter: me ? 'brightness(1.35)' : undefined }} />
            <span className="mt-1 whitespace-nowrap text-[12px] tracking-wider text-white/90 [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]" style={{ fontFamily: SERIF, opacity: chosen ? 0 : 1, transition: 'opacity 0.3s' }}>
              {c.ja}
            </span>
          </button>
        );
      })}
      {/* the water takes the colour: a ring of light spreads on it */}
      {sunk && chosen && (
        <span
          aria-hidden
          className="water-take pointer-events-none absolute z-10 rounded-[50%]"
          style={{ left: bowl.x - bowl.w * 0.4, top: bowl.y - bowl.w * 0.1, width: bowl.w * 0.8, height: bowl.w * 0.2, boxShadow: `0 0 30px 8px ${orbGlow(GACHA_PALETTE.find((c) => c.id === chosen)!)}` }}
        />
      )}
      <p className="pb-safe absolute inset-x-0 bottom-6 z-10 text-center text-[11px] tracking-wider text-white/60" style={{ fontFamily: SERIF }}>
        虹色の玉は「おまかせ」──その姿にいちばん似合う色
      </p>
    </>
  );
}

// --- 3. the favourite planet: the carousel and its 8 silhouettes ------------------------------------------------------

const planetIcon = (id: string) => (id === 'earth' ? null : `/planets/icon-${id}.webp`);
function Sphere({ id, size }: { id: string; size: number }) {
  const icon = planetIcon(id);
  if (icon)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={icon} alt="" className="pointer-events-none object-contain" style={{ width: size, height: size }} />;
  // no Earth icon in the app yet: a black and gold sphere (the secret society's colours)
  return (
    <span
      className="block rounded-full"
      style={{ width: size * 0.86, height: size * 0.86, margin: size * 0.07, background: 'radial-gradient(circle at 34% 30%, #fff3c4 0%, #e3b95a 18%, #6b4a17 48%, #14100a 78%)', boxShadow: '0 0 18px rgba(230,190,100,0.45), inset 0 0 12px rgba(0,0,0,0.6)' }}
    />
  );
}

function PlanetCarousel({ line, planet, onPlanet, onPull }: { line: StepLine; planet: string; onPlanet: (id: string) => void; onPull: () => void }) {
  const n = GACHA_PLANETS.length;
  const at = Math.max(0, GACHA_PLANETS.findIndex((p) => p.id === planet));
  const p = GACHA_PLANETS[at];
  const go = (k: number) => onPlanet(GACHA_PLANETS[((k % n) + n) % n].id);
  const touch = useRef<number | null>(null);
  return (
    <>
      <span aria-hidden className="pointer-events-none absolute inset-0 z-0 bg-black/45" />
      <Bubble line={line} />
      <div className="absolute inset-x-0 z-10 flex flex-col items-center" style={{ top: 'calc(env(safe-area-inset-top) + 9.6rem)', bottom: 0, fontFamily: SERIF }}>
        <p className="text-[11px] tracking-[0.2em] text-white/55">えらんだ星の8つの姿から、きみの姿が生まれる</p>
        {/* the highlighted planet's 8 archetypes: dark silhouettes with a faint rim glow */}
        <div key={p.id} className="mt-2 grid w-full max-w-sm animate-[fadeIn_0.5s_ease-out] grid-cols-4 gap-x-1 gap-y-1 px-3" data-testid="gacha-silhouettes">
          {p.archetypes.map((a) => (
            <div key={a.id} className="relative flex h-[min(15svh,128px)] items-end justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/look/gacha/sil/${a.id}.webp`} onError={(e) => ((e.currentTarget as HTMLImageElement).src = '/look/gacha/sil/generic.webp')} alt="？" className="max-h-full max-w-full object-contain opacity-90" />
            </div>
          ))}
        </div>
        <p className="mt-1 text-[15px] tracking-[0.2em] text-sky-200/80">？ × 8</p>
        {/* the carousel: the highlighted planet big in the middle, two each side; a swipe or a tap moves it */}
        <div
          className="relative mt-1 h-[118px] w-full max-w-sm touch-pan-y select-none"
          data-testid="gacha-carousel"
          onPointerDown={(e) => (touch.current = e.clientX)}
          onPointerUp={(e) => {
            if (touch.current == null) return;
            const dx = e.clientX - touch.current;
            touch.current = null;
            if (Math.abs(dx) > 36) go(at + (dx < 0 ? 1 : -1));
          }}
        >
          {[-2, -1, 0, 1, 2].map((o) => {
            const q = GACHA_PLANETS[(((at + o) % n) + n) % n];
            const size = o === 0 ? 104 : Math.abs(o) === 1 ? 64 : 48;
            return (
              <button
                key={`${q.id}${o}`}
                type="button"
                aria-label={q.ja}
                onClick={() => (o ? go(at + o) : undefined)}
                className="absolute top-1/2 flex flex-col items-center transition-all duration-500"
                style={{ left: `${50 + o * 21}%`, transform: 'translate(-50%, -50%)', opacity: o === 0 ? 1 : Math.abs(o) === 1 ? 0.8 : 0.5 }}
              >
                <span className={`grid place-items-center rounded-full ${o === 0 ? 'ring-2 ring-amber-200/80 shadow-[0_0_24px_rgba(255,214,140,0.45)]' : ''}`} style={{ width: size + 10, height: size + 10 }}>
                  <Sphere id={q.id} size={size} />
                </span>
                {o !== 0 && <span className="mt-0.5 text-[11px] text-white/70">{q.ja}</span>}
              </button>
            );
          })}
        </div>
        <p key={`n${p.id}`} className="animate-[fadeIn_0.4s_ease-out] text-[28px] tracking-[0.2em] text-amber-200 [text-shadow:0_0_14px_rgba(255,200,120,0.5)]">
          {p.ja}
        </p>
        <p key={`d${p.id}`} className="mt-0.5 animate-[fadeIn_0.4s_ease-out] px-6 text-center text-[14px] text-amber-50/90">
          {p.desc}
        </p>
        <div className="mt-2 flex gap-1.5" aria-hidden>
          {GACHA_PLANETS.map((q, k) => (
            <span key={q.id} className={`h-1.5 w-1.5 rounded-full ${k === at ? 'bg-amber-200' : 'bg-white/25'}`} />
          ))}
        </div>
        <div className="pb-safe mt-auto w-full max-w-sm px-6 pb-7">
          <Gold onClick={onPull} testid="gacha-pull">
            {p.ja}の姿を呼び出す
          </Gold>
        </div>
      </div>
    </>
  );
}

// --- 4. the ritual, 5. the four ---------------------------------------------------------------------------------------

/** where the four orbs float and the looks stand (percent of the screen: two by two above the bowl) */
const SPOTS: { left: number; top: number }[] = [
  { left: 27, top: 33 },
  { left: 73, top: 33 },
  { left: 27, top: 62 },
  { left: 73, top: 62 },
];

function Ritual({
  bowl,
  spell,
  pick,
  err,
  cands,
  picked,
  price,
  onChoose,
  onAgain,
}: {
  bowl: Bowl;
  spell: StepLine;
  pick: StepLine;
  err: string | null;
  cands: LookGachaCandidate[] | null;
  picked: LookGachaCandidate | null;
  price: number;
  onChoose: (c: LookGachaCandidate) => void;
  onAgain: () => void;
}) {
  const [risen, setRisen] = useState(false);
  const [minDone, setMinDone] = useState(false);
  const [cracked, setCracked] = useState(0);
  const [shown, setShown] = useState(0);
  const from = (bowl.y / bowl.H) * 100;
  useEffect(() => {
    const a = requestAnimationFrame(() => requestAnimationFrame(() => setRisen(true)));
    const t = setTimeout(() => setMinDone(true), RISE_MS);
    return () => {
      cancelAnimationFrame(a);
      clearTimeout(t);
    };
  }, []);
  const count = cands?.length ?? 0;
  // the looks are there and the orbs have risen: they crack one by one — the silhouette first, then the look
  useEffect(() => {
    if (!minDone || !count || cracked >= count) return;
    const t = setTimeout(() => setCracked((c) => c + 1), cracked === 0 ? 200 : CRACK_GAP_MS);
    return () => clearTimeout(t);
  }, [minDone, count, cracked]);
  useEffect(() => {
    if (shown >= cracked) return;
    const t = setTimeout(() => setShown(cracked), SIL_MS);
    return () => clearTimeout(t);
  }, [cracked, shown]);
  const all = count > 0 && shown >= count;
  const line = err ? { name: 'OBOLON', text: err } : all ? pick : spell;
  return (
    <>
      <span aria-hidden className={`pointer-events-none absolute inset-0 bg-black transition-opacity duration-1000 ${all ? 'opacity-45' : 'opacity-20'}`} />
      {/* the water glows while it paints */}
      <span aria-hidden className={`ritual-pool pointer-events-none absolute rounded-[50%] ${all ? 'opacity-40' : ''}`} style={{ left: bowl.x - bowl.w * 0.46, top: bowl.y - bowl.w * 0.12, width: bowl.w * 0.92, height: bowl.w * 0.24 }} />
      <span aria-hidden className="mystic-motes pointer-events-none absolute inset-0" />
      <Bubble line={line} />
      {SPOTS.map((s, i) => {
        const gone = i < cracked;
        const at = risen ? s : { left: (bowl.x / bowl.W) * 100, top: from };
        return (
          <span
            key={`orb${i}`}
            className={`pointer-events-none absolute z-10 h-[12svh] w-[12svh] rounded-full ${gone ? 'orb-burst' : risen ? 'orb-breath' : ''}`}
            style={{
              left: `${at.left}%`,
              top: `${at.top}%`,
              transform: 'translate(-50%, -50%)',
              transition: gone ? undefined : `left 2.6s cubic-bezier(.3,.7,.2,1) ${i * 0.35}s, top 2.6s cubic-bezier(.3,.7,.2,1) ${i * 0.35}s, opacity 1s ${i * 0.35}s`,
              opacity: risen && !(count > 0 && i >= count) ? 1 : 0,
              animationDelay: gone ? '0s' : `${i * 0.3}s`,
              background: 'radial-gradient(circle, rgba(255,255,255,0.98) 0%, rgba(214,236,255,0.85) 28%, rgba(150,200,255,0.35) 55%, transparent 72%)',
              boxShadow: '0 0 40px 10px rgba(170,215,255,0.35)',
            }}
          />
        );
      })}
      {cands?.slice(0, cracked).map((c, i) => {
        const s = SPOTS[i % SPOTS.length];
        const me = picked?.id === c.id;
        const away = !!picked && !me;
        const a = gachaArchetype(c.archetype);
        const out = i < shown;
        return (
          <button
            key={c.id}
            type="button"
            data-testid="gacha-look"
            onClick={() => onChoose(c)}
            disabled={!all || !!picked}
            className="absolute z-10 flex w-[46vw] max-w-[210px] flex-col items-center transition-all duration-700"
            style={{ left: me ? '50%' : `${s.left}%`, top: me ? '48%' : `${s.top}%`, opacity: away ? 0 : 1, transform: `translate(-50%, -50%) scale(${me ? 1.4 : 1})` }}
          >
            <span className="relative flex h-[24svh] w-full items-end justify-center">
              {!out && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/look/gacha/sil/${c.archetype}.webp`} alt="" className="form-pop max-h-[86%] max-w-full object-contain" />
              )}
              {out && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.url} alt={a?.ja ?? ''} className="form-pop max-h-full max-w-full object-contain" style={{ filter: 'drop-shadow(0 0 16px rgba(190,225,255,0.55))' }} />
              )}
            </span>
            {out && a && (
              <span className="mt-0.5 flex max-w-full animate-[fadeIn_0.5s_ease-out] flex-col items-center" style={{ fontFamily: SERIF }}>
                <span className="max-w-full truncate rounded-full bg-black/55 px-2.5 py-0.5 text-[13px] tracking-wider text-amber-50 [text-shadow:0_0_8px_rgba(255,214,140,0.7)]">{a.ja}</span>
                {!picked && <span className="mt-0.5 line-clamp-2 px-1 text-center text-[10px] leading-snug text-white/75 [text-shadow:0_1px_2px_rgba(0,0,0,0.9)]">{a.desc}</span>}
              </span>
            )}
          </button>
        );
      })}
      {picked && <span className="pointer-events-none absolute inset-0 z-20 animate-[softFlash_0.9s_ease-out_both] bg-white" />}
      {all && !picked && (
        <div className="pb-safe absolute inset-x-0 bottom-0 z-20 flex flex-col items-center px-6 pb-7" style={{ fontFamily: SERIF }}>
          <p className="mb-2 text-[11px] tracking-wider text-white/60">ひとつにふれると、それが{'きみ'}の姿になる</p>
          <button type="button" onClick={onAgain} data-testid="gacha-again" className="rounded-full border border-white/30 bg-black/45 px-5 py-2 text-[13px] tracking-widest text-white/85 backdrop-blur-sm">
            もう一度呼び出す<span className="ml-2 text-[11px] text-amber-100/70">マナ {formatMana(price)}</span>
          </button>
        </div>
      )}
    </>
  );
}

function Gold({ children, onClick, disabled, testid }: { children: ReactNode; onClick: () => void; disabled?: boolean; testid?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} data-testid={testid} className="w-full rounded-full border border-amber-200/80 bg-gradient-to-b from-amber-200/25 to-amber-500/10 py-3.5 text-[16px] tracking-widest text-amber-50 shadow-[0_0_18px_rgba(255,210,130,0.25)] backdrop-blur-sm disabled:opacity-40">
      〔{children}〕
    </button>
  );
}
function Plain({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="w-full rounded-full border border-white/30 bg-black/40 py-3 text-sm tracking-wider text-white/85 backdrop-blur-sm">
      {children}
    </button>
  );
}
