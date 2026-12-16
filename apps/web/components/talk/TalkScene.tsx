'use client';

import { BubbleFx, BUBBLE_FX_ANIM } from './BubbleFx';
import { moodOf, type ChatTextFx, type GagFx } from '@/lib/talk/chatFx';
import { ruleBeats, talkChunks, talkPlain, talkRuns, talkSentences, type TalkMark, type TalkIn, type TalkShape, type MarkedKind, type TalkBeat, type TalkFace, type TalkLook, type TalkMotion, type MiniDial, type MiniVoiceSpec, type BankVoiceView } from '@obolo/shared';
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Figure, TALK_CSS, type FigureState } from './Figure';
import { LiveFigure, type LiveRigSpec } from './LiveFigure';
import { AppThreads, HereThreads, type TalkThread } from './TalkThreads';
import { mangaRuns, type MoodShape, type TypeLevel } from '@/lib/talk/mangaType';
import type { SpiralRow } from '@/components/finds/SpiralList';
import { BRUSH_PLACE, SELF_TONES, TONES, toneOf, type TalkTone } from '@/lib/talk/looks';
import { BrushLyric } from './BrushLyric';
import { BrushRoomMotes } from './BrushRoomMotes';
import { CAMERA, type Direction, type Move } from '@/lib/talk/direction';
import { Subtitle, SubtitleScrim, SUBTITLE_CSS, subtitleStyle } from '@/components/story/Subtitle';
import { subtitlePieces } from '@/lib/story/subtitles';
import { AmbientFront, AmbientSky } from '@/components/story/Ambient';
import type { Planet } from '@/lib/story/ambient';
import type { HaloSpec } from '@/components/story/Halo';
import { unlockAudio } from '@/lib/onboarding/audio';
import { playClip, stopClip, type Clip } from '@/lib/voice/webVoice';
import { miniVoiceOf, playMiniVoice } from '@/lib/voice/miniVoice';
import { charTimes, playBankVoice } from '@/lib/voicebank/play';
import { zoomSpots } from '@/lib/talk/speakerZoom';
import { GROUP_SPEAKER_MAX, groupSpots, type GroupSpot } from '@/lib/talk/groupLayout';
import { freshPush, planPush, pushAt, pushFrame, PUSH, type PushMemory, type PushShot } from '@/lib/talk/speakerPush';
import { arcNudge, camCss, camSpeed, driftK, REST, restCam, settled, snapCam, speedBlur, stepCam, zoomAbout, type Cam, type CamMotion, type CamState } from '@/lib/talk/camRig';
import { useHeads } from '@/lib/talk/figureBox';
import { floorPlaceY } from '@/lib/talk/placeFloor';
import { ChatLyric, useTalkLite } from './ChatLyric';
import { crowdMotionOf } from '@/lib/talk/crowd';
import { BARGE_FADE_MS, onBargeIn } from '@/lib/voice/barge';
import { voiceUrlFor } from '@/lib/voice/soundPref';
import { OTS_BACK } from './SelfBack';
import { setTalkPlaying, TALK_SOUND_EVENT } from '@/lib/talk/talkSound';
import { RelicCluster, RelicHost } from '@/components/relic/Relic';
import { packPoseFile, type Cut, type FxDial, type SkyEvent } from '@/lib/talk/director';
import { duckStage, playSfx, playStinger, startAmbience } from '@/lib/talk/stageSound';
import { SkyFx } from './SkyFx';
import { CineFx, cinePin, useCineFxTier } from './CineFx';
import { backBlur, carryMood, cineTierFor, dofBlur, flareFor, gradeFor, raysFor, rimFilter, type MoodCarry } from '@/lib/talk/cine';
import { LetterSlam, ReactionBurst, SparkBurst, SplitCut } from './StageFx';
import type { TalkReaction } from '@obolo/shared';
import { FramedLyric, MANGA_FONT_HREF } from './StyleFx';
import { hueOfColour, lineLevel } from '@/lib/talk/chatStyle';
import { FONT_HREF as RUNE_FONT_HREF } from './RuneText';
import { audioCtx, masterBus } from '@/lib/onboarding/audio';
import { melodyBus, melodyOf, playMelody, timbreOf } from '@/lib/talk/melody';
import { playImpact, playSpecial } from '@/lib/talk/impactSfx';
import { isTalkMuted } from '@/lib/talk/talkSound';
import type { StylePoses } from '@/lib/talk/useChatPoses';

const MUTE_KEY = 'obolo.talk.muted';
/** the talk's own sound button is off (its choice is kept on this device) */
export function talkMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * 隣に並ぶトーク (M-R232〜M-R242, docs/story-rewrite/会話の画面.md, design/talk/proto.html): only the two standing side by
 * side low on the screen (you always at the right) with the place behind them, and at most two bubbles over their heads
 * (the newest lower, its tail toward its speaker). No ring, no circles (M-R241). Expressions and poses change with the
 * words, sentence by sentence (M-R238/M-R240); the camera moves in toward the one speaking (M-R242). Going back: dragging
 * down brings the past bubbles down one by one and both stand as they were then; 〔いまに戻る〕 comes back. A long bubble
 * scrolls inside; a card sits small in its bubble and opens big on a tap. Three or more: everyone in one row (you at the
 * right end), up to five full length, six or more chest up in two rows; the one speaking steps forward and glows; the
 * group's name and count small at the top.
 */
export type TalkPerson = {
  id: string;
  name: string;
  look: TalkLook | null;
  color: string;
  self?: boolean;
  /** a round icon for the small face (else the look's head is cut round) */
  avatar?: string | null;
  /** M-R245: the bubble colour (fixed per person); none = from `color` (you: 月光パール, {bati}: はちみつ, a dachi: セージ) */
  tone?: TalkTone;
  /**
   * M-R399 (a chat between members): their bubbles are a glowing pane of glass — faintly see-through frosted white
   * with a thin line glowing in this colour (their persona's); the words white
   */
  glass?: string;
  /** heard, not standing in the row (a voice from off the screen, 「？？？」): their bubbles only */
  offstage?: boolean;
  /** the figure's size in the row (a small round character stands smaller); 1 = the row's height */
  scale?: number;
  /**
   * how the figure holds itself (the story's MONBAN and OBOLON, client 2026-11-27): 'still' never bobs, tilts or hops;
   * 'divine' only floats very slowly (Figure's `poise`)
   */
  poise?: 'still' | 'divine';
  /** a disc of light behind their head, on their own front look (the story's MONBAN; components/story/Halo.tsx) */
  halo?: HaloSpec;
  /** where their head is, down from the top of the row's height (0..1; default 0.16, the talk looks' headroom) */
  headAt?: number;
  /**
   * stands in the back row (the story, M-R251 review: the front row holds the one speaking, the one they talk to and
   * you; everyone else stands behind them at about 80%, a little darker, until they speak)
   */
  back?: boolean;
  /** other views of this person (lib/story/views.json): seen from behind, from the side and at 3/4 (both facing left) */
  views?: { back?: string; side?: string; q3?: string };
};

/** the row camera (TalkScene onCamera / the 'obolo:camera' event) */
export type TalkCamera = { x: number; y: number; scale: number; originX: number; originY: number; turn: number; ms: number; stageBottom: number; stageHeight: number };

export type TalkItem = {
  id: string;
  /** the directed scene (lib/talk/direction.ts): the shot and the moves for this line; none = the plain talk camera */
  direction?: Direction;
  /** a TalkPerson id */
  who: string;
  text: string;
  /** shown instead of the person's name (a story line by someone else) */
  name?: string;
  /** a single face for the whole line (else the sentences' faces, else the rules from the words) */
  face?: TalkFace;
  motion?: TalkMotion;
  /** M-R238: each sentence's face and motion (they switch as the words come out) */
  faces?: TalkBeat[];
  /** a work / picture card: small in the bubble, big on a tap */
  card?: { thumb: ReactNode; full?: ReactNode; label?: string };
  /** R14: the length of the voice reading this line (ms): its words come out at the voice's pace, ending with it */
  voiceMs?: number;
  /** a voice message: a play button in the bubble (the speaker's mouth moves while it plays) */
  voice?: { url: string | null; seconds: number | null; /** client 2026-11-27: the voice alone, when `url` has a quiet sound mixed in (〔おとをけす〕) */ plainUrl?: string | null };
  /**
   * client 2026-12-09: spoken words in the sender's mini voice (shared miniVoice.ts), made on this phone — the words
   * come out with its blips and the mouth moves with it; about 3 s, then words only; a tap on the bubble stops it.
   * `dial`: this viewer's 演出 (ひかえめ softer and shorter).
   */
  mini?: { spec: MiniVoiceSpec; dial: MiniDial };
  /**
   * client 2026-12-14 (shared bankVoice.ts): the words in the sender's stock voice, made on this phone from the voice's
   * bank (lib/voicebank) — preferred over the mini voice when a message has both
   */
  bank?: BankVoiceView;
  /** client 2026-12-09: 演出つよめ in an ordinary talk — no bubble, the words land like lyrics (ChatLyric); the log stays plain */
  lyric?: boolean;
  /** the lyric line's gags (the SFX word, sweat / vein / gloom): off when ギャグ is ひかえめ */
  lyricGag?: boolean;
  /** client 2026-12-13: the pose a line strikes in the 神々しい / バトル漫画 chat (1 everyday, 2 big, 3 the special move) */
  styleLevel?: 1 | 2 | 3;
  chips?: { label: string; onPick: () => void; disabled?: boolean }[];
  /** under the words: the pages looked up, a map, a note */
  extra?: ReactNode;
  /**
   * R12: what was sent, as floating relics (components/relic): a 📎 file, a work, the portal of a pasted URL. They float
   * on the sender's side under the words (no bubble at all when there are no words); several float as a cluster.
   */
  relics?: ReactNode[];
  /** what the relics are, in words (the drawer's row of a line that has no words) */
  relicLabel?: string;
  /** the relics are all pictures: fanned, overlapping a little */
  relicFan?: boolean;
  /** still being written (streaming) */
  live?: boolean;
  /** M-R236: where its ★ / mark is kept (a small ★ at the bubble's / コロリン's top right; a long press opens the ring) */
  mark?: { kind: MarkedKind; id: string };
  /** a named pose of the speaker's look for this line (TalkLook.named: a story character's painted gesture) */
  pose?: string;
  /** client 2026-12-08: the ダチ talk's text effect by mood (lib/talk/chatFx.ts), played once when it is the newest */
  fx?: ChatTextFx;
  /** client 2026-12-09: the 演出ディレクター's cut for this line (lib/talk/director.ts): the camera's extra move, the text's face and physics, a sky event, a sound, the listeners' acting */
  cut?: Cut;
  /** client 2026-12-08: the 演出 typography (つよめ manga, ふつう mild; none at ひかえめ — lib/talk/mangaType.ts) */
  type?: TypeLevel;
  /** client 2026-12-08: the bubble's shape by the mood when the words gave none (nervous wobbly, gentle soft…) */
  moodShape?: MoodShape;
  /** client 2026-12-08: the viewer's ギャグ — a manga symbol (and its word) by the newest bubble */
  gag?: GagFx;
};


/**
 * a line being said: its words come out on a timeline (`times[i]` = ms when the i-th character shows), sentence by
 * sentence at each sentence's pace (M-R243, the prototype: 60 ms a character, 34 for a slam, 105 for a slow one; a
 * longer stop at 、。！？…, and 0.65 s between sentences); `cuts` = where each sentence ends (characters of the plain words)
 */
/** a small seeded random (the speaker push keeps its choices for a line on a re-render) */
function seededRand(key: string): () => number {
  let x = [...key].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 2166136261) || 1;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x / 4294967296;
  };
}
type Speech = { id: string; who: string; start: number; dur: number; len: number; cuts: number[]; times: number[]; beats: TalkBeat[]; typed: boolean; mouth: boolean; text: boolean; level?: () => number; clip?: Clip };
function speechOf(it: TalkItem, beats: TalkBeat[], streamed: boolean): Speech {
  const plain = [...talkPlain(it.text)];
  const len = plain.length;
  const parts = talkSentences(it.text);
  const flat = plain.join('');
  let from = 0;
  const cuts = parts.map((p) => {
    const i = flat.indexOf(p, from);
    from = (i < 0 ? from : i) + p.length;
    return [...flat.slice(0, from)].length;
  });
  const times: number[] = [];
  let t = 0;
  let k = 0;
  for (let i = 0; i < len; i++) {
    while (k < cuts.length - 1 && i >= cuts[k]) {
      k++;
      t += 650;
    }
    const pace = beats[Math.min(k, beats.length - 1)]?.in;
    const prev = plain[i - 1] ?? '';
    t += /[、。！？…!?]/.test(prev) ? (pace === 'slow' ? 380 : 210) : pace === 'slow' ? 105 : pace === 'slam' ? 34 : 60;
    times.push(t);
  }
  // R14 (client 2026-11-25: {bati} speaks faster): a line read aloud reveals at its voice's pace — the last word shows a
  // little before the voice ends (never slower than 0.4×, never faster than 3× the typed pace)
  if (!streamed && it.voiceMs && t > 0) {
    const k = Math.min(3, Math.max(0.4, (it.voiceMs * 0.9) / t));
    for (let i = 0; i < times.length; i++) times[i] = Math.round(times[i] * k);
    t = times[times.length - 1] ?? t;
  }
  const dur = streamed ? Math.max(900, parts.length * 900) : Math.max(900, t + 250);
  return { id: it.id, who: it.who, start: Date.now(), dur, len, cuts, times, beats, typed: !streamed, mouth: !streamed, text: len > 0 };
}
/** M-R244: one bubble of an utterance (its words as written, where they start among the plain characters, its sentences) */
type Unit = { key: string; item: TalkItem; text: string; first: boolean; last: boolean; from: number; len: number; s0: number; s1: number; beats: TalkBeat[] };
function unitsOf(it: TalkItem, beats: TalkBeat[]): Unit[] {
  if (!it.text) return [{ key: it.id, item: it, text: '', first: true, last: true, from: 0, len: 0, s0: 0, s1: 1, beats }];
  const chunks = talkChunks(it.text, beats);
  let from = 0;
  return chunks.map((c, k) => {
    const len = [...talkPlain(c.text)].length;
    const u = { key: chunks.length > 1 ? `${it.id}#${k}` : it.id, item: it, text: c.text, first: k === 0, last: k === chunks.length - 1, from, len, s0: c.from, s1: c.to, beats: beats.slice(c.from, c.to) };
    from += len;
    return u;
  });
}
/**
 * subtitles: one sentence at a time, two lines at most (about 15–17 characters a line at 390 px, fewer where the line breaks at a phrase: 24 a piece) — a longer sentence is
 * cut further at 「、」 (the words unchanged, marks kept whole: Subtitle.tsx subtitlePieces). Each piece takes its own
 * look from its own words (a shout piece slams, the calm one after it does not).
 */
const SUB_MAX = 24;
function subUnitsOf(it: TalkItem, beats: TalkBeat[]): Unit[] {
  const base = unitsOf(it, beats);
  const out: Unit[] = [];
  for (const u of base) {
    const pieces = subtitlePieces(u.text, SUB_MAX);
    if (pieces.length <= 1) {
      out.push(pieces.length ? { ...u, text: pieces[0].text } : u);
      continue;
    }
    pieces.forEach((pc, k) => {
      const own = ruleBeats(talkPlain(pc.text));
      out.push({ ...u, key: `${u.key}~${k}`, text: pc.text, first: u.first && k === 0, last: u.last && k === pieces.length - 1, from: u.from + pc.from, len: pc.len, s0: -1, s1: -1, beats: own.length ? own : u.beats });
    });
  }
  return out;
}
/** how many characters are out after `ms` */
const charsAt = (sp: Speech, ms: number) => {
  if (!sp.typed) return Math.floor((ms / sp.dur) * sp.len);
  let n = 0;
  while (n < sp.times.length && sp.times[n] <= ms) n++;
  return n;
};
/** the row under the bar (bar.below), px */
export const BELOW_H = 34;
/** the prototype's glass round button (design/talk/proto.html .ib) */
export const GLASS = 'relative grid h-[42px] w-[42px] flex-none place-items-center rounded-full border border-[rgba(210,220,255,.22)] bg-[rgba(16,22,64,.46)] text-[#f4f1ff] backdrop-blur-[10px]';
const PILL = 'rounded-full border border-[rgba(210,220,255,.22)] bg-[rgba(16,22,64,.6)] px-5 py-2 text-[13px] font-bold text-[#f4f1ff] backdrop-blur-[10px]';
/** the story's own bubbles (Mincho, dark glass with a gold line, yours in gold): its scenes keep their world in the row */
export type TalkSkin = 'app' | 'story';
const SkinCtx = createContext<TalkSkin>('app');
export const STORY_SERIF = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
const STORY_THEM: TalkTone = { id: 'story', name: 'story', a: 'rgba(40,30,60,.86)', b: 'rgba(16,11,27,.9)', line: 'rgba(240,205,140,.42)', ink: '#f8f2e6' };
const STORY_ME: TalkTone = { id: 'story-me', name: 'story-me', a: '#fbe9b7', b: '#dca552', line: '#c98f3a', ink: '#2b1b06' };
export const TALK_FONT = "'Zen Maru Gothic','Hiragino Maru Gothic ProN','Yu Gothic',system-ui,sans-serif";
const LONG = 70;

/** client 2026-12-09: the group's 「やぁ」 timing (the first after the stage settles, then one by one) */
const GREET_FIRST_MS = 650;
const GREET_STEP_MS = 720;
/** how long the 「やぁ」s take (unread lines start after them) */
export const greetMs = (g: { people: unknown[] } | null | undefined) => (g?.people.length ? GREET_FIRST_MS + g.people.length * GREET_STEP_MS : 0);
const reducedQuery = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/**
 * client 2026-12-09 (scratchpad look-on-moon-4): a member's figure lit like the Moon — a thin cool rim from above-left, a
 * soft blue spill and a slight grade, so the clean cel lines sit IN the painted temple instead of over it
 */
const MOON_LIGHT = 'drop-shadow(-1.5px -1.5px 0 rgba(200,214,255,.5)) drop-shadow(0 0 7px rgba(140,165,255,.22)) saturate(.93) contrast(.97)';

export function TalkScene({
  people,
  items,
  thinking,
  greet,
  dancing,
  waitAct,
  placePush,
  castBy,
  listening = false,
  place: placeTall,
  placeWide,
  groupRule = 'b',
  group,
  composer,
  keyboard = false,
  top = 8,
  fixedSelfFace = false,
  audioSrc,
  onPlayingChange,
  unreadFrom,
  loading = false,
  onRing,
  bar,
  hint = true,
  onTap,
  voice,
  noMute = false,
  onCrowd,
  behind,
  dock,
  transparent = false,
  stageStyle,
  tapThrough = false,
  skin = 'app',
  lines = 'bubbles',
  selfName,
  plate,
  onCamera,
  ambient,
  log = false,
  framing,
  otsAt = 0.44,
  otsStand,
  placeAspect: placeAspectTall,
  placeFloor: placeFloorTall,
  placeFx,
  stage,
  onReachTop,
  zoomSpeaker = false,
  pushCam,
  moonLight = false,
  styleOf,
  stylePoses,
  brushOf,
  brushRoom,
  liveOf,
  liveRig,
  reactions,
  stageAmbience = false,
}: {
  /** client 2026-12-09: the talk's quick reactions (拍手 / 爆笑 / びっくり / すき): the new ones bloom over the stage */
  reactions?: readonly TalkReaction[];
  /** client 2026-12-09: the Moon's soft ambience under the talk (ダチ / group / {bati}) */
  stageAmbience?: boolean;
  /** client 2026-12-09: the one speaking comes forward, larger; the others step aside, smaller and dimmer (ダチ talks) */
  zoomSpeaker?: boolean;
  /**
   * client 2026-12-10: the speaker push (lib/talk/speakerPush.ts) at this viewer's 演出 — the camera snaps in on the one
   * speaking, big, and pulls back when they finish (ダチ 1:1 and groups); the line's own shots (Direction) are left out
   */
  pushCam?: FxDial;
  /**
   * client 2026-12-09: the members' figures lit like the Moon around them — a soft cool rim, a slight grade and a soft
   * shadow under the feet (left out on a slow phone)
   */
  moonLight?: boolean;
  /**
   * client 2026-12-13: 「チャットの演出」 per sender — each person's own style when it is 神々しい / バトル漫画 (missing:
   * アニメ, the chat as it is). Their lines strike their poses (`stylePoses`), land as big framed words around them, sound
   * as their melody; the backdrop, the words, the sound and the cut-in follow the one speaking, with a film cut between styles
   */
  styleOf?: Readonly<Record<string, 'divine' | 'manga'>>;
  /** the poses of the people in their own style (by their id here; a missing one: they stand in their own look) */
  stylePoses?: StylePoses;
  /**
   * client 2026-12-13 — 「筆」: who speaks in the brush style (their big lines in the brush face, phrase-broken, with a brush
   * stroke drawn on under the words as they land — components/talk/BrushLyric). They stand in their own look (no poses).
   */
  brushOf?: Readonly<Record<string, true>>;
  /** the viewer chose 筆: the place in its brush-touch painting where there is one (lib/talk/looks BRUSH_PLACE) */
  brushRoom?: boolean;
  /**
   * client 2026-12-14 — 「ライブ」 (design/spec/chat-v2.md): who speaks in ライブ (their words in 筆 — they are in brushOf too),
   * and the rig of those who have one (their own moving painted figure, components/talk/LiveFigure). Without a rig, or
   * where the rig cannot run, they stand in their painted look as before.
   */
  liveOf?: Readonly<Record<string, true>>;
  liveRig?: Readonly<Record<string, LiveRigSpec>>;
  /** R10: the log scrolled to its top — older lines are asked for (they come in above, where you are reading stays) */
  onReachTop?: () => void;
  /** R9: where the partner stands in the over-the-shoulder framing (0..1 of the width) */
  otsAt?: number;
  /**
   * moon-zone plates: the partner stands on the place itself — `v`, where their feet are on the picture (0..1 of its
   * height), and `h`, their height as a share of the picture's drawn width — so they stay beside what they stand by
   * (the temple bowl) at any screen size. Needs placeAspect.
   */
  otsStand?: { v: number; h: number };
  /** R9: the place picture's width / height (for placeFx's cover mapping) */
  placeAspect?: number;
  /**
   * client 2026-12-09 ("KIMORIN floats in mid-air"): where the walkable ground is in the place picture (0..1 of its height)
   * — the picture is moved so that line lies under the front row's feet (and the figures follow if it cannot move far
   * enough), on every screen shape. Needs placeAspect.
   */
  placeFloor?: number;
  /**
   * R9: something drawn on the place itself (the temple bowl's glow), in the place's own box so it drifts and moves with
   * it; `at(u, v)` maps a point of the picture (0..1) to px in that box through the same cover fit, `scale` = px per
   * picture width.
   */
  placeFx?: (m: { at: (u: number, v: number) => { x: number; y: number }; scale: number }) => ReactNode;
  /**
   * client 2026-11-25: something in the scene's air over the place (the spell's talismans floating over the bowl): drawn
   * in screen px over the place and under the talk (it stays while the talk scrolls); `at(u, v)` maps a point of the
   * place picture to the screen, `top` = the lowest the bar lets it reach. It returns where it starts (`top`): the talk
   * ends above it.
   */
  stage?: (m: { w: number; h: number; top: number; at: (u: number, v: number) => { x: number; y: number }; scale: number }) => { node: ReactNode; top: number } | null;
  /**
   * client 2026-11-24 (iPad, R7): the whole talk as a log — every bubble in one column over the place, the past ones
   * moving up and fading out toward the top; scrolling up reads back the whole talk, scrolling down returns to now (no
   * drag-to-the-past steps). The Moon chat and the ダチ talk.
   */
  log?: boolean;
  /**
   * 'ots' (client 2026-11-24): face to face, over your shoulder — you large in the foreground seen from behind (your
   * back view; the talk cast's back while looks have none), the partner further back facing the camera. Two only.
   */
  framing?: 'ots';
  people: TalkPerson[];
  items: TalkItem[];
  /** who is making a reply (the 'thinking' face and a slow sway) */
  thinking?: string | null;
  /**
   * client 2026-12-09: joining a group (or opening it after a while) — each one there says 「やぁ」 in turn with a little
   * hop and their mini voice; `key` changes to play it again. Before any unread lines are played.
   */
  greet?: { key: string; people: { id: string; spec: MiniVoiceSpec }[] } | null;
  /** client 2026-12-09: {bati} looking something up — his search-magic dance (a looping move) and one small line */
  dancing?: { who: string; line: string } | null;
  /**
   * client 2026-12-09 (the long-magic wait v2): one keeping you company while a work is made — `node` drawn around their
   * figure (props: dumbbells, a baton, a film camera …), `body` the motion of their whole figure (components/atelier/WaitActs)
   */
  waitAct?: { who: string; key: string; node: ReactNode; body?: CSSProperties } | null;
  /**
   * client 2026-12-09: the camera leans in toward a point of the place (the bowl, while a work is waited for): the place
   * and its effects grow `k` times around (u, v) of the place picture; the figures and the talk stay; `stage` is laid out
   * in the leaned-in place
   */
  placePush?: { k: number; u: number; v: number } | null;
  /**
   * R11 (client): who is casting (the Moon temple's {bati} starting a making): it sways into the cast and a stream of
   * light flies from it toward the middle of the place (the bowl behind); its move to its cast spot takes half a second
   */
  castBy?: string | null;
  /** you are recording or typing: the others turn to you and nod */
  listening?: boolean;
  /** the place behind them (an image URL); none = what is behind the talk */
  place?: string;
  /** client 2026-12-12: the same place painted wide, used on a screen wider than tall (iPad sideways) so its sky shows */
  placeWide?: { src: string; aspect: number; floor?: number };
  /** client 2026-12-12: the group's floor rule (lib/talk/groupLayout.ts): b = the speaker + two at the sides, a = the speaker alone */
  groupRule?: 'a' | 'b';
  group?: { name: string; count: number };
  composer?: ReactNode;
  /** the keyboard is up: chest up and moved up */
  keyboard?: boolean;
  /** px kept free at the top (the shell's buttons) */
  top?: number;
  /** M-R234 「表情を変えない」 */
  fixedSelfFace?: boolean;
  audioSrc?: (url: string) => Promise<string | null>;
  onPlayingChange?: (playing: boolean) => void;
  /** M-R239: the first unread line (opening plays the last read one and every unread one); none = nothing unread */
  unreadFrom?: number | null;
  /** the lines are still being loaded (what is there when they come counts as already said) */
  loading?: boolean;
  /** M-R236: a long press on a line (its ★ / mark ring) */
  onRing?: (item: TalkItem, at: { x: number; y: number }) => void;
  /** the top bar (glass buttons): the conversations (or 〔過去の言葉〕), the partner's name, the mute and Bluena */
  bar?: {
    title: ReactNode;
    /** a tap on the name (a ダチ talk: their profile, with ブロック / 通報 under its 〔…〕) */
    onTitle?: () => void;
    /** the shell's left drawer (the conversations); none = this talk's own drawer of what was said */
    onList?: () => void;
    onBack?: () => void;
    unread?: boolean;
    left?: ReactNode;
    right?: ReactNode;
    /** a small row just under the bar (the Moon chat's tabs: バティ | ダチ | ブルーナ) */
    below?: ReactNode;
    /** at the top of this talk's own drawer (settings, the looks …) */
    drawer?: ReactNode;
    /** this talk's own drawer: 'app' = the signed-in app's threads (choosing one goes to the atelier); else the threads given */
    threads?: 'app' | { list: TalkThread[]; current: string; days?: (thread: string) => SpiralRow[] };
  };
  /** 「画面を押すと、次の言葉へ進みます」 while lines are played in a row */
  hint?: boolean;
  /** a tap while nothing is being said (the story goes on to its next step) */
  onTap?: () => void;
  /** a voice played outside (the story's line voices): whose mouth moves, and its loudness */
  voice?: { who: string | null; level?: () => number };
  /** the page has its own mute button */
  noMute?: boolean;
  /** client 2026-12-12: a big group's stars (+N) tapped — the members' list */
  onCrowd?: () => void;
  /** client 2026-12-08: a layer over the place and under the people (a strong moment's backdrop — components/dachi/BeatLayer) */
  behind?: ReactNode;
  /** px kept free at the bottom (the answers under the talk); default 110 (64 with the keyboard) */
  dock?: number;
  /** no background of its own: the scene behind shows through (the story's stills and motions) */
  transparent?: boolean;
  /** on the row of people (the story's vanish) */
  stageStyle?: React.CSSProperties;
  /** a tap on a bubble is a tap on the screen (the story: it goes on; no replay, no opening) */
  tapThrough?: boolean;
  /** the bubbles' look: the app's (default) or the story's own */
  skin?: TalkSkin;
  /** 'subtitles': the story's lines as film subtitles at the lower third, no bubbles ("bubbles = chat, subtitles = story") */
  lines?: 'bubbles' | 'subtitles';
  /** your name over your subtitles (else 「あなた」) */
  selfName?: string;
  /** a background plate made for the row (lib/onboarding/plates.ts): its floor at the row's ground line, moved by the camera with the row */
  plate?: { src: string; floorY: number; aspect: number; horizonY?: number; skyMask?: string };
  /**
   * the living background (components/story/Ambient.tsx): the sky drifting behind the row (with the plate, moved by the
   * same camera; else over the still) and a light planet effect in front of the figures, under the words
   */
  ambient?: { planet: Planet; sceneId: string | null; still?: string | null; paused?: boolean };
  /**
   * the row camera now (the directed scene), for layers that follow it with parallax (the ambient sky and dust): x / y
   * the shift in px, scale, the point it scales about (px from the stage's top-left), its move in ms. Also sent as the
   * window event 'obolo:camera'.
   */
  onCamera?: (c: TalkCamera) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 390, h: 700 });
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    // a moment with no size (the talk hidden behind a full-screen step, a page in the background) is not a size: the
    // last real one stays (else the row collapsed to nothing and stayed so — M-R251 review playthroughs)
    const measure = () => {
      const w = el.clientWidth || window.innerWidth;
      const h = el.clientHeight || window.innerHeight;
      if (w > 0 && h > 0) setSize((s) => (s.w === w && s.h === h ? s : { w, h }));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);
  const [reduced, setReduced] = useState(false);
  // client 2026-12-09: a slow phone gets the figures without their moon light (filters cost on every frame)
  const talkLite = useTalkLite();
  useEffect(() => setReduced(reducedQuery()), []);

  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  // each standing picture's width / height (to keep a wide one inside the screen)
  const [aspects, setAspects] = useState<Record<string, number>>({});
  const standKey = people.map((p) => p.look?.stand ?? '').join('|');
  useEffect(() => {
    for (const p of people) {
      const u = p.look?.stand;
      if (!u || aspects[u]) continue;
      const im = new Image();
      im.onload = () => setAspects((a) => ({ ...a, [u]: im.naturalWidth / im.naturalHeight }));
      im.src = u;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [standKey]);
  const self = people.find((p) => p.self);
  const others = people.filter((p) => !p.self && !p.offstage);
  // M-R249: no look of yours yet (day 1 until the look is made on day 2's Moon) — first person: you are not shown, the
  // partners stand in the middle facing you, your words come from the bottom right with the tail off the screen toward you
  // (the over-the-shoulder framing always stands you in it: your back needs no look of your own)
  const firstPerson = !!self && !self.look && !(framing === 'ots' && self.views?.back);
  const row = self && !firstPerson ? [...others, self] : others;
  // the moment your look is made: you step in beside the partner for the first time (light gathering into you, ~1.1 s)
  const wasFirst = useRef(firstPerson);
  const [arriving, setArriving] = useState(false);
  useEffect(() => {
    const was = wasFirst.current;
    wasFirst.current = firstPerson;
    if (!was || firstPerson) return;
    setArriving(true);
    const t = setTimeout(() => setArriving(false), 1400);
    return () => clearTimeout(t);
  }, [firstPerson]);
  const n = row.length;
  const isGroup = n >= 3;

  // who talks now (M-R238/M-R239): one line at a time is "said" — its words come out (or its voice plays), the speaker's
  // mouth moves, and each sentence's face and motion come in as the words reach it. Lines can be played in a row (a
  // thread opened with unread lines); a tap goes on to the next line, a long press to the end.
  const [speech, setSpeech] = useState<Speech | null>(null);
  // client 2026-12-14: ライブ figures that could not run here (they fall back to their painted look)
  const [liveFail, setLiveFail] = useState<Record<string, true>>({});
  // …and those whose first frame is drawn (until then their painted look stands there: no empty place while it loads)
  const [liveReady, setLiveReady] = useState<Record<string, true>>({});
  const speechRef = useRef<Speech | null>(null);
  speechRef.current = speech;
  const [hold, setHold] = useState<Record<string, { face: TalkFace; until: number }>>({});
  // the named pose each speaker shows (a story line's painted gesture), until their next line
  const [poseHold, setPoseHold] = useState<Record<string, string | undefined>>({});
  const [react, setReact] = useState<Record<string, { motion: TalkMotion; key: number }>>({});
  const [cursor, setCursor] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    try {
      setMuted(localStorage.getItem(MUTE_KEY) === '1');
    } catch {
      /* no storage */
    }
  }, []);
  // client 2026-12-08 (バティにたのむ): {bati} mutes / unmutes every talk ("音を消して", its first chip)
  useEffect(() => {
    const on = (e: Event) => {
      const m = !!(e as CustomEvent<{ muted: boolean }>).detail?.muted;
      setMuted(m);
      if (m) stopClip();
    };
    window.addEventListener(TALK_SOUND_EVENT, on);
    return () => window.removeEventListener(TALK_SOUND_EVENT, on);
  }, []);
  useEffect(() => {
    setTalkPlaying(!!speech?.clip);
    return () => setTalkPlaying(false);
  }, [speech?.clip]);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const after = useRef<(() => void) | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const streamedIds = useRef(new Set<string>());
  for (const i of items) if (i.live) streamedIds.current.add(i.id);
  const beatsOf = (it: TalkItem) => (it.faces?.length ? it.faces : it.face ? [{ face: it.face, motion: it.motion }] : ruleBeats(it.text, !!byId.get(it.who)?.self));

  /** says one line; `then` runs when it is over (or cut short) */
  const say = (it: TalkItem, then?: () => void, streamed = false) => {
    stopClip();
    after.current = then ?? null;
    setPoseHold((h) => (h[it.who] === it.pose ? h : { ...h, [it.who]: it.pose }));
    const base = speechOf(it, beatsOf(it), streamed);
    if (it.voice) {
      const secs = it.voice.seconds ?? 3;
      // no sound (muted, not unlocked yet, no file): the words and the mouth only, for the voice's length
      const quiet = { ...base, dur: Math.max(900, secs * 1000), typed: false, mouth: true };
      setSpeech(quiet);
      onPlayingChange?.(true);
      if (!mutedRef.current && it.voice.url)
        void (async () => {
          // client 2026-11-27: with the sound turned off on this device, the voice alone (lib/voice/soundPref.ts)
          const file = voiceUrlFor(it.voice!)!;
          const url = audioSrc ? await audioSrc(file) : file;
          const clip = url ? await playClip(url) : null;
          if (!clip) return;
          setSpeech((cur) => (cur?.id === it.id ? { ...cur, start: Date.now(), dur: clip.duration * 1000 + 150, level: clip.level, clip } : cur));
        })();
      return;
    }
    if (it.bank && !streamed && base.len) {
      // client 2026-12-14: the stock voice — the words start at once at a calm pace; when the voice is made (the bank is
      // fetched once and cached) the words and the mouth follow it. Muted: the words only.
      setSpeech({ ...base, start: Date.now(), dur: Math.max(900, base.len * 150), typed: true, mouth: true });
      onPlayingChange?.(true);
      if (!mutedRef.current)
        void playBankVoice(it.bank).then((made) => {
          if (!made?.clip || !alive.current) return;
          const ms = made.plan.total * 1000;
          setSpeech((cur) => (cur?.id === it.id ? { ...cur, start: Date.now(), times: charTimes(base.len, ms), dur: ms + 150, level: made.clip!.level, clip: made.clip! } : (made.clip!.stop(), cur)));
        });
      return;
    }
    if (it.mini && !streamed && base.len) {
      // client 2026-12-09: the mini voice — the words come out with its blips (the plan's times), about 3 s of voice
      // then the typed pace; muted: the same timing, silent
      const beats = beatsOf(it);
      const made = mutedRef.current ? { plan: miniVoiceOf(it.text, it.mini.spec, beats, it.mini.dial).plan, clip: null } : playMiniVoice(it.text, it.mini.spec, beats, it.mini.dial);
      const times = made.plan.chars.length === base.len ? made.plan.chars : base.times;
      const end = Math.max((times[times.length - 1] ?? 0) + 250, made.plan.dur * 1000 + 150, 900);
      setSpeech({ ...base, start: Date.now(), times, dur: end, typed: true, mouth: true, ...(made.clip ? { level: made.clip.level, clip: made.clip } : {}) });
      onPlayingChange?.(true);
      return;
    }
    setSpeech(base);
  };
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  /** a named pose stays a little after the line, then the plain picture again (not while their voice still plays) */
  const dropPose = (who: string, pose: string | undefined) => {
    if (!pose) return;
    setTimeout(() => {
      if (!alive.current) return;
      if (voiceRef.current?.who === who) return dropPose(who, pose);
      setPoseHold((h) => (h[who] === pose ? { ...h, [who]: undefined } : h));
    }, 2200);
  };
  const finish = () => {
    // client 2026-12-09: the side effects outside the state updater (a clip stopping inside it set the mini player's
    // state while React rendered this scene — "Cannot update a component while rendering a different component")
    const cur = speechRef.current;
    if (cur) {
      const last = cur.beats[cur.beats.length - 1];
      if (last) setHold((h) => ({ ...h, [cur.who]: { face: last.face, until: Date.now() + 2200 } }));
      dropPose(cur.who, itemsRef.current.find((x) => x.id === cur.id)?.pose);
      cur.clip?.stop();
    }
    setSpeech(null);
    onPlayingChange?.(false);
    const then = after.current;
    after.current = null;
    then?.();
  };
  /** plays from line i to the end, one after another */
  const playFrom = (i: number) => {
    const list = itemsRef.current;
    if (i >= list.length) return setCursor(null);
    setCursor(i);
    say(list[i], () => playFrom(i + 1));
  };
  const skipAll = () => {
    after.current = null;
    stopClip();
    setSpeech(null);
    setCursor(null);
    onPlayingChange?.(false);
  };

  useEffect(() => {
    if (!seen.current) {
      if (loading) return;
      seen.current = new Set(items.filter((i) => !i.live).map((i) => i.id));
      // M-R239: opened with unread lines — the last read one and every unread one, in order, to the end
      if (unreadFrom != null && unreadFrom >= 0 && unreadFrom < items.length) {
        const from = Math.max(0, unreadFrom - 1);
        setCursor(from);
        // once (the effect runs again on every new list of people; this must not be cleared by it); after the 「やぁ」s
        setTimeout(() => alive.current && playFrom(from), 500 + greetMs(greet));
      }
      return;
    }
    const fresh = items.filter((i) => !seen.current!.has(i.id) && !i.live);
    for (const i of fresh) seen.current.add(i.id);
    const last = fresh[fresh.length - 1];
    // a new line while lines are being played joins the row by itself (R10: older lines loaded above are never said)
    if (!last || cursor != null || last.id !== items[items.length - 1]?.id) return;
    // a line that was streamed has shown its words already: its faces run on quicker, nothing is typed again
    say(last, undefined, streamedIds.current.has(last.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, byId, loading]);
  // client 2026-12-09: the group's 「やぁ」 — one after another, a small hop and the mini voice, a 「やぁ」 by their head
  const [greetNow, setGreetNow] = useState<string | null>(null);
  useEffect(() => {
    if (!greet?.people.length) return;
    const timers: number[] = [];
    greet.people.forEach((g, k) => {
      timers.push(
        window.setTimeout(() => {
          if (!alive.current) return;
          setGreetNow(g.id);
          if (!reduced) setReact((r) => ({ ...r, [g.id]: { motion: 'hop', key: (r[g.id]?.key ?? 0) + 1 } }));
          if (!mutedRef.current) playMiniVoice('やぁ', g.spec, [{ face: 'smile', motion: 'hop' }], 'normal', { volume: 0.7 });
        }, GREET_FIRST_MS + k * GREET_STEP_MS),
      );
    });
    timers.push(window.setTimeout(() => alive.current && setGreetNow(null), GREET_FIRST_MS + greet.people.length * GREET_STEP_MS + 300));
    return () => timers.forEach((t) => window.clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [greet?.key]);
  // R14 (client 2026-11-25): barge-in — the member pressed the mic / started typing: the voice fades out, the line being
  // said shows whole, the lines queued after it stay in the talk as words (not said)
  const skipRef = useRef<() => void>(() => undefined);
  skipRef.current = () => {
    after.current = null;
    stopClip(BARGE_FADE_MS);
    setSpeech((cur) => {
      if (cur) setHold((h) => ({ ...h, [cur.who]: { face: cur.beats[cur.beats.length - 1]?.face ?? 'normal', until: Date.now() + 1200 } }));
      return null;
    });
    setCursor(null);
    onPlayingChange?.(false);
  };
  useEffect(() => onBargeIn(() => skipRef.current()), []);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      after.current = null;
      stopClip();
    };
  }, []);
  // a line being streamed: its speaker talks meanwhile
  const liveWho = items.find((i) => i.live)?.who;
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), speech ? 90 : 400);
    return () => clearInterval(t);
  }, [speech]);
  const now = Date.now();
  // where the speech is: the characters out, the sentence, its beat
  const at = speech ? Math.min(1, (now - speech.start) / speech.dur) : 1;
  const beatNow = (() => {
    if (!speech || at >= 1 || !speech.beats.length) return null;
    const out = charsAt(speech, now - speech.start);
    const idx = speech.cuts.findIndex((c) => c > out);
    const k = speech.typed || speech.text ? (idx < 0 ? speech.cuts.length - 1 : idx) : Math.floor(at * speech.beats.length);
    return { who: speech.who, beat: speech.beats[Math.min(k, speech.beats.length - 1)], k };
  })();
  // a new sentence: its motion, once, and its face
  const lastBeat = useRef<string>('');
  const [quake, setQuake] = useState(0);
  // ── client 2026-12-09: the 演出ディレクター — each line's cut plays when it starts (sound, sky, the listeners, a split) ──
  const [boost, setBoost] = useState<{ id: string; key: number } | null>(null);
  const cutOf = (it: TalkItem | undefined): Cut | undefined => {
    const c = it?.cut;
    if (!c || !it) return c;
    // 〔もう一回、大げさに〕: the same line at full staging
    if (boost?.id === it.id) return { ...c, cam: c.cam === 'none' || c.cam === 'slow' ? 'punch' : c.cam, rack: true, physics: c.physics === 'none' ? 'bounce' : c.physics, extrude: true, sky: c.sky ?? 'sparkle', stinger: true, act: c.act ?? 'startle', peak: true };
    return c;
  };
  const speechCut = speech ? cutOf(items.find((i) => i.id === speech.id)) : undefined;
  // client 2026-12-09 (映像の質をもう一段上げる): the film layer — the last cut's grade lingers until the next line lands
  const anyCut = items.some((i) => i.cut);
  const cineFxTier = useCineFxTier(anyCut);
  const [cineCut, setCineCut] = useState<{ cut: Cut; key: string; who: string; carry: MoodCarry } | null>(null);
  const toCine = (cut: Cut, key: string, who: string) =>
    setCineCut((prev) => (prev?.key === key ? prev : { cut, key, who, carry: carryMood(prev?.carry ?? null, { family: cut.family, mood: cut.mood, tone: cut.tone }) }));
  useEffect(() => {
    if (speech && speechCut && !past) toCine(speechCut, speech.id, speech.who);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speech?.id, speech?.start]);
  // the user's own line sets the colour too (「合格した！！」 goes golden before the answer comes)
  const newestCutItem = (() => {
    for (let i = items.length - 1; i >= 0; i--) if (items[i].cut) return items[i];
    return undefined;
  })();
  useEffect(() => {
    const it = newestCutItem;
    const cut = cutOf(it);
    if (it && cut && !past && byId.get(it.who)?.self) toCine(cut, it.id, it.who);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newestCutItem?.id]);
  const lastLevel = cineCut?.cut.level ?? items.find((i) => i.cut)?.cut?.level ?? 'normal';
  // the camera's extra moves restart on every line (two sets of keyframes, alternated)
  const cutAlt = speech && items.findIndex((i) => i.id === speech.id) % 2 ? 'B' : 'A';
  const [sky, setSky] = useState<{ kind: NonNullable<Cut['sky']>; key: string } | null>(null);
  /** the art pack: a manga letter slammed in by the speaker, and the story characters' painted poses for a beat */
  const [letter, setLetter] = useState<{ cut: NonNullable<Cut['letter']>; key: string; x: number; delay: number } | null>(null);
  const [packPose, setPackPose] = useState<Record<string, { url: string; key: string }>>({});
  const poseFor = (id: string, url: string | null, key: string, delay: number, ms: number) => {
    if (!url) return;
    window.setTimeout(() => setPackPose((m) => ({ ...m, [id]: { url, key } })), delay);
    window.setTimeout(() => setPackPose((m) => (m[id]?.key === key ? Object.fromEntries(Object.entries(m).filter(([k]) => k !== id)) : m)), delay + ms);
  };
  const [split, setSplit] = useState<{ a: string; b: string; key: string } | null>(null);
  const lastCut = useRef('');
  useEffect(() => {
    if (!speech) return;
    const key = `${speech.id}:${speech.start}`;
    if (key === lastCut.current) return;
    lastCut.current = key;
    const it = items.find((i) => i.id === speech.id);
    const c = cutOf(it);
    if (!c || past) return;
    // client 2026-12-13: a line of one in 神々しい / バトル漫画 sounds its own melody and impacts (below), not the anime stings
    const chatStyle = styleOf?.[speech.who] ?? null;
    if (c.sfx && !chatStyle) playSfx(c.sfx, c.holdMs);
    if (c.stinger && !chatStyle) playStinger(c.holdMs + 120);
    if (c.sky) setSky({ kind: c.sky, key });
    if (c.split && it && !pushCam) {
      const k = items.findIndex((i) => i.id === it.id);
      const prev = k > 0 ? items[k - 1] : null;
      // two replies landing together — both faces for a moment (never you + a reply: that's just a conversation)
      const self = (w: string) => !!people.find((x) => x.id === w)?.self;
      if (prev && prev.who !== it.who && !self(prev.who) && !self(it.who)) setSplit({ a: prev.who, b: it.who, key });
    }
    if (c.letter && !chatStyle) {
      setLetter({ cut: c.letter, key, x: bloomX(speech.who, 0), delay: c.holdMs });
      window.setTimeout(() => setLetter((l) => (l?.key === key ? null : l)), c.holdMs + 1500);
    }
    if (!reduced) {
      const sp = people.find((x) => x.id === speech.who);
      if (c.pose && sp && !sp.self && !chatStyle) poseFor(sp.id, packPoseFile(sp.look, c.pose), key, c.holdMs, 1500);
      if (c.listenPose && !chatStyle) {
        let n = 0;
        for (const p of people) if (p.id !== speech.who && !p.self) poseFor(p.id, packPoseFile(p.look, c.listenPose), key, c.holdMs + 300 + 140 * n++, 1600);
      }
    }
    if (c.act && !reduced) {
      const motion: TalkMotion = c.act === 'laugh' ? 'hop' : c.act === 'startle' ? 'lean' : c.act === 'lean' ? 'tilt' : c.act === 'sway' ? 'sway' : 'nod';
      let n = 0;
      for (const p of people) {
        if (p.id === speech.who) continue;
        const id = p.id;
        window.setTimeout(() => setReact((r) => ({ ...r, [id]: { motion, key: (r[id]?.key ?? 0) + 1 } })), c.holdMs + 260 + 120 * n++);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speech?.id, speech?.start]);
  useEffect(() => {
    if (!split) return;
    const t = window.setTimeout(() => setSplit(null), 1700);
    return () => window.clearTimeout(t);
  }, [split]);
  // 〔大げさに〕 lasts for that one telling
  useEffect(() => {
    if (boost && speech && speech.id !== boost.id) setBoost(null);
    if (boost && !speech && Date.now() - boost.key > 1500) setBoost(null);
  }, [speech, boost]);
  // the Moon's ambience under the talk, and the stage sounds dip under a voice
  useEffect(() => {
    if (!stageAmbience) return;
    let stop: (() => void) | null = null;
    const begin = () => {
      if (!stop) stop = startAmbience();
    };
    begin();
    window.addEventListener('pointerdown', begin, { once: true });
    return () => {
      window.removeEventListener('pointerdown', begin);
      stop?.();
    };
  }, [stageAmbience]);
  // the quick reactions: the ones that arrive after the talk opened bloom once
  const seenReact = useRef<Set<string> | null>(null);
  const [blooms, setBlooms] = useState<TalkReaction[]>([]);
  useEffect(() => {
    if (!reactions) return;
    if (!seenReact.current) {
      seenReact.current = new Set(reactions.map((r) => r.id));
      return;
    }
    const fresh = reactions.filter((r) => !seenReact.current!.has(r.id));
    if (!fresh.length) return;
    fresh.forEach((r) => seenReact.current!.add(r.id));
    setBlooms((b) => [...b, ...fresh].slice(-4));
    if (fresh.some((r) => r.r === 'clap' || r.r === 'lol')) playSfx(fresh[0].r === 'lol' ? 'boing' : 'pop');
    else playSfx(fresh[0].r === 'love' ? 'chime' : 'glitch');
    const ids = fresh.map((r) => r.id);
    window.setTimeout(() => setBlooms((b) => b.filter((x) => !ids.includes(x.id))), 1800);
  }, [reactions]);
  /** a bloom rises by the one who reacted: you at the right, the others spread over the left */
  const bloomX = (who: string, k: number) => {
    const p = people.find((x) => x.id === who);
    if (p?.self) return 0.74;
    const others = people.filter((x) => !x.self);
    const i = Math.max(0, others.findIndex((x) => x.id === who));
    return others.length > 1 ? 0.2 + (0.36 * i) / (others.length - 1) : 0.28 + ((k * 0.08) % 0.16);
  };
  // a double-tap on a line: sparks where the finger was
  const [sparks, setSparks] = useState<{ x: number; y: number; key: number; colour?: string }[]>([]);
  const sparkAt = (x: number, y: number, colour?: string) => {
    const key = Date.now();
    setSparks((s) => [...s, { x, y, key, colour }].slice(-3));
    playSfx('sparkle');
    window.setTimeout(() => setSparks((s) => s.filter((p) => p.key !== key)), 700);
  };
  /** a line's touch: a tap replays it, a long press replays it 〔大げさに〕, a double tap sparks */
  const pressRef = useRef<{ t: number; id: string; timer: number | null; boosted: boolean; lastTap: number } | null>(null);
  const linePress = (it: TalkItem, onTap: () => void) => ({
    onPointerDown: () => {
      const prev = pressRef.current;
      const timer = window.setTimeout(() => {
        if (!pressRef.current || pressRef.current.id !== it.id) return;
        pressRef.current.boosted = true;
        setBoost({ id: it.id, key: Date.now() });
        say(it);
      }, 560);
      pressRef.current = { t: Date.now(), id: it.id, timer, boosted: false, lastTap: prev?.id === it.id ? prev.lastTap : 0 };
    },
    onPointerUp: (e: React.PointerEvent) => {
      const p = pressRef.current;
      if (!p) return;
      if (p.timer) window.clearTimeout(p.timer);
      if (p.boosted) return;
      const now2 = Date.now();
      if (now2 - p.lastTap < 320) {
        p.lastTap = 0;
        sparkAt(e.clientX, e.clientY, people.find((x) => x.id === it.who)?.color);
        return;
      }
      p.lastTap = now2;
      onTap();
    },
    onPointerLeave: () => {
      const p = pressRef.current;
      if (p?.timer) window.clearTimeout(p.timer);
    },
  });
  /** the bubble's shape and entrance: the sentence being said now, else its last sentence's */
  const bubbleBeat = (it: TalkItem): { shape?: TalkShape; in?: TalkIn; key: number } => {
    if (speech?.id === it.id && beatNow) return { shape: beatNow.beat?.shape, in: beatNow.beat?.in, key: beatNow.k };
    const b = beatsOf(it);
    const l = b[b.length - 1];
    return { shape: l?.shape, key: -1 };
  };
  useEffect(() => {
    if (!beatNow?.beat) return;
    const key = `${speech?.id}:${speech?.start}:${beatNow.k}`;
    if (key === lastBeat.current) return;
    lastBeat.current = key;
    const { who, beat } = beatNow;
    // M-R243: a slam shakes the whole screen a little (0.28 s)
    if (beat.in === 'slam' && !reduced) setQuake((q) => q + 1);
    if (beat.motion && beat.motion !== 'none') setReact((r) => ({ ...r, [who]: { motion: beat.motion!, key: (r[who]?.key ?? 0) + 1 } }));
    // the one listening nods to each sentence (a group's quiet ones keep still)
    if (people.length <= 2) for (const p of people) if (p.id !== who) setReact((r) => ({ ...r, [p.id]: { motion: 'nod', key: (r[p.id]?.key ?? 0) + 1 } }));
    // client 2026-12-09 (演出つよめ): a group's big moment — a shout, a surprise, a laugh — gets the crowd's reaction: the
    // others lean back / hop / sway one after another (a lyric line only, never in a quiet chat or with reduced motion)
    if (people.length > 2 && !reduced && items.find((i) => i.id === speech?.id)?.lyric) {
      const crowd = crowdMotionOf(beat);
      if (crowd) {
        let k = 0;
        for (const p of people) {
          if (p.id === who) continue;
          const id = p.id;
          window.setTimeout(() => setReact((r) => ({ ...r, [id]: { motion: crowd, key: (r[id]?.key ?? 0) + 1 } })), 90 + 110 * k++);
        }
      }
    }
    setHold((h) => ({ ...h, [who]: { face: beat.face, until: Date.now() + 99_000 } }));
  });
  // the end: the last face stays a little, then plain again; the next line of a row
  useEffect(() => {
    if (speech && at >= 1) finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speech, at]);
  const talkingId = liveWho ?? (voice?.who ? voice.who : speech && at < 1 && speech.mouth ? speech.who : null);
  const voicing = !!voice?.who || !!(speech && at < 1 && speech.mouth);
  useEffect(() => duckStage(voicing), [voicing]);
  const faces = hold;
  const playing = cursor != null || !!speech;

  // before the first play starts (the very first paint), already only up to the line it starts from
  const pending = !seen.current && !loading && unreadFrom != null && unreadFrom >= 0 && unreadFrom < items.length ? Math.max(0, unreadFrom - 1) : null;
  const upTo = cursor ?? pending;
  const said = (it: TalkItem) => !!(it.text || it.card || it.voice || it.chips?.length || it.extra || it.relics?.length);
  const visible = (upTo == null ? items : items.slice(0, upTo + 1)).filter(said);
  // M-R244: a long utterance is shown as several bubbles in a row (the words unchanged; the cuts from the same call as
  // the faces, else every ~60 characters at a sentence end); while it is said, its bubbles come one by one
  const outNow = speech && speech.typed && at < 1 ? charsAt(speech, now - speech.start) : null;
  const units: Unit[] = visible.flatMap((it) => {
    const list = lines === 'subtitles' ? subUnitsOf(it, beatsOf(it)) : unitsOf(it, beatsOf(it));
    if (outNow == null || speech?.id !== it.id) return list;
    return list.filter((u) => u.first || u.from < outNow);
  });

  // M-R241: going back — dragging down brings the past bubbles down from above one by one (one step per 64 px), dragging
  // up goes toward the newest; where the finger lets go it stays. Meanwhile the row stops, both stand as they were then
  // and a small 〔いまに戻る〕 shows.
  const [back, setBack] = useState(0);
  const backRef = useRef(0);
  backRef.current = back;
  const resumeAt = useRef<number | null>(null);
  const backToNow = () => {
    setBack(0);
    const r = resumeAt.current;
    resumeAt.current = null;
    // a row that was stopped goes on from the line it stopped at
    if (r != null && r < itemsRef.current.length) setTimeout(() => alive.current && playFrom(r), 300);
  };
  const goBack = (v: number) => {
    const max = Math.max(0, units.length - 1);
    const nv = Math.max(0, Math.min(max, v));
    if (nv === backRef.current) return;
    if (nv > 0 && backRef.current === 0) {
      // stop the row (and what is being said) where it is
      resumeAt.current = cursor;
      after.current = null;
      stopClip();
      setSpeech(null);
      onPlayingChange?.(false);
    }
    backRef.current = nv;
    if (nv === 0) return backToNow();
    setBack(nv);
  };
  const end = units.length - back;
  const shown = units.slice(Math.max(0, end - 2), end);
  const past = back > 0;
  // ── client 2026-12-13: the 神々しい / バトル漫画 chat, per sender (lib/talk/chatStyle; アニメ = no style, as it was) ──
  // the line in front now: the one being said, else the newest with words — styled when its speaker chose a style
  const frontItem = !past ? (speech ? items.find((i) => i.id === speech.id) : [...items].reverse().find((i) => !!i.text && !i.voice && !byId.get(i.who)?.offstage)) : undefined;
  const chatStyle = frontItem ? (styleOf?.[frontItem.who] ?? null) : null;
  const styleItem = chatStyle ? frontItem : undefined;
  const styleLen = styleItem?.text ? [...styleItem.text].length : 0;
  const styleMsPer = speech && styleItem && speech.id === styleItem.id && styleLen ? Math.max(28, Math.min(90, speech.dur / Math.max(1, styleLen))) : 60;
  const styleMs = speech && styleItem && speech.id === styleItem.id ? now - speech.start : 1e7;
  /** the pose a person strikes now: the speaker their line's level (the special move only while it lasts), the others their everyday stand */
  const stylePoseOf = (id: string): string | null => {
    if (!styleOf?.[id] || !stylePoses) return null;
    const set = stylePoses[id];
    if (!set) return null;
    const lv = styleItem && styleItem.who === id ? (styleItem.styleLevel ?? 1) : 1;
    const l = lv === 3 && styleMs > 4200 ? 2 : lv;
    return set[l] ?? set[1] ?? null;
  };
  // the film cut between two styles: the speaker's style changed (アニメ ↔ 神々しい ↔ バトル漫画)
  const styleNow = frontItem ? (styleOf?.[frontItem.who] ?? 'anime') : null;
  const lastStyle = useRef<string | null>(null);
  const [styleCut, setStyleCut] = useState<{ key: string; to: string } | null>(null);
  useEffect(() => {
    if (!styleNow) return;
    const was = lastStyle.current;
    lastStyle.current = styleNow;
    if (!was || was === styleNow || reduced) return;
    const key = `${styleNow}:${Date.now()}`;
    setStyleCut({ key, to: styleNow });
    const t = window.setTimeout(() => setStyleCut((c) => (c?.key === key ? null : c)), 420);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [styleNow]);
  const lastStyleSound = useRef('');
  useEffect(() => {
    const chatStyle = speech ? (styleOf?.[speech.who] ?? null) : null;
    if (!chatStyle || !speech || past || reduced) return;
    const key = `${speech.id}:${speech.start}`;
    if (key === lastStyleSound.current) return;
    lastStyleSound.current = key;
    const it = items.find((i) => i.id === speech.id);
    if (!it?.text || it.voice || it.mini || mutedRef.current || isTalkMuted()) return;
    const c = unlockAudio() ?? audioCtx();
    if (!c) return;
    const dest = masterBus(c);
    const t = c.currentTime + 0.04;
    const per = Math.max(28, Math.min(90, speech.dur / Math.max(1, [...it.text].length)));
    playMelody(c, melodyBus(c, dest, 0.8), melodyOf(it.text, it.who, per), timbreOf(null, it.who), t);
    if (it.styleLevel === 2) playImpact(c, dest, t + 0.05, chatStyle);
    if (it.styleLevel === 3) playSpecial(c, dest, t, t + 0.4, chatStyle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speech?.id, speech?.start, chatStyle, styleOf]);
  /** the face someone had at their last line up to the one in view (their last sentence's) */
  const faceThen = (id: string): TalkFace => {
    for (let i = end - 1; i >= 0; i--) {
      const it = units[i].item;
      if (it.who !== id) continue;
      // the face of the last sentence of that bubble
      const b = units[i].beats;
      return b[b.length - 1]?.face ?? 'normal';
    }
    return 'normal';
  };

  // a tap goes on to the next line, a long press to the end (M-R239); a drag goes back (M-R241); a tap in the past comes
  // back to now; any tap also lets the voices sound (iOS)
  const press = useRef<{ at: number; y: number; acc: number; moved: boolean } | null>(null);
  const wheel = useRef(0);
  const STEP_PX = 64;
  const onDown = (e: React.PointerEvent) => {
    unlockAudio();
    if ((e.target as HTMLElement).closest('button,a,input,textarea,label')) return (press.current = null);
    press.current = { at: Date.now(), y: e.clientY, acc: 0, moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    const pr = press.current;
    if (!pr) return;
    if (log) {
      // the log scrolls by itself: a move only stops it counting as a tap
      if (Math.abs(e.clientY - pr.y) > 10) pr.moved = true;
      return;
    }
    pr.acc += e.clientY - pr.y;
    pr.y = e.clientY;
    if (Math.abs(pr.acc) > 10) pr.moved = true;
    while (Math.abs(pr.acc) >= STEP_PX) {
      const dir = Math.sign(pr.acc);
      goBack(backRef.current + dir);
      pr.acc -= dir * STEP_PX;
    }
  };
  const onUp = () => {
    const pr = press.current;
    press.current = null;
    if (!pr || pr.moved) return;
    if (backRef.current > 0) return backToNow();
    if (!playing) return onTap?.();
    if (Date.now() - pr.at > 550) return skipAll();
    if (cursor != null) {
      const next = cursor + 1;
      after.current = null;
      stopClip();
      setSpeech(null);
      if (next < items.length) playFrom(next);
      else setCursor(null);
    } else finish();
  };
  const onWheel = (e: React.WheelEvent) => {
    if (log) return;
    wheel.current += -e.deltaY;
    while (Math.abs(wheel.current) >= STEP_PX) {
      const dir = Math.sign(wheel.current);
      goBack(backRef.current + dir);
      wheel.current -= dir * STEP_PX;
    }
  };

  // the top bubble when a third comes: it floats up and fades
  const [leaving, setLeaving] = useState<TalkItem | null>(null);
  const lastTop = useRef<string[]>([]);
  useEffect(() => {
    const ids = shown.map((x) => x.key);
    const prev = lastTop.current;
    lastTop.current = ids;
    const gone = prev.find((id) => !ids.includes(id));
    const out = gone ? units.find((x) => x.key === gone) : undefined;
    if (!out || reduced || past) return;
    setLeaving({ ...out.item, id: out.key, text: out.text });
    const t = setTimeout(() => setLeaving(null), 620);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown.map((x) => x.key).join('|')]);
  const [opened, setOpened] = useState<TalkItem | null>(null);
  const [big, setBig] = useState<TalkItem | null>(null);
  const [drawer, setDrawer] = useState(false);
  // this talk's past for the drawer: one row an utterance (today), the dot in the speaker's colour
  const pastRows: SpiralRow[] = drawer
    ? visible.map((it, k) => {
        const t = toneFor(byId.get(it.who));
        return { id: it.id, at: new Date(Date.now() - (visible.length - k) * 60_000).toISOString(), color: t.line, title: talkPlain(it.text) || (it.voice ? '♪ 声' : (it.card?.label ?? it.relicLabel ?? '')), sub: it.name ?? byId.get(it.who)?.name };
      })
    : [];
  // <html data-sidetalk>: you stand in the row here (the old big figure from below, NeoSpeaking, is gone since 2026-11-30)
  useEffect(() => {
    document.documentElement.dataset.sidetalk = '1';
    return () => void delete document.documentElement.dataset.sidetalk;
  }, []);
  // typing: <html data-typing> (a review page's build stamp steps out of the input's way)
  useEffect(() => {
    if (!keyboard) return;
    document.documentElement.dataset.typing = '1';
    return () => void delete document.documentElement.dataset.typing;
  }, [keyboard]);

  // M-R242 the camera: while a line plays it moves in toward the one speaking (the stage to 1.1 from their side, 3% their
  // way, 0.9 s; the place 1.5% and 1.07, 1.2 s — parallax) and eases back 0.7 s after the line; none in the past
  const [cam, setCam] = useState<string | null>(null);
  const belowRef = useRef<HTMLDivElement>(null);
  const [belowH, setBelowH] = useState(0);
  useEffect(() => {
    const el = belowRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setBelowH(Math.round(el.getBoundingClientRect().height)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [!!bar?.below]);
  useEffect(() => {
    if (reduced || past) return setCam(null);
    if (talkingId) return setCam(talkingId);
    const t = setTimeout(() => setCam(null), 700);
    return () => clearTimeout(t);
  }, [talkingId, past, reduced]);
  // client 2026-12-10: the speaker push (lib/talk/speakerPush.ts) — each line is planned as it starts (the memory keeps
  // the variety for this talk); after the line the camera pulls back, unless the next one starts at once
  const pushMem = useRef<PushMemory>(freshPush());
  // the figures as measured (their head, neck and feet in the picture): the push frames each by its own body
  const pushHeads = useHeads(pushCam ? people.map((p) => p.look?.stand ?? '').filter(Boolean) : []);
  const spotsRef = useRef<Map<string, { x: number }>>(new Map());
  const pushCur = useRef<{ who: string; start: number; dur: number; ended: number | null; key: string } | null>(null);
  const [push, setPush] = useState<{ shot: PushShot; start: number; key: string; n: number } | null>(null);
  useEffect(() => {
    if (!pushCam || past) return setPush(null);
    const cur = pushCur.current;
    if (!talkingId) {
      if (cur && cur.ended == null) cur.ended = Date.now();
      const t = setTimeout(() => setPush(null), 380);
      return () => clearTimeout(t);
    }
    const sp = speech && speech.who === talkingId ? speech : null;
    const key = sp ? `${sp.id}:${sp.start}` : `t:${talkingId}`;
    if (cur?.key === key) return;
    const at = Date.now();
    const dur = sp ? sp.dur : 2600;
    const breaks = sp ? sp.cuts.slice(0, -1).map((c) => sp.times[c] ?? (c / Math.max(1, sp.len)) * sp.dur) : [];
    const who = people.find((p) => p.id === talkingId);
    const prevSpot = cur ? spotsRef.current.get(cur.who) : undefined;
    const nowSpot = spotsRef.current.get(talkingId);
    const r = planPush(
      {
        who: talkingId,
        prevWho: cur?.who ?? null,
        prevDurMs: cur?.dur ?? null,
        gapMs: cur ? Math.max(0, at - (cur.ended ?? Math.min(at, cur.start + cur.dur))) : null,
        durMs: dur,
        breaksMs: breaks,
        listeners: people.filter((p) => !p.self && !p.offstage && !p.back).map((p) => p.id),
        level: pushCam,
        reduced,
        lite: talkLite,
        self: !!who?.self,
        group: people.length >= 3,
        cam: speechCut?.cam,
        side: prevSpot && nowSpot ? (nowSpot.x < prevSpot.x ? -1 : 1) : undefined,
      },
      pushMem.current,
      seededRand(key),
    );
    pushMem.current = r.mem;
    pushCur.current = { who: talkingId, start: at, dur, ended: null, key };
    setPush((p) => ({ shot: r.shot, start: at, key, n: (p?.n ?? 0) + 1 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pushCam, past, talkingId, speech?.id, speech?.start]);
  // a long line's sky change (once, when its moment comes)
  const pushSkyDone = useRef('');
  useEffect(() => {
    if (!push || reduced) return;
    const b = push.shot.beats.find((x) => x.kind === 'sky');
    if (!b || pushSkyDone.current === push.key || Date.now() - push.start < b.atMs) return;
    pushSkyDone.current = push.key;
    const kinds: SkyEvent[] = ['shooting', 'sparkle', 'aurora'];
    setSky((s) => (s && s.key.startsWith(push.key) ? s : { kind: kinds[push.n % kinds.length], key: `${push.key}:push` }));
  });

  // the layout (phone portrait first; the client's prototype, design/talk/proto.html)
  const { w, h } = size;
  // client 2026-12-12: a wide screen takes the wide painting of the place (its floor and sky fit the screen's shape)
  const wideShot = !!placeWide && w > h * 1.05;
  const place = wideShot ? placeWide!.src : placeTall;
  const placeAspect = wideShot ? placeWide!.aspect : placeAspectTall;
  const placeFloor = wideShot ? placeWide!.floor : placeFloorTall;
  // Moon UI round 1: the row under the bar is measured (the Moon's planets + tabs are taller than BELOW_H) — the log
  // never scrolls under it
  const barH = bar ? (bar.below ? 62 + Math.max(BELOW_H, belowH - 4) : 62) : 0;
  // subtitles: a band of their own under the row (the words never sit over the people)
  const subBand = lines === 'subtitles' ? 96 : 0;
  const dockH = (dock ?? (keyboard ? 64 : 110)) + subBand;
  const chest = keyboard;
  // the pair stands low (design/talk/proto.html): at most 46% of the height (420 px), each 40% wide with 6% between;
  // the pictures share one canvas with headroom for raised arms, so the heads are about 16% down into it
  // client 2026-12-09: on a wide screen (iPad landscape, a desktop) the pair stood small under a big empty sky — there the
  // stage takes more of the height (the line still has the sky above the heads)
  const wide = w > h * 1.15;
  const stageH = chest ? Math.min(h * 0.26, 220) : wide ? Math.min(h * 0.57, 600) : Math.min(h * 0.46, 420);
  const stageTop = h - dockH - stageH;
  /**
   * client 2026-12-09 (iPad landscape): a lyric line never runs edge to edge on a wide screen — at most ~24 full-width
   * characters a line (ChatLyric's own font size), the box centred over the one speaking (kept inside the screen).
   * On a phone the line keeps the whole width as before.
   */
  const lyricBox = (x: number): React.CSSProperties => {
    if (!wide) return { width: '100%' };
    const fontPx = Math.min(46, Math.max(26, w * 0.074));
    const boxW = Math.min(w * 0.86, fontPx * 24);
    const left = Math.min(w - boxW - 12, Math.max(12, x * w - boxW / 2));
    return { width: boxW, marginLeft: left };
  };
  // a big group (5 or more): at most four full length in the front row, large and low (you at the right end, the one
  // speaking — or who spoke last — steps into it); the rest behind them, smaller, higher, chest up, each between two
  // of the front (staggered by half, not squeezed)
  const lead = talkingId ?? shown[shown.length - 1]?.item.who ?? null;
  // the story's two rows (M-R251 review): the ones marked `back` stand behind the front row, about 80% of its size; one
  // coming forward takes the place of the one going back (the others keep theirs)
  const backRow = row.filter((p) => p.back);
  const frontIds = row.filter((p) => !p.back && !p.self).map((p) => p.id);
  const lastFront = useRef<string[]>([]);
  const frontOrder = (() => {
    const was = lastFront.current;
    if (!backRow.length && !was.length) return frontIds;
    const stay = was.filter((id) => frontIds.includes(id));
    const come = frontIds.filter((id) => !was.includes(id));
    // the newcomers take the places of the ones gone back, in order; any left over go at the end
    const out = was.map((id) => (frontIds.includes(id) ? id : (come.shift() ?? null))).filter((x): x is string => !!x);
    return stay.length || out.length ? [...out, ...come] : frontIds;
  })();
  useEffect(() => {
    lastFront.current = frontOrder;
  });
  let rows: TalkPerson[][] = [row];
  if (backRow.length) {
    const front = frontOrder.map((id) => row.find((p) => p.id === id)!).filter(Boolean);
    rows = [backRow, self && !firstPerson ? [...front, self] : front];
  } else if (n >= 5) {
    const others = self ? row.slice(0, -1) : row;
    let front = others.slice(0, self ? 3 : 4);
    if (lead && lead !== self?.id && !front.some((p) => p.id === lead)) front = [...front.slice(0, -1), others.find((p) => p.id === lead)!];
    front = others.filter((p) => front.includes(p));
    rows = [others.filter((p) => !front.includes(p)), self ? [...front, self] : front];
  }
  const spots = new Map<string, GroupSpot>();
  if (backRow.length) {
    // the front row as a row of its own size; the back row in the gaps between them (then toward the ends), 80% as
    // tall, standing a little higher (further away) and darker
    const front = rows[1];
    const fn = front.length;
    const fh = stageH * (fn <= 2 ? 1 : 0.86);
    const fx = (k: number) => (fn === 1 ? (front[k].self ? 0.73 : 0.5) : fn === 2 ? (k === 0 ? 0.27 : 0.73) : 0.07 + (0.86 * (k + 0.5)) / fn);
    front.forEach((p, k) => spots.set(p.id, { x: Math.min(0.93, Math.max(0.07, fx(k))), bottom: 0, h: fh, z: 2, w: fn <= 2 ? 0.4 : 0.9 / fn, chest }));
    const xs = front.map((_, k) => fx(k));
    const gaps = xs.slice(1).map((x, k) => (x + xs[k]) / 2);
    const ends = [Math.max(0.1, (xs[0] ?? 0.5) - 0.2), Math.min(0.9, (xs[xs.length - 1] ?? 0.5) + 0.2)];
    const places = [...gaps, ...ends, 0.5, 0.2, 0.8];
    backRow.forEach((p, k) => spots.set(p.id, { x: Math.min(0.9, Math.max(0.1, places[k % places.length])), bottom: stageH * 0.07, h: fh * 0.8, z: 1, w: 0.3, chest, dim: true }));
  } else
  rows.forEach((r, ri) => {
    const back = rows.length > 1 && ri === 0;
    const fn = rows[rows.length - 1].length;
    const hh = n <= 2 ? stageH : back ? stageH * 0.27 : stageH * (n <= 3 ? 0.86 : 0.72);
    r.forEach((p, k) => {
      // the back row sits in the gaps of the front one (between 1–2, 2–3, 3–4, then the ends)
      const gap = [1, 2, 3, 0, 4][k % 5];
      // a row of three or more keeps its ends inside the screen (the figures are wider than their share)
      // you are always at the right, alone too (nobody beside you yet: the place stays where they will stand)
      const x = n === 2 ? (k === 0 ? 0.27 : 0.73) : n === 1 ? (p.self ? 0.73 : 0.5) : back ? gap / fn : 0.07 + (0.86 * (k + 0.5)) / r.length;
      spots.set(p.id, { x: Math.min(0.93, Math.max(0.07, x)), bottom: back ? stageH * 0.52 : 0, h: hh, z: back ? 1 : 2, w: n <= 2 ? 0.4 : back ? 0.2 : 0.9 / r.length, chest: chest || back });
    });
  });
  // client 2026-11-24: face to face over your shoulder — you big in the front (from behind, cut by the screen's bottom),
  // the partner further back, smaller and higher, facing the camera
  // the place's cover fit (object-cover at center 30%, in its box 4% wider each side and 4% taller at the top)
  const cover = (() => {
    if (!placeAspect) return null;
    const cw = w * 1.08;
    const ch = h * 1.04;
    const dh = Math.max(cw / placeAspect, ch);
    const dw = dh * placeAspect;
    // client 2026-12-09: with a floor line, the picture slides so its ground lies under the stage (else center 30%)
    const py = placeFloor != null ? floorPlaceY({ w, h, aspect: placeAspect, floor: placeFloor, feetY: stageTop + stageH }).py : 0.3;
    return { cw, ch, dw, dh, ox: (cw - dw) * 0.5, oy: (ch - dh) * py, py };
  })();
  /** a line of the place picture (0..1 of its height) on the screen (px from the top) */
  const placeYAt = (v: number) => (cover ? cover.oy - h * 0.04 + v * cover.dh : null);
  /** how far the picture's floor is above the stage's bottom (px; negative = below): the figures stand on it */
  const floorLift = placeFloor != null && cover ? stageTop + stageH - placeYAt(placeFloor)! : 0;
  const ots = framing === 'ots' && n === 2 && !!self && !firstPerson && !!self.views?.back;
  // client 2026-12-09: a group seen over your shoulder too — your back big in the front, the others in a row behind
  const otsG = framing === 'ots' && n >= 3 && !!self && !firstPerson && !!self.views?.back;
  /** your back stands in the foreground (the 1:1 or the group over the shoulder) */
  const backSelf = ots || otsG;
  // client 2026-12-09: a phone is narrow — your back keeps more to the edge and a little smaller, so the one you face
  // stays clear of it
  const narrow = w < 520;
  const backSpot = { x: narrow ? 0.94 : OTS_BACK.x, bottom: -stageH * (narrow ? 1.12 : OTS_BACK.drop), h: stageH * (narrow ? 2.0 : OTS_BACK.h), z: 3, w: OTS_BACK.w, chest: false };
  if (floorLift && !backRow.length) for (const [id, sp] of spots) spots.set(id, { ...sp, bottom: sp.bottom + floorLift });
  /** client 2026-12-12: a big group's rest, shown as stars with a +N (lib/talk/groupLayout.ts) */
  let starIds: string[] = [];
  let starsAt: { x: number; bottom: number } | null = null;
  if (otsG) {
    const others = row.filter((p) => !p.self);
    const k = others.length;
    // (a tall screen — an iPad upright — lets them stand taller than the phone's 420 px stage)
    const tall = placeFloor != null ? Math.max(stageH, Math.min(h * 0.44, 560)) : stageH;
    const gh = tall * (k <= 2 ? 0.95 : k === 3 ? 0.86 : 0.76);
    // a little behind the front line (further back on the ground), spread over the left three quarters
    const backFeet = placeFloor != null ? placeYAt(placeFloor - 0.035) : null;
    const gb = backFeet != null ? stageTop + stageH - backFeet : stageH * 0.05;
    if (k >= 2) {
      // client 2026-12-12: the one speaking big in the centre of the plaza's floor, the others clearly smaller — two at
      // the floor's sides (rule B) and the rest floating in the sky, a big group's rest as stars (lib/talk/groupLayout.ts)
      const feetAt = (dv: number) => (placeFloor != null && cover ? stageTop + stageH - placeYAt(placeFloor - dv)! : stageH * (0.05 + dv * 2.2));
      const g = groupSpots(others.map((p) => p.id), lead && lead !== self!.id ? lead : null, { tall, feetAt, skyRoom: stageTop + stageH - (barH + top), stageH, narrow, wide }, groupRule);
      for (const [id, sp] of g.spots) spots.set(id, sp);
      starIds = g.stars;
      starsAt = g.starsAt;
    } else others.forEach((p, i) => spots.set(p.id, { x: k === 1 ? 0.42 : (narrow ? 0.18 : 0.16) + ((narrow ? 0.4 : 0.46) * i) / (k - 1), bottom: gb, h: gh, z: 2, w: Math.min(0.42, 0.86 / k), chest: false }));
    spots.set(self!.id, { ...backSpot, z: 6 });
  }
  if (ots) {
    const other = row.find((p) => !p.self)!;
    // R9 (client): the partner is the subject — large and sharp, a little left of centre; your back is a soft presence
    // in the lower right, bigger, blurred (depth of field) and spilling off the right edge
    const feet = otsStand && cover ? cover.oy - h * 0.04 + otsStand.v * cover.dh : null;
    spots.set(
      other.id,
      feet != null && cover
        ? { x: otsAt, bottom: Math.max(0, stageTop + stageH - feet), h: Math.min(otsStand!.h * cover.dw, stageH * 1.1), z: 1, w: 0.5, chest: false }
        : placeFloor != null && cover
          ? // client 2026-12-09: standing on the ground a little behind the front line, facing you
            { x: narrow ? Math.min(otsAt, 0.4) : otsAt, bottom: stageTop + stageH - placeYAt(placeFloor - 0.04)!, h: Math.max(stageH, Math.min(h * 0.46, 580)) * 0.98, z: 1, w: 0.5, chest: false }
          : { x: otsAt, bottom: stageH * 0.06, h: stageH * 0.9, z: 1, w: 0.5, chest: false },
    );
    spots.set(self!.id, { ...backSpot, z: 3 });
  }
  // a wide picture at an end of the row (a painted resident with something held out to one side) is kept inside the
  // screen: its whole width, from its picture's own proportions
  for (const p of row) {
    const sp = spots.get(p.id);
    const r = p.look?.stand ? aspects[p.look.stand] : undefined;
    // (the talk cast's pictures share a padded canvas: their figures are well inside it)
    if (!sp || !r || sp.chest || p.look?.poses || ots || (otsG && p.self)) continue;
    const half = (sp.h * (p.scale ?? 1) * (r > 0.9 ? 0.58 : 1) * r) / 2 / w;
    // (a margin, so a wide painted prop — ハットG's cloud — does not sit on the screen's edge as if cut)
    const m = 16 / w;
    if (sp.x - half < m && sp.x + half <= 1 - m) sp.x = Math.min(0.5, m + half);
    else if (sp.x + half > 1 - m && sp.x - half >= m) sp.x = Math.max(0.5, 1 - m - half);
  }
  // client 2026-12-09: the speaker zooms in, the others step aside (lib/talk/speakerZoom.ts) — the one about to answer
  // (thinking) already takes the camera; with the keyboard up (chest shots) or the story's rows, nothing moves
  // (a group with nobody speaking keeps the last speaker a little forward, half as far — three figures side by side
  // overlapped at rest)
  const zoomActive = talkingId ?? thinking ?? null;
  const zoomOn = zoomSpeaker && !backRow.length ? (zoomActive ?? (n >= 3 ? (lead ?? row.find((p) => !p.self)?.id ?? null) : null)) : null;
  if (zoomOn && otsG) {
    // a group: the layout already stands the one speaking big in the centre (lib/talk/groupLayout.ts) — no zoom on top
  } else if (zoomOn && backSelf) {
    // over the shoulder: your back stays put (the camera's foreground); the one speaking comes forward among the others
    const front = new Map([...spots].filter(([id]) => id !== self!.id));
    const calm = reduced || !zoomActive;
    if (zoomOn !== self!.id && front.size >= 2) for (const [id, sp] of zoomSpots(front, zoomOn, stageH, { calm })) spots.set(id, sp);
    else if (zoomOn !== self!.id && front.get(zoomOn)) {
      const s0 = front.get(zoomOn)!;
      const k = calm ? 0.5 : 1;
      spots.set(zoomOn, { ...s0, x: s0.x + (0.5 - s0.x) * 0.6 * k, h: s0.h * (1 + 0.1 * k), z: 4 });
    }
  } else if (zoomOn) for (const [id, s] of zoomSpots(spots, zoomOn, stageH, { calm: reduced || !zoomActive })) spots.set(id, s);
  // client 2026-12-12: in a group the one speaking comes forward but never hides the rows behind — capped to a share of
  // the screen's height (a phone 55%, a wide screen 60%)
  if (otsG && zoomOn && zoomOn !== self!.id) {
    const sp = spots.get(zoomOn);
    const cap = h * (wide ? GROUP_SPEAKER_MAX.wide : GROUP_SPEAKER_MAX.phone);
    if (sp && sp.h > cap) spots.set(zoomOn, { ...sp, h: cap });
  }
  spotsRef.current = spots;
  // with the keyboard up the bubbles sit over the canvas's top edge, clear of the two faces
  // the tallest in the row sets where the bubbles start (a small one alone lets them come down to its head)
  // (the story's back row: their heads by where they stand — lower and smaller than the front)
  const headOf = (p: TalkPerson) => {
    const s = spots.get(p.id);
    const at = p.headAt ?? 0.16;
    if (!backRow.length || !s) return at;
    return 1 - (s.bottom + s.h * (1 - at)) / stageH;
  };
  const headAt = Math.min(...row.map(headOf), 0.9);
  // over the shoulder: the words stay above the heads of those facing you (their real height and place, zoom included)
  // over the shoulder: nobody facing you grows into the top bar — a figure is never taller than the room under the bar
  // and a line of words (iPad landscape stood them up to the header)
  if (backSelf) {
    const minTop = barH + top + (wide ? 120 : 96);
    for (const [id, sp] of spots) {
      if (id === self!.id) continue;
      const room = stageTop + stageH - sp.bottom - minTop;
      if (sp.h > room && room > 80) spots.set(id, { ...sp, h: room });
    }
  }
  const otsHeads = backSelf
    ? Math.min(
        ...row
          // (the sky's floaters and the stars of a big group are not in front of the words: the words may sit over them)
          .filter((p) => !p.self && !spots.get(p.id)?.fly && !spots.get(p.id)?.gone)
          .map((p) => {
            const sp = spots.get(p.id);
            // (the ears, hoods and story art reach the top of their box: keep the words over the box itself)
            return sp ? stageTop + stageH - sp.bottom - sp.h * (1 - Math.min(p.headAt ?? 0.16, 0.05)) - 8 : stageTop + stageH * 0.1;
          }),
      )
    : 0;
  const heads = backSelf ? otsHeads : chest ? stageTop - 6 : stageTop + stageH * (row.length ? headAt : 0.16) * (rows.length > 1 && !backRow.length ? 0.5 : 1);
  // the bubbles stack from just above the heads; each at most half the free room tall (a long one scrolls inside)
  const room = Math.max(120, heads - (barH + top + 56) - 48);
  const pushK = placePush && cover ? placePush.k : 1;
  const pushO = placePush && cover ? { x: cover.ox + placePush.u * cover.dw - w * 0.04, y: cover.oy + placePush.v * cover.dh - h * 0.04 } : { x: 0, y: 0 };
  const staged =
    stage && cover
      ? stage({
          w,
          h,
          top: barH + top,
          at: (u, v) => {
            const x = cover.ox + u * cover.dw - w * 0.04;
            const y = cover.oy + v * cover.dh - h * 0.04;
            return pushK === 1 ? { x, y } : { x: pushO.x + (x - pushO.x) * pushK, y: pushO.y + (y - pushO.y) * pushK };
          },
          scale: cover.dw * pushK,
        })
      : null;
  const bubbleBottom = Math.max(h - heads + 8, staged ? h - staged.top + 6 : 0);
  /** client 2026-12-09: the lyric lines still on the stage (the newest four), by item id → age (0 = newest) */
  const lyricAges = new Map<string, number>(
    items
      .filter((it) => it.lyric)
      .slice(-4)
      .reverse()
      .map((it, k) => [it.id, k] as [string, number]),
  );
  // the camera's side: the one speaking (a group pushes toward them the same way)
  /** R10: a partner standing in the middle of the over-the-shoulder ({bati} before the bowl): its bubbles sit over it */
  const centred = (id: string) => ots && !byId.get(id)?.self && Math.abs((spots.get(id)?.x ?? 0) - 0.5) < 0.12;

  // blocking: someone new in the row walks in from their side; someone leaving walks out (kept a moment for it)
  const rowKey = row.map((p) => p.id).join('|');
  const seenRow = useRef<Map<string, { p: TalkPerson; spot: NonNullable<ReturnType<typeof spots.get>> }> | null>(null);
  const [entering, setEntering] = useState<Record<string, 'l' | 'r'>>({});
  const [gone, setGone] = useState<{ p: TalkPerson; spot: NonNullable<ReturnType<typeof spots.get>>; side: 'l' | 'r' }[]>([]);
  useEffect(() => {
    const was = seenRow.current;
    const nowMap = new Map(row.map((p) => [p.id, { p, spot: spots.get(p.id)! }]));
    seenRow.current = nowMap;
    if (!was || !directed) return;
    const sideOf = (id: string, x: number): 'l' | 'r' => {
      const m = items.find((it) => it.direction?.moves?.[id] || (it.who === id && it.direction?.move))?.direction;
      const mv = m?.moves?.[id] ?? m?.move;
      if (mv === 'enter-left' || mv === 'exit-left') return 'l';
      if (mv === 'enter-right' || mv === 'exit-right') return 'r';
      return x < 0.5 ? 'l' : 'r';
    };
    const add: Record<string, 'l' | 'r'> = {};
    for (const [id, v] of nowMap) if (!was.has(id) && v.spot && !v.p.self) add[id] = sideOf(id, v.spot.x);
    const left = [...was.values()].filter((v) => !nowMap.has(v.p.id) && v.spot && !v.p.self).map((v) => ({ ...v, side: sideOf(v.p.id, v.spot.x) }));
    if (Object.keys(add).length) setEntering(add);
    if (left.length) setGone(left);
    const t = setTimeout(() => {
      setEntering({});
      setGone([]);
    }, 750);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowKey]);

  // --- the directed scene (lib/talk/direction.ts, docs/story-direction.md): the line's shot and the people's moves ---
  const directed = !pushCam && items.some((it) => !!it.direction);
  const nowUnit = shown[shown.length - 1];
  const nowItem = speech ? (items.find((it) => it.id === speech.id) ?? nowUnit?.item) : nowUnit?.item;
  const dir = !past && directed ? nowItem?.direction : undefined;
  const saying = !!speech && speech.id === nowItem?.id && at < 1;
  const phase = dir?.after && !saying ? 'after' : 'during';
  const shot = dir ? (phase === 'after' ? dir.after! : dir.shot) : null;
  const shotOn = dir ? (phase === 'after' ? dir.afterOn : dir.on) : undefined;
  const shotKey = `${nowItem?.id ?? ''}:${phase}`;
  const lastShot = useRef('');
  const shotChanged = lastShot.current !== shotKey;
  useEffect(() => {
    lastShot.current = shotKey;
  });
  /** a person's face in the stage's own px (from where they stand and their headroom) */
  const faceAt = (id?: string | null) => {
    const sp = id ? spots.get(id) : undefined;
    const p = id ? byId.get(id) : undefined;
    if (!sp || !p) return null;
    return { x: sp.x * w, y: stageH - sp.bottom - sp.h + sp.h * Math.min(0.92, (p.headAt ?? 0.16) + 0.07) };
  };
  // the angled cuts (3/4, side, over the shoulder): where the two stand and how, for this shot only. The 180° rule:
  // whoever stands left of the other in the row stays on the left in these cuts too
  type Angle = { x: number; scale: number; bottom?: number; hide?: boolean; mirror?: boolean; turn?: number; dim?: boolean; blur?: number; look?: TalkLook; z?: number };
  const viewLook = (id: string, url?: string): TalkLook | undefined => (url ? { of: `${id}-view`, stand: url, faces: { normal: { kind: 'image', url } } } : undefined);
  const angle = ((): Record<string, Angle> | null => {
    if (!shot || !nowItem || !(shot === 'q3' || shot === 'side' || shot === 'ots')) return null;
    const A = nowItem.who;
    const B = shotOn;
    const sa = spots.get(A);
    const sb = B ? spots.get(B) : undefined;
    const pa = byId.get(A);
    if (!sa || !pa) return null;
    const out: Record<string, Angle> = {};
    if (shot === 'q3') {
      const facesRight = (sb?.x ?? (sa.x < 0.5 ? 1 : 0)) > sa.x;
      // (the 3/4 and side views face left: mirrored to face right)
      out[A] = { x: sa.x, scale: 1, look: viewLook(A, pa.views?.q3), ...(pa.views?.q3 ? { mirror: facesRight } : { turn: facesRight ? CAMERA.q3.figureTurn : -CAMERA.q3.figureTurn }) };
      return out;
    }
    const pb = B ? byId.get(B) : undefined;
    if (!sb || !pb || !B) return null;
    // client 2026-12-09 (R73 fixes): a group of three or more never hides anyone for a two-person cut — the speaker zoom
    // (forward and centred, the others aside and dimmed) does the work, so nobody vanishes from the stage mid-talk
    if (row.filter((p) => !p.self).length >= 2) return null;
    const aLeft = sa.x < sb.x;
    for (const p of row) if (p.id !== A && p.id !== B) out[p.id] = { x: spots.get(p.id)!.x, scale: 1, hide: true };
    if (shot === 'side') {
      const C = CAMERA.side;
      // the one on the left faces right: a side view (facing left) is mirrored there; a front figure is mirrored on the right
      const put = (p: TalkPerson, left: boolean): Angle => ({ x: left ? C.at : 1 - C.at, scale: 1, look: viewLook(p.id, p.views?.side), mirror: p.views?.side ? left : !left });
      out[A] = put(pa, aLeft);
      out[B] = put(pb, !aLeft);
      return out;
    }
    // over the shoulder: needs the listener's back view (else no such cut: the plain two-shot stands)
    if (!pb.views?.back) return null;
    const C = CAMERA.ots;
    out[A] = { x: aLeft ? C.at : 1 - C.at, scale: C.far, bottom: stageH * 0.1 };
    // (as large as a full-size figure whoever it is: a small painted one is brought up to it, so the back always fills
    // its side of the frame — review of M-R251: the sister's back read as a small blur)
    out[B] = { x: aLeft ? C.nearAt : 1 - C.nearAt, scale: C.near * Math.max(1, 0.95 / (pb.scale ?? 1)), bottom: -stageH * C.drop, blur: 2.2, dim: true, look: viewLook(B, pb.views.back), z: 6 };
    return out;
  })();
  const frame = (() => {
    const f = { ox: w / 2, oy: stageH * 0.4, s: 1, tx: 0, ms: 700, push: 1, shake: false, turn: 0 };
    if (!shot) return f;
    const C = CAMERA[shot];
    if (shot === 'side' || shot === 'ots' || shot === 'q3') {
      // no angle possible (a missing view, nobody to face): the plain two-shot framing
      if (!angle) return f;
      const a = faceAt(nowItem?.who);
      if (shot === 'q3' && a) {
        const facesRight = (angle[nowItem!.who]?.turn ?? 1) > 0 || angle[nowItem!.who]?.mirror === false;
        Object.assign(f, { ox: a.x, oy: a.y, s: CAMERA.q3.scale, tx: w * (facesRight ? CAMERA.q3.at : 1 - CAMERA.q3.at) - a.x, turn: facesRight ? CAMERA.q3.turn : -CAMERA.q3.turn });
      } else if (shot === 'ots' && a) {
        // on the speaker's face where they stand in this cut (back, at CAMERA.ots.at of the width)
        const ax = (angle[nowItem!.who]?.x ?? 0.5) * w;
        const ay = stageH - stageH * 0.1 - (spots.get(nowItem!.who)?.h ?? stageH) * CAMERA.ots.far * (1 - Math.min(0.92, (byId.get(nowItem!.who)?.headAt ?? 0.16) + 0.07));
        Object.assign(f, { ox: ax, oy: ay, s: CAMERA.ots.scale, tx: 0 });
      } else Object.assign(f, { ox: w / 2, oy: stageH * 0.35, s: shot === 'side' ? CAMERA.side.scale : 1 });
      f.ms = shotChanged ? 0 : 600;
      if (reduced) Object.assign(f, { s: Math.min(f.s, CAMERA.reducedMax), turn: 0, tx: f.tx * 0.3, ms: 400 });
      return f;
    }
    const a = faceAt(shot === 'reaction' ? shotOn : nowItem?.who);
    if (shot === 'two') {
      const b = faceAt(shotOn);
      if (a && b) Object.assign(f, { ox: (a.x + b.x) / 2, oy: Math.min(a.y, b.y), s: Math.max(1, Math.min(C.scale, (w * 0.9) / (Math.abs(a.x - b.x) + w * 0.38))) });
      else if (a) Object.assign(f, { ox: a.x, oy: a.y, s: C.scale });
    } else if (shot !== 'wide' && a) Object.assign(f, { ox: a.x, oy: a.y, s: shot === 'push' ? CAMERA.two.scale : C.scale });
    f.tx = (w / 2 - f.ox) * CAMERA.center * (f.s > 1 ? 1 : 0);
    // a third one in the front row left half off the screen's edge: a two-shot widens to the whole row (review of M-R251:
    // NEO cut in half at the right in D05-S001); a close-up (a shout's punch, mcu, reaction) eases back just enough to
    // bring them fully in, else cuts them out entirely (KIMORIN cut at the right edge in the brother's punches, D04)
    const halfCut = (sc: number, tx: number) =>
      row.some((p) => {
        if (p.back || p.offstage || !p.look || p.id === nowItem?.who || (shot === 'two' && p.id === shotOn)) return false;
        const sp = spots.get(p.id);
        if (!sp) return false;
        const cx = (sp.x * w - f.ox) * sc + f.ox + tx;
        const half = sp.h * (p.scale ?? 1) * 0.2 * sc;
        return (cx - half < 0 && cx + half > 0) || (cx - half < w && cx + half > w);
      });
    if (f.s > 1 && halfCut(f.s, f.tx)) {
      if (shot === 'two') Object.assign(f, { s: 1, tx: 0 });
      else {
        const towards = (sc: number) => (w / 2 - f.ox) * CAMERA.center * (sc > 1 ? 1 : 0);
        let fixed = false;
        // back a little, until they are fully in (not below a two-shot's size)…
        for (let sc = f.s - 0.04; sc >= CAMERA.two.scale && !fixed; sc -= 0.04) if (!halfCut(sc, towards(sc))) [f.s, f.tx, fixed] = [sc, towards(sc), true];
        // …or a little closer, so the one at the edge leaves the frame
        for (let sc = f.s + 0.06; sc <= f.s + 0.25 && !fixed; sc += 0.06) if (!halfCut(sc, towards(sc))) [f.s, f.tx, fixed] = [sc, towards(sc), true];
        if (!fixed) Object.assign(f, { s: 1, tx: 0 });
      }
    }
    // client 2026-12-09 (R73 fixes): in a ダチ group talk nobody is pushed out of the frame by a close-up — the camera
    // eases back until every member facing you stands fully inside the screen (the speaker zoom does the emphasis)
    if (isGroup && !backRow.length && f.s > 1) {
      const outside = (sc: number, tx: number) =>
        row.some((p) => {
          if (p.back || p.offstage || !p.look || p.self) return false;
          const sp = spots.get(p.id);
          if (!sp) return false;
          const cx = (sp.x * w - f.ox) * sc + f.ox + tx;
          const half = sp.h * (p.scale ?? 1) * 0.2 * sc;
          return cx - half < 0 || cx + half > w;
        });
      const towards = (sc: number) => (w / 2 - f.ox) * CAMERA.center * (sc > 1 ? 1 : 0);
      while (f.s > 1 && outside(f.s, f.tx)) {
        f.s = Math.max(1, f.s - 0.04);
        f.tx = towards(f.s);
      }
      if (f.s <= 1.001) Object.assign(f, { s: 1, tx: 0 });
    }
    void C;
    // a new speaker (or the reaction after a question): a cut; else the camera moves
    f.ms = shotChanged && (dir!.cut || phase === 'after') ? 0 : shot === 'push' ? CAMERA.two.ms : C.ms;
    f.push = shot === 'push' ? CAMERA.push.scale / CAMERA.two.scale : 1;
    f.shake = shot === 'punch';
    if (reduced) Object.assign(f, { s: Math.min(f.s, CAMERA.reducedMax), tx: f.tx * 0.3, ms: Math.max(f.ms, 400), push: 1, shake: false });
    return f;
  })();
  // the plate's height on screen (its top above the screen's, wide enough to pan) and the faces in the shot now, in
  // fractions of the screen (the ambient front layer keeps clear of them)
  const plateH = plate ? Math.max((h - dockH) / plate.floorY, (w * 1.25) / plate.aspect) * 1.04 : 0;
  const headBoxes = row
    .filter((p) => !p.back)
    .flatMap((p) => {
      const f = faceAt(p.id);
      if (!f) return [];
      const sx = (f.x - frame.ox) * frame.s + frame.ox + frame.tx;
      const sy = stageTop + (f.y - frame.oy) * frame.s + frame.oy;
      const bw = 0.22 * frame.s;
      const bh = (0.16 * frame.s * stageH) / h;
      return [{ x: sx / w - bw / 2, y: sy / h - bh * 0.6, w: bw, h: bh }];
    });
  const camKey = `${frame.tx.toFixed(1)}|${frame.s.toFixed(3)}|${frame.ox.toFixed(0)}|${frame.oy.toFixed(0)}|${frame.turn}`;
  const onCam = useRef(onCamera);
  onCam.current = onCamera;
  useEffect(() => {
    if (!directed) return;
    const c: TalkCamera = { x: frame.tx, y: 0, scale: frame.s, originX: frame.ox, originY: frame.oy, turn: frame.turn, ms: frame.ms, stageBottom: dockH, stageHeight: stageH };
    onCam.current?.(c);
    window.dispatchEvent(new CustomEvent('obolo:camera', { detail: c }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camKey, directed]);
  const lastAngled = useRef(false);
  useEffect(() => {
    lastAngled.current = !!angle;
  });
  const dirKey = nowItem ? 100000 + ([...nowItem.id].reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 7) % 100000) * 2 + (phase === 'after' ? 1 : 0) : 0;
  const speakerX = nowItem ? spots.get(nowItem.who)?.x : undefined;
  // the film layer's tier, grade and light for the cut on stage (lib/talk/cine.ts)
  const cinePinned = cinePin();
  const cineTier = cineTierFor({ lite: cinePinned == null && talkLite, fxTier: cinePinned ?? cineFxTier, reduced, level: lastLevel });
  const cineGrade = gradeFor({ family: cineCut?.carry.family, mood: cineCut?.carry.mood, tone: cineCut?.carry.tone, peak: cineCut?.cut.peak, level: lastLevel });
  const cineSpot = cineCut ? spots.get(cineCut.who) : undefined;
  const cineX = cineSpot?.x ?? 0.5;
  const cineHeadY = cineSpot && stageH > 0 ? Math.max(0.12, Math.min(0.7, 1 - (dockH + cineSpot.bottom + cineSpot.h * 0.86) / Math.max(1, h))) : 0.32;
  // M-R242, R10: the undirected camera (the {bati} talk, the ダチ talks) — framed on the face of the one speaking: it
  // pushes in about that face and brings it toward the middle, then eases back between lines. (It was a fixed 1.1 with
  // a 3% shift by which half the speaker stood in, which pushed away from {bati} standing in the middle, and the place
  // behind moved on its own origin, so the floor slid under the feet.) Your own back in the over-the-shoulder gets
  // only a breath of it. The place follows with the same origin, a little less (parallax), never showing its edges.
  const camOrigin = useRef<{ x: number; y: number } | null>(null);
  // client 2026-12-10: the speaker push's frame now (lib/talk/speakerPush.ts) — whom (the speaker, a listener's reaction
  // first, a cutaway mid-line), how big, framed under the words. Written as translate + scale about the stage's corner, so
  // a new target never makes the picture jump (the origin never changes)
  const pushLastOut = useRef(600);
  const pushView = (() => {
    if (!push || directed) return null;
    // (a spoken line whose end never came — a voice that did not report it — pulls back a little after its length)
    if (!push.key.startsWith('t:') && pushCur.current?.key === push.key && now - push.start > pushCur.current.dur + 3000) return null;
    const a = pushAt(push.shot, now - push.start);
    const sp = spots.get(a.on);
    const p = byId.get(a.on);
    if (!sp || !p) return null;
    const headAt = p.headAt ?? 0.16;
    const m = p.look?.stand ? pushHeads[p.look.stand] : undefined;
    const figH = sp.h * (p.scale ?? 1);
    const fig = m ? { top: m.top, neck: m.neck, b: m.b, dx: (m.headCx - 0.5) * figH * m.aspect } : null;
    const f = pushFrame({ w, h, stageTop, stageH, wordsBottom: h - bubbleBottom, x: sp.x, bottom: sp.bottom, boxH: sp.h, scale: p.scale, headAt, fig }, a.size, { reach: push.shot.reach, dx: a.dx, max: reduced ? PUSH.reducedMax : undefined });
    const seg = `${push.key}:${a.key}`;
    const st = push.shot;
    // round 2: how the one camera (lib/talk/camRig.ts) moves there — a cut into and out of a cutaway (the rig snaps,
    // with a short blur); the push itself by its style (springy when it overshoots); a reframe glides. Every move starts
    // from where the picture is now and keeps its speed: there is no transition to restart.
    const motion: CamMotion = a.key === 'from'
      ? { ms: 300, bounce: 0 }
      : a.key === 'in'
        ? st.style === 'whip'
          ? { ms: st.inMs + 40, bounce: 0 }
          : st.overshoot
            ? { ms: Math.round(st.inMs * 1.35), bounce: 0.28 }
            : { ms: Math.round(st.inMs * 1.2), bounce: 0 }
        : { ms: 820, bounce: 0 };
    pushLastOut.current = st.outMs;
    const faceY = m ? stageH - sp.bottom - figH + figH * (m.top + m.neck) / 2 : f.oy + sp.h * 0.16;
    return { T: { x: f.ox * (1 - f.s) + f.tx, y: f.oy * (1 - f.s) + f.ty }, s: f.s, a, seg, motion, face: { x: f.ox, y: faceY }, head: { x: f.ox, y: f.oy } };
  })();
  const liveCam = (() => {
    const f = cam ? faceAt(cam) : null;
    if (!cam || !f || directed || pushCam) return { s: 1, tx: 0 };
    camOrigin.current = { x: f.x, y: f.y };
    const mine = !!byId.get(cam)?.self;
    if (mine && backSelf) return { s: 1.05, tx: (w / 2 - f.x) * 0.15 };
    const s = CAMERA.two.scale + 0.04;
    let tx = (w / 2 - f.x) * 0.55;
    // client 2026-12-09 (R73 fixes): in a group the pan toward the speaker never pushes anyone facing you (or your own
    // back) off the screen — the pan is clamped so every figure stays inside
    if (isGroup) {
      const xs = row
        .filter((p) => !p.back && !p.offstage)
        .flatMap((p) => {
          const sp = spots.get(p.id);
          if (!sp) return [];
          const half = p.self ? w * 0.06 : sp.h * (p.scale ?? 1) * 0.2;
          return [{ l: (sp.x * w - half - f.x) * s + f.x, r: (sp.x * w + half - f.x) * s + f.x }];
        });
      if (xs.length) {
        const lo = Math.min(...xs.map((x) => x.l));
        const hi = Math.max(...xs.map((x) => x.r));
        const m = w * 0.02;
        const minTx = w - m - hi;
        const maxTx = m - lo;
        tx = minTx > maxTx ? (minTx + maxTx) / 2 : Math.max(minTx, Math.min(maxTx, tx));
      }
    }
    return { s, tx };
  })();
  const camO = camOrigin.current ?? { x: w / 2, y: stageH * 0.4 };
  // the place behind a push: a little of the move (parallax), about the framed head, never showing its edges
  const pushPlace = (() => {
    if (!pushView) return null;
    const ps = 1 + (pushView.s - 1) * 0.12;
    const fx = pushView.head.x;
    const fy = stageTop + pushView.head.y;
    const tx = Math.max(w - 1.04 * w * ps - fx * (1 - ps), Math.min(0.04 * w * ps - fx * (1 - ps), (w / 2 - fx) * 0.18));
    return { x: fx * (1 - ps) + tx, y: fy * (1 - ps), s: ps };
  })();
  // round 2 (「ところどころ動きと動きが途切れてたり」): the one camera. The push above only says where the frame should be;
  // a spring (lib/talk/camRig.ts) moves the people and the place there once per frame, always from where they are now,
  // keeping their speed when the aim changes mid-move. The slow drift and an arc's swing ride on its aim (never as
  // keyframes that start off to the side), and a cutaway is the only jump — a cut, with a short blur.
  const stageRef = useRef<HTMLDivElement>(null);
  const placeRef = useRef<HTMLDivElement>(null);
  type CamGoal = {
    stage: Cam;
    place: Cam;
    face: { x: number; y: number } | null;
    motion: CamMotion;
    /** a cutaway's segment ('' = none; null = keep: a pull-back never cuts) */
    cut: string | null;
    /** a whip's push (its key): the swish is a deliberate cut too, so it gets the same short blur */
    whip: string | null;
    drift: { k: number; start: number; dur: number } | null;
    arc: { dir: number; start: number; ms: number } | null;
    w: number;
    box: { w: number; h: number };
    /** the short blur on a cut (not with reduced motion) */
    cutBlur: boolean;
    /** the motion blur on a fast push (not on the lite tier: a filter on the whole stage, every frame of the move) */
    speedBlur: boolean;
  };
  const camGoal = useRef<CamGoal | null>(null);
  camGoal.current =
    pushView && push
      ? {
          stage: { x: pushView.T.x, y: pushView.T.y, s: pushView.s },
          place: pushPlace ?? REST,
          face: pushView.face,
          motion: pushView.motion,
          cut: pushView.a.cutaway ? pushView.seg : '',
          whip: push.shot.style === 'whip' && pushView.a.key === 'in' ? push.key : null,
          drift: !reduced && pushView.a.on === push.shot.on && push.shot.drift !== 1 ? { k: push.shot.drift, start: push.start, dur: Math.max(600, pushCur.current?.dur ?? 3000) } : null,
          arc: !reduced && push.shot.arc && pushView.a.key === 'in' ? { dir: push.shot.arc, start: push.start + (push.shot.from ? push.shot.fromMs : 0), ms: push.shot.inMs + 200 } : null,
          w,
          box: { w, h: stageH },
          cutBlur: !reduced,
          speedBlur: !reduced && !talkLite,
        }
      : { stage: REST, place: REST, face: null, motion: { ms: pushLastOut.current + 160, bounce: 0 }, cut: null, whip: null, drift: null, arc: null, w, box: { w, h: stageH }, cutBlur: !reduced, speedBlur: !reduced && !talkLite };
  useEffect(() => {
    if (!pushCam) return;
    let raf = 0;
    let last = 0;
    let cam: CamState = restCam();
    let place: CamState = restCam();
    let lastCut = '';
    let lastWhip: string | null = null;
    let pulse = 0;
    const out = { stage: '', place: '', blur: '' };
    const tick = (t: number) => {
      // (capped: after a stall the move carries on from where it was — it never leaps to catch up)
      const dt = last ? Math.min(34, t - last) : 16;
      last = t;
      const g = camGoal.current;
      if (g) {
        const at = Date.now();
        let to = g.stage;
        if (g.drift && g.face) to = zoomAbout(to, g.face, driftK(g.drift.k, at - g.drift.start, g.drift.dur));
        if (g.arc) to = { ...to, x: to.x + arcNudge(g.arc.dir, at - g.arc.start, g.arc.ms, g.w) };
        if (g.cut != null && g.cut !== lastCut) {
          // into, between or out of a cutaway: the one deliberate jump
          cam = snapCam(to);
          place = snapCam(g.place);
          pulse = g.cutBlur ? 1 : 0;
          lastCut = g.cut;
        } else {
          cam = settled(cam, to) ? snapCam(to) : stepCam(cam, to, dt, g.motion);
          place = settled(place, g.place) ? snapCam(g.place) : stepCam(place, g.place, dt, { ms: g.motion.ms + 220, bounce: 0 });
        }
        if (g.whip && g.whip !== lastWhip && g.cutBlur) pulse = 1;
        lastWhip = g.whip;
        pulse = Math.max(0, pulse - dt / 180);
        const b = Math.max(pulse * 3, g.speedBlur ? speedBlur(camSpeed(cam, g.box)) : 0);
        const css = { stage: camCss(cam), place: camCss(place), blur: b > 0.2 ? `blur(${b.toFixed(1)}px)` : '' };
        const el = stageRef.current;
        if (el && css.stage !== out.stage) el.style.transform = out.stage = css.stage;
        if (el && css.blur !== out.blur) el.style.filter = out.blur = css.blur;
        const pl = placeRef.current;
        if (pl && css.place !== out.place) pl.style.transform = out.place = css.place;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      for (const el of [stageRef.current, placeRef.current]) if (el) {
        el.style.transform = '';
        el.style.filter = '';
      }
    };
  }, [pushCam]);
  const placeCam = (() => {
    const ps = 1 + (liveCam.s - 1) * 0.7;
    const ox = camO.x;
    // (the place's box is 4% wider each side; keep 2% of it as the margin)
    const m = w * 0.02;
    const lo = w - ox - (w + m - ox) * ps;
    const hi = ox * (ps - 1) + m * ps;
    return { s: ps, tx: Math.max(lo, Math.min(hi, liveCam.tx * 0.6)), oy: stageTop + camO.y };
  })();
  /** the move someone makes on this line (the speaker's, or one named in an override), as a talk motion and a facing */
  const moveOf = (p: TalkPerson): { motion: TalkMotion; toward?: 'left' | 'right'; mirror?: boolean } | null => {
    if (!dir || phase === 'after') return null;
    const m: Move | undefined = dir.moves?.[p.id] ?? (nowItem?.who === p.id ? dir.move : undefined);
    const lx = spots.get(dir.on ?? dir.afterOn ?? '')?.x;
    const toListener: 'left' | 'right' = lx != null && lx < (spots.get(p.id)?.x ?? 0.5) ? 'left' : 'right';
    const away: 'left' | 'right' = toListener === 'left' ? 'right' : 'left';
    // talk-lean tips away from `toward`: leaning in = toward set away from the listener
    if (m === 'lean') return { motion: 'lean', toward: away };
    if (m === 'step-back') return { motion: 'lean', toward: toListener };
    if (m === 'hop') return { motion: 'hop' };
    if (m === 'turn') return { motion: 'nod', mirror: true };
    if (p.back && dir.stir) return { motion: nowItem && /[？?]/.test(nowItem.text) ? 'nod' : 'shrink' };
    return null;
  };
  const stateOf = (p: TalkPerson): FigureState =>
    past ? 'idle' : thinking === p.id ? 'think' : talkingId === p.id ? 'talk' : listening && !p.self ? 'listen' : directed && talkingId && !p.back && !p.self ? 'listen' : 'idle';
  const faceOf = (p: TalkPerson): TalkFace => {
    // in the past: the face (and pose) they had at that line
    const pick = (face: TalkFace) => (p.self ? (fixedSelfFace ? 'normal' : face === 'sad' || face === 'thinking' ? 'normal' : face) : face);
    if (past) return pick(faceThen(p.id));
    if (thinking === p.id) return 'thinking';
    const f = faces[p.id];
    return pick(f && f.until > now ? f.face : 'normal');
  };
  /** the named pose shown (a story character's painted gesture): the one of their line in view, else their last */
  const poseOf = (p: TalkPerson) => {
    const named = p.look?.named;
    if (!named) return null;
    let key: string | undefined;
    if (past) {
      for (let i = end - 1; i >= 0; i--) if (units[i].item.who === p.id) {
        key = units[i].item.pose;
        break;
      }
    } else key = poseHold[p.id];
    return (key && named[key]) || null;
  };
  const toggleMute = () => {
    const m = !muted;
    setMuted(m);
    if (m) stopClip();
    try {
      localStorage.setItem(MUTE_KEY, m ? '1' : '0');
    } catch {
      /* no storage */
    }
  };
  const muteButton = (
    <button onClick={toggleMute} aria-label={muted ? '声を出す' : '声を消す'} aria-pressed={muted} className={GLASS}>
      <SpeakerGlyph off={muted} />
    </button>
  );
  const ease = 'cubic-bezier(.33,.1,.2,1)';
  // the push's own accents inside the frame: a whip's slide (a deliberate cut, blurred), the director's punch / shake,
  // and the dutch angle. Round 2: the drift, the arc and the push blur moved into the one camera (they used to jump: the
  // origin here followed each new speaker's face while still scaled, the arc began 8% to the side, and the list was
  // rebuilt every render, restarting keyframes mid-move). The origin is fixed, and the accents are chosen once per push.
  const pushAnims = useRef<{ key: string; v: string | undefined }>({ key: '', v: undefined });
  const pushInner = ((): CSSProperties => {
    const pv = pushView;
    const st = push?.shot;
    const on = !!pv && !!st && pv.a.key !== 'from';
    if (!push || !st) pushAnims.current = { key: '', v: undefined };
    else if (on && pushAnims.current.key !== push.key) {
      const alt = push.n % 2 ? 'A' : 'B';
      const v = [
        st.whip ? `talk-whip${st.whip > 0 ? 'R' : 'L'}${alt} .3s cubic-bezier(.3,.8,.3,1)` : null,
        speechCut && (speechCut.cam === 'punch' || speechCut.cam === 'shake') ? `talk-dirshake${cutAlt} .36s ${(st.inMs / 1000 + 0.05).toFixed(2)}s ease-in-out` : null,
      ].filter(Boolean);
      pushAnims.current = { key: push.key, v: v.join(', ') || undefined };
    }
    const tilt = on && st && pv.a.on === st.on ? st.tilt : 0;
    return {
      transformOrigin: '50% 45%',
      animation: pushAnims.current.v,
      rotate: `${tilt}deg`,
      transition: `rotate ${tilt ? (st?.inMs ?? 400) + 200 : 700}ms cubic-bezier(.3,.7,.3,1)`,
    };
  })();

  return (
    <SkinCtx.Provider value={skin}>
    <RelicHost target={wrap}>
    <div
      ref={wrap}
      className={`relative min-h-0 flex-1 touch-none select-none overflow-hidden text-[#f4f1ff] ${transparent ? '' : 'bg-[#070b24]'}`}
      style={{ fontFamily: TALK_FONT, WebkitTapHighlightColor: 'transparent', animation: quake && !reduced ? `talk-quake${quake % 2} .28s linear` : undefined }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={() => (press.current = null)}
      onWheel={onWheel}
      // client 2026-12-09 (R73 fixes): the stage never scrolls — a focus or scrollIntoView inside it (an effect, the
      // lyric log) slid this overflow-hidden box ~300 px left and ~470 px up in landscape, pushing people off the screen
      onScroll={(e) => {
        const el = e.currentTarget;
        if (el.scrollTop || el.scrollLeft) {
          el.scrollTop = 0;
          el.scrollLeft = 0;
        }
      }}
      // the shot now (review drivers wait for one to photograph it): its name, whom it is on, and whether the angle drew
      data-shot={shot ?? undefined}
      data-shot-on={shotOn ?? undefined}
      data-angle={angle ? 'drawn' : undefined}
      data-speaker={nowItem?.who ?? undefined}
    >
      <style>{TALK_CSS}</style>
      {pushCam && <style>{PUSH_CSS}</style>}
      {/* the place, drifting very slowly behind the two; the camera moves it a little less than them (parallax) */}
      {place && (
        <div className="pointer-events-none absolute inset-0" ref={placeRef} style={pushCam ? { transformOrigin: '0 0', willChange: 'transform' } : { transformOrigin: `${camO.x}px ${placeCam.oy}px`, transform: liveCam.s !== 1 ? `translateX(${placeCam.tx.toFixed(1)}px) scale(${placeCam.s.toFixed(3)})` : undefined, transition: `transform 1.1s ${ease}` }}>
          <div className="absolute inset-[-4%_-4%_0]" style={{ animation: reduced ? undefined : 'talk-drift 60s ease-in-out infinite alternate' }}>
            {/* client 2026-12-09: the camera leaning in toward the bowl while a work is waited for (placePush) */}
            <div className="absolute inset-0" data-place-push={pushK !== 1 ? pushK : undefined} style={{ transformOrigin: cover && placePush ? `${(cover.ox + placePush.u * cover.dw).toFixed(1)}px ${(cover.oy + placePush.v * cover.dh).toFixed(1)}px` : undefined, transform: pushK !== 1 ? `scale(${pushK})` : undefined, transition: `transform 1.6s cubic-bezier(.4,0,.2,1)` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={(brushRoom && BRUSH_PLACE[place]) || place} alt="" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: `center ${((cover?.py ?? 0.3) * 100).toFixed(2)}%` }} />
            <div className="absolute inset-0" style={{ background: 'linear-gradient(to bottom,rgba(7,11,36,.55) 0%,rgba(7,11,36,0) 22%,rgba(7,11,36,0) 62%,rgba(7,11,36,.7) 100%)' }} />
            {placeFx && cover && (() => {
              // the same cover fit as the picture (object-cover, center 30%) in this box (the root, 4% wider each side and taller at the top)
              const { ox, oy, dw, dh } = cover!;
              return placeFx({ at: (u, v) => ({ x: ox + u * dw, y: oy + v * dh }), scale: dw });
            })()}
            </div>
          </div>
        </div>
      )}

      {behind && <div className="pointer-events-none absolute inset-0">{behind}</div>}

      {/* the top bar (small): the conversations at the left, the partner's name, the mute and Bluena at the right */}
      {bar ? (
        <div className="absolute inset-x-0 z-[20]" style={{ top }}>
        <header className="flex items-center gap-2.5 px-3.5 py-2.5">
          {/* the left: back (where the page has no other way out), then the conversations — the shell's drawer, or this talk's own */}
          <span className="flex flex-none gap-2">
            {bar.onBack && (
              <button onClick={bar.onBack} aria-label="もどる" className={GLASS}>
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M15 5l-7 7 7 7" />
                </svg>
              </button>
            )}
            <button onClick={() => (bar.onList ? bar.onList() : setDrawer(true))} aria-label="会話の一覧を開く" className={GLASS}>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
                <path d="M4 7h16M4 12h11M4 17h7" />
              </svg>
              {bar.unread && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-sky-300" />}
            </button>
            {bar.left}
          </span>
          <div className="flex min-w-0 flex-1 flex-col items-center">
            {bar.onTitle ? (
              <button onClick={bar.onTitle} className="flex min-h-[44px] min-w-0 max-w-full flex-col items-center justify-center px-2" aria-label={`${typeof bar.title === 'string' ? bar.title : group?.name ?? ''}のプロフィール`} data-testid="talk-title">
                <b className="max-w-full truncate text-[15px] font-black tracking-[0.04em] [text-shadow:0_1px_8px_rgba(0,0,0,.5)]">{group ? group.name : bar.title}</b>
                {group && <span className="text-[11px] font-bold text-[#b9bde6]">{group.count}人</span>}
              </button>
            ) : (
              <>
                <b className="truncate text-[15px] font-black tracking-[0.04em] [text-shadow:0_1px_8px_rgba(0,0,0,.5)]">{group ? group.name : bar.title}</b>
                {group && <span className="text-[11px] font-bold text-[#b9bde6]">{group.count}人</span>}
              </>
            )}
          </div>
          {bar.right}
          {!noMute && muteButton}
        </header>
        {bar.below && <div ref={belowRef} className="-mt-1 flex justify-center px-3.5">{bar.below}</div>}
        </div>
      ) : (
        !noMute && (
          <div className="absolute right-3.5 z-[20] flex gap-2.5" style={{ top: top + 10 }}>
            {muteButton}
          </div>
        )
      )}
      {!bar && group && (
        <p className="absolute inset-x-0 z-[6] text-center text-[12px] font-bold tracking-[0.1em] text-[#f4f1ff]/85" style={{ top: top + 18 }}>
          {group.name}・{group.count}人
        </p>
      )}

      {/* the plate behind the row: the same box and the same camera as the row, so the feet stay on its floor */}
      {plate && (
        <div
          className="pointer-events-none absolute inset-x-0 z-[1]"
          style={{
            bottom: dockH,
            height: stageH,
            ...(directed ? { transformOrigin: `${frame.ox}px ${frame.oy}px`, transform: `${frame.turn ? `perspective(1100px) rotateY(${frame.turn}deg) ` : ''}translateX(${frame.tx}px) scale(${frame.s})`, transition: `transform ${frame.ms}ms cubic-bezier(.2,.75,.25,1), filter .5s ease` } : {}),
            // sharp; a little soft only in a close-up (depth of field)
            // client 2026-12-09: a lens-like depth of field — the background softens with the push (focus pulls with it)
            filter: (() => {
              if (reduced) return undefined;
              if (!cineTier.dof) return directed && frame.s > 1.2 ? 'blur(1.4px)' : undefined;
              const b = dofBlur(directed ? frame.s : liveCam.s, speechCut?.cam ?? 'none');
              return b > 0 ? `blur(${b}px)` : undefined;
            })(),
            transition: `${directed ? `transform ${frame.ms}ms cubic-bezier(.2,.75,.25,1), ` : ''}filter .7s ease`,
          }}
        >
          {(() => {
            // tall enough that its top is above the screen's, wide enough to pan
            const ih = plateH;
            const box: React.CSSProperties = { height: ih, width: ih * plate.aspect, bottom: -(1 - plate.floorY) * ih };
            return (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={plate.src} alt="" className="absolute left-1/2 max-w-none -translate-x-1/2 select-none" style={box} />
                {ambient && (
                  // the sky moving in the plate's own box: the camera that moves the plate moves it too
                  <div className="absolute left-1/2 -translate-x-1/2" style={box}>
                    <AmbientSky planet={ambient.planet} sceneId={ambient.sceneId} plate={{ src: plate.src, horizonY: plate.horizonY, floorY: plate.floorY, skyMask: plate.skyMask, aspect: plate.aspect }} camera={{ x: frame.tx, y: 0, scale: frame.s }} fit="fill" paused={ambient.paused} />
                  </div>
                )}
              </>
            );
          })()}
        </div>
      )}

      {ambient && !plate && ambient.still && (
        <div className="pointer-events-none absolute inset-0 z-[1]">
          <AmbientSky planet={ambient.planet} sceneId={ambient.sceneId} still={ambient.still} fit="cover" camera={{ x: frame.tx, y: 0, scale: frame.s }} paused={ambient.paused} />
        </div>
      )}

      {/* client 2026-12-09: the Moon's sky — the viewer's time of day and the 演出ディレクター's events, behind the people */}
      {items.some((i) => i.cut) && (
        <div className="pointer-events-none absolute inset-x-0 z-[2]" style={{ bottom: dockH, height: stageH }}>
          <SkyFx event={sky} reduced={reduced} lite={talkLite} />
        </div>
      )}
      {split && !reduced && (() => {
        const pa = people.find((x) => x.id === split.a);
        const pb = people.find((x) => x.id === split.b);
        if (!pa || !pb) return null;
        // round 1: bust-up panels filling each half (the circles read as a contact list, not a film's split)
        const bandH = Math.round(h * 0.27);
        return <SplitCut k={split.key} left={<BustFace who={pa} height={bandH} name={pa.name} side="l" />} right={<BustFace who={pb} height={bandH} name={pb.name} side="r" />} colours={[pa.color ?? '#9fb2ff', pb.color ?? '#ffb0c8']} />;
      })()}
      {letter && <LetterSlam k={letter.key} src={`/talk/sfx/${letter.cut.style}-${letter.cut.id}.webp`} screen={letter.cut.style === 'magic'} x={letter.x} delay={letter.delay} reduced={reduced} />}
      {blooms.map((r, k) => (
        <ReactionBurst key={r.id} k={r.id} r={r.r} name={people.find((x) => x.id === r.who)?.name} x={bloomX(r.who, k)} />
      ))}
      {/* client 2026-12-10: the speaker push's zoom lines (つよめ) — a flash on the push, under the words */}
      {push?.shot.lines && pushView && pushView.a.key === 'in' && !reduced && Date.now() - push.start < push.shot.fromMs + 600 && (() => {
        const fx = pushView.T.x + pushView.face.x * pushView.s;
        const fy = stageTop + pushView.T.y + pushView.face.y * pushView.s;
        const at = `${((fx / Math.max(1, w)) * 100).toFixed(1)}% ${((fy / Math.max(1, h)) * 100).toFixed(1)}%`;
        return (
          <div
            key={`zl-${push.key}`}
            aria-hidden
            data-testid="push-lines"
            className="pointer-events-none absolute inset-0 z-[7]"
            style={{
              background: `repeating-conic-gradient(from 0deg at ${at}, rgba(255,255,255,0) 0deg 5deg, rgba(255,250,235,.5) 5deg 5.6deg, rgba(255,255,255,0) 5.6deg 11deg)`,
              WebkitMaskImage: `radial-gradient(circle at ${at}, transparent 0 34%, #000 78%)`,
              maskImage: `radial-gradient(circle at ${at}, transparent 0 34%, #000 78%)`,
              animation: `talk-zoomlines ${push.shot.inMs + 260}ms ease-out forwards`,
              transformOrigin: at,
            }}
          />
        );
      })()}
      {sparks.map((p) => (
        <SparkBurst key={p.key} k={p.key} x={p.x} y={p.y} colour={p.colour} />
      ))}

      {/* client 2026-12-13: the 筆 room's air — brush motes drifting up behind the people */}
      {brushRoom && !reduced && <BrushRoomMotes zIndex={5} />}
      {/* the people, side by side (you at the right), standing low; the camera moves in toward the one speaking (the
          directed scene: the line's shot — framed on a face, cut or moved — and a slow drift inside it) */}
      {/* round 2: the mood's sky tint and the god rays sit behind the people (never a haze over the faces or the words) */}
      {anyCut && (
        <CineFx
          part="back"
          grade={cineGrade}
          tier={cineTier}
          rays={!!cineCut && raysFor({ grade: cineGrade.id, peak: cineCut.cut.peak, level: lastLevel })}
          flare={false}
          x={cineX}
          headY={cineHeadY}
          k={cineCut?.key ?? 'none'}
          reduced={reduced}
        />
      )}
      <div
        ref={stageRef}
        className="pointer-events-none absolute inset-x-0 z-[6]"
        style={{
          bottom: dockH,
          height: stageH,
          ...(directed
            ? { transformOrigin: `${frame.ox}px ${frame.oy}px`, transform: `${frame.turn ? `perspective(1100px) rotateY(${frame.turn}deg) ` : ''}translateX(${frame.tx}px) scale(${frame.s})`, transition: `transform ${frame.ms}ms cubic-bezier(.2,.75,.25,1), bottom .4s ease` }
            : pushCam
              ? // (the transform and the motion blur are written by the one camera, once per frame)
                { transformOrigin: '0 0', transition: 'bottom .4s ease' }
              : {
                  transformOrigin: `${camO.x}px ${camO.y}px`,
                  transform: liveCam.s !== 1 ? `translateX(${liveCam.tx.toFixed(1)}px) scale(${liveCam.s.toFixed(3)})` : undefined,
                  transition: `transform .9s ${ease}, bottom .4s ease`,
                }),
          willChange: 'transform',
          ...stageStyle,
        }}
        data-push-on={pushView ? pushView.a.on : undefined}
        data-talking={pushCam ? (talkingId ?? '') : undefined}
        data-push-seg={pushView ? `${push?.shot.style}:${pushView.a.key}` : undefined}
        data-push-face={pushView ? `${pushView.face.x.toFixed(0)},${pushView.face.y.toFixed(0)}` : undefined}
      >
        <div
          key={directed ? shotKey : 'still'}
          className="absolute inset-0"
          style={
            directed && shot && !reduced
              ? {
                  transformOrigin: `${frame.ox}px ${frame.oy}px`,
                  ['--cd' as string]: frame.push !== 1 ? frame.push : CAMERA.drift.scale,
                  animation: [
                    frame.shake || speechCut?.cam === 'punch' || speechCut?.cam === 'shake' ? `talk-camshake .36s ${((speechCut?.holdMs ?? 0) / 1000 + 0.1).toFixed(2)}s ease-in-out` : null,
                    speechCut?.whip ? `talk-whip${speechCut.whip > 0 ? 'R' : 'L'}${cutAlt} .42s cubic-bezier(.3,.8,.3,1)` : null,
                    frame.push !== 1 ? `talk-camdrift ${CAMERA.push.ms}ms ease-out forwards` : speechCut?.cam === 'slow' ? `talk-camdrift 5200ms ease-out forwards` : `talk-camdrift ${CAMERA.drift.ms}ms ease-out forwards`,
                  ]
                    .filter(Boolean)
                    .join(', '),
                  ['--cd' as string]: speechCut?.cam === 'slow' && frame.push === 1 ? 1.09 : frame.push !== 1 ? frame.push : CAMERA.drift.scale,
                  rotate: speechCut?.tilt ? `${speechCut.tilt}deg` : '0deg',
                  transition: 'rotate .45s cubic-bezier(.2,.9,.3,1)',
                }
              : pushCam && !reduced
                ? pushInner
                : speechCut && !reduced
                ? {
                    transformOrigin: '50% 60%',
                    animation: [speechCut.whip ? `talk-whip${speechCut.whip > 0 ? 'R' : 'L'}${cutAlt} .42s cubic-bezier(.3,.8,.3,1)` : null, speechCut.cam === 'punch' || speechCut.cam === 'shake' ? `talk-dirshake${cutAlt} .36s ${((speechCut.holdMs ?? 0) / 1000 + 0.1).toFixed(2)}s ease-in-out` : null].filter(Boolean).join(', ') || undefined,
                    rotate: speechCut.tilt ? `${speechCut.tilt}deg` : '0deg',
                    scale: speechCut.cam === 'slow' ? '1.05' : speechCut.cam === 'punch' ? '1.08' : '1',
                    transition: `rotate .45s cubic-bezier(.2,.9,.3,1), scale ${speechCut.cam === 'slow' ? '4s' : '.35s'} cubic-bezier(.2,.9,.3,1) ${speechCut.cam === 'punch' ? `${speechCut.holdMs ?? 0}ms` : '0ms'}`,
                  }
                : undefined
          }
        >
        {starIds.length > 0 && (() => {
          // high in the sky at the place the layout kept for it (a constellation of the rest, not a chip)
          const at = starsAt ?? { x: 0.5, bottom: stageTop + stageH - (barH + top) - 230 };
          return <StarCrowd count={starIds.length} x={at.x} bottom={at.bottom - 40} reduced={reduced} onOpen={onCrowd} />;
        })()}
        {[...row, ...gone.filter((g) => !row.some((p) => p.id === g.p.id)).map((g) => g.p)].map((p, k) => {
          const g = gone.find((x) => x.p.id === p.id && !row.some((r) => r.id === p.id));
          const s0 = g ? g.spot : spots.get(p.id)!;
          const ag = !g && angle ? angle[p.id] : undefined;
          const s = ag ? { ...s0, x: ag.x, bottom: ag.bottom ?? s0.bottom, z: ag.z ?? s0.z, dim: ag.dim || s0.dim } : s0;
          const speaking = talkingId === p.id && !past;
          const mv = g ? null : moveOf(p);
          const towardSpeaker: 'left' | 'right' | undefined = directed && speakerX != null && nowItem?.who !== p.id ? (speakerX < s.x ? 'left' : 'right') : undefined;
          const enter = entering[p.id];
          const motion = { animation: g ? `talk-exit .6s ease-in forwards` : enter && !reduced ? `talk-enter .7s cubic-bezier(.2,.8,.25,1) both` : arriving && p.self ? 'talk-arrive 1.1s ease-out both' : undefined, ['--ex' as string]: `${(g ? g.side : enter) === 'l' ? -w * 0.6 : w * 0.6}px` };
          const casting = castBy === p.id && !past && !g;
          return (
            <div key={p.id} data-talk-person={p.id} data-rack={speechCut?.rack && !past && !g && speech && speech.who !== p.id && !(backSelf && p.self) ? '1' : undefined} data-step={speechCut?.step && !past && !g && speech?.who === p.id ? String(speechCut.step) : undefined} data-zoom={zoomOn ? (zoomOn === p.id ? 'on' : 'aside') : undefined} data-casting={casting ? '1' : undefined} className={`absolute flex -translate-x-1/2 items-end justify-center transition-[bottom,left,height,filter] ${arriving || (wasFirst.current && !firstPerson) ? 'duration-[900ms] ease-out' : 'duration-300'}`} style={{ ...(ots && !p.self && !arriving ? { transitionDuration: '500ms', transitionTimingFunction: 'cubic-bezier(.4,0,.2,1)' } : {}), ...(zoomSpeaker && !arriving && !enter ? { transitionDuration: '560ms', transitionTimingFunction: 'cubic-bezier(.22,.9,.3,1)' } : {}), left: `${s.x * 100}%`, bottom: s.bottom, width: `${s.w * 100}%`, height: s.h, zIndex: speaking || zoomOn === p.id ? 5 : s.z, filter: [s.dim ? (zoomSpeaker ? 'brightness(.74) saturate(.86)' : 'brightness(.68) saturate(.85)') : '', ag?.blur ? `blur(${ag.blur}px)` : backSelf && p.self ? (cineTier.dof && !reduced ? `blur(${backBlur(directed ? frame.s : liveCam.s)}px) brightness(.88)` : OTS_BACK.filter) : '', moonLight && !talkLite && !ag?.blur && !(backSelf && p.self) ? (anyCut && cineTier.rays ? rimFilter({ x: s.x, aim: cineCut ? cineX : 0.5, grade: cineGrade, strength: cineGrade.strength }) : MOON_LIGHT) : '', backSelf && p.self && !isAcBack(p) && !(liveOf?.[p.id] && liveRig?.[p.id] && !liveFail[p.id]) ? BACK_SILHOUETTE : ''].join(' ').trim() || undefined, opacity: ag?.hide || s.gone ? 0 : undefined, pointerEvents: s.gone ? 'none' : undefined, transitionDuration: angle || lastAngled.current ? (shotChanged ? '0ms' : undefined) : undefined, ...(ots && !p.self && !angle ? { transitionDuration: '500ms', transitionTimingFunction: 'cubic-bezier(.4,0,.2,1)' } : {}), ...motion }}>
              {/* client 2026-12-09: a soft shadow where they stand (the Moon's light from above) */}
              {/* client 2026-12-12: one floating in the group's sky stands on a soft disc of moonlight, not on the floor */}
              {s.fly && !s.gone && <span aria-hidden className="pointer-events-none absolute bottom-[-3%] left-1/2 h-[7%] w-[62%] -translate-x-1/2 rounded-[50%]" style={{ background: 'radial-gradient(closest-side,rgba(214,220,255,.55),rgba(170,160,255,.18) 60%,rgba(170,160,255,0))', filter: 'blur(1px)' }} />}
              {moonLight && !s.chest && !s.fly && !(backSelf && p.self) && <span aria-hidden className="pointer-events-none absolute bottom-[-1.5%] left-1/2 h-[5%] w-[56%] -translate-x-1/2 rounded-[50%]" style={{ background: 'radial-gradient(closest-side,rgba(2,4,18,.55),rgba(2,4,18,0))' }} />}
              {arriving && p.self && <ArrivalMotes />}
              {greetNow === p.id && !g && (
                // client 2026-12-09: the group's 「やぁ」 by their head
                <span key={`hello-${greet?.key}`} aria-hidden data-testid="talk-hello" className="pointer-events-none absolute left-1/2 top-[1%] z-[3] whitespace-nowrap rounded-full border px-3.5 py-1 text-[16px] font-black tracking-[0.08em] text-[#fff8e6] [text-shadow:0_1px_6px_rgba(0,0,0,.55)]" style={{ borderColor: p.color, background: 'rgba(14,18,52,.62)', boxShadow: `0 0 16px ${p.color}`, backdropFilter: 'blur(8px)', animation: reduced ? undefined : `talk-hello ${GREET_STEP_MS + 260}ms ease-out both`, transform: reduced ? 'translateX(-50%)' : undefined }}>
                  やぁ
                </span>
              )}
              {dancing?.who === p.id && !g && !past && (
                <>
                  {/* client 2026-12-09: the search-magic dance — a sparkle trail around him and his one line */}
                  {!reduced &&
                    [0, 1, 2, 3, 4, 5, 6, 7].map((k) => (
                      <span
                        key={k}
                        aria-hidden
                        className="pointer-events-none absolute left-1/2 top-1/2 z-[2] block h-2 w-2 rounded-full bg-white"
                        style={{ ['--a' as string]: `${k * 45}deg`, ['--r' as string]: `${30 + (k % 3) * 10}%`, boxShadow: `0 0 10px 3px ${p.color}`, animation: `talk-sparkle-trail 1.8s ${k * 0.22}s ease-out infinite` }}
                      />
                    ))}
                  <span data-testid="search-dance-line" className="pointer-events-none absolute left-1/2 top-[-2%] z-[3] -translate-x-1/2 whitespace-nowrap rounded-full border px-3.5 py-1 text-[14px] font-black tracking-[0.06em] text-[#fff3cf] [text-shadow:0_1px_6px_rgba(0,0,0,.6)]" style={{ borderColor: 'rgba(255,214,140,.7)', background: 'rgba(20,16,48,.66)', boxShadow: '0 0 18px rgba(255,214,140,.55)', backdropFilter: 'blur(8px)' }}>
                    {dancing.line}
                  </span>
                </>
              )}
              {casting && !reduced && (
                // the cast: light from its hands toward the middle of the place (where the bowl is)
                <span className="pointer-events-none absolute inset-0 z-[2]" aria-hidden>
                  {[0, 1, 2, 3, 4, 5].map((k) => (
                    <span
                      key={k}
                      className="absolute block rounded-full bg-white"
                      style={{ left: '62%', bottom: `${46 + (k % 3) * 6}%`, width: 7 + (k % 2) * 4, height: 7 + (k % 2) * 4, boxShadow: '0 0 12px 4px rgba(170,220,255,.95)', ['--sx' as string]: `${((0.5 - s.x) * w * (0.9 + (k % 3) * 0.08)).toFixed(0)}px`, ['--sy' as string]: `${(-s.h * (0.18 + (k % 2) * 0.08)).toFixed(0)}px`, animation: `talk-spark 1.1s ease-out ${(k * 0.18).toFixed(2)}s infinite`, opacity: 0 }}
                    />
                  ))}
                </span>
              )}
              {waitAct?.who === p.id && !g && !past && !casting && dancing?.who !== p.id && <span key={`wait-${waitAct.key}`} className="contents">{waitAct.node}</span>}
              <div className="flex h-full w-full items-end justify-center origin-bottom" style={casting && !reduced ? { animation: 'talk-cast 1.2s ease-in-out infinite' } : dancing?.who === p.id && !g && !past && !reduced ? { animation: 'talk-dance 1.9s ease-in-out infinite', transformOrigin: '50% 85%' } : waitAct?.who === p.id && !g && !past ? waitAct.body : undefined}>
              <div className="flex h-full items-end justify-center" style={mv?.mirror || ag?.mirror || ag?.turn ? { transform: `${mv?.mirror !== !!ag?.mirror && (mv?.mirror || ag?.mirror) ? 'scaleX(-1) ' : ''}${ag?.turn ? `perspective(700px) rotateY(${ag.turn}deg)` : ''}`.trim() } : undefined}>
              {/* client 2026-12-13: バトル漫画 — the ink outline, thick on the one speaking, thin on the far and small ones */}
              <div className="flex h-full items-end justify-center" style={styleOf?.[p.id] === 'manga' && !(backSelf && p.self) ? { filter: inkOutline(speaking ? 3.4 : 0.5 + 2.2 * Math.min(1, s.h / Math.max(1, stageH)) ** 2), transition: 'filter .45s ease' } : undefined}>
              {liveOf?.[p.id] && liveRig?.[p.id] && !liveFail[p.id] && !g && (
                <div className="relative" style={liveReady[p.id] ? undefined : { position: 'absolute', left: '50%', bottom: 0, translate: '-50% 0', opacity: 0, pointerEvents: 'none' }}>
                <LiveFigure
                  onReady={() => setLiveReady((f) => (f[p.id] ? f : { ...f, [p.id]: true }))}
                  rig={liveRig[p.id]}
                  height={s.h * (p.scale ?? 1) * (ag?.scale ?? 1)}
                  state={stateOf(p)}
                  face={faceOf(p)}
                  line={(() => {
                    if (!speech || speech.who !== p.id || past) return null;
                    const it = items.find((i) => i.id === speech.id);
                    if (!it?.text) return null;
                    const mood = moodOf(it.text);
                    return { key: `${speech.id}:${speech.start}`, text: it.text, ms: speech.dur, mood, level: it.styleLevel ?? lineLevel(it.text, it.cut ?? null) };
                  })()}
                  toward={mv?.toward ?? towardSpeaker ?? (p.self || s.x > 0.5 ? 'left' : 'right')}
                  back={!!(backSelf && p.self)}
                  reduced={reduced}
                  seed={k + 1}
                  onFail={() => setLiveFail((f) => ({ ...f, [p.id]: true }))}
                  snapId={p.id}
                />
                </div>
              )}
              {!(liveOf?.[p.id] && liveRig?.[p.id] && !liveFail[p.id] && !g && liveReady[p.id]) && (
              <Figure
                look={ag?.look ?? (backSelf && p.self ? (viewLook(p.id, p.views?.back) ?? p.look) : p.look)}
                face={faceOf(p)}
                // a view of its own (the back in an over-the-shoulder, a 3/4 or side view): never a front pose over it
                // client 2026-12-13: the 神々しい / バトル漫画 chat — the pose of the line (stylePoseOf) over everything else
                named={ag?.look || (backSelf && p.self) ? null : stylePoseOf(p.id) ? { kind: 'image' as const, url: stylePoseOf(p.id)! } : (poseOf(p) ?? (packPose[p.id] && !past ? { kind: 'image' as const, url: packPose[p.id].url } : null))}
                state={g ? 'idle' : stateOf(p)}
                motion={past ? undefined : (mv?.motion ?? react[p.id]?.motion)}
                motionKey={past ? 0 : mv ? dirKey : (react[p.id]?.key ?? 0)}
                toward={mv?.toward ?? towardSpeaker ?? (p.self ? 'left' : 'right')}
                height={s.h * (p.scale ?? 1) * (ag?.scale ?? 1)}
                chest={s.chest}
                // the two breathe at their own pace (in step would look mechanical): 3.4 s and 4.1 s
                breath={p.self ? 4.1 : 3.4 + ((k * 0.37) % 0.5)}
                calm={isGroup && !speaking && talkingId != null && (!directed || !!p.back)}
                reduced={reduced}
                poise={p.poise ?? (s.fly && !reduced ? 'divine' : undefined)}
                // (never behind a view of its own — the back in an over-the-shoulder, a 3/4 or side view)
                halo={ag?.look || (backSelf && p.self) ? undefined : p.halo}
                lit={speaking}
                glow={isGroup && speaking && !directed ? p.color : undefined}
                level={voice?.who === p.id && voice.level ? voice.level : speech?.who === p.id ? speech.level : undefined}
              />
              )}
              </div>
              </div>
              </div>
            </div>
          );
        })}
        </div>
      </div>

      {ambient && (
        // in front of the figures, under the words: kept off the faces in the shot and off the subtitles
        <div className="pointer-events-none absolute inset-0 z-[7]">
          <AmbientFront
            planet={ambient.planet}
            sceneId={ambient.sceneId}
            still={plate ? undefined : (ambient.still ?? undefined)}
            plate={plate ? { src: plate.src, horizonY: plate.horizonY, floorY: plate.floorY, skyMask: plate.skyMask, aspect: plate.aspect } : undefined}
            camera={{ x: frame.tx, y: 0, scale: frame.s }}
            avoid={headBoxes}
            subtitleTop={Math.max(0.4, Math.min(0.9, (h - dockH) / h))}
            plateRect={plate ? { left: (w - plateH * plate.aspect) / 2, top: h - dockH + (1 - plate.floorY) * plateH - plateH, width: plateH * plate.aspect, height: plateH } : undefined}
            paused={ambient.paused}
          />
        </div>
      )}

      {/* the story's lines as film subtitles (no bubbles): the newest at the lower third, a log of the past ones when
          dragged back */}
      {lines === 'subtitles' && (
        <>
          <style>{SUBTITLE_CSS}</style>
          <SubtitleScrim bottom={dockH - subBand} height={subBand + 150} />
          <div data-subtitles className="pointer-events-none absolute inset-x-0 z-[9] flex flex-col items-center justify-end gap-3 px-6" style={{ bottom: dockH - subBand + 8, maxHeight: past ? dockH + stageH * 0.6 : undefined }}>
            {(past ? units.slice(Math.max(0, end - 4), end) : nowUnit ? [nowUnit] : []).map((u, k, list) => {
              const it = u.item;
              const who = byId.get(it.who);
              const live = speech?.id === it.id && outNow != null;
              const b = live && beatNow && beatNow.k >= u.s0 && beatNow.k < u.s1 ? beatNow.beat : u.beats[0];
              const nm = it.name ?? (who?.self ? selfName || 'あなた' : who?.name);
              return (
                <Subtitle
                  key={past ? `p${u.key}` : u.key}
                  lineKey={u.key}
                  name={u.first || past ? nm : null}
                  color={who ? toneFor(who).line : undefined}
                  text={u.text}
                  shown={live && outNow! < u.from + u.len ? Math.max(0, outNow! - u.from) : undefined}
                  style={subtitleStyle(talkPlain(u.text), b?.shape, b?.in)}
                  dim={past && k < list.length - 1}
                  gag={!!cutOf(it)}
                />
              );
            })}
          </div>
        </>
      )}

      {/* client 2026-12-09 (映像の質をもう一段上げる): the film layer — grade, light, lens — over the people, under the words */}
      {anyCut && (
        <CineFx
          part="front"
          grade={cineGrade}
          tier={cineTier}
          rays={false}
          flare={!!cineCut && !!speech && flareFor({ peak: cineCut.cut.peak, grade: cineGrade.id, level: lastLevel })}
          x={cineX}
          headY={cineHeadY}
          k={cineCut?.key ?? 'none'}
          reduced={reduced}
        />
      )}
      {styleCut && (
        // client 2026-12-13 (round 5, 「普段の会話と会話の間に画面全部が消えるのは挟まない」): no black frames or flash over
        // the whole screen between two speakers' styles any more — each speaker's look simply arrives with their line (the
        // marker stays for the tests and the cues)
        <span key={styleCut.key} aria-hidden data-testid="style-cut" data-to={styleCut.to} className="hidden" />
      )}
      {chatStyle && styleItem?.text && byId.get(styleItem.who) && (
        <>
          <link rel="stylesheet" href={chatStyle === 'manga' ? MANGA_FONT_HREF : RUNE_FONT_HREF} precedence="default" />
          <StyledLyric
            key={styleItem.id}
            who={styleItem.who}
            text={styleItem.text}
            name={styleItem.name ?? byId.get(styleItem.who)!.name}
            colour={byId.get(styleItem.who)!.color}
            level={styleItem.styleLevel ?? 1}
            headAt={byId.get(styleItem.who)!.headAt ?? 0.16}
            style={chatStyle}
            ms={styleMs}
            msPerChar={styleMsPer}
            still={reduced}
            ceil={barH + top + 6}
            floor={h - dockH - 8}
          />
        </>
      )}
      {/* the bubbles: two at most over the heads (the newest lower), 62 px from the sides */}
      {staged && <div className="pointer-events-none absolute inset-0 z-[7]">{staged.node}</div>}
      {lines === 'bubbles' && log && (
        <TalkLog
          quiet={!!(chatStyle && styleItem?.text)}
          onReachTop={onReachTop}
          top={barH + top + 4}
          bottom={bubbleBottom}
          units={units}
          keyOf={(u) => u.key}
          render={(u, newest) => {
            const it = u.item;
            // client 2026-12-13: 神々しい / バトル漫画 — the line being said stands framed around the speaker (StyledLyric), not in the log
            if (styleItem && it.id === styleItem.id) return <div className="h-0" data-styled-line />;
            const who = byId.get(it.who);
            const live = speech?.id === it.id && outNow != null;
            const view: TalkItem = { ...it, text: u.text, ...(u.first ? {} : { name: undefined }), ...(u.last ? {} : { card: undefined, chips: undefined, extra: undefined, mark: undefined, voice: undefined, relics: undefined }) };
            // client 2026-12-09 (the iPad test: the ダチ talk still showed bubbles at 演出つよめ): the log talks (the Moon's
            // ダチ talk, groups) now land the line being said — and the newest one — as lyric words too; the older lines
            // above stay plain bubbles to read back
            // client 2026-12-09: at 演出つよめ the last few lines keep their lyric type too — calm (no motion), a little
            // smaller and fainter with age; only the newest one moves; older ones go back to plain bubbles in the log
            const age = it.lyric ? lyricAges.get(it.id) : undefined;
            if (it.lyric && (live || age != null)) {
              const x = spots.get(it.who)?.x ?? 0.5;
              const a = live ? 0 : (age ?? 0);
              return (
                <div className="cursor-pointer select-none" style={{ ...lyricBox(x), ...(a > 0 ? { transform: `scale(${(1 - 0.09 * a).toFixed(2)})`, transformOrigin: x < 0.4 ? '0 100%' : x > 0.6 ? '100% 100%' : '50% 100%', opacity: 1 - 0.17 * a } : {}) }} data-lyric-age={a} {...linePress(it, () => (speech?.id === it.id && (it.mini || it.voice) ? finish() : say(it)))} data-testid="log-lyric">
                  {brushOf?.[it.who] ? (
                    <BrushLyric text={u.text} colour={who?.color ?? '#9fb2ff'} name={isGroup && u.first ? (it.name ?? who?.name) : undefined} align={wide ? 'center' : isGroup ? (x < 0.4 ? 'left' : x > 0.6 ? 'right' : 'center') : x < 0.4 ? 'left' : x > 0.6 ? 'right' : 'center'} faded={a > 0 || (!newest && !live)} newest={!(a > 0 || (!newest && !live))} />
                  ) : (
                    <ChatLyric text={u.text} beats={u.beats} shown={live && outNow! < u.from + u.len ? Math.max(0, outNow! - u.from) : undefined} colour={who?.color ?? '#9fb2ff'} name={isGroup && u.first ? (it.name ?? who?.name) : undefined} align={wide ? 'center' : isGroup ? (x < 0.4 ? 'left' : x > 0.6 ? 'right' : 'center') : x < 0.4 ? 'left' : x > 0.6 ? 'right' : 'center'} faded={a > 0 || (!newest && !live)} speaker={it.who} lineKey={u.key} gag={it.lyricGag !== false} cut={cutOf(it)} />
                  )}
                </div>
              );
            }
            return (
              <Bubble
                item={view}
                who={who}
                newest={newest}
                clamp={false}
                named={(isGroup || !!it.name) && u.first}
                center={centred(it.who)}
                onCard={() => setBig(it)}
                onOpen={() => setOpened(it)}
                playing={speech?.id === it.id && !!it.voice}
                muted={muted}
                onPlay={() => (speech?.id === it.id ? finish() : say(it))}
                onReplay={() => (speech?.id === it.id && it.mini ? finish() : say(it))}
                onRing={onRing && it.mark ? (at) => onRing(it, at) : undefined}
                shown={live && outNow! < u.from + u.len ? Math.max(0, outNow! - u.from) : undefined}
                beat={live && beatNow && beatNow.k >= u.s0 && beatNow.k < u.s1 ? { shape: beatNow.beat?.shape, in: beatNow.beat?.in, key: beatNow.k } : { shape: u.beats[u.beats.length - 1]?.shape, key: -1 }}
              />
            );
          }}
          live={outNow ?? 0}
        />
      )}
      {lines === 'bubbles' && !log && (
      <div className="pointer-events-none absolute inset-x-0 z-[8] flex flex-col items-center justify-end gap-2.5" style={{ paddingLeft: 62, paddingRight: 62, bottom: bubbleBottom }}>
        {leaving && !past && <Ghost key={`g-${leaving.id}`} item={leaving} who={byId.get(leaving.who)} />}
        {(firstPerson ? shown.filter((u) => !byId.get(u.item.who)?.self) : shown).map((u, k, list) => {
          const it = u.item;
          if (styleItem && it.id === styleItem.id) return null;
          const newest = k === list.length - 1;
          const who = byId.get(it.who);
          const live = speech?.id === it.id && outNow != null;
          // one utterance: its name over the first bubble, its card, choices, ★ on the last
          const view: TalkItem = { ...it, text: u.text, ...(u.first ? {} : { name: undefined }), ...(u.last ? {} : { card: undefined, chips: undefined, extra: undefined, mark: undefined, voice: undefined, relics: undefined }) };
          // client 2026-12-09: 演出つよめ — no bubble, the words land like the cypher's lyrics (components/talk/ChatLyric.tsx)
          if (it.lyric && !past) {
            const x = spots.get(it.who)?.x ?? 0.5;
            return (
              <div key={u.key} className="pointer-events-auto select-none" style={lyricBox(x)} {...linePress(it, () => (speech?.id === it.id && it.mini ? finish() : say(it)))}>
                {brushOf?.[it.who] ? (
                  <BrushLyric text={u.text} colour={who?.color ?? '#9fb2ff'} name={isGroup && u.first ? (it.name ?? who?.name) : undefined} align={wide ? 'center' : isGroup ? (x < 0.4 ? 'left' : x > 0.6 ? 'right' : 'center') : 'center'} faded={!newest} newest={!(!newest)} />
                ) : (
                  <ChatLyric text={u.text} beats={u.beats} shown={live && outNow! < u.from + u.len ? Math.max(0, outNow! - u.from) : undefined} colour={who?.color ?? '#9fb2ff'} name={isGroup && u.first ? (it.name ?? who?.name) : undefined} align={wide ? 'center' : isGroup ? (x < 0.4 ? 'left' : x > 0.6 ? 'right' : 'center') : 'center'} faded={!newest} speaker={it.who} lineKey={u.key} gag={it.lyricGag !== false} cut={cutOf(it)} />
                )}
              </div>
            );
          }
          return (
            <Bubble
              key={u.key}
              item={view}
              who={who}
              newest={newest}
              past={past}
              clamp={false}
              maxH={view.card ? Math.max(room * 0.8, 200) : room / 2}
              named={(isGroup || !!it.name) && u.first}
              right={firstPerson && !who?.self && (spots.get(it.who)?.x ?? 0) > 0.55}
              center={centred(it.who)}
              onCard={() => setBig(it)}
              onOpen={() => setOpened(it)}
              playing={speech?.id === it.id && !!it.voice}
              muted={muted}
              onPlay={() => (speech?.id === it.id ? finish() : say(it))}
              onReplay={() => !past && (speech?.id === it.id && it.mini ? finish() : say(it))}
              onRing={onRing && it.mark ? (at) => onRing(it, at) : undefined}
              passive={tapThrough}
              shown={live && outNow! < u.from + u.len ? Math.max(0, outNow! - u.from) : undefined}
              beat={live && beatNow && beatNow.k >= u.s0 && beatNow.k < u.s1 ? { shape: beatNow.beat?.shape, in: beatNow.beat?.in, key: beatNow.k } : { shape: u.beats[u.beats.length - 1]?.shape, key: -1 }}
            />
          );
        })}
      </div>
      )}

      {/* M-R249 first person: your newest words, from the bottom right, the tail off the screen toward you */}
      {firstPerson && lines === 'bubbles' && !log &&
        shown
          .filter((u) => byId.get(u.item.who)?.self)
          .slice(-1)
          .map((u) => (
            <div key={`fp-${u.key}`} className="pointer-events-none absolute right-3 z-[9] flex max-w-[72%] flex-col items-end" style={{ bottom: dockH + 14 }}>
              <Bubble
                item={{ ...u.item, text: u.text }}
                who={byId.get(u.item.who)}
                newest
                past={past}
                out
                maxH={room / 2}
                onCard={() => setBig(u.item)}
                onOpen={() => setOpened(u.item)}
                playing={false}
                muted={muted}
                onPlay={() => undefined}
                onReplay={() => undefined}
                beat={{ shape: u.beats[u.beats.length - 1]?.shape, key: -1 }}
                passive={tapThrough}
              />
            </div>
          ))}

      {past ? (
        <button onClick={backToNow} className="absolute left-1/2 z-[21] -translate-x-1/2 rounded-full bg-[rgba(223,230,255,.92)] px-4 py-[7px] text-[12px] font-bold text-[#070b24] shadow-[0_4px_14px_rgba(0,0,0,.35)]" style={subBand ? { top: top + 56 } : { bottom: dockH - 6 }}>
          いまに戻る
        </button>
      ) : (
        cursor != null && hint && <p className="pointer-events-none absolute inset-x-0 z-[19] text-center text-[11px] text-[#b9bde6] [text-shadow:0_1px_4px_#000]" style={{ bottom: dockH + 36 }}>押すと次へ・下へなぞると過去へ</p>
      )}

      {composer && <div className="absolute inset-x-0 bottom-0 z-[20]">{composer}</div>}

      {/* the left drawer of a talk with no shell around it (M-R237: the conversations, then the chosen one's past as the
          spiral and the list — the atelier's parts); this talk's own past is its lines, a row goes back to that line */}
      {drawer &&
        (bar?.threads === 'app' ? (
          <AppThreads extra={bar.drawer && <div onClick={() => setDrawer(false)}>{bar.drawer}</div>} onClose={() => setDrawer(false)} />
        ) : (
          <HereThreads
            threads={bar?.threads?.list ?? [{ id: 'here', name: typeof bar?.title === 'string' && bar.title ? bar.title : (row[0]?.name ?? '') }]}
            current={bar?.threads?.current ?? 'here'}
            days={bar?.threads?.days}
            rows={pastRows}
            extra={bar?.drawer && <div onClick={() => setDrawer(false)}>{bar.drawer}</div>}
            onRow={(r) => {
              setDrawer(false);
              const k = units.findIndex((u) => u.item.id === r.id);
              if (k >= 0) goBack(units.length - 1 - k);
            }}
            onClose={() => setDrawer(false)}
          />
        ))}

      {opened && (
        <div className="absolute inset-0 z-[30] flex items-start justify-center bg-black/40 px-6" style={{ paddingTop: barH + top + 60 }} onClick={() => setOpened(null)}>
          <div className="flex w-full max-w-sm flex-col" onClick={(e) => e.stopPropagation()}>
            <Bubble item={opened} who={byId.get(opened.who)} newest grow named onCard={() => setBig(opened)} onOpen={() => undefined} playing={speech?.id === opened.id} muted={muted} onPlay={() => say(opened)} onReplay={() => say(opened)} onRing={onRing ? (at) => onRing(opened, at) : undefined} />
            <button onClick={() => setOpened(null)} className={`${PILL} mx-auto mt-4`}>
              とじる
            </button>
          </div>
        </div>
      )}
      {big && (
        <div className="absolute inset-0 z-[32] flex flex-col items-center justify-center bg-[rgba(7,11,36,.82)] px-4 backdrop-blur" onClick={() => setBig(null)}>
          <div className="w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
            {big.card?.full ?? big.card?.thumb}
          </div>
          <button className={`${PILL} mt-4`}>とじる</button>
        </div>
      )}
    </div>
    </RelicHost>
    </SkinCtx.Provider>
  );
}

/** M-R249: light motes gathering into you as you first stand beside the partner (fixed positions: no random in render) */
/** client 2026-12-13: the バトル漫画 ink line around a figure (px; four hard shadows) */
const inkOutline = (w: number) => {
  const d = w.toFixed(1);
  return `drop-shadow(${d}px 0 0 #0d0a12) drop-shadow(-${d}px 0 0 #0d0a12) drop-shadow(0 ${d}px 0 #0d0a12) drop-shadow(0 -${d}px 0 #0d0a12)`;
};

const MOTES = Array.from({ length: 22 }, (_, k) => {
  const r = (n: number) => (((Math.sin(k * 12.9898 + n * 78.233) * 43758.5453) % 1) + 1) % 1;
  return { x: 15 + r(1) * 70, y: 10 + r(2) * 80, s: 2 + r(3) * 4, dx: (r(4) - 0.5) * 60, dy: 20 + r(5) * 50, d: r(6) * 0.35 };
});
function ArrivalMotes() {
  return (
    <span className="pointer-events-none absolute inset-0 z-[1]" aria-hidden>
      {MOTES.map((m, k) => (
        <span
          key={k}
          className="absolute rounded-full"
          style={{ left: `${m.x}%`, top: `${m.y}%`, width: m.s, height: m.s, background: 'radial-gradient(circle,#fff 0%,#ffe6b0 45%,rgba(255,220,150,0) 70%)', ['--mx' as string]: `${m.dx}px`, ['--my' as string]: `${m.dy}px`, animation: `talk-gather .9s ${m.d}s ease-in both` }}
        />
      ))}
    </span>
  );
}

/** a speaker's small round face: their icon, or the head of their look cut round */
export function SmallFace({ who, size }: { who?: TalkPerson; size: number }) {
  const src = who?.avatar || who?.look?.stand;
  // the head: around the eyes when the look knows where they are, else near the top of the figure
  const n = who?.look?.faces?.normal;
  const eb = n?.kind === 'image' ? n.eyesBox : undefined;
  const fy = eb ? eb.y + eb.h * 0.6 : 0.2;
  const fx = eb ? eb.x + eb.w / 2 : 0.5;
  return (
    <span className="relative block shrink-0 overflow-hidden rounded-full bg-[#1a1328]" style={{ width: size, height: size, boxShadow: `0 0 0 1.5px ${who?.color ?? '#fff6'}` }}>
      {src &&
        (who?.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className="h-full w-full object-cover" />
        ) : (
          // the look's head: the top of the standing figure, enlarged
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className="absolute h-[300%] w-auto max-w-none" style={{ left: '50%', top: size * 0.5 - fy * size * 3, transform: `translateX(-${fx * 100}%)` }} />
        ))}
    </span>
  );
}

/**
 * client 2026-12-09 (映像の質をもう一段上げる, round 1): the split screen's panel — a bust-up crop of the standing figure
 * filling its half (head and shoulders, the eyes a little above the middle), as an anime split does, not a small circle.
 */
export function BustFace({ who, height, name, side }: { who: TalkPerson; height: number; name: string; side: 'l' | 'r' }) {
  const src = who.look?.stand || who.avatar;
  const n = who.look?.faces?.normal;
  const eb = n?.kind === 'image' ? n.eyesBox : undefined;
  const fy = eb ? eb.y + eb.h * 0.6 : 0.16;
  const fx = eb ? eb.x + eb.w / 2 : 0.5;
  const ih = height * (who.look?.stand ? 2.7 : 1.05);
  return (
    <span className="absolute inset-0 block">
      {src &&
        (who.look?.stand ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className="absolute w-auto max-w-none" style={{ height: ih, left: side === 'l' ? '44%' : '56%', top: height * 0.44 - fy * ih, transform: `translateX(-${fx * 100}%)`, filter: 'drop-shadow(0 6px 14px rgba(2,4,20,.45))' }} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ))}
      <span className={`absolute bottom-[8%] ${side === 'l' ? 'left-[6%]' : 'right-[6%]'} rounded-[3px] px-2 py-[1px] text-[11px] font-black tracking-[.12em] text-[#0b1030]`} style={{ background: who.color ?? '#f3ecd6', transform: 'skewX(-12deg)' }}>
        {name}
      </span>
    </span>
  );
}

/** M-R399: the glass bubble's fill (white, about 7.5% — the background shows through, blurred) */
const GLASS_FILL = 'rgba(255,255,255,.075)';
/** M-R399: a glass bubble's tone: the line (and the name over it) in the person's colour, the words white */
const glassTone = (c: string): TalkTone => ({ id: 'glass', name: 'glass', a: c, b: GLASS_FILL, line: c, ink: '#f6f4ff' });

/** a person's bubble colour (M-R245) */
export function toneFor(who?: TalkPerson): TalkTone {
  if (who?.glass) return glassTone(who.glass);
  if (who?.tone) return who.tone;
  const c = who?.color?.toLowerCase();
  const known = Object.values(TONES).find((t) => t.line === c);
  if (known) return known;
  return who?.self ? TONES.pearl : toneOf(who?.id ?? 'x');
}
/** the ink on a speaker's bubble */
export const inkOf = (color?: string) => (Object.values(TONES).find((t) => t.line === color?.toLowerCase()) ?? TONES.pearl).ink;

/** the top bubble when a third comes: it floats up and fades */
/** client 2026-12-09: the small replay mark of a voiced line (no waveform) */
function ReplayMark({ on, ink, small }: { on: boolean; ink: string; small?: boolean }) {
  const z = small ? 12 : 16;
  return on ? (
    <svg viewBox="0 0 16 16" width={z} height={z} aria-hidden>
      <rect x="4" y="3.5" width="2.6" height="9" rx="1" fill={ink} />
      <rect x="9.4" y="3.5" width="2.6" height="9" rx="1" fill={ink} />
    </svg>
  ) : (
    <svg viewBox="0 0 16 16" width={z} height={z} aria-hidden fill="none" stroke={ink} strokeWidth="1.6" strokeLinecap="round">
      <path d="M12.6 8a4.6 4.6 0 1 1-1.5-3.4" />
      <path d="M11.4 2.6v2.6H8.8" />
    </svg>
  );
}

function Ghost({ item, who }: { item: TalkItem; who?: TalkPerson }) {
  const story = useContext(SkinCtx) === 'story';
  const t = story ? (who?.self ? STORY_ME : STORY_THEM) : toneFor(who);
  return (
    <div className={`relative max-w-full rounded-[20px] px-4 pb-3 pt-[11px] text-[15px] font-bold leading-[1.55] ${who?.self ? 'self-end' : 'self-start'}`} style={{ background: who?.glass && !story ? GLASS_FILL : `linear-gradient(170deg,${t.a},${t.b})`, color: t.ink, border: `${who?.glass && !story ? 1 : 1.5}px solid ${t.line}`, ...(who?.glass && !story ? { backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', boxShadow: `0 0 10px ${t.line}59` } : {}), fontFamily: story ? STORY_SERIF : undefined, animation: 'talk-fly .6s cubic-bezier(.4,.1,.2,1) forwards', transformOrigin: '50% 0' }}>
      <p className="line-clamp-2">{talkPlain(item.text)}</p>
    </div>
  );
}

function Bubble({
  item,
  who,
  newest,
  clamp,
  grow,
  named,
  past,
  maxH,
  onCard,
  onOpen,
  playing: on,
  muted,
  onPlay,
  onReplay,
  onRing,
  shown,
  beat,
  out = false,
  right = false,
  center = false,
  passive = false,
}: {
  /** taps go through it to the screen */
  passive?: boolean;
  /** the speaker stands at the right (M-R249 first person, two partners): the bubble leans and points that way */
  right?: boolean;
  /** R10: the speaker stands in the middle (the {bati} talk): the bubble sits over them, its tail down to them */
  center?: boolean;
  /** M-R249 first person: your words, the tail off the bottom right of the screen (toward you) */
  out?: boolean;
  item: TalkItem;
  who?: TalkPerson;
  newest: boolean;
  clamp?: boolean;
  grow?: boolean;
  /** the speaker's name over it (a group, or a story line by someone else) */
  named?: boolean;
  /** px: at most this tall; a long one scrolls inside */
  maxH?: number;
  /** a line from the past being looked at (M-R241) */
  past?: boolean;
  onCard: () => void;
  onOpen: () => void;
  playing: boolean;
  muted: boolean;
  /** ▶ / ❚❚ on a voice */
  onPlay: () => void;
  /** a tap on the words: say it again (M-R239) */
  onReplay: () => void;
  /** M-R236: a long press opens the ★ / mark ring */
  onRing?: (at: { x: number; y: number }) => void;
  /** M-R238: the words come out (this many characters shown; the rest keeps its place) */
  shown?: number;
  /** M-R243: the shape, and how the sentence being said comes in (key = which sentence) */
  beat?: { shape?: TalkShape; in?: TalkIn; key: number };
}) {
  // the side it leans to and its tail points to: yours at the right; a partner standing at the right (first person with two) too
  const mine = !!who?.self || right;
  const story = useContext(SkinCtx) === 'story';
  const glass = !story ? who?.glass : undefined;
  const tone = story ? (who?.self ? STORY_ME : STORY_THEM) : toneFor(who);
  const bg = glass ? GLASS_FILL : tone.b;
  const ink = tone.ink;
  const line = tone.line;
  const shape: TalkShape | MoodShape = beat?.shape && beat.shape !== 'round' ? beat.shape : (item.moodShape ?? beat?.shape ?? 'round');
  const entry = beat && beat.key >= 0 && beat.in && beat.in !== 'pop' && !past ? beat.in : null;
  const entryAnim = entry === 'slam' ? 'talk-slam .5s cubic-bezier(.2,1.7,.4,1)' : entry === 'slow' ? 'talk-slowin .9s ease-out' : entry === 'shake' ? 'talk-shakeb .45s ease-in-out' : undefined;
  // the shapes (design/talk/proto.html): a jagged shout, a puffy musing cloud, a dotted whisper in a soft hand
  // M-R245: a faint vertical gradient, a 1.5 px line in the same hue, corners each a little different (hand-drawn)
  const box: React.CSSProperties = Object.assign(
    {
      background: `linear-gradient(170deg,${tone.a},${tone.b})`,
      border: `1.5px solid ${line}`,
      borderRadius: '24px 20px 26px 19px / 20px 25px 19px 24px',
      boxShadow: story ? (who?.self ? '0 6px 22px rgba(230,170,70,.35)' : '0 8px 26px rgba(0,0,0,.38), inset 0 1px 0 rgba(255,255,255,.07)') : '0 1px 0 rgba(255,255,255,.7) inset,0 8px 22px rgba(4,8,30,.32)',
      ...(glass
        ? {
            background: GLASS_FILL,
            border: `1px solid ${glass}`,
            boxShadow: `0 0 10px ${glass}59, 0 0 2px ${glass}8c, inset 0 0 12px ${glass}1f, 0 8px 22px rgba(4,8,30,.28)`,
            backdropFilter: 'blur(14px) saturate(1.15)',
            WebkitBackdropFilter: 'blur(14px) saturate(1.15)',
            textShadow: '0 1px 3px rgba(4,8,30,.55)',
          }
        : {}),
      ...(story ? { borderWidth: 1, borderRadius: who?.self ? '20px 6px 20px 20px' : '6px 20px 20px 20px', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', fontFamily: STORY_SERIF } : {}),
    },
    shape === 'burst'
      ? { borderRadius: 0, clipPath: BURST, boxShadow: 'none', border: 0 }
      : shape === 'cloud'
        ? { borderRadius: '46% 54% 50% 50%/62% 58% 42% 38%' }
        : shape === 'whisper'
          ? { borderStyle: 'dashed', boxShadow: '0 6px 16px rgba(4,8,30,.25)', opacity: 0.95 }
          : shape === 'wobble'
            ? { borderRadius: '30px 18px 34px 16px / 18px 32px 16px 30px', animation: 'talk-wobble 2.4s ease-in-out infinite' }
            : shape === 'soft'
              ? { borderRadius: 30, boxShadow: `${(box0Shadow(story, who?.self))}, 0 0 18px ${line}33` }
              : {},
  );
  // R12: only relics (a file, a work, a lone URL): no bubble, they float on the sender's side
  const relics = item.relics?.length ? <RelicCluster mine={mine} fan={item.relicFan}>{item.relics}</RelicCluster> : null;
  if (relics && !item.text && !item.voice && !item.card && !item.extra && !item.chips?.length && !clamp) {
    return (
      <div className={`${passive ? 'pointer-events-none' : 'pointer-events-auto'} relative flex max-w-full flex-col ${mine ? 'items-end self-end' : center ? 'items-center self-center' : 'items-start self-start'}`} data-relic-line>
        {named && (
          <p className="mb-1 px-2 text-[10.5px] font-bold tracking-[0.12em] [text-shadow:0_1px_4px_#000]" style={{ color: tone.a }}>
            {item.name ?? who?.name}
          </p>
        )}
        {relics}
      </div>
    );
  }
  const pad = shape === 'burst' ? 'px-[42px] py-[30px] text-[16px]' : shape === 'cloud' ? 'px-[22px] pb-4 pt-[15px] text-[15px]' : shape === 'whisper' ? 'px-[17px] pb-[13px] pt-3 text-[14px]' : 'px-[17px] pb-[13px] pt-3 text-[15px]';
  return (
    <div className={`${passive ? 'pointer-events-none' : 'pointer-events-auto'} relative flex min-h-0 flex-col ${shape === 'burst' ? 'mx-[-20px] max-w-[min(calc(100%+40px),330px)]' : 'max-w-[min(100%,380px)]'} ${mine ? 'items-end self-end' : center ? 'items-center self-center' : 'items-start self-start'} ${grow ? 'flex-1' : ''}`} style={{ animation: newest && !past && !entry ? 'talk-in .35s cubic-bezier(.3,1.4,.5,1) both' : undefined, opacity: newest ? (past ? 0.97 : 1) : 0.86 }}>
      {named && (
        <p className={`mb-1 px-2 text-[10.5px] [text-shadow:0_1px_4px_#000] ${story ? 'tracking-[0.22em]' : 'font-bold tracking-[0.12em]'}`} style={story ? { color: 'rgba(253,230,170,.92)', fontFamily: STORY_SERIF } : { color: tone.a }}>
          {item.name ?? who?.name}
        </p>
      )}
      {/* R10 (client): no ☆ on chat bubbles — starring is Bluena's (its works) only; stored marks stay untouched */}
      <div key={entry ? `in${beat?.key}` : 'still'} data-bfx className={`relative min-h-0 ${grow ? 'flex flex-col' : ''}`} style={{ animation: entryAnim ?? (item.fx && newest && !past ? BUBBLE_FX_ANIM[item.fx] : undefined), rotate: mine ? '.4deg' : '-.5deg', filter: shape === 'burst' ? `drop-shadow(1.5px 0 0 ${line}) drop-shadow(-1.5px 0 0 ${line}) drop-shadow(0 1.5px 0 ${line}) drop-shadow(0 -1.5px 0 ${line}) drop-shadow(0 8px 14px rgba(4,8,30,.3))` : undefined }}>
      <div

        className={`relative min-h-0 ${grow ? 'flex flex-col' : ''}`}
        style={{ color: ink, ['--talk-ink' as string]: ink, ...box }}
      >
        <div className={`${pad} ${story ? 'font-medium' : 'font-bold'} leading-[1.6] ${grow || (maxH && shape !== 'burst') ? 'no-scrollbar min-h-0 overflow-y-auto overscroll-contain' : ''}`} style={{ ...(maxH && shape !== 'burst' ? { maxHeight: maxH } : {}), ...(shape === 'whisper' ? { fontFamily: "'Klee One', " + TALK_FONT, fontWeight: 600 } : {}) }} onClick={clamp ? onOpen : (e) => !(e.target as HTMLElement).closest('button,a') && onReplay()}>
          {/* client 2026-12-09: a voiced line (a story character's, an old recorded message) reads like any other line —
              no play-and-waveform block; a small replay mark (voice only: the mark and its length) */}
          {item.voice && !item.text && (
            <button onClick={onPlay} disabled={!item.voice.url} className="flex items-center gap-1.5 py-0.5 text-[13px]" aria-label={on ? '止める' : '聞く'} data-testid="voice-replay">
              <ReplayMark on={on} ink={ink} />
              {item.voice.seconds != null && <span className="opacity-70">{Math.max(1, Math.round(item.voice.seconds))}秒</span>}
            </button>
          )}
          {item.text && (
            <p className={`whitespace-pre-line ${clamp ? 'line-clamp-2' : ''}`}>
              {item.type && !clamp ? <MangaText text={item.text} level={item.type} upto={shown} /> : <Marked text={item.text} upto={shown} />}
              {shown != null && <i className="ml-0.5 inline-block h-[1em] w-[6px] rounded-[2px] align-[-2px] opacity-50" style={{ background: 'currentColor', animation: 'talk-caret .8s steps(2) infinite' }} />}
              {item.live && <i className="ml-0.5 inline-block h-[1em] w-[6px] rounded-[2px] align-[-2px] opacity-50" style={{ background: 'currentColor', animation: 'talk-caret .8s steps(2) infinite' }} />}
              {item.voice?.url && !clamp && (
                <button onClick={onPlay} className="ml-1.5 inline-grid h-6 w-6 translate-y-[3px] place-items-center rounded-full align-baseline" style={{ background: `${ink}1a` }} aria-label={on ? '止める' : 'もう一度きく'} data-testid="voice-replay">
                  <ReplayMark on={on} ink={ink} small />
                </button>
              )}
            </p>
          )}
          {item.card && !clamp && (
            <button onClick={onCard} className="mt-2 block max-h-[140px] w-full max-w-[180px] overflow-hidden rounded-xl text-left shadow-[0_2px_8px_rgba(0,0,0,.25)]" aria-label="大きく開く">
              {item.card.thumb}
            </button>
          )}
          {item.extra && !clamp && <div className="mt-1.5 space-y-1.5 text-[#f4f1ff]">{item.extra}</div>}
        </div>
        {(item.fx || item.gag) && newest && !past && <BubbleFx key={item.id} fx={item.fx} gag={item.gag} mine={mine} />}
        {/* the choices stay in view under a long one (〔星へ飛ばす〕 on a card …) */}
        {item.chips && item.chips.length > 0 && !clamp && (
          <div className="flex flex-wrap gap-1.5 px-4 pb-3 -mt-1">
            {item.chips.map((c) => (
              <button key={c.label} onClick={c.onPick} disabled={c.disabled} className="rounded-full px-3 py-1.5 text-[13px] font-bold disabled:opacity-40" style={{ background: `${ink}1a`, color: ink, boxShadow: `inset 0 0 0 1px ${ink}33` }}>
                {c.label}
              </button>
            ))}
          </div>
        )}
        {/* the tail, toward the speaker (none on the older one, none on a shout; a cloud trails two small puffs) */}
        {newest && shape !== 'burst' && shape !== 'cloud' && (
          // a small curved tail with the same line (M-R245)
          <span
            aria-hidden
            className="absolute bottom-[-11px] h-4 w-4"
            style={{ background: bg, ...(glass ? { backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', filter: `drop-shadow(0 0 3px ${glass}66)` } : {}), borderRight: `${glass ? 1 : 1.5}px ${shape === 'whisper' ? 'dashed' : 'solid'} ${line}`, borderBottom: `${glass ? 1 : 1.5}px ${shape === 'whisper' ? 'dashed' : 'solid'} ${line}`, borderRadius: '0 0 14px 0', [mine ? 'right' : 'left']: out ? '6%' : center && !mine ? 'calc(50% - 12px)' : '20%', transform: out ? 'rotate(20deg) skewX(-34deg) translate(4px,2px)' : mine ? 'rotate(30deg) skewX(-12deg)' : 'rotate(60deg) skewY(12deg)' }}
          />
        )}
      </div>
        {newest && shape === 'cloud' && (
          <>
            <span aria-hidden className="absolute bottom-[-18px] h-[13px] w-[13px] rounded-full" style={{ background: bg, border: `1.5px solid ${line}`, [mine ? 'right' : 'left']: '22%' }} />
            <span aria-hidden className="absolute bottom-[-31px] h-2 w-2 rounded-full" style={{ background: bg, border: `1.5px solid ${line}`, [mine ? 'right' : 'left']: '18%' }} />
          </>
        )}
      </div>
      {relics && !clamp && <div className="mt-3 max-w-[calc(100vw-32px)]">{relics}</div>}
    </div>
  );
}

/** the marks' looks (design/talk/proto.html): always outlined, so they read on any bubble colour */
const DELA = "'Dela Gothic One', " + "'Zen Maru Gothic', sans-serif";
const MARK_STYLE: Record<TalkMark, React.CSSProperties> = {
  b: { fontWeight: 900 },
  big: { fontWeight: 900, fontSize: '1.3em', lineHeight: 1.2 },
  shout: { fontFamily: DELA, fontSize: '1.38em', lineHeight: 1.2, letterSpacing: '.02em' },
  gold: {
    fontFamily: DELA,
    fontSize: '1.32em',
    lineHeight: 1.2,
    background: 'linear-gradient(180deg,#fff6c8 0%,#f2c14e 45%,#b9801c 100%)',
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
    color: 'transparent',
    WebkitTextStroke: '1.1px #5a3b06',
    paintOrder: 'stroke fill',
    filter: 'drop-shadow(0 0 1px #5a3b06) drop-shadow(0 0 6px rgba(255,214,110,.8))',
  },
  red: { fontFamily: DELA, fontSize: '1.34em', lineHeight: 1.2, color: '#e0322b', WebkitTextStroke: '.8px #3a0c0a', paintOrder: 'stroke fill' },
  cute: { fontFamily: "'Yusei Magic', 'Zen Maru Gothic', sans-serif", fontSize: '1.18em', color: '#d4567e', letterSpacing: '.03em', textShadow: '0 0 1px #fff, 0 0 2px #fff' },
  eerie: { fontFamily: "'Shippori Mincho', serif", fontWeight: 700, fontSize: '1.08em', letterSpacing: '.12em', color: '#3b3f63', textShadow: '0 0 4px rgba(59,63,99,.45)' },
};

const BURST =
  'polygon(50% 0,57% 9%,68% 2%,71% 12%,84% 8%,82% 19%,96% 20%,89% 31%,100% 40%,90% 48%,99% 60%,88% 64%,93% 78%,80% 77%,79% 91%,67% 84%,60% 98%,52% 87%,42% 99%,37% 86%,24% 94%,23% 81%,9% 84%,13% 70%,0 62%,10% 53%,1% 41%,12% 35%,5% 21%,19% 20%,18% 7%,31% 12%,36% 1%,44% 10%)';

/**
 * M-R243: the words with their marks — **bold** 900, ^^larger^^ 1.3em, !!shout!! Dela Gothic One 1.38em. Rendered as
 * text runs (React escapes them): nothing but these three marks ever becomes markup. `upto`: only that many characters.
 */
export function Marked({ text, upto, marks }: { text: string; upto?: number; /** the mark styles replaced (the story's subtitles keep their own type) */ marks?: Partial<Record<TalkMark, React.CSSProperties>> }) {
  let left = upto ?? Infinity;
  return (
    <>
      {talkRuns(text).map((r, k) => {
        if (left <= 0) return null;
        const chars = [...r.t];
        const part = chars.slice(0, left).join('');
        left -= chars.length;
        if (!r.c) return <span key={k}>{part}</span>;
        const st: React.CSSProperties = marks?.[r.c] ?? MARK_STYLE[r.c];
        return (
          <em key={k} className="not-italic" style={st}>
            {part}
          </em>
        );
      })}
    </>
  );
}

/**
 * client 2026-11-24: the talk as a log — one column of every bubble (yours at the right, the others at the left), the
 * newest at the bottom; the older ones move up and fade toward the top. It follows the newest while you are at the
 * bottom; scrolled up, it stays where you read and 〔いまに戻る〕 brings you back.
 */
/** room under the newest bubble for its soft shadow, so the scroll box never cuts it into a hard line (the box reaches this much lower, padded back up) */
const SHADOW_ROOM = 30;

function TalkLog<U>({ top, bottom, units, keyOf, render, live, onReachTop, quiet = false }: { /** client 2026-12-13 (audit): a styled line (神々しい / バトル漫画) stands over the speaker — the older lines step back so the two never collide */ quiet?: boolean; onReachTop?: () => void; top: number; bottom: number; units: U[]; keyOf: (u: U) => string; render: (u: U, newest: boolean) => ReactNode; /** the characters out of the line being said (follows it while typed) */ live: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [atEnd, setAtEnd] = useState(true);
  /** R12: the log's height — a relic is never taller than about half of it (the Bati chat's short log) */
  const [room, setRoom] = useState(0);
  const atEndRef = useRef(true);
  const last = units.length ? keyOf(units[units.length - 1]) : '';
  // R10: older lines came in above: keep the line being read where it was
  const first = units.length ? keyOf(units[0]) : '';
  const height = useRef({ first: '', h: 0 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const was = height.current;
    if (was.first && first !== was.first && !atEndRef.current) {
      selfScrollUntil.current = performance.now() + 80;
      el.scrollTop += el.scrollHeight - was.h;
    }
    height.current = { first, h: el.scrollHeight };
  });
  const asked = useRef(0);
  // (a scroll the log makes itself is not the reader leaving the bottom: a smooth one passes through the middle)
  const selfScrollUntil = useRef(0);
  /** when the reader last touched / wheeled the log */
  const touched = useRef(-1e9);
  // client 2026-12-13 (「カタカタ」): a smooth follow is one glide that re-aims at the newest bottom each frame (a line
  // typing in, a picture loading) — never a browser smooth-scroll restarted every tick, which stutters
  const glide = useRef(0);
  useEffect(() => () => cancelAnimationFrame(glide.current), []);
  const toEnd = (smooth: boolean) => {
    const el = box.current;
    if (!el) return;
    if (!smooth || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      cancelAnimationFrame(glide.current);
      glide.current = 0;
      selfScrollUntil.current = performance.now() + 80;
      el.scrollTop = el.scrollHeight;
      return;
    }
    selfScrollUntil.current = performance.now() + 700;
    if (glide.current) return;
    let last = 0;
    const step = (t: number) => {
      const e = box.current;
      if (!e) return void (glide.current = 0);
      const dt = last ? Math.min(50, t - last) : 16;
      last = t;
      const goal = e.scrollHeight - e.clientHeight;
      const gap = goal - e.scrollTop;
      if (Math.abs(gap) < 0.6 || !atEndRef.current) {
        if (atEndRef.current) e.scrollTop = goal;
        glide.current = 0;
        return;
      }
      selfScrollUntil.current = performance.now() + 120;
      e.scrollTop += gap * (1 - Math.exp(-dt / 110));
      glide.current = requestAnimationFrame(step);
    };
    glide.current = requestAnimationFrame(step);
  };
  // the first paint at the newest; then it follows while you are at the bottom
  useLayoutEffect(() => toEnd(false), []);
  useEffect(() => {
    if (atEndRef.current) toEnd(true);
  }, [last, units.length, live]);
  // a picture that loads later (or a bubble that grows) keeps the newest in view while you are at the bottom
  const inner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = inner.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    // client 2026-12-13 (「カタカタ」): after the first paint, growth (a new line, a picture loading) glides to the bottom
    // instead of jumping there
    let first = true;
    const ro = new ResizeObserver(() => {
      if (box.current) setRoom(box.current.clientHeight);
      if (atEndRef.current) toEnd(!first);
      first = false;
    });
    ro.observe(el);
    // the log's own box changes too (the keyboard up and down, the bar's height): stay at the newest
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  return (
    <>
      <div
        ref={box}
        data-talk-log
        onPointerDown={() => (touched.current = performance.now())}
        onTouchMove={() => (touched.current = performance.now())}
        onWheel={() => (touched.current = performance.now())}
        onKeyDown={() => (touched.current = performance.now())}
        onScroll={(e) => {
          const el = e.currentTarget;
          const end = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
          if (!end && performance.now() < selfScrollUntil.current) return;
          // R12: only the reader leaves the bottom — a picture / relic growing as it loads is not a scroll up
          if (!end && atEndRef.current && performance.now() - touched.current > 1500) return toEnd(false);
          if (onReachTop && el.scrollTop < 40 && Date.now() - asked.current > 800) {
            asked.current = Date.now();
            onReachTop();
          }
          atEndRef.current = end;
          if (end !== atEnd) setAtEnd(end);
        }}
        className="no-scrollbar pointer-events-auto absolute inset-x-0 z-[8] overflow-y-auto overscroll-contain px-4"
        style={{ top, bottom: Math.max(0, bottom - SHADOW_ROOM), opacity: quiet ? 0.28 : 1, transition: 'opacity .4s ease', ['--relic-room' as string]: room ? `${Math.round(Math.max(150, room * 0.56))}px` : undefined, // R13 fix (client, iPad): a short log (a song's lyric sheet over the bowl) fades only its top edge, not a third of it
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0, rgba(0,0,0,.25) max(8px, calc(9% - 12px)), #000 max(28px, calc(34% - 40px)))', maskImage: 'linear-gradient(to bottom, transparent 0, rgba(0,0,0,.25) max(8px, calc(9% - 12px)), #000 max(28px, calc(34% - 40px)))' }}
      >
        <div ref={inner} className="flex min-h-full flex-col justify-end gap-2.5 pt-[30%]" style={{ paddingBottom: 4 + SHADOW_ROOM }}>
          {units.map((u, k) => (
            <div key={keyOf(u)} className="flex flex-col">
              {render(u, k === units.length - 1)}
            </div>
          ))}
        </div>
      </div>
      {!atEnd && (
        <button
          onClick={() => {
            atEndRef.current = true;
            setAtEnd(true);
            toEnd(true);
          }}
          className="absolute left-1/2 z-[21] -translate-x-1/2 rounded-full bg-[rgba(223,230,255,.92)] px-4 py-[7px] text-[12px] font-bold text-[#070b24] shadow-[0_4px_14px_rgba(0,0,0,.35)]"
          style={{ bottom: bottom + 8 }}
        >
          いまに戻る
        </button>
      )}
    </>
  );
}

function SpeakerGlyph({ off }: { off: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="currentColor" fillOpacity={0.25} />
      {off ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />}
    </svg>
  );
}

/** M-R245: your bubble colour in the Moon settings (iPad feedback: no longer asked at the first talk — {bati} changes it too) */
export function TonePicker({ onPick, current, inline = false }: { onPick: (id: string) => void; current?: string; inline?: boolean }) {
  const list = (
    <div className="flex flex-wrap justify-center gap-2.5">
      {SELF_TONES.map((id) => {
        const t = TONES[id];
        return (
          <button key={id} onClick={() => onPick(id)} aria-label={t.name} aria-pressed={current === id} className="flex flex-col items-center gap-1">
            <span className="block h-10 w-14" style={{ background: `linear-gradient(170deg,${t.a},${t.b})`, border: `1.5px solid ${t.line}`, borderRadius: '16px 13px 17px 12px / 13px 16px 12px 15px', boxShadow: current === id ? `0 0 0 2px #fff, 0 0 0 4px ${t.line}` : undefined }} />
            <span className="text-[10.5px] font-bold" style={{ color: inline ? undefined : '#f4f1ff' }}>{t.name}</span>
          </button>
        );
      })}
    </div>
  );
  if (inline) return list;
  return (
    <div className="absolute inset-x-4 bottom-[128px] z-[26] rounded-[22px] border border-[rgba(210,220,255,.22)] bg-[rgba(10,14,44,.9)] px-4 pb-4 pt-3 backdrop-blur-xl">
      <p className="mb-3 text-center text-[13px] font-bold text-[#f4f1ff]">あなたの吹き出しの色を、えらんでね</p>
      {list}
      <p className="mt-2 text-center text-[10.5px] text-[#b9bde6]">あとから設定で変えられます</p>
    </div>
  );
}

/** the plain bubble's shadow (the soft shape adds a glow to it) */
function box0Shadow(story: boolean, self?: boolean) {
  return story ? (self ? '0 6px 22px rgba(230,170,70,.35)' : '0 8px 26px rgba(0,0,0,.38), inset 0 1px 0 rgba(255,255,255,.07)') : '0 1px 0 rgba(255,255,255,.7) inset,0 8px 22px rgba(4,8,30,.32)';
}

/**
 * client 2026-12-08 — 演出 typography (lib/talk/mangaType.ts): kanji big, hiragana small, ！？ big and tilted, a few
 * words moved by what they mean. `upto`: the words come out (characters shown so far; the rest keeps its place).
 */
function MangaText({ text, level, upto }: { text: string; level: TypeLevel; upto?: number }) {
  const runs = mangaRuns(text, level);
  let left = upto ?? Infinity;
  return (
    <>
      <style href="talk-manga" precedence="default">{MANGA_CSS}</style>
      {runs.map((r, k) => {
        const n = [...r.text].length;
        const shownText = left >= n ? r.text : [...r.text].slice(0, Math.max(0, left)).join('');
        const hidden = left >= n ? '' : [...r.text].slice(Math.max(0, left)).join('');
        left -= n;
        return (
          <span key={k} className={r.fx ? `tmFx tm-${r.fx}` : undefined} style={{ fontSize: `${r.scale}em`, fontWeight: r.weight, lineHeight: 1.25, display: r.tilt || r.fx ? 'inline-block' : undefined, rotate: r.tilt ? `${r.tilt}deg` : undefined, animationDelay: `${(k % 4) * 0.12}s` }}>
            {shownText}
            {hidden && <span className="opacity-0">{hidden}</span>}
          </span>
        );
      })}
    </>
  );
}
const MANGA_CSS = `
.tmFx{will-change:transform}
.tm-shake{animation:tm-shake .5s steps(5) 2}
@keyframes tm-shake{0%,100%{translate:0 0}25%{translate:-1.5px .5px}50%{translate:1.5px -.5px}75%{translate:-1px 0}}
.tm-bounce{animation:tm-bounce .9s cubic-bezier(.3,1.6,.5,1) 1}
@keyframes tm-bounce{0%{transform:translateY(0) scale(1)}35%{transform:translateY(-.28em) scale(1.08)}70%{transform:translateY(0) scale(.98)}100%{transform:none}}
.tm-glow{text-shadow:0 0 .4em color-mix(in srgb,currentColor 45%,#ffe6a8),0 0 .9em rgba(255,214,140,.35)}
.tm-impact{animation:tm-impact .42s cubic-bezier(.2,1.8,.4,1) 1;letter-spacing:.02em}
@keyframes tm-impact{0%{transform:scale(1.7);opacity:0;filter:blur(2px)}60%{transform:scale(.94);opacity:1;filter:none}100%{transform:none}}
.tm-sparkle{background:linear-gradient(100deg,var(--talk-ink,#1a1640) 35%,#e8b54a 50%,var(--talk-ink,#1a1640) 65%) 0 0/250% 100%;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;animation:tm-sheen 2.4s ease-in-out 2}
@keyframes tm-sheen{from{background-position:100% 0}to{background-position:-50% 0}}
@keyframes talk-wobble{0%,100%{border-radius:30px 18px 34px 16px / 18px 32px 16px 30px}50%{border-radius:18px 30px 20px 32px / 30px 18px 32px 18px}}
@media (prefers-reduced-motion: reduce){.tmFx{animation:none!important}}
`;

/**
 * client 2026-12-12: your back in the foreground of a talk, when it is not yet an AC-world picture (the old stand-in
 * chibi): drawn as a dark silhouette with a thin moonlight rim — a film's foreground shoulder — so it never clashes
 */
const BACK_SILHOUETTE = 'brightness(.42) saturate(.3) contrast(.85) drop-shadow(-2px -1px 1.5px rgba(215,222,255,.9)) drop-shadow(0 0 14px rgba(150,140,255,.45)) opacity(.62)';
/** your back view is an AC-world picture (public/ac/…) */
const isAcBack = (p: { views?: { back?: string } }) => /\/ac\//.test(p.views?.back ?? '');

/** client 2026-12-10: the speaker push's motion (lib/talk/speakerPush.ts) */
const PUSH_CSS = `@keyframes talk-zoomlines{0%{opacity:0;transform:scale(1.3)}22%{opacity:.9}100%{opacity:0;transform:scale(1)}}`;

/**
 * client 2026-12-12: a big group's members who are not on the stage now — a small cluster of glowing stars in the sky
 * with "+N"; a tap opens the members (the group's sheet). One who speaks comes down onto the stage (lib/talk/groupLayout.ts).
 */
function StarCrowd({ count, x, bottom, reduced, onOpen }: { count: number; x: number; bottom: number; reduced: boolean; onOpen?: () => void }) {
  // client 2026-12-12: a real constellation — one star per member up to 26, in a loose, pleasant scatter (golden-angle
  // spiral stretched wide), joined into a figure by faint lines, a soft nebula glow behind; the same every time
  const n = Math.min(26, Math.max(8, count));
  const dots = Array.from({ length: n }, (_, i) => {
    const a = i * 2.39996;
    const r = 5 + 6.2 * Math.sqrt(i);
    // (rounded: the server's and the browser's trig can differ in the last digit, which would break hydration)
    const q = (v: number) => Math.round(v * 100) / 100;
    return { x: q(50 + Math.cos(a) * r * 1.55), y: q(48 + Math.sin(a) * r * 0.95), s: i % 5 === 0 ? 3.4 : i % 3 === 0 ? 2.5 : 1.7, d: q((i * 0.37) % 2.8) };
  });
  // the figure: each star joined to its nearest earlier star (a tree, so it reads as one constellation)
  const links = dots.slice(1).map((d, i) => {
    let best = 0;
    let bd = Infinity;
    for (let j = 0; j <= i; j++) {
      const e = (dots[j].x - d.x) ** 2 + (dots[j].y - d.y) ** 2;
      if (e < bd) (bd = e), (best = j);
    }
    return [dots[best], d] as const;
  });
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`ほか${count}人のメンバー`}
      data-testid="group-stars"
      className="absolute z-[1] flex min-h-[44px] min-w-[44px] flex-col items-center justify-end"
      style={{ left: `${x * 100}%`, bottom, width: 200, height: 150, transform: 'translateX(-50%)' }}
    >
      <span aria-hidden className="pointer-events-none absolute inset-[8%] rounded-[50%]" style={{ background: 'radial-gradient(closest-side,rgba(170,160,255,.22),rgba(120,140,255,.08) 55%,rgba(120,140,255,0))', filter: 'blur(6px)' }} />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="absolute inset-0 h-full w-full overflow-visible">
        {links.map(([p, q], i) => (
          <line key={`l${i}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="rgba(214,220,255,.28)" strokeWidth=".45" />
        ))}
        {dots.map((d, i) => (
          <circle key={i} cx={d.x} cy={d.y} r={d.s / 2} fill="#f2f4ff" style={{ filter: 'drop-shadow(0 0 2.5px rgba(200,208,255,.95))', animation: reduced ? undefined : `group-star-tw 3.6s ${d.d}s ease-in-out infinite` }} />
        ))}
      </svg>
      <span className="relative mb-[-4px] text-[13px] font-bold tracking-[.12em] text-white/90" style={{ textShadow: '0 0 8px rgba(170,180,255,.95), 0 0 2px rgba(0,0,0,.6)' }}>
        +{count}
      </span>
      <style>{'@keyframes group-star-tw{0%,100%{opacity:.5}50%{opacity:1}}'}</style>
    </button>
  );
}


/**
 * client 2026-12-13 (chat styles 神々しい / バトル漫画): the line framed around the one saying it — line 1 just above the head,
 * the rest from a little below the bust down. Measured each frame from the speaker's figure ([data-talk-person]) so it follows
 * the group's layout, a 1:1, a phone or an iPad.
 */
function StyledLyric({ who, text, name, colour, level, headAt, style, ms, msPerChar, still, ceil, floor }: { who: string; text: string; name: string; colour?: string; level: 1 | 2 | 3; headAt: number; style: 'divine' | 'manga'; ms: number; msPerChar: number; still: boolean; ceil: number; floor: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ headTop: number; bust: number; cx: number; w: number } | null>(null);
  useEffect(() => {
    let raf = 0;
    let last = '';
    const tick = () => {
      const el = ref.current;
      const root = el?.parentElement;
      const fig = (root?.parentElement ?? document).querySelector<HTMLElement>(`[data-talk-person="${CSS.escape(who)}"]`) ?? document.querySelector<HTMLElement>(`[data-talk-person="${CSS.escape(who)}"]`);
      if (el && root && fig) {
        const r0 = root.getBoundingClientRect();
        const r = fig.getBoundingClientRect();
        // the pictures keep headroom: the head's top a little over its centre line (headAt), the bust well under it
        // client 2026-12-13 (「カタカタ」): sub-pixel (a tenth), so words riding a moving figure glide instead of stepping a pixel
        const q = (v: number) => Math.round(v * 10) / 10;
        const next = { headTop: q(r.top - r0.top + r.height * Math.max(0, headAt - 0.09)), bust: q(r.top - r0.top + r.height * (headAt + 0.3)), cx: q(r.left - r0.left + r.width / 2), w: Math.round(r0.width) };
        const key = `${next.headTop},${next.bust},${next.cx},${next.w}`;
        if (key !== last) {
          last = key;
          setBox(next);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [who, headAt]);
  return (
    <div ref={ref} className="pointer-events-none absolute inset-0 z-[8]" data-testid="styled-lyric">
      {box && <FramedLyric text={text} name={name} ms={ms} msPerChar={msPerChar} level={level} hue={hueOfColour(colour)} style={style} still={still} box={{ ...box, floor, ceil }} />}
    </div>
  );
}
