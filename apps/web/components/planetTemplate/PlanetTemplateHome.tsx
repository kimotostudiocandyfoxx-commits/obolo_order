"use client";

import {
  isCastWorkId,
  type CastOshiKey,
  type HomePlanet,
  type HomeWork,
  type PlanetHomeView,
  type TimeOfDay,
} from "@obolo/shared";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { tapVoice } from "@/lib/planetTemplate/castAudio";
import { storedBookSpeed } from "@/lib/planetTemplate/castBook";
import {
  templateConfig,
  type PlanetTemplateConfig,
} from "@/lib/planetTemplate/config";
import {
  clamp,
  hasFresh,
  isDrag,
  nextWork,
  refill,
  replace,
  rotate,
  seat,
  type Crowd,
} from "@/lib/planetTemplate/layout";
import type { Body } from "@/lib/planetTemplate/motion";
import {
  dancerOf,
  peopleOf,
  type HomePerson,
} from "@/lib/planetTemplate/people";
import { hasPlayShow } from "@/lib/planetTemplate/playShow";
import { AcHomeScene, type AcMember } from "@/components/acHome/AcHomeScene";

/** the id of your own mini on an AC home (not a seat number) */
const AC_OWN_ID = "own";
/** 〔コスモス後〕: every place is open in the planet picker */
const ALL_OPEN = openPlanets("all");
import { acStageFor } from "@/lib/acHome/stages";
import { PlanetPicker } from "@/components/planetPicker/PlanetPicker";
import { SkyPlanetSpot } from "@/components/planetPicker/SkyPlanetSpot";
import { Warp, type WarpFrom } from "@/components/player/stage";
import { STAGE } from "@/lib/player/stage";
import { PICKER_INK, openPlanets, planetPicture, type PickerPlanet } from "@/lib/planetPicker/config";
import { newestHere } from "@/lib/cosmosAfter";
import { createPortal } from "react-dom";
import { sampleFigure } from "@/lib/acHome/personas";
import { marsHomeFigure } from "@/lib/acHome/marsHome";
import { isCastPerson } from "@/lib/planetTemplate/castWorks";
import { acThingArt, thingBox } from "@/lib/acHome/things";
import { SAMPLE_AC_PEOPLE } from "@/lib/acHome/personas";
import { useAcSample } from "@/lib/acHome/sample";
import { stageSize, uiScale } from "@/lib/planetTemplate/viewport";
import { SkyJumpProvider } from "@/components/player/stage/SkyJump";
import { ShowPlanetProvider } from "@/components/player/stage/showPlanet";
import { ModeTitle } from "@/components/player/stage/ModeTitle";
import { GlassBubble } from "./GlassBubble";
import { BrushUi, type UiPlanet } from "@/components/brushui";
import { OpenerKeep, OpenerKeepProvider } from "./OpenerKeep";
import type { SkySource } from "@/lib/planetTemplate/sky";
import { SAMPLE_OWN_FIGURE } from "@/lib/planetTemplate/sample";
import { nameFont, saturnHomeBox, shadesOf } from "@/lib/planetTemplate/saturn";
import {
  pinchGoes,
  PinchTracker,
  WheelPinch,
} from "@/lib/planetTemplate/pinch";
import { armPlanetSound, clubBeat, setHomeMusic, soundScope } from "@/lib/planetTemplate/sfx";
import { homeMusicOf } from "@/lib/planetTemplate/sound";
import { GoodsShow } from "./GoodsShow";
import { PlayShow } from "./PlayShow";
import { goodsShowItems } from "@/lib/planetTemplate/goodsShow";
import { PlayView, type PlayStage } from "./PlayView";
import { Profile, type ProfileMiddleSlot, type ProfilePerson } from "./Profile";
import {
  castToast,
  KEEP_LABEL,
  residentOf,
  type CastChoices,
} from "@/lib/planetTemplate/castChoices";
import { Shades } from "./saturn/Shades";
import { TopBar } from "./TopBar";
import { CypherView } from "@/components/player/CypherView";
import { JupiterShow } from "@/components/player/JupiterShow";
import { showArtsOf, type ShowArtIn } from "@/lib/player/jupiter/showArts";
import { defaultOpener, type FigureSlot, type WorkOpener } from "./WorkView";
import s from "./PlanetTemplate.module.css";
import { BatiButton } from "@/components/bati/BatiButton";
import { setAssistScreen, useBatiNav } from "@/lib/bati/assistNav";
import { isCosmosAfter, marsColourHex, type AssistPersonIn } from "@obolo/shared";
import { useMaybeMe } from "@/lib/auth";
import { getApi } from "@/lib/api";
import { isPlacePlanet } from "@/lib/player/places";
import { registerShowOpener } from "@/lib/player/showOpener";
import { HomeObjects } from "./HomeObjects";
import { setLayout, setStageBox } from "@/lib/planetTemplate/homeSet";
import { HOME_NATIVE, homeBand, objectLight, pinnedBand, setBackgroundAt, useRealBand } from "@/lib/planetTemplate/homeTime";
import { useShowLook } from "@/lib/bati/showBati";
import { applySetMode } from "@/lib/planetTemplate/setMode";
import type { HomeObjectKind } from "@/lib/planetTemplate/homeObjects";
import type { ShowAuto } from "@/lib/player/showStart";
import { memberColourOfWork } from "@/lib/player/marsRoom";
import { Place } from "@/components/player/Place";

/** you, on this planet: your name, your riding figure (figureFor), your back (GET /me lookBack, or the stand-in) and you dancing */
export interface TemplateMe {
  name: string;
  figure: string | null;
  back: string | null;
  /** you jumping out of your place when ▶ is pressed (Mercury: the chibi; null: none) */
  dance?: string | null;
  /** Saturn: the chibi that pops out of your kororin (figureFor's chibi) */
  chibi?: string | null;
  /**
   * who dances out on ▶ when you have neither a dance nor a figure: the prototype's sample person on the preview pages
   * (undefined); a real member's home passes null — nobody, never a sample person as them (client 2026-12-04)
   */
  standIn?: string | null;
}

/** what the sky gets from the home (it covers the home while open) */
export interface SkyOpen {
  close: () => void;
  toast: (t: string) => void;
  /** M-R395: a continent (広場) was landed on (the story's D04-S003 waits for it) */
  onLand?: (key: string) => void;
}

/** the per-planet hooks (the 02〜 documents fill them; every one has a default) */
export interface TemplateHooks {
  /** 3-2 how a work opens */
  opener?: WorkOpener;
  /** 3-5 the profile's middle */
  profileMiddle?: ProfileMiddleSlot;
  /** 3-1 how a figure with its own picture is drawn on the home and in ▶ (Jupiter: only the wings flap, 03 §1) */
  figure?: FigureSlot;
  /** 3-2 / 3-3 numbers: where a figure may stay, ▶'s intro delay, how long a work stays (templateConfig) */
  config?: Partial<Omit<PlanetTemplateConfig, "planet">>;
  /** the sky (06: pinch in on the home, M-R295): drawn over the home while open */
  sky?: (o: SkyOpen) => ReactNode;
  /** client 2026-12-08 (上空ジャンプ): the sky's places, for the rides' jump into the sky (planetHooks: the page's SkySource) */
  skySource?: SkySource | null;
  /** ▶ the planet's own stage in the view from your place, in place of the visitors one at a time (Saturn: the groove) */
  playStage?: PlayStage;
  /**
   * client 2026-12-06 (Saturn as good as Mars): the play stage is fullscreen and takes the gestures itself (a tap shows its
   * thin controls instead of stopping; ← or a swipe down stops) — the home's top bar, pill and ■ step away while it plays
   */
  playStageFullscreen?: boolean;
  /** the profile's middle takes the whole screen under the top row and the name (Saturn's 2D stage) */
  profileFull?: boolean;
  /** a figure was tapped: its work's own sound starts here, inside the tap (Saturn: the kororin's voice, client 2026-12-01) */
  tapStart?: (w: HomeWork) => void;
  /** a work that may be tapped soon (on the home, next in the queue): its sound is fetched ahead (Saturn) */
  warm?: (w: HomeWork) => void;
  /** drawn over the home while it is open (Mercury: the song player and its mini-bar, client 2026-12-04) */
  overlay?: ReactNode;
  /**
   * the person's page in place of the common profile (client 2026-12-05, production R48: Mercury's person page IS their
   * island — the old beach with records on stands must never show)
   */
  profileRoom?: (o: {
    person: ProfilePerson;
    people: ProfilePerson[];
    onPick: (id: string) => void;
    onBack: () => void;
    heart: { on: boolean; toggle: () => void } | null;
    /** the planet's show, opened from your own page (Mercury: 〔ショー〕 on your island) */
    openShow?: () => void;
  }) => ReactNode;
  /**
   * client 2026-12-07 (水星のショー): the planet's show, opened from 〔ショー〕 next to ▶ (and from your own page): the
   * people of the home, you, how to open a person's page, and how to close it
   */
  show?: (o: { people: HomePerson[]; own: ProfilePerson; onOpenPerson: (id: string) => void; onClose: () => void; /** client 2026-12-08: started from the seat (watch) or the vehicle (play) — the picker is skipped */ auto?: ShowAuto }) => ReactNode;
  /** a person's own drawing on the home in place of their figure picture (Mercury: their ship with their DJ, client 2026-12-04); null: the usual figure */
  /** `far`: the figure is in the back row (small on the screen — a lighter picture will do, audit M8) */
  personFigure?: (p: HomePerson, i: number, far?: boolean, fill?: boolean) => ReactNode | null;
  /** client 2026-12-06 (Mars): the name under a figure larger, glowing and underlined in this colour (their rider's) */
  nameColour?: (p: HomePerson) => string | null;
  /**
   * client 2026-12-05 (水星のホーム): the home keeps its number — the people whose songs were played sail away and the
   * ones waiting longest sail in (layout rotate). The hook reports who was played (the player's ⏭ picks others too).
   */
  useLeavers?: (leave: (ids: string[]) => void) => void;
  /**
   * client 2026-12-06 (水星の島への行き方): the name tag under a boat is its own button with this small mark — a tap goes
   * straight to the person's page (their island); `onTap` runs first (Mercury: the island's ← reads 〔← 水星の海へ〕)
   */
  nameTag?: { mark: ReactNode; onTap?: (id: string) => void };
}

/** how long a boat takes to sail away / in (ms) */
const SAIL_OUT_MS = 1100;
const SAIL_IN_MS = 1300;

/** which way a boat sails off / comes from: the nearer side of the screen */
const sailSide = (b: Body | undefined, W: number): "l" | "r" => ((b?.x ?? W) < W / 2 ? "l" : "r");

// M-R395: "shut" (the work opened closed again), "played" (▶'s view closed), "land" (a continent landed on in the sky)
export type HomeEvent = "open" | "play" | "sky" | "profile" | "shut" | "played" | "land";

/**
 * M-R395 (client 2026-12-02): what the story holds the home to at a moment of D04-S003 (components/onboarding/
 * StorySaturnHome): the sky allowed from the first visit, only ▶ pressable (it glows), the kororins falling in, and a
 * command from the story (`n` counts up: ▶'s view stopped, or up to the sky — the fallback for a screen with no pinch).
 */
export interface HomeStory {
  sky?: boolean;
  playOnly?: boolean;
  dropIn?: boolean;
  /** M-R421: also "seat" / "vehicle" (the story opens the cypher / the race itself, no picker) and "close" (the story's count reached: the show closes) */
  command?: { n: number; go: "stop" | "sky" | "seat" | "vehicle" | "close" | "play" };
}

/**
 * client 2026-11-28 (lib/planetTemplate/castChoices.ts): the member's ♡ for the residents (oshi from the start) and ☆
 * for the cast's works. `resting`: the residents with the ♡ off (not on the home; on the profile's row, dimmed).
 */
export interface HomeCast {
  choices: CastChoices;
  resting: HomePerson[];
  setOshi: (key: CastOshiKey, on: boolean) => void;
  setSaved: (workId: string, on: boolean) => void;
}

/** the 9:16 picture's box covering a W×H screen */
function coverBox(W: number, H: number) {
  const k = Math.max(W / 9, H / 16);
  return { w: 9 * k, h: 16 * k };
}

const HINT_KEY = "obolo-planet-sky-hint";
const transformOf = (b: Body, k = 1) =>
  `translate3d(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px,0) rotate(${b.rot.toFixed(2)}deg) scale(${(b.size * b.qx * k).toFixed(4)},${(b.size * b.qy * k).toFixed(4)})`;

/**
 * 惑星ホームの共通の型 (handoff 01 3章, prototype design/home/template.html): the planet's backdrop with your place at
 * the back right (tap → your profile), the ダチ・推し on their riding figures in three rows (the rest wait and take the
 * place of the ones opened), touch (tap opens, drag moves them; higher is further and smaller), ▶ at the top right (the
 * view from your place), the planet's icon and name at the top left (slide to switch planets) and the profile. How the
 * figures move is the planet's (config.motion: Jupiter's drift, Mercury's sea lanes). No posting on a planet (M-R314).
 */
export function PlanetTemplateHome({
  planet,
  view,
  me,
  hooks = {},
  onSwitchPlanet,
  onEvent,
  cast,
  firstVisit = false,
  lead,
  story,
}: {
  planet: HomePlanet;
  view: PlanetHomeView | null;
  me: TemplateMe;
  hooks?: TemplateHooks;
  /** the member's ♡ / ☆ for the cast (a signed-in member's homes; none: the cast have neither, as before) */
  cast?: HomeCast;
  onSwitchPlanet?: (p: HomePlanet) => void;
  /** what the visitor did (the story's steps wait for these; nobody else listens): a work opened, ▶, the sky, a profile (`id`: whose) */
  onEvent?: (e: HomeEvent, id?: string) => void;
  /** M-R368 (client 2026-11-30): the first visit in the story (D04-S003) — only the kororins and ▶: no sky, no own place */
  firstVisit?: boolean;
  /** M-R386 (client 2026-12-01): the person who comes first (the inviter on the first Saturn visit) — their name small under their figure, and first in ▶'s groove */
  lead?: string | null;
  /** M-R395: the story's hold on the home (D04-S003) */
  story?: HomeStory;
}) {
  const cfg = useMemo(
    () => templateConfig(planet, hooks.config),
    [planet, hooks.config],
  );
  const motion = cfg.motion;
  const opener = hooks.opener ?? defaultOpener;
  const friends = useMemo(() => peopleOf(view), [view]);
  // Saturn: your own kororin is on the floor too (your newest voice), one of the eight
  const ownPerson = useMemo<HomePerson | null>(
    () =>
      !firstVisit && cfg.ownOnHome && view?.own.length
        ? {
            id: view.owner.id,
            name: me.name || view.owner.name,
            rel: "own",
            figure: me.figure,
            chibi: me.chibi ?? null,
            sprite: "",
            face: null,
            works: view.own,
          }
        : null,
    [firstVisit, cfg.ownOnHome, view, me.name, me.figure, me.chibi],
  );
  const people = useMemo(
    () => (ownPerson ? [ownPerson, ...friends] : friends),
    [ownPerson, friends],
  );
  const [crowd, setCrowd] = useState<Crowd<HomePerson>>(() =>
    seat(people, motion.max),
  );
  useEffect(() => setCrowd(seat(people, motion.max)), [people, motion]);
  // client 2026-12-05 (水星のホーム): the ones played sail away, the next sail in (seat n's leaving / entering)
  const [leaving, setLeaving] = useState<ReadonlySet<number>>(() => new Set());
  const [entering, setEntering] = useState<ReadonlySet<number>>(() => new Set());
  const crowdRef = useRef(crowd);
  crowdRef.current = crowd;
  const leavingRef = useRef(leaving);
  leavingRef.current = leaving;
  const sailAway = useCallback((ids: string[]) => {
    const c = crowdRef.current;
    if (!c.queue.length) return;
    const go = c.seats.filter((st) => ids.includes(st.person.id) && !leavingRef.current.has(st.n)).map((st) => st.n);
    if (!go.length) return;
    leavingRef.current = new Set([...leavingRef.current, ...go]);
    setLeaving((l) => new Set([...l, ...go]));
    setTimeout(() => {
      setCrowd((cur) => {
        const next = rotate(cur, (p) => ids.includes(p.id));
        const before = new Set(cur.seats.map((st) => st.n));
        const fresh = next.seats.filter((st) => !before.has(st.n)).map((st) => st.n);
        if (fresh.length) {
          setEntering((e) => new Set([...e, ...fresh]));
          setTimeout(() => setEntering((e) => new Set([...e].filter((n) => !fresh.includes(n)))), SAIL_IN_MS);
        }
        return next;
      });
      setLeaving((l) => new Set([...l].filter((n) => !go.includes(n))));
    }, SAIL_OUT_MS);
  }, []);
  const noLeavers = useCallback((leave: (ids: string[]) => void) => void leave, []);
  (hooks.useLeavers ?? noLeavers)(sailAway);

  const root = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ W: 390, H: 844 });
  // client 2026-12-06 (パソコンの横長も): a very wide screen gets a centred stage (viewport.ts stageSize), its sides the
  // planet's picture blurred — so the home lays itself out on the stage, not on the whole screen
  const [stage, setStage] = useState<{ x: number; W: number } | null>(null);
  // client 2026-12-06 (audit H1): nothing is placed before the real screen is measured — the first frame is already right
  const [measured, setMeasured] = useState(false);
  useLayoutEffect(() => {
    const el = root.current;
    const box = el?.parentElement;
    if (!el || !box) return;
    const fit = () => {
      const pw = box.clientWidth || el.clientWidth || 390;
      const ph = box.clientHeight || el.clientHeight || 844;
      const st = stageSize(pw, ph);
      setStage(st.x > 0 ? { x: st.x, W: st.W } : null);
      setSize({ W: st.W, H: st.H });
      setMeasured(true);
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    return () => ro.disconnect();
  }, []);

  const [opened, setOpened] = useState<{
    person: HomePerson;
    work: HomeWork;
    seatN: number | null;
    from: { x: number; y: number; size: number; flip: boolean } | null;
  } | null>(null);
  const [playing, setPlaying] = useState<HomePerson[] | null>(null);
  // client 2026-12-07 (サイファーモード): Saturn's kororins pass the mic round on a beat the visitor picks
  const [cypher, setCypher] = useState<HomePerson[] | null>(null);
  // client 2026-12-07: Jupiter's ショータイム (fly and catch the butterflies carrying the art)
  const [showtime, setShowtime] = useState<ShowArtIn[] | null>(null);
  const [planetShow, setPlanetShow] = useState<HomePerson[] | null>(null);
  // client 2026-12-08 (ホームの設計): the mode a thing on the home asked for (null: the show's own picker)
  const [showAuto, setShowAuto] = useState<ShowAuto | null>(null);
  const [titleKey, setTitleKey] = useState(0);
  const [profile, setProfile] = useState<string | null>(null);
  const [sky, setSky] = useState(false);
  // client 2026-12-07 (the {bati} button, fix): 「自分のラジオ局」「〇〇の図書館」 open that person's place (Place), and
  // someone Bati found who is not on this home joins the profile's list
  const [batiPlace, setBatiPlace] = useState<{ personId: string; name: string; works: readonly HomeWork[] } | null>(null);
  const [batiPeople, setBatiPeople] = useState<ProfilePerson[]>([]);
  const [toastText, setToastText] = useState<{ t: string; n: number } | null>(
    null,
  );
  const toast = useCallback(
    (t: string) => setToastText((o) => ({ t, n: (o?.n ?? 0) + 1 })),
    [],
  );
  // the story's steps (components/onboarding/StoryNewHome) hear what was done; the homes themselves pass no listener
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  const wasOpen = useRef(false);
  useEffect(() => {
    if (opened) onEventRef.current?.("open", opened.work.id);
    else if (wasOpen.current) onEventRef.current?.("shut");
    wasOpen.current = !!opened;
  }, [opened]);
  const wasPlaying = useRef(false);
  useEffect(() => {
    if (playing) onEventRef.current?.("play");
    else if (wasPlaying.current) onEventRef.current?.("played");
    wasPlaying.current = !!playing;
  }, [playing]);
  useEffect(() => {
    if (sky) onEventRef.current?.("sky");
  }, [sky]);
  useEffect(() => {
    if (profile) onEventRef.current?.("profile", profile);
  }, [profile]);
  useEffect(() => {
    if (!toastText) return;
    const id = setTimeout(() => setToastText(null), 1800);
    return () => clearTimeout(id);
  }, [toastText]);

  // --- the figures' motion -------------------------------------------------------------------------------------
  const mo = useRef(new Map<number, Body>());
  const els = useRef(new Map<number, HTMLDivElement>());
  const shadows = useRef(new Map<number, HTMLElement>());
  /** client 2026-12-06 (Mercury's bigger boats): the names ride on their own layer over every boat, following them */
  const nameEls = useRef(new Map<number, HTMLDivElement>());
  const pinch = useRef(new PinchTracker());
  const wheel = useRef(new WheelPinch());
  // the first figures are already on their spots on the first frame (audit H1: no fly-in from a guessed screen size,
  // no jump 2-4 s later); the ones coming later fly in as before
  const firstSpawn = useRef(true);
  if (measured) {
    for (const st of crowd.seats)
      if (!mo.current.has(st.n)) {
        const b = motion.spawn(st.slot, st.n, size.W, size.H);
        if (firstSpawn.current && motion.kind === "drift") {
          b.x = b.cx * size.W;
          b.y = b.cy * size.H;
        }
        mo.current.set(st.n, b);
      }
    if (crowd.seats.length) firstSpawn.current = false;
  }
  useEffect(() => {
    const live = new Set(crowd.seats.map((x) => x.n));
    for (const n of [...mo.current.keys()])
      if (!live.has(n)) mo.current.delete(n);
  }, [crowd]);
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const busy = useRef(false);
  busy.current = !!opened || !!playing;
  // client 2026-12-07 (レースがカタカタ): the cypher / record race covers the whole screen — the home under it stops
  // moving (its figures, shadows and names were restyled every frame behind the race, costing every frame)
  const covered = useRef(false);
  // (audit 2026-12-07: the planets' ショー cover it the same way — the Mars chase lost frames to the home moving behind)
  covered.current = !!cypher || !!planetShow;
  // the sounds (lib/planetTemplate/sfx.ts): armed while the home is open; all of them stop when it goes
  const snd = useRef(soundScope());
  useEffect(() => {
    const off = armPlanetSound();
    const sc = snd.current;
    return () => {
      sc.stop();
      off();
    };
  }, []);
  // the home's own music (Saturn: the client's "Neon Diner", 2026-11-30): from the first tap, looped; ▶'s music takes
  // its place and it comes back when the view closes; it ducks under the works like ▶'s
  useEffect(() => {
    setHomeMusic(homeMusicOf(planet));
    return () => setHomeMusic(null);
  }, [planet]);
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastBeat: number | null = null;
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (covered.current) {
        raf = requestAnimationFrame(step);
        return;
      }
      const { W, H } = sizeRef.current;
      // Saturn: while ▶'s club music plays, the kororins hop on its beat (every other one on each beat)
      const beat = motion.beat ? clubBeat() : null;
      const onBeat = beat != null && beat !== lastBeat ? beat : null;
      lastBeat = beat;
      const live: Body[] = [];
      for (const [n, b] of mo.current) {
        if (!els.current.get(n)) continue;
        live.push(b);
        if (!b.drag && onBeat != null) motion.beat?.(b, onBeat);
        if (!b.drag)
          motion.step(
            b,
            dt,
            W,
            H,
            busy.current && motion.kind !== "floor" ? 0.6 : 1,
          );
      }
      // what they do to each other (Saturn: push apart on the floor) and where they are drawn
      motion.settle?.(live, dt, W, H);
      for (const [n, b] of mo.current) {
        const el = els.current.get(n);
        if (!el) continue;
        if (b.z != null) el.style.zIndex = String(b.z);
        const sh = shadows.current.get(n);
        if (sh && b.shadow) {
          sh.style.transform = `translate3d(${b.shadow.x.toFixed(1)}px,${b.shadow.y.toFixed(1)}px,0)`;
          sh.style.width = `${b.shadow.w.toFixed(1)}px`;
          sh.style.height = `${(b.shadow.w * 0.24).toFixed(1)}px`;
          sh.style.opacity = b.shadow.o.toFixed(3);
        }
        const ne = nameEls.current.get(n);
        const na = ne && motion.nameAt ? motion.nameAt(b, W, H) : null;
        if (ne && na) {
          // the name floats over every figure, its own size (not scaled with the figure)
          ne.style.transform = `translate3d(${na.x.toFixed(1)}px,${na.y.toFixed(1)}px,0)`;
          const f = `${na.font}px`;
          if (ne.style.getPropertyValue("--nm-f") !== f) ne.style.setProperty("--nm-f", f);
          if (ne.dataset.row !== String(b.row)) ne.dataset.row = String(b.row);
        }
        if (b.drag) {
          if (ne && !na) ne.style.transform = el.style.transform;
          continue;
        }
        el.style.transform = transformOf(b);
        // audit M3: a name riding on a small figure (Saturn's far kororins) keeps a readable size (CSS --fs)
        const fs = b.size.toFixed(2);
        if (el.style.getPropertyValue("--fs") !== fs) el.style.setProperty("--fs", fs);
        if (ne && !na) {
          ne.style.transform = el.style.transform;
          if (ne.dataset.row !== String(b.row)) ne.dataset.row = String(b.row);
        }
        if (el.dataset.row !== String(b.row)) el.dataset.row = String(b.row);
        const flip = b.flip ? "1" : "0";
        if (el.dataset.flip !== flip) el.dataset.flip = flip;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [motion]);

  // --- 3-2 touch: tap opens, a 9 px move drags; no drag while two fingers are down ------------------------------
  const press = useRef<{
    n: number;
    id: number;
    x: number;
    y: number;
    ox: number;
    oy: number;
    moved: boolean;
    lx: number;
    ly: number;
    lt: number;
  } | null>(null);
  // Saturn (client 2026-12-01): what has been heard on the floor and in ▶'s groove (work id → when); a kororin says its
  // next line not heard yet, and a popped one is replaced by one with something new (refill) — it never runs out
  const heard = useRef(new Map<string, number>());
  const floor = motion.kind === "floor";
  const workOf = useCallback(
    (p: HomePerson) =>
      floor ? (nextWork(p.works, heard.current) ?? p.works[0]) : p.works[0],
    [floor],
  );
  const tapStart = hooks.tapStart;
  const openPerson = useCallback(
    (p: HomePerson, seatN: number | null) => {
      const work = workOf(p);
      const b = seatN != null ? mo.current.get(seatN) : null;
      if (work) snd.current.cue(planet, "tap");
      // Saturn: the voice starts with the pop's sound, inside the tap (fetched ahead: no wait)
      if (work && tapStart) tapStart(work);
      if (work && floor) heard.current.set(work.id, Date.now());
      // the cast's voice starts inside the tap itself (handoff 08 §3: a moment later a phone would not let it sound)
      if (work)
        tapVoice(planet, work, planet === "pluto" ? storedBookSpeed() : 1);
      if (work)
        setOpened({
          person: p,
          work,
          seatN,
          from: b ? { x: b.x, y: b.y, size: b.size, flip: b.flip } : null,
        });
    },
    [planet, workOf, tapStart, floor],
  );
  // Saturn: the voices of the kororins on the floor and the next few waiting are fetched ahead
  const warm = hooks.warm;
  useEffect(() => {
    if (!warm) return;
    for (const p of [
      ...crowd.seats.map((x) => x.person),
      ...crowd.queue.slice(0, 4),
    ]) {
      const w = workOf(p);
      if (w) warm(w);
    }
  }, [crowd, warm, workOf]);
  const figureHandlers = (n: number, p: HomePerson) => ({
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button > 0 || pinch.current.count >= 2) return;
      const b = mo.current.get(n);
      if (!b) return;
      press.current = {
        n,
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        ox: b.x,
        oy: b.y,
        moved: false,
        lx: e.clientX,
        ly: e.clientY,
        lt: performance.now(),
      };
      b.vx = 0;
      b.vy = 0;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // a synthetic event has no capture
      }
      // the touch: its voice is surely ready by the time the finger lifts
      const w = warm && workOf(p);
      if (w) warm(w);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const d = press.current;
      const b = mo.current.get(n);
      if (!d || d.n !== n || d.id !== e.pointerId || !b) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (!d.moved && isDrag(dx, dy)) {
        d.moved = true;
        b.drag = true;
        e.currentTarget.classList.add(s.dragging);
      }
      if (d.moved && pinch.current.count >= 2) {
        // the pinch wins: let go where it is
        press.current = null;
        b.drag = false;
        e.currentTarget.classList.remove(s.dragging);
        return;
      }
      if (d.moved) {
        // the finger's speed (Saturn throws with it when let go)
        const now = performance.now();
        const st = Math.max(8, now - d.lt) / 1000;
        b.vx = ((e.clientX - d.lx) / st) * 0.6;
        b.vy = ((e.clientY - d.ly) / st) * 0.6;
        d.lx = e.clientX;
        d.ly = e.clientY;
        d.lt = now;
        b.x = d.ox + dx;
        b.y = d.oy + dy;
        if (motion.drag) {
          const { W, H } = sizeRef.current;
          motion.drag(b, W, H);
          e.currentTarget.style.transform = transformOf(b, 1.06);
          if (b.z != null) e.currentTarget.style.zIndex = String(b.z);
        } else
          e.currentTarget.style.transform = `translate3d(${b.x}px,${b.y}px,0) rotate(${clamp(dx * 0.08, -10, 10)}deg) scale(${b.size * 1.1})`;
      }
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      const d = press.current;
      const b = mo.current.get(n);
      if (!d || d.id !== e.pointerId || !b) return;
      press.current = null;
      e.currentTarget.classList.remove(s.dragging);
      // Saturn: a tap while one pops waits its turn (a drag goes on — M-R366)
      if (!d.moved)
        return opened && motion.kind === "floor" ? undefined : openPerson(p, n);
      const { W, H } = sizeRef.current;
      motion.drop(b, W, H, cfg.allowed);
      b.drag = false;
    },
    onPointerCancel: (e: React.PointerEvent<HTMLDivElement>) => {
      const b = mo.current.get(n);
      press.current = null;
      e.currentTarget.classList.remove(s.dragging);
      if (b) b.drag = false;
    },
  });

  const closeWork = useCallback(() => {
    setOpened((o) => {
      if (o?.seatN != null) {
        const gone = o.person.id;
        // Mercury keeps its number: who was played sails away once the player is closed (hooks.useLeavers → sailAway;
        // its opener closes at once while the full player stays up, so nothing is done here)
        if (hooks.useLeavers) return null;
        // the one opened leaves; the next in the queue comes into its slot (nobody left at all: all heard)
        setTimeout(
          () =>
            setCrowd((c) => {
              // Saturn: a new kororin always comes in (something not heard yet first, then round again)
              const next = floor
                ? refill(
                    c,
                    (p) => p.id === gone,
                    (p) => hasFresh(p.works, heard.current),
                  )
                : replace(c, (p) => p.id === gone);
              if (!next.seats.length && c.seats.length && cfg.play.doneLine)
                toast(cfg.play.doneLine);
              return next;
            }),
          200,
        );
      }
      return null;
    });
  }, [cfg.play.doneLine, toast, floor, hooks.useLeavers]);

  // --- the sky: pinch in (or ctrl + wheel on a computer) goes up; the first visit says how, once (M-R295) ---------
  // M-R395: the story's first Saturn visit flies up too, once the story allows it (story.sky)
  const skyOn = (story ? !!story.sky : !firstVisit) && !!(cfg.sky && hooks.sky);
  const openSky = useCallback(() => {
    setOpened(null);
    setPlaying(null);
    setSky(true);
  }, []);
  useEffect(() => {
    // the story says it in its own words (D04-S003: the sister's 「2つの指で、画面をつまんでごらん。」)
    if (!skyOn || story) return;
    let seen = false;
    try {
      seen = !!localStorage.getItem(HINT_KEY);
      localStorage.setItem(HINT_KEY, "1");
    } catch {
      // no storage: say it every visit
    }
    if (seen) return;
    const id = setTimeout(
      () => toast("2本の指でつまむと、空から探せるよ"),
      900,
    );
    return () => clearTimeout(id);
  }, [skyOn, toast, story]);
  // M-R395: the story's commands — ▶'s view stopped (the cypher's count reached), or up to the sky
  const command = story?.command;
  useEffect(() => {
    if (!command) return;
    if (command.go === "stop") setPlaying(null);
    else if (command.go === "play") setPlaying((v) => v ?? playOrder());
    else if (command.go === "seat" || command.go === "vehicle") actObject(command.go === "seat" ? "seat" : "ride");
    else if (command.go === "close") {
      setCypher(null);
      setPlanetShow(null);
      setShowtime(null);
      setShowAuto(null);
    } else if (skyOn) openSky();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [command?.n]);
  // M-R395: the first kororins on the home fall from the sky (only the ones seated when they came: not the refills)
  const dropping = useRef<Set<number> | null>(null);
  if (story?.dropIn && dropping.current === null && crowd.seats.length > 0) dropping.current = new Set(crowd.seats.map((x) => x.n));
  const dropOf = (n: number) => (story?.dropIn && dropping.current?.has(n) ? { cls: ` ${s.dropIn}`, delay: `${[...dropping.current].indexOf(n) * 0.16}s` } : null);
  // 06 §1: the sky's pictures are read when the planet opens (so going up does not wait for them)
  useEffect(() => {
    if (!skyOn || !cfg.sky) return;
    for (const src of [cfg.sky.sea, cfg.sky.me]) {
      const im = new Image();
      im.src = src;
      im.decode?.().catch(() => undefined);
    }
  }, [skyOn, cfg.sky]);

  // --- 3-5 the profile ---------------------------------------------------------------------------------------
  const own: ProfilePerson = {
    id: view?.owner.id ?? "me",
    name: me.name || view?.owner.name || "",
    figure: me.figure,
    chibi: me.chibi ?? null,
    works: view?.own ?? [],
    mine: true,
  };
  const profilePeople: ProfilePerson[] = [
    own,
    ...friends
      .filter((p) => p.rel === "dachi" || p.rel === "oshi")
      .map((p) => ({
        id: p.id,
        name: p.name,
        figure: p.figure ?? cfg.standIn?.(p.id) ?? null,
        chibi: p.chibi ?? null,
        works: p.works,
      })),
    ...(cast?.resting ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      figure: p.figure ?? cfg.standIn?.(p.id) ?? null,
      chibi: p.chibi ?? null,
      works: p.works,
      rest: true,
    })),
  ];
  // client 2026-12-07: someone Bati was asked to show (a stranger on the home) is on the profile's list too
  if (profile && !profilePeople.some((p) => p.id === profile)) {
    const f = friends.find((p) => p.id === profile);
    if (f) profilePeople.push({ id: f.id, name: f.name, figure: f.figure ?? cfg.standIn?.(f.id) ?? null, chibi: f.chibi ?? null, works: f.works });
    else {
      // found by Bati's search (GET /planet-home/:planet/person/:id): not on this home at all
      const b = batiPeople.find((p) => p.id === profile);
      if (b) profilePeople.push(b);
    }
  }
  // client 2026-11-28: a resident's ♡ on their profile — off: they leave the home (still on the row); on again: back
  const heart = cast
    ? (p: ProfilePerson) => {
        const key = residentOf(p.id);
        // a ダチ has no ♡ (MIKIE⭐︎DRILL once an Obolo Order)
        if (
          !key ||
          (p.works.length > 0 && p.works.every((w) => w.rel === "dachi"))
        )
          return null;
        const on = !cast.choices.unoshi.has(key);
        return {
          on,
          toggle: () => {
            cast.setOshi(key, !on);
            snd.current.cue(planet, on ? "tap" : "skyOshi");
            toast(on ? castToast.oshiOff(p.name) : castToast.oshiOn(p.name));
          },
        };
      }
    : undefined;
  const castSaved =
    cast && opened && isCastWorkId(opened.work.id)
      ? cast.choices.saved.has(opened.work.id)
      : null;
  const openProfile = useCallback(
    (id: string) => {
      snd.current.cue(planet, "profile");
      setPlaying(null);
      setOpened(null);
      setProfile(id);
    },
    [planet],
  );
  // M-R344: back from a profile always lands on the home — the work opened over it closes with it
  const closeProfile = useCallback(() => {
    setOpened(null);
    setProfile(null);
  }, []);
  // client 2026-12-07 (fix): a person's place opened by Bati — their works as known here, else loaded
  const openBatiPlace = async (personId: string, name: string, works: readonly HomeWork[] | null) => {
    let ws: readonly HomeWork[] = works && works.length ? works : [];
    if (!ws.length) {
      try {
        ws = (await getApi().planetPerson(planet, personId)).works;
      } catch {
        ws = [];
      }
    }
    if (!ws.length) {
      toast(personId === own.id ? "まだ、ここに並べる作品がないみたい" : `${name}の作品は、まだここにないみたい`);
      return;
    }
    setOpened(null);
    setPlaying(null);
    setProfile(null);
    setBatiPlace({ personId, name, works: ws });
  };
  // someone Bati found who is not on this home: their works on this planet loaded, then their profile (= their place
  // on Mars, Mercury and Saturn)
  const openFound = async (personId: string, name: string) => {
    try {
      const v = await getApi().planetPerson(planet, personId);
      if (!v.person) {
        toast(`${name}の作品は、まだここにないみたい`);
        return;
      }
      const p: ProfilePerson = { id: v.person.id, name: v.person.name, figure: v.person.figure ?? cfg.standIn?.(v.person.id) ?? null, chibi: null, works: v.works };
      setBatiPeople((o) => [...o.filter((x) => x.id !== p.id), p]);
      openProfile(p.id);
    } catch {
      toast(`${name}は、今は見つからなかったみたい`);
    }
  };
  // client 2026-12-07 (the {bati} button, phase 1): Bati's commands for this planet, and what the screen shows for 「この人」
  const batiOn = !firstVisit && !story;
  const [tourAsk, setTourAsk] = useState(0);
  useBatiNav(
    planet,
    (c) => {
      if (c.kind === "home") {
        setOpened(null);
        setPlaying(null);
        setProfile(null);
        setSky(false);
      } else if (c.kind === "watch" || c.kind === "play") {
        // client 2026-12-11 (AC homes): Bati's second route to the seat and the vehicle
        setOpened(null);
        setPlaying(null);
        setProfile(null);
        setSky(false);
        actObject(c.kind === "watch" ? "seat" : "ride");
      } else if (c.kind === "tour") {
        // client 2026-12-11 (no 〔?〕 button): Bati's 「使い方」 — the home's tour of the seat, the vehicle and your place
        setOpened(null);
        setPlaying(null);
        setProfile(null);
        setSky(false);
        setBatiPlace(null);
        setTourAsk((n) => n + 1);
      } else if (c.kind === "sky") {
        setProfile(null);
        if (skyOn) openSky();
      } else if (c.kind === "my") {
        setSky(false);
        // client 2026-12-07 (fix): your own マイ〇〇 place — the radio station, game center, library, atelier, shop; on
        // Mars, Mercury and Saturn your profile IS your place (theater, island, マイレコード)
        if (isPlacePlanet(planet)) void openBatiPlace(own.id, own.name, own.works);
        else openProfile(own.id);
      } else if (c.kind === "place") {
        setSky(false);
        const known = profilePeople.find((p) => p.id === c.personId) ?? friends.find((p) => p.id === c.personId);
        if (isPlacePlanet(planet)) void openBatiPlace(c.personId, known?.name ?? c.name, known?.works ?? null);
        else if (known) openProfile(c.personId);
        else void openFound(c.personId, c.name);
      } else if (c.kind === "profile") {
        setSky(false);
        const known = profilePeople.some((p) => p.id === c.personId) || friends.some((p) => p.id === c.personId);
        if (known) openProfile(c.personId);
        else void openFound(c.personId, c.name ?? "");
      } else if (batiPlace) setBatiPlace(null);
      else if (profile) closeProfile();
      else if (sky) setSky(false);
      else {
        setOpened(null);
        setPlaying(null);
      }
    },
    batiOn && measured,
  );
  useEffect(() => {
    if (!batiOn) return;
    const seen = new Set<string>();
    const ppl: AssistPersonIn[] = [];
    const add = (id: string, name: string, rel: AssistPersonIn["rel"]) => {
      if (!id || !name || seen.has(id) || id === own.id) return;
      seen.add(id);
      ppl.push({ id, name, rel });
    };
    for (const p of profilePeople) add(p.id, p.name, p.id.startsWith("cast-") ? "cast" : "member");
    for (const p of friends) add(p.id, p.name, p.rel === "dachi" ? "dachi" : p.rel === "oshi" ? "oshi" : p.id.startsWith("cast-") ? "cast" : "member");
    const viewing = batiPlace && batiPlace.personId !== own.id ? batiPlace.personId : profile && profile !== own.id ? profile : opened?.person.id ?? null;
    setAssistScreen({
      planet,
      viewing,
      spot: batiPlace
        ? batiPlace.personId === own.id
          ? { kind: "my" }
          : { kind: "place", personId: batiPlace.personId, name: batiPlace.name }
        : profile
          ? profile === own.id
            ? { kind: "my" }
            : { kind: "profile", personId: profile }
          : sky
            ? { kind: "sky" }
            : { kind: "home" },
      people: ppl,
      nowPlaying: opened ? { title: opened.work.title ?? "", maker: opened.person.name } : null,
    });
  });
  // client 2026-12-08 (ホームの設計): what each thing opens — the seat the 見て楽しむ, the vehicle the 動かして遊ぶ (each
  // planet's show skips its picker), your place your profile (マイ〇〇)
  const actObject = (kind: HomeObjectKind) => {
    if (kind === "mine") return openProfile(own.id);
    const auto: ShowAuto = kind === "seat" ? "watch" : "play";
    setShowAuto(auto);
    setTitleKey((k) => k + 1);
    if (planet === "saturn") setCypher(playOrder());
    else if (planet === "jupiter") setShowtime(showArtsOf(playOrder()));
    else if (hooks.show) setPlanetShow(playOrder());
    else setShowAuto(null);
  };
  const playOrder = () =>
    [...crowd.seats.map((x) => x.person), ...crowd.queue].filter(
      (p) => p.rel !== "own",
    );
  // client 2026-12-07 (金星のショー): マイラジオ局 (and the other places' own pages) may open this planet's show while the
  // home is up — the profile over it closes first, as from your own theater
  const playOrderRef = useRef(playOrder);
  playOrderRef.current = playOrder;
  const hasShow = !!hooks.show;
  // client 2026-12-08 (「旅の重くてカタカタする部分」): while a full-screen show or ride is up, the home under it (its
  // painted stage, the drifting residents with their CSS motion, the page's twinkling starfield) is taken out of the
  // page, so the phone composites only the show
  const showCovering = !!(cypher || planetShow || showtime);
  useEffect(() => {
    const el = document.documentElement;
    if (showCovering) el.setAttribute("data-show-open", "");
    else el.removeAttribute("data-show-open");
    return () => el.removeAttribute("data-show-open");
  }, [showCovering]);
  useEffect(() => {
    if (!hasShow) return;
    return registerShowOpener(planet, () => {
      closeProfile();
      setPlanetShow(playOrderRef.current());
    });
  }, [hasShow, planet, closeProfile]);

  // client 2026-12-06 (H2, Saturn as good as Mars): Saturn's picture has its own box — sideways the record's back half
  // under the floor, upright a little closer so the record is bigger and the sky smaller (saturnHomeBox)
  // client 2026-12-08 (ホームの設計): outside the story, a home repainted as a stage set (homeSet.ts) shows that painting
  // (upright or wide) with its seat, vehicle and your place cut out and put back by HomeObjects; the story keeps the
  // picture it was written on
  // client 2026-12-11 (AC art, step 2): a planet with an AC stage (lib/acHome/stages.ts) shows the AC home template in
  // place of its stage set and visitors — live ones for everyone, the others in the tester's sample. The story and the
  // first visits keep the pictures they were written on.
  const acSample = useAcSample();
  const acStage = story || firstVisit ? null : acStageFor(planet, acSample);
  // client 2026-12-16 (空の惑星→惑星えらび): on an AC home the planet in the sky opens the planet picker (lib/planetPicker) —
  // 〔コスモス後〕 and the testers (the newest switch); the other visits keep going by Bati, the vehicle and the edge slide.
  // With the picker, the home has no sideways slide of its own: the picker is the one place a swipe goes (home-layout spec)
  const [skyPicker, setSkyPicker] = useState(false);
  // a route with no sign-in wall (Uranus, Neptune, Pluto) mounts this before the member has loaded, when this browser's remembered switch is not written yet (lib/auth.tsx writes it
  // after the member arrives): the member's own story answers too, so the sky's planet is there on the first load, not only after a reload (e2e/home-layout-unified, uranus)
  const authMe = useMaybeMe();
  const cosmosMe = isCosmosAfter(authMe?.story);
  useEffect(() => setSkyPicker(newestHere() || cosmosMe), [cosmosMe]);
  const pickerOn = !!acStage && skyPicker;
  const [pickerShow, setPickerShow] = useState<{ x: number; y: number; r: number } | null>(null);
  const [pickerWarp, setPickerWarp] = useState<{ to: PickerPlanet; from: WarpFrom | null } | null>(null);
  const pickerGo = (to: PickerPlanet, rect: DOMRect | null) => {
    setPickerWarp({ to, from: rect ? { x: rect.left, y: rect.top, w: rect.width, h: rect.height } : null });
    // the planet's dive (650 ms), then the place — the same road as Bati's 「…に行きたい」
    setTimeout(() => {
      if (onSwitchPlanet) onSwitchPlanet(to as HomePlanet);
      else window.location.assign(`/${to}`);
      setTimeout(() => (setPickerWarp(null), setPickerShow(null)), 400);
    }, 650);
  };
  const [bandPin, setBandPin] = useState<TimeOfDay | null>(null);
  useEffect(() => setBandPin(pinnedBand(window.location.search)), []);
  const realBand = useRealBand(bandPin);
  const lookTime = useShowLook().time;
  // client 2026-12-11 (iPad playtest: 「最新の作ったやつじゃない」): the story and the first visits show the newest home too —
  // the stage set with its seat, vehicle and place — in the day's light (the story's own lines say the time)
  const setLay = setLayout(planet, size.W, size.H);
  // the residents keep off the painted three (rows / marsSky / mercury set tables) while the set is on screen
  applySetMode(!!setLay);
  const setBox = setLay ? setStageBox(planet, setLay, size.W, size.H) : null;
  // step 4 (時間帯): the set home in the real time's band (朝・昼・夕・夜) — or the band Bati was asked for — crossfading
  // when it turns; the story keeps its own picture
  const band = story || firstVisit ? HOME_NATIVE[planet] : homeBand(realBand, lookTime);
  // client 2026-12-12 (本番：土星のコロリンを押すと前のホームに切り替わる): on an AC home the picture under everything is the AC
  // painting too — the AC scene steps aside while a work, the profile, a show or the sky is open, and the old stage set
  // used to show through there (the old Saturn home behind the kororin's player). The old stage now carries the AC
  // painting, covering the screen at the stage's focus, and none of the old stage's own buttons.
  const homeArt = acStage ? acStage.src : setLay ? setBackgroundAt(planet, setLay, band) : cfg.art.home;
  const fadeFrom = useFadeFrom(homeArt);
  // Saturn sideways keeps its old picture: the band as a light wash over it
  const bandWash = !acStage && !story && !firstVisit && !setLay && planet === "saturn" ? objectLight(planet, band) : null;
  const sat = !acStage && planet === "saturn" && !(setLay === "w") ? saturnHomeBox(size.W, size.H) : null;
  const box = sat ? { w: sat.w, h: sat.h } : setBox ? { w: setBox.w, h: setBox.h } : coverBox(size.W, size.H);
  const vars = {
    "--accent": cfg.accent,
    "--open-scale": cfg.openLook.scale,
    "--open-blur": `${cfg.openLook.blur}px`,
    "--open-bright": cfg.openLook.bright,
    // client 2026-12-06: the top bar, ▶, the pill and the hints by the screen's short side and shape (viewport.ts)
    "--ui": uiScale(size.W, size.H),
  } as CSSProperties;
  const picOf = (p: HomePerson) => p.figure ?? cfg.standIn?.(p.id) ?? p.sprite;
  // the AC home's member for a person: a crowd planet shows the planet figure itself; Mercury and Mars their own drawing
  const acMemberOf = (person: HomePerson, n: number): AcMember => ({
    id: String(n),
    name: person.name,
    persona: null,
    fallback: picOf(person) ?? null,
    cast: isCastPerson(person.id),
    // client 2026-12-14: Mars shows the ~2-head UFO minis (the cast's painted ムーフォー, the member's Mars figure)
    figure: (planet === "mars" ? marsHomeFigure(person) : null) ?? picOf(person) ?? null,
    node: acStage?.figures === "dedicated" ? hooks.personFigure?.(person, n, false, true) ?? undefined : undefined,
    // the planet's own drawing of the figure picture, as on the homes of before (Jupiter: only the wings flap)
    draw: hooks.figure && (person.figure || cfg.standIn) ? (src: string) => hooks.figure!({ src, i: n, fill: true, wings: person.figure ? person.wings : null }) : undefined,
  });
  // client 2026-12-16 (one layout on every planet): YOUR mini at its fixed marked spot — always, whether or not you have
  // works here; a figure not painted yet stands in as the planet's sample mini (a made-up one, never a real member's)
  const acOwn: AcMember | null =
    acStage && acSample
      ? { id: AC_OWN_ID, name: SAMPLE_AC_PEOPLE[0].name, persona: null, figure: sampleFigure(SAMPLE_AC_PEOPLE[0].id, planet), dot: "#ffd9a0" }
      : acStage && view
      ? {
          ...acMemberOf(
            { id: view.owner.id, name: me.name || view.owner.name || "じぶん", rel: "own", figure: me.figure ?? null, sprite: "", face: null, chibi: me.chibi ?? null, works: view.own },
            0,
          ),
          id: AC_OWN_ID,
          dot: "#ffd9a0",
          unread: false,
          figure: me.figure ?? cfg.standIn?.(view.owner.id) ?? sampleFigure("p1", planet),
          fallback: me.figure ?? sampleFigure("p1", planet),
        }
      : null;
  // 〔Bluenaにしまう〕 (a cast work): handed to the opener's button column through OpenerKeep
  const [keepClaimed, setKeepClaimed] = useState(false);
  const keep = useMemo(
    () =>
      opened && cast && castSaved !== null
        ? {
            saved: castSaved,
            label: castSaved ? KEEP_LABEL.done : KEEP_LABEL.keep,
            claim: setKeepClaimed,
            toggle: () => {
              cast.setSaved(opened.work.id, !castSaved);
              if (!castSaved) snd.current.cue(planet, "skyKeep");
              toast(castSaved ? castToast.unsaved : castToast.saved);
            },
          }
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [opened, cast, castSaved, planet],
  );
  return (
    // stage 1 of the polish (client 2026-12-14): the brush UI kit's root — this planet's ink colours, the size scale (--bu)
    // and the kit's CSS for everything on the home, its shows, places and openers (display: contents, no box of its own)
    <BrushUi planet={planet as UiPlanet} style={{ display: "contents" }}>
    {stage && (
      <div
        className={s.wideBack}
        style={{ backgroundImage: `url(${homeArt})` }}
        aria-hidden
        data-testid="wide-back"
      />
    )}
    <div
      ref={root}
      className={`${s.root} ${opened ? `${cfg.openLook.dim === false ? "" : s.dim} ${s.opened}` : ""} ${sky ? s.skyUp : ""}`}
      style={stage ? { ...vars, left: stage.x, right: "auto", width: stage.W } : vars}
      onPointerDownCapture={(e) =>
        pinch.current.down(e.pointerId, e.clientX, e.clientY)
      }
      onPointerMoveCapture={(e) => {
        // two fingers closing (0.72×) go up to the sky — or, on a profile, back to the home (M-R344); a drag already going lets go (figureHandlers)
        const to = pinchGoes(
          pinch.current.move(e.pointerId, e.clientX, e.clientY),
          { profile: !!profile, sky, skyOn },
        );
        if (to === "sky") openSky();
        else if (to === "home") closeProfile();
      }}
      onPointerUpCapture={(e) => pinch.current.up(e.pointerId)}
      onPointerCancelCapture={(e) => pinch.current.up(e.pointerId)}
      onWheel={(e) => {
        // a trackpad pinch on a computer arrives as ctrl + wheel (once per gesture)
        const to = pinchGoes(wheel.current.of(e, performance.now()), {
          profile: !!profile,
          sky,
          skyOn,
        });
        if (to === "sky") openSky();
        else if (to === "home") closeProfile();
      }}
      onDragStart={(e) => e.preventDefault()}
      data-testid="planet-template"
      data-planet={planet}
      data-motion={motion.kind}
      data-playing={playing ? "1" : undefined}
    >
      {/* client 2026-12-06 (Mars): your place as a glowing pill in the top right corner, clear of the riders */}
      {!firstVisit && !!story && cfg.placeMark?.corner && !(playing && hooks.playStageFullscreen) && (
        <button
          type="button"
          className={`${s.placeCorner}${hasPlayShow(planet) ? ` ${s.placeUnderPlay}` : ""}`}
          onClick={() => openProfile(own.id)}
          aria-label={cfg.placeMark.label}
          data-testid="own-place"
        >
          {cfg.placeMark.label}
        </button>
      )}
      <div
        className={s.stage}
        data-home-layer
        style={{
          width: box.w,
          height: box.h,
          backgroundImage: `url(${homeArt})`,
          // client 2026-12-06 (H2): Saturn sideways — the record's back half under the floor, not below the screen
          ...(sat ? { top: sat.y0 + box.h / 2 } : {}),
          // an AC home: the painting covers the screen at its focus (as the AC scene draws it)
          ...(acStage
            ? { width: size.W, height: size.H, backgroundSize: "cover", backgroundPosition: `${acStage.focus[0] * 100}% ${acStage.focus[1] * 100}%` }
            : {}),
        }}
        data-band={setLay || bandWash ? band : undefined}
      >
        {fadeFrom && !acStage && <i key={fadeFrom} className={s.bandFade} style={{ backgroundImage: `url(${fadeFrom})` }} aria-hidden />}
        {bandWash && <i className={s.bandWash} style={{ background: bandWash.wash, mixBlendMode: bandWash.blend, opacity: bandWash.alpha * 0.8 }} aria-hidden />}
        {!firstVisit && !acStage && !cfg.placeMark?.corner && (
          <button
            type="button"
            className={cfg.placeMark ? s.placeMark : s.place}
            style={{
              left: `${cfg.place.x * 100}%`,
              top: `${cfg.place.y * 100}%`,
            }}
            onClick={() => openProfile(own.id)}
            aria-label={cfg.placeMark?.label ?? `${own.name}の場所`}
            data-testid="own-place"
          >
            {cfg.placeMark && <span className={s.placeLabel}>{cfg.placeMark.label}</span>}
          </button>
        )}
        {!firstVisit && !acStage && cfg.placeArm && (
          <button
            type="button"
            className={s.arm}
            style={{
              left: `${cfg.placeArm.x0 * 100}%`,
              top: `${cfg.placeArm.y0 * 100}%`,
              width: Math.hypot(
                (cfg.placeArm.x1 - cfg.placeArm.x0) * box.w,
                (cfg.placeArm.y1 - cfg.placeArm.y0) * box.h,
              ),
              transform: `translateY(-50%) rotate(${Math.atan2((cfg.placeArm.y1 - cfg.placeArm.y0) * box.h, (cfg.placeArm.x1 - cfg.placeArm.x0) * box.w)}rad)`,
            }}
            onClick={() => openProfile(own.id)}
            aria-label={`${own.name}の場所`}
            data-testid="place-arm"
          />
        )}
      </div>

      {acStage && (
        <AcHomeScene
          stage={acStage}
          members={
            acSample
              ? SAMPLE_AC_PEOPLE.slice(1).map((p, k) => ({
                  id: p.id,
                  name: p.name,
                  persona: p.persona,
                  figure: sampleFigure(p.id, planet),
                  // client 2026-12-12 (本番：木星の羽がパタパタしなくなった): the planet's own drawing (Jupiter's wings)
                  draw: hooks.figure ? (src: string) => hooks.figure!({ src, i: k, fill: true, wings: null }) : undefined,
                }))
              : crowd.seats
                  // client 2026-12-16 (one layout on every planet): your own mini stands at its fixed spot (`own`), not among the others
                  .filter((st) => st.person.rel !== "own")
                  .map((st) => acMemberOf(st.person, st.n))
          }
          own={acOwn}
          sky={
            pickerOn ? (
              <SkyPlanetSpot
                stage={acStage}
                place={planet}
                hidden={!!(pickerShow || opened || playing || profile || sky || cypher || planetShow || showtime || batiPlace)}
                onOpen={setPickerShow}
              />
            ) : null
          }
          onOpen={(id) => {
            if (acSample) return;
            // client 2026-12-16: a tap on any mini goes to that person's place — yours is your own place (the profile room)
            if (id === AC_OWN_ID) return openProfile(own.id);
            const st = crowd.seats.find((x) => String(x.n) === id);
            if (st) openPerson(st.person, st.n);
          }}
          className={`absolute inset-0 z-[7] ${opened || playing || profile || sky || cypher || planetShow || showtime ? "invisible" : ""}`}
          testId="ac-planet"
          life={motion.kind}
          // client 2026-12-11 (AC homes): the seat, the vehicle and your place float in the scene (the slot swap) — the
          // same three with the same taps, tour and long press as before (HomeObjects in its AC mode)
          things={(plan, W, H) =>
            measured ? (
              <HomeObjects
                planet={planet}
                W={W}
                H={H}
                me={me.chibi ?? me.dance ?? me.figure ?? null}
                hidden={!!(opened || playing || profile || sky || cypher || planetShow || showtime || batiPlace)}
                onAct={actObject}
                still={!!story || firstVisit}
                place={Object.fromEntries(plan.things.map((t) => [t.kind, thingBox(planet, t, W, H)]))}
                artOf={(k) => acThingArt(planet, k)}
                magic
                tourAsk={tourAsk}
              />
            ) : null
          }
        />
      )}
      {/* client 2026-12-16: the sky's planet opens the picker (the ring of nine places); 〔ここへ行く〕 warps */}
      {pickerOn && pickerShow && <PlanetPicker here={planet} open={ALL_OPEN} from={pickerShow} onGo={pickerGo} onClose={() => setPickerShow(null)} />}
      {pickerWarp && typeof document !== "undefined" && createPortal(<Warp dir="in" ms={650} from={pickerWarp.from} picture={planetPicture(pickerWarp.to)} glow={PICKER_INK[pickerWarp.to]} shape={pickerWarp.to === "moon" ? "disc" : STAGE[pickerWarp.to].shape} anchor={0.5} testId="picker-warp" />, document.body)}
      {/* client 2026-12-08 (ホームの設計): the seat, the vehicle and your place — the same three on every planet */}
      {measured && !acStage && (
        <HomeObjects
          planet={planet}
          W={stage?.W ?? size.W}
          H={size.H}
          me={me.chibi ?? me.dance ?? me.figure ?? null}
          light={objectLight(planet, band)}
          hidden={!!(opened || playing || profile || sky || cypher || planetShow || showtime || batiPlace)}
          // the story drives the three itself (its counts wait on its own commands): on screen, not pressed
          onAct={actObject}
          still={!!story || firstVisit}
          tourAsk={tourAsk}
        />
      )}
      {/* the figures in one layer (Saturn's depth stacking stays under the play view and the profile) */}
      <div className={s.crowd} data-motion={motion.kind} data-home-layer style={acStage ? { display: "none" } : undefined}>
        {/* Saturn: each kororin's shadow on the floor (under every kororin) */}
        {motion.kind === "floor" &&
          crowd.seats.map((st) => (
            <i
              key={`sh-${st.n}`}
              className={`${s.ksh}${dropOf(st.n)?.cls ?? ""}`}
              ref={(el) => {
                if (el) shadows.current.set(st.n, el);
                else shadows.current.delete(st.n);
              }}
              style={{
                visibility: opened?.seatN === st.n ? "hidden" : undefined,
                animationDelay: dropOf(st.n)?.delay,
              }}
            />
          ))}

        {crowd.seats.map((st) => {
          const b = mo.current.get(st.n);
          return (
            <div
              key={st.n}
              ref={(el) => {
                if (el) els.current.set(st.n, el);
                else els.current.delete(st.n);
              }}
              className={`${s.fig}${dropOf(st.n)?.cls ?? ""}`}
              data-leave={leaving.has(st.n) ? sailSide(b, size.W) : undefined}
              data-enter={entering.has(st.n) ? sailSide(b, size.W) : undefined}
              data-row={b?.row ?? motion.slotRow(st.slot)}
              data-flip={b?.flip ? "1" : "0"}
              data-motion={motion.kind}
              role="button"
              tabIndex={0}
              aria-label={st.person.name}
              style={{
                transform: b ? transformOf(b) : undefined,
                visibility: !b || opened?.seatN === st.n ? "hidden" : undefined,
                animationDelay: dropOf(st.n)?.delay,
              }}
              onKeyDown={(e) =>
                (e.key === "Enter" || e.key === " ") &&
                openPerson(st.person, st.n)
              }
              {...figureHandlers(st.n, st.person)}
            >
              {motion.kind === "sail" && <i className={s.wake} />}
              {hooks.personFigure?.(st.person, st.n, (mo.current.get(st.n)?.row ?? motion.slotRow(st.slot)) === 0) ?? (hooks.figure && (st.person.figure || cfg.standIn) ? (
                hooks.figure({
                  src: picOf(st.person),
                  i: st.n,
                  wings: st.person.figure ? st.person.wings : null,
                })
              ) : planet === "neptune" && picOf(st.person) ? (
                // client 2026-12-08 (クオリティの提案): Neptune's residents in see-through glass bubbles, not milky stickers
                <GlassBubble className={s.body} src={picOf(st.person) as string} />
              ) : (
                <img
                  className={s.body}
                  src={picOf(st.person)}
                  alt=""
                  draggable={false}
                />
              ))}
              {!hooks.personFigure && !st.person.figure && !cfg.standIn && st.person.face && (
                <img
                  className={s.face}
                  src={st.person.face}
                  alt=""
                  draggable={false}
                />
              )}
              {lead && st.person.id === lead && (
                <span className={s.lead} data-testid="lead-name">
                  {st.person.name}
                </span>
              )}
              {motion.kind === "floor" ? (
                <>
                  <Shades kind={shadesOf(st.n)} className={s.shades} />
                  {/* the name inside the ball under the face (none on your own) */}
                  {st.person.rel !== "own" && (
                    <span
                      className={s.bname}
                      style={{ "--bnf": `${nameFont(st.person.name)}px` } as CSSProperties}
                    >
                      {st.person.name}
                    </span>
                  )}
                </>
              ) : motion.kind === "sail" || motion.nameAt ? null : (
                (() => {
                  const nc = hooks.nameColour?.(st.person) ?? null;
                  return (
                    <span
                      className={nc ? `${s.nm} ${s.nmGlow}` : s.nm}
                      style={nc ? ({ "--nm-c": nc } as CSSProperties) : undefined}
                      data-testid={nc ? "home-name" : undefined}
                    >
                      {st.person.name}
                    </span>
                  );
                })()
              )}
            </div>
          );
        })}
        {/* client 2026-12-06 (Mercury's bigger boats): a nearer boat may cover a farther one's hull — never its name */}
        {motion.kind === "sail" &&
          crowd.seats.map((st) => {
            const b = mo.current.get(st.n);
            return (
              <div
                key={`nm-${st.n}`}
                ref={(el) => {
                  if (el) nameEls.current.set(st.n, el);
                  else nameEls.current.delete(st.n);
                }}
                className={`${s.fig} ${s.nmLayer}`}
                data-row={b?.row ?? motion.slotRow(st.slot)}
                data-motion={motion.kind}
                // client 2026-12-06: the tag sails in / away with its boat (same side, same timing) instead of vanishing
                data-leave={leaving.has(st.n) ? sailSide(b, size.W) : undefined}
                data-enter={entering.has(st.n) ? sailSide(b, size.W) : undefined}
                aria-hidden={hooks.nameTag ? undefined : true}
                style={{
                  transform: b ? transformOf(b) : undefined,
                  visibility: !b || opened?.seatN === st.n ? "hidden" : undefined,
                }}
              >
                <div className={s.nmRide}>
                  {hooks.nameTag ? (
                    <button
                      type="button"
                      className={`${s.nm} ${s.nmTag}`}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        hooks.nameTag?.onTap?.(st.person.id);
                        openProfile(st.person.id);
                      }}
                      aria-label={`${st.person.name}の島へ`}
                      data-testid="home-ship-name"
                    >
                      <span className={s.nmMark}>{hooks.nameTag.mark}</span>
                      {st.person.name}
                    </button>
                  ) : (
                    <span className={s.nm} data-testid="home-ship-name">
                      {st.person.name}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        {/* client 2026-12-06 (Mars rules on every planet): each name on its own top layer, readable at every size — a tap opens the profile */}
        {motion.nameAt &&
          crowd.seats.map((st) => {
            const b = mo.current.get(st.n);
            const na = b ? motion.nameAt!(b, size.W, size.H) : null;
            const nc = hooks.nameColour?.(st.person) ?? null;
            return (
              <div
                key={`nf-${st.n}`}
                ref={(el) => {
                  if (el) nameEls.current.set(st.n, el);
                  else nameEls.current.delete(st.n);
                }}
                className={s.nmFloat}
                data-row={b?.row ?? motion.slotRow(st.slot)}
                style={{
                  transform: na ? `translate3d(${na.x}px,${na.y}px,0)` : undefined,
                  visibility: opened?.seatN === st.n ? "hidden" : undefined,
                  ...(na ? { "--nm-f": `${na.font}px` } : {}),
                  ...(nc ? { "--nm-c": nc } : {}),
                } as CSSProperties}
              >
                <button
                  type="button"
                  className={nc ? `${s.nmPlate} ${s.nmPlateGlow}` : s.nmPlate}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    openProfile(st.person.id);
                  }}
                  aria-label={`${st.person.name}のプロフィール`}
                  data-testid={nc ? "home-name" : "home-name-plate"}
                >
                  <span className={s.nmText}>{st.person.name}</span>
                </button>
              </div>
            );
          })}
      </div>

      {!(playing && hooks.playStageFullscreen) && <TopBar planet={planet} onSwitch={pickerOn ? undefined : onSwitchPlanet} />}
      {/* M-R395: only ▶ can be pressed (a clear sheet over the rest; ▶ above it glows) */}
      {story?.playOnly && !playing && <div className={s.storyBlock} data-testid="story-block" onPointerDown={(e) => e.stopPropagation()} />}
      {/* client 2026-12-04 (M-R412): ▶ only on Saturn, Jupiter and Uranus (lib/planetTemplate/playShow.ts) */}
      {/* client 2026-12-08: ▶ stays for the story's steps (and to stop a play already going); the seat replaces it */}
      {hasPlayShow(planet) && (!!story?.playOnly || !!playing) && !(playing && hooks.playStageFullscreen) && (
      <button
        type="button"
        className={`${s.play} ${playing ? s.on : ""} ${story?.playOnly && !playing ? s.beckon : ""}`}
        onClick={() => setPlaying((v) => (v ? null : playOrder()))}
        aria-label={playing ? "止める" : "ぜんぶ見る"}
        data-testid="play"
      >
        <svg viewBox="0 0 24 24" aria-hidden>
          {playing ? (
            <rect x="6" y="6" width="12" height="12" rx="3" />
          ) : (
            <path d="M8.5 5.6c0-1.1 1.2-1.8 2.2-1.2l8.6 5.5c.9.6.9 1.9 0 2.5l-8.6 5.5c-1 .6-2.2-.1-2.2-1.2z" />
          )}
        </svg>
      </button>
      )}

      {/* client 2026-12-08 (ホームの設計): the pills are gone — the seat, the vehicle and your place are on the home itself */}
      {/* client 2026-12-08 (上空ジャンプ): the rides jump into this planet's sky and land on one of its places */}
      {/* client 2026-12-08 (クオリティの提案): the shows take this planet's colours (the cut-in band); the mode's title logo as it starts */}
      <ShowPlanetProvider planet={planet}>
      {showAuto && (cypher || planetShow || showtime) && <ModeTitle key={`${planet}-${showAuto}-${titleKey}`} planet={planet} mode={showAuto} />}
      <SkyJumpProvider planet={planet} source={hooks.skySource ?? null} me={me.figure ?? me.back ?? null}>
        {cypher && <CypherView people={cypher} auto={showAuto ?? undefined} onClose={() => (setCypher(null), setShowAuto(null))} />}
        {planetShow && hooks.show?.({ people: planetShow, own, onOpenPerson: openProfile, onClose: () => (setPlanetShow(null), setShowAuto(null)), auto: showAuto ?? undefined })}
        {showtime && <JupiterShow arts={showtime} pilot={me.chibi ?? me.dance ?? null} back={me.back ?? null} auto={showAuto ?? undefined} onClose={() => (setShowtime(null), setShowAuto(null))} />}
      </SkyJumpProvider>
      </ShowPlanetProvider>
      {/* client 2026-12-04 (M-R412): Uranus's ▶ is a goods show — one item at a time from the shelf; a tap opens it */}
      {playing && planet === "uranus" && (
        <GoodsShow
          items={goodsShowItems(playing)}
          onPick={({ person, work }) => {
            setPlaying(null);
            snd.current.cue(planet, "profileWork");
            setOpened({ person, work, seatN: null, from: null });
          }}
          onEnd={(finished) => {
            setPlaying(null);
            if (finished && cfg.play.doneLine) toast(cfg.play.doneLine);
          }}
          onProfile={({ person }) => {
            setPlaying(null);
            openProfile(person.id);
          }}
        />
      )}
      {/* client 2026-12-06 (step 3): Jupiter's ▶ — the art one after another over the whole screen (the shared ▶ show) */}
      {playing && planet === "jupiter" && (
        <PlayShow
          planet="jupiter"
          items={goodsShowItems(playing)}
          onEnd={(finished) => {
            setPlaying(null);
            if (finished && cfg.play.doneLine) toast(cfg.play.doneLine);
          }}
          onProfile={({ person }) => {
            setPlaying(null);
            openProfile(person.id);
          }}
        />
      )}
      {playing && planet !== "uranus" && planet !== "jupiter" && (
        <PlayView
          cfg={cfg}
          people={playing}
          back={me.back}
          dancer={dancerOf(cfg.play.danceAs, me, me.standIn === undefined ? SAMPLE_OWN_FIGURE(planet) : me.standIn)}
          opener={opener}
          figure={hooks.figure}
          stage={hooks.playStage}
          stageFullscreen={hooks.playStageFullscreen}
          heard={heard.current}
          lead={lead ?? undefined}
          onEnd={(finished) => {
            setPlaying(null);
            if (finished && cfg.play.doneLine) toast(cfg.play.doneLine);
          }}
          openProfile={openProfile}
        />
      )}
      {profile && hooks.profileRoom && (() => {
        const who = profilePeople.find((p) => p.id === profile) ?? profilePeople[0];
        return who
          ? hooks.profileRoom({ person: who, people: profilePeople, onPick: setProfile, onBack: closeProfile, heart: heart?.(who) ?? null, openShow: hooks.show && who.mine ? () => (closeProfile(), setPlanetShow(playOrder())) : undefined })
          : null;
      })()}
      {batiPlace && isPlacePlanet(planet) && (() => {
        const c = memberColourOfWork(batiPlace.works[0]);
        return (
          <Place
            planet={planet}
            work={null}
            maker={batiPlace.name}
            more={batiPlace.works}
            trip={false}
            accent={c ? marsColourHex(c) : null}
            onBack={() => setBatiPlace(null)}
          />
        );
      })()}
      {profile && !hooks.profileRoom && (
        <Profile
          planet={planet}
          people={profilePeople}
          current={profile}
          onPick={setProfile}
          onBack={closeProfile}
          middle={hooks.profileMiddle}
          full={hooks.profileFull}
          openedId={opened && opened.seatN == null ? opened.work.id : null}
          heart={heart}
          onOpen={(p, w) => {
            const person = people.find((x) => x.id === p.id) ?? {
              id: p.id,
              name: p.name,
              rel: "own" as const,
              figure: p.figure,
              sprite: "",
              face: null,
              works: p.works,
            };
            snd.current.cue(planet, "profileWork");
            tapVoice(planet, w, planet === "pluto" ? storedBookSpeed() : 1);
            setOpened({ person, work: w, seatN: null, from: null });
          }}
        />
      )}
      {/* a work opened from the profile shows over it; closed, the profile is still there */}
      {/* a work opened from the profile shows over it; closed, the profile is still there. 〔Bluenaにしまう〕 of a cast work
          goes into the opener's own button column (OpenerKeep), never floating over 〔とじる〕 (stage 1, C2) */}
      {opened && (
        <OpenerKeepProvider value={keep}>
        <div className={profile ? s.over : undefined}>
          {opener({
            person: opened.person,
            work: opened.work,
            where: profile ? "profile" : "home",
            from: opened.from,
            figure: picOf(opened.person),
            close: closeWork,
            openProfile,
            people,
          })}
        </div>
        {keep && !keepClaimed && (
          <div className={s.castStar}>
            <OpenerKeep standalone />
          </div>
        )}
        </OpenerKeepProvider>
      )}
      {sky && hooks.sky?.({ close: () => setSky(false), toast, onLand: (key) => onEventRef.current?.("land", key) })}
      {hooks.overlay}
      {batiOn && <BatiButton planet={planet} />}
      {toastText && (
        <div key={toastText.n} className={s.toast} role="status">
          {toastText.t}
        </div>
      )}
    </div>
    </BrushUi>
  );
}

/**
 * step 4 (時間帯): the picture the home showed before its band turned, kept for a moment so the new one fades in under it
 * (null: nothing to fade)
 */
function useFadeFrom(art: string): string | null {
  const last = useRef(art);
  const [from, setFrom] = useState<string | null>(null);
  useEffect(() => {
    if (last.current === art) return;
    setFrom(last.current);
    last.current = art;
    const id = setTimeout(() => setFrom(null), 1600);
    return () => clearTimeout(id);
  }, [art]);
  return from;
}
