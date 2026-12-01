'use client';

import { GACHA_PALETTE, GACHA_PLANETS, gachaArchetype, gachaCanChoose, LOOK_GACHA_PULL, LOOK_GACHA_WAIT_MS, type GachaColour, type LookGachaBody, type LookGachaCandidate } from '@obolo/shared';
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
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
 *     faint rim glow (public/look/gacha/sil), 「この8つの姿で、呼び出される」, its one line under it.
 *  4. the ritual (client decision 2026-12-01: ALL 8 archetypes painted at once, design/refs/2026-12-01-look-gacha-8/):
 *     OBOLON's spell, the water glows, 8 orbs rise from the bowl into two arcs of four and breathe; each cracks into its
 *     silhouette and then its look as soon as that look is ready (the stream: getApi().lookGacha's onLook), in the
 *     planet's order of places (nothing is rarer than anything else: no odds).
 *  5. the 8-way choice (2×4, each with its name and one line): open when all 8 are there, or after LOOK_GACHA_WAIT_MS
 *     with at least 4 ready (the late ones still come in; one that failed twice is left out). A tap opens it larger
 *     (‹ › to the others) with 〔この姿にする〕 — no accidental pick — and that one is the look: worn and confirmed at
 *     once (POST base → fix: the profile look's mana, the expressions, the back view and the figures as before), the
 *     film of the bowl, the look full screen. No re-roll.
 */
const SERIF = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
const AGAIN = 'うまく描けなかった……もういちど';
/** the shortest ritual (the orbs must be seen rising before they crack), and the time between two cracks */
const RISE_MS = 4200;
const CRACK_GAP_MS = 520;
/** how long the silhouette shows before the look comes out of it */
const SIL_MS = 520;
/** the whole pull's longest wait (the looks that came by then stay to choose from) */
const PULL_MAX_MS = 180_000;

export interface GachaLines {
  camera: StepLine;
  noCamera: StepLine;
  words: StepLine;
  colour: StepLine;
  planet: StepLine;
  spell: StepLine;
  pick: StepLine;
}
/** what the screen answered: `f_d03_photo`, `f_d03_card` (1–8: the archetype's place on the planet), `f_d03_colour`, `f_d03_planet`, `f_d03_pulls` */
export interface GachaFlags {
  photo?: 'camera' | 'words';
  card?: number;
  colour?: string;
  planet?: string;
  pulls?: number;
}

/** a choice out of the planet's own 8 looks as made (presets): its id until it is stored */
const PRESET = 'preset:';
type Phase = 'camera' | 'words' | 'colour' | 'planet' | 'ritual' | 'failed' | 'forms' | 'film' | 'reveal';

const errLine = (e: unknown, fallback: string): string => {
  const x = e as { code?: string; message?: string } | null;
  if (x?.code === 'MODERATION' || x?.code === 'LOOK_LOCKED' || x?.code === 'LOOK_STEPS_DONE' || x?.code === 'LOOK_GACHA_DONE') return x.message || fallback;
  if (x?.code === 'PHOTO_NOT_ALLOWED') return 'ここでは、写真は使えません';
  return fallback;
};
/** an archetype's place on its planet (0–7): its orb's and its look's place */
const placeOf = (archetype: string): number => {
  const a = gachaArchetype(archetype);
  const p = a && GACHA_PLANETS.find((x) => x.id === a.planet);
  return Math.max(0, p?.archetypes.findIndex((x) => x.id === archetype) ?? 0);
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
  const [cands, setCands] = useState<LookGachaCandidate[]>([]);
  const [allDone, setAllDone] = useState(false);
  const [waited, setWaited] = useState(false);
  const [pulls, setPulls] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [spent, setSpent] = useState(false);
  const [picked, setPicked] = useState<LookGachaCandidate | null>(null);
  const [run, setRun] = useState(0);
  const ended = useRef(false);
  const fixing = useRef<Promise<unknown> | null>(null);
  const pullId = useRef(0);

  const flags = (): GachaFlags => ({ photo: photo ? 'camera' : 'words', colour: colour ?? undefined, planet, pulls });
  const finish = (url: string | null, extra: GachaFlags = {}) => {
    if (ended.current) return;
    ended.current = true;
    onDone(url, { ...flags(), ...extra });
  };

  const pull = async () => {
    if (!colour) return;
    const body: LookGachaBody = { colour, planet, ...(photo ? { photo, via: 'camera' as const } : { wish: wish.trim() }) };
    const me = ++pullId.current;
    const mine = () => me === pullId.current;
    setErr(null);
    setCands([]);
    setAllDone(false);
    setWaited(false);
    setPicked(null);
    setRun((n) => n + 1);
    setPhase('ritual');
    // the choice may open before the last ones (LOOK_GACHA_WAIT_MS with enough of them ready)
    const wait = setTimeout(() => mine() && setWaited(true), LOOK_GACHA_WAIT_MS);
    let got = 0;
    const late = setTimeout(() => {
      if (!mine()) return;
      if (got) setAllDone(true);
      else {
        pullId.current++;
        setErr(AGAIN);
        setPhase('failed');
      }
    }, PULL_MAX_MS);
    try {
      const r = await getApi().lookGacha(body, (c) => {
        if (!mine()) return;
        got++;
        setCands((cs) => (cs.some((x) => x.id === c.id) ? cs : [...cs, c]));
      });
      if (!mine()) return;
      if (!r.candidates.length) {
        setErr(AGAIN);
        return setPhase('failed');
      }
      if (r.pulls) setPulls(r.pulls);
      // whatever the stream missed (a proxy that buffered it): the final list
      setCands((cs) => [...cs, ...r.candidates.filter((c) => !cs.some((x) => x.id === c.id))]);
      setAllDone(true);
    } catch (e) {
      if (!mine()) return;
      console.warn('look gacha: the pull failed', e);
      const code = (e as { code?: string })?.code;
      setErr(errLine(e, AGAIN));
      if (code === 'LOOK_GACHA_DONE') setSpent(true);
      setPhase(code === 'MODERATION' && !photo ? 'words' : 'failed');
    } finally {
      clearTimeout(wait);
      clearTimeout(late);
    }
  };

  // client 2026-12-01: after a pull that could not be made, the chosen planet's own 8 looks as made (not the old preset
  // forms, too far from the look being made) — in the same 8-way choice; the one taken is stored as one's own picture
  const presets = () => {
    pullId.current++;
    const g = GACHA_PLANETS.find((q) => q.id === planet) ?? GACHA_PLANETS[0];
    setErr(null);
    setPicked(null);
    setCands(g.archetypes.map((a) => ({ id: `${PRESET}${a.id}`, url: `/look/gacha/demo/${a.id}.webp`, archetype: a.id })));
    setAllDone(true);
    setWaited(true);
    setRun((n) => n + 1);
    setPhase('ritual');
  };
  // 〔この姿にする〕 → it is the look: the round's picture, decided at once (asked while the film of the bowl plays)
  const choose = (c: LookGachaCandidate) => {
    if (picked) return;
    pullId.current++; // the late looks of this pull are not wanted any more
    setPicked(c);
    setErr(null);
    const asked = (async () => {
      const id = c.id.startsWith(PRESET) ? (await getApi().lookGachaPreset(c.archetype)).id : c.id;
      await getApi().lookStepBase(id);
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
      setTimeout(() => finish(c?.url ?? null, { card: c ? placeOf(c.archetype) + 1 : undefined }), 2800);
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
          {phase === 'ritual' && <Ritual key={run} bowl={bowl} spell={lines.spell} pick={lines.pick} err={err} cands={cands} allDone={allDone} waited={waited} picked={picked} onChoose={choose} />}
          {phase === 'failed' && (
            <>
              <Bubble line={{ name: 'OBOLON', text: err || AGAIN }} />
              <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col gap-2 px-6 pb-10" style={{ fontFamily: SERIF }}>
                {!spent && <Gold onClick={() => void pull()}>もう一度</Gold>}
                <Plain onClick={presets}>{(GACHA_PLANETS.find((q) => q.id === planet) ?? GACHA_PLANETS[0]).ja}の8つの姿から選ぶ</Plain>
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
      {/* iPhone Safari does not clip a playing <video> by the parent's rounded overflow (client 2026-12-01: the camera showed
          square past the gold ring): the circle is a clip-path on the box and on the picture itself, and a mask makes
          WebKit clip its video layer */}
      <div className="absolute z-10 overflow-hidden rounded-full" style={{ ...round, clipPath: 'circle(50% at 50% 50%)', WebkitMaskImage: '-webkit-radial-gradient(white, black)', isolation: 'isolate' }} data-testid="gacha-camera">
        <span aria-hidden className="absolute inset-0 bg-[radial-gradient(circle,#1d3a66_0%,#0b1630_70%)]" />
        {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
        <video ref={video} playsInline muted autoPlay className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${state === 'live' ? 'opacity-95' : 'opacity-0'}`} style={{ transform: 'scaleX(-1)', filter: 'saturate(0.9) contrast(1.02)', clipPath: 'circle(50% at 50% 50%)', borderRadius: '50%' }} />
        {shot && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shot.url} alt="撮った写真" className="absolute inset-0 h-full w-full rounded-full object-cover" style={{ transform: 'scaleX(-1)', clipPath: 'circle(50% at 50% 50%)' }} />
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
            <p className="mt-2 text-[11px] tracking-wider text-white/55">写真は、ペルソナを作るためだけに使い、残しません</p>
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
/** the painted magic glass orb of each colour (design/orb-art-queue.json): painted on black, laid on with `screen` */
const orbArt = (c: GachaColour) => `/look/gacha/orbs/${c.id}.jpg`;
/** sparkles round an orb: angle (deg), distance (share of the orb), delay (s) */
const MOTES: [number, number, number][] = [[-40, 0.62, 0], [70, 0.58, 0.9], [200, 0.66, 1.7]];
const SPARKS = Array.from({ length: 14 }, (_, k) => ({ a: k * (360 / 14) + (k % 2 ? 9 : -6), d: 70 + ((k * 37) % 50) }));

function ColourOrbs({ bowl, line, onPick }: { bowl: Bowl; line: StepLine; onPick: (c: GachaColour) => void }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [sunk, setSunk] = useState(false);
  const top = 186;
  const room = Math.max(120, bowl.y - bowl.w * 0.08 - top - 30);
  const size = Math.max(46, Math.min(62, bowl.W * 0.14));
  // the painted orbs (once loaded; until then, or if missing, the drawn ones)
  const [art, setArt] = useState<Record<string, boolean>>({});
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
            <span className="orb-float relative block" style={{ width: size, height: size, animationDuration: `${dur}s`, animationDelay: `${-k * 0.7}s` }}>
              {/* the drawn orb stays underneath until the painted one has come */}
              {!art[c.id] && <span className="absolute inset-0 rounded-full" style={{ background: orbFill(c), boxShadow: `0 0 ${me ? 46 : 22}px ${me ? 14 : 6}px ${orbGlow(c)}` }} />}
              {/* the painted glass orb: its black ground falls away (screen), its own halo stays; a slow breath of light */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={orbArt(c)}
                alt=""
                draggable={false}
                onLoad={() => setArt((a) => ({ ...a, [c.id]: true }))}
                onError={() => setArt((a) => ({ ...a, [c.id]: false }))}
                className="orb-breath pointer-events-none absolute left-1/2 top-1/2 max-w-none"
                style={{ width: size * 1.75, height: size * 1.75, transform: 'translate(-50%, -50%)', mixBlendMode: 'screen', opacity: art[c.id] ? 1 : 0, transition: 'opacity 0.6s', animationDelay: `${-k * 0.45}s`, filter: me ? 'brightness(1.45)' : undefined }}
              />
              {/* sparkles twinkling round it */}
              {!chosen &&
                MOTES.map(([ang, r, del], m) => (
                  <span
                    key={m}
                    aria-hidden
                    className="orb-mote pointer-events-none absolute block rounded-full"
                    style={{ left: `${50 + Math.cos((ang * Math.PI) / 180) * r * 100}%`, top: `${50 + Math.sin((ang * Math.PI) / 180) * r * 100}%`, width: 4, height: 4, background: '#fff', boxShadow: `0 0 6px 2px ${orbGlow(c)}`, animationDelay: `${del + k * 0.3}s` }}
                  />
                ))}
              {/* the pick: a flash ring and sparks flying out in its colour */}
              {me && !sunk && (
                <>
                  <span aria-hidden className="orb-ring pointer-events-none absolute left-1/2 top-1/2 block rounded-full" style={{ width: size * 1.2, height: size * 1.2, border: '2px solid rgba(255,255,255,0.9)', boxShadow: `0 0 18px 6px ${orbGlow(c)}, inset 0 0 12px 3px ${orbGlow(c)}` }} />
                  {SPARKS.map((sp, m) => (
                    <span
                      key={m}
                      aria-hidden
                      className="orb-spark pointer-events-none absolute left-1/2 top-1/2 block rounded-full"
                      style={{ width: 5, height: 5, background: '#fffbe8', boxShadow: `0 0 8px 3px ${orbGlow(c)}`, ['--a' as string]: `${sp.a}deg`, ['--d' as string]: `${sp.d}px`, animationDelay: `${(m % 3) * 0.04}s` } as CSSProperties}
                    />
                  ))}
                </>
              )}
            </span>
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
  // client 2026-12-01 (「横にスクロールした時の触り心地をもっといい感じに」): the planets follow the finger, and on release
  // glide to the nearest one — a flick carries on by its speed (up to 3 planets); a tap on a side planet brings it in
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; id: number; samples: { x: number; t: number }[]; moved: boolean } | null>(null);
  const [dx, setDx] = useState<number | null>(null);
  const suppressClick = useRef(false);
  const lastRel = useRef(new Map<string, number>());
  const step = () => (box.current?.clientWidth ?? 360) * 0.21;
  const pos = at - (dx ?? 0) / step();
  const end = (e: ReactPointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const moved = e.clientX - d.x;
    if (!d.moved) {
      setDx(null);
      return;
    }
    suppressClick.current = true;
    setTimeout(() => (suppressClick.current = false), 50);
    const s = d.samples.filter((q) => performance.now() - q.t < 120);
    const v = s.length > 1 ? (s[s.length - 1].x - s[0].x) / Math.max(16, s[s.length - 1].t - s[0].t) : 0; // px per ms
    const flick = Math.max(-3, Math.min(3, (-v * 240) / step()));
    const target = Math.round(at - moved / step() + flick);
    setDx(null);
    if (target !== at) {
      go(target);
      navigator.vibrate?.(8);
    }
  };
  return (
    <>
      <span aria-hidden className="pointer-events-none absolute inset-0 z-0 bg-black/45" />
      <Bubble line={line} />
      <div className="absolute inset-x-0 z-10 flex flex-col items-center" style={{ top: 'calc(env(safe-area-inset-top) + 9.6rem)', bottom: 0, fontFamily: SERIF }}>
        {/* the highlighted planet's 8 archetypes: dark silhouettes with a faint rim glow */}
        <div key={p.id} className="mt-2 grid w-full max-w-sm animate-[fadeIn_0.5s_ease-out] grid-cols-4 gap-x-1 gap-y-1 px-3" data-testid="gacha-silhouettes">
          {p.archetypes.map((a) => (
            <div key={a.id} className="relative flex h-[min(15svh,128px)] items-end justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/look/gacha/sil/${a.id}.webp`} onError={(e) => ((e.currentTarget as HTMLImageElement).src = '/look/gacha/sil/generic.webp')} alt="？" className="max-h-full max-w-full object-contain opacity-90" />
            </div>
          ))}
        </div>
        <p className="mt-1 text-[14px] tracking-[0.2em] text-sky-200/85" data-testid="gacha-eight">この8つの姿で、呼び出される</p>
        {/* the carousel: the highlighted planet big in the middle, two each side; it follows the finger */}
        <div
          ref={box}
          className="relative mt-1 h-[118px] w-full max-w-sm touch-pan-y select-none"
          data-testid="gacha-carousel"
          onPointerDown={(e) => {
            drag.current = { x: e.clientX, id: e.pointerId, samples: [{ x: e.clientX, t: performance.now() }], moved: false };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || d.id !== e.pointerId) return;
            const m = e.clientX - d.x;
            if (!d.moved && Math.abs(m) > 6) {
              d.moved = true;
              (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);
            }
            d.samples.push({ x: e.clientX, t: performance.now() });
            if (d.samples.length > 8) d.samples.shift();
            if (d.moved) setDx(m);
          }}
          onPointerUp={end}
          onPointerCancel={end}
        >
          {GACHA_PLANETS.map((q, k) => {
            let rel = k - pos;
            rel = ((((rel + n / 2) % n) + n) % n) - n / 2;
            const a = Math.abs(rel);
            const prev = lastRel.current.get(q.id);
            lastRel.current.set(q.id, rel);
            // a planet going round the back (from one end to the other) jumps without a slide
            const wrapped = prev !== undefined && Math.abs(prev - rel) > n / 2;
            const size = a <= 1 ? 104 - 40 * a : Math.max(40, 64 - 16 * (a - 1));
            const centre = ((Math.round(pos) % n) + n) % n === k;
            return (
              <button
                key={q.id}
                type="button"
                aria-label={q.ja}
                tabIndex={a > 2.5 ? -1 : 0}
                onClick={() => {
                  if (suppressClick.current) return;
                  if (k !== at) go(k);
                }}
                className="absolute left-1/2 top-1/2 flex flex-col items-center"
                style={{
                  transform: `translate(calc(-50% + ${rel * step()}px), -50%)`,
                  opacity: a > 2.6 ? 0 : a <= 1 ? 1 - 0.2 * a : Math.max(0, 0.8 - 0.3 * (a - 1)),
                  zIndex: 10 - Math.round(a * 2),
                  transition: dx !== null || wrapped ? 'none' : 'transform 0.5s cubic-bezier(.22,.9,.24,1), opacity 0.4s ease-out',
                  pointerEvents: a > 2.5 ? 'none' : undefined,
                }}
              >
                <span
                  className={`grid place-items-center rounded-full ${centre && dx === null ? 'ring-2 ring-amber-200/80 shadow-[0_0_24px_rgba(255,214,140,0.45)]' : ''}`}
                  style={{ width: 114, height: 114, transform: `scale(${(size + 10) / 114})`, transition: dx !== null || wrapped ? 'none' : 'transform 0.5s cubic-bezier(.22,.9,.24,1)' }}
                >
                  <Sphere id={q.id} size={104} />
                </span>
                <span className="text-[11px] text-white/70" style={{ opacity: Math.min(1, a * 1.5), transform: `translateY(${-(114 - size - 10) / 2 - 2}px)`, transition: dx !== null || wrapped ? 'none' : 'transform 0.5s cubic-bezier(.22,.9,.24,1), opacity 0.4s' }}>
                  {q.ja}
                </span>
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

// --- 4. the ritual, 5. the 8-way choice ---------------------------------------------------------------------------------

/**
 * the 8 places (percent of the screen): two arcs of four over the bowl — the upper one bowed up, the lower one bowed down,
 * like a ring; the archetype's place on its planet is its place here (the same order as the silhouettes)
 */
const COLS = [13, 37.7, 62.3, 87];
const SPOTS: { left: number; top: number }[] = [
  ...COLS.map((left, k) => ({ left, top: k === 0 || k === 3 ? 36 : 33.5 })),
  ...COLS.map((left, k) => ({ left, top: k === 0 || k === 3 ? 65 : 67.5 })),
];

function Ritual({
  bowl,
  spell,
  pick,
  err,
  cands,
  allDone,
  waited,
  picked,
  onChoose,
}: {
  bowl: Bowl;
  spell: StepLine;
  pick: StepLine;
  err: string | null;
  /** the looks so far, as they came */
  cands: LookGachaCandidate[];
  /** the pull is over (every look there, or left out) */
  allDone: boolean;
  /** LOOK_GACHA_WAIT_MS has passed */
  waited: boolean;
  picked: LookGachaCandidate | null;
  onChoose: (c: LookGachaCandidate) => void;
}) {
  const [risen, setRisen] = useState(false);
  const [minDone, setMinDone] = useState(false);
  const [cracked, setCracked] = useState(0);
  const [shown, setShown] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const from = (bowl.y / bowl.H) * 100;
  useEffect(() => {
    const a = requestAnimationFrame(() => requestAnimationFrame(() => setRisen(true)));
    const t = setTimeout(() => setMinDone(true), RISE_MS);
    return () => {
      cancelAnimationFrame(a);
      clearTimeout(t);
    };
  }, []);
  const count = cands.length;
  // a look is there and the orbs have risen: its orb cracks — the silhouette first, then the look (one after another)
  useEffect(() => {
    if (!minDone || cracked >= count) return;
    const t = setTimeout(() => setCracked((c) => c + 1), cracked === 0 ? 200 : CRACK_GAP_MS);
    return () => clearTimeout(t);
  }, [minDone, count, cracked]);
  useEffect(() => {
    if (shown >= cracked) return;
    const t = setTimeout(() => setShown((s) => s + 1), SIL_MS);
    return () => clearTimeout(t);
  }, [cracked, shown]);
  const over = allDone && shown >= count;
  const can = gachaCanChoose(shown, over, waited);
  const out = cands.slice(0, shown);
  // the looks out of their orbs, in their places' order (the larger view moves through them)
  const ready = [...out].sort((a, b) => placeOf(a.archetype) - placeOf(b.archetype));
  const at = open ? ready.findIndex((c) => c.id === open) : -1;
  const look = at >= 0 ? ready[at] : null;
  const line = err ? { name: 'OBOLON', text: err } : can ? pick : spell;
  const bySlot = new Map(cands.map((c, k) => [placeOf(c.archetype), { c, k }]));
  return (
    <>
      <span aria-hidden className={`pointer-events-none absolute inset-0 bg-black transition-opacity duration-1000 ${can ? 'opacity-50' : 'opacity-20'}`} />
      {/* the water glows while it paints */}
      <span aria-hidden className={`ritual-pool pointer-events-none absolute rounded-[50%] ${over ? 'opacity-40' : ''}`} style={{ left: bowl.x - bowl.w * 0.46, top: bowl.y - bowl.w * 0.12, width: bowl.w * 0.92, height: bowl.w * 0.24 }} />
      <span aria-hidden className="mystic-motes pointer-events-none absolute inset-0" />
      <Bubble line={line} />
      {/* the 8 orbs: they rise from the water into the two arcs and breathe until their look is there */}
      {SPOTS.map((s, i) => {
        const here = bySlot.get(i);
        const gone = !!here && here.k < cracked;
        const never = over && !here;
        const p = risen ? s : { left: (bowl.x / bowl.W) * 100, top: from };
        return (
          <span
            key={`orb${i}`}
            data-testid="gacha-orb"
            className={`pointer-events-none absolute z-10 h-[9svh] w-[9svh] max-w-[22vw] rounded-full ${gone ? 'orb-burst' : risen ? 'orb-breath' : ''}`}
            style={{
              left: `${p.left}%`,
              top: `${p.top}%`,
              transform: 'translate(-50%, -50%)',
              transition: gone ? undefined : `left 2.4s cubic-bezier(.3,.7,.2,1) ${i * 0.18}s, top 2.4s cubic-bezier(.3,.7,.2,1) ${i * 0.18}s, opacity 1s ${never ? 0 : i * 0.18}s`,
              opacity: risen && !never ? 1 : 0,
              animationDelay: gone ? '0s' : `${i * 0.25}s`,
              background: 'radial-gradient(circle, rgba(255,255,255,0.98) 0%, rgba(214,236,255,0.85) 28%, rgba(150,200,255,0.35) 55%, transparent 72%)',
              boxShadow: '0 0 34px 8px rgba(170,215,255,0.32)',
            }}
          />
        );
      })}
      {/* the looks, each in its place, out of its orb */}
      {cands.slice(0, cracked).map((c, k) => {
        const s = SPOTS[placeOf(c.archetype)] ?? SPOTS[0];
        const a = gachaArchetype(c.archetype);
        const isOut = k < shown;
        const me = picked?.id === c.id;
        return (
          <button
            key={c.id}
            type="button"
            data-testid="gacha-look"
            data-archetype={c.archetype}
            onClick={() => setOpen(c.id)}
            disabled={!can || !isOut || !!picked}
            aria-label={a?.ja}
            className="absolute z-10 flex w-[24vw] max-w-[112px] flex-col items-center transition-all duration-700"
            style={{ left: me ? '50%' : `${s.left}%`, top: me ? '46%' : `${s.top}%`, opacity: picked && !me ? 0 : 1, transform: `translate(-50%, -42%) scale(${me ? 2.1 : 1})`, zIndex: me ? 25 : undefined }}
          >
            <span className="relative flex h-[19svh] w-full items-end justify-center">
              {!isOut && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/look/gacha/sil/${c.archetype}.webp`} onError={(e) => ((e.currentTarget as HTMLImageElement).src = '/look/gacha/sil/generic.webp')} alt="" className="form-pop max-h-[86%] max-w-full object-contain" />
              )}
              {isOut && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.url} alt={a?.ja ?? ''} className="form-pop max-h-full max-w-full object-contain" style={{ filter: 'drop-shadow(0 0 12px rgba(190,225,255,0.55))' }} />
              )}
            </span>
            {isOut && a && !picked && (
              <span className="mt-0.5 flex w-full animate-[fadeIn_0.5s_ease-out] flex-col items-center" style={{ fontFamily: SERIF }}>
                <span className="line-clamp-2 max-w-full rounded-lg bg-black/55 px-1.5 py-0.5 text-center text-[11px] leading-tight text-amber-50 [text-shadow:0_0_8px_rgba(255,214,140,0.7)]">{a.ja}</span>
                <span className="mt-0.5 line-clamp-2 px-0.5 text-center text-[9.5px] leading-snug text-white/75 [text-shadow:0_1px_2px_rgba(0,0,0,0.9)]">{a.desc}</span>
              </span>
            )}
          </button>
        );
      })}
      {picked && <span className="pointer-events-none absolute inset-0 z-20 animate-[softFlash_0.9s_ease-out_both] bg-white" />}
      {!picked && (
        <div className="pb-safe pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center px-6 pb-6" style={{ fontFamily: SERIF }} data-testid="gacha-status">
          {can ? (
            <p className="text-[12px] tracking-wider text-white/70">ふれると、大きく見られる{over ? '' : `（あと${Math.max(0, LOOK_GACHA_PULL - shown)}つ、呼び出している）`}</p>
          ) : (
            <p className="text-[12px] tracking-[0.2em] text-sky-100/75">
              呼び出している…… {shown} / {LOOK_GACHA_PULL}
            </p>
          )}
        </div>
      )}
      {look && !picked && (
        <LookPreview
          look={look}
          prev={at > 0 ? () => setOpen(ready[at - 1].id) : undefined}
          next={at < ready.length - 1 ? () => setOpen(ready[at + 1].id) : undefined}
          onClose={() => setOpen(null)}
          onChoose={() => {
            setOpen(null);
            onChoose(look);
          }}
        />
      )}
    </>
  );
}

/** a look larger, with its name and its line: 〔この姿にする〕 decides it, ‹ › to the others, 「ほかの姿も見る」 back */
function LookPreview({ look, prev, next, onClose, onChoose }: { look: LookGachaCandidate; prev?: () => void; next?: () => void; onClose: () => void; onChoose: () => void }) {
  const a = gachaArchetype(look.archetype);
  const touch = useRef<number | null>(null);
  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center bg-black/80 backdrop-blur-[2px] animate-[fadeIn_0.25s_ease-out]" style={{ fontFamily: SERIF }} data-testid="gacha-preview">
      <button type="button" aria-label="閉じる" onClick={onClose} className="absolute inset-0 cursor-default" />
      <div
        className="pt-safe relative mt-[4.5rem] flex w-full max-w-sm flex-1 items-center justify-center px-10"
        onPointerDown={(e) => (touch.current = e.clientX)}
        onPointerUp={(e) => {
          if (touch.current == null) return;
          const dx = e.clientX - touch.current;
          touch.current = null;
          if (dx < -40) next?.();
          if (dx > 40) prev?.();
        }}
      >
        <span aria-hidden className="absolute inset-x-6 top-1/2 h-[46svh] -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,220,150,0.28),transparent_65%)]" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={look.id} src={look.url} alt={a?.ja ?? ''} className="form-pop relative max-h-[54svh] max-w-full object-contain" style={{ filter: 'drop-shadow(0 0 26px rgba(255,214,140,0.55))' }} />
        {prev && (
          <button type="button" aria-label="前の姿" onClick={prev} data-testid="gacha-prev" className="absolute left-1 top-1/2 h-12 w-10 -translate-y-1/2 text-3xl text-amber-100/80">
            ‹
          </button>
        )}
        {next && (
          <button type="button" aria-label="次の姿" onClick={next} data-testid="gacha-next" className="absolute right-1 top-1/2 h-12 w-10 -translate-y-1/2 text-3xl text-amber-100/80">
            ›
          </button>
        )}
      </div>
      <div className="pb-safe relative w-full max-w-sm px-6 pb-7 text-center">
        <p key={`n${look.id}`} className="animate-[fadeIn_0.3s_ease-out] text-[24px] tracking-[0.15em] text-amber-200 [text-shadow:0_0_14px_rgba(255,200,120,0.5)]">
          {a?.ja}
        </p>
        <p key={`d${look.id}`} className="mt-1 min-h-[2.6em] animate-[fadeIn_0.3s_ease-out] text-[14px] leading-snug text-amber-50/90">
          {a?.desc}
        </p>
        <div className="mt-3 flex flex-col gap-2">
          <Gold onClick={onChoose} testid="gacha-decide">
            この姿にする
          </Gold>
          <Plain onClick={onClose}>ほかの姿も見る</Plain>
        </div>
      </div>
    </div>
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
