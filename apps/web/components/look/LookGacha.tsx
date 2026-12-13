'use client';

import { acBackdropOf, GACHA_PALETTE, GACHA_PLANETS, gachaArchetype, gachaCanChoose, gachaPlaceOf, LOOK_ANIMAL_OMAKASE, LOOK_ANIMALS, LOOK_GACHA_PULL, LOOK_GACHA_WAIT_MS, type GachaColour, type LookGachaBody, type LookGachaCandidate, type LookGen, type LookLean } from '@obolo/shared';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { NeoChooser } from '@/components/onboarding/NeoChooser';
import { SwipeCarousel } from '@/components/SwipeCarousel';
import { VoiceField } from '@/components/onboarding/StoryExtras';
import { getApi } from '@/lib/api';
import { spriteUrl } from '@/lib/onboarding/media';
import { FixFilm, TemplePlate, type Bowl, type StepLine } from './LookSteps';
import { P7Studio } from './P7Studio';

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
 *  5. the 8-way choice (client 2026-12-02: one look at a time, big, standing on the water of the bowl with its reflection —
 *     the camera pushed in on the bowl (TemplePlate zoom) — a sideways swipe to the next; earlier a 2×4 grid): open when all 8 are there, or after LOOK_GACHA_WAIT_MS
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
  /** v3: the animal (missing: OBOLON's own line) */
  animal?: StepLine;
  planet: StepLine;
  spell: StepLine;
  pick: StepLine;
}
/** what the screen answered: `f_d03_photo`, `f_d03_card` (1–8: the archetype's place on the planet), `f_d03_colour`, `f_d03_animal` (v3), `f_d03_planet`, `f_d03_pulls` */
export interface GachaFlags {
  photo?: 'camera' | 'words';
  card?: number;
  colour?: string;
  animal?: string;
  planet?: string;
  pulls?: number;
}

/** a choice out of the planet's own 8 looks as made (presets): its id until it is stored */
const PRESET = 'preset:';
type Phase = 'camera' | 'words' | 'colour' | 'animal' | 'planet' | 'ritual' | 'failed' | 'forms' | 'tweak' | 'film' | 'reveal' | 'p7' | 'camfail';

/**
 * client 2026-12-08 (v2): small fixes after picking a look, before it is decided — the existing look-edit step (one step
 * of the round each, its usual mana); the photo is the one still in this screen, never stored
 */
const TWEAKS = {
  hair: { ja: '髪をもっと似せる', wish: '髪型と髪の色を写真の本人にもっと似せて', part: 'この髪型と髪の色', photo: true },
  glassesOn: { ja: 'メガネあり', wish: 'メガネをかけて（細いフレーム）', photo: false },
  glassesOff: { ja: 'メガネなし', wish: 'メガネを外して', photo: false },
  eyes: { ja: '目の感じ', wish: '目の形と目の感じを写真の本人にもっと似せて', part: 'この目の形', photo: true },
} as const;
type Tweak = keyof typeof TWEAKS;

const errLine = (e: unknown, fallback: string): string => {
  const x = e as { code?: string; message?: string } | null;
  if (x?.code === 'MODERATION' || x?.code === 'LOOK_LOCKED' || x?.code === 'LOOK_STEPS_DONE' || x?.code === 'LOOK_GACHA_DONE') return x.message || fallback;
  if (x?.code === 'PHOTO_NOT_ALLOWED') return 'ここでは、写真は使えません';
  return fallback;
};
/** a look's place in its pull (0–7): its orb's and its look's place (the server's, else found in the menus) */
const placeOf = (c: Pick<LookGachaCandidate, 'archetype' | 'place'>): number => c.place ?? gachaPlaceOf(c.archetype);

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
  const [gen, setGen] = useState<LookGen>('v1');
  // client 2026-12-08 (v3): the member's animal, asked after the colour when the gacha paints v3 (known before the pull)
  const [animal, setAnimal] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    getApi()
      .lookGachaGen()
      .then((r) => live && setGen(r.gen))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  const [tweaking, setTweaking] = useState(false);
  const [tweaksLeft, setTweaksLeft] = useState<number | null>(null);
  const [glasses, setGlasses] = useState(false);
  const ended = useRef(false);
  const fixing = useRef<Promise<unknown> | null>(null);
  const pullId = useRef(0);

  const flags = (): GachaFlags => ({ photo: photo ? 'camera' : 'words', colour: colour ?? undefined, ...(animal ? { animal } : {}), planet, pulls });
  const finish = (url: string | null, extra: GachaFlags = {}) => {
    if (ended.current) return;
    ended.current = true;
    onDone(url, { ...flags(), ...extra });
  };

  const pull = async (lean?: LookLean) => {
    if (!colour) return;
    const body: LookGachaBody = { colour, planet, ...(gen === 'v3' && animal ? { animal } : {}), ...(lean ? { lean } : {}), ...(photo ? { photo, via: 'camera' as const } : { wish: wish.trim() }) };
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
      setGen(r.gen ?? 'v1');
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
    // v2: the picked look becomes the round's picture, then the small fixes (〔髪をもっと似せる〕〔メガネ〕〔目の感じ〕) before deciding
    // (an AC persona is taken as painted: the small fixes would repaint it out of the AC style)
    const tweakable = gen !== 'v1' && gen !== 'ac' && !c.id.startsWith(PRESET);
    const asked = (async () => {
      const id = c.id.startsWith(PRESET) ? (await getApi().lookGachaPreset(c.archetype)).id : c.id;
      const base = await getApi().lookStepBase(id);
      if (tweakable) {
        setTweaksLeft(base.steps.left);
        return base;
      }
      return getApi().lookStepFix('self');
    })();
    asked.catch(() => undefined);
    fixing.current = asked;
    setTimeout(() => setPhase(tweakable ? 'tweak' : 'film'), 900);
  };
  const tweak = async (k: Tweak) => {
    const t = TWEAKS[k];
    if (tweaking || !picked || (t.photo && !photo)) return;
    setTweaking(true);
    setErr(null);
    try {
      await fixing.current;
      const r = await getApi().lookStep({ who: 'self', wish: t.wish, ...(t.photo && photo ? { image: photo, part: (t as { part: string }).part } : {}) });
      if (r.steps.url) setPicked({ ...picked, url: r.steps.url });
      setTweaksLeft(r.steps.left);
      if (k === 'glassesOn') setGlasses(true);
      if (k === 'glassesOff') setGlasses(false);
    } catch (e) {
      setErr(errLine(e, 'うまく直せなかった……もういちど'));
    }
    setTweaking(false);
  };
  // 〔この姿にする〕 after the fixes: decided while the film plays
  const decide = () => {
    if (tweaking) return;
    const asked = getApi().lookStepFix('self');
    asked.catch(() => undefined);
    fixing.current = asked;
    setPhase('film');
  };
  const settle = async () => {
    const c = picked;
    try {
      await fixing.current;
      setPhase('reveal');
      setTimeout(() => finish(c?.url ?? null, { card: c ? placeOf(c) + 1 : undefined }), 2800);
    } catch (e) {
      setErr(errLine(e, 'うまく決められなかった……もういちど'));
      setPicked(null);
      setPhase('ritual');
    }
  };

  // client 2026-12-13 (persona v7): the 8 personas from the face, the accent, the face item, 決定 (P7Studio)
  if (phase === 'p7' && photo && colour)
    return (
      <P7Studio
        photo={photo}
        colour={colour}
        planet={planet}
        guide={lines.pick}
        onRetake={() => {
          setPhoto(null);
          setPhase('camera');
        }}
        onDone={(url, _me, card) => {
          setPicked({ id: 'p7', url, archetype: 'p7' });
          setPhase('reveal');
          setTimeout(() => finish(url, { card }), 2800);
        }}
      />
    );
  if (phase === 'forms')
    return (
      <NeoChooser
        onChoose={async (id) => {
          await onChooseForm(id);
          finish(null);
        }}
      />
    );
  if (phase === 'tweak' && picked) {
    const left = tweaksLeft ?? 0;
    const chips: Tweak[] = [...(photo ? (['hair'] as const) : []), glasses ? 'glassesOff' : 'glassesOn', ...(photo ? (['eyes'] as const) : [])];
    return (
      <div className="absolute inset-0 z-[30] flex flex-col items-center justify-end overflow-hidden bg-black/85 pb-8" data-testid="look-gacha-tweak" style={{ fontFamily: SERIF }}>
        <span aria-hidden className="absolute inset-0 bg-[radial-gradient(circle,rgba(255,220,140,0.28),transparent_62%)]" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={picked.url} alt="" className={`relative min-h-0 w-[86vw] max-w-md flex-1 object-contain transition-opacity ${tweaking ? 'animate-pulse opacity-60' : ''}`} />
        {err && <p className="relative mt-2 px-6 text-center text-[13px] text-amber-100">{err}</p>}
        <div className="relative mt-3 flex flex-wrap justify-center gap-2 px-4">
          {chips.map((k) => (
            <button
              key={k}
              type="button"
              data-testid={`look-tweak-${k}`}
              disabled={tweaking || left <= 0}
              onClick={() => void tweak(k)}
              className="min-h-[44px] rounded-full border border-amber-200/70 bg-black/55 px-3.5 text-[13px] tracking-wider text-amber-50 backdrop-blur-sm disabled:opacity-40"
            >
              {TWEAKS[k].ja}
            </button>
          ))}
        </div>
        {left > 0 && <p className="relative mt-1.5 text-[11px] text-amber-100/70">あと{left}回</p>}
        <div className="relative mt-3 w-full max-w-md px-6">
          <Gold onClick={decide}>この姿にする</Gold>
        </div>
      </div>
    );
  }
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
    <TemplePlate zoom={phase === 'ritual' ? RITUAL_ZOOM : 1} focus={phase === 'ritual' ? RITUAL_FOCUS : undefined}>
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
                // persona v7 is made from the face: say why and offer the camera again (the words stay as the way out)
                setPhase(gen === 'p7' ? 'camfail' : 'words');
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
                setPhase(gen === 'p7' && photo ? 'p7' : gen === 'v3' ? 'animal' : 'planet');
              }}
            />
          )}
          {phase === 'animal' && (
            <AnimalPicker
              line={lines.animal ?? { name: lines.planet.name, face: lines.planet.face, text: '、、、いっしょにいる動物は？' }}
              onPick={(id) => {
                setAnimal(id);
                setPhase('planet');
              }}
            />
          )}
          {phase === 'planet' && <PlanetCarousel line={lines.planet} planet={planet} onPlanet={setPlanet} onPull={() => void pull()} />}
          {phase === 'ritual' && <Ritual key={run} bowl={bowl} spell={lines.spell} pick={lines.pick} err={err} cands={cands} allDone={allDone} waited={waited} picked={picked} onChoose={choose} />}
          {/* client 2026-12-08 (v2): the guess of the style was off? one tap paints the 8 again in another lean (a pull) */}
          {phase === 'ritual' && gen !== 'v1' && gen !== 'ac' && allDone && !spent && !picked && (
            <div data-testid="look-gacha-lean" className="absolute inset-x-0 top-3 z-30 flex justify-center gap-2 px-4" style={{ fontFamily: SERIF }}>
              {(
                [
                  ['cool', 'かっこいい寄り'],
                  ['cute', 'かわいい寄り'],
                  ['mix', 'ミックス'],
                ] as const
              ).map(([l, ja]) => (
                <button key={l} type="button" onClick={() => void pull(l)} className="min-h-[44px] rounded-full border border-amber-200/70 bg-black/55 px-3.5 text-[13px] tracking-wider text-amber-50 backdrop-blur-sm">
                  {ja}
                </button>
              ))}
            </div>
          )}
          {phase === 'camfail' && (
            <>
              <Bubble line={{ name: lines.camera.name, face: lines.camera.face, text: 'カメラが使えなかった……カメラを「許可」にしてから、もう一度ためしてね' }} />
              <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col gap-2 px-6 pb-10" style={{ fontFamily: SERIF }} data-testid="p7-camfail">
                <Gold onClick={() => setPhase('camera')}>もう一度</Gold>
                <Plain onClick={() => setPhase('words')}>ことばで作る</Plain>
              </div>
            </>
          )}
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
const orbArt = (c: GachaColour) => `/look/gacha/orbs/${c.id}.webp`;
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
                style={{ width: size * 1.75, height: size * 1.75, transform: 'translate(-50%, -50%)', opacity: art[c.id] ? 1 : 0, transition: 'opacity 0.6s', animationDelay: `${-k * 0.45}s`, filter: me ? 'brightness(1.45)' : undefined }}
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

// --- 2b. (v3) the animal: small line icons in the app's gold, like the colour orbs --------------------------------------

/** the animals' faces in one gold line (24×24, stroke only); おまかせ is a sparkle */
const ANIMAL_ICON: Record<string, ReactNode> = {
  cat: <path d="M5 9 4 3.5l4.5 3M19 9l1-5.5-4.5 3M5 9c0 5 3 9 7 9s7-4 7-9c-1.8-1.7-4.3-2.5-7-2.5S6.8 7.3 5 9ZM9.5 12.2v.1M14.5 12.2v.1M11 14.8h2l-1 1Z" />,
  rabbit: <path d="M9.5 8.5C8 6 8 2.5 9.2 2c1.4-.4 2 3.5 2.1 6.3M14.5 8.5C16 6 16 2.5 14.8 2c-1.4-.4-2 3.5-2.1 6.3M6 14c0-3.6 2.7-6 6-6s6 2.4 6 6-2.7 6-6 6-6-2.4-6-6ZM9.8 13.5v.1M14.2 13.5v.1M11 16h2l-1 .9Z" />,
  fox: <path d="M4 4.5 7.5 10M20 4.5 16.5 10M4 4.5c3 .3 5.5 2 8 3.2 2.5-1.2 5-2.9 8-3.2-.3 4-1.2 7.5-3 10L12 20l-5-5.5c-1.8-2.5-2.7-6-3-10ZM9.5 12v.1M14.5 12v.1M11.2 16.5h1.6" />,
  dog: <path d="M7 6.5C4.5 6 3 8 3.5 12c.3 1.6 1.4 2.4 2.5 2.2M17 6.5c2.5-.5 4 1.5 3.5 5.5-.3 1.6-1.4 2.4-2.5 2.2M6.5 11c0-3.3 2.5-5 5.5-5s5.5 1.7 5.5 5v2.5c0 3.3-2.5 5.5-5.5 5.5s-5.5-2.2-5.5-5.5ZM9.8 11.5v.1M14.2 11.5v.1M10.8 15h2.4l-1.2 1.2Z" />,
  bear: <path d="M7.5 7.3A2.5 2.5 0 1 1 5.6 4.4M16.5 7.3a2.5 2.5 0 1 0 1.9-2.9M5 13c0-4 3-7 7-7s7 3 7 7-3 7-7 7-7-3-7-7ZM9.6 12v.1M14.4 12v.1M10.4 15.3c.4.9 2.8.9 3.2 0" />,
  wolf: <path d="M5.5 10 5 2.8l4.3 4.4M18.5 10l.5-7.2-4.3 4.4M5.5 10c-.5 3 0 5.5 2 7.5L12 21l4.5-3.5c2-2 2.5-4.5 2-7.5L15 7.5c-2-1-4-1-6 0ZM9.3 12.2l1.2.6M14.7 12.2l-1.2.6M11 17h2l-1 1.2Z" />,
  panda: <path d="M7.5 7.3A2.5 2.5 0 1 1 5.6 4.4M16.5 7.3a2.5 2.5 0 1 0 1.9-2.9M5 13c0-4 3-7 7-7s7 3 7 7-3 7-7 7-7-3-7-7ZM8 12.5c.4-1.4 2-1.8 2.4-.6.4 1.4-1.6 2.6-2.4.6ZM16 12.5c-.4-1.4-2-1.8-2.4-.6-.4 1.4 1.6 2.6 2.4.6ZM11.2 15.6h1.6" />,
  squirrel: <path d="M15 20c-4 0-7-2.5-7-6.5S11 7 13.5 7 17 9 17 11.5M17 11.5c3-.5 4.5-3.5 3.5-6.5-1-2.5-4-3-5.5-1M13.5 7l-.5-2.5 2 1.8M11 11.5v.1M8.5 14H10" />,
  [LOOK_ANIMAL_OMAKASE]: <path d="M12 3.5 13.6 10.4 20.5 12l-6.9 1.6L12 20.5l-1.6-6.9L3.5 12l6.9-1.6ZM18.5 4.5v3M17 6h3M5.5 17v2.6M4.2 18.3h2.6" />,
};

/** the animal picker: 8 safe animals + おまかせ, a tap lights one up and goes on */
function AnimalPicker({ line, onPick }: { line: StepLine; onPick: (id: string) => void }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const all = [...LOOK_ANIMALS.map((a) => ({ id: a.id, ja: a.ja })), { id: LOOK_ANIMAL_OMAKASE, ja: 'おまかせ' }];
  const tap = (id: string) => {
    if (chosen) return;
    setChosen(id);
    setTimeout(() => onPick(id), 650);
  };
  return (
    <>
      <Bubble line={line} />
      <div className="absolute inset-x-0 top-[13.5rem] z-10 flex flex-col items-center px-4" style={{ fontFamily: SERIF }} data-testid="gacha-animals">
        <p className="mb-3 text-center text-[12px] tracking-[0.2em] text-amber-50/70">8つの姿、ぜんぶに入る</p>
        <div className="grid w-full max-w-[19rem] grid-cols-3 gap-x-3 gap-y-3">
          {all.map((a) => {
            const me = chosen === a.id;
            return (
              <button
                key={a.id}
                type="button"
                data-testid={`gacha-animal-${a.id}`}
                aria-label={a.ja}
                aria-pressed={me}
                onClick={() => tap(a.id)}
                className="flex flex-col items-center gap-1 transition-[opacity,transform] duration-300"
                style={{ opacity: chosen && !me ? 0.25 : 1, transform: me ? 'scale(1.12)' : undefined }}
              >
                <span
                  className="flex h-[3.6rem] w-[3.6rem] items-center justify-center rounded-full border bg-black/45 backdrop-blur-sm"
                  style={{ borderColor: me ? 'rgba(253,230,138,0.95)' : 'rgba(253,230,138,0.38)', boxShadow: me ? '0 0 22px 6px rgba(255,214,140,0.55)' : '0 0 10px 1px rgba(255,214,140,0.15)' }}
                >
                  <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="#fde68a" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    {ANIMAL_ICON[a.id]}
                  </svg>
                </span>
                <span className="text-[12px] tracking-wider text-white/90 [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">{a.ja}</span>
              </button>
            );
          })}
        </div>
      </div>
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
  const at = Math.max(0, GACHA_PLANETS.findIndex((p) => p.id === planet));
  const p = GACHA_PLANETS[at];
  // client 2026-12-01 (「横にスクロールした時の触り心地をもっといい感じに」): the planets follow the finger, and on release
  // glide to the nearest one — a flick carries on by its speed (up to 3 planets); a tap on a side planet brings it in
  // (the shared SwipeCarousel, also {bati}'s スペルブック)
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
        <SwipeCarousel
          items={GACHA_PLANETS}
          keyOf={(q) => q.id}
          labelOf={(q) => q.ja}
          at={at}
          onAt={(k) => onPlanet(GACHA_PLANETS[k].id)}
          className="mt-1 h-[118px] w-full max-w-sm"
          testid="gacha-carousel"
          render={(q, { a, centre, ease }) => {
            const size = a <= 1 ? 104 - 40 * a : Math.max(40, 64 - 16 * (a - 1));
            return (
              <>
                <span
                  className={`grid place-items-center rounded-full ${centre ? 'ring-2 ring-amber-200/80 shadow-[0_0_24px_rgba(255,214,140,0.45)]' : ''}`}
                  style={{ width: 114, height: 114, transform: `scale(${(size + 10) / 114})`, transition: ease('transform') }}
                >
                  <Sphere id={q.id} size={104} />
                </span>
                <span className="text-[11px] text-white/70" style={{ opacity: Math.min(1, a * 1.5), transform: `translateY(${-(114 - size - 10) / 2 - 2}px)`, transition: ease('transform, opacity') }}>
                  {q.ja}
                </span>
              </>
            );
          }}
        />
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
/** the orbs still calling, once the first look stands on the water: a small row of lights under the bubble (top, % of the screen) */
const WAIT_ROW_TOP = 20;
/** the camera's push in on the bowl during the ritual (client 2026-12-02: 「水の器の上に少しカメラが寄って」) */
export const RITUAL_ZOOM = 1.55;
/** client 2026-12-02 (「ユーザー画像がめちゃくちゃちっちゃい」): the push in aims above the bowl, so the bowl sinks low and the look stands tall over it */
export const RITUAL_FOCUS = 0.2;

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
  const [atId, setAtId] = useState<string | null>(null);
  /** the visitor has moved the carousel themselves: a new look no longer pulls it to the newest */
  const touched = useRef(false);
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
  // the newest look comes to the middle of the water (until the visitor swipes)
  useEffect(() => {
    if (cracked > 0 && !touched.current) setAtId(cands[cracked - 1].id);
  }, [cracked, cands]);
  const over = allDone && shown >= count;
  const can = gachaCanChoose(shown, over, waited);
  // client 2026-12-02 (「8体を一気に出すと全部ちっちゃくて見えない」): one look at a time, big, standing on the water of the bowl;
  // a sideways swipe (the shared SwipeCarousel) goes to the next — in the planet's order of places
  const onWater = cands.slice(0, cracked).sort((a, b) => placeOf(a) - placeOf(b));
  const outIds = new Set(cands.slice(0, shown).map((c) => c.id));
  const at = Math.max(0, onWater.findIndex((c) => c.id === atId));
  const look = onWater[at] ?? null;
  const lookOut = !!look && outIds.has(look.id);
  const a = look ? gachaArchetype(look.archetype) : undefined;
  const line = err ? { name: 'OBOLON', text: err } : can ? pick : spell;
  const bySlot = new Map(cands.map((c, k) => [placeOf(c), { c, k }]));
  const standing = cracked > 0;
  // the figure stands on the water line and reaches up to under the bubble
  const water = bowl.y - bowl.w * 0.01;
  const top = bowl.H * (WAIT_ROW_TOP / 100) + 18;
  const figH = Math.max(160, water - top);
  const figW = Math.min(bowl.W * 0.86, figH * 0.66);
  const waiting = SPOTS.map((_, i) => i).filter((i) => !(bySlot.get(i) && bySlot.get(i)!.k < cracked) && !(over && !bySlot.get(i)));
  return (
    <>
      <span aria-hidden className={`pointer-events-none absolute inset-0 bg-black transition-opacity duration-1000 ${standing ? 'opacity-30' : 'opacity-20'}`} />
      {/* the water glows while it paints */}
      <span aria-hidden className={`ritual-pool pointer-events-none absolute rounded-[50%] ${over ? 'opacity-50' : ''}`} style={{ left: bowl.x - bowl.w * 0.46, top: bowl.y - bowl.w * 0.12, width: bowl.w * 0.92, height: bowl.w * 0.24 }} />
      <span aria-hidden className="mystic-motes pointer-events-none absolute inset-0" />
      <Bubble line={line} />
      {/* the 8 orbs: they rise from the water into two arcs and breathe; once a look stands on the water, the ones still
          calling become a small row of lights under the bubble */}
      {SPOTS.map((s, i) => {
        const here = bySlot.get(i);
        const gone = !!here && here.k < cracked;
        const never = over && !here;
        const row = waiting.indexOf(i);
        const p = !risen ? { left: (bowl.x / bowl.W) * 100, top: from } : standing && row >= 0 ? { left: 50 + (row - (waiting.length - 1) / 2) * 7, top: WAIT_ROW_TOP } : s;
        const small = standing && !gone;
        return (
          <span
            key={`orb${i}`}
            data-testid="gacha-orb"
            className={`pointer-events-none absolute z-10 rounded-full ${gone ? 'orb-burst' : risen ? 'orb-breath' : ''}`}
            style={{
              left: `${p.left}%`,
              top: `${p.top}%`,
              width: small ? '3.6svh' : '9svh',
              height: small ? '3.6svh' : '9svh',
              maxWidth: '22vw',
              transform: 'translate(-50%, -50%)',
              transition: gone ? undefined : `left 1.6s cubic-bezier(.3,.7,.2,1) ${standing ? 0 : i * 0.18}s, top 1.6s cubic-bezier(.3,.7,.2,1) ${standing ? 0 : i * 0.18}s, width 1.2s, height 1.2s, opacity 1s ${never ? 0 : i * 0.18}s`,
              opacity: risen && !never ? 1 : 0,
              // the burst happens where the look appears: on the water in the middle
              ...(gone && standing ? { left: `${(bowl.x / bowl.W) * 100}%`, top: `${((water - figH * 0.45) / bowl.H) * 100}%` } : {}),
              animationDelay: gone ? '0s' : `${i * 0.25}s`,
              background: 'radial-gradient(circle, rgba(255,255,255,0.98) 0%, rgba(214,236,255,0.85) 28%, rgba(150,200,255,0.35) 55%, transparent 72%)',
              boxShadow: '0 0 34px 8px rgba(170,215,255,0.32)',
            }}
          />
        );
      })}
      {/* the looks on the water of the bowl, one at a time, big; the neighbours small and dim at the sides */}
      {standing && (
        <>
          <span aria-hidden className="pointer-events-none absolute z-10 rounded-[50%] animate-[fadeIn_0.8s_ease-out]" style={{ left: bowl.x - figW * 0.55, top: water - bowl.w * 0.07, width: figW * 1.1, height: bowl.w * 0.16, background: 'radial-gradient(ellipse, rgba(200,235,255,0.55), rgba(140,200,255,0.18) 55%, transparent 72%)' }} />
          <SwipeCarousel
            items={onWater}
            keyOf={(c) => c.id}
            labelOf={(c) => gachaArchetype(c.archetype)?.ja ?? ''}
            at={at}
            onAt={
              picked
                ? undefined
                : (k) => {
                    touched.current = true;
                    setAtId(onWater[k]?.id ?? null);
                  }
            }
            step={0.4}
            reach={1.6}
            className="!absolute inset-x-0 z-10"
            style={{ top, height: figH }}
            testid="gacha-looks"
            render={(c, { a: d, centre, ease }) => {
              const out = outIds.has(c.id);
              const s = Math.max(0.5, 1 - 0.5 * d);
              const hide = !!picked && picked.id !== c.id;
              // client 2026-12-12 (AC persona gacha): the type's pre-made place behind the painted persona (the persona stays
              // a transparent cut-out): a soft contact shadow at its feet and a warm rim light on its outline
              const bd = out ? acBackdropOf(c.archetype) : null;
              return (
                <span
                  className="relative block"
                  data-testid="gacha-look"
                  data-archetype={c.archetype}
                  style={{ width: figW, height: figH, transform: `scale(${s})`, transformOrigin: '50% 100%', transition: ease('transform, filter, opacity'), filter: centre ? 'none' : 'brightness(0.55) saturate(0.8)', opacity: hide ? 0 : 1 }}
                >
                  {bd && (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={bd}
                        alt=""
                        aria-hidden
                        draggable={false}
                        data-testid="gacha-backdrop"
                        className="pointer-events-none absolute inset-0 h-full w-full animate-[fadeIn_0.6s_ease-out] rounded-2xl object-cover"
                        style={{ WebkitMaskImage: 'radial-gradient(ellipse 75% 70% at 50% 55%, #000 60%, transparent 100%)', maskImage: 'radial-gradient(ellipse 75% 70% at 50% 55%, #000 60%, transparent 100%)' }}
                      />
                      <span aria-hidden className="pointer-events-none absolute bottom-0 left-1/2 h-[5%] w-[46%] -translate-x-1/2 translate-y-1/3 rounded-[50%]" style={{ background: 'radial-gradient(ellipse, rgba(0,0,0,0.5), rgba(0,0,0,0.18) 55%, transparent 72%)' }} />
                    </>
                  )}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    key={out ? 'look' : 'sil'}
                    src={out ? c.url : `/look/gacha/sil/${c.archetype}.webp`}
                    onError={out ? undefined : (e) => ((e.currentTarget as HTMLImageElement).src = '/look/gacha/sil/generic.webp')}
                    alt=""
                    draggable={false}
                    className="form-pop absolute inset-0 h-full w-full object-contain object-bottom"
                    style={{ filter: bd ? 'drop-shadow(-1.5px -1px 0 rgba(255,236,200,0.7)) drop-shadow(0 0 8px rgba(255,220,170,0.35))' : out ? 'drop-shadow(0 0 18px rgba(190,225,255,0.6))' : undefined }}
                  />
                  {/* its reflection on the water: upside down, squashed, fading away from the feet */}
                  {out && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={c.url}
                      alt=""
                      aria-hidden
                      draggable={false}
                      className="pointer-events-none absolute inset-x-0 top-full h-full w-full object-contain object-bottom"
                      style={{ transform: 'scaleY(-0.2)', transformOrigin: '50% 0', opacity: 0.35, filter: 'blur(1px) saturate(0.7) hue-rotate(-10deg)', WebkitMaskImage: 'linear-gradient(to bottom, transparent 35%, rgba(0,0,0,0.9))', maskImage: 'linear-gradient(to bottom, transparent 35%, rgba(0,0,0,0.9))' }}
                    />
                  )}
                </span>
              );
            }}
          />
        </>
      )}
      {picked && <span className="pointer-events-none absolute inset-0 z-20 animate-[softFlash_0.9s_ease-out_both] bg-white" />}
      {!picked && (
        <div className="pb-safe absolute inset-x-0 bottom-0 z-20 flex flex-col items-center px-6 pb-5" style={{ fontFamily: SERIF }} data-testid="gacha-status">
          {look && lookOut && a && (
            <div className="mb-2 flex w-full max-w-sm flex-col items-center text-center">
              {/* client 2026-12-08 (v3): looks only — no names under them */}
              {a.ja && (
                <p key={`n${look.id}`} className="animate-[fadeIn_0.3s_ease-out] text-[22px] tracking-[0.15em] text-amber-200 [text-shadow:0_0_14px_rgba(255,200,120,0.5)]">
                  {a.ja}
                </p>
              )}
              {a.desc && (
                <p key={`d${look.id}`} className="mt-0.5 min-h-[2.6em] animate-[fadeIn_0.3s_ease-out] text-[13.5px] leading-snug text-amber-50/90 [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">
                  {a.desc}
                </p>
              )}
              {can && (
                <div className="mt-2 w-full">
                  <Gold onClick={() => onChoose(look)} testid="gacha-decide">
                    この姿にする
                  </Gold>
                </div>
              )}
            </div>
          )}
          {can ? (
            <p className="text-[12px] tracking-wider text-white/70">
              {onWater.length > 1 ? '‹ 横にスワイプで、ほかの姿 ›' : ''}
              {over ? '' : `（あと${Math.max(0, LOOK_GACHA_PULL - shown)}つ、呼び出している）`}
            </p>
          ) : (
            <p className="text-[12px] tracking-[0.2em] text-sky-100/75">
              呼び出している…… {shown} / {LOOK_GACHA_PULL}
            </p>
          )}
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
