'use client';

import { L2Step } from '@/components/lap2/L2Step';
import { BatiChat } from './BatiChat';
import { MikieDrillMv } from '@/components/lap2/MikieDrillMv';
import { loadMvSong, MvPlayer } from '@/components/story/MvPlayer';
import { FastForward } from '@/components/story/FastForward';
import { HalfGameCraft } from '@/components/half/HalfGameCraft';
import { MVS, mvImage, type MvId } from '@/lib/onboarding/mv';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hasMotion, isCutStill, MONBAN_HEARD_STILLS, motionUrl, OBOLON_HEARD_STILLS, spriteUrl, STILL_MOUTH, stillMouthUrl, stillShows, stillUrl, type MotionId } from '@/lib/onboarding/media';
import { viewsOf } from '@/lib/story/views';
import { Bgm } from '@/lib/onboarding/bgm';
import { MIC_BUSY_EVENT } from '@/lib/onboarding/audio';
import { DualVideo, LOOP_XFADE, type LoopMode } from '@/lib/onboarding/dualVideo';
import { HALF_MAGIC_JA, HALF_MAGICS, hasKanji, nameCharsOk, nameWithReadingOk, neoForm, talkPlain } from '@obolo/shared';
import { eggSvg } from '@/lib/look';
import { EggStep, HatchStep, type HatchResult } from './BatiSteps';
import { Bati2Birth } from '@/components/half/Bati2Birth';
import { EclipsePay, type OrderApi } from './EclipsePay';
import { LookMaker, type LookApi } from './LookMaker';
import { LookStepsPanel } from '@/components/look/LookSteps';
import { LookGacha } from '@/components/look/LookGacha';
import { PlanetHome } from '@/components/planetHome/PlanetHome';
import { StoryNewHome, storyOwnWork } from './StoryNewHome';
import { StorySaturnHome } from './StorySaturnHome';
import { Warp } from '@/components/player/stage';
import { goldenAt, goldenHalfAt, homeStageAt, layerAt, moonGemAt, silverBookAt } from '@/lib/onboarding/storyLayers';
import { PLANET_HOMES_ENV, planetHomeIsNew } from '@/lib/planetHomes';
import { getApi } from '@/lib/api';
import { neoRecord, takoyakiRecord, TAKOYAKI_BACKDROP } from '@/lib/planetHome/storyHomes';
import { KORORIN_PICS, kororinPicId } from '@obolo/shared';
import { KororinPic } from '@/components/planetHome/KororinFace';
import { DachiVoiceStep } from './DachiVoiceStep';
import { EggVoiceStep } from './EggVoiceStep';
import { isDemoMode } from '@/lib/onboarding/demoMode';
import { BatiCardStep } from '@/components/bati/BatiCard';
import { keepWordSpell } from '@/lib/spellKeep';
import { GoldenPage, SilverPages, SPELLBOOK_INTRO_MS, SpellBookIntro, SpellBookStep, type SpellBookIntroPhase } from '@/components/bati/SpellBook';
import { MoonPhaseGem } from '@/components/half/MoonPhaseGem';
import { BatiRoleStep, NewBatiStep } from '@/components/bati/NewBatiSteps';
import { batiLine, batiLineVaried } from '@/lib/onboarding/batiLine';
import { eggOf } from '@/lib/onboarding/egg';
import type { BatiEggKind } from '@obolo/shared';
import { SEND_SCOPE_FLAGS, sendScopeOf, type WorkScope } from '@obolo/shared';
import { DACHI_CHAT_OPEN } from '@/lib/onboarding/dachiChat';
import { INVITER_NOTE } from '@/lib/onboarding/inviterNote';
import { introduceOboloCard } from '@/lib/oboloCard/unlock';
import { OboloCardMini } from '@/components/dachi/OboloCardMini';
import { BowlKororin, type BowlMakingProps, type BowlSay } from './BowlKororin';
import { StoryBatiChat } from './StoryBatiChat';
import { NewPlanetCountdown } from './NewPlanetClock';
import { JOURNEY_WAIT_MS, WAIT_FROM_KEY } from '@obolo/shared';
import { Shell as AtelierShell } from '@/components/atelier/Shell';
import type { StoryMode as AtelierStory } from '@/components/atelier/story';
import type { Work as AtelierWork } from '@/components/atelier/work';
import { fly as flyWork } from '@/components/atelier/makers';
import { atelierReport, FEAT_READY_KEY, FEAT_SONG_KEY, readyOf, type ReportKind } from '@/lib/onboarding/atelierReport';
import { ART_TITLE_KEY, keepPlan, LYRICS_KEY, MOVIE_STORY_KEY, readPlan } from '@/lib/onboarding/movieStory';
import { MovieStoryStep } from '@/components/onboarding/MovieStoryStep';
import { FLY_WHATS, flyStoryFirst, type FlyWhat } from '@/lib/onboarding/storyFlight';
import { NeoChooser } from './NeoChooser';
import type { LessonApi } from '@/lib/onboarding/lessonApi';
import { madeFrom } from '@/lib/onboarding/made';
import { Camera, Cast, CutIn, Motes, OFFSTAGE, Smoke, Spark, speakerSprite, StillMouth } from '@/components/story/Stage';
import { ForegroundView, ShotView } from '@/components/story/Shot';
import { ANSWER_MOON, ANSWER_MOON_PLATE, FOREGROUNDS, ME_LAYER, SHOTS, type Shot } from '@/lib/onboarding/shots';
import { answerStage, isVoiceAnswer } from '@/lib/onboarding/answerStage';
import { exprFor, reactFor } from '@/lib/story/expression';
import { DialogueWindow, IconButton, MixerPanel, Telop } from '@/components/story/parts';
import { filmWatched, markFilmWatched } from '@/lib/story/films';
import { fastTap, swallowClick } from '@/lib/story/fastTap';
import { hasNames, LineVoice, loadMix, saveMix, setBati2Voice, setSceneBatiVoiceEgg, VOICE_DIP, type Mix } from '@/lib/story/lineVoice';
import { useNameVoices } from '@/lib/story/useNameVoices';
import { nameLineAfter, nameVoiceNow } from '@/lib/story/nameVoiceNow';
import { voiceKey } from '@/lib/story/voice';
import { FilmReel } from './FilmReel';
import { SaturnLesson } from '@/components/saturn/SaturnLesson';
import { SealGate, sealGateSeen } from './SealGate';
import { SignalStart } from './SignalStart';
import { VenusLesson } from '@/components/venus/VenusLesson';
import { tapAction, TAP_FADE } from '@/lib/onboarding/tap';
import { bgmAt, branchTarget, DAY_TITLE, fill, inviterIsMikie, inviterShown, labelIndex, mediaAt, sayText, speakerName, type PictureFx, type Speaker, type Step, type StoryVars, type TimedCaption } from '@/lib/onboarding/script';
import { ChatLog, MessageBar, ReplyChips, SysLine, type Avatar, type ChatEntry, type ChatReveal } from '@/components/story/Chat';
import { linesOf, stageOf } from '@/lib/onboarding/stage';
import { plateFor, plateUrl, STILL_CLEAN } from '@/lib/onboarding/plates';
import { acBackdrop } from '@/lib/story/acBackdrops';
import { AcPlate } from '@/components/story/AcPlate';
import { planetOf } from '@/lib/story/ambient';
import { lineKind } from '@/lib/talk/direction';
import { SubtitleScrim, SUBTITLE_CSS, TypedSubtitle } from '@/components/story/Subtitle';
import { TONES } from '@/lib/talk/looks';
import { TalkScene } from '@/components/talk/TalkScene';
import { StoryManaTable } from '@/components/onboarding/StoryManaTable';
import { defaultSprite, speakerOfSprite, stillShowsAny, storyItems, storyPeople, storySelfLook, storyTone, talkId } from '@/components/story/StoryTalk';
import { StoryFilm, type FilmShot } from '@/components/story/StoryFilm';
import { jointSpeakers as filmJoint } from '@/lib/story/parse';
import { VoiceChoice } from './VoiceChoice';
import { Invitation } from '@/components/story/Invitation';
import { preloadTicketArt, TicketArt } from '@/components/story/Ticket';
import { refreshPlanetLevels, setStoryMuted } from '@/lib/planetTemplate/sfx';
import {
  AgeInput,
  BluenaScreen,
  BookButton,
  DAY1_SEALS,
  FxLayer,
  PauseScreen,
  fadeLongSfx,
  playSfx,
  prefetchSfx,
  RiddleBook,
  RiddleCards,
  SEALS,
  type StampId,
  TicketCard,
  unlockSfx,
  MicAllowed,
} from './StoryExtras';
import { ownBack } from '@/lib/talk/ownBack';
import { RenseiCircle } from '@/components/spell/RenseiCircle';
import { HalfMake } from '@/components/half/HalfMake';
import { HalfSound } from '@/components/half/HalfSound';

/**
 * Full-screen story player used by the invite-only onboarding.
 *  - Motion videos cannot be skipped (no controls, taps ignored while they play).
 *  - Dialogue stops at each line; a tap reveals the full line, the next tap continues.
 *  - Two stacked <video> elements are used as a double buffer (DualVideo): no black flashes between
 *    motions or at loop seams, and no stale frame. Both are unlocked by the first tap (iOS).
 *  - Progress is saved after every step so a reload resumes where the visitor was.
 */
/** day 1 opens with the seal gate (sound / voice / birth year) — once with the opening film, which the client took out (2026-11-28) */
const opensWithSeal = (steps: Step[]) => steps[0]?.t === 'scene' && steps[0].id === 'D01-S000';

export interface StoryProgress {
  i: number;
  name: string;
  answers: Record<string, string>;
}

interface Props {
  steps: Step[];
  vars: StoryVars;
  initial: StoryProgress | null;
  onProgress: (p: StoryProgress) => void;
  /** Called by the name step (M-R350: with its katakana reading when the name has kanji). Resolve to continue, reject with a message to stay. */
  onName: (name: string, reading?: string) => Promise<void>;
  /** Called by the 'neo' step with the chosen OBOLO NEO form id. */
  onNeo?: (id: string) => Promise<void>;
  /** Day 3 'look' step: generate and choose the OBOLO NEO look. */
  lookApi?: LookApi;
  /** Day 3 'egg' step. Resolves with the food's name as it is kept (M-R334: the name only, not the sentence as said). */
  onEgg?: (food: string, egg: BatiEggKind) => Promise<string | void>;
  /** 'evolve' step decided ({bati}'s look / one's own): the account changed — the caller reads it again */
  onLookFixed?: (who: 'bati' | 'self') => void;
  /** Day 2 'hatch' step: resolves with the Bati picture, or (client 2026-12-01, the food gacha) the four forms to pick from. */
  onHatch?: () => Promise<HatchResult>;
  /** Day 4 'batiname' step. */
  onBatiName?: (name: string) => Promise<void>;
  /** The Eclipse day's 'order' step: the payment. `ordered` = already paid. */
  orderApi?: OrderApi;
  ordered?: boolean;
  /** Day 2 'neoname' step: the NEO name (becomes the display name). */
  onNeoName?: (name: string) => Promise<void>;
  /** Riddle-book seals already known / solved on earlier days (this day's steps add to them). */
  seals?: { known: number[]; solved: number[] };
  /** The planet lessons' server calls (stickers, lyrics, songs, MVs). */
  lessonApi?: LessonApi;
  /** The ticket's stamps from earlier days. */
  stamps?: StampId[];
  /** 'pause' step: the day stops here (progress already points at the question to come back to). */
  onPause?: () => void;
  onEnd: (answers: Record<string, string>) => void;
  /** a `scene` step was passed (the review screen shows the script's scene id) */
  onScene?: (id: string) => void;
  /** answers typed, no mic: day 1 only now (M-R41; client 2026-10-29: from the Moon on, the mic comes first) */
  textOnly?: boolean;
  /** straight on from a tap that already woke the sound (the second journey's next chapter): no start screen */
  autoStart?: boolean;
  /**
   * day 3 on (client 2026-11-29, M-R362): no eclipse start screen (SignalStart is for days 1 and 2) — only a plain tap to
   * begin, kept because the browser lets the day's music and voices out only inside a tap
   */
  plainStart?: boolean;
  /** the check page's gate=1: the seal (E-0) every time, whatever this browser saw before */
  showGate?: boolean;
  /** the check page: every film plays each time (story chat 2026-10-29: the launch "disappeared" on a replay) */
  replayFilms?: boolean;
  /** the review page (not real=1): the atelier steps make stand-in works in this browser (makers.ts makeTest) */
  atelierTest?: boolean;
}

const SERIF = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';

// --- the story as a chat (client decision 2026-10-19) ---
/** a line of the scene's thread, as written (names are filled in when shown) */
type ChatRaw = { id: string; kind: 'them'; who: Speaker; text: string } | { id: string; kind: 'me'; text: string; action?: boolean } | { id: string; kind: 'sys'; text: string };
/** each speaker's face in the thread */
/** the day's fly-or-keep choices (days 3–7): made on the atelier's cards (〔星へ飛ばす〕 / 〔今は飛ばさない〕) */
/** seconds a background motion dissolves into the next (bgvideo, its `then` chain): client 2026-11-28 */
const BG_DISSOLVE = 0.8;
// M-R352: the day's send — 〔〇〇に飛ばす〕〔ダチに飛ばす〕〔マイ〇〇に飛ばす〕 on the made work's card (its options: planet, dachi, mine)
const FLY_CHOICES = new Set(Object.values(SEND_SCOPE_FLAGS).map((f) => f.key));
const SCOPE_INDEX: Record<WorkScope, number> = { planet: 0, dachi: 1, mine: 2 };

const AVATARS: Partial<Record<Speaker, Avatar>> = {
  MONBAN: { src: '/story/avatars/monban.webp', dark: true },
  OBOLON: { src: '/story/avatars/obolon.webp?v=2', dark: true },
  KIMORIN: { src: '/story/avatars/kimorin.webp' },
  たこ焼きブラザー: { src: '/story/avatars/brother.webp' },
  たこ焼きシスター: { src: '/story/avatars/sister.webp' },
  うんちピンポンくん: { src: '/story/avatars/pinpon.webp' },
  大根カイザー: { src: '/onboarding/kaiser-face.webp' },
  フリージー: { src: '/onboarding/freezy-face.webp' },
  ヒポキン: { src: '/onboarding/hipokin-face.webp' },
  ロングG: { src: '/onboarding/longg-face.webp' },
  ハットG: { src: '/onboarding/hatg-face.webp' },
  ボスG: { src: '/onboarding/bossg-face.webp' },
};
/** a step that goes into the thread when it is reached */
function chatLine(s: Step, id: string): ChatRaw | null {
  if (s.t === 'say') return { id, kind: 'them', who: s.who, text: s.text };
  if (s.t === 'caption' && !DAY_TITLE.test(s.text) && !s.when) return { id, kind: 'sys', text: s.text };
  if (s.t === 'notice') return { id, kind: 'sys', text: s.text };
  if (s.t === 'arrive') return { id, kind: 'sys', text: s.caption };
  return null;
}
/** room the replies / message bar take at the bottom (px) */
/**
 * How tall the reply chips stand at a phone's width (ReplyChips: 14.5 px type, 16 px padding each side, 8 px gaps,
 * wrapping to the right): the rows they take, so the words above (a subtitle, the question) stay clear of them — two
 * long answers take two rows (review of M-R251, D05-S006: the subtitle sat under the chips)
 */
function chipsHeight(labels: string[], width = 362): number {
  let rows = 1;
  let x = 0;
  for (const l of labels) {
    const w = Math.min(width, [...l].length * 15 + 34);
    if (x > 0 && x + 8 + w > width) {
      rows++;
      x = w;
    } else x += (x > 0 ? 8 : 0) + w;
  }
  return 34 + rows * 44 + (rows - 1) * 8;
}
function chatBottom(s: Step | undefined): number {
  if (!s) return 28;
  if (s.t === 'action') return chipsHeight([`✦${s.label}`]);
  // the voice answer (a big 〔🎙〕) needs the room under the question (QA 6 R2); with the mic in its fixed bar, the heard
  // words (two lines) and their 〔けす〕 have a place of their own kept between the question and the mic (client playtest
  // 2026-11-29)
  if (s.t === 'choice' && s.voice) return 310;
  if (s.t === 'choice') return Math.max(s.options.length > 2 ? 128 : 78, chipsHeight(s.options.map((o) => o.label)));
  if (s.t === 'name' || s.t === 'batiname' || s.t === 'neoname') return 112;
  if (s.t === 'eggvoice') return 290;
  return 30;
}

/** the scene a step belongs to (the last scene step at or before it; before any, the first one) */
function sceneIdAt(steps: Step[], at: number): string | null {
  for (let k = Math.min(at, steps.length - 1); k >= 0; k--) {
    const x = steps[k];
    if (x?.t === 'scene') return x.id;
  }
  const first = steps.find((x) => x.t === 'scene');
  return first?.t === 'scene' ? first.id : null;
}

// (client playtest 2026-11-30: the member's own figure no longer slides up from the bottom when they answer or speak —
// it looked cheap, and it showed an earlier run's look on day 1. components/NeoSpeaking.tsx and its neoSays() are gone)

/**
 * The motions that show a speaker themselves — MONBAN standing at the gate in the film (client 2026-11-27: his cut-out
 * laid over that very film looked cheap). While one of them plays, the cinema brings no cut-out for their lines: the
 * film is the close-up, and where `focus` is set the camera pushes in on it for as long as they speak (as on day 1).
 * Motion 11 (the gate opens, MONBAN steps aside) has no push: the gate is what is watched.
 */
const MOTION_CAST: Record<string, { who: string; focus?: string }> = {
  '9-l': { who: 'MONBAN', focus: '50% 30%' },
  '11': { who: 'MONBAN' },
  '28-l': { who: 'MONBAN', focus: '50% 30%' },
};

/** day 2's stills with KIMORIN drawn in, and the look he has in them */
const STILL_LOOK: Record<string, string> = {
  's/d2-gate-two-inside': 'kimorin-i',
  's/d2-hall-kimorin': 'kimorin-i',
  's/d2-hall-kimorin-squint': 'kimorin-i',
  's/d2-hall-dark-kimorin': 'kimorin-i',
  's/d2-hall-kimorin-up': 'kimorin-iu',
  's/d2-hall-sky-monban': 'kimorin-iu',
  's/d2-moon-kimorin': 'kimorin-iu',
  's/d2-moon-kimorin-squint': 'kimorin-iu',
  's/d2-moon-kimorin-half': 'kimorin-iu',
  // back from the dragon (M-R350): the red robe and the round sunglasses for the rest of day 2
  's/d2-kimorin-after': 'kimorin-sun',
  // painted 2026-11-30 (design/playtest-art-queue.json): the gate with the goggles down, then up from 「実は、私の母が…」
  's/rv-kimorin': 'kimorin-i',
  's/d2-gate-kimorin-face-goggles-up': 'kimorin-iu',
  's/tk-kimorin': 'kimorin-iu',
  's/tk-kimorin-shock': 'kimorin-iu',
  's/tk-kimorin-cough': 'kimorin-iu',
  's/tk-kimorin-sky': 'kimorin-iu',
  's/d2-hall-run-goggles-up': 'kimorin-iu',
  's/bw-kimorin': 'kimorin-iu',
  // …and the robe without the wing
  's/d2-kimorin-after-nowing': 'kimorin-sun',
  's/bw-kimorin-robe': 'kimorin-sun',
  's/kimorin-holds-pinpon': 'kimorin-sun',
  's/d2-moon-bed-nowing': 'kimorin-sun',
};

/** the film's background (client 2026-12-11): soft focus, a little dim — the scene still reads behind the speaker */
const FILM_BACK = 'blur(5px) brightness(0.82) saturate(1.05)';
/** behind a per-speaker plate or a clean still (painted to sit behind a medium shot): only a breath of softness */
const FILM_BACK_SOFT = 'blur(1.5px) brightness(0.92)';
/** stills whose people stand low in the picture (the Sun's two small backs): kept above the line box on a phone held sideways */
const STILL_LOW = new Set(['s/sun-gold6-tree-two-1', 's/sun-gold6-tree-two-2', 's/sun-gold6-eclipse-two-2']);

export function StoryPlayer({ steps, vars, initial, onProgress, onName, onNeo, lookApi, onEgg, onLookFixed, onHatch, onBatiName, orderApi, ordered, onNeoName, lessonApi, seals, stamps, onPause, onEnd, onScene, textOnly = false, autoStart = false, plainStart = false, showGate = false, replayFilms = false, atelierTest = false }: Props) {
  const seenFilm = (id: string) => !replayFilms && filmWatched(id);
  const videoA = useRef<HTMLVideoElement>(null);
  const videoB = useRef<HTMLVideoElement>(null);
  const dual = useRef<DualVideo | null>(null);
  const [started, setStarted] = useState(false);
  const [i, setIState] = useState(initial?.i ?? 0);
  const iRef = useRef(i);
  const [name, setName] = useState(initial?.name ?? '');
  const [answers, setAnswers] = useState<Record<string, string>>(initial?.answers ?? {});
  const stateRef = useRef({ name, answers });
  stateRef.current = { name, answers };

  const [backdrop, setBackdrop] = useState<string | null>(null);
  /** False until the first motion frame is on screen: the start light stays up instead of black. */
  const [ready, setReady] = useState(false);
  /** 'black' step: the screen stays black until the next motion has a frame on screen. */
  const [blackout, setBlackout] = useState(false);
  /** the black is up now (read by the steps, which run outside a render) */
  const blackRef = useRef(false);
  blackRef.current = blackout;
  /** Character image standing in front of the motion ('sprite' steps). */
  const [sprite, setSprite] = useState<string | string[] | null>(null);
  // client 2026-12-02: a pair kept side by side while one of them speaks (the sprite step's `together`)
  const [together, setTogether] = useState(false);
  /** Still background image ('still' steps), removed once the next motion is on screen. */
  const [blackFade, setBlackFade] = useState(0);
  const [still, setStillState] = useState<string | null>(null);
  // the still on screen, known at once (several steps run before the next render: QA 10 R28)
  const stillRef = useRef<string | null>(null);
  // how each still came in: a fade-up, or a cross-fade over the one before (kept for as long as it shows: R27)
  const [stillAnim, setStillAnim] = useState('fadeUp 0.6s ease-out');
  // the still drawn on screen now (stillRef runs ahead while the next one loads)
  const shownStill = useRef<string | null>(null);
  // stills come in their order, each once it is decoded (QA 12: a slow one was skipped); a direct set starts a new line
  const stillGen = useRef(0);
  const stillLine = useRef<Promise<void>>(Promise.resolve());
  // the decoded pictures, kept (the loaded Image objects stay alive so the browser keeps them ready)
  const stillCache = useRef(new Map<string, { img: HTMLImageElement; ready: Promise<void> }>());
  const loadStill = (img: string) => {
    let c = stillCache.current.get(img);
    if (!c) {
      const el = new Image();
      el.src = stillUrl(img);
      c = { img: el, ready: (el.decode ? el.decode() : Promise.resolve()).catch(() => undefined) };
      stillCache.current.set(img, c);
      if (stillCache.current.size > 24) stillCache.current.delete(stillCache.current.keys().next().value!);
    }
    return c.ready;
  };
  const setStill = (img: string | null) => {
    stillGen.current++;
    stillLine.current = Promise.resolve();
    stillRef.current = img;
    shownStill.current = img;
    setStillState(img);
  };
  /**
   * A still from a still always cross-fades over the one before (0.5 s unless the step says): cutting showed the motion
   * frame or black underneath for a moment (QA 11 R32). It starts once the new picture is decoded, the one before staying
   * until then (R33). From a motion or black (no still before) it fades up as before.
   */
  const fromLesson = useRef(false);
  const showStill = (img: string, fade?: number, onPlaced?: () => void) => {
    const gen = stillGen.current;
    stillRef.current = img;
    const ready = loadStill(img);
    const go = () => {
      if (gen !== stillGen.current) return;
      const prev = shownStill.current;
      clearTimeout(underTimer.current);
      if (prev && prev !== img) {
        const f = fade ?? 0.5;
        setUnder({ image: prev, fade: f });
        setStillAnim(`stillIn ${f}s linear both`);
        underTimer.current = setTimeout(() => setUnder(null), f * 1000 + 100);
      } else {
        setUnder(null);
        if (prev !== img) setStillAnim('fadeUp 0.6s ease-out');
      }
      shownStill.current = img;
      setStillState(img);
      // back from a lesson: the black lifts (0.7 s) only once this picture is in place (QA 13 R38)
      if (fromLesson.current) {
        fromLesson.current = false;
        setTimeout(() => setBlackout(false), 60);
      }
      onPlaced?.();
    };
    stillLine.current = stillLine.current.then(() => ready).then(go);
  };
  // a cross-fade between two stills: the one before stays underneath (the same <img>) while the new one fades in
  const [under, setUnder] = useState<{ image: string; fade: number } | null>(null);
  /** the shot each picture is moved with (lib/onboarding/shots.ts; client 2026-11-28): set by its still step, so a cut
   * that waits for its picture to decode keeps its shot, and a still step on the same picture reframes at once */
  const [stillShots, setStillShots] = useState<Record<string, string>>({});
  const acWho = useRef<{ still: string | null; who: string | null }>({ still: null, who: null });
  /** a foreground over the background motion ('fore' steps, lib/onboarding/shots.ts FOREGROUNDS) */
  const [fore, setFore] = useState<string | null>(null);
  const shotSpec = (img: string | null | undefined): Shot | null => (img && stillShots[img] ? SHOTS[stillShots[img]] ?? null : null);
  const underTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const clearStillOnShow = useRef(false);
  // a still dissolving away over the motion that replaces it (a 'bgvideo' step's `dissolve`, client 2026-12-01)
  const stillDissolve = useRef(0);
  const [stillOut, setStillOut] = useState<{ image: string; sec: number; key: number } | null>(null);
  const [placeholder, setPlaceholder] = useState<MotionId | null>(null);
  /** 'whiteout' step: the screen fades to white; the next scene fades in from it. */
  const [white, setWhite] = useState(false);
  const runRef = useRef<(from: number) => void>(() => {});
  const varsRef = useRef(vars);
  const onSceneRef = useRef(onScene);
  onSceneRef.current = onScene;
  varsRef.current = vars;
  const [blocked, setBlocked] = useState(false);
  // M-R350: the short 間 after the name is given, while OBOLON's voice of the next line is made (up to 5 s)
  const [nameWait, setNameWait] = useState(false);
  const [muted, setMuted] = useState(false);
  const placeholderTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Motions still to play behind the dialogue after the current background motion (bgvideo.then). */
  const bgQueue = useRef<MotionId[]>([]);
  /** the speed of the background motion chain playing now (bgvideo.rate) */
  const bgRate = useRef(1);
  /** the background motion chain has played to its end (a line with `afterVideo` goes on then) */
  const [bgDone, setBgDone] = useState(false);
  const bgDoneRef = useRef(false);
  bgDoneRef.current = bgDone;
  /** Timed captions of the motion that is starting (shown once its first frame is on screen). */
  const pendingCaptions = useRef<TimedCaption[]>([]);
  const captionTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const pendingBgm = useRef<{ track: string; at: number } | null>(null);
  const bgmLater = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(bgmLater.current), []);
  const cueDue = useRef<string | null>(null);
  const [overlayCaption, setOverlayCaption] = useState<string | null>(null);
  // the scene's thread (cleared when the scene changes: a motion, an arrival, black)
  const [log, setLog] = useState<ChatRaw[]>([]);
  // each new thread (a scene change) gets new ids in the talk, so a line said again later is said, not skipped
  const [logGen, setLogGen] = useState(0);
  const clearLog = useCallback(() => {
    setLog([]);
    setLogGen((g) => g + 1);
  }, []);
  const addLine = useCallback((e: ChatRaw | null) => {
    // the same line said again later (a choice that comes round again: 受け取らない → the ticket once more) gets its own key
    if (e) setLog((l) => (l[l.length - 1]?.id.split('~')[0] === e.id ? l : [...l, l.some((x) => x.id === e.id) ? { ...e, id: `${e.id}~${l.length}` } : e]));
  }, []);
  const reveal = useRef<ChatReveal>({ done: true, finish: () => {} });
  // the thread fading out has no say in what a tap finishes (QA 13 R35)
  const leavingReveal = useRef<ChatReveal>({ done: true, finish: () => {} });
  // the thread as it was shown last, and whether it is fading out (QA 12 R35)
  const lastChat = useRef<{ entries: ChatEntry[]; bottom: number }>({ entries: [], bottom: 0 });
  const [chatLeaving, setChatLeaving] = useState(false);
  const chatWas = useRef(false);
  /** Day 1's invitation card is on screen (leaving: its words lift away as the next motion starts under it) */
  /** the space ticket picture as the scene (a `ticket` step with no stamp or flip): stays until the next scene */
  const [ticketArt, setTicketArt] = useState<{ dest?: string; leaving?: boolean } | null>(null);
  /** a motion that starts from the ticket picture (the paper airplane): the words lift off and the ticket hands over to it */
  const leaveTicket = useCallback(() => {
    setTicketArt((t) => (t && !t.leaving ? { ...t, leaving: true } : t));
    setTimeout(() => setTicketArt((t) => (t?.leaving ? null : t)), 1300);
  }, []);
  const [invite, setInviteState] = useState(false);
  const [inviteLeaving, setInviteLeaving] = useState(false);
  const inviteOn = useRef(false);
  const setInvite = useCallback((on: boolean) => {
    inviteOn.current = on;
    setInviteState(on);
    if (on) setInviteLeaving(false);
  }, []);
  const leaveInvite = useCallback(() => {
    if (!inviteOn.current) return;
    inviteOn.current = false;
    setInviteLeaving(true);
    setTimeout(() => {
      if (inviteOn.current) return;
      setInviteState(false);
      setInviteLeaving(false);
    }, 1500);
  }, []);
  const clearCaptions = useCallback(() => {
    captionTimers.current.forEach(clearTimeout);
    captionTimers.current = [];
    // a motion left before its music cue: the music still changes
    if (cueDue.current) bgm.current?.set(cueDue.current);
    cueDue.current = null;
    setOverlayCaption(null);
  }, []);
  const bgm = useRef<Bgm | null>(null);
  bgm.current ??= new Bgm();
  /**
   * The MV of an `mv` step (M-R358): over everything until its hold cut, then behind the lines while its song plays out;
   * gone with the next picture step. `silent`: reopened after the MV, only its last picture.
   */
  const [mvShow, setMvShow] = useState<{ id: MvId; key: number; silent?: boolean } | null>(null);
  const mvOn = useRef(false);
  /** the MV's song has ended (or none is playing): an `mvend` step goes straight on */
  const mvEnded = useRef(true);
  /** Picture effect ('fx' steps) and Bluena's square screen ('screen' steps). */
  const [fx, setFx] = useState<PictureFx | null>(null);
  /** D04-S007 (M-R366): the countdown to the new planet — in the middle as it comes, then at the top right for the day */
  const [countdown, setCountdown] = useState<{ target: number; text: string; corner: boolean } | null>(null);
  const [screen, setScreen] = useState(false);
  // M-R352: the planet on the workshop's wall (the screen's picture; none: MONBAN)
  const [screenImage, setScreenImage] = useState<string | undefined>(undefined);
  const [bookOpen, setBookOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const mutedRef = useRef(false);
  // the stage (production UI 3–5): camera, expressions, cut-ins, smoke, motes, voices, the mixer
  const [cam, setCam] = useState<{ move: 'in' | 'out' | 'shake'; focus?: string } | null>(null);
  const [expressions, setExpressions] = useState<Record<string, string>>({});
  const [cutin, setCutin] = useState<string | null>(null);
  const [spark, setSpark] = useState<string | null>(null);
  /** M-R389: the スペルブック's first appearance (day 4), open under the lines from 'appear' to 'close' */
  const [bookIntro, setBookIntro] = useState<SpellBookIntroPhase | null>(null);
  const [bookGiver, setBookGiver] = useState<'obolon' | null>(null);
  const [smoke, setSmoke] = useState(0);
  const [motes, setMotes] = useState(0);
  const [talking, setTalking] = useState(false);
  /** seconds of the 'vanish' step running (0 = none) */
  const [vanish, setVanish] = useState(0);
  const [mix, setMix] = useState<Mix>(() => (typeof window === 'undefined' ? { bgm: 0.8, se: 0.8, voice: 1 } : loadMix()));
  const mixRef = useRef(mix);
  mixRef.current = mix;
  const [mixerOpen, setMixerOpen] = useState(false);
  /** the line's voice is on its way: a tap waits for it as for the voice itself */
  const [voiceLoading, setVoiceLoading] = useState(false);
  // read by timers (a line that goes on by itself after the background motion)
  const talkingRef = useRef(false);
  talkingRef.current = talking;
  const voiceLoadingRef = useRef(false);
  voiceLoadingRef.current = voiceLoading;
  const voice = useRef<LineVoice | null>(null);
  if (typeof window !== 'undefined') voice.current ??= new LineVoice();

  // M-R342: {bati} speaks in its egg's voice — the egg just chosen here (day 2 / SYS-S003: f_egg) before the account has it
  const pickedEgg = answers.f_egg;
  useEffect(() => {
    setSceneBatiVoiceEgg(pickedEgg);
    return () => setSceneBatiVoiceEgg(null);
  }, [pickedEgg]);

  const step = steps[i];
  // M-R398: the Saturn MV's cut-outs of the member and of their inviter (one object while they stay the same)
  const mvPoses = useMemo(() => ({ user: vars.mvPoses ?? null, inviter: vars.inviterMvPoses ?? null }), [vars.mvPoses, vars.inviterMvPoses]);
  const mvHands = useMemo(() => ({ user: vars.mvHands ?? null, inviter: vars.inviterMvHands ?? null }), [vars.mvHands, vars.inviterMvHands]);
  const v: StoryVars = {
    ...vars,
    name: name || vars.name,
    neo: neoForm(answers.neo)?.name ?? vars.neo,
    bati: answers.batiName ?? vars.bati,
    batiImage: answers.batiImage ?? vars.batiImage,
    // M-R223: a look decided in the story: its expressions are drawn again (the old ones are not this look)
    batiFaces: answers.batiImage && answers.batiImage !== vars.batiImage ? undefined : vars.batiFaces,
    batiTalk: answers.batiImage && answers.batiImage !== vars.batiImage ? undefined : vars.batiTalk,
    batiFood: answers.food ?? vars.batiFood,
    // H1 (半月編 HALF-S001): {bati2} as it is born here (its egg = its tone), and the animal said
    bati2: answers.bati2Name ?? vars.bati2,
    bati2Image: answers.bati2Image ?? vars.bati2Image,
    bati2Tone: answers.half_egg === 'winter' || answers.half_egg === 'summer' ? answers.half_egg : vars.bati2Tone,
    animal: answers.animal ?? vars.animal,
    look: answers.look ?? vars.look,
    age: answers.age ?? vars.age,
  };
  if (answers.neoName) v.neo = answers.neoName;
  // what earlier days made, with today's pieces on top
  const todayMade = madeFrom(undefined, answers);
  v.made = { ...vars.made, ...Object.fromEntries(Object.entries(todayMade).filter(([, x]) => x !== undefined)) };
  // M-R471: no star from a caption mid-day any more — KIMORIN stays plain for the whole first trip (vars.kimorinStar decides)
  // the riddle book: seals known from earlier days + this day's
  const knownSeals = [...new Set([...(seals?.known ?? []), ...(answers.book ? DAY1_SEALS : []), ...Object.keys(answers).flatMap((k) => (/^seal\.\d$/.test(k) ? [Number(k.slice(5))] : []))])];
  const solvedSeals = [...new Set([...(seals?.solved ?? []), ...Object.keys(answers).flatMap((k) => (/^open\.\d$/.test(k) && SEALS[Number(k.slice(5))]?.answer ? [Number(k.slice(5))] : []))])];
  // the ticket's stamps: earlier days' + this day's
  const stampList = [...new Set([...(stamps ?? []), ...Object.keys(answers).flatMap((k) => (k.startsWith('stamp.') ? [k.slice(6) as StampId] : []))])];
  /** '@bati' / '@egg' / '@me' sprites are the visitor's own pictures ('@bati-weak': out of mana). */
  const spriteSrc = (n: string) =>
    !n ? null : n === '@bati2' ? v.bati2Image ?? null : n === '@bati' ? (expressions['@bati'] && v.batiFaces?.[expressions['@bati']]) || v.batiImage : n === '@bati-weak' ? v.batiImage : n === '@egg' ? eggSvg(v.batiFood ?? '') : n === '@me' ? v.look : n === '@inviter' ? v.inviterLook || spriteUrl('av-pen_lady') : spriteUrl(n);
  /** a shot's dynamic layers (lib/onboarding/shots.ts): '@me-back' is the visitor's look from behind (GET /me lookBack), else the talk's stand-in back */
  // client 2026-12-03: always the member's own back (their look's back view, else their own look as a silhouette) — never the stand-in's
  // '@inviter-back': theirs the same way (none when nobody invited: the layer is left out)
  const shotSrc = (n: string) =>
    n === '@me-back' ? ownBack({ lookBack: v.lookBack, lookStandee: v.look }) : n === '@inviter-back' ? (v.inviter ? ownBack({ lookBack: v.inviterBack, lookStandee: v.inviterLook }) : null) : spriteSrc(n);
  /**
   * review pass 1 (D04-S004, M-R456): the voice seed between the first kororin's song and its flight — the bowl waits on
   * it (beforeFirstFly); `ask`: {bati}'s two lines and 〔声のたねを作る〕〔あとで〕, `record`: the twelve cards
   */
  /** Remember an answer (saved with the progress) without moving on. */
  const remember = (key: string, value: string) => {
    const a = { ...stateRef.current.answers, [key]: value };
    stateRef.current = { ...stateRef.current, answers: a };
    setAnswers(a);
  };

  const setI = useCallback(
    (n: number) => {
      iRef.current = n;
      setIState(n);
      onProgress({ i: n, ...stateRef.current });
    },
    [onProgress],
  );

  /** Show a motion. freeze = jump to its last frame without playing (used when resuming). */
  const playMedia = useCallback((motion: MotionId, loop: boolean, freeze = false, xfade = 0, rate = 1, until: number | null = null, from = 0, loopMode: LoopMode = 'cut', loopXfade = LOOP_XFADE) => {
    const d = dual.current;
    if (!d) return;
    if (placeholderTimer.current) clearTimeout(placeholderTimer.current);
    if (!hasMotion(motion)) {
      d.pauseAll();
      setPlaceholder(motion);
      // the placeholder stands in for the motion, so it replaces the still / black screen too
      setBlackout(false);
      if (clearStillOnShow.current) {
        clearStillOnShow.current = false;
        setStill(null);
      }
      if (!loop && !freeze) placeholderTimer.current = setTimeout(() => onEndedRef.current(), 2600);
      return;
    }
    setPlaceholder(null);
    d.show(motionUrl(motion), loop, freeze, xfade, rate, until, from, loopMode, loopXfade);
  }, []);

  /**
   * story plan WP3 (M-R478): the golden page of the spellbook, open over the lines (a 'golden' step); a day resumed inside
   * that stretch opens it again (goldenAt: review pass 1)
   */
  const [golden, setGolden] = useState(false);

  /** Advance from step `from`, running non-interactive steps until something needs the visitor. */
  const run = useCallback(
    (from: number) => {
      let n = from;
      for (let guard = 0; guard < 500; guard++) {
        const s = steps[n];
        if (!s) return;
        // a new picture takes the MV's last picture away (its song, if still playing, fades out with it)
        if (mvOn.current && ['still', 'video', 'film', 'bgvideo', 'loop', 'black', 'arrive', 'whiteout', 'invitation', 'mv', 'homestage', 'chatroom'].includes(s.t)) {
          mvOn.current = false;
          mvEnded.current = true;
          setMvShow(null);
        }
        if (s.t === 'label') n++;
        // story plan WP1 (M-R454): the 錬成陣 — the member draws the circle (RenseiCircle below)
        else if (s.t === 'cast') {
          setI(n);
          return;
        }
        // 半月編 H2: a 中級 making (HalfMake below) — it saves its results and goes on by itself
        else if (s.t === 'halfmake') {
          setI(n);
          return;
        }
        // 半月編 H3 / H4: a 中級 voice / song / radio screen (HalfSound below) — it saves its results and goes on by itself
        else if (s.t === 'halfsound') {
          setI(n);
          return;
        }
        // M-R473: the client's long track — it takes the music's place (the voices dip it as they dip the music) and plays
        // through once; `s` cuts it short with a fade, a later music step or a 'track' with no src fades it away
        else if (s.t === 'track') {
          clearTimeout(bgmLater.current);
          if (s.src) {
            bgm.current?.set(s.src);
            if (s.s) bgmLater.current = setTimeout(() => bgm.current?.fadeOut(3), s.s * 1000);
          } else bgm.current?.fadeOut(3);
          n++;
        }
        // D08-S002: the mana table over the talk (StoryManaTable; shown from the steps, so a resume finds it too)
        else if (s.t === 'manatable') n++;
        // story plan WP4 (M-FAST-S002): the fast-forward plays by itself over everything (rendered below), then goes on
        else if (s.t === 'fast') {
          setSprite(null);
          clearLog();
          setI(n);
          return;
        }
        // 半月編 H5 (HALF-S008 / S009): the 中級 game / craft made and played over the talk (HalfGameCraft below), then on
        else if (s.t === 'halfwork') {
          setI(n);
          return;
        }
        // story plan WP3 (M-R478, D07-S007): the spellbook's golden page, close up, over the lines until it closes
        else if (s.t === 'golden') {
          setGolden(s.open);
          n++;
        }
        // 半月編 HALF-S010 (H6): the moon gem fills / the silver pages open — drawn from the steps (moonGemAt, silverBookAt), so a resume finds them too
        else if (s.t === 'moongem' || s.t === 'silverbook') n++; else if (s.t === 'set') {
          remember(s.key, s.value);
          n++;
        } else if (s.t === 'feat') {
          startFeat();
          n++;
        } else if (s.t === 'scene') {
          onSceneRef.current?.(s.id);
          setBookIntro(null);
          n++;
        }
        else if (s.t === 'caption' && s.when && !varsRef.current[s.when]) n++;
        else if (s.t === 'caption' && DAY_TITLE.test(s.text)) n++;
        // M-R350: a line said only in the member's own voice (「{name}、、、か。」) is skipped while that voice is not there
        else if (s.t === 'say' && s.needsVoice && !voice.current?.hasOwn(s.voice ?? s.who, s.text)) n++;
        else if (s.t === 'bgm') {
          clearTimeout(bgmLater.current);
          const go = () => (s.track === null && s.fade ? bgm.current?.fadeOut(s.fade) : bgm.current?.set(s.track));
          // later: the music comes in a while after a sound has rung out (client 2026-10-29: after the pinpon)
          if (s.after) bgmLater.current = setTimeout(go, s.after * 1000);
          else go();
          n++;
        }
        else if (s.t === 'goto') n = labelIndex(steps, s.id);
        // M-R356: 〔オボロカードを見る〕 — the card sheet over the story, which goes on once it is closed
        // M-R366: the small card is a screen of its own (rendered below); the sheet of before goes on by itself
        else if (s.t === 'obolocard' && !s.small) {
          setI(n);
          const after = n + 1;
          if (!introduceOboloCard({ onClose: () => runRef.current(after) })) n++;
          else return;
        }
        // an answer given earlier today first (the egg), else one from an earlier day
        else if (s.t === 'branch') {
          const val = s.key === 'f_media' ? (varsRef.current.mediaOk === false ? 'no' : 'yes') : s.key === 'f_inviter_mikie' ? (inviterIsMikie(varsRef.current) ? 'true' : 'false') : s.key === INVITER_NOTE ? (varsRef.current.inviterMessage?.trim() ? 'yes' : 'no') : (stateRef.current.answers[s.key] ?? varsRef.current.story?.[s.key] ?? '');
          // M-R403: '*' takes any value that came back (a book's / a game's title: it was made)
          n = labelIndex(steps, branchTarget(s, val));
        }
        else if (s.t === 'ticket' && !s.stamp && !s.flip) {
          setTicketArt({ dest: s.dest });
          setReady(true);
          setBlackout(false);
          n++;
        } else if (s.t === 'fore') {
          setFore(s.layers);
          n++;
        } else if (s.t === 'still') {
          setFore(null);
          setWhite(false);
          setTicketArt(null);
          const shotId = s.shot ?? '';
          setStillShots((m) => (m[s.image] === shotId ? m : { ...m, [s.image]: shotId }));
          if (s.clear) clearLog();
          // a still is a full background: lift the start light / black screen (back from a lesson: once it is in place).
          // Over black, the black lifts only once the picture is decoded and in place (client playtest 2026-11-30: before
          // 「なんですか、この怪しい建物は。」 the motion's frame behind the black showed for a moment while the still loaded)
          const overBlack = blackRef.current && !fromLesson.current;
          showStill(s.image, s.fade, overBlack ? () => setBlackout(false) : undefined);
          setReady(true);
          if (!fromLesson.current && !overBlack) setBlackout(false);
          n++;
        } else if (s.t === 'sprite') {
          setSprite(s.image);
          setTogether(!!s.together);
          n++;
        } else if (s.t === 'se') {
          const snd = s.sound;
          if (s.after) setTimeout(() => playSfx(snd, mutedRef.current, mixRef.current.se), s.after * 1000);
          else playSfx(snd, mutedRef.current, mixRef.current.se);
          n++;
        } else if (s.t === 'cam') {
          // a move without a focus keeps the one before (QA 11 R34: the picture jumped back to 50% 40%)
          setCam((c) => ({ move: s.move, focus: s.focus ?? c?.focus }));
          if (s.move === 'shake') setTimeout(() => setCam((c) => (c?.move === 'shake' ? null : c)), 1100);
          n++;
        } else if (s.t === 'face') {
          setExpressions((e) => ({ ...e, [s.who]: s.expr }));
          n++;
        } else if (s.t === 'spellbook' && 'intro' in s) {
          // M-R389: the book's first appearance — each moment holds the story a while, the book stays open over the lines
          if (s.intro === 'close') {
            setBookIntro(null);
            n++;
          } else {
            if (s.intro === 'appear') setBookGiver(s.giver ?? null);
            setBookIntro(s.intro);
            setI(n);
            const after = n + 1;
            setTimeout(() => runRef.current(after), SPELLBOOK_INTRO_MS[s.intro]);
            return;
          }
        } else if (s.t === 'spark') {
          // the line before stays on screen under the flash; the story goes on once it is gone
          if (s.sound) playSfx(s.sound, mutedRef.current, mixRef.current.se);
          setSpark(s.image);
          setI(n);
          const after = n + 1;
          setTimeout(() => {
            setSpark(null);
            runRef.current(after);
          }, 1700);
          return;
        } else if (s.t === 'cutin') {
          setCutin(s.who);
          n++;
        } else if (s.t === 'motes') {
          setMotes(s.count);
          n++;
        } else if (s.t === 'enter') {
          // the "appearance" pattern: smoke first, then the character is there
          if (s.fx !== 'light') setSmoke((k) => k + 1);
          const who = s.who;
          setTimeout(() => setSprite((cur) => (Array.isArray(cur) ? (cur.includes(who) ? cur : [...cur, who]) : cur && cur !== who ? [cur, who] : who)), s.fx === 'light' ? 0 : 650);
          n++;
        } else if (s.t === 'arrive') {
          // the "arrival" pattern: the new place under a title; waits for a tap
          setWhite(false);
          setSprite(null);
          setCam(null);
          setTicketArt(null);
          setStill(s.image);
          setReady(true);
          setBlackout(false);
          setInvite(false);
          clearLog();
          addLine(chatLine(s, `s${n}`));
          setI(n);
          return;
        } else if (s.t === 'invitation') {
          clearLog();
          setInvite(true);
          // the card is a full scene of its own: lift the start light / black screen
          setReady(true);
          setBlackout(false);
          setI(n);
          return;
        } else if (s.t === 'fx') {
          setFx(s.fx);
          n++;
        } else if (s.t === 'screen') {
          setScreen(s.open);
          if (s.open) setScreenImage(s.image);
          n++;
        } else if (s.t === 'countdown') {
          // its first second is kept (a reopened day goes on with the same countdown; the day's wait counts from it)
          const kept = Date.parse(stateRef.current.answers[WAIT_FROM_KEY] ?? '');
          const t0 = Number.isFinite(kept) ? kept : Date.now();
          if (!Number.isFinite(kept)) remember(WAIT_FROM_KEY, new Date(t0).toISOString());
          setCountdown({ target: t0 + JOURNEY_WAIT_MS, text: s.text, corner: false });
          clearLog();
          setI(n);
          const after = n + 1;
          setTimeout(() => setCountdown((c) => (c ? { ...c, corner: true } : c)), 2600);
          setTimeout(() => runRef.current(after), 3900);
          return;
        } else if (s.t === 'pause') {
          // the day ends here; the saved progress points at the question to come back to
          bgm.current?.fadeOut();
          setScreen(false);
          let r = labelIndex(steps, s.resume);
          while (steps[r]?.t === 'label' || steps[r]?.t === 'scene') r++;
          setI(r);
          setPaused(true);
          onPause?.();
          return;
        } else if (s.t === 'black') {
          setFore(null);
          bgQueue.current = [];
          setTicketArt(null);
          setBlackFade(s.fade ?? 0);
          setBlackout(true);
          if (s.fade) {
            // darkening: the picture stays under it until it is black, then the story goes on
            const after = n + 1;
            setI(n);
            setTimeout(() => {
              clearLog();
              dual.current?.pauseAll();
              runRef.current(after);
            }, s.fade * 1000);
            return;
          }
          clearLog();
          dual.current?.pauseAll();
          n++;
        } else if (s.t === 'loop') {
          setWhite(false);
          clearStillOnShow.current = true;
          bgQueue.current = [];
          setTicketArt(null);
          // a loop's own speed and join (client playtest 2026-11-30: MONBAN's loop slower, joined by a mirrored crossfade)
          playMedia(s.motion, true, false, 0, s.rate ?? 1, null, 0, s.mode ?? 'cut', s.xfade ?? LOOP_XFADE);
          n++;
        } else if (s.t === 'bgvideo') {
          setWhite(false);
          clearStillOnShow.current = true;
          bgQueue.current = [...(s.then ?? [])];
          bgRate.current = s.rate ?? 1;
          setBgDone(false);
          setTicketArt(null);
          // a motion on screen behind (a loop, a motion, a background motion): the new one dissolves in over it
          // (client 2026-11-28: OBOLON's universe stopped at each join)
          const behind = [...steps.slice(0, n)].reverse().find((x) => ['still', 'black', 'film', 'video', 'loop', 'bgvideo', 'whiteout', 'ticket'].includes(x.t));
          stillDissolve.current = behind?.t === 'still' && stillRef.current ? (s.dissolve ?? 0) : 0;
          playMedia(s.motion, false, false, behind && ['video', 'loop', 'bgvideo'].includes(behind.t) ? BG_DISSOLVE : 0, bgRate.current);
          n++;
        } else if (s.t === 'vanish') {
          const sec = s.s ?? 2;
          setVanish(sec);
          setMotes(14);
          setI(n);
          const after = n + 1;
          setTimeout(() => {
            setSprite(null);
            setVanish(0);
            setMotes(0);
            runRef.current(after);
          }, sec * 1000);
          return;
        } else if (s.t === 'mv') {
          // the song is the music now: the BGM stops (and one about to come in does not)
          clearTimeout(bgmLater.current);
          bgm.current?.fadeOut(0.8);
          setSprite(null);
          setCam(null);
          setFore(null);
          clearLog();
          leaveTicket();
          clearCaptions();
          mvOn.current = true;
          mvEnded.current = false;
          setMvShow({ id: s.id, key: n });
          setI(n);
          return;
        } else if (s.t === 'homestage' || s.t === 'chatroom') {
          // M-R395: the Saturn home (D04-S003) / {bati}'s chat (D04-S004) up behind the lines (rendered from storyLayers):
          // the first one fades in from black; a Saturn stage that waits holds the story until the home says it is done
          if (s.t === 'chatroom' || !homeStageAt(steps, n - 1)) {
            setFore(null);
            // the chat covers all; the Saturn home keeps the land's still under it while its picture comes
            if (s.t === 'chatroom') setStill(null);
            setBlackFade(s.t === 'chatroom' ? (s.fade ?? 1) : 1.2);
          }
          setBlackout(false);
          setReady(true);
          if (s.t === 'homestage' && s.stage !== 'empty' && s.stage !== 'oshi') {
            setI(n);
            return;
          }
          n++;
        } else if (s.t === 'mvend') {
          if (mvEnded.current) n++;
          else {
            setI(n);
            return;
          }
        } else if (s.t === 'wait') {
          setI(n);
          const after = n + 1;
          setTimeout(() => runRef.current(after), s.s * 1000);
          return;
        } else if (s.t === 'whiteout') {
          setSprite(null);
          setWhite(true);
          clearLog();
          setI(n);
          const after = n + 1;
          setTimeout(() => runRef.current(after), 3400);
          return;
        } else if (s.t === 'film') {
          // a film watched before (or skipped) does not play again, also after a restart
          if (seenFilm(s.id) && !filmAnyway.current) {
            n++;
            continue;
          }
          setWhite(false);
          clearStillOnShow.current = true;
          bgQueue.current = [];
          setSprite(null);
          setCam(null);
          clearLog();
          leaveTicket();
          leaveInvite();
          clearCaptions();
          filmPart.current = 0;
          bgm.current?.set(`film-${s.id}`);
          playMedia(`film-${s.id}-1`, false);
          if (s.parts > 1) dual.current?.preload(motionUrl(`film-${s.id}-2`));
          setI(n);
          return;
        } else if (s.t === 'video') {
          setWhite(false);
          clearStillOnShow.current = true;
          bgQueue.current = [];
          setSprite(null);
          setCam(null);
          clearLog();
          leaveTicket();
          leaveInvite();
          clearCaptions();
          pendingCaptions.current = s.captions ?? [];
          pendingBgm.current = s.bgmAt ?? null;
          playMedia(s.motion, false, false, s.xfade ?? 0, 1, s.until ?? null, s.from ?? 0);
          setI(n);
          return;
        } else {
          addLine(chatLine(s, `s${n}`));
          setI(n);
          if (s.t === 'end') {
            bgm.current?.fadeOut();
            onEnd(stateRef.current.answers);
          }
          return;
        }
      }
    },
    [steps, playMedia, setI, onEnd, clearCaptions, onPause, addLine, setInvite, leaveInvite, leaveTicket, clearLog],
  );
  runRef.current = run;

  // E-0 (M-R131): the seal before the invitation, only the very first time (read after mount: no hydration gap)
  const [gateSeen, setGateSeen] = useState(true);
  useEffect(() => setGateSeen(!showGate && sealGateSeen()), [showGate]);
  const filmPart = useRef(0);
  const endFilm = () => {
    const s = steps[iRef.current];
    if (s?.t !== 'film') return;
    markFilmWatched(s.id);
    bgm.current?.fadeOut(0.8);
    // the film's last frame does not stay under what follows (「1日目」 sat on the snowy village)
    dual.current?.pauseAll();
    setBlackout(true);
    run(iRef.current + 1);
  };
  const onEndedRef = useRef(() => {});
  onEndedRef.current = () => {
    const s = steps[iRef.current];
    if (s?.t === 'film') {
      const k = ++filmPart.current;
      if (k >= s.parts) return endFilm();
      playMedia(`film-${s.id}-${k + 1}`, false);
      if (k + 1 < s.parts) dual.current?.preload(motionUrl(`film-${s.id}-${k + 2}`));
      return;
    }
    if (s?.t === 'video') {
      clearCaptions();
      run(iRef.current + 1);
    }
    else {
      // a background motion finished while the visitor reads: play the next one in its chain (normally it has already
      // started under this one's last frames: onNearEnd)
      const next = bgQueue.current.shift();
      if (next !== undefined) playMedia(next, false, false, BG_DISSOLVE, bgRate.current);
      else setBgDone(true);
    }
  };
  /** the background motion on screen is about to end: the next one of its chain starts now and dissolves in */
  const onNearEndRef = useRef(() => {});
  onNearEndRef.current = () => {
    const s = steps[iRef.current];
    if (!s || s.t === 'video' || s.t === 'film') return;
    const next = bgQueue.current.shift();
    if (next === undefined) return;
    playMedia(next, false, false, BG_DISSOLVE, bgRate.current);
    if (bgQueue.current[0] !== undefined && hasMotion(bgQueue.current[0])) dual.current?.preload(motionUrl(bgQueue.current[0]));
  };

  useEffect(() => {
    if (!videoA.current || !videoB.current) return;
    const d = new DualVideo([videoA.current, videoB.current], {
      onEnded: () => onEndedRef.current(),
      onBlocked: () => setBlocked(true),
      onNearEnd: () => onNearEndRef.current(),
      onShown: (url) => {
        setBlocked(false);
        setReady(true);
        setBlackout(false);
        if (clearStillOnShow.current) {
          clearStillOnShow.current = false;
          const sec = stillDissolve.current;
          stillDissolve.current = 0;
          const was = stillRef.current;
          setStill(null);
          if (sec > 0 && was) {
            const key = Date.now();
            setStillOut({ image: was, sec, key });
            setTimeout(() => setStillOut((o) => (o?.key === key ? null : o)), sec * 1000 + 100);
          }
        }
        // schedule the starting motion's timed captions from its first visible frame
        const caps = pendingCaptions.current;
        pendingCaptions.current = [];
        const cue = pendingBgm.current;
        pendingBgm.current = null;
        if (cue) {
          cueDue.current = cue.track;
          captionTimers.current.push(
            setTimeout(() => {
              cueDue.current = null;
              bgm.current?.set(cue.track);
            }, cue.at * 1000),
          );
        }
        for (const c of caps) {
          captionTimers.current.push(setTimeout(() => setOverlayCaption(c.text), c.from * 1000));
          if (c.to !== undefined) captionTimers.current.push(setTimeout(() => setOverlayCaption(null), c.to * 1000));
        }
        setBackdrop(url.replace(/\.mp4$/, '.jpg'));
      },
    });
    dual.current = d;
    return () => d.dispose();
  }, []);

  useEffect(() => {
    // strict mode mounts twice in development: the first cleanup disposed the music for good (QA 5 N23)
    bgm.current?.revive();
    return () => {
      if (placeholderTimer.current) clearTimeout(placeholderTimer.current);
      captionTimers.current.forEach(clearTimeout);
      bgm.current?.dispose();
    };
  }, []);

  useEffect(() => {
    mutedRef.current = muted;
    bgm.current?.setMuted(muted);
    dual.current?.setMuted(muted);
    voice.current?.setMuted(muted);
    // the planet homes in the story (Saturn's home music, the effects) follow the story's 音を消す too
    setStoryMuted(muted);
  }, [muted]);
  useEffect(() => () => setStoryMuted(false), []);

  // the mixer: music (dipping while someone speaks), sounds, voices
  // a lesson can quiet the music under itself (Saturn: low while kororins sing, silent while the mic records — QA 5 N14)
  const [duck, setDuck] = useState(1);
  // the review pages: ?subs=1 tries the story's subtitles in the cinema of days 1–2 (?subs=0: bubbles in the row)
  const [subsFlag, setSubsFlag] = useState<string | null>(null);
  useEffect(() => setSubsFlag(new URLSearchParams(window.location.search).get('subs')), []);
  // you are speaking into 〔🎙〕: the ones in the talk turn to you and nod
  const [listening, setListening] = useState(false);
  useEffect(() => {
    const f = (e: Event) => setListening(!!(e as CustomEvent<boolean>).detail);
    window.addEventListener('obolo:speaking', f);
    return () => window.removeEventListener('obolo:speaking', f);
  }, []);
  useEffect(() => {
    const f = (e: Event) => setDuck(Math.max(0, Math.min(1, Number((e as CustomEvent<number>).detail))));
    window.addEventListener('obolo:bgm-duck', f);
    return () => window.removeEventListener('obolo:bgm-duck', f);
  }, []);
  // R21 playtest (iPhone Safari, day 2's food: 「00:00」 / noise): while any mic take is open the music is silent and a
  // line being read stops — the speaker must not play into the mic (lib/onboarding/audio.ts micBusy)
  const [micOpen, setMicOpen] = useState(false);
  useEffect(() => {
    const f = (e: Event) => {
      const on = !!(e as CustomEvent<boolean>).detail;
      setMicOpen(on);
      if (on) voice.current?.stop();
    };
    window.addEventListener(MIC_BUSY_EVENT, f);
    return () => window.removeEventListener(MIC_BUSY_EVENT, f);
  }, []);
  // a line that asks for the music lower while it is on screen (say.duck; playtest 2026-11-28: 「はい！ぜひ！」)
  const lineNow = steps[i];
  const lineDuck = lineNow?.t === 'say' ? lineNow.duck : undefined;
  useEffect(() => {
    saveMix(mix);
    refreshPlanetLevels();
    voice.current?.setVolume(mix.voice);
    const dip = lineDuck ?? (talking ? VOICE_DIP : 1);
    bgm.current?.setScale(mix.bgm * dip * duck * (micOpen ? 0 : 1), micOpen ? 0.15 : talking || lineDuck !== undefined ? 0.25 : 0.6);
  }, [mix, talking, duck, micOpen, lineDuck]);
  useEffect(() => {
    const vc = voice.current;
    if (!vc) return;
    vc.onSpeaking = setTalking;
    vc.onLoading = setVoiceLoading;
    return () => vc.dispose();
  }, []);
  // the lines with the member's names in them: their own voices, made in the background
  useNameVoices(voice.current, steps, { name: v.name, neo: v.neo || v.name, bati: answers.batiName ?? vars.bati, food: v.batiFood, inviter: v.inviter });
  // each spoken line plays its voice (when it has one)
  // the voice's loudness for the speaker's lip sync, and the line's small reaction
  const voiceLevel = useCallback(() => voice.current?.level() ?? 0, []);
  const sayReact = steps[i]?.t === 'say' ? reactFor((steps[i] as Extract<Step, { t: 'say' }>).who, (steps[i] as Extract<Step, { t: 'say' }>).text) : undefined;
  // KIMORIN / MONBAN speaking over a still that does not show them: their pose picture steps in (client
  // 2026-10-25). KIMORIN in the look he last had on stage that day (kimorin-i / -iu: the inventor, goggles on / up; kimorin-g at the gate with the
  // sunglasses on, kimorin-n before the dragon, kimorin-sun after); none yet → he stays off.
  // KIMORIN's look on stage now (the last kimorin-* standee of the day): his chat icon follows it
  // KIMORIN's look now: the last sprite that shows him, or a still with him drawn in (day 2's stills hold the cast:
  // QA 6 R4 — the portrait went missing when the sprites gave way to those stills)
  const lookBefore = (from: number) => {
    for (let k = from; k >= 0; k--) {
      const x = steps[k];
      if (x?.t === 'still' && STILL_LOOK[x.image]) return STILL_LOOK[x.image];
      if (x?.t !== 'sprite') continue;
      const look = (Array.isArray(x.image) ? x.image : [x.image]).find((n) => n === 'kimorin-sun' || n === 'kimorin-n' || n === 'kimorin-g' || n === 'kimorin-i' || n === 'kimorin-iu');
      if (look) return look;
    }
    return null;
  };
  const kimorinLook = lookBefore(i);
  // in the robe from day 2's change on (a day after it passes kimorinRobe; M-R351: his star comes later, on day 6)
  const kimorinRobe = v.kimorinRobe ?? v.kimorinStar;
  // where today's look is made (answers after it show the visitor's look)
  const lookStepAt = steps.findIndex((x) => x.t === 'look' || x.t === 'gacha');
  // client playtest 2026-11-30: until the look is made on day 2 the member has no look at all — day 1, and day 2 before
  // its look step unless it was made in this very play (answers.look). An account's look from an earlier run (a replay of
  // days 1–2) must not show (it came up on day 1 after 「宇宙に、行ってみたいと思うか？」)
  const noOwnLook = !stateRef.current.answers.look && (steps.some((x) => x.t === 'scene' && x.id.startsWith('D01-')) || (lookStepAt >= 0 && i <= lookStepAt));
  // the inventor (day 2 until the Moon), then the round sunglasses over his eyes (story M-R112)
  // until he changes on the Moon the icon is the white lab coat, never the red robe (client 2026-11-22)
  const kimorinAvatar: Avatar | undefined =
    kimorinLook === 'kimorin-i' || kimorinLook === 'kimorin-iu'
      ? { src: `/story/avatars/${kimorinLook}.webp` }
      : kimorinLook === 'kimorin-sun' || (!kimorinLook && kimorinRobe)
        ? { src: '/story/avatars/kimorin-glasses.webp' }
        : { src: '/story/avatars/kimorin-i.webp' };
  /** the picture a speaker comes up close with in the cinema (their plain one; KIMORIN in today's look) */
  const cinemaSprite = (who: Speaker): string | null => {
    if (talkId(who) === 'KIMORIN') return lookBefore(i - 1) ?? (kimorinRobe ? 'kimorin-sun' : 'kimorin-i');
    if (who === 'バティ') return spriteSrc('@bati') ? '@bati' : null;
    if (who === 'バティ2') return spriteSrc('@bati2') ? '@bati2' : null;
    return defaultSprite(who);
  };
  /** the motion playing behind step k (none once a still, a black or a film replaced it) */
  const motionBehind = (k: number): string | null => {
    for (let j = k; j >= 0; j--) {
      const x = steps[j];
      if (x?.t === 'loop' || x?.t === 'bgvideo' || x?.t === 'video') return String(x.motion);
      if (x?.t === 'still' || x?.t === 'black' || x?.t === 'film') return null;
    }
    return null;
  };
  /** the film behind this line shows its speaker (MOTION_CAST): no cut-out over them */
  const inFilm = (() => {
    const st = steps[i];
    if (st?.t !== 'say' || still || sprite) return null;
    const m = MOTION_CAST[motionBehind(i) ?? ''];
    return m && m.who === talkId(st.who) ? m : null;
  })();
  // once the look is made, an answer is given on the Moon with the member's own look standing in it (client playtest
  // 2026-11-29; it was their look pasted big over the picture behind, client 2026-11-22): laid over the stage, which
  // stays as it is underneath, so the picture before is back exactly as it was once the answer is sent
  const answerLook = noOwnLook ? null : (stateRef.current.answers.look ?? v.lookStandee ?? v.look);
  const answerOn = answerStage({ step: steps[i], look: answerLook, lookMade: !noOwnLook && !!(stateRef.current.answers.look || v.story?.['d2.look'] || i > lookStepAt) });
  // the Moon stays a moment after the answer is sent, fading off the picture before (which never left)
  const [answerMoon, setAnswerMoon] = useState<{ look: string; leaving: boolean } | null>(null);
  const answerMoonOn = started && answerOn && answerLook ? answerLook : null;
  useEffect(() => {
    if (answerMoonOn) return setAnswerMoon({ look: answerMoonOn, leaving: false });
    setAnswerMoon((m) => (m ? { ...m, leaving: true } : m));
    const t = setTimeout(() => setAnswerMoon(null), 520);
    return () => clearTimeout(t);
  }, [answerMoonOn]);
  const autoStandee = (() => {
    const st = steps[i];
    if (st?.t !== 'say' || sprite || screen || placeholder || mvShow) return null;
    // the cinema (days 1–2, client review of M-R251): whoever speaks comes up close — over a still or a motion alike —
    // unless the still is itself their painted close-up (its mouth moves) or the screen is black (a voice in the dark)
    if (stageOf(sceneIdAt(steps, i)) === 'cinema') {
      if (blackout || (still && STILL_MOUTH[still] === talkId(st.who))) return null;
      // the shot films them already (the over-the-shoulder shot, KIMORIN from behind, a voice over the rocket)
      if (shotSpec(still)?.cast?.includes(talkId(st.who))) return null;
      // already in the film behind (MONBAN at the gate): the film is his close-up
      if (inFilm) return null;
      // KIMORIN before he has been seen today (day 2's 「待ちなさい。」 comes from behind, before the look back): a voice
      // from off the screen — his face does not come up ahead of his entrance
      if (talkId(st.who) === 'KIMORIN' && !lookBefore(i - 1)) return null;
      return cinemaSprite(st.who);
    }
    if (!still) return null;
    if (st.who === 'MONBAN') return stillShows(still, 'MONBAN') ? null : 'monban';
    if (st.who === 'KIMORIN' && !stillShows(still, 'KIMORIN')) return lookBefore(i - 1);
    return null;
  })();
  // the speaker's face and gesture for this line (picked from the words; a 'face' step still wins until the next line)
  const sayExpressions = (set: Record<string, string>, on?: string[]) => {
    const st = steps[i];
    if (st?.t !== 'say' || (!sprite && !on)) return set;
    const names = on ?? (Array.isArray(sprite) ? sprite : [sprite]).filter((x): x is string => !!x);
    const who = speakerSprite(st.who, names);
    return who && who !== OFFSTAGE ? { ...set, [who]: st.expr ?? exprFor(st.who, st.text) } : set;
  };
  // a pose mirrored for this line (client 2026-10-29: KIMORIN's surprise faced away from the one he talks to)
  const sayMirror = (on?: string[]) => {
    const st = steps[i];
    if (st?.t !== 'say' || !st.flip) return null;
    const names = on ?? (Array.isArray(sprite) ? sprite : [sprite]).filter((x): x is string => !!x);
    const who = speakerSprite(st.who, names);
    return who && who !== OFFSTAGE ? who : null;
  };
  const sayNow = started && steps[i]?.t === 'say' ? (steps[i] as Extract<Step, { t: 'say' }>) : null;
  // the next line's voice is fetched while this one is read, so it starts the moment it shows
  useEffect(() => {
    for (let k = i + 1; k < Math.min(steps.length, i + 8); k++) {
      const s = steps[k];
      if (s.t === 'say') {
        if (!(s.who === 'バティ' && batiLineVaried(s.text, v.batiSpeech))) void voice.current?.prefetch(s.voice ?? s.who, s.text);
        // client 2026-12-02: a {bati} line made at once is asked for ahead too (a fresh one takes the server up to ~12 s)
        if (s.who === 'バティ' && !(s.text.includes('{bati}') && !v.bati) && (s.live || batiLineVaried(s.text, v.batiSpeech) || (hasNames(s.text) && !voice.current?.hasOwn(s.who, s.text)))) void liveVoice(sayText(s.who, s.text, v));
        break;
      }
    }
    // client 2026-12-03: {bati}'s first question in its chat (「{food}で、聞きたいこと、ある？」) is made ahead too, so it is
    // heard the moment the chat opens, with its words
    for (let k = i + 1; k < Math.min(steps.length, i + 16); k++) {
      const s = steps[k];
      if (s.t === 'batitalk') {
        if (s.opening && !(s.opening.includes('{bati}') && !v.bati)) void liveVoice(talkPlain(sayText('バティ', s.opening, v)));
        break;
      }
    }
  }, [i, steps]);
  // the next motion loads behind the one on screen
  useEffect(() => {
    if (!started) return;
    // the next motion of the background chain playing now comes first (it starts under this one's last frames)
    const q = bgQueue.current[0];
    if (q !== undefined && hasMotion(q)) {
      dual.current?.preload(motionUrl(q));
      return;
    }
    for (let k = i + 1; k < Math.min(steps.length, i + 12); k++) {
      const s = steps[k];
      if (s.t === 'film') {
        if (!seenFilm(s.id)) dual.current?.preload(motionUrl(`film-${s.id}-1`));
        break;
      }
      if (s.t === 'video' || s.t === 'loop' || s.t === 'bgvideo') {
        if (hasMotion(s.motion)) dual.current?.preload(motionUrl(s.motion));
        break;
      }
    }
  }, [i, steps, started]);
  // every sound of the day is fetched and decoded once the sound is on (story chat 2026-10-29: a tap's sound at once)
  useEffect(() => {
    if (!started) return;
    for (const s of steps) {
      if (s.t === 'se') prefetchSfx(s.sound);
      else if (s.t === 'spark' && s.sound) prefetchSfx(s.sound);
    }
  }, [started, steps]);
  // the sounds coming up are fetched ahead
  useEffect(() => {
    for (let k = i; k < Math.min(steps.length, i + 10); k++) {
      const s = steps[k];
      if (s.t === 'se') prefetchSfx(s.sound);
      if (s.t === 'spark') {
        if (s.sound) prefetchSfx(s.sound);
        void loadStill(s.image);
      }
    }
  }, [i, steps]);
  // a motion whose music cue was never scheduled (it did not show): the music changes once the story moves past it
  useEffect(() => {
    if (pendingBgm.current && steps[i]?.t !== 'video') {
      bgm.current?.set(pendingBgm.current.track);
      pendingBgm.current = null;
    }
  }, [i, steps]);
  // the next stills are loaded ahead (QA 11 R33)
  useEffect(() => {
    for (let k = i + 1; k < Math.min(steps.length, i + 12); k++) {
      const s = steps[k];
      // an MV coming up: its pictures and its song into the cache
      if (s.t === 'mv') {
        const m = MVS[s.id];
        for (const c of m.cuts) new Image().src = mvImage(m, c.image);
        // fetched and decoded now, kept for the player (client 2026-12-11: the rocket film's song came too late on iPad)
        void loadMvSong(m.src)?.catch(() => undefined);
      }
      const img = s.t === 'still' || s.t === 'arrive' ? s.image : null;
      if (img) void loadStill(img);
      // an answer coming up after the look is made: the Moon it is given on (and the look standing in it)
      if (isVoiceAnswer(s) && s.t !== 'egg' && !noOwnLook && (v.lookStandee ?? v.look ?? stateRef.current.answers.look)) void loadStill(ANSWER_MOON_PLATE);
      if (s.t === 'still' && s.shot) for (const l of SHOTS[s.shot]?.layers ?? []) new Image().src = spriteUrl(l.src);
      // the ticket's picture too: its overlay waits for it, over the ticket film's last frame (playtest 2026-11-29)
      if (s.t === 'ticket') void preloadTicketArt();
      // the hatching egg's picture is decoded before the bright motion ends (QA 14 R52: black for a frame, then the egg)
      if (s.t === 'hatch') for (const e of ['sun', 'moon']) void loadStill(`s/egg-bowl-hatch-${e}`);
    }
  }, [i, steps]);
  // an MV's song, a whole scene ahead (a long download on a tablet): from the day's start
  useEffect(() => {
    for (let k = i + 1; k < Math.min(steps.length, i + 60); k++) {
      const s = steps[k];
      if (s.t === 'mv') void loadMvSong(MVS[s.id].src)?.catch(() => undefined);
    }
  }, [i, steps]);
  // the next theme is decoded ahead
  useEffect(() => {
    for (let k = i + 1; k < Math.min(steps.length, i + 30); k++) {
      const s = steps[k];
      // a motion's timed music cue too, so it starts on time (QA 8, R21)
      if (s.t === 'video' && s.bgmAt) {
        bgm.current?.prefetch(s.bgmAt.track);
        break;
      }
      if (s.t === 'bgm') {
        bgm.current?.prefetch(s.track);
        break;
      }
      if (s.t === 'track' && s.src) {
        bgm.current?.prefetch(s.src);
        break;
      }
    }
  }, [i, steps]);
  /**
   * One line's voice, the story's one way (LineVoice): the pre-made voice when the line has one; a `live` {bati} line made
   * at once in its own voice and manner (client 2026-12-01: POST /voice/bati-says). M-R216: a {bati} line in another
   * manner than the script's has no pre-made voice (that one says other words) — silent in the thread, or with
   * `variedLive` (the water bowl's lines, client 2026-12-01 「最新版の声の読み込む感じに揃えて」) made at once too, as is a
   * {bati} line with names whose own voice is not there yet.
   */
  /** {bati}'s lines made at once, by their words: asked for once (ahead, when they come near), a failure asked again */
  const liveVoices = useRef(new Map<string, Promise<string | null>>());
  const liveVoice = (said: string): Promise<string | null> => {
    let p = liveVoices.current.get(said);
    if (!p) {
      p = getApi()
        .batiSays(said)
        .then((r) => r.url)
        .catch(() => null);
      void p.then((u) => u || liveVoices.current.delete(said));
      liveVoices.current.set(said, p);
    }
    return p;
  };
  const speakLine = (l: { who: Speaker; text: string; voice?: string; live?: boolean }, variedLive = false) => {
    const bati = l.who === 'バティ';
    const varied = bati && batiLineVaried(l.text, v.batiSpeech);
    if (bati && (l.live || (variedLive && (varied || (hasNames(l.text) && !voice.current?.hasOwn(l.who, l.text)))))) {
      const said = sayText(l.who, l.text, v);
      void voice.current?.sayLive(() => liveVoice(said));
    } else if (!varied) void voice.current?.say(l.voice ?? l.who, l.text);
    else voice.current?.stop();
  };
  useEffect(() => {
    // client 2026-12-02 (「バティの声が再生されてない」): a {bati} line in another manner than the script's is made at once
    // in the thread too (it was silent there)
    if (sayNow) speakLine(sayNow, true);
    // the water bowl goes on from the line before it ({bati}「…話してみて！」, shown again in its balloon): its voice is
    // not cut by the step changing
    else if (!(started && steps[i]?.t === 'bowl')) voice.current?.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, started]);

  /** First tap: unlocks audio/video on iOS and starts (or resumes) the story inside the gesture. */
  // 〔開封準備完了〕 always opens on the film, also on a phone that saw it before the gate existed (client 2026-10-29)
  const filmAnyway = useRef(false);
  const start = (withFilm = false) => {
    filmAnyway.current = withFilm;
    setStarted(true);
    unlockSfx();
    voice.current?.unlock();
    // Start the music inside the gesture (fresh start: the first track; resume: the track at that point).
    const firstBgm = steps.find((s) => s.t === 'bgm');
    bgm.current?.unlock(i === 0 ? (firstBgm?.t === 'bgm' ? firstBgm.track : null) : bgmAt(steps, i));
    const first = steps[i];
    const firstMedia = first?.t === 'film' && (withFilm || !seenFilm(first.id)) ? { motion: `film-${first.id}-1` as MotionId } : mediaAt(steps, Math.max(i, steps.findIndex((s) => s.t === 'video')));
    if (firstMedia && hasMotion(firstMedia.motion)) dual.current?.unlock(motionUrl(firstMedia.motion));
    const cur = steps[i];
    if (i === 0) {
      run(0);
      return;
    }
    // resuming: restore what was on screen — the still (if newer than the last motion), the
    // characters, the picture effect and Bluena's screen — then the motion behind them
    const before = steps.slice(0, i).reverse();
    const lastFx = before.find((s) => s.t === 'fx');
    if (lastFx?.t === 'fx') setFx(lastFx.fx);
    const lastScreen = before.find((s) => s.t === 'screen');
    if (lastScreen?.t === 'screen') {
      setScreen(lastScreen.open);
      setScreenImage(lastScreen.open ? lastScreen.image : undefined);
    }
    // M-R366: past the countdown, it is at the top right again
    const lastCount = before.find((s) => s.t === 'countdown');
    if (lastCount?.t === 'countdown') {
      const kept = Date.parse(stateRef.current.answers[WAIT_FROM_KEY] ?? '');
      setCountdown({ target: (Number.isFinite(kept) ? kept : Date.now()) + JOURNEY_WAIT_MS, text: lastCount.text, corner: true });
    }
    const lastBack = before.find((s) => s.t === 'still' || s.t === 'video' || s.t === 'loop' || s.t === 'bgvideo' || s.t === 'black' || s.t === 'mv');
    const onStill = lastBack?.t === 'still' || lastBack?.t === 'mv';
    // reopened in the lines after an MV: its last picture, without the song
    if (lastBack?.t === 'mv' && cur?.t !== 'mv') {
      mvOn.current = true;
      setMvShow({ id: lastBack.id, key: -1, silent: true });
      dual.current?.pauseAll();
      setReady(true);
    }
    // landing on a still step itself: that step puts its picture (and its shot) up — the one before, decoded late, must not
    // come back over it (it did: the cut's shot was lost and a speaker's close-up covered the plate)
    if (lastBack?.t === 'still' && cur?.t !== 'still') {
      // from black, once the picture is decoded (QA 12 R40: it came up in two or three frames); the motion behind is hidden
      const img = lastBack.image;
      if (lastBack.shot) setStillShots({ [img]: lastBack.shot });
      dual.current?.pauseAll();
      // a picture that comes late does not cover a scene the story already moved on to (QA 13 R44), and a very slow
      // one does not hold the story: after 4 s the lines start over black (R49)
      const gen = stillGen.current;
      let placed = false;
      const giveUp = setTimeout(() => {
        if (!placed) setReady(true);
      }, 4000);
      void loadStill(img).then(() => {
        placed = true;
        clearTimeout(giveUp);
        if (gen === stillGen.current) setStill(img);
        setReady(true);
      });
    }
    const lastSprite = before.find((s) => s.t === 'sprite' || s.t === 'video');
    if (lastSprite?.t === 'sprite') {
      setSprite(lastSprite.image);
      setTogether(!!lastSprite.together);
    }
    // the invitation card stays up after it opened (until the next motion)
    const lastCard = before.find((s) => s.t === 'invitation' || s.t === 'video' || s.t === 'arrive');
    if (lastCard?.t === 'invitation') setInvite(true);
    const lastTicket = before.find((s) => s.t === 'ticket' || s.t === 'still' || s.t === 'video' || s.t === 'loop' || s.t === 'bgvideo' || s.t === 'black' || s.t === 'arrive');
    if (lastTicket?.t === 'ticket' && !lastTicket.stamp && !lastTicket.flip) {
      setTicketArt({ dest: lastTicket.dest });
      setReady(true);
    }
    // the thread starts again from the line on screen (or the question being answered)
    let q = i - 1;
    while (steps[q]?.t === 'label' || steps[q]?.t === 'scene') q--;
    addLine(chatLine(cur, `s${i}`) ?? (steps[q] ? chatLine(steps[q], `s${q}`) : null));
    // a foreground over the motion behind (a 'fore' step since the last still or black)
    const lastFore = before.find((s) => s.t === 'fore' || s.t === 'still' || s.t === 'black' || s.t === 'arrive');
    setFore(lastFore?.t === 'fore' ? lastFore.layers : null);
    if (['video', 'bgvideo', 'black', 'bgm', 'loop', 'label', 'scene', 'set', 'magic', 'goto', 'still', 'sprite', 'fore', 'whiteout', 'wait', 'vanish', 'se', 'spark', 'fx', 'screen', 'pause', 'branch', 'invitation', 'mv', 'mvend', 'homestage', 'chatroom'].includes(cur.t) || (cur.t === 'spellbook' && 'intro' in cur)) {
      run(i);
      return;
    }
    // M-R395: reopened over the Saturn home or {bati}'s chat: they are the picture (drawn from the steps)
    if (homeStageAt(steps, i) || layerAt(steps, i, 'chatroom')) {
      setBlackout(false);
      setReady(true);
      return;
    }
    const m = mediaAt(steps, i);
    if (onStill) return; // the still covers the screen: no motion needed behind it
    if (m) playMedia(m.motion, m.loop, !m.loop, 0, m.rate ?? 1, null, 0, m.mode ?? 'cut', m.xfade ?? LOOP_XFADE);
    else {
      setBlackout(true);
      setReady(true);
    }
  };

  // the second journey's next chapter, straight from 〔…へ向かう〕: the sound is already awake
  // client 2026-12-02: day 3 on has no 〔はじめる〕 screen — the day starts at once; the sound wakes at the first tap
  // anywhere (lib/onboarding/audio.ts, the app-wide AudioUnlock), or is awake already from the tap that opened the day
  useEffect(() => {
    if (autoStart || plainStart) start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  // M-R421: a line said over the play goes on by itself (no tap)
  useEffect(() => {
    const s = steps[i];
    if (!started || s?.t !== 'say' || !s.play) return;
    const t = setTimeout(() => {
      if (iRef.current === i) run(i + 1);
    }, Math.max(2400, s.text.length * 120 + 1400));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, started]);
  const next = () => {
    // a voice still playing fades out quickly (no click) and its dip of the music ends with it (lib/onboarding/tap.ts)
    voice.current?.stop(TAP_FADE);
    fadeLongSfx();
    run(iRef.current + 1);
  };
  // a tap on a line (client 2026-11-28, replacing 2026-10-28's "always heard to the end"): the first tap shows the rest
  // of the words, the next goes on even while the voice plays — only a line marked `listen` waits for it
  const sayStep = step?.t === 'say' ? step : null;
  // never stuck behind a voice that did not come or did not end: a voice that never starts lets the tap through after
  // 4 s + 0.26 s a character, one that started after its own length + 1 s
  const [waitOver, setWaitOver] = useState(false);
  const waitTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    setWaitOver(false);
    clearTimeout(waitTimer.current);
    if (steps[i]?.t !== 'say') return;
    waitTimer.current = setTimeout(() => setWaitOver(true), 4000 + (steps[i] as { text: string }).text.length * 260);
    return () => clearTimeout(waitTimer.current);
    // from 〔続きから〕 too, not from when the page opened (QA 13 R47)
  }, [i, steps, started]);
  useEffect(() => {
    const d = voice.current?.duration() ?? 0;
    if (!talking || !d || steps[iRef.current]?.t !== 'say') return;
    clearTimeout(waitTimer.current);
    waitTimer.current = setTimeout(() => setWaitOver(true), (d + 1) * 1000);
  }, [talking, steps]);
  const mustWait = !!sayStep && (talking || voiceLoading) && !waitOver && !muted && mix.voice > 0 && !!sayStep.listen;
  const tapLine = () => {
    // only a line types in: a caption in the thread goes on at once (the typing state of the line before stayed
    // behind and swallowed every tap after 「OBOLONが現れた」, client 2026-10-28)
    const act = tapAction({ say: !!sayStep, revealing: !!sayStep && !reveal.current.done, voice: (talking || voiceLoading) && !muted && mix.voice > 0, listen: !!sayStep?.listen, waitOver });
    if (act === 'reveal') return reveal.current.finish();
    if (act === 'wait') return;
    next();
  };

  // a line marked `afterVideo` (day 1's 「oboloとは、、、」, client 2026-11-29): once its words are all shown and its voice has
  // ended, the story goes on by itself when the background motion has played to its end — no tap for the darkening
  // (a tap before still goes on at once)
  const afterVideo = !!sayStep?.afterVideo;
  useEffect(() => {
    if (!afterVideo) return;
    const at = i;
    const shown = Date.now();
    const t = setInterval(() => {
      if (iRef.current !== at) return clearInterval(t);
      const spoken = !talkingRef.current && !voiceLoadingRef.current && Date.now() - shown > 1500;
      if (spoken && reveal.current.done && bgDoneRef.current) {
        clearInterval(t);
        next();
      }
    }, 250);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [afterVideo, i]);

  // what today's atelier steps made (the fly choice shows these cards)
  const atelierWorks = useRef<AtelierWork[]>([]);
  const flyable = atelierWorks.current.filter((w) => w.status === 'ready' && w.saved && !w.flown && ['voice', 'art', 'song', 'video', 'radio'].includes(w.kind));
  /** M-R401 / M-R403: the making's flags remembered for the script (atelierReport); the first ready work of the kind */
  const reportMade = (kind: ReportKind, works: AtelierWork[]) => {
    const flags = atelierReport(kind, works, (k) => stateRef.current.answers[k] ?? varsRef.current.story?.[k], stateRef.current.answers);
    for (const [k, val] of Object.entries(flags)) remember(k, val);
    const made = readyOf(kind, works);
    // M-R407: the day-5 song's id — what KIMORIN⭐︎ sings again when asked (the 'feat' step); the art's title and the
    // song's lyrics — what {bati}'s movie story plans (D07-S004) and the book are made from
    if (kind === 'song' && made?.ref?.songId) remember(FEAT_SONG_KEY, made.ref.songId);
    if (kind === 'song' && (made?.text || made?.prompt)) remember(LYRICS_KEY, (made.text || made.prompt).slice(0, 300));
    if (kind === 'art' && made?.title) remember(ART_TITLE_KEY, made.title.slice(0, 60));
    return made;
  };
  /**
   * M-R407 (D06-S006 〔歌ってもらう〕): the KIMORIN⭐︎ version made in the background — the job is asked for and polled
   * while the story goes on; once it is done, f_d06_feat_ready (D06-S008 hands it over then; otherwise the next
   * morning, D07-S001). The review page (no account) only waits a little. TODO(mana): free for now
   */
  const startFeat = () => {
    const songId = stateRef.current.answers[FEAT_SONG_KEY] ?? varsRef.current.story?.[`d5.${FEAT_SONG_KEY}`];
    const ready = () => remember(FEAT_READY_KEY, 'true');
    if (atelierTest || !songId) {
      if (atelierTest) setTimeout(ready, 8000);
      return;
    }
    const api = getApi();
    void api
      .songFeatKimorin(songId)
      .then(async (job) => {
        for (let k = 0; k < 120 && job.status !== 'done' && job.status !== 'failed'; k++) {
          await new Promise((r) => setTimeout(r, 5000));
          job = await api.getJob(job.id).catch(() => job);
        }
        if (job.status === 'done') ready();
      })
      .catch(() => undefined);
  };
  /** the fly of a story's first work (the atelier's makers.fly, outside its chat) */
  const flyCtx = useMemo(() => ({ live: getApi().mode === 'live', me: null, partner: { name: '', isBati: true }, mercury: { bury: () => undefined, release: () => undefined } }), []);
  const atelierStory = (mode: AtelierStory['mode'], more: Partial<AtelierStory>): AtelierStory => ({
    mode,
    fill: (t) => fill(t, v),
    voice: (who, t) => (who === 'バティ' ? batiLine(t, v.batiSpeech) : t),
    test: atelierTest,
    speaker: (who) => ({
      name: speakerName(who as Speaker, v),
      avatar: who === 'バティ' ? v.batiImage : who === 'バティ2' ? v.bati2Image : ((who === 'KIMORIN' && kimorinAvatar) || AVATARS[who as Speaker])?.src,
    }),
    // Bluena is handed over on the morning of day 3 (D04-S002); a later day's answers stand for it when the flag was lost
    bluena: stateRef.current.answers.f_d04_bluena === 'true' || v.story?.['d3.f_d04_bluena'] === 'true' || Object.keys(v.story ?? {}).some((k) => /^d[4-9]\./.test(k)),
    ...more,
  });

  const choose = (key: string, label: string, goto?: string) => {
    const a = { ...stateRef.current.answers, [key]: label };
    stateRef.current = { ...stateRef.current, answers: a };
    setAnswers(a);
    // M-R403: 〔使う〕 with no mana left in the gem → the option's `short` label ({bati}「マナジェムが、光らなくなっちゃった……。」)
    const opt = step?.t === 'choice' ? step.options.find((o) => o.label === label) : undefined;
    if (opt?.short && !atelierTest) {
      const at = iRef.current;
      const short = opt.short;
      void getApi()
        .wallet()
        .then((w) => (iRef.current === at ? run(labelIndex(steps, w.manaBalance > 0 ? (goto ?? '') : short)) : undefined))
        .catch(() => iRef.current === at && run(goto ? labelIndex(steps, goto) : at + 1));
      return;
    }
    run(goto ? labelIndex(steps, goto) : iRef.current + 1);
  };

  const interactiveTap = step && (step.t === 'caption' || step.t === 'say' || step.t === 'letter' || step.t === 'notice' || step.t === 'arrive');
  const chatOn = !!(started && log.length > 0 && step && (chatLine(step, '') || ['action', 'choice', 'name', 'batiname', 'neoname', 'eggvoice'].includes(step.t) || (step.t === 'wait' && step.keepChat)));
  const chatEntries = log.map((e): ChatEntry => (e.kind === 'them' ? { ...e, name: speakerName(e.who, v), text: sayText(e.who, e.text, v), avatar: e.who === 'バティ' && v.batiImage ? { src: v.batiImage } : e.who === 'バティ2' && v.bati2Image ? { src: v.bati2Image } : (e.who === 'KIMORIN' && kimorinAvatar) || AVATARS[e.who] } : { ...e, text: fill(e.text, v) }));
  if (chatOn && step) lastChat.current = { entries: chatEntries, bottom: chatBottom(step) };
  useEffect(() => {
    if (chatWas.current && !chatOn) {
      setChatLeaving(true);
      const t = setTimeout(() => setChatLeaving(false), 320);
      chatWas.current = chatOn;
      return () => clearTimeout(t);
    }
    chatWas.current = chatOn;
    if (chatOn) setChatLeaving(false);
  }, [chatOn]);
  // --- the side-by-side talk (会話の画面, client M-R251: every conversation in this form) ---
  const spriteNames = (Array.isArray(sprite) ? sprite : sprite ? [sprite] : []).filter((x): x is string => !!x);
  const charsOnStage = spriteNames.filter((n) => speakerOfSprite(n));
  // your look: none on day 1 and on day 2 until it is made on the Moon (M-R249: first person until then)
  const lookUrl = answers.look ?? (noOwnLook ? undefined : (v.lookStandee ?? v.look));
  const lookMade = !!answers.look || (!noOwnLook && (lookStepAt >= 0 ? i > lookStepAt : !!(kimorinRobe || v.story?.['d2.look'])));
  // the talk look made for you (its faces) unless a new look was made today; else the standee, else the look itself
  const selfTalkLook = !answers.look && lookMade && v.talkLook ? v.talkLook : storySelfLook(lookUrl, lookMade);
  const threadEntries = log;
  // where this scene starts (the row is the ones in it)
  let sceneFrom = i;
  // (a new scene, the stage emptied, arriving at a new place or flying: the ones left behind are not in the row there)
  const fresh = (x: Step | undefined) => !!x && (x.t === 'scene' || x.t === 'arrive' || (x.t === 'sprite' && !x.image) || (x.t === 'still' && /^s\/(arr-|rocket-)/.test(x.image)));
  while (sceneFrom > 0 && !fresh(steps[sceneFrom])) sceneFrom--;
  const talkSays = step?.t === 'say' ? step : null;
  const { people: talkPeople, sprites: talkSprites } = storyPeople({
    onStage: charsOnStage,
    entries: threadEntries,
    inScene: (e) => Number(e.id.replace(/^s/, '').split('~')[0]) >= sceneFrom,
    // (who spoke from the rocket's screen was not here: they do not join the row when it closes)
    sceneSpeakers: (() => {
      let onScreen = false;
      return steps.slice(sceneFrom, i).flatMap((s) => {
        if (s.t === 'screen') onScreen = !!s.open;
        return s.t === 'say' && !(onScreen && s.who === 'MONBAN') ? [s.who] : [];
      });
    })(),
    speaking: talkSays?.who ?? null,
    v,
    self: selfTalkLook,
    name: v.neo || v.name || 'あなた',
    speakerName: (who) => speakerName(who, v),
    kimorinSprite: kimorinLook ?? (kimorinRobe ? 'kimorin-sun' : 'kimorin-i'),
    // MONBAN on the rocket's screen speaks from it (he is not in the cabin)
    heard: [...(screen || (still && MONBAN_HEARD_STILLS.has(still)) ? ['MONBAN'] : []), ...(still && OBOLON_HEARD_STILLS.has(still) ? ['OBOLON'] : [])],
  });
  const talkItems = storyItems({
    entries: chatOn ? threadEntries : [],
    gen: logGen,
    sprites: talkSprites,
    text: (e) => sayText(e.who, e.text, v),
    // the script's own pose for a line (〔表情〕 by hand); a face step on {bati} until the next scene
    expr: (e) => {
      const k = Number(e.id.replace(/^s/, '').split('~')[0]);
      const st = steps[k];
      if (st?.t === 'say' && st.expr) return st.expr;
      if (e.who === 'バティ') return expressions['@bati'];
      return undefined;
    },
    people: talkPeople,
    // M-R487: the slow lines of the 88-yen stretch
    slow: (e) => {
      const st = steps[Number(e.id.replace(/^s/, '').split('~')[0])];
      return st?.t === 'say' && !!st.slow;
    },
    // the directed scene: the shot and moves from each line, the script's own shot / move by hand
    direct: (e) => {
      const st = steps[Number(e.id.replace(/^s/, '').split('~')[0])];
      return st?.t === 'say' && (st.shot || st.move) ? { shot: st.shot, move: st.move } : undefined;
    },
  });
  // on while the thread is (not under a picture choice, which covers the screen), and through the short waits between
  // lines while someone stands on stage (a vanish, a flash)
  const talkHidden = chatOn && step?.t === 'choice' && !!step.pics;
  // client 2026-12-11 (アニメ映画のように): the talk as a film — the one speaking large, bust-up, the scene behind soft; each
  // new speaker a cut to the other side (shot / reverse shot). The newest line of this scene decides the shot: your own
  // line shows you (once you have a look), else the one you talk to, listening (first person).
  const filmShot: FilmShot | null = (() => {
    // (the newest line on screen — the subtitles show it — even one from just before this scene began)
    const inScene = talkItems;
    const lastIt = inScene[inScene.length - 1];
    if (!lastIt) return null;
    const has = (id: string) => talkPeople.some((p) => p.id === id && !!p.look && !p.offstage);
    if (lastIt.who === 'me') {
      if (selfTalkLook && has('me')) return { ids: ['me'], talking: false, key: `me:${lastIt.id}` };
      const them = [...inScene].reverse().find((it) => it.who !== 'me' && has(it.who));
      return them ? { ids: [them.who], talking: false, listen: true, key: `l:${them.who}` } : null;
    }
    const ids = (filmJoint(lastIt.who) as string[]).map(talkId).filter(has);
    if (!ids.length) return null;
    const voiceWho = talking && talkSays ? talkId(talkSays.who) : null;
    return { ids, talking: !!voiceWho && ids.includes(voiceWho), face: lastIt.faces?.[0]?.face, pose: lastIt.pose, key: ids.join('+') };
  })();
  // shot / reverse shot: the first to speak in the scene on the left, the next on the right, and so on
  const filmSides = (() => {
    const order: string[] = [];
    for (const it of talkItems) {
      const id = it.who === 'me' ? 'me' : talkId(it.who);
      if (!order.includes(id)) order.push(id);
    }
    return (id: string): 'l' | 'r' => (id === 'me' ? 'r' : order.filter((x) => x !== 'me').indexOf(id) % 2 === 1 ? 'r' : 'l');
  })();
  // D08-S002: the mana table is up from its 'manatable' open step until the next one (within the scene)
  const manaTable = (() => {
    for (let k = Math.min(i, steps.length - 1); k >= 0; k--) {
      const x = steps[k];
      if (x.t === 'manatable') return x.open;
      if (x.t === 'scene') return false;
    }
    return false;
  })();
  // the stage of this scene (lib/onboarding/stage.ts): days 1–2 the story's own close-ups, day 3 on the side-by-side row
  const sceneNow = sceneIdAt(steps, i);
  const stage = stageOf(sceneNow);
  const cinema = stage === 'cinema';
  // the Earth temple's lights: not over black, a film or the white
  // day 1 (client 2026-11-27): as before the cinema — the motion plays on, the first chat bubbles over it, the camera
  // moves on the picture; nobody is cut out and brought forward
  const film = stage === 'film';
  /** the story's own staging (film or cinema), not the side-by-side row */
  const ownStage = cinema || film;
  // the cinema's push for this line, from the same reading of the line as the directed row (a shout / a muse)
  const cineKind = cinema && talkSays ? lineKind(sayText(talkSays.who, talkSays.text, v)) : null;
  const cineShot = cineKind === 'shout' ? 'punch' : cineKind === 'muse' ? 'push' : null;
  // M-R395: the Saturn home (D04-S003) and {bati}'s chat (D04-S004) up behind the lines
  const homeNow = homeStageAt(steps, i);
  const chatRoom = layerAt(steps, i, 'chatroom');
  // the row's background: the scene's plate (made for the figures' size) or the still with its cast painted out
  // (none over the Saturn home or {bati}'s chat: they are the picture, M-R395)
  const plate = !ownStage && !homeNow && !chatRoom ? plateFor(sceneNow, still) : undefined;
  const [plateAspect, setPlateAspect] = useState(0.5625);
  useEffect(() => {
    if (!plate) return;
    const im = new Image();
    im.onload = () => setPlateAspect(im.naturalWidth / im.naturalHeight);
    im.src = plateUrl(plate.image);
  }, [plate]);
  // client 2026-12-11 (背景を AC の絵のタッチに / 喋るキャラが替わるたびにアングルを替える): a repainted place's plate,
  // the angle of whoever spoke last while this still is up (between lines it stays on that speaker's side)
  if (sayStep && still) acWho.current = { still, who: sayStep.who ?? null };
  else if (acWho.current.still !== still) acWho.current = { still, who: null };
  const cleanStill = (img: string) => {
    const ac = ownStage ? null : acBackdrop(img, img === still ? acWho.current.who : null);
    if (ac) return ac;
    return !ownStage && STILL_CLEAN[img] ? STILL_CLEAN[img] : img;
  };
  // a one-picture cut (the 88-yen stretch, the Sun): the picture alone, sharp; the row steps aside (names stay on the lines)
  const cutNow = !ownStage && isCutStill(still);
  // the per-speaker backgrounds (s/bg-*, M-R472) are painted to sit behind a medium shot: kept sharp, not blurred to mud
  const speakerPlate = !!still && (/^s\/bg-/.test(still) || (!ownStage && !!acBackdrop(still)));
  // the lines are said on a planet's home (its stage set behind the row)
  const onHomeStage = !!homeStageAt(steps, i);
  const speakerBack = !ownStage && speakerPlate;
  const sharpBack = !!plate || cutNow || speakerBack || still === 's/moon-wall-monban' || (!!still && !!STILL_CLEAN[still] && !ownStage);
  // (not over a one-picture cut, nor while the egg's mic fills the low half)
  const filmOn = !cutNow && step?.t !== 'eggvoice' && (!!filmShot || talkItems.length > 0);
  const ambientPlanet = !ownStage && !homeNow && !chatRoom ? planetOf(sceneNow, still) : null;
  const lineMode = linesOf(sceneNow, stage, subsFlag);
  /** the 'bowl' step's making, drawn at the water bowl (BowlKororin) or in {bati}'s chat (StoryBatiChat, M-R395) */
  const bowlProps = (b: Extract<Step, { t: 'bowl' }>): BowlMakingProps => {
    const line = (w: BowlSay) => (w === 'retry' ? b.retry : w === 'sing' ? b.sing : w === 'praise' ? (b.praise ?? b.made) : w === 'made' ? b.made : b.flown[w]);
    const face = (who: Speaker) => (who === 'バティ' ? (v.batiFaces?.smile ?? v.batiImage) : spriteUrl(who === 'OBOLON' ? 'obolon' : 'kimorin-sun'));
    return {
      test: atelierTest,
      // M-R386: several dachi chosen (story value f_dachi_count) → OBOLON's 「ダチのもとへ」, else 「{inviter}のもとへ」
      manyDachi: Number(answers.f_dachi_count ?? v.story?.f_dachi_count ?? 0) > 1,
      autoFirst: !!b.autoFirst,
      praise: !!b.praise,
      ...(b.example ? { example: sayText('バティ', b.example, v) } : {}),
      lineOf: (w) => {
        const l = line(w);
        return { name: speakerName(l.who, v), text: sayText(l.who, l.text, v), face: face(l.who), bati: l.who === 'バティ' };
      },
      // its lines are said the story's one way (speakLine: pre-made, or {bati}'s made at once)
      say: (w) => {
        if (w !== 'sing') speakLine(line(w), true);
      },
      onWords: (t) => {
        remember('kororinWords', t.slice(0, 100));
        // M-R389: the kororin's words kept quietly on the ボイス魔法 page (the book appears on day 4)
        keepWordSpell('voice', t, atelierTest);
      },
      onFlown: (scope) => {
        remember('f_d04_colorin', 'true');
        remember(SEND_SCOPE_FLAGS.saturn.key, scope);
        remember(`f_send_scope_${scope}`, 'true');
        // the kororin is taught by making one here: the Moon home's OBOLON sheet for it (atelier 'voice') is not shown
        try {
          const k = 'obolo.atelier.taught';
          localStorage.setItem(k, JSON.stringify([...new Set([...(JSON.parse(localStorage.getItem(k) ?? '[]') as string[]), 'voice'])]));
        } catch {
          /* no memory on this device */
        }
        if (!atelierTest) void getApi().saveSysStory({ atelier_voice: '1' }).catch(() => undefined);
      },
      onDone: () => {
        voice.current?.stop();
        run(iRef.current + 1);
      },
    };
  };
  const talkOn = !chatRoom && !ownStage && started && !!step && (chatOn || (charsOnStage.length > 0 && (['wait', 'vanish', 'spark'].includes(step.t) || (step.t === 'spellbook' && 'intro' in step))));
  const sysNow = chatOn && step && chatLine(step, '')?.kind === 'sys' ? log[log.length - 1] : null;
  const talkDock = Math.max(84, chatOn && step ? chatBottom(step) : 30);
  // Keep the question visible while the visitor answers it (e.g. "お前の名前は？" above the name field).
  let pk = i - 1;
  while (steps[pk]?.t === 'label' || steps[pk]?.t === 'scene') pk--;
  const prev = steps[pk];
  const prompt =
    step && ['choice', 'name', 'action', 'egg', 'batiname', 'age', 'neoname', 'eggvoice'].includes(step.t) && !(step.t === 'choice' && step.prompt) && prev?.t === 'say' ? prev : null;
  // the cast standing over the scene; in the cinema one who speaks without standing there comes up close all the same
  // (their plain picture added for the line: the others step back)
  let castNames = sprite ? (Array.isArray(sprite) ? sprite : [sprite]).map((n) => (talkOn && n && (speakerOfSprite(n) || n === '@me') ? '' : n)) : [];
  let castSpeaking = speakerSprite(step?.t === 'say' ? step.who : prompt?.who, spriteNames);
  if (cinema && talkSays && castSpeaking === OFFSTAGE && !blackout && !screen && !inFilm && !shotSpec(still)?.cast?.includes(talkId(talkSays.who)) && !(talkId(talkSays.who) === 'KIMORIN' && !lookBefore(i - 1))) {
    const pic = cinemaSprite(talkSays.who);
    if (pic && spriteSrc(pic)) {
      castNames = [...castNames, pic];
      castSpeaking = pic;
    }
  }

  return (
    <MicAllowed.Provider value={!textOnly}>
    <div className="fixed inset-0 z-[100] select-none overflow-hidden bg-black text-white" style={{ fontFamily: SERIF }} onPointerDownCapture={() => started && unlockSfx()} onClickCapture={swallowClick}>
      {/* motions and stills fill a phone the same way (cover); on wider screens (iPad) both sit whole over the blurred
          backdrop — the picture no longer changes size between a motion and a still (QA 5 N6). Any phone counts as a
          phone: Safari's bars make its screen wider than 9:16, which left a gap on both sides (client 2026-10-29) */}
      {/* chapter check (client 2026-12-11): on a wide screen a still sat whole over the blurred backdrop with hard straight
          edges — the picture's own box now, centred, its sides feathered into the backdrop (as the rocket films, R81).
          Client 2026-12-11: a still whose people stand low (the Sun's two small backs) keeps above the line box on a phone
          held sideways (story-low: STILL_LOW) */}
      <style>{'.story-fit{object-fit:cover}@media (min-aspect-ratio: 3/4){.story-fit{object-fit:contain}img.story-still{left:0;right:0;width:auto;max-width:100%;margin:0 auto;-webkit-mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent);mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent)}}@media (orientation: landscape) and (max-height: 560px){img.story-still.story-low{height:58%;bottom:auto;-webkit-mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent),linear-gradient(180deg,#000 78%,transparent);-webkit-mask-composite:source-in;mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent),linear-gradient(180deg,#000 78%,transparent);mask-composite:intersect}}'}</style>
      {/* blurred backdrop so 9:16 motions fill wider screens (iPad) without cropping */}
      {backdrop && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={backdrop} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-2xl" aria-hidden />
      )}
      {/* the background layers move with the camera (〔カメラ：寄る／揺れ〕) */}
      {/* cinema: a speaker who stands in the film itself gets the camera's push on the film (MOTION_CAST) */}
      <Camera move={cinema && inFilm?.focus ? 'in' : (cam?.move ?? null)} focus={cinema && inFilm?.focus ? inFilm.focus : cam?.focus}>
      {/* double-buffered motion videos (see DualVideo) */}
      <div className="absolute inset-0 z-0">
        {[videoA, videoB].map((ref, k) => (
          <video
            key={k}
            ref={ref}
            className="story-fit absolute inset-0 h-full w-full"
            playsInline
            preload="auto"
            muted={muted}
            disablePictureInPicture
            controls={false}
            onContextMenu={(e) => e.preventDefault()}
          />
        ))}
      </div>
      {placeholder !== null && <MotionPlaceholder motion={placeholder} />}
      {/* to black at once, back from black softly (QA 11 R36) */}
      <div className={`pointer-events-none absolute inset-0 z-[4] bg-black transition-opacity ${blackout ? 'opacity-100' : 'opacity-0'}`} style={{ transitionDuration: blackout ? `${blackFade}s` : '0.7s' }} aria-hidden />
      <div className={`pointer-events-none absolute inset-0 z-[7] bg-white transition-opacity duration-[2600ms] ease-in-out ${white ? 'opacity-100' : 'opacity-0'}`} aria-hidden />
      {/* the still before (during a cross-fade) and the still now, keyed by picture: the one before is the same <img>
          left in place, and a still's animation is set once, when it comes in (QA 10 R27) */}
      {[...(under && under.image !== still ? [under.image] : []), ...(still ? [still] : [])].map((img) => {
        const spec = ownStage ? shotSpec(img) : null;
        // a still-based cut: the camera moves on the picture (its mouth layer moves with it)
        if (spec)
          return (
            <div key={img} className="pointer-events-none absolute inset-0 z-[2]" style={img === still ? { animation: spec.enter ? undefined : stillAnim } : undefined} aria-hidden>
              <ShotView
                src={stillUrl(img)}
                spec={spec}
                resolve={shotSrc}
                under={img !== still}
                mouth={
                  img === still && STILL_MOUTH[img] && !sprite ? (
                    <StillMouth url={stillMouthUrl(img)} talking={talking && sayStep?.who === STILL_MOUTH[img]} level={voiceLevel} className="pointer-events-none absolute inset-0 h-full w-full" />
                  ) : undefined
                }
              />
            </div>
          );
        // eslint-disable-next-line @next/next/no-img-element
        if (!ownStage && acBackdrop(img))
          return <AcPlate key={img} src={stillUrl(cleanStill(img))} className={`story-fit story-still pointer-events-none absolute inset-0 z-[2] h-full w-full${STILL_LOW.has(img) ? ' story-low' : ''}`} style={img === still ? { animation: stillAnim } : undefined} />;
        return <img key={img} src={stillUrl(cleanStill(img))} alt="" className={`story-fit story-still pointer-events-none absolute inset-0 z-[2] h-full w-full${STILL_LOW.has(img) ? ' story-low' : ''}`} style={img === still ? { animation: stillAnim } : undefined} aria-hidden />;
      })}
      {still && STILL_MOUTH[still] && !sprite && !(ownStage && shotSpec(still)) && (
        <StillMouth
          url={stillMouthUrl(still)}
          talking={talking && sayStep?.who === STILL_MOUTH[still]}
          level={voiceLevel}
          className="story-fit story-still pointer-events-none absolute inset-0 z-[2] h-full w-full"
        />
      )}
      {stillOut && (
        <div
          key={stillOut.key}
          className="pointer-events-none absolute inset-0 z-[2]"
          style={{ animation: `stillOut ${stillOut.sec}s ease-in-out forwards` }}
          aria-hidden
        >
          {ownStage && shotSpec(stillOut.image) ? (
            <ShotView src={stillUrl(stillOut.image)} spec={shotSpec(stillOut.image)!} resolve={shotSrc} under />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={stillUrl(cleanStill(stillOut.image))} alt="" className={`story-fit story-still absolute inset-0 h-full w-full${STILL_LOW.has(stillOut.image) ? ' story-low' : ''}`} />
          )}
        </div>
      )}
      {fore && !still && FOREGROUNDS[fore] && (
        // a soft fade in when it comes (client 2026-12-02: KIMORIN's back appears as the screen comes up from the dark)
        <div key={fore} className="pointer-events-none absolute inset-0 z-[3]" style={{ animation: 'stillIn 0.7s ease-out both' }} aria-hidden>
          <ForegroundView layers={FOREGROUNDS[fore]} />
        </div>
      )}
      <style>{'@keyframes stillIn{from{opacity:0}to{opacity:1}}@keyframes stillOut{from{opacity:1}to{opacity:0}}'}</style>
      </Camera>
      {mvShow && (
        <MvPlayer
          key={mvShow.key}
          mv={MVS[mvShow.id]}
          muted={muted}
          silent={mvShow.silent}
          poses={mvPoses}
          hands={mvHands}
          onHold={() => {
            if (steps[iRef.current]?.t === 'mv') run(iRef.current + 1);
          }}
          onEnd={() => {
            mvEnded.current = true;
            if (steps[iRef.current]?.t === 'mvend') run(iRef.current + 1);
          }}
        />
      )}
      {!sprite && autoStandee && !talkOn && (
        <Cast names={[autoStandee]} src={(n) => spriteSrc(n) ?? null} speaking={autoStandee} talking={talking} expressions={sayExpressions({}, [autoStandee])} mirror={sayMirror([autoStandee])} level={voiceLevel} react={sayReact} slot={spriteSlot} cinema={cinema} shot={cineShot} clearBack={speakerPlate} homeBack={onHomeStage} />
      )}
      {sprite && (
        // a wrapper of its own so the 'vanish' step can fade the whole cast into light
        <div className="pointer-events-none absolute inset-0 z-[4]" style={vanish ? { animation: `castVanish ${vanish}s ease-in forwards` } : undefined}>
        <Cast
          names={castNames}
          src={(n) => spriteSrc(n) ?? null}
          speaking={castSpeaking}
          talking={talking}
          expressions={sayExpressions(expressions, castNames.filter(Boolean))}
          mirror={sayMirror(castNames.filter(Boolean))}
          level={voiceLevel}
          react={sayReact}
          // client 2026-12-11 (アニメ映画のように): no more side by side with the speaker a little bigger — the one
          // speaking alone, close (the step's `together` is no longer followed)
          slot={spriteSlot}
          cinema={cinema}
          shot={cineShot}
          together={false}
          clearBack={speakerPlate} homeBack={onHomeStage}
        />
        </div>
      )}
      {answerMoon && (
        <div
          data-testid="answer-moon"
          className="pointer-events-none absolute inset-0 z-[5] transition-opacity duration-500 ease-out"
          style={{ opacity: answerMoon.leaving ? 0 : 1, animation: answerMoon.leaving ? undefined : 'shotFade 0.9s ease-out' }}
          aria-hidden
        >
          <ShotView src={stillUrl(ANSWER_MOON_PLATE)} spec={ANSWER_MOON} resolve={(n) => (n === ME_LAYER ? answerMoon.look : null)} />
        </div>
      )}
      {smoke > 0 && <Smoke key={smoke} />}
      {motes > 0 && <Motes count={motes} />}
      {cutin && spriteSrc(cutin) && <CutIn key={cutin} url={spriteSrc(cutin)!} onDone={() => setCutin(null)} />}
      {spark && <Spark key={spark} url={stillUrl(spark)} />}
      <FxLayer fx={fx} bati={v.bati} />
      <BluenaScreen open={screen} image={screenImage} />
      {overlayCaption && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[calc(18vh+env(safe-area-inset-bottom))] z-[6] flex animate-[fadeUp_0.8s_ease-out] justify-center">
          <Telop text={fill(overlayCaption, v)} />
        </div>
      )}

      {started && (
        <div
          className={`pointer-events-none absolute inset-0 z-[5] flex items-center justify-center bg-black transition-opacity duration-700 ${ready || placeholder !== null ? 'opacity-0' : 'opacity-100'}`}
          aria-hidden
        >
          {/* client 2026-12-02: no glowing dot while the first picture loads — just black */}
        </div>
      )}

      {/* the opening film (signal) plays whole: no skip (client 2026-10-29) */}
      {started && step?.t === 'film' && step.id !== 'signal' && (
        <button
          onClick={endFilm}
          className="absolute bottom-[calc(28px+env(safe-area-inset-bottom))] right-4 z-[60] rounded-full border border-white/30 bg-black/40 px-4 py-1.5 text-xs tracking-[0.3em] text-white/80 backdrop-blur"
          style={{ fontFamily: '"Shippori Mincho", serif' }}
        >
          スキップ
        </button>
      )}
      {/* the talk over the scene: the ones in it stand side by side low on the screen (you at the right from the Moon's
          look on; before it, first person), at most two bubbles over their heads; a tap goes on (the words first), a
          drag down goes back through the thread */}
      {talkOn && (
        <div className="absolute inset-0 z-[10] flex flex-col transition-opacity duration-300" style={talkHidden ? { opacity: 0, pointerEvents: 'none' } : undefined}>
          {/* a still that already shows them goes soft behind them (depth of field) */}
          {filmOn && plate && (
            // the planet's home plate, drawn here (not by the row) so the film's figures stand in front of it
            !ownStage && acBackdrop(still) ? (
              // client 2026-12-11: a repainted place — its AC plate, the angle of the one speaking (soft cut between angles)
              <AcPlate src={stillUrl(cleanStill(still!))} className="pointer-events-none absolute inset-0 h-full w-full" style={{ filter: FILM_BACK_SOFT }} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={plateUrl(plate.image)} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" style={{ filter: FILM_BACK }} aria-hidden />
            )
          )}
          {filmOn && !plate && still && !(ownStage && shotSpec(still)) && (
            // client 2026-12-11 (a phone on its side, an iPad): the still sits whole in its 9:16 box with dark sides —
            // in the film it is only the soft scene behind the speaker, so it covers the screen there
            <>
              <style>{'.film-wide{display:none}@media (min-aspect-ratio: 3/4){.film-wide{display:block}}'}</style>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={stillUrl(cleanStill(still))} alt="" className="film-wide pointer-events-none absolute inset-0 h-full w-full object-cover" style={{ filter: FILM_BACK }} aria-hidden />
            </>
          )}
          <div
            className="pointer-events-none absolute inset-0 transition-[backdrop-filter,background] duration-500"
            style={
              filmOn && filmShot
                ? // the film: the scene behind softly out of focus and a little dim (depth of field), never a dark smear;
                  // the per-speaker plates and the clean stills keep only a breath of softness
                  { backdropFilter: sharpBack ? FILM_BACK_SOFT : FILM_BACK, WebkitBackdropFilter: sharpBack ? FILM_BACK_SOFT : FILM_BACK, background: 'radial-gradient(ellipse at 50% 40%, transparent 45%, rgba(4,6,20,.28) 100%)' }
                : !filmOn && !sharpBack && (talkPeople.some((p) => !p.offstage && !p.self && p.look) || (selfTalkLook && chatOn))
                  ? { backdropFilter: stillShowsAny(still, talkPeople) ? 'blur(6px) brightness(0.6)' : 'blur(3px) brightness(0.7)', WebkitBackdropFilter: stillShowsAny(still, talkPeople) ? 'blur(6px) brightness(0.6)' : 'blur(3px) brightness(0.7)' }
                  : undefined
            }
            aria-hidden
          />
          {filmOn && <StoryFilm people={talkPeople} shot={filmShot} level={voiceLevel} side={filmSides} />}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[34%] bg-gradient-to-t from-black/60 via-black/25 to-transparent" aria-hidden />
          <TalkScene
            transparent
            skin="story"
            lines={lineMode}
            plate={plate && !filmOn ? { src: !ownStage && acBackdrop(still) ? stillUrl(cleanStill(still!)) : plateUrl(plate.image), floorY: plate.floorY, horizonY: plate.horizonY, skyMask: plate.skyMask ? plateUrl(plate.skyMask) : undefined, aspect: plateAspect } : undefined}
            // the living background (day 3 on, the row only): paused while a picture choice covers the talk
            // (the film: no living sky laid over the framed figures — it cut their heads off)
            ambient={ambientPlanet && !filmOn ? { planet: ambientPlanet, sceneId: sceneNow, still, paused: talkHidden } : undefined}
            selfName={v.neo || v.name || undefined}
            noMute
            listening={listening}
            tapThrough
            hint={false}
            // the egg's held mic fills the low half: only the words stay (the row steps aside meanwhile)
            // (the film: everyone framed by StoryFilm, the row only says the words)
            people={cutNow || filmOn ? talkPeople.map((p) => ({ ...p, offstage: true, ...(p.self ? { look: null, views: undefined } : {}) })) : step?.t === 'eggvoice' ? talkPeople.map((p) => (p.self ? p : { ...p, offstage: true })) : talkPeople}
            items={talkItems}
            dock={talkDock}
            top={44}
            voice={{ who: talking && talkSays ? talkId(talkSays.who) : null, level: voiceLevel }}
            stageStyle={vanish ? { animation: `castVanish ${vanish}s ease-in forwards` } : undefined}
            onTap={() => {
              if (step && chatLine(step, '')) tapLine();
            }}
          />
          {sysNow && (
            <div key={sysNow.id} className="pointer-events-none absolute inset-x-0 top-[15%] z-[11] px-6">
              <SysLine text={fill(sysNow.text, v)} />
            </div>
          )}
          {step && chatLine(step, '') && !mustWait && <Cue />}
        </div>
      )}
      {/* tap layer for dialogue */}
      {/* the thread: a line is tapped through anywhere (the newest finishes typing first) */}
      {started && step && chatLine(step, '') ? (
        !talkOn && 
        <button className="absolute inset-0 z-10 cursor-default" aria-label="つぎへ" {...fastTap(tapLine)} />
      ) : (
        started && interactiveTap && <TapLine key={i} step={step} vars={v} onNext={next} />
      )}
      {started && manaTable && <StoryManaTable />}
      {ticketArt && <TicketArt dest={ticketArt.dest} leaving={ticketArt.leaving} stamped={(id) => stampList.includes(id)} />}
      {invite && <Invitation inviter={v.inviter} /* M-R354: only 「招待者　{inviter}」 on the card; the note is day 2's letter */ settled={step?.t !== 'invitation'} leaving={inviteLeaving} fromMotion={steps.slice(0, i + 1).reverse().find((x) => x.t === 'invitation')?.t === 'invitation' && (steps.slice(0, i + 1).reverse().find((x) => x.t === 'invitation') as { fromMotion?: boolean }).fromMotion} onOpened={() => run(iRef.current + 1)} />}
      {ownStage && (chatOn || chatLeaving || chatWas.current) && (
        // cinema (days 1–2): the story's thread. It and its shade fade out over 0.3 s when they go (QA 12 R35), with
        // what they showed last (chatWas keeps it mounted the frame it went out on: QA 13 R35)
        <div className="pointer-events-none absolute inset-0 z-[10] transition-opacity duration-300" style={{ opacity: chatOn ? 1 : 0 }}>
          {/* a soft shade under the thread so it reads on any picture */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] animate-[fadeUp_0.6s_ease-out] bg-gradient-to-t from-black/75 via-black/35 to-transparent" aria-hidden />
          {lineMode === 'subtitles' ? (
            // ?subs=1: the newest line as a film subtitle at the lower third (no bubbles)
            (() => {
              const list = chatOn ? chatEntries : lastChat.current.entries;
              const e = [...list].reverse().find((x) => x.kind !== 'sys' && !(x.kind === 'me' && x.action));
              if (!e) {
                reveal.current = { done: true, finish: () => undefined };
                return null;
              }
              const bottom = (chatOn && step ? chatBottom(step) : lastChat.current.bottom) + 10;
              if (!(chatOn && e.kind === 'them' && e === list[list.length - 1])) reveal.current = { done: true, finish: () => undefined };
              return (
                <>
                  <style>{SUBTITLE_CSS}</style>
                  <SubtitleScrim bottom={bottom} />
                  <div className="pointer-events-none absolute inset-x-0 z-[11] px-5" style={{ bottom: `calc(${bottom}px + env(safe-area-inset-bottom))` }}>
                    <TypedSubtitle
                      lineKey={e.id}
                      name={e.kind === 'them' ? e.name : v.neo || v.name || 'あなた'}
                      color={e.kind === 'them' ? storyTone(e.who).line : TONES.pearl.line}
                      text={e.text}
                      reveal={chatOn && e === list[list.length - 1] && e.kind === 'them' ? reveal : leavingReveal}
                      live={chatOn && e.kind === 'them' && e === list[list.length - 1]}
                    />
                  </div>
                </>
              );
            })()
          ) : (
          <ChatLog
            closeUp={cinema}
            entries={chatOn ? chatEntries : lastChat.current.entries}
            talking={chatOn && talking}
            reveal={chatOn ? reveal : leavingReveal}
            live={chatOn && step?.t === 'say' && !mustWait}
            bottom={chatOn && step ? chatBottom(step) : lastChat.current.bottom}
          />
          )}
        </div>
      )}
      {started && step?.t === 'action' && (
        <ReplyChips
          key={i}
          action
          options={[step.label]}
          onPick={() => {
            addLine({ id: `a${i}`, kind: 'me', text: step.label, action: true });
            next();
          }}
        />
      )}
      {started && (golden || goldenAt(steps, i)) && (
        <div className="pointer-events-none absolute inset-x-0 top-[12%] z-[35] flex justify-center" data-testid="story-golden-page">
          <GoldenPage big half={goldenHalfAt(steps, i)} />
        </div>
      )}
      {started && step?.t === 'halfmake' && (
        <HalfMake
          key={i}
          what={step.what}
          n={step.n}
          answers={answers}
          vars={v}
          onDone={(saved) => {
            for (const [k, x] of Object.entries(saved)) remember(k, x);
            run(iRef.current + 1);
          }}
        />
      )}
      {started && step?.t === 'halfsound' && (
        <HalfSound
          key={i}
          what={step.what}
          lines={step.lines}
          answers={answers}
          vars={v}
          onDone={(saved) => {
            for (const [k, x] of Object.entries(saved)) remember(k, x);
            run(iRef.current + 1);
          }}
        />
      )}
      {started && silverBookAt(steps, i) && !goldenAt(steps, i) && (
        <div className="pointer-events-none absolute inset-x-0 top-[14%] z-[35] flex justify-center" data-testid="story-silver-pages">
          <SilverPages magics={HALF_MAGICS.map((m) => HALF_MAGIC_JA[m])} />
        </div>
      )}
      {started && (() => {
        const g = moonGemAt(steps, i);
        return g ? (
          <div className="pointer-events-none absolute inset-x-0 top-[10%] z-[34] flex justify-center" data-testid="story-moon-gem">
            <MoonPhaseGem key={`${g.from}-${g.to}`} phase={g.to} from={g.from} size={92} label />
          </div>
        ) : null;
      })()}
      {started && step?.t === 'cast' && (
        <RenseiCircle
          key={i}
          fizzle={step.fizzle}
          tone={step.tone ?? 'gold'}
          onCancel={
            step.cancel
              ? () => {
                  remember(step.key, 'cancel');
                  run(labelIndex(steps, step.cancel!));
                }
              : undefined
          }
          onDone={(r) => {
            remember(step.key, r);
            run(iRef.current + 1);
          }}
        />
      )}
      {started && step?.t === 'choice' && step.prompt && (
        <div className="pointer-events-none absolute inset-x-0 z-10 px-4" style={{ bottom: `calc(${step.options.length * 50 + 36}px + env(safe-area-inset-bottom))` }}>
          <DialogueWindow>{fill(step.prompt, v)}</DialogueWindow>
        </div>
      )}
      {started && step?.t === 'choice' && step.pics && (
        <TapPick
          key={i}
          pics={step.pics}
          labels={step.options.map((o) => o.label)}
          onPick={(k) => {
            addLine({ id: `c${i}`, kind: 'me', text: step.options[k].label });
            choose(step.key, step.options[k].label, step.options[k].goto);
          }}
        />
      )}
      {started && step?.t === 'choice' && !step.voice && !step.pics && !(FLY_CHOICES.has(step.key) && flyable.length > 0) && (
        <ReplyChips
          key={i}
          options={step.options.map((o) => o.label)}
          onPick={(k) => {
            addLine({ id: `c${i}`, kind: 'me', text: step.options[k].label });
            choose(step.key, step.options[k].label, step.options[k].goto);
          }}
        />
      )}
      {started && step?.t === 'choice' && step.voice && (
        <VoiceChoice
          key={i}
          options={step.options.map((o) => o.label)}
          must={step.must ? { words: step.must.words, again: sayText('バティ', step.must.again, v) } : undefined}
          onPick={(k, words) => {
            // the words themselves stay in their own record (M-R169: D08-S007 quotes them)
            if (words) remember(`${step.key}Words`, words);
            // the bubble shows what was said, as said (client 2026-11-22); the matched answer only picks the way on
            addLine({ id: `c${i}`, kind: 'me', text: words || step.options[k].label });
            choose(step.key, step.options[k].label, step.options[k].goto);
          }}
        />
      )}
      {started && step?.t === 'fast' && <FastForward key={i} muted={muted} onDone={() => run(iRef.current + 1)} />}
      {started && step?.t === 'halfwork' && (
        <HalfGameCraft
          key={i}
          what={step.what}
          // the words as said when the answer was spoken (VoiceChoice keeps them as `${key}Words`), else the card's label
          said={[answers[`${step.answers[0]}Words`] || answers[step.answers[0]] || '', answers[`${step.answers[1]}Words`] || answers[step.answers[1]] || '']}
          vars={v}
          muted={muted}
          onDone={(r) => {
            remember(step.key, r);
            run(iRef.current + 1);
          }}
        />
      )}
      {started && step?.t === 'saturn' && (
        <SaturnLesson
          bati={v.bati || 'バティ'}
          neo={v.neo || v.name}
          inviter={v.inviter || 'ともだち'}
          inviterMessage={v.inviterMessage}
          batiImage={v.batiImage}
          food={v.batiFood}
          api={lessonApi ?? undefined}
          onDone={(made) => {
            // the day's kororins (their words) — Jupiter turns two of them into stickers tomorrow
            remember('f_d04_kororin', made.length ? 'try' : 'skip');
            remember('kororins', JSON.stringify(made));
            // the practice left through black: the story comes back up from it once the next picture is in place, and
            // the picture from before the practice goes while it is black (QA 12/13 R38)
            setBlackFade(0);
            setBlackout(true);
            fromLesson.current = true;
            // a new scene: the lines from before the practice do not come back over it (QA 13 R48)
            clearLog();
            lastChat.current = { entries: [], bottom: 0 };
            clearTimeout(underTimer.current);
            setUnder(null);
            shownStill.current = null;
            setStillState(null);
            run(iRef.current + 1);
          }}
        />
      )}
      {started && step?.t === 'venus' && (
        <VenusLesson
          standee={v.lookStandee}
          song={v.made?.song ?? null}
          mv={v.made?.mv ?? null}
          kororins={v.made?.kororins ?? []}
          neo={v.neo || v.name}
          inviter={v.inviter || 'ともだち'}
          deliver={lessonApi ? (b) => lessonApi.deliver(b) : undefined}
          onDone={(r) => {
            remember('f_d07v_show', r.shown ? 'send' : 'keep');
            remember('f_d07v_mode', r.mode);
            run(iRef.current + 1);
          }}
        />
      )}
      {started && step?.t === 'l2' && (
        <L2Step
          key={i}
          what={step.what}
          vars={v}
          answers={answers}
          lessonApi={lessonApi}
          fill={(t) => fill(t, v)}
          onDone={(a) => {
            for (const [k, val] of Object.entries(a)) remember(k, val);
            // client 2026-12-03: days 8–10's first book / game / goods flies to its planet for real
            if (step.fly && FLY_WHATS.includes(step.what) && !atelierTest)
              void flyStoryFirst(step.what as FlyWhat, { ...stateRef.current.answers, ...a }, getApi(), step.fly)
                .then((got) => Object.entries(got).forEach(([k, val]) => remember(k, val)))
                .catch(() => undefined);
            run(iRef.current + 1);
          }}
        />
      )}
      {started && step?.t === 'batitalk' && (
        <BatiChat
          key={i}
          bati={v.bati ?? 'バティ'}
          neo={v.neo || v.name}
          image={v.batiImage}
          faces={v.batiFaces}
          first={!!step.first}
          opening={step.opening ? sayText('バティ', step.opening, v) : undefined}
          openingVoice={step.opening ? liveVoice(talkPlain(sayText('バティ', step.opening, v))) : undefined}
          spell={!!step.spell}
          me={v.look}
          muted={muted || mix.voice === 0}
          onDone={() => {
            remember('f_d03_bati_talk', 'true');
            run(iRef.current + 1);
          }}
        />
      )}
      {started && step?.t === 'song' && (
        <MikieDrillMv key={i} id={step.id} muted={muted} onDone={next} skip={!step.noSkip && !step.sabi} sabi={step.sabi} />
      )}
      {started && step?.t === 'made' && step.what === 'film' && <FilmReel made={v.made ?? {}} neo={v.neo || v.name} muted={muted} onDone={next} />}
      {started && step?.t === 'made' && step.what === 'mv' && (
        <button className="absolute inset-0 z-[12] flex flex-col items-center justify-center bg-black/55 px-4" onClick={next}>
          <div className="w-full max-w-lg animate-[fadeUp_0.6s_ease-out] rounded-xl border-[6px] border-[#2a2a2a] bg-black shadow-[0_0_80px_rgba(255,120,80,0.45)]">
            {v.made?.mv ? (
              <video src={v.made.mv.url} poster={v.made.mv.poster ?? undefined} autoPlay playsInline controls muted={muted} className="aspect-video w-full object-contain" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/onboarding/s/mars-frame-${answers.mars_frame ?? 'sunset'}.jpg`} alt="" className="aspect-video w-full object-cover" />
            )}
          </div>
          <span className="pb-safe absolute bottom-6 text-xs tracking-widest text-white/50">TAP</span>
        </button>
      )}
      {started && step?.t === 'order' && orderApi && (
        <EclipsePay api={orderApi} paid={!!ordered} failLine={step.failLine} birthYear={vars.birthYear} onPaid={() => run(iRef.current + 1)} onCancel={() => run(labelIndex(steps, step.cancel))} />
      )}
      {started && step?.t === 'neo' && (
        <NeoChooser
          onChoose={async (id) => {
            await onNeo?.(id);
            choose('neo', id);
          }}
        />
      )}
      {/* 月で作る inside the day (days 3–7, M-R208/M-R210): the Moon atelier's {bati} chat with the day's kind asked at
          once and the step's script lines said in it; what is made is a card, in Bluena at once. 〔次へ〕 goes on with the
          works made (a kororin's words are kept for the next days: d3.kororinWords) */}
      {started && step?.t === 'atelier' && (
        <div className="absolute inset-0 z-[40] flex flex-col overflow-hidden bg-[radial-gradient(130%_70%_at_50%_0%,#1d2a52_0%,#0b1027_55%,#05060f_100%)] text-amber-50">
          <div className="pt-safe flex min-h-0 flex-1 flex-col">
            {/* room for the story's own corner buttons (the day, the sound) */}
            <div className="h-12 shrink-0" />
            <AtelierShell
              key={i}
              first={step.kind}
              story={atelierStory('make', {
                lines: step.lines,
                ...(step.bpm ? { bpm: step.bpm } : {}),
                // M-R497: the first kororin (day 3) is the radio's left disc — found by its words
                ...(step.radio4 ? { radio4: { kororinWords: String(v.story?.['d3.kororinWords'] ?? '') || undefined } } : {}),
                // M-R401: no mana for the yes — {bati}'s line, then on without the work (its flag none, f_mana_out)
                onShort: (works) => {
                  atelierWorks.current = [...atelierWorks.current, ...works];
                  if (step.autoFirst && step.kind !== 'voice') reportMade(step.kind, works);
                  remember('f_mana_out', 'true');
                  next();
                },
                onDone: (works) => {
                  atelierWorks.current = [...atelierWorks.current, ...works];
                  // M-R401 / M-R403: what was made, for the script's branches; the first one flies to its planet itself
                  if (step.autoFirst && step.kind !== 'voice') {
                    const first = reportMade(step.kind, works);
                    if (first && !atelierTest) void flyWork(first, flyCtx, 'planet').catch(() => undefined);
                  }
                  const words = works.filter((w) => w.kind === 'voice' && w.text).map((w) => w.text!);
                  if (words.length) remember('kororinWords', words[words.length - 1].slice(0, 100));
                  // M-R389: a kororin's words kept quietly on the ボイス魔法 page
                  for (const w of words) keepWordSpell('voice', w, atelierTest);
                  next();
                },
              })}
            />
          </div>
        </div>
      )}
      {/* M-R407 (D07-S004): {bati}'s story plans for the movie 「はじまり → 曲 → おわり」, and a plan changed by words */}
      {started && step?.t === 'moviestory' && (
        <MovieStoryStep
          key={i}
          edit={step.edit}
          kept={readPlan(stateRef.current.answers[MOVIE_STORY_KEY])}
          material={{
            mutter: v.story?.['d3.kororinWords'] ?? null,
            art: v.story?.[`d4.${ART_TITLE_KEY}`] ?? null,
            lyrics: v.story?.[`d5.${LYRICS_KEY}`] ?? null,
            songTitle: null,
            neo: v.neo || v.name || '',
          }}
          onChoose={(choice, plan) => {
            remember('f_d07_story', choice);
            remember(MOVIE_STORY_KEY, plan ? keepPlan(plan) : '');
            next();
          }}
          onEdited={(plan, words) => {
            if (words) {
              remember(MOVIE_STORY_KEY, keepPlan(plan));
              remember('f_d07_story_edited', 'true');
            }
            next();
          }}
        />
      )}
      {/* D04-S005c: the first voice message, in the inviter's dachi thread (M-R212) */}
      {started && step?.t === 'dachivoice' && (
        <DachiVoiceStep
          key={i}
          test={atelierTest}
          prompt={step.prompt}
          words={step.words}
          inviter={inviterIsMikie(v) ? { name: inviterShown(v), look: '/onboarding/mikie.webp', hello: '……来た。' } /* M-R407 */ : { name: inviterShown(v), look: v.inviterLook }}
          fallback={step.fallback ? { name: speakerName(step.fallback.who, v), text: fill(step.fallback.text, v) } : undefined}
          onOpen={() => {
            // M-R352 / オボロカード: the dachi talk is open — the unlock point (dachiAt is set by befriendInviter just before);
            // the card itself is introduced later in the scene (M-R356, step 'obolocard')
            if (step.unlock) remember(DACHI_CHAT_OPEN, 'true');
          }}
          onDone={(answer) => {
            remember('f_d04_voice_reply', answer);
            run(iRef.current + 1);
          }}
        />
      )}
      {/* M-R395 (D04-S003): {neo}'s first Saturn home, up behind the script's lines (lib/onboarding/storyLayers) */}
      {started && homeNow && (
        <StorySaturnHome
          key={homeNow.from}
          stage={homeNow.stage}
          waiting={homeNow.waiting}
          front={homeNow.front}
          pops={homeNow.pops}
          planet={homeNow.planet}
          nudge={homeNow.nudge ? fill(homeNow.nudge, v) : undefined}
          count={homeNow.count}
          neo={v.neo || v.name || ''}
          onFlag={(key) => remember(key, 'true')}
          onDone={() => {
            if (steps[iRef.current]?.t === 'homestage') run(iRef.current + 1);
          }}
        />
      )}
      {/* 星のホーム in the story (M-R257 / M-R259): the takoyaki siblings' record, then {neo}'s — touch the rolling kororins */}
      {/* story 2026-11-27 (M-R330): with the planet's switch on, the NEW home with the people the script names */}
      {started && step?.t === 'home' && planetHomeIsNew(step.planet, PLANET_HOMES_ENV) && (
        <StoryNewHome
          key={i}
          planet={step.planet}
          place={step.place}
          until={step.until ?? 'next'}
          pops={step.pops}
          neo={v.neo || v.name || ''}
          inviter={v.inviter}
          sent={(step.planet === 'saturn' || !!step.sent) && sendScopeOf(step.planet, stateRef.current.answers, v.story) !== null}
          own={storyOwnWork(step.planet, atelierWorks.current, stateRef.current.answers.kororinWords ?? v.story?.['d3.kororinWords'])}
          onDone={() => run(iRef.current + 1)}
        />
      )}
      {started && step?.t === 'home' && !planetHomeIsNew(step.planet, PLANET_HOMES_ENV) && step.planet === 'saturn' && step.place !== 'host' && (
        <StoryHome
          key={i}
          place={step.place}
          neo={v.neo || v.name || ''}
          inviter={v.inviter}
          fly={sendScopeOf('saturn', stateRef.current.answers, v.story) !== null}
          words={stateRef.current.answers.kororinWords ?? v.story?.['d3.kororinWords']}
          onDone={() => run(iRef.current + 1)}
        />
      )}
      {/* M-R422: {bati}'s warp — the right-bottom {bati}'s own (a dive into the light), then on */}
      {started && step?.t === 'warp' && <StoryWarp key={i} bati={v.batiFaces?.smile ?? v.batiImage ?? null} onDone={() => run(iRef.current + 1)} />}
      {/* D04-S005c (M-R275): {neo}'s kororin, one of the 24 pictures, chosen once here (later: ask {bati} on the Moon) */}
      {started && step?.t === 'kororin' && (
        <KororinStep
          key={i}
          note={fill('あとから、月で{bati}に頼めば色や顔を変えられるよ', v)}
          onDone={(pic) => {
            remember('f_d04_kororin', kororinPicId(pic));
            if (!atelierTest) void getApi().setChangeable('kororin.pic', kororinPicId(pic)).catch(() => undefined);
            run(iRef.current + 1);
          }}
        />
      )}
      {/* D04-S004 (M-R366): the first kororin at the Moon temple's water bowl, made and flown for real */}
      {started && step?.t === 'bowl' && !(step.chat && chatRoom) && (() => {
        const face = (who: Speaker) => (who === 'バティ' ? (v.batiFaces?.smile ?? v.batiImage) : spriteUrl(who === 'OBOLON' ? 'obolon' : 'kimorin-sun'));
        const prev = [...steps.slice(0, i)].reverse().find((x) => x.t === 'say');
        return (
          <BowlKororin
            key={i}
            bati={v.batiFaces?.smile ?? v.batiImage}
            talking={talking}
            voiceLoading={voiceLoading}
            intro={prev?.t === 'say' ? { name: speakerName(prev.who, v), text: sayText(prev.who, prev.text, v), face: face(prev.who), bati: prev.who === 'バティ' } : undefined}
            {...bowlProps(step)}
          />
        );
      })()}
      {/* M-R395 (client 2026-12-02, D04-S004): {bati}'s chat screen up behind the scene's lines — the first kororin is made in it */}
      {started && chatRoom && (
        <StoryBatiChat
          key={chatRoom.from}
          bati={v.bati ?? 'バティ'}
          neo={v.neo || v.name || ''}
          image={v.batiImage}
          faces={v.batiFaces}
          me={v.look}
          lines={log.flatMap((e) => (e.kind === 'them' ? [{ id: e.id, bati: e.who === 'バティ', name: speakerName(e.who, v), text: sayText(e.who, e.text, v) }] : []))}
          talkingBati={talking && step?.t === 'say' && step.who === 'バティ'}
          bowl={step?.t === 'bowl' && step.chat ? bowlProps(step) : undefined}
        />
      )}
      {/* D04-S007 (M-R366): the small オボロカード; a tap puts it away */}
      {started && step?.t === 'obolocard' && step.small && (
        <OboloCardMini
          key={i}
          onClose={() => {
            remember('f_obolo_card_seen', 'true');
            run(iRef.current + 1);
          }}
        />
      )}
      {countdown && <NewPlanetCountdown target={countdown.target} text={countdown.text} corner={countdown.corner} />}
      {/* D03-S005 (M-R246 / M-R247): 「声を聞かせる」 — the mic and its ring; {name}'s own voice model (M-R342: not {bati}'s voice) */}
      {started && step?.t === 'eggvoice' && (
        <EggVoiceStep
          key={i}
          example={step.example}
          fake={atelierTest || isDemoMode()}
          listenOnly={v.mediaOk === false}
          onShort={() => addLine({ id: `ev${i}`, kind: 'them', who: step.short.who, text: step.short.text })}
          onDone={({ words, skipped }) => {
            if (words) addLine({ id: `ew${i}`, kind: 'me', text: words });
            remember('f_d03_voice', skipped ? 'skip' : 'recorded');
            run(iRef.current + 1);
          }}
        />
      )}
      {/* the day's fly-or-keep choice, on today's cards: a card's 〔星へ飛ばす〕 flies it and takes the first way, 〔今は飛ばさない〕
          the second (the labels after it set the flag). Nothing made here today (a resumed day): the plain choice */}
      {started && step?.t === 'choice' && FLY_CHOICES.has(step.key) && flyable.length > 0 && (
        <div className="absolute inset-0 z-[40] flex flex-col overflow-hidden bg-[radial-gradient(130%_70%_at_50%_0%,#1d2a52_0%,#0b1027_55%,#05060f_100%)] text-amber-50">
          <div className="pt-safe flex min-h-0 flex-1 flex-col">
            {/* room for the story's own corner buttons (the day, the sound) */}
            <div className="h-12 shrink-0" />
            <AtelierShell
              key={`fly${i}`}
              first={null}
              story={atelierStory('fly', {
                works: flyable,
                onFly: (_planet, scope) => {
                  const o = step.options[SCOPE_INDEX[scope] ?? 0] ?? step.options[0];
                  addLine({ id: `c${i}`, kind: 'me', text: o.label });
                  choose(step.key, o.label, o.goto);
                },
                onSkip: () => {
                  addLine({ id: `c${i}`, kind: 'me', text: step.options[1]?.label ?? '' });
                  choose(step.key, step.options[1]?.label ?? '', step.options[1]?.goto);
                },
              })}
            />
          </div>
        </div>
      )}
      {started && step?.t === 'look' && lookApi && (
        <LookMaker
          api={lookApi}
          ask={step.ask ? fill(step.ask.text, v) : undefined}
          spell={step.spell ? sayText(step.spell.who, step.spell.text, v) : undefined}
          spellName={step.spell ? speakerName(step.spell.who, v) : undefined}
          spellFace={step.spell?.who === 'バティ' ? v.batiImage : undefined}
          noPhoto={v.mediaOk === false}
          onDone={(url, meta) => {
            if (url) remember('look', url);
            // D03-S004's flags: the photo's way in, the animal as said, the card picked, the one redraw
            if (meta?.photo) remember('f_d03_photo', meta.photo);
            if (meta?.animal) remember('f_d03_animal', meta.animal);
            if (meta?.card != null) remember('f_d03_card', String(meta.card));
            if (meta?.redraw != null) remember('f_d03_redraw', String(meta.redraw));
            run(iRef.current + 1);
          }}
        />
      )}
      {/* D03-S004 (client 2026-12-01): one's own look as a planet gacha — the selfie on the water (or the look in words) →
          the favourite colour → the favourite planet → four looks → the one tapped is the look, confirmed at once */}
      {started && step?.t === 'gacha' && (
        <LookGacha
          key={i}
          noPhoto={v.mediaOk === false}
          lines={{
            camera: { name: speakerName(step.camera.who, v), text: sayText(step.camera.who, step.camera.text, v) },
            noCamera: { name: speakerName(step.noCamera.who, v), text: sayText(step.noCamera.who, step.noCamera.text, v) },
            words: { name: speakerName(step.words.who, v), text: sayText(step.words.who, step.words.text, v) },
            colour: { name: speakerName(step.colour.who, v), text: sayText(step.colour.who, step.colour.text, v) },
            planet: { name: speakerName(step.planet.who, v), text: sayText(step.planet.who, step.planet.text, v) },
            spell: { name: speakerName(step.spell.who, v), text: sayText(step.spell.who, step.spell.text, v) },
            pick: { name: speakerName(step.pick.who, v), text: sayText(step.pick.who, step.pick.text, v) },
          }}
          onSaid={(t) => addLine({ id: `gw${i}`, kind: 'me', text: t })}
          onChooseForm={async (id) => {
            await lookApi?.chooseForm(id);
          }}
          onDone={(url, flags) => {
            remember('look', url ?? '');
            if (flags.photo) remember('f_d03_photo', flags.photo);
            if (flags.card != null) remember('f_d03_card', String(flags.card));
            if (flags.colour) remember('f_d03_colour', flags.colour);
            if (flags.planet) remember('f_d03_planet', flags.planet);
            if (flags.pulls != null) remember('f_d03_pulls', String(flags.pulls));
            if (url) onLookFixed?.('self');
            run(iRef.current + 1);
          }}
        />
      )}
      {/* D03-S005b / D03-S004 (M-R334): the look changed step by step — {bati}'s 進化, one's own 変身 */}
      {started && step?.t === 'evolve' && (
        <LookStepsPanel
          key={i}
          who={step.who}
          counter={step.counter}
          ok={fill(step.ok, v)}
          more={fill(step.more, v)}
          spell={step.spell ? { name: speakerName(step.spell.who, v), text: sayText(step.spell.who, step.spell.text, v), face: step.spell.who === 'バティ' ? v.batiImage : undefined } : undefined}
          limit={{ name: speakerName(step.limit.who, v), text: sayText(step.limit.who, step.limit.text, v), face: spriteUrl('obolon') }}
          batiName={v.bati || 'バティ'}
          image={step.who === 'bati' ? v.batiImage : v.look}
          egg={step.who === 'bati' ? eggOf(stateRef.current.answers, v.story) : undefined}
          noImage={v.mediaOk === false}
          film={step.who === 'self'}
          onSaid={(t) => addLine({ id: `es${i}-${Date.now()}`, kind: 'me', text: t })}
          onLimit={() => addLine({ id: `el${i}`, kind: 'them', who: step.limit.who, text: step.limit.text })}
          onStep={(url, used) => {
            remember(step.who === 'bati' ? 'batiImage' : 'look', url);
            remember(step.who === 'bati' ? 'f_bati_evolve' : 'f_d03_change', String(used));
          }}
          onDone={({ url, used }) => {
            if (url) remember(step.who === 'bati' ? 'batiImage' : 'look', url);
            remember(step.who === 'bati' ? 'f_bati_evolve' : 'f_d03_change', String(used));
            addLine({ id: `c${i}`, kind: 'me', text: fill(step.ok, v) });
            onLookFixed?.(step.who);
            run(iRef.current + 1);
          }}
        />
      )}
      {/* M-R217: the newborn {bati}'s card in the chat */}
      {started && step?.t === 'baticard' && <BatiCardStep card={v.batiCard} onNext={() => run(iRef.current + 1)} />}
      {/* M-R387 / M-R388 / M-R389: {bati}'s スペルブック — a medallion lit at each learning scene ({bati} only glows
          before the book exists); its first appearance on day 4 is a layer under the lines (bookIntro) */}
      {started && step?.t === 'spellbook' && 'learn' in step && (
        <SpellBookStep key={i} learn={step.learn} glow={step.glow} bati={v.bati || 'バティ'} batiImage={v.batiImage} onSparkle={() => playSfx('sparkle', mutedRef.current, mixRef.current.se)} onNext={() => run(iRef.current + 1)} />
      )}
      {started && bookIntro && <SpellBookIntro phase={bookIntro} giver={bookGiver ?? undefined} bati={v.bati || 'バティ'} batiImage={v.batiImage} onSparkle={() => playSfx('sparkle', mutedRef.current, mixRef.current.se)} />}
      {/* SYS-S003: the grown egg's seed, the new {bati} born; its greeting and its role */}
      {started && step?.t === 'newbati' && (
        <NewBatiStep
          key={i}
          kind={step.kind}
          egg={eggOf(stateRef.current.answers)}
          firstName={v.bati || 'バティ'}
          firstSays={(t) => sayText('バティ', t, v)}
          onBorn={(url) => {
            if (url) remember('batiImage', url);
            run(iRef.current + 1);
          }}
        />
      )}
      {started && step?.t === 'batirole' && (
        <BatiRoleStep
          key={i}
          greet={step.greet}
          ask={step.ask}
          vars={v}
          onDone={(role) => {
            if (role) remember('f_bati_role', role);
            run(iRef.current + 1);
          }}
        />
      )}
      {started && step?.t === 'egg' && (
        <EggStep
          submit={step.submit}
          onEgg={async (food) => {
            // the egg chosen on the altar picks the Bati's body types (client decision 2026-10-25)
            const kept = await onEgg?.(food, eggOf(stateRef.current.answers, v.story));
            // M-R334: the bubble is the sentence as said; the favourite food kept (f_food, {food}) is the food's name only
            addLine({ id: `fd${iRef.current}`, kind: 'me', text: food });
            remember('food', kept || food);
            run(iRef.current + 1);
          }}
        />
      )}
      {started && step?.t === 'hatch' && (
        <HatchStep
          food={v.batiFood ?? ''}
          egg={eggOf(stateRef.current.answers, v.story)}
          onHatch={() => (onHatch ? onHatch() : Promise.resolve(''))}
          fallback="/onboarding/bati-stand-food.webp"
          onDone={(url) => {
            remember('batiImage', url);
            run(iRef.current + 1);
          }}
        />
      )}
      {started && step?.t === 'age' && (
        <AgeInput
          onAnswer={(age) => {
            remember('age', age);
            run(iRef.current + 1);
          }}
          onSkip={() => run(labelIndex(steps, step.skip))}
        />
      )}
      {started && step?.t === 'neoname' && (
        <MessageBar
          key={i}
          placeholder={step.placeholder}
          valid={nameCharsOk}
          note={(t) => <NameNote value={t} extra="名前は、あとでいつでも変えられます" />}
          onSend={async (n) => {
            await onNeoName?.(n);
            remember('neoName', n);
            addLine({ id: `n${i}`, kind: 'me', text: n });
            run(iRef.current + 1);
          }}
        />
      )}
      {started && step?.t === 'riddles' && (
        <RiddleCards
          onDone={() => {
            remember('book', '1');
            run(iRef.current + 1);
          }}
        />
      )}
      {started && step?.t === 'seal' && (
        <RiddleBook
          known={[...new Set([...knownSeals, step.n])]}
          solved={step.open ? [...new Set([...solvedSeals, step.n])] : solvedSeals}
          fresh={step.n}
          onClose={() => {
            remember(step.open ? `open.${step.n}` : `seal.${step.n}`, '1');
            run(iRef.current + 1);
          }}
        />
      )}
      {started && step?.t === 'ticket' && (step.stamp || step.flip) && (
        <TicketCard
          stamps={stampList}
          fresh={step.stamp}
          flip={step.flip}
          unlock={step.unlock}
          member={v.story?.f_join_early === 'true'}
          onDone={() => {
            if (step.stamp) remember(`stamp.${step.stamp}`, '1');
            run(iRef.current + 1);
          }}
        />
      )}
      {started && step?.t === 'bati2' && (
        <Bati2Birth
          key={i}
          mode={step.mode}
          animal={stateRef.current.answers.animal ?? ''}
          egg={stateRef.current.answers.half_egg === 'summer' ? 'summer' : 'winter'}
          onSaid={(said, animal) => {
            addLine({ id: `an${iRef.current}`, kind: 'me', text: said });
            remember('animal', animal);
          }}
          onForms={async (animal) => {
            const egg = stateRef.current.answers.half_egg === 'summer' ? 'summer' : 'winter';
            const me = await getApi().bati2Forms({ egg, animal });
            const r = me.batis?.find((b) => b.half2);
            if (r?.imageUrl && !r.half2Forms?.length) return [{ id: 'born', shape: 'born', name: r.name ?? '', url: r.imageUrl }];
            return (r?.half2Forms ?? []).map((f) => ({ id: f.id, shape: f.id, name: f.name, url: f.url }));
          }}
          onPick={async (id) => {
            if (id === 'born') return v.bati2Image ?? '';
            const me = await getApi().bati2Pick(id);
            const b2 = me.batis?.find((b) => b.half2);
            // client 2026-12-11: its first words already in the voice that fits its look
            setBati2Voice(b2?.half2Voice ?? null);
            return b2?.imageUrl ?? '';
          }}
          onDone={(url) => {
            if (url) remember('bati2Image', url);
            run(iRef.current + 1);
          }}
        />
      )}
      {started && step?.t === 'bati2name' && (
        <MessageBar
          key={i}
          placeholder={step.placeholder}
          valid={nameCharsOk}
          note={(t) => <NameNote value={t} />}
          onSend={async (n) => {
            await getApi().bati2Name(n);
            await getApi()
              .halfBorn({ egg: stateRef.current.answers.half_egg === 'summer' ? 'summer' : 'winter' })
              .catch(() => undefined);
            remember('bati2Name', n);
            addLine({ id: `n2${i}`, kind: 'me', text: n });
            run(iRef.current + 1);
          }}
        />
      )}
      {started && step?.t === 'batiname' && (
        <MessageBar
          key={i}
          placeholder={step.placeholder}
          valid={nameCharsOk}
          note={(t) => <NameNote value={t} />}
          onSend={async (n) => {
            await onBatiName?.(n);
            remember('batiName', n);
            // client 2026-12-03 (「バティの名前が再生されてない」): the next lines of others with {bati} in them (OBOLON's
            // 「{bati}は、旅をするごとに…」) are voiced now with the new name, while {bati} says its own and the card shows
            const vc = voice.current;
            if (vc) {
              const names = Object.fromEntries(Object.entries({ name: v.name, neo: v.neo || v.name, bati: n, food: v.batiFood, inviter: v.inviter }).filter(([, x]) => typeof x === 'string' && x.trim()));
              const ahead = steps.slice(iRef.current + 1, iRef.current + 60).flatMap((s) => (s.t === 'say' && s.who !== 'バティ' && s.text.includes('{bati}') ? [s] : [])).slice(0, 3);
              for (const s of ahead) {
                const who = s.voice ?? s.who;
                void nameVoiceNow((b) => getApi().lineVoiceNow(b), { names, key: voiceKey(s.who, undefined, s.text) }, 20_000, (u) => vc.addQuick(who, s.text, u)).then((u) => {
                  if (!u) return;
                  vc.addQuick(who, s.text, u);
                  void vc.prefetch(who, s.text).catch(() => undefined);
                });
              }
            }
            addLine({ id: `n${i}`, kind: 'me', text: n });
            run(iRef.current + 1);
          }}
        />
      )}
      {started && step?.t === 'name' && !nameWait && (
        <MessageBar
          key={i}
          placeholder={step.placeholder}
          initial={name}
          reading
          valid={nameWithReadingOk}
          note={(t) => <NameNote value={t} kanji />}
          onSend={async (n, reading) => {
            await onName(n, reading);
            stateRef.current = { ...stateRef.current, name: n };
            setName(n);
            addLine({ id: `n${i}`, kind: 'me', text: n });
            // M-R350: OBOLON says the name right after it is given — the first {name} line is voiced now; right after
            // the name, a short 間 waits for it (up to 5 s), else the story goes on (a needsVoice line is skipped)
            const ahead = nameLineAfter(steps, iRef.current);
            const vc = voice.current;
            if (ahead && vc) {
              vc.setQuick(ahead.who, ahead.text, null);
              const body = { names: { name: n, ...(varsRef.current.inviter ? { inviter: varsRef.current.inviter } : {}) }, key: ahead.key };
              const keep = (url: string) => vc.setQuick(ahead.who, ahead.text, url);
              const asked = nameVoiceNow((b) => getApi().lineVoiceNow(b), body, undefined, keep);
              if (ahead.next) {
                setNameWait(true);
                const url = await asked;
                if (url) {
                  keep(url);
                  // fetched and decoded meanwhile, so it starts with the line
                  await vc.prefetch(ahead.who, ahead.text).catch(() => undefined);
                }
                setNameWait(false);
              } else void asked.then((url) => url && keep(url));
            }
            run(iRef.current + 1);
          }}
        />
      )}
      {/* M-R350: the 間 after the name — OBOLON silent, only the light breathing (the start screen's light) */}
      {started && nameWait && (
        <span className="pointer-events-none absolute bottom-24 left-1/2 z-[12] flex h-16 w-16 -translate-x-1/2 items-center justify-center" aria-hidden data-testid="name-wait">
          <span className="absolute inset-0 animate-ping rounded-full bg-amber-200/20" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-100 shadow-[0_0_40px_12px_rgba(255,214,140,0.7)]" />
        </span>
      )}

      {!started && i === 0 && opensWithSeal(steps) && !gateSeen && <SealGate knownYear={vars.birthYear} onOpen={() => start(true)} />}
      {!started && !(i === 0 && opensWithSeal(steps) && !gateSeen) && (
        plainStart ? null : (
          <SignalStart label={i === 0 ? '信号を受信する' : '続きから'} onStart={() => start()} />
        )
      )}

      {started && blocked && (
        <button
          className="absolute inset-0 z-30 flex items-center justify-center bg-black/50"
          onClick={() => {
            setBlocked(false);
            // A motion that cannot load must never trap the visitor: skip it.
            if (!dual.current?.retry()) onEndedRef.current();
          }}
        >
          <span className="rounded-full border border-amber-200/60 px-6 py-3 text-amber-100">▶ タップして続ける</span>
        </button>
      )}

      {started && knownSeals.length > 0 && step?.t !== 'seal' && step?.t !== 'riddles' && step?.t !== 'video' && step?.t !== 'whiteout' && <BookButton onClick={() => setBookOpen(true)} />}
      {bookOpen && <RiddleBook known={knownSeals} solved={solvedSeals} onClose={() => setBookOpen(false)} />}
      {paused && <PauseScreen />}

      {started && step?.t !== 'video' && step?.t !== 'whiteout' && (
        <div className="pt-safe absolute right-3 top-3 z-40 flex gap-2">
          <IconButton icon="mixer" label="音の大きさ" onClick={() => setMixerOpen(true)} />
          <IconButton icon={muted ? 'mute' : 'sound'} label={muted ? '音を出す' : '音を消す'} onClick={() => setMuted((m) => !m)} />
        </div>
      )}
      {mixerOpen && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setMixerOpen(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            <MixerPanel
              mix={mix}
              onChange={setMix}
              onClose={() => setMixerOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
    </MicAllowed.Provider>
  );
}

/**
 * The inviter's letter (day 2, with the mana gem — client playtest 2026-11-30). Client 2026-12-02 (「安っぽい」): a painted
 * sheet of aged parchment with a fine gold filigree border, stars and compass roses in the corners and a faint compass
 * watermark (public/onboarding/letter-paper.webp, design/cast/letter); the words in the inviter's hand (mincho) inside
 * the border, a gold rule and 「差出人」 with the inviter's name at its foot; on the dark.
 */
function LetterCard({ to, text, from }: { to?: string; text: string; from?: string }) {
  const gold = '#a8823f';
  return (
    <div
      className="relative w-[min(88vw,360px)] -rotate-[0.6deg] animate-[letterIn_0.8s_ease-out] text-left text-[#3a2914] [filter:drop-shadow(0_24px_50px_rgba(0,0,0,0.75))_drop-shadow(0_0_40px_rgba(255,200,110,0.16))]"
      style={{ aspectRatio: '720 / 1082', fontFamily: '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif' }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/onboarding/letter-paper.webp" alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full select-none" draggable={false} />
      {/* the words inside the gold border (its corners' compass roses kept clear) */}
      <div className="no-scrollbar absolute inset-x-[15%] bottom-[13%] top-[14%] flex flex-col overflow-y-auto">
        {to && <p className="mb-3 text-[16px] font-semibold tracking-[0.12em]">{to}</p>}
        <p className="whitespace-pre-wrap text-[15px] leading-[2] tracking-[0.04em] [word-break:keep-all]">{text}</p>
        {from && (
          <div className="mt-auto pt-5">
            <div className="mb-2.5 flex items-center justify-center gap-2" aria-hidden>
              <span className="h-px flex-1" style={{ background: `linear-gradient(to right, transparent, ${gold})` }} />
              <span className="h-1.5 w-1.5 rotate-45" style={{ background: gold }} />
              <span className="h-px flex-1" style={{ background: `linear-gradient(to left, transparent, ${gold})` }} />
            </div>
            <p className="flex items-baseline justify-end gap-3">
              <span className="text-[11.5px] tracking-[0.3em] text-[#6e5328]">差出人</span>
              <span className="text-[18px] font-semibold tracking-[0.08em]">{from}</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function TapLine({ step, vars, onNext }: { step: Step; vars: StoryVars; onNext: () => void }) {
  const text = step.t === 'say' ? sayText(step.who, step.text, vars) : step.t === 'caption' || step.t === 'letter' || step.t === 'notice' ? fill(step.text, vars) : step.t === 'arrive' ? fill(step.caption, vars) : '';
  const chars = [...text];
  const [shown, setShown] = useState(step.t === 'letter' || step.t === 'notice' ? chars.length : 0);
  const done = shown >= chars.length;

  useEffect(() => {
    if (done) return;
    const t = setTimeout(() => setShown((n) => n + 1), chars[shown] === '\n' ? 120 : 55);
    return () => clearTimeout(t);
  }, [shown, done, chars]);

  const tap = () => (done ? onNext() : setShown(chars.length));
  const visible = chars.slice(0, shown).join('');

  if (step.t === 'letter') {
    return (
      <button className="absolute inset-0 z-10 flex items-center justify-center bg-black/65 px-6 backdrop-blur-[2px]" {...fastTap(tap)}>
        <LetterCard to={step.to ? fill(step.to, vars) : undefined} text={text} from={step.from ? fill(step.from, vars) : undefined} />
        <Cue />
      </button>
    );
  }

  if (step.t === 'notice') {
    return (
      <button className="absolute inset-0 z-10 flex items-center justify-center bg-black/45 px-8" {...fastTap(tap)}>
        <div className="w-full max-w-sm animate-[fadeUp_0.5s_ease-out] text-center [word-break:keep-all]">
          <DialogueWindow>{text}</DialogueWindow>
        </div>
        <Cue />
      </button>
    );
  }

  // the inviter's own words: the invitation dims, the words come up in the middle
  if (step.t === 'caption' && step.when === 'inviterMessage') {
    const [words, from] = text.split('\u3000');
    return (
      <button className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/80 px-8 backdrop-blur-[3px]" {...fastTap(onNext)}>
        <p className="animate-[subIn_2.6s_ease-out_both] text-center text-[19px] leading-relaxed tracking-[0.08em] text-amber-50 [word-break:keep-all]">{words}</p>
        {from && <p className="mt-3 animate-[subIn_2.6s_ease-out_0.4s_both] text-[13px] tracking-[0.3em] text-amber-200/80">— {from}</p>}
        <Cue />
      </button>
    );
  }

  // the day's title (「1日目」) goes on by itself: right after the opening film nobody knew a tap was wanted (client 2026-10-26)
  // client 2026-12-02: a bond — 「{inviter}と、ダチになった」 in the middle, gold, with a ring of light and motes
  if (step.t === 'caption' && step.bond) {
    return (
      <button className="absolute inset-0 z-10 flex items-center justify-center bg-black/35" {...fastTap(onNext)} data-testid="bond-telop">
        <span aria-hidden className="mystic-motes pointer-events-none absolute inset-0" />
        <span aria-hidden className="absolute h-[62vw] max-h-80 w-[62vw] max-w-80 animate-[bondRing_2.4s_ease-out_both] rounded-full border border-amber-200/50 shadow-[0_0_60px_12px_rgba(255,206,120,0.28),inset_0_0_40px_rgba(255,206,120,0.25)]" />
        <div className="relative flex flex-col items-center gap-2 px-6">
          <span aria-hidden className="animate-[subIn_2s_ease-out_both] text-[12px] tracking-[0.6em] text-amber-200/80">✦ DACHI ✦</span>
          <p className="animate-[bondIn_1.6s_cubic-bezier(.2,.8,.2,1)_0.2s_both] text-center text-[clamp(19px,5.6vw,26px)] tracking-[0.18em] text-amber-50 [text-shadow:0_0_18px_rgba(255,200,110,0.85),0_0_4px_rgba(0,0,0,0.9)] [word-break:keep-all]" style={{ fontFamily: '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", serif' }}>
            {text}
          </p>
        </div>
        <Cue />
      </button>
    );
  }

  if (step.t === 'caption' || step.t === 'arrive') {
    return (
      <button className="absolute inset-0 z-10 flex items-end justify-center pb-[calc(18vh+env(safe-area-inset-bottom))]" {...fastTap(onNext)}>
        <div className="animate-[fadeUp_0.8s_ease-out]">
          <Telop text={text} />
        </div>
        <Cue />
      </button>
    );
  }

  const who = step.t === 'say' ? speakerName(step.who, vars) : '';
  return (
    <button className="absolute inset-0 z-10 flex items-end justify-center" {...fastTap(tap)}>
      <div className="pb-safe w-full px-0 pt-16">
        <div className="mb-5 animate-[fadeUp_0.25s_ease-out]">
          <DialogueWindow name={who} done={done}>
            {visible}
          </DialogueWindow>
        </div>
      </div>
    </button>
  );
}

/** under the message bar: names in hiragana, katakana or English (the voices read them right) */
function NameNote({ value, extra, kanji = false }: { value: string; extra?: string; kanji?: boolean }) {
  // M-R350: the day-1 呼び名 may have kanji — then its reading is asked right under it
  if (kanji) {
    const k = hasKanji(value);
    const bad = !!value.trim() && !nameWithReadingOk(value, k ? 'ア' : undefined);
    // client playtest 2026-11-30: no 「本名じゃなくてOK」 note any more (the placeholder says 呼び名orニックネーム)
    if (!bad && !k) return null;
    return <p className={`text-[11px] tracking-wide ${bad ? 'text-amber-200' : 'text-white/45'}`}>{bad ? '使えない文字が入っています' : '漢字の名前は、下に読み方（カタカナ）も入れてね'}</p>;
  }
  const bad = !!value.trim() && !nameCharsOk(value);
  return <p className={`text-[11px] tracking-wide ${bad ? 'text-amber-200' : 'text-white/45'}`}>{bad ? 'ひらがな・カタカナ・英語で入れてね' : `ひらがな・カタカナ・英語で${extra ? `　${extra}` : ''}`}</p>;
}

function Cue() {
  return (
    <span className="pb-safe absolute bottom-6 left-1/2 block h-4 w-4 -translate-x-1/2" aria-hidden>
      <svg viewBox="0 0 20 20" className="h-full w-full animate-[nextBob_1.2s_ease-in-out_infinite] drop-shadow-[0_0_6px_rgba(255,210,120,0.9)]">
        <path d="M3 5 L10 15 L17 5 L10 8 Z" fill="#f5d48a" />
      </svg>
    </span>
  );
}


/** client 2026-12-02: a pair side by side, well apart (the member's own look at the left, KIMORIN at the right) */
function pairSlot(k: number, n: number) {
  if (n !== 2) return spriteSlot(k, n);
  // (the member's look is a square cut-out with the figure in its middle: a narrow box would shrink it below KIMORIN)
  return { left: `${[29, 69][k]}%`, maxWidth: '80%' };
}

/** Spread 1–3 standing characters across the screen (three get a wider spread and narrower slots). */
function spriteSlot(k: number, n: number) {
  if (n === 1) return { left: '50%', maxWidth: '92%' };
  const span = n > 2 ? 62 : 44;
  return { left: `${50 - span / 2 + (span * k) / (n - 1)}%`, maxWidth: n > 2 ? '40%' : '52%' };
}

function MotionPlaceholder({ motion }: { motion: MotionId }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_center,#2a2140_0%,#07060d_70%)]">
      <div className="starfield" aria-hidden />
      <span className="sr-only">{motion}</span>
    </div>
  );
}

/** A choice made by tapping the thing itself (the two eggs on the altar: client 2026-10-29): they float over the
 *  darkened scene; the tapped one lights up and the other fades, then the story goes on. */
function TapPick({ pics, labels, onPick }: { pics: string[]; labels: string[]; onPick: (k: number) => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const pick = (k: number) => {
    if (picked !== null) return;
    setPicked(k);
    setTimeout(() => onPick(k), 900);
  };
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/45 px-4 animate-[fadeUp_0.5s_ease-out]">
      <div className="flex w-full max-w-md items-end justify-center gap-4">
        {pics.map((src, k) => (
          <button
            key={src}
            onClick={() => pick(k)}
            aria-label={labels[k]}
            className="flex w-1/2 flex-col items-center transition-all duration-500"
            style={{ opacity: picked === null || picked === k ? 1 : 0.15, transform: picked === k ? 'scale(1.12)' : undefined }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt=""
              className={`w-full drop-shadow-[0_0_24px_rgba(255,220,150,0.45)] ${picked === k ? 'brightness-125 drop-shadow-[0_0_40px_rgba(255,230,170,0.95)]' : ''}`}
              style={{ animation: picked === null ? `islandBob 3.2s ${k * 0.6}s ease-in-out infinite` : undefined }}
            />
            <span className="mt-2 text-[13px] tracking-[0.15em] text-amber-50/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">{labels[k]}</span>
          </button>
        ))}
      </div>
      {/* client 2026-12-01: no 「たまごをタップして選ぼう」 under the eggs any more */}
    </div>
  );
}

/** 星のホーム inside the story: the scripted place full screen; 〔次へ〕, or (on {neo}'s record) hearing them all, goes on */
function StoryHome({ place, neo, inviter, fly, words, onDone }: { place: 'takoyaki' | 'neo'; neo: string; inviter: string; fly: boolean; words?: string; onDone: () => void }) {
  const view = useMemo(() => (place === 'takoyaki' ? takoyakiRecord() : neoRecord({ neo, inviter, fly, words })), [place, neo, inviter, fly, words]);
  const done = useRef(false);
  const go = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };
  return (
    <div className="absolute inset-0 z-[40]" data-testid={`story-home-${place}`}>
      <PlanetHome planet="saturn" view={view} bare backdrop={place === 'takoyaki' ? TAKOYAKI_BACKDROP : undefined} onAllHeard={place === 'neo' ? go : undefined} />
      <button onClick={go} className="pt-safe absolute right-3 top-14 z-[60] rounded-full bg-white/90 px-4 py-1.5 text-sm font-black text-[#2a1630] shadow">
        次へ
      </button>
    </div>
  );
}

/** D04-S005c (M-R275; the prototype's korPicker): the 24 painted kororins, 6 × 4, no names (M-R268), 〔これにする〕 */
function KororinStep({ note, onDone }: { note: string; onDone: (pic: number) => void }) {
  const [sel, setSel] = useState(1);
  return (
    <div className="absolute inset-0 z-[40] flex flex-col items-center justify-center gap-3 overflow-hidden bg-[#140a22]/80 px-[14px] backdrop-blur-md" data-testid="kororin-step">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/planet-home/bg-saturn.webp" alt="" className="absolute inset-0 -z-10 h-full w-full object-cover object-bottom opacity-60" />
      <h3 className="text-center text-[17px] font-black text-white">あなたのコロリンを選んでね</h3>
      <div className="grid w-full max-w-[420px] grid-cols-6 gap-1.5" role="radiogroup" aria-label="あなたのコロリン">
        {KORORIN_PICS.map((k) => (
          <button
            key={k.n}
            type="button"
            role="radio"
            aria-checked={sel === k.n}
            aria-label={`コロリン ${k.n}`}
            onClick={() => setSel(k.n)}
            className={`flex items-center justify-center rounded-xl border px-[1px] pb-[3px] pt-1 ${sel === k.n ? 'border-amber-300 bg-white/25' : 'border-white/25 bg-white/10'}`}
          >
            <KororinPic pic={k.n} size={44} />
          </button>
        ))}
      </div>
      <button type="button" onClick={() => onDone(sel)} className="rounded-full bg-amber-300 px-7 py-3 text-[15px] font-black text-[#2a1630]">
        これにする
      </button>
      <small className="text-[11px] text-white/75">{note}</small>
    </div>
  );
}


/** M-R422: {bati}'s warp in the story — the same dive into the light as the right-bottom {bati}'s, then on */
function StoryWarp({ bati, onDone }: { bati: string | null; onDone: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const t = setTimeout(() => done.current(), 900);
    return () => clearTimeout(t);
  }, []);
  return <Warp dir="in" ms={650} from={null} picture={bati} glow="#bcd6ff" shape="disc" anchor={0.95} testId="story-warp" onSkip={() => done.current()} />;
}
