'use client';

import { BLUENA_SEND_WORDS, type DachiMessageView, type DachiThreadView, type DachiWorkCard, type DachiWorkCardView } from '@obolo/shared';
import { keptRows, type KeptRow } from '@/lib/dachi/kept';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { kimorinName, kimorinStarOfMe } from '@/lib/story/kimorinStar';
import { CHARACTER_AVATAR } from '@/lib/dachi/useDachiThreads';
import { loadBluenaWorks, workCard, WORK_WORD, type BluenaWork } from '@/lib/dachi/works';
import { Wave } from './HoldMic';
import { TapVoice, type VoiceToSend } from './TapVoice';
import { voicePartOf, voiceSendBody } from '@/lib/dachi/voiceSend';
import { playClip, readyClip, type Clip } from '@/lib/voice/webVoice';
import { CUTE_VOICE_WORDS, cuteVoiceMana, DACHI_PAID_REVOICE, cuteVoiceMissWords, DACHI_PAGE, DACHI_TEXT_MAX, formatMana, linkDomain, TALK_FIXED_FACE_KEY, wordsAndLinks, type CuteVoiceInfo } from '@obolo/shared';
import { DeviceButton } from '@/components/atelier/DeviceButton';
import { GameById } from '@/components/atelier/GamePlay';
import { BookById } from '@/components/atelier/BookRead';
import { ClipRelic } from '@/components/relic/ClipRelics';
import { PortalRelic } from '@/components/relic/PortalRelic';
import { WorkRelic } from '@/components/relic/WorkRelic';
import { groupRelics, itemIndexOf } from '@/lib/relic/layout';
import { clipsChanged, useClipSend } from '@/lib/clip/useClip';
import type { Work } from '@/components/atelier/work';
import { TalkComposer } from '@/components/talk/TalkComposer';
import { HandOverReceive, HandOverSend } from './HandOver';
import { BLUENA_ORB } from '@/lib/bluena/orb';
import { BluenaClip } from '@/components/atelier/BluenaClip';
import { ChatFxLayer, ChatSettingsSheet, useChatFx } from './ChatFx';
import { useChatStyle } from '@/lib/talk/useChatStyle';
import { useChatPoses, type PoseWho } from '@/lib/talk/useChatPoses';
import { hueOfColour, lineLevel } from '@/lib/talk/chatStyle';
import { liveSnapshot } from '@/components/talk/LiveFigure';
import { liveRigsOf, liveSampleOn } from '@/lib/talk/livePose';
import { BeatBackdrop, BeatLayer, useBeat } from './BeatLayer';
import { MoonBatiButton } from '@/components/bati/MoonBatiButton';
import { ChatDock } from './ChatDock';
import { batiSays, useShowBati } from '@/lib/bati/showBati';
import { setAssistScreen } from '@/lib/bati/assistNav';
import { bgmLoopUrl, playChatBgm, stopChatBgm, useChatBgmNow } from '@/lib/talk/chatBgm';
import { BGM_MOOD_JA, type BgmMood, type ChatWorkKind } from '@obolo/shared';
import { BatiHint, countStrongMoment, FxQuietHint } from './BatiHint';
import { stagesLeft, useStage, type ChatTextFx, type FxMessage, type GagFx } from '@/lib/talk/chatFx';
import { viewsOf } from '@/lib/story/views';
import { markOf, setMark } from '@/lib/finds/marks';
import { TalkScene, type TalkItem, type TalkPerson } from '@/components/talk/TalkScene';
import { MoonSkyFx } from '@/components/talk/MoonSkyFx';
import { useMarkRing } from '@/components/finds/MarkRing';
import { talkDayOf } from '@/lib/finds/talks';
import { castLook } from '@/lib/talk/demoLooks';
import { typingBack } from '@/lib/talk/typingBack';
import { CHARACTER_CALLS, CHARACTER_MINI, groupPlayOrder, isCharacterThread, ruleBeats, type DachiGroupView, type MiniVoiceSpec } from '@obolo/shared';
import { playMiniVoice } from '@/lib/voice/miniVoice';
import { bankVoiceOnFor, myBankVoice, useBankSend } from '@/lib/voicebank/play';
import { isGroupThread } from '@/lib/dachi/groupThread';
import { miniSpecOf, useMiniPrefs } from '@/lib/voice/miniVoicePrefs';
import { DACHI_VOICE_SENDS_RECORDING, LOOK_ANIMAL_KEY } from '@obolo/shared';
import { planTalk } from '@/lib/talk/director';
import { hashOf, seeded } from '@/lib/talk/lyricWays';
import { ReactionBar } from '@/components/talk/StageFx';
import type { TalkReaction, TalkReactionKind } from '@obolo/shared';
import { moodShape } from '@/lib/talk/mangaType';
import { moodOf, strongOf } from '@/lib/talk/chatFx';
import { GroupSheet, type GroupFriend } from './GroupSheets';
import { usePersonaColor } from '@/lib/talk/personaColor';
import { characterLook, colorOf, DACHI_COLOR, PLACE_ASPECT, PLACE_BG, PLACE_FLOOR, PLACE_WIDE, SELF_COLOR, selfLook, selfTone, toneOf } from '@/lib/talk/looks';
import { dachiLookOr } from '@/lib/talk/silhouette';
import { greetPeople, lastOpened, markOpened, shouldGreet } from '@/lib/talk/greet';


/** this device: '0' = the words of a member who is not recorded go without the cute voice */
const CUTE_KEY = 'obolo.dachi.cuteVoice';
const SERIF = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
const CHAR_NAME: Record<string, string> = { kimorin: 'KIMORIN⭐︎', mikie: 'MIKIE⭐︎DRILL', misako: 'MISAKO⭐︎' };
const POLL_MS = 15_000;

export type DachiThreadProps = {
  /** the thread: a dachi's user id, or 'kimorin' / 'mikie' */
  id: string;
  /** the row from useDachiThreads().list (name, face, kind); looked up when left out */
  thread?: DachiThreadView;
  /** back to the conversation list (the shell's ctx.openList) */
  onList?: () => void;
  /** after a message went (the story sets f_d04_voice_reply from here) */
  onSent?: (m: DachiMessageView) => void;
  /** client 2026-12-02 (the story's first word to {inviter}): the usual mic — heard words sent as words, no recorded voice */
  wordsOnly?: boolean;
  /** the thread was heard (its unread dot can go) */
  onRead?: (id: string) => void;
  /** you blocked them: the thread is gone (reload the list, go back to it) */
  onGone?: (id: string) => void;
  /** M-R232: where the talk is (the place behind the two) */
  place?: 'moon' | 'saturn' | null;
  /** M-R237: only this day's talk (YYYY-MM-DD), read only — a day opened from the past talks' list */
  day?: string;
  /** the Moon chat's tabs (MoonTabs), under the bar */
  banner?: React.ReactNode;
  /** a back control in the bar (the ダチ tab: back to the row of ダチ) */
  onBack?: () => void;
  /** R10: the Bluena device (bottom left, beside the mic), its works sent into this talk */
  onDevice?: () => void;
  /** client 2026-12-08 — グループの会話: the group (its talk's id is `g:<group id>`) and the ダチ who can be asked in */
  group?: DachiGroupView;
  friends?: GroupFriend[];
  /** the group changed (renamed, someone asked in / out, notices) — or you left it (null) */
  onGroup?: (g: DachiGroupView | null) => void;
  /** client 2026-12-10: open another talk (「〇〇との会話開いて」, asked of {bati}) */
  onOpenThread?: (id: string) => void;
};

/** the kinds of card a work asked for by kind can be (「あの曲送っといて」) */
const WORK_MATCH: Record<ChatWorkKind, DachiWorkCard['kind'][]> = { song: ['song'], art: ['art', 'jacket'], mv: ['mv', 'video', 'stage'], radio: ['radio'], kororin: ['kororin'], book: ['book'], game: ['game'] };
const titleKey = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\s・。、「」]/g, '');

/**
 * One ダチ conversation (M-R212), in the same look as the {bati} chat (components/story/Chat.tsx bubbles and message bar):
 * voice messages and Bluena work cards. A tap starts the take, a tap ends it; it is made ready on the server and sent
 * from its draft card (TapVoice.tsx), where it can be heard first; here both sides play a voice bubble, the sender too. Block and report are in the menu at the top right (a person's thread only). Messages go only
 * between dachi — the server refuses anything else. No live calls here (a later members' feature).
 */
export function DachiThread({ id, thread: given, onList, onSent, onRead, onGone, place = 'moon', day, banner, onBack, onDevice, wordsOnly = false, group, friends = [], onGroup, onOpenThread }: DachiThreadProps) {
  const isGroup = isGroupThread(id);
  // client 2026-12-10: the ダチ talk on its own Moon, the group on the Moon's gathering plaza
  const stagePlace = place === 'moon' ? (isGroup ? 'moonPlaza' : 'moonChat') : place;
  const ring = useMarkRing();
  const { me } = useAuth();
  const [thread, setThread] = useState<DachiThreadView | undefined>(given);
  const [msgs, setMsgs] = useState<DachiMessageView[] | null>(null);
  // client 2026-12-08: the viewer's ギャグ / 演出 for this talk (components/dachi/ChatFx.tsx) — for each NEW line only
  const chatFx = useChatFx(day ? null : id, { group: isGroupThread(id) });
  // client 2026-12-13: 「チャットの演出」 per sender — each one is shown in the style THEY chose (アニメ: the chat as it was;
  // 神々しい / バトル漫画: their poses, framed words, melody and cut-in); the viewer's own choice from settings
  const ownStyle = useChatStyle();
  const [styleCut, setStyleCut] = useState<string | null>(null);
  // client 2026-12-14: ライブ's climax — the first L3 cut-in of someone in ライブ opens with the gold storm, once a conversation
  const [liveGold, setLiveGold] = useState(false);
  const goldUsed = useRef(false);
  const miniPrefs = useMiniPrefs();
  // client 2026-12-14 声のバンク: whether my stock voice is open for me, and my 〔声でおくる〕 on this phone
  const bankOpen = bankVoiceOnFor(me);
  const bankSend = useBankSend();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quietHint, setQuietHint] = useState(false);
  const endQuietHint = useCallback(() => setQuietHint(false), []);
  // prefers-reduced-motion: 演出つよめ's lyrics become the calm bubble
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const q = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!q) return;
    setReduced(q.matches);
    const on = () => setReduced(q.matches);
    q.addEventListener?.('change', on);
    return () => q.removeEventListener?.('change', on);
  }, []);
  const fxSeen = useRef<Set<string> | null>(null);
  // client 2026-12-08: a strong moment on the stage (the beat recipe's layers; components/dachi/BeatLayer)
  const beat = useBeat();
  const [fxOf, setFxOf] = useState<Record<string, { fx?: ChatTextFx; gag?: GagFx; badge?: boolean; special?: boolean }>>({});
  const [err, setErr] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  /** client 2026-12-08: the group's sheet (its members, or straight to asking ダチ in) */
  const [groupSheet, setGroupSheet] = useState<'home' | 'invite' | null>(null);
  const [works, setWorks] = useState<BluenaWork[] | null>(null);
  const [kept, setKept] = useState<KeptRow[] | null>(null);
  /** client 2026-12-08: the hand-over moment — the title of the work just sent (it flies to them), the letter received */
  const [handSend, setHandSend] = useState<string | null>(null);
  const [handRecv, setHandRecv] = useState<DachiMessageView | null>(null);
  const opened = useRef(new Set<string>());
  /** client 2026-11-24: the text field is open (the keyboard beside the mic) */
  const [typing, setTyping] = useState(false);
  // client 2026-12-09 (mic-first): the keyboard closed with nothing typed → the big mic again
  const leaveTyping = useRef(typingBack());
  useEffect(() => {
    if (typing) leaveTyping.current = typingBack();
  }, [typing]);
  // client 2026-11-27 (shared/cuteVoice.ts): a member who is not recorded — their words are read by the default cute
  // voice. Whether it is on here and the live price come from the server once; the switch is kept on this device.
  const [note, setNote] = useState<string | null>(null);
  const [cute, setCute] = useState<CuteVoiceInfo | null>(null);
  const [cuteWanted, setCuteWanted] = useState(true);
  useEffect(() => {
    // client 2026-12-08: typed words go as words (the sender's figure moves without a voice); the voice that costs mana
    // is a kororin's (shared DACHI_PAID_REVOICE)
    if (!me || me.mediaOk || !DACHI_PAID_REVOICE) return setCute(null);
    try {
      setCuteWanted(localStorage.getItem(CUTE_KEY) !== '0');
    } catch {
      /* private mode: on */
    }
    let live = true;
    void getApi()
      .dachiCuteVoice()
      .then((c) => live && setCute(c))
      .catch(() => undefined);
    return () => void (live = false);
  }, [me?.id, me?.mediaOk]);
  const cuteOn = !!cute?.on && cuteWanted;
  const toggleCute = () => {
    const on = !cuteWanted;
    setCuteWanted(on);
    setNote(null);
    try {
      localStorage.setItem(CUTE_KEY, on ? '1' : '0');
    } catch {
      /* private mode */
    }
  };
  const cuteCost = (t: string) => {
    const mana = formatMana(cuteVoiceMana(t, cute?.rate));
    return { text: CUTE_VOICE_WORDS.price(mana), label: CUTE_VOICE_WORDS.priceLabel(mana) };
  };
  const [bar, setBar] = useState(0);
  const [keyboard, setKeyboard] = useState(false);
  /** client 2026-12-10: where the corner {bati} stands — the dock beside the small keyboard (null while it is not shown) */
  const [batiDock, setBatiDock] = useState<HTMLSpanElement | null>(null);
  // client 2026-12-08: no "typing" anywhere (no fidget while you write, nobody shown listening) — a kind app, no pressure
  /** R9: KIMORIN⭐︎'s answer is on its way (thinking … until its voice is ready) */
  const [waiting, setWaiting] = useState(false);
  /**
   * client 2026-12-09: who visibly thinks while an answer is on its way — the story character of a talk of two, or in a
   * group the character called by name (else the one who spoke last, else the first one there)
   */
  const [waitWho, setWaitWho] = useState<string | null>(null);
  /** client 2026-12-09: a line sent and shown at once keeps its first id on the stage after the server's id comes back */
  const alias = useRef(new Map<string, string>());
  const dispId = (m: { id: string }) => alias.current.get(m.id) ?? m.id;
  const readCb = useRef(onRead);
  readCb.current = onRead;
  const person = !isGroup && (thread?.kind ?? (id === 'kimorin' || id === 'mikie' ? id : 'dachi')) === 'dachi';

  useEffect(() => setThread(given), [given]);
  useEffect(() => {
    if (given || isGroup) return;
    void getApi()
      .dachiThreads()
      .then((l) => setThread(l.find((t) => t.id === id)))
      .catch(() => undefined);
  }, [given, id]);

  const load = useCallback(async () => {
    try {
      // R10: the newest page (older pages come as the talk is scrolled up); a past day's talk: all of it
      const all = await getApi().dachiMessages(id, day ? {} : { limit: DACHI_PAGE });
      const list = day ? all.filter((m) => talkDayOf(m.createdAt) === day) : all;
      if (!day && older.current === null) older.current = all.length >= DACHI_PAGE;
      // R9: a voice not heard yet (KIMORIN⭐︎'s lines, a dachi's message) is fetched and decoded first (≤ 2.5 s), so its
      // bubble and its voice start together
      if (!day) {
        const fresh = list.filter((m) => !m.fromMe && m.read === false && m.audioUrl).slice(-3);
        if (fresh.length) await Promise.all(fresh.map((m) => readyClip(m.audioUrl)));
      }
      // client 2026-12-08 (月の便り): a work from them not opened yet waits sealed — opened over the talk on the Moon
      if (!day && place === 'moon') {
        const letter = list.find((m) => !m.fromMe && m.read === false && m.kind === 'work' && m.work && !opened.current.has(m.id));
        if (letter) {
          opened.current.add(letter.id);
          setHandRecv(letter);
        }
      }
      // the older pages already loaded stay above the newest one
      // client 2026-12-09: a line shown at once that the server has not answered for yet stays at the end
      setMsgs((prev) => {
        const pending = (prev ?? []).filter((m) => m.id.startsWith('tmp-'));
        const merged = day || !prev?.length || !list.length ? list : [...prev.filter((m) => m.createdAt < list[0].createdAt && !m.id.startsWith('tmp-')), ...list];
        return [...merged, ...pending.filter((t) => !merged.some((m) => alias.current.get(m.id) === t.id))];
      });
      setErr(null);
      if (list.some((m) => !m.fromMe)) {
        void getApi()
          .readDachiThread(id)
          .then(() => readCb.current?.(id))
          .catch(() => undefined);
      }
    } catch (e) {
      setErr(e instanceof ApiError && e.code === 'NOT_DACHI' ? 'この会話は、もう開けません' : 'うまく読み込めませんでした');
      setMsgs((m) => m ?? []);
    }
  }, [id, day, place]);

  /** R10: scrolled to the top of the talk — the page before the oldest one here (no end, until there is no more) */
  const older = useRef<boolean | null>(null);
  const loadingOlder = useRef(false);
  const loadOlder = useCallback(async () => {
    if (day || !older.current || loadingOlder.current) return;
    const first = msgsRef.current?.[0];
    if (!first) return;
    loadingOlder.current = true;
    try {
      const page = await getApi().dachiMessages(id, { before: first.createdAt, limit: DACHI_PAGE });
      older.current = page.length >= DACHI_PAGE;
      if (page.length) setMsgs((prev) => [...page.filter((m) => !(prev ?? []).some((x) => x.id === m.id)), ...(prev ?? [])]);
    } catch {
      /* tried again at the next scroll to the top */
    } finally {
      loadingOlder.current = false;
    }
  }, [id, day]);
  const msgsRef = useRef<DachiMessageView[] | null>(null);
  msgsRef.current = msgs;

  // R10: a work sent from the Bluena device into this talk (〔送る〕)
  useEffect(() => {
    const got = (e: Event) => {
      const d = (e as CustomEvent<{ to: string; work: Work }>).detail;
      if (d?.to === id && d.work) void sendWork(workCard(d.work));
    };
    window.addEventListener('obolo:dachi-send', got);
    return () => window.removeEventListener('obolo:dachi-send', got);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // client 2026-12-08: Bluena's 〔惑星でキープした作品〕 (the works ★-kept on the planets) — picked here, sent into this talk
  useEffect(() => {
    const got = (e: Event) => {
      if ((e as CustomEvent<{ to: string }>).detail?.to === id) void openKept();
    };
    window.addEventListener('obolo:dachi-kept', got);
    return () => window.removeEventListener('obolo:dachi-kept', got);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Bluena's 📎: files from the device, sent into this talk one after another (the open talk only: not a past day)
  useClipSend('dachi', (files) => {
    if (day) return;
    void (async () => {
      for (const f of files) await sendBody({ fileId: f.id });
      clipsChanged();
    })();
  });

  useEffect(() => {
    setMsgs(null);
    void load();
    if (day) return;
    const t = setInterval(() => document.visibilityState === 'visible' && void load(), POLL_MS);
    return () => clearInterval(t);
  }, [load]);

  // client 2026-12-09: the quick reactions (拍手 / 爆笑 / びっくり / すき) — polled with the talk, the new ones bloom on the stage
  const [reactions, setReactions] = useState<TalkReaction[]>([]);
  useEffect(() => {
    if (day) return;
    let alive = true;
    const pull = () =>
      void getApi()
        .talkReactions(id)
        .then((r) => alive && setReactions(r))
        .catch(() => undefined);
    pull();
    const t = setInterval(() => document.visibilityState === 'visible' && pull(), 4000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [id, day]);
  const react = (r: TalkReactionKind) =>
    void getApi()
      .talkReact(id, r)
      .then((x) => setReactions((list) => [...list.filter((y) => y.id !== x.id), x]))
      .catch(() => undefined);

  const sent = (m: DachiMessageView, tmp?: string) => {
    // R9: KIMORIN⭐︎'s answer comes back with the message (said in the talk like any line)
    // client 2026-12-09: a group's story characters answer too (`replies`, each after its short pause)
    const { reply, replies, ...mine } = m;
    if (tmp) {
      // the line shown at once (optimistic): the server's copy takes its place, keeping its place on the stage
      alias.current.set(mine.id, tmp);
      fxSeen.current?.add(mine.id);
      // (a poll can bring the server's copy in before this answer: then the shown line just steps aside — two copies
      // would show the line twice under one stage key)
      setMsgs((l) =>
        (l ?? []).some((x) => x.id === mine.id)
          ? (l ?? []).filter((x) => x.id !== tmp)
          : (l ?? []).map((x) => (x.id === tmp ? { ...mine, ...(x.mini && !mine.mini ? { mini: x.mini } : {}) } : x)),
      );
    } else setMsgs((l) => [...(l ?? []), mine]);
    onSent?.(mine);
    const answers = reply ? [{ ...reply, delayMs: 0 }] : (replies ?? []);
    if (!answers.length) {
      setWaiting(false);
      setWaitWho(null);
      return;
    }
    // R9: a character's words and voice together — the voice decoded first (≤ 2.5 s), the line at the moment it plays;
    // client 2026-12-09: each speaker thinks visibly before their line, a second one after a short natural pause
    setWaiting(true);
    void (async () => {
      for (let k = 0; k < answers.length; k++) {
        const a = answers[k];
        if (a.character) setWaitWho(isGroup ? a.character : 'them');
        await Promise.all([readyClip(a.audioUrl), new Promise((r) => setTimeout(r, k === 0 ? 0 : Math.min(3500, a.delayMs)))]);
        const { delayMs: _d, ...line } = a;
        setMsgs((l) => ((l ?? []).some((x) => x.id === line.id) ? l : [...(l ?? []), line]));
      }
      setWaiting(false);
      setWaitWho(null);
    })();
  };

  // client 2026-12-09: the one about to answer hums a little 「ん〜？」 in their mini voice if the answer takes a moment
  // (after your own line's voice has had its time — one voice plays at a time)
  useEffect(() => {
    if (!waiting || !waitWho) return;
    const c = waitWho === 'them' ? (isCharacterThread(id) ? id : null) : isCharacterThread(waitWho) ? waitWho : null;
    if (!c) return;
    const t = setTimeout(() => void playMiniVoice('ん〜？', CHARACTER_MINI[c as keyof typeof CHARACTER_MINI], [{ face: 'thinking', motion: 'tilt' }], chatFx.settings.show === 'calm' ? 'calm' : 'normal', { volume: 0.45 }), 2600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, waitWho]);

  /** the story characters standing in this group (they answer its lines) */
  const groupCharacters = (group?.members ?? []).filter((x) => x.character).map((x) => x.character!);
  /** an answer may come: the one who will visibly think at once (before the server even has the line) */
  const expectAnswer = (text: string) => {
    if (isCharacterThread(id)) {
      setWaiting(true);
      setWaitWho('them');
      return;
    }
    if (!isGroup || !groupCharacters.length) return;
    const called = groupCharacters.find((c) => CHARACTER_CALLS[c].test(text));
    const lastChar = [...(msgs ?? [])].reverse().find((x) => !x.fromMe)?.character ?? null;
    const guess = called ?? (lastChar && groupCharacters.includes(lastChar) ? lastChar : groupCharacters[0]);
    setWaiting(true);
    setWaitWho(guess);
  };
  /** client 2026-12-09: your own line on the stage at once — its words, faces and mini voice — while the server takes it */
  const showNow = (text: string, mini?: DachiMessageView['mini']): string => {
    const tmp = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const line: DachiMessageView = { id: tmp, fromMe: true, character: null, kind: 'text', audioUrl: null, seconds: null, text, work: null, read: true, createdAt: new Date().toISOString(), faces: ruleBeats(text, true), ...(mini ? { mini } : {}) };
    setMsgs((l) => [...(l ?? []), line]);
    return tmp;
  };
  const dropNow = (tmp: string) => setMsgs((l) => (l ?? []).filter((x) => x.id !== tmp));

  /**
   * client 2026-11-27: the voice made ready (components/dachi/TapVoice.tsx): its caption and its sound go with it — the
   * recording (「そのまま」), or the caption to be read as the voice (「きれい」: with no mana, or when it cannot be made, the
   * words go alone and one calm line says so)
   */
  const sendVoice = async (v: VoiceToSend) => {
    setNote(null);
    if (isCharacterThread(id)) setWaiting(true);
    try {
      const { cute: c, ...m } = await getApi().sendDachiMessage(id, voiceSendBody(v));
      if (c && 'miss' in c) setNote(cuteVoiceMissWords(c.miss));
      sent(m);
    } catch (e) {
      setWaiting(false);
      throw e;
    }
  };

  /** client 2026-11-24: words typed in the talk (the small keyboard beside the mic) */
  const sendText = async (text: string, stage?: 'gag' | 'drama') => {
    setErr(null);
    setNote(null);
    // client 2026-12-09: on the stage at once; who will answer thinks at once
    const tmp = stage ? undefined : showNow(text);
    expectAnswer(text);
    try {
      // client 2026-11-27: a member who is not recorded — the words are read by the default cute voice (the switch on);
      // with no mana, or when it cannot be made, they go as words and one calm line says so (never an error)
      const { cute: c, ...m } = await getApi().sendDachiMessage(id, { text, ...(cuteOn ? { spoken: true } : bankBody()), ...(stage ? { stage } : {}) });
      if (c && 'miss' in c) setNote(cuteVoiceMissWords(c.miss));
      sent(m, tmp);
    } catch (e) {
      if (tmp) dropNow(tmp);
      setWaiting(false);
      setWaitWho(null);
      setErr(e instanceof ApiError && e.code === 'CONTENT_FLAGGED' ? 'その言葉は、送れないみたい' : e instanceof ApiError ? e.message : String(e));
    }
  };

  /**
   * client 2026-12-09 (the mini voice): spoken words — sent as words with your mini voice spec (no recording); every
   * phone sounds them in your voice (shared miniVoice.ts). Errors go back to the composer (it shows them).
   */
  /** client 2026-12-14 (shared bankVoice.ts): my stock voice with my words, when it is open for me and 〔声でおくる〕 is on */
  const bankBody = () => (bankOpen && bankSend ? { bank: myBankVoice(me) } : {});
  const sendSpoken = async (text: string) => {
    setNote(null);
    const mini = miniSpecOf(me?.id ?? '', miniPrefs, me?.story?.[LOOK_ANIMAL_KEY]);
    // client 2026-12-09 (「待たされてる感じ」): your line and its mini voice at once; who will answer thinks at once
    const tmp = showNow(text, mini);
    expectAnswer(text);
    try {
      sent(await getApi().sendDachiMessage(id, { text, mini, ...bankBody() }), tmp);
    } catch (e) {
      dropNow(tmp);
      setWaiting(false);
      setWaitWho(null);
      throw e;
    }
  };

  const sendWork = async (card: DachiWorkCard) => {
    setWorks(null);
    if (await sendBody({ work: card })) setHandSend(card.title || WORK_WORD[card.kind]);
  };
  /** a work card or a 📎 file (KIMORIN⭐︎ answers these too) */
  const sendBody = async (body: { work: DachiWorkCard } | { fileId: string }) => {
    setErr(null);
    if (isCharacterThread(id)) setWaiting(true);
    try {
      sent(await getApi().sendDachiMessage(id, body));
      return true;
    } catch (e) {
      setWaiting(false);
      setErr(e instanceof ApiError ? (e.code === 'FILE_NOT_FOUND' ? 'そのファイルは、もうないみたい' : e.message) : String(e));
      return false;
    }
  };

  // M-R360 〔Bluenaから送る〕: the works kept in Bluena (members' works checked by the server for this ダチ, the residents')
  const openKept = async () => {
    setKept([]);
    const [members, cast] = await Promise.all([getApi().dachiKept(id).catch(() => []), getApi().castChoices().catch(() => null)]);
    setKept(keptRows(members, cast, typeof window === 'undefined' ? '' : window.location.origin));
  };
  const sendKept = async (r: KeptRow) => {
    if (!r.ok) return;
    setKept(null);
    setErr(null);
    try {
      sent(await getApi().sendDachiMessage(id, r.from === 'member' ? { kept: { kind: r.row.kind, id: r.row.id } } : { work: r.card }));
      setHandSend(r.from === 'member' ? ((r.row as { title?: string | null }).title || '作品') : r.card.title || WORK_WORD[r.card.kind]);
    } catch (e) {
      setErr(e instanceof ApiError && e.code === 'NOT_FOUND' ? BLUENA_SEND_WORDS.hidden : e instanceof ApiError ? e.message : String(e));
    }
  };

  const openWorks = async () => {
    if (!me) return;
    setWorks([]);
    setWorks(await loadBluenaWorks(me.id).catch(() => []));
  };

  const charName = (c: string) => (c === 'kimorin' ? kimorinName(kimorinStarOfMe(me)) : (CHAR_NAME[c] ?? c));
  const name = group ? group.name : (thread?.kind ?? id) === 'kimorin' ? charName('kimorin') : (thread?.name ?? CHAR_NAME[id] ?? '');
  const pic = thread?.pic ?? CHARACTER_AVATAR[thread?.kind ?? id];
  const kind = thread?.kind ?? (id === 'kimorin' || id === 'mikie' || id === 'misako' ? id : 'dachi');
  // M-R399: between members the bubbles are glowing glass, the line in each one's persona colour (from their picture)
  const glassThem = usePersonaColor(kind === 'dachi' ? (pic ?? thread?.talk?.stand) : null, `them:${id}`);
  const glassMe = usePersonaColor(kind === 'dachi' ? (me?.lookIcon ?? selfLook(me)?.stand) : null, `me:${me?.id ?? ''}`);
  const glass = kind === 'dachi' && !isGroup;
  // the people: the dachi (their own look, or a character's story art), a character speaking in their thread, you
  // client 2026-12-08: a group — everyone else in it stands on the stage (the speaker is spotlighted), you at the right
  const others = (group?.members ?? []).filter((m) => !m.me);
  const memberIds = new Set(others.map((m) => m.id));
  // client 2026-12-09: opening a group for the first time here, or after a while — everyone there says 「やぁ」 in turn
  // (decided once, as the lines arrive, so the unread lines wait for it; lib/talk/greet.ts)
  const greetRef = useRef<{ key: string; people: { id: string; spec: MiniVoiceSpec }[] } | null | undefined>(undefined);
  if (greetRef.current === undefined && isGroup && group && msgs !== null && !day) {
    const ppl = shouldGreet(lastOpened(group.id), Date.now()) ? greetPeople(group.members, msgs) : [];
    greetRef.current = ppl.length ? { key: `${group.id}:${Date.now()}`, people: ppl } : null;
  }
  useEffect(() => {
    if (isGroup && group && msgs !== null && !day) markOpened(group.id);
  }, [isGroup, group?.id, msgs === null, day]);
  /** who said a group line: a member by their id, a story character by its name */
  const groupWho = (m: DachiMessageView) => (m.senderId && memberIds.has(m.senderId) ? m.senderId : m.character && memberIds.has(m.character) ? m.character : null);
  // client 2026-12-09: you are always seen from behind in the front (your own back, else the talk cast's)
  const myBack = me?.lookBack ?? viewsOf('talk-user')?.back ?? '/talk/user/back.webp';
  // client 2026-12-12: a big group shows who talked last (lib/talk/groupLayout.ts) — the others in that order, newest first
  const lastSaid = new Map<string, number>();
  (msgs ?? []).forEach((m, i) => {
    const who = groupWho(m);
    if (who) lastSaid.set(who, i);
  });
  const byTalk = [...others].sort((a, b) => (lastSaid.get(b.id) ?? -1) - (lastSaid.get(a.id) ?? -1));
  const people: TalkPerson[] = isGroup ? [
    // client 2026-12-09: the story characters in the group stand in their story art, in their own colour
    ...byTalk.map((m) => (m.character ? { id: m.id, name: charName(m.character), look: characterLook(m.character), color: colorOf(m.character, 3), avatar: CHARACTER_AVATAR[m.character] } : { id: m.id, name: m.name, look: dachiLookOr(m.talk, m.id, toneOf(m.id).line), color: DACHI_COLOR, avatar: m.pic ?? undefined })),
    { id: 'me', name: me?.displayName ?? '', look: selfLook(me) ?? castLook('user'), color: SELF_COLOR, tone: selfTone(me), self: true, avatar: me?.lookIcon, views: { back: myBack } },
  ] : [
    // client 2026-12-09: a story character stands in their own story art first (a thread's stored look may be the
    // talk cast's stand-in — the demo gave MIKIE⭐︎DRILL the dachi stand-in)
    { id: 'them', name, look: (kind !== 'dachi' ? characterLook(kind) : null) ?? (kind === 'dachi' ? dachiLookOr(thread?.talk ?? (pic ? { of: pic, stand: pic } : null), name, toneOf(name).line) : thread?.talk ?? characterLook(kind) ?? (pic ? { of: pic, stand: pic } : null)), color: DACHI_COLOR, avatar: kind === 'dachi' ? pic : undefined, ...(glass ? { glass: glassThem } : {}) },
    ...[...new Set((msgs ?? []).filter((m) => m.character && m.character !== kind).map((m) => m.character!))].map((c) => ({ id: c, name: charName(c), look: characterLook(c), color: colorOf(c, 3) })),
    // client 2026-11-24: you stand beside them, side by side, as in the story (no look yet: the talk cast's stand-in)
    { id: 'me', name: me?.displayName ?? '', look: selfLook(me) ?? castLook('user'), color: SELF_COLOR, tone: selfTone(me), self: true, avatar: me?.lookIcon, ...(glass ? { glass: glassMe } : {}), views: { back: myBack } },
  ];
  // client 2026-12-13: whose poses the chat style needs (a member by their user id, the story cast by their character)
  const poseWho: PoseWho[] = isGroup
    ? [...byTalk.map((m) => (m.character ? { pid: m.id, cast: m.character } : { pid: m.id, user: m.id })), { pid: 'me', user: me?.id ?? null }]
    : [{ pid: 'them', ...(kind === 'dachi' ? { user: thread?.id ?? id } : { cast: kind }) }, ...people.filter((p) => p.id !== 'them' && p.id !== 'me').map((p) => ({ pid: p.id, cast: p.id })), { pid: 'me', user: me?.id ?? null }];
  const styles = useChatPoses(day ? 'anime' : ownStyle, poseWho);
  // the viewer's own lines follow their choice at once (the server's answer may be a moment behind)
  const styleOf: Record<string, 'divine' | 'manga'> = day ? {} : Object.fromEntries(Object.entries({ ...styles.styleOf, me: ownStyle }).filter((e): e is [string, 'divine' | 'manga'] => e[1] === 'divine' || e[1] === 'manga'));
  // client 2026-12-13: who speaks in 筆 (the viewer's own lines follow their choice at once); the brush-touch backgrounds
  // follow the VIEWER's own style (a steady room, not one flipping with every speaker)
  const brushOf: Record<string, true> = day ? {} : { ...Object.fromEntries(Object.keys(styles.brushOf).filter((k) => k !== 'me').map((k) => [k, true as const])), ...(ownStyle === 'brush' || ownStyle === 'live' ? { me: true as const } : {}) };
  // client 2026-12-14: who speaks in ライブ (design/spec/chat-v2.md) — 筆's words with their own figure moving; the figure
  // itself (TalkScene liveRig) needs the member's rig (look.rig): without one they stand in their look
  const liveOf: Record<string, true> = day ? {} : { ...Object.fromEntries(Object.keys(styles.liveOf).filter((k) => k !== 'me').map((k) => [k, true as const])), ...(ownStyle === 'live' ? { me: true as const } : {}) };
  // their rigs (look.rig — the member-look pipeline fills it; testers' 〔見本の姿〕 gives synthetic ones): the rest stand in their look
  const liveSample = useMemo(() => liveSampleOn(), []);
  const liveRigKey = people.map((p) => `${p.id}:${liveOf[p.id] ? 1 : 0}:${p.look?.rig?.face ?? ''}:${p.look?.rig?.robe ?? ''}:${p.look?.rig?.ears ?? ''}`).join('|');
  const liveRig = useMemo(() => liveRigsOf(people, liveOf, liveSample, (pid) => poseWho.some((w) => w.pid === pid && !!w.cast)), [liveRigKey, liveSample]); // eslint-disable-line react-hooks/exhaustive-deps
  // the cut-in of someone in ライブ: their moving figure as it is at that moment (taken once per cut-in)
  const liveCutFace = useMemo(() => (styleCut && liveOf[styleCut] && chatFx.shot ? liveSnapshot(styleCut) : null), [chatFx.shot?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const stylePoses = styles.poses;
  // R12: what was sent floats as relics — a 📎 file, a work, the portal of each URL in the words (the words stay in the
  // bubble); relics sent together by the same one float as one cluster (one item: the unread line counts in items)
  const fxMsgOf = (m: DachiMessageView): FxMessage => ({
    text: m.text ?? '',
    kind: m.kind === 'work' ? 'work' : m.kind === 'file' ? 'file' : m.kind === 'voice' ? 'voice' : 'text',
    seconds: m.seconds ?? null,
    fromMe: m.fromMe,
    stage: m.stage ?? null,
  });
  const fxWho = (m: DachiMessageView) => {
    const themP = (isGroup ? people.find((p) => p.id === (m.senderId ?? m.character)) : null) ?? people[0];
    const meP = people[people.length - 1];
    const sp = m.fromMe ? meP : themP;
    return {
      who: { name: sp.name, face: (m.fromMe ? me?.lookIcon : isGroup ? sp.avatar : pic) ?? null, stand: sp.look?.stand ?? null },
      listener: m.fromMe ? { back: null, stand: themP.look?.stand ?? null, me: false } : { back: me?.lookBack ?? viewsOf('talk-user')?.back ?? null, stand: null, me: true },
    };
  };
  const replayStage = (m: DachiMessageView) => {
    const { who, listener } = fxWho(m);
    const plan = chatFx.replay(fxMsgOf(m), who, listener);
    setFxOf((o) => ({ ...o, [dispId(m)]: { ...(plan.textFx ? { fx: plan.textFx } : {}), ...(plan.gag ? { gag: plan.gag } : {}) } }));
  };
  // a new line (sent or received, never the history): what the viewer's dials allow plays once
  useEffect(() => {
    if (!msgs || day) return;
    if (!fxSeen.current) {
      fxSeen.current = new Set(msgs.map((m) => m.id));
      return;
    }
    const fresh = msgs.filter((m) => !fxSeen.current!.has(m.id));
    if (!fresh.length) return;
    const add: Record<string, { fx?: ChatTextFx; gag?: GagFx; badge?: boolean; special?: boolean }> = {};
    for (const m of fresh) {
      fxSeen.current.add(m.id);
      const { who, listener } = fxWho(m);
      const plan = chatFx.play(fxMsgOf(m), who, listener);
      // the escalation ladder: L3 rides the cut-in (the strongest version), L2 a strong feeling or a trigger word on the
      // stage, L1 a small reaction (lib/talk/beatRecipe.ts)
      if (m.text) {
        const sayer = m.fromMe ? 'me' : isGroup ? (groupWho(m) ?? others[0]?.id) : 'them';
        const ladder = plan.cutIn ? 'L3' : strongOf(m.text, moodOf(m.text)) ? 'L2' : 'L1';
        if (sayer) beat.fire({ text: m.text, who: sayer, level: chatFx.settings, ladder });
      }
      if (plan.cutIn) {
        const cw = m.fromMe ? 'me' : isGroup ? (groupWho(m) ?? others[0]?.id ?? 'them') : m.character && m.character !== kind ? m.character : 'them';
        setStyleCut(cw);
        if (liveOf[cw] && !styleOf[cw] && !goldUsed.current) (goldUsed.current = true), setLiveGold(true);
      }
      if (plan.textFx || plan.gag || plan.badge || plan.cutIn) add[dispId(m)] = { ...(plan.textFx ? { fx: plan.textFx } : {}), ...(plan.gag ? { gag: plan.gag } : {}), ...(plan.badge ? { badge: true } : {}), ...(plan.cutIn ? { special: true } : {}) };
    }
    if (Object.keys(add).length) setFxOf((o) => ({ ...o, ...add }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msgs]);
  useEffect(() => {
    fxSeen.current = null;
    setFxOf({});
    goldUsed.current = false;
    setLiveGold(false);
  }, [id]);
  const list = msgs ?? [];
  const parts = list.map((m) => {
    const who = m.fromMe ? 'me' : isGroup ? (groupWho(m) ?? others[0]?.id ?? 'them') : m.character && m.character !== kind ? m.character : 'them';
    const links = m.kind === 'text' && m.text ? wordsAndLinks(m.text) : { words: m.text ?? '', urls: [] };
    const relics: React.ReactNode[] =
      m.kind === 'file' && m.file
        ? [<ClipRelic key={m.id} file={m.file} />]
        : m.kind === 'work' && m.work
          ? [<WorkRelic key={m.id} id={m.id} card={m.work} mine={m.fromMe} full={<WorkCardView card={m.work} big mine={m.fromMe} />} />]
          : links.urls.map((u, k) => <PortalRelic key={`${m.id}-${k}`} id={`${m.id}-${k}`} url={u} />);
    const label = m.kind === 'file' && m.file ? `📎 ${m.file.name}` : m.kind === 'work' && m.work ? `✦ ${m.work.title || WORK_WORD[m.work.kind]}` : links.urls.length ? `🔗 ${linkDomain(links.urls[0])}` : undefined;
    const words = m.kind === 'work' || m.kind === 'file' ? '' : m.kind === 'text' ? links.words : (m.text ?? '');
    return { m, who, relics, label, words, relicOnly: relics.length > 0 && !words && m.kind !== 'voice' };
  });
  const groups = groupRelics(parts.map((p) => ({ who: p.who, at: Date.parse(p.m.createdAt) || 0, relicOnly: p.relicOnly })));
  const itemAt = itemIndexOf(groups);
  // M-R239: the first line not heard yet (opening plays from the one before it)
  // a group: many unheard lines play in the order they came, the newest few only (shared groupPlayOrder)
  const firstUnread = isGroup ? list.findIndex((m) => m.id === groupPlayOrder(list)[0]) : list.findIndex((m) => !m.fromMe && m.read === false);
  const unreadFrom = firstUnread >= 0 ? itemAt[firstUnread] : null;
  // client 2026-12-10: the camera is the speaker push (TalkScene's pushCam, lib/talk/speakerPush.ts) — it replaced the
  // per-line shots of lib/talk/chatCamera.ts (2026-12-08) in the ダチ talks
  // client 2026-12-09: the 演出ディレクター — each line one cut (camera move, typeface and physics, sky, sound, the others' acting)
  const cuts = day
    ? new Map()
    : planTalk(
        groups.map((g) => {
          const { m, who, words } = parts[g[0]];
          return { id: m.id, who, text: words, beats: m.faces, at: Date.parse(m.createdAt) || 0, side: m.fromMe ? (1 as const) : (-1 as const), level: chatFx.settings.show, gag: chatFx.settings.gag !== 'calm', reduced, group: isGroup, self: m.fromMe };
        }),
        (lid) => seeded(hashOf(lid)),
      );
  const typeLevel = day ? undefined : chatFx.settings.show === 'strong' ? ('manga' as const) : chatFx.settings.show === 'normal' ? ('mild' as const) : undefined;
  const items: TalkItem[] = groups.map((g) => {
    const { m, who, words, label } = parts[g[0]];
    const relics = g.flatMap((i) => parts[i].relics);
    return {
      id: dispId(m),
      who,
      text: words,
      // M-R238: from the words (a character's line), else the sender's own face with it, else the rules
      face: m.faces ? undefined : (m.face ?? undefined),
      faces: m.faces,
      // a voice bubble plays for both sides, the sender too (lib/dachi/voiceSend.ts). client 2026-12-09: a line with words
      // at 演出つよめ plays its voice by itself in time with the lyric words — no ▶ / waveform for a character's line
      ...voicePartOf(m),
      // client 2026-12-09: spoken words sound in the sender's mini voice, made on this phone (this viewer's 演出)
      ...(m.bank ? { bank: m.bank } : m.mini ? { mini: { spec: m.mini, dial: chatFx.settings.show } } : {}),
      // client 2026-12-09: 演出つよめ — words only (no voice file, no relic): no bubble, they land like lyrics
      // client 2026-12-13 (吹き出しはなし、文字は大きく): every level lands the words big without a bubble — the 演出 dial
      // only sets how much moves (the gags at つよめ; reduced motion keeps the type still: ChatLyric's own CSS)
      ...(!day && words && (m.kind !== 'voice' || !!m.character || !m.fromMe) && !relics.length ? { lyric: true, lyricGag: chatFx.settings.show === 'strong' && !reduced && chatFx.settings.gag !== 'calm' } : {}),
      // client 2026-12-13: 神々しい / バトル漫画 — every line with words stands framed around its speaker, at its level (3 = the cut-in's special move)
      ...(styleOf[who] && words && !relics.length ? { lyric: true, lyricGag: chatFx.settings.gag !== 'calm', styleLevel: fxOf[dispId(m)]?.special ? (3 as const) : lineLevel(words, cuts.get(m.id)) } : {}),
      // client 2026-12-14: ライブ — the line's level picks the moving figure's pose (2 a big reaction, 3 the 決め / 神々しい moment)
      ...(liveOf[who] && !styleOf[who] && words && !relics.length ? { styleLevel: fxOf[dispId(m)]?.special ? (3 as const) : lineLevel(words, cuts.get(m.id)) } : {}),
      mark: { kind: 'dachi_message' as const, id: m.id },
      ...(cuts.get(m.id) ? { cut: cuts.get(m.id) } : {}),
      // client 2026-12-08: 演出 typography and the mood's bubble shape (つよめ manga, ふつう milder, ひかえめ none)
      ...(typeLevel && words ? { type: typeLevel, ...(moodShape(moodOf(words), typeLevel) ? { moodShape: moodShape(moodOf(words), typeLevel)! } : {}) } : {}),
      ...(fxOf[dispId(m)]?.fx ? { fx: fxOf[dispId(m)].fx } : {}),
      ...(fxOf[dispId(m)]?.gag ? { gag: fxOf[dispId(m)].gag } : {}),
      // 「見せ場」 above this viewer's setting: a small ✨ to watch it whole (their choice)
      ...(fxOf[dispId(m)]?.badge
        ? {
            extra: (
              <button onClick={() => replayStage(m)} className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-amber-200/40 bg-amber-100/10 px-2.5 text-[12px] font-bold text-amber-100" data-testid="stage-badge">
                ✨ 演出つき・タップで再生
              </button>
            ),
          }
        : {}),
      ...(relics.length ? { relics, relicLabel: g.length > 1 ? `${label}ほか${g.length - 1}つ` : label, relicFan: g.every((i) => parts[i].m.file?.kind === 'photo') } : {}),
    };
  });

  // client 2026-12-09: つよめ is the default — after the first few strong moments (a new lyric line or effect), once,
  // {bati}'s note that it can be quieter (components/dachi/BatiHint.tsx)
  const strongSeen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (day || !msgs) return;
    const strong = chatFx.settings.show === 'strong' || chatFx.settings.gag === 'strong';
    const ids = items.filter((i) => i.lyric || i.fx || i.gag).map((i) => i.id);
    if (!strongSeen.current) return void (strongSeen.current = new Set(ids));
    for (const i of ids) {
      if (strongSeen.current.has(i)) continue;
      strongSeen.current.add(i);
      if (strong && countStrongMoment()) setQuietHint(true);
    }
  });
  // client 2026-12-10 (バティはチャットでも): what {bati} can do in this talk beyond the dials — send words / a translation /
  // a work / a reaction, the BGM (this phone), the keyboard, another talk
  const bgmNow = useChatBgmNow();
  useEffect(() => () => stopChatBgm(), []);
  const lastText = (mine: boolean) => [...(msgs ?? [])].reverse().find((m) => m.fromMe === mine && m.kind === 'text' && m.text?.trim())?.text ?? undefined;
  const pickWorks = async (q: { work?: ChatWorkKind; query?: string }) => {
    if (!me) return;
    setWorks([]);
    const all = await loadBluenaWorks(me.id).catch(() => [] as BluenaWork[]);
    const byKind = q.work ? all.filter((w) => WORK_MATCH[q.work!].includes(w.card.kind)) : all;
    const byName = q.query ? byKind.filter((w) => titleKey(w.card.title || w.card.text).includes(titleKey(q.query!))) : byKind;
    if (byName.length) return setWorks(byName);
    if (byKind.length) return setWorks(byKind);
    // none of yours: the works kept in Bluena
    setWorks(null);
    void openKept();
  };
  const playBgm = async (on: boolean, o: { mood?: BgmMood; query?: string; recent?: boolean }) => {
    if (!on) return stopChatBgm();
    // a song by its title, or the one just sent here: this talk's songs first, then your own
    if (o.recent || o.query) {
      const songs = [...(msgs ?? [])].reverse().filter((m) => m.work?.kind === 'song' && m.work.url);
      const hit = o.query ? songs.find((m) => titleKey(m.work!.title).includes(titleKey(o.query!))) : songs[0];
      if (hit?.work?.url) return playChatBgm(hit.work.url, { title: hit.work.title || '曲', maker: hit.fromMe ? (me?.displayName ?? '') : (hit.work.by ?? name) });
      if (o.query && me) {
        const mine = (await loadBluenaWorks(me.id).catch(() => [] as BluenaWork[])).find((w) => w.card.kind === 'song' && w.card.url && titleKey(w.card.title).includes(titleKey(o.query!)));
        if (mine?.card.url) return playChatBgm(mine.card.url, { title: mine.card.title, maker: me.displayName ?? '' });
      }
      // not found: Bati says so (no loop in its place) and offers the BGM or your songs
      return batiSays({
        say: o.query ? `「${o.query}」は見つからなかった…。かわりにBGMを流す？` : 'この会話で送った曲が見つからなかった…。かわりにBGMを流す？',
        choices: [
          { label: 'BGMを流す', act: { kind: 'show', cmd: { do: 'bgm', on: true, mood: o.mood ?? 'chill' } } },
          { label: '自分の曲を見る', act: { kind: 'show', cmd: { do: 'send_work', work: 'song' } } },
        ],
      });
    }
    const mood = o.mood ?? 'chill';
    playChatBgm(bgmLoopUrl(mood), { title: `BGM（${BGM_MOOD_JA[mood]}）`, maker: 'OBOLO ORDER' });
  };
  // {bati} knows who is here: 「この人の島に行きたい」 (the dachi you talk with), the group's members by name
  useEffect(() => {
    if (day) return;
    const ppl = isGroup ? (group?.members ?? []).filter((m) => !m.me && !m.character).map((m) => ({ id: m.id, name: m.name, rel: 'dachi' as const })) : person && thread ? [{ id: thread.id, name: thread.name, rel: 'dachi' as const }] : [];
    setAssistScreen({ planet: 'moon', viewing: !isGroup && person && thread ? thread.id : null, spot: { kind: 'home' }, people: ppl, nowPlaying: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, isGroup, thread?.id, group?.id, group?.members.length]);

  // client 2026-12-08 (バティにたのむ): {bati} knows this talk — its chips and its words act here (lib/bati/showBati)
  useShowBati(
    day
      ? null
      : {
          planet: 'moon',
          mode: 'dachi',
          label: name ? `${name}との会話` : 'ダチとの会話',
          kind: 'chat',
          batiLift: 96,
          // client 2026-12-10 (キーボードとバティ): {bati} stands in the composer's dock, beside the small keyboard
          dock: batiDock,
          // the BGM playing here (「今の曲なに？」)
          now: bgmNow,
          chat: {
            said: () => ({ mine: lastText(true), theirs: lastText(false) }),
            send: (t) => void sendText(t.slice(0, DACHI_TEXT_MAX)),
            react,
            works: (q) => void pickWorks(q),
            bgm: (on, o) => void playBgm(on, o),
            keyboard: () => setTyping(true),
            openChat: onOpenThread ? (p) => (onOpenThread(p.id), true) : undefined,
            profile: person && thread ? () => setMenu(true) : undefined,
            group: isGroup,
            members: isGroup && group ? () => setGroupSheet('home') : undefined,
            invite: isGroup && group ? () => setGroupSheet('invite') : undefined,
            bluena: onDevice ?? (() => void openWorks()),
            fx: () => chatFx.settings,
            voice: () => setSettingsOpen(true),
          },
        },
  );
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {!day && !typing && (
        <div className="absolute right-2.5 z-[40]" style={{ bottom: 172 }}>
          <ReactionBar onReact={react} vertical />
        </div>
      )}
      {/* M-R232: the same side-by-side talk — you at the right, the dachi in the look they made at the left */}
      <TalkScene
        key={id}
        people={people}
        styleOf={styleOf}
        brushOf={brushOf}
        brushRoom={!day && (ownStyle === 'brush' || ownStyle === 'live')}
        liveOf={liveOf}
        liveRig={liveRig}
        stylePoses={stylePoses}
        items={items}
        thinking={waiting ? (waitWho ?? 'them') : null}
        greet={greetRef.current ?? null}
        // client 2026-12-09: the one speaking zooms in, the others step aside; the figures lit like the Moon
        zoomSpeaker={!day}
        // client 2026-12-10: the camera snaps in on the one speaking, big, and pulls back when they finish (this viewer's 演出)
        pushCam={day ? undefined : chatFx.settings.show}
        moonLight
        // client 2026-12-09: the quick reactions bloom over the stage; the Moon's soft ambience under the talk
        reactions={day ? undefined : reactions.map((r) => ({ ...r, who: r.who === me?.id ? 'me' : isGroup ? r.who : 'them' }))}
        stageAmbience={!day}
        // client 2026-12-09: the big moon mic (with its ring and its line under it) is taller than the old composer — the
        // stage stands above it instead of behind it
        dock={day || typing ? undefined : 150}
        place={stagePlace ? PLACE_BG[stagePlace] : undefined}
        // client 2026-12-09 (iPad): over your shoulder in every ダチ talk and group — your back big in the front, the
        // others standing ON the Moon's ground (the picture's floor slides under their feet on any screen shape)
        framing={day ? undefined : 'ots'}
        otsAt={0.46}
        placeAspect={stagePlace ? PLACE_ASPECT[stagePlace] : undefined}
        placeWide={stagePlace ? PLACE_WIDE[stagePlace] : undefined}
        placeFloor={stagePlace ? PLACE_FLOOR[stagePlace] : undefined}
        // client 2026-12-10: the Moon alive — twinkling stars, a rare shooting star, the gold circle breathing (still for 演出ひかえめ)
        placeFx={stagePlace === 'moonChat' || stagePlace === 'moonPlaza' ? (m) => <MoonSkyFx at={m.at} scale={m.scale} kind={stagePlace} still={reduced || chatFx.settings.show === 'calm'} /> : undefined}
        fixedSelfFace={me?.story?.[TALK_FIXED_FACE_KEY] === '1'}
        top={0}
        // the prototype's top bar: the conversations, the name (and the day of a past talk), ⋯ / mute / Bluena
        bar={{
          title: day ? `${name}・${day.slice(5).replace('-', '/')}` : name,
          onList,
          onBack,
          below: banner,
          // client 2026-12-08 (バティにたのむ): no buttons of the talk's own at the right — the dials, the sound and the
          // rest go through {bati}; a tap on the name opens their profile (ブロック / 通報 under it)
          onTitle: person ? () => setMenu(true) : isGroup && group ? () => setGroupSheet('home') : undefined,
        }}
        group={isGroup && group ? { name: group.name, count: group.members.length } : undefined}
        noMute
        onCrowd={isGroup && group ? () => setGroupSheet('home') : undefined}
        behind={<BeatBackdrop beat={beat.now} styled={!!beat.now && !!styleOf[beat.now.who]} brush={!day && (ownStyle === 'brush' || ownStyle === 'live')} />}
        keyboard={typing && keyboard}
        log
        onReachTop={day ? undefined : () => void loadOlder()}
        loading={msgs === null}
        unreadFrom={day ? null : unreadFrom}
        onRing={(it, at) => it.mark && ring.open(it.mark.kind, it.mark.id, at)}
        composer={
          day ? undefined : <div>
            {err && <p className="mb-1 text-center text-xs text-rose-300">{err}</p>}
            {note && !err && (
              <p className="mb-1 text-center text-xs text-[#b9bde6] [text-shadow:0_1px_4px_#000]" role="status" data-testid="cute-voice-note">
                {note}
              </p>
            )}
            {msgs === null && <p className="mb-1 text-center text-xs text-white/40">…</p>}
            {/* M-R360 〔Bluenaから送る〕: client 2026-12-08 — no separate pill any more; the works kept from the planets are
                inside Bluena (its 〔惑星でキープした作品〕 asks this talk for them, the 'obolo:dachi-kept' event) */}
            {(() => {
              // client 2026-12-08: two clear buttons at the composer's left, ≥ 44 px — Bluena (your works + the planets'
              // ★: pick one to hand over) and the 月のスマホ (photos / films / sounds / the camera, Bluena's 📎 sheet)
              const left = (
                <span className="flex items-center gap-1.5" data-testid="composer-pair">
                  {onDevice ? (
                    <span className="[&>button]:h-11 [&>button]:w-11 [&>button]:border-[rgba(240,215,150,.35)]">
                      <DeviceButton onClick={onDevice} />
                    </span>
                  ) : (
                    <button type="button" onClick={() => void openWorks()} aria-label="ブルーナから作品を送る" className="grid h-11 w-11 place-items-center rounded-full border border-[rgba(240,215,150,.35)] bg-[rgba(16,22,64,.46)] backdrop-blur-[10px]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={BLUENA_ORB.closed} alt="" className="h-9 w-9 object-contain" />
                    </button>
                  )}
                  <BluenaClip mode="dachi" phone />
                </span>
              );
              if (typing)
                return <TalkComposer key={bar} micPath="dachi" startTyping lead={left} stages={{ left: stagesLeft(), onSend: (t, st) => { useStage(); void sendText(t, st); setBar((n) => n + 1); } }} placeholder={`${name}に送る`} maxLength={DACHI_TEXT_MAX} onVoice={() => setTyping(false)} onState={(st) => { setKeyboard(st.keyboard); if (leaveTyping.current(st)) setTyping(false); }} onSend={(t) => { void sendText(t); setBar((n) => n + 1); }} />;
              return (me?.mediaOk || !DACHI_VOICE_SENDS_RECORDING) && !wordsOnly ? (
                <TapVoice
                  onSend={sendVoice}
                  onSpoken={DACHI_VOICE_SENDS_RECORDING ? undefined : sendSpoken}
                  disabled={!!err && msgs?.length === 0}
                  left={left}
                  right={<ChatDock onKeys={() => setTyping(true)} batiRef={setBatiDock} />}
                />
              ) : (
                <>
                  {cute?.on && (
                    <div className="mb-1.5 flex justify-center">
                      <button
                        type="button"
                        onClick={toggleCute}
                        aria-pressed={cuteOn}
                        aria-label={cuteOn ? CUTE_VOICE_WORDS.toggleOn : CUTE_VOICE_WORDS.toggleOff}
                        data-testid="cute-voice-toggle"
                        className={`rounded-full border px-3 py-1 text-[11.5px] font-bold transition active:scale-95 ${cuteOn ? 'border-[#dfe6ff] bg-[#dfe6ff] text-[#070b24]' : 'border-[rgba(210,220,255,.3)] bg-[rgba(16,22,64,.46)] text-[#dfe6ff]'}`}
                      >
                        <span aria-hidden>{cuteOn ? '✓ ' : ''}🔊 </span>
                        {CUTE_VOICE_WORDS.toggle}
                      </button>
                    </div>
                  )}
                  <TalkComposer key={`w${bar}`} micPath="dachi" placeholder={`${name}に送る`} maxLength={DACHI_TEXT_MAX} side={left} cost={cuteOn ? cuteCost : undefined} onState={(st) => setKeyboard(st.keyboard)} onSend={(t) => { void sendText(t); setBar((n) => n + 1); }} />
                </>
              );
            })()}
          </div>
        }
      />

      {ring.node}
      {/* client 2026-12-08: {bati} in the corner of the talk — anything you want done here, ask {bati} */}
      {!day && <MoonBatiButton />}
      {!day && <BatiHint />}
      {quietHint && <FxQuietHint onOpen={() => setSettingsOpen(true)} onDone={endQuietHint} />}
      {settingsOpen && <ChatSettingsSheet chat={id} settings={chatFx.settings} onClose={() => setSettingsOpen(false)} />}
      <BeatLayer beat={beat.now} onDone={beat.clear} />
      <ChatFxLayer
        shot={chatFx.shot}
        onDone={() => (setLiveGold(false), chatFx.clear())}
        special={liveGold}
        face={liveCutFace}
        styled={styleCut && styleOf[styleCut] ? { style: styleOf[styleCut], pose: stylePoses[styleCut]?.[3] ?? people.find((p) => p.id === styleCut)?.look?.stand ?? null, hue: hueOfColour(people.find((p) => p.id === styleCut)?.color) } : null}
      />
      {handSend && <HandOverSend title={handSend} onDone={() => setHandSend(null)} />}
      {handRecv?.work && (
        <HandOverReceive
          from={name}
          title={handRecv.work.title || WORK_WORD[handRecv.work.kind]}
          onClose={() => setHandRecv(null)}
          // Bluena keeps your works and your ★: putting it away stars it
          onKeep={() => void setMark('dachi_message', handRecv.id, { stars: Math.max(1, markOf('dachi_message', handRecv.id).stars) })}
        >
          <WorkCardView card={handRecv.work} big />
        </HandOverReceive>
      )}
      {works && <WorkPicker works={works} onPick={(c) => void sendWork(c)} onClose={() => setWorks(null)} />}
      {kept && <KeptPicker rows={kept} onPick={(r) => void sendKept(r)} onClose={() => setKept(null)} />}
      {groupSheet && group && (
        <GroupSheet
          group={group}
          friends={friends}
          start={groupSheet}
          onClose={() => setGroupSheet(null)}
          onChanged={(g) => onGroup?.(g)}
          onLeft={() => {
            setGroupSheet(null);
            onGroup?.(null);
          }}
          onBlocked={() => {
            setGroupSheet(null);
            void load();
            onGone?.(id);
          }}
        />
      )}
      {menu && thread && (
        <SafetyMenu
          who={thread}
          onClose={() => setMenu(false)}
          onBlocked={() => {
            setMenu(false);
            onGone?.(id);
          }}
        />
      )}
    </div>
  );
}

function Face({ src, name }: { src?: string | null; name: string }) {
  return (
    <span className="block h-9 w-9 shrink-0 overflow-hidden rounded-full p-[1.5px]" style={{ background: 'linear-gradient(140deg, #fff1c4, #c9923a 55%, #6b4a1c)' }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full rounded-full bg-[#120c1c] object-cover object-top" />
      ) : (
        <span className="flex h-full w-full items-center justify-center rounded-full bg-[radial-gradient(circle_at_50%_35%,#3b2c52,#120c1c)] text-[13px] text-amber-100/80">{name.slice(0, 1)}</span>
      )}
    </span>
  );
}

function VoicePlay({ url, seconds, light }: { url: string | null; seconds: number | null; light?: boolean }) {
  const [on, setOn] = useState(false);
  const clip = useRef<Clip | null>(null);
  useEffect(() => () => clip.current?.stop(), []);
  // M-R239: through Web Audio (quiet with the silent switch on); idb: recordings are read by the player
  const toggle = async () => {
    if (!url) return;
    if (on) {
      clip.current?.stop();
      return setOn(false);
    }
    const c = await playClip(url);
    if (!c) return;
    clip.current = c;
    setOn(true);
    void c.done.then(() => setOn(false));
  };
  return (
    <button onClick={() => void toggle()} disabled={!url} className="flex w-full items-center gap-2 py-0.5 text-left" aria-label={on ? '止める' : '聞く'}>
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm ${light ? 'bg-[#2b1b06]/15' : 'bg-white/15'}`}>{on ? '❚❚' : '▶'}</span>
      <Wave active={on} light={light} />
      {seconds != null && <span className={`shrink-0 text-xs ${light ? 'text-[#2b1b06]/70' : 'text-amber-100/70'}`}>{Math.max(1, Math.round(seconds))}秒</span>}
    </button>
  );
}

const loadGame = (id: string) => getApi().game(id);
const loadBook = (id: string) => getApi().book(id);

/** a Bluena work sent as a card */
function WorkCardView({ card, mine, big }: { card: DachiWorkCardView; mine?: boolean; big?: boolean }) {
  const sound = card.kind === 'song' || card.kind === 'kororin' || card.kind === 'radio';
  const film = card.kind === 'mv' || card.kind === 'video';
  return (
    <div className={`${big ? 'w-full' : 'w-full max-w-[220px]'} overflow-hidden rounded-2xl border border-amber-200/30 bg-[rgba(16,11,26,0.78)] ${mine ? 'rounded-tr-[5px]' : 'rounded-tl-[5px]'}`}>
      {card.posterUrl || (!sound && !film && card.url) ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={card.posterUrl ?? card.url} alt="" className="aspect-square w-full object-cover" />
      ) : null}
      <div className="space-y-1 p-2.5">
        <p className="text-[10.5px] tracking-[0.2em] text-amber-200/80">✦ {WORK_WORD[card.kind]}</p>
        {(card.title || card.text) && <p className="line-clamp-3 text-[13.5px] leading-snug text-amber-50">{card.title || card.text}</p>}
        {card.by && <p className="text-[11px] text-amber-100/70">{BLUENA_SEND_WORDS.by(card.by)}</p>}
        {sound && card.url && <VoicePlay url={card.url} seconds={null} />}
        {film && card.url && (
          <a href={card.url} target="_blank" rel="noreferrer" className="inline-block rounded-full border border-amber-200/40 px-3 py-1 text-xs text-amber-50">
            ▶ 見る
          </a>
        )}
        {/* client 2026-11-25: a book is read, a game played (in the same sandbox) — opened big */}
        {big && card.kind === 'game' && card.refId && <GameById id={card.refId} own={!!mine} load={loadGame} />}
        {big && card.kind === 'book' && card.refId && <BookById id={card.refId} load={loadBook} />}
        {!big && (card.kind === 'game' || card.kind === 'book') && card.refId && <p className="text-[11px] text-amber-100/70">{card.kind === 'game' ? '押して、遊ぶ' : '押して、読む'}</p>}
      </div>
    </div>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 z-30 flex items-end bg-black/50" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="pb-safe max-h-[70%] w-full overflow-y-auto rounded-t-3xl border-t border-amber-200/20 bg-[#0e0a1a]/95 p-4 backdrop-blur-xl">
        <p className="mb-3 text-center text-[13px] tracking-[0.2em] text-amber-100/80">{title}</p>
        {children}
      </div>
    </div>
  );
}

function WorkPicker({ works, onPick, onClose }: { works: BluenaWork[]; onPick: (c: DachiWorkCard) => void; onClose: () => void }) {
  return (
    <Sheet title="Bluenaの作品を、カードで送る" onClose={onClose}>
      {works.length === 0 ? (
        <p className="py-6 text-center text-xs text-white/45">まだ、送れる作品がありません</p>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {works.map((w) => (
            <button key={w.key} onClick={() => onPick(w.card)} className="overflow-hidden rounded-xl border border-white/10 bg-white/5 text-left">
              {w.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={w.image} alt="" className="aspect-square w-full object-cover" />
              ) : (
                <span className="flex aspect-square w-full items-center justify-center text-2xl text-amber-100/60">♪</span>
              )}
              <p className="truncate px-1.5 py-1 text-[11px] text-white/70">{w.card.title || w.card.text || WORK_WORD[w.card.kind]}</p>
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

/** M-R360 〔Bluenaから送る〕: the works kept in Bluena; one this ダチ may not see is dimmed and cannot be sent */
function KeptPicker({ rows, onPick, onClose }: { rows: KeptRow[]; onPick: (r: KeptRow) => void; onClose: () => void }) {
  return (
    <Sheet title={BLUENA_SEND_WORDS.title} onClose={onClose}>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-xs text-white/45">{BLUENA_SEND_WORDS.empty}</p>
      ) : (
        <div className="grid grid-cols-3 gap-2" data-testid="bluena-send-list">
          {rows.map((r) => {
            const card = r.from === 'member' ? r.row.card : r.card;
            const by = r.from === 'member' ? (r.row.card.by ?? '') : r.by;
            return (
              <button key={r.key} disabled={!r.ok} onClick={() => onPick(r)} aria-disabled={!r.ok} className={`overflow-hidden rounded-xl border border-white/10 bg-white/5 text-left ${r.ok ? '' : 'opacity-40'}`}>
                {r.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.image} alt="" className="aspect-square w-full object-cover" />
                ) : (
                  <span className="flex aspect-square w-full items-center justify-center text-2xl text-amber-100/60">♪</span>
                )}
                <p className="truncate px-1.5 pt-1 text-[11px] text-white/80">{card.title || WORK_WORD[card.kind]}</p>
                <p className="truncate px-1.5 pb-1 text-[10px] text-white/50">{r.ok ? (by ? BLUENA_SEND_WORDS.by(by) : '') : BLUENA_SEND_WORDS.hidden}</p>
              </button>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}

/** the top-right menu: block / report (the existing comms paths: POST /comms/block/:id, POST /comms/report kind 'voice') */
function SafetyMenu({ who, onClose, onBlocked }: { who: DachiThreadView; onClose: () => void; onBlocked: () => void }) {
  const [step, setStep] = useState<'menu' | 'block' | 'report' | 'done'>('menu');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (f: () => Promise<unknown>, next: () => void) => {
    setBusy(true);
    setErr(null);
    try {
      await f();
      next();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const btn = 'w-full rounded-2xl border px-4 py-3 text-[14px] disabled:opacity-40';
  return (
    <Sheet title={who.name} onClose={onClose}>
      <div className="mx-auto max-w-sm space-y-2">
        {step === 'menu' && (
          <>
            <button className={`${btn} border-white/15 text-amber-50`} onClick={() => setStep('report')}>
              通報する
            </button>
            <button className={`${btn} border-rose-300/40 text-rose-200`} onClick={() => setStep('block')}>
              ブロックする
            </button>
          </>
        )}
        {step === 'block' && (
          <>
            <p className="px-1 text-[13px] leading-relaxed text-white/70">ブロックすると、おたがいにダチではなくなり、声のメッセージも届かなくなります。相手には知らされません。</p>
            <button disabled={busy} className={`${btn} border-rose-300/40 bg-rose-400/15 text-rose-100`} onClick={() => void run(() => getApi().blockPerson(who.id, true), onBlocked)}>
              ブロックする
            </button>
          </>
        )}
        {step === 'report' &&
          (
            [
              ['mean', 'いやなことを言われた'],
              ['scary', 'こわい・あぶない'],
              ['other', 'そのほか'],
            ] as const
          ).map(([reason, label]) => (
            <button key={reason} disabled={busy} className={`${btn} border-white/15 text-amber-50`} onClick={() => void run(() => getApi().reportPerson({ userId: who.id, kind: 'voice', reason }), () => setStep('done'))}>
              {label}
            </button>
          ))}
        {step === 'done' && <p className="py-3 text-center text-[13px] text-white/70">とどきました。運営が確認します。ブロックもできます。</p>}
        {step === 'done' && (
          <button className={`${btn} border-rose-300/40 text-rose-200`} onClick={() => setStep('block')}>
            ブロックする
          </button>
        )}
        {err && <p className="text-center text-xs text-rose-300">{err}</p>}
      </div>
    </Sheet>
  );
}
