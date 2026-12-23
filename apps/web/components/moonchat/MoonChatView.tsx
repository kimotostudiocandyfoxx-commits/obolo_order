'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ChatApi, ChatMessage } from '@/lib/core/chat/types';
import { pollDelayMs, sendKeyOf } from '@/lib/core/chat/poll';
import { chatImageOpen, prepareJpeg, uploadChatImage, uploadNoteJa } from '@/lib/core/chat/upload';
import { lightMode } from '@/lib/perf/lightMode';
import { metaOf, renderPlan, type Mark, type RenderPlan } from '@/lib/moonchat/adapter';
import { FRIEND_IDS } from '@/lib/moonchat/faceBoxes';
import { orderedSlots, packUrls, resolveSticker, usablePack, type StickerPack } from '@/lib/moonchat/stickers';
import { Dictation, MAX_RESTARTS_IOS, currentMicEnv, fakeRecognizer, recognizerCtor, speechAvailability, speechStats, type RecognizerCtor } from '@/lib/moonchat/speech';
import { denyAlt, micAdvice, type MicFault } from '@/lib/mic/core';
import { ME, NAMES, OPENING, buildChatWorld, replyTo, type ChatWorld } from '@/lib/moonchat/world';
import { DEFAULT_REVEAL, SPEED_DEFAULT, lineSeconds, type RevealStyle } from '@/lib/moonchat/revealStyle';
import { needsFlip } from '@/lib/moonchat/facing';
import { LONG_PRESS, RETRACT_COLLAPSE_MS, canRetract, nextNoteChange, notePhase, isLongPressMove, lastLiveText, placeholderOf, restoreEntry, retractEntries, retractMessage, withoutMessage } from '@/lib/moonchat/retract';
import { HIST, closedHist, dragScrollTop, inertiaStep, onHistDrag, onHistScroll, onHistWheel, type HistState } from '@/lib/moonchat/history';
import { DUO_PAD, draftTail, pagePlan, pageWindow, plateSlices } from '@/lib/moonchat/pages';
import { CALM_LINE_S, LINE_GAP_S, MESSAGE_GAP_S, charsPerLine, messageEnd, retimeToReveal, splitDisplayLines } from '@/lib/moonchat/reveal';
import { groundLayout, type FigAlign, type Feet } from '@/lib/moonchat/layout';
import { followsNewest, isScrollMove, type Pt } from '@/lib/moonchat/scrollGesture';
import { OWN_MAX, atNewest, displayOrder, newestScrollTop, type Order } from '@/lib/moonchat/timeline';
import { parseMicStyle, MIC_STYLES, MIC_STYLE_JA, type MicStyle } from '@/lib/moonchat/micMode';
import { Composer, composerMetrics, type Layout } from './Composer';
import { FlatFigure } from './FlatFigure';
import { previewForFriend, previewForMe } from '@/lib/memberColor/previewFlag';
import { lookKeyOf, lookPending, type Look } from '@/lib/profile/look';
import { FONT, TYPE_CSS, TypeLine } from './TypeLine';
import { VoiceSheet } from './VoiceSheet';
import { BabbleDebug } from '@/components/moonchat/BabbleDebug';
import { browserBabbleVoice, installBabbleUnlock, readBabbleOn, saveBabbleOn, type BabbleVoice } from '@/lib/moonchat/babbleWire';
import { browserVoiceQueue, readTune, readVoiceOn, saveTune, saveVoiceOn, type VoiceOverrides, type VoiceQueue } from '@/lib/moonchat/voice';
import { UnreadMark } from '@/components/moonmark/UnreadMark';
import { useArtBox } from './opaque';
import { OwnPreview } from './OwnPreview';
import { useSwipeLeave } from '@/components/moon3d/useSwipeLeave';
import { PreviewMachine, bubbleGeom, planPreview, type PreviewPlan } from '@/lib/moonchat/preview';
import { useKeyboardInset } from '@/lib/moonchat/keyboard';
import { readWorkCard, workCardMeta, type CardItem } from '@/lib/moonchat/workCard';
import { BluenaSheet } from './BluenaSheet';
import { AttachBubble, ATTACH_BTN_CSS } from './AttachBubble';
import { MediaViewer } from './MediaViewer';
import { bluenaIsCore, bluenaStore } from '@/lib/bluena/store';
import { DELIVERY_MS, canReport, emptyLib, isSaved, receiverSideUnsent, reportEntry, saveReceived } from '@/lib/moonchat/attachMsg';
import type { CollectionSource } from '@/lib/moon3d/collectionModel';
import { useAttach } from './AttachTray';
import { revokeItem } from '@/lib/moonchat/attachBrowser';
import { REJECT_JA, toCards, type AttachItem } from '@/lib/moonchat/attach';
import { BigBubble } from './BigBubble';
import { backdropCss, FOCUS, DOLLY, IDLE, camCss, duoPoses, overlapFor, poseCss, bubbleBottomY, parseChatLayout, bubbleCx, duoLayout, focusStart, handoverTransform, holdMs, poseTransform, type FocusState } from '@/lib/moonchat/duo';
import { BrushPlate } from './BrushPlate';
import { BtnArt, planeGlyph } from './ButtonArt';
import { shelfHash } from '@/lib/bluena/shelfStyle';
import { HUG_P, textMaxWidth } from '@/lib/moonchat/bubble';
import { CardPreview, WorkCardView, useCardPreview } from './WorkCardView';

/**
 * The Moon's 1-1 expressive chat (lab). An OVERLAY on the plaza: transparent, no bubbles, no plate, no mood backdrop.
 *   - the figure STANDS on a floor line (flat shadow, feet planted); the text is ONE chronological timeline in the upper sky: oldest at the top, newest
 *     at the bottom (auto-scroll; scroll up for the past), your own lines RIGHT (soft lavender, a small marker, at most 70 % wide), the friend's LEFT
 *     (light), pictures aligned the same way; light letters with a dark flat edge; long messages come as short chunks at the voice's pace; the top
 *     edge fades; a small button jumps to the newest
 *   - the speaker's stickers (one closed-mouth picture per feeling, chosen by the SENDER: carried in meta.slot) or, with none, the flat chibi
 *   - sender side: mic first (hold to talk), the sticker arc above it; the keyboard button opens the text input + a sticker strip
 *   - states: empty, unread count, offline bar, failed send with retry, long messages, reduced effects (local setting, OS, light mode)
 *   - hand-over phases from the 3D plaza: approach -> cutover -> idle -> speaking (props phase / onPhase / onReady / autoCutover / enterFrom)
 * Special moves (必殺技) are deferred by the owner: meta.move is reserved and never read.
 */
const INK = '#6b4a2e';
const CREAM = '#fff6de';
const NIGHT = '#1d1633';
export type Phase = 'approach' | 'cutover' | 'idle' | 'speaking';
export const CUTOVER_MS = 700;
const MAX_TEXT = 2000;

export type MoonChatViewProps = {
  world?: ChatWorld;
  friendId: string;
  /** the friend's real core user id (a core world only): the chat opens with THIS person while `friendId` stays the picture that draws them */
  peerId?: string;
  /** the label above the figure (the plaza passes the friend's own display name; omit = the lab name of the chibi) */
  name?: string;
  /** the friend's stickers (the speaker's look); null = the flat chibi */
  stickers?: StickerPack | null;
  /** YOUR stickers (the strip); null = the strip shows your chibi's head for every slot */
  myPack?: StickerPack | null;
  /** 'arc' (default): stickers on an arc above the big mic; 'split': a strip above the mic */
  composer?: Layout;
  /** the composition (prototype): 'solo' = the friend alone (default); 'duo' = a two-shot with a speaker-focus camera (also ?chatlayout=duo) */
  chatLayout?: 'solo' | 'duo';
  /** open the keyboard composer at the start */
  keyboard?: boolean;
  /** lab: 'fake' (a scripted recogniser, text in micScript), 'denied', 'unsupported'; omit = the browser's own */
  mic?: 'fake' | 'denied' | 'unsupported';
  /** mic input style: hold | tap | both (default: the saved setting, else both) */
  micStyle?: MicStyle;
  /** duo camera: the scenery behind (the 3D plaza / the sky) should push in with the figures; the host applies this transform to its backdrop layer (null = none) */
  onBackdrop?: (b: { transform: string; origin: string; ms: number } | null) => void;
  /** extra round buttons left of the mic */
  leftTools?: React.ReactNode;
  micScript?: string;
  /** lab: the friend sends you a picture and a work card a few seconds after the chat opens (to see the received-item actions) */
  mockRecv?: boolean;
  /** lab: 20 s after, the friend unsends the received picture (policy A: my saved copy goes too) */
  mockRecvUnsend?: boolean;
  /** lab: the first send of an attachment fails (then the retry works) */
  attachFail?: boolean;
  /** lab: the Bluena bag is full (saving a received item shows the over-quota line) */
  bagFull?: boolean;
  /** the friend's first line carries this meta (marks etc.) */
  firstMeta?: Record<string, unknown>;
  effects?: 'normal' | 'reduced';
  /** how the friend's text appears (?reveal=, lab only): undefined = soft-fade (final) */
  revealStyle?: RevealStyle;
  /** the reveal speed multiplier (?speed=0.7..2.5, lab only): undefined = はやい (1.6, final) */
  revealSpeed?: number;
  /** じぶんの見え方: after you send a line your own figure plays it for a moment, as the friend sees it. undefined = the saved setting (default on) */
  ownPreview?: boolean;
  /** which chibi is YOU in the preview (the lab: the one whose pack is myPack) */
  myFigureId?: string;
  /** how the SAVED profiles look (lib/profile/look.ts): yours and the friend's (recoloured robe + ears + sunglasses on the stand-in chibi). Absent = the `?mc=` preview flag only, as before */
  /** stage 5D: the saved looks of both figures. A slot that is `undefined` is simply not used (the demo); a slot given as a look with `known === false` means the look is still loading: the figure is held hidden (never the art's own red robe) and fades in */
  looks?: { me?: Look | null; friend?: Look | null };
  /** EXPERIMENTAL: read the friend's lines aloud (browser speechSynthesis, on device). undefined = the saved setting (default off) */
  voice?: boolean;
  /** lab only: the small tuning sheet (?voicelab=1) */
  voiceLab?: boolean;
  phase?: Phase;
  autoCutover?: number;
  onPhase?: (p: Phase) => void;
  onReady?: () => void;
  enterFrom?: { x: number; y: number; scale: number } | null;
  /** where the figure's FEET stand, as fractions of the stage (the projected feet of the 3D friend); omit = a fixed floor line in the lower third */
  feet?: Feet | null;
  /** the 3D friend on the stage (px: centre x, head top y, boots y): the figure is drawn exactly over it (same boots line, same painted height, same centre) and no slide-in is used */
  align?: FigAlign | null;
  /** the plaza's two-shot hand-over: the 3D hero already stands in its slot beside the friend, so the flat hero is up at once on the same spot (no slide-in) and the friend's flat figure starts in its neutral pose */
  heroBeside?: boolean;
  /** the timeline: 'bottom' (default, like an ordinary chat: newest at the bottom, scroll up for the past) | 'top' (hidden experiment: newest first) */
  order?: Order;
  onClose?: () => void;
  chrome?: boolean | undefined;
  /** the friend's first line ('' = none: the empty state) */
  firstLine?: string;
  /** the friend's first message is this picture */
  firstImage?: string;
  /** the friend sent this many lines before you opened the chat (the unread count) */
  unread?: number;
  /** vector mouth on the flat chibi (fallback only; ?mouth=vector). Ignored when stickers are given */
  mouth?: boolean;
  /** what is painted behind the sticker arc: 1 wash (default), 2 brush, 3 garland, 4 quilt, 5 cradle */
  /** lab: simulate a failing network */
  sim?: { offline?: boolean; failFirstSend?: boolean };
};

type Chunk = { key: string; plan: RenderPlan; instant?: boolean };
/** one message in the timeline: the friend's text comes as chunks at the voice pace; a picture has none */
type Entry = { /** duo: ALL the lines of the message (the bubble is sized from them before the reveal) */ full?: Chunk[]; key: string; side: 'them' | 'me'; kind: 'text' | 'image' | 'cards'; cards?: CardItem[]; chunks: Chunk[]; src?: string; instant?: boolean; status?: 'sending' | 'sent' | 'failed'; text?: string; slot?: string; marks?: Mark[]; msgId?: string; undo?: boolean; /** unsent: only a place-holder remains (lib/moonchat/retract.ts) */ retracted?: boolean; retractedAt?: number; /** a received attachment: opened once / reported / the quiet note of a refused save */ opened?: boolean; reported?: boolean; saveNote?: string | null };
type Notice = { text: string; alt?: string; keys: boolean; /** a fresh single attempt can be made from the note */ retry?: boolean };
const LS = (k: string, v?: string): string | null => { try { if (v !== undefined) localStorage.setItem(k, v); return localStorage.getItem(k); } catch { return null; } };
export const DRAFT_MS = 2600;
const UNDO_MS = 3000;
const imgOf = (m: ChatMessage): string | null => (m.media?.url ?? (typeof m.meta?.img === 'string' ? (m.meta.img as string) : null));

export function MoonChatView(p: MoonChatViewProps) {
  const world = useMemo(() => p.world ?? buildChatWorld(), [p.world]);
  // a CORE world (?core=1, real people): my own id, no dummy friend that answers, stable idempotency keys, polling with backoff, real uploads. Absent = the lab's dummy world exactly as before.
  const real = world.real ?? null;
  const meId = real?.meId ?? ME;
  const [friendId, setFriendId] = useState(p.friendId);
  const [effects, setEffects] = useState<'normal' | 'reduced'>(() => { try { return p.effects ?? (localStorage.getItem('obolo.moonchat.effects') === 'reduced' ? 'reduced' : 'normal'); } catch { return p.effects ?? 'normal'; } });
  const setFx = (v: 'normal' | 'reduced') => { setEffects(v); try { localStorage.setItem('obolo.moonchat.effects', v); } catch { /* not saved */ } };
  // FINAL (owner): soft-fade at はやい (1.6). Only the lab URL (?reveal= / ?speed=) changes it; nothing stored is read.
  const rvStyle: RevealStyle = p.revealStyle ?? DEFAULT_REVEAL;
  const rvSpeed: number = p.revealSpeed ?? SPEED_DEFAULT;
  const rvRef = useRef({ style: rvStyle, speed: rvSpeed });
  rvRef.current = { style: rvStyle, speed: rvSpeed };
  const rvProp = useMemo(() => ({ style: rvStyle, speed: rvSpeed }), [rvStyle, rvSpeed]);
  const [ownOn, setOwnOnS] = useState<boolean>(() => p.ownPreview ?? LS('obolo.moonchat.ownpreview') !== '0');
  const setOwnOn = (v: boolean) => { setOwnOnS(v); LS('obolo.moonchat.ownpreview', v ? '1' : '0'); };
  const pvM = useRef<PreviewMachine | null>(null);
  const getPv = () => (pvM.current ??= new PreviewMachine(() => performance.now()));
  const [pv, setPv] = useState<{ plan: PreviewPlan; rp: RenderPlan; key: string } | null>(null);
  const pumpRef = useRef<() => void>(() => {});
  const pumpLater = useRef(() => pumpRef.current());
  const [voiceOn, setVoiceOn] = useState(false);
  const [voiceSheet, setVoiceSheet] = useState(false);
  const [tune, setTuneS] = useState<VoiceOverrides>({});
  const vq = useRef<VoiceQueue | null>(null);
  useEffect(() => {
    const on = p.voice ?? readVoiceOn();
    const t = readTune();
    setVoiceOn(on); setTuneS(t);
    vq.current = browserVoiceQueue({ enabled: on, overrides: t });
    // babble (the cute syllable sound, free, on device): ON by default at a low volume; never together with the real read-aloud
    const bon = readBabbleOn();
    setBabbleOn(bon);
    const bv = browserBabbleVoice({ enabled: bon, readAloud: on });
    bb.current = bv;
    const off = installBabbleUnlock(); // the first tap anywhere starts the audio (iOS)
    return () => { vq.current?.cancel(); vq.current = null; bv.dispose(); bb.current = null; off(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const bb = useRef<BabbleVoice | null>(null);
  const [babbleOn, setBabbleOn] = useState(true);
  const toggleVoice = () => { const on = !voiceOn; setVoiceOn(on); saveVoiceOn(on); vq.current?.setEnabled(on); bb.current?.setReadAloud(on); if (on) vq.current?.unlock(); };
  const toggleBabble = () => { const on = !babbleOn; setBabbleOn(on); saveBabbleOn(on); bb.current?.setEnabled(on); if (on) bb.current?.unlock(); };
  const setTune = (t: VoiceOverrides) => { setTuneS(t); saveTune(t); vq.current?.setOverrides(t); };
  const [micStyle, setMicStyleS] = useState<MicStyle>(() => p.micStyle ?? parseMicStyle(LS('obolo.moonchat.micmode')));
  const setMicStyle = (v: MicStyle) => { setMicStyleS(v); LS('obolo.moonchat.micmode', v); };
  const light = useMemo(() => lightMode(), []);
  const reduced = useMemo(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  const calm = light || reduced || effects === 'reduced';
  const box = useRef<HTMLDivElement>(null);
  // a vertical swipe anywhere except the history / buttons / inputs goes back to the plaza (the back button's job); off while a take, a sheet, the keyboard or the own-line preview is up, and during the hand-over
  const swipeOff = useRef(true);
  useSwipeLeave(box, { enabled: () => !swipeOff.current, onLeave: () => p.onClose?.(), reduced: () => calmRef.current });
  const [size, setSize] = useState({ w: 1180, h: 820 });
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [cur, setCur] = useState<{ key: string; plan: RenderPlan } | null>(null);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const layout: Layout = p.composer ?? 'arc';
  const [kb, setKb] = useState(!!p.keyboard);
  /** DEFAULT (owner 12/21): the newest friend line sits in ONE soft bubble centred above the head (no tail, readable body face); older lines are a small list on dark plates above. `?bubble=0` = the old floating text (now on soft plates too) */
  const [duoQ, setDuoQ] = useState(true); // the two-shot is the default; ?chatlayout=solo keeps the friend alone
  useEffect(() => { setDuoQ(parseChatLayout(p.chatLayout ?? (typeof location !== 'undefined' ? new URLSearchParams(location.search).get('chatlayout') : null)) === 'duo'); }, [p.chatLayout]);
  const duoRef = useRef(false);
  const [dFocus, setDFocus] = useState<FocusState>(IDLE);
  const [duoMe, setDuoMe] = useState<{ rp: RenderPlan; key: string } | null>(null);
  const [settled, setSettled] = useState(false);
  const [sel, setSelS] = useState<string>(() => LS('obolo.moonchat.lastSticker') ?? 'neutral');
  const setSel = (id: string) => { setSelS(id); LS('obolo.moonchat.lastSticker', id); };
  // the selection must exist in YOUR pack (the old 8-emotion ids are not in the pack of three): else the first sticker
  const selOk = p.myPack?.slots.some((x) => x.id === sel) ? sel : orderedSlots(p.myPack)[0]?.id ?? 'neutral';
  const [kbBase, setKbBase] = useState<string | null>(null);
  const [textMarks, setTextMarks] = useState<Mark[]>([]);
  const [talking, setTalking] = useState(false);
  const [liveText, setLiveText] = useState('');
  // duo: the words you speak are a DRAFT just above the stickers (dashed outline = not yet a bubble); after the take it waits DRAFT_MS to be sent: cancel (x) or edit (pencil / tap the words) in that time
  const [draft, setDraft] = useState<{ text: string; slot: string; marks?: Mark[] } | null>(null);
  const draftRef = useRef<typeof draft>(null);
  const draftTimer = useRef<number | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [hint, setHint] = useState(false);
    /** ?micdebug=1: a tiny line with the recogniser kind (real / fake), the state and the last error (for reports) */
  const [micErr, setMicErr] = useState('-');
  const micDebug = typeof location !== 'undefined' && new URLSearchParams(location.search).get('micdebug') === '1';
  const [skipN, setSkipN] = useState(0);
  const downPt = useRef<Pt | null>(null);
  const movedRef = useRef(false);
  const [motionOn, setMotionOn] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [barExtra, setBarExtra] = useState(0);
  const dict = useRef<Dictation | null>(null);
  const liveRef = useRef<{ base: string; marks: Mark[]; text: string }>({ base: 'neutral', marks: [], text: '' });
  const replyTimers = useRef(new Map<string, number>());
  const [unseen, setUnseen] = useState(0);
  // duo: the history (the plates above the figures) opens over the scene when you go back through the talk (lib/moonchat/history.ts)
  const [hist, setHist] = useState<HistState>(closedHist());
  const histRef = useRef(hist); histRef.current = hist;
  const stickBottom = useRef(false);
  const [pinned, setPinned] = useState(true);
  const listEl = useRef<HTMLDivElement>(null);
  const contentEl = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(true);
  const order: Order = p.order ?? 'bottom';
  const [unread, setUnread] = useState(0);
  const [netDown, setNetDown] = useState(!!p.sim?.offline);
  const [loaded, setLoaded] = useState(false);
  const [inner, setInner] = useState<Phase>(p.autoCutover ? 'approach' : 'idle');
  const phase = p.phase ?? inner;
  const [entered, setEntered] = useState(!p.enterFrom);
  const lastSeq = useRef<string | undefined>(undefined);
  const etag = useRef<string | null>(null);
  const seen = useRef(new Set<string>());
  const inbox = useRef<ChatMessage[]>([]);
  const busy = useRef(false);
  const timers = useRef<number[]>([]);
  const failed = useRef(0);
  const failFirst = useRef(!!p.sim?.failFirstSend);
  const readyRef = useRef(false);
  const played = useRef(new Set<string>());
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const api: ChatApi = world.api;
  const later = (f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)); };

  const go = useCallback((n: Phase) => { setInner(n); p.onPhase?.(n); }, [p]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const on = () => setNetDown(!!p.sim?.offline);
    const off = () => setNetDown(true);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) setNetDown(true);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, [p.sim?.offline]);
  useEffect(() => {
    if (!p.enterFrom) return;
    const t = requestAnimationFrame(() => requestAnimationFrame(() => setEntered(true)));
    return () => cancelAnimationFrame(t);
  }, [p.enterFrom]);
  const stickerKey = p.stickers?.id ?? '';
  useEffect(() => {
    const urls = usablePack(p.stickers) ? packUrls(p.stickers) : [`/lab/chibi2d/${friendId}.webp`];
    let left = urls.length;
    let dead = false;
    urls.forEach((u) => { const im = new Image(); im.onload = im.onerror = () => { if (!dead && --left === 0) p.onReady?.(); }; im.src = u; });
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [friendId, stickerKey]);
  useEffect(() => {
    if (!p.autoCutover || p.phase) return;
    const a = window.setTimeout(() => go('cutover'), p.autoCutover);
    const b = window.setTimeout(() => go('idle'), p.autoCutover + CUTOVER_MS);
    return () => { clearTimeout(a); clearTimeout(b); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.autoCutover, p.phase]);

  // ---- the friend's lines: a queue, one message at a time, and inside a message STRICTLY one display line at a time (lib/moonchat/reveal):
  // the next line starts only after the previous one has finished appearing plus a short gap. A tap on the text skips: the first completes the line
  // being revealed at once, the second flushes the rest of the queue.
  const rv = useRef<{ ek: string; pending: Chunk[]; timer: number | null; curKey: string | null; taps: number; done: () => void; step: () => void } | null>(null);
  const cplRef = useRef(14);
  const calmRef = useRef(false);
  const compactRef = useRef(false);
  const addEntryText = useCallback((m: ChatMessage, instant: boolean) => {
    const text = m.text ?? '';
    const lines = splitDisplayLines(text, cplRef.current, duoRef.current ? 2 : 0);
    const sender = m.senderId ?? friendId;
    const whole = renderPlan({ text, speaker: { id: sender }, meta: m.meta, chunkMax: cplRef.current });
    const end = calmRef.current ? lines.length * (CALM_LINE_S + LINE_GAP_S) : messageEnd(lines, rvRef.current);
    // the figure speaks / loops its sticker for exactly as long as the text takes to appear (reduced effects: the calm line times); the marks follow the per-character schedule
    const retimed = calmRef.current ? { ...whole, seconds: end, span: end } : retimeToReveal(whole, lines, rvRef.current);
    setCur({ key: `${m.id}.${Date.now()}`, plan: instant ? { ...whole, seconds: Math.min(whole.seconds, 1) } : retimed });
    const chunks: Chunk[] = lines.map((c, i) => ({ key: `${m.id}.${i}`, instant, plan: renderPlan({ text: c, speaker: { id: sender }, meta: { v: 1, mood: whole.mood, slot: whole.expr } }) }));
    return { ek: `${m.id}.t`, chunks };
  }, [friendId]);
  const play = useCallback((m: ChatMessage, done: () => void) => {
    const src = imgOf(m);
    const wc = m.kind === 'work' ? readWorkCard(m.meta) : null;
    if (wc) {
      setEntries((c) => [...c, { key: `${m.id}.w`, side: 'them' as const, kind: 'cards' as const, cards: wc.items, chunks: [] }].slice(-80));
      later(done, 900);
      return;
    }
    if (m.kind === 'image' && src) {
      setEntries((c) => [...c, { key: `${m.id}.i`, side: 'them' as const, kind: 'image' as const, chunks: [], src }].slice(-80));
      later(done, 1850);
      return;
    }
    if (!m.text) { later(done, 650); return; }
    const { ek, chunks } = addEntryText(m, false);
    const r = { ek, pending: chunks.slice(1), timer: null as number | null, curKey: null as string | null, taps: 0, done, step: () => step() };
    rv.current = r;
    const dur = (c: Chunk) => (calmRef.current ? CALM_LINE_S : lineSeconds([...c.plan.text].length, rvRef.current.style, rvRef.current.speed));
    const show = (c: Chunk, first: boolean) => {
      r.curKey = c.key;
      vq.current?.say(m.senderId ?? friendId, c.plan.text); // read aloud as the line starts to appear (never your own lines: play() is only for the friend's)
      bb.current?.say(m.senderId ?? friendId, c.plan.text, dur(c)); // the babble sound, for exactly as long as this line takes to appear (the friend's lines only)
      if (first) setEntries((cl) => [...cl, { key: ek, side: 'them' as const, kind: 'text' as const, chunks: [c], full: chunks }].slice(-80));
      else setEntries((cl) => cl.map((e) => (e.key === ek ? { ...e, chunks: [...e.chunks, c] } : e)));
      // the next line (or the end of the message) waits for THIS line to finish appearing, plus a short natural gap
      r.timer = window.setTimeout(step, (dur(c) + (r.pending.length ? LINE_GAP_S : MESSAGE_GAP_S)) * 1000);
      timers.current.push(r.timer);
    };
    function step() {
      r.timer = null;
      const next = r.pending.shift();
      if (next) show(next, false);
      else { if (rv.current === r) rv.current = null; done(); }
    }
    show(chunks[0], true);
  }, [addEntryText, friendId]);
  const skipReveal = useCallback(() => {
    vq.current?.unlock(); // a tap on the chat is the user gesture iOS needs
    bb.current?.unlock();
    const r = rv.current;
    if (!r) return;
    vq.current?.cancel();
    bb.current?.cancel(); // tap to complete: no babble for the rest of this line
    r.taps++;
    if (r.timer) { clearTimeout(r.timer); r.timer = null; }
    if (r.taps === 1) {
      // the first tap: the line being revealed completes at once; the next line follows after the short gap
      const cur = r.curKey;
      setEntries((cl) => cl.map((e) => (e.key === r.ek ? { ...e, chunks: e.chunks.map((c) => (c.key === cur ? { ...c, instant: true } : c)) } : e)));
      r.timer = window.setTimeout(r.step, LINE_GAP_S * 1000);
      timers.current.push(r.timer as number);
      return;
    }
    // the second tap: the rest of this message and everything queued behind it appears at once
    const rest = r.pending.splice(0);
    setEntries((cl) => cl.map((e) => (e.key === r.ek ? { ...e, chunks: [...e.chunks.map((c) => ({ ...c, instant: true })), ...rest.map((c) => ({ ...c, instant: true }))] } : e)));
    if (rv.current === r) rv.current = null;
    const queued = inbox.current.splice(0);
    for (const q of queued) {
      const src = imgOf(q);
      if (q.kind === 'image' && src) setEntries((c) => [...c, { key: `${q.id}.i`, side: 'them' as const, kind: 'image' as const, chunks: [], src, instant: true }]);
      else if (q.text) { const { ek, chunks } = addEntryText(q, true); setEntries((c) => [...c, { key: ek, side: 'them' as const, kind: 'text' as const, chunks, instant: true }]); }
    }
    setUnread(0);
    r.done();
  }, [addEntryText]);
  const pump = useCallback(() => {
    if (busy.current || phaseRef.current === 'approach' || phaseRef.current === 'cutover') return;
    // the friend's replies wait behind your own-line preview (never overlap)
    if (pvM.current?.busy) { pvM.current.whenIdle(pumpLater.current); return; }
    let m = inbox.current.shift();
    // the exact same message is never shown twice (a message id is played once)
    while (m && played.current.has(m.id)) m = inbox.current.shift();
    if (!m) { setUnread(inbox.current.length); return; }
    played.current.add(m.id);
    busy.current = true;
    if (!p.phase) setInner('speaking');
    p.onPhase?.('speaking');
    setUnread(inbox.current.length);
    play(m, () => { busy.current = false; if (!inbox.current.length && !p.phase) setInner('idle'); pump(); });
  }, [play, p]);
  pumpRef.current = pump;
  useEffect(() => { pump(); }, [phase, pump]);
  useEffect(() => { setPv(null); pvM.current?.cancel(); }, [friendId]);
  useEffect(() => () => pvM.current?.cancel(), []);

  useEffect(() => {
    let live = true;
    seen.current = new Set();
    vq.current?.cancel();
    bb.current?.cancel();
    played.current = new Set();
    readyRef.current = false;
    timers.current.forEach(clearTimeout); timers.current = [];
    inbox.current = []; busy.current = false;
    setEntries([]); setCur(null); setMsgs([]); setLoaded(false); setUnseen(0);
    void (async () => {
      try {
        const th = await api.openDm(p.peerId ?? friendId);
        if (!live) return;
        setThreadId(th.id);
        const them = world.friendApi(friendId);
        for (let i = 0; !real && i < (p.unread ?? 0); i++) await them.send(th.id, { kind: 'text', text: ['ねえねえ！', 'きいてる？', 'あとでおしえてね！'][i % 3] });
        if (!real && p.firstImage) await them.send(th.id, { kind: 'image', mediaId: 'local', meta: { img: p.firstImage }, text: '' }).catch(() => null);
        const first = real ? '' : p.firstLine ?? (p.unread || p.firstImage ? '' : OPENING);
        if (first) later(() => { void them.send(th.id, { kind: 'text', text: first, meta: p.firstMeta && first === p.firstLine ? p.firstMeta : metaOf(renderPlan({ text: first, speaker: { id: friendId } })) }, `open.${friendId}`).catch(() => null); }, p.autoCutover ? p.autoCutover + 900 : 500);
        const page = await api.messages(th.id, { limit: 60 });
        if (!live) return;
        const t2 = await api.thread(th.id);
        setMsgs(page.items);
        lastSeq.current = undefined; // the poll below delivers everything after what was read before opening (unread ones play)
        const readUpTo = t2.lastReadSeq;
        const hist: Entry[] = [];
        page.items.forEach((m) => {
          if (m.senderId === meId || (readUpTo != null && Number(m.seq) <= Number(readUpTo)) || !t2.unread) {
            seen.current.add(m.id);
            // what was said before you opened the chat is already on the timeline (no reveal)
            const src = imgOf(m);
            if (m.deleted) return;
            const wch = m.kind === 'work' ? readWorkCard(m.meta) : null;
            if (wch) hist.push({ key: `${m.id}.h`, side: m.senderId === meId ? 'me' : 'them', kind: 'cards', cards: wch.items, chunks: [], instant: true });
            else if (m.kind === 'image' && src) hist.push({ key: `${m.id}.h`, side: m.senderId === meId ? 'me' : 'them', kind: 'image', chunks: [], src, instant: true });
            else if (m.text) hist.push({ key: `${m.id}.h`, side: m.senderId === meId ? 'me' : 'them', kind: 'text', chunks: [{ key: `${m.id}.h0`, plan: renderPlan({ text: m.text, speaker: { id: m.senderId ?? '' }, meta: m.meta }) }], instant: true });
          } else { seen.current.add(m.id); inbox.current.push(m); }
        });
        if (hist.length) setEntries((c) => [...hist, ...c]);
        lastSeq.current = page.items[page.items.length - 1]?.seq;
        olderBefore.current = real ? page.nextBefore : null;
        setUnread(inbox.current.length);
        setLoaded(true);
        readyRef.current = true;
        pump();
        void api.markRead(th.id);
      } catch {
        if (live) { setLoaded(true); setNetDown(true); }
      }
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [friendId, api]);

  // polling (the real core polls with If-None-Match); two failures in a row = the offline bar
  useEffect(() => {
    if (!threadId || real) return;
    const iv = setInterval(async () => {
      try {
        if (p.sim?.offline) throw new Error('offline');
        if (!readyRef.current) return;
        const r = await api.pollMessages(threadId, { after: lastSeq.current, etag: etag.current });
        failed.current = 0;
        setNetDown(false);
        etag.current = r.etag;
        const items = r.page?.items ?? [];
        if (!items.length) return;
        lastSeq.current = items[items.length - 1].seq;
        setMsgs((c) => { const ids = new Set(c.map((m) => m.id)); return [...c, ...items.filter((m) => !ids.has(m.id))]; });
        for (const m of items) {
          if (seen.current.has(m.id)) continue;
          seen.current.add(m.id);
          if (m.senderId === meId) continue;
          inbox.current.push(m);
          setUnread(inbox.current.length);
        }
        pump();
        void api.markRead(threadId);
      } catch {
        if (++failed.current >= 2) setNetDown(true);
      }
    }, 400);
    return () => clearInterval(iv);
  }, [api, threadId, pump, p.sim?.offline]);

  // CORE polling (Cloud Run scales to zero and answers within 300 s, so no long-lived stream): ask for the newest window with If-None-Match (a 304 costs one small query), every 1.5 s while the chat is open and
  // looked at, slowing to 12 s when nothing changed for a while, 30 s when the tab is hidden, backing off 2 s -> 30 s on errors (the offline bar shows after two failures in a row). The same window also carries
  // the sender's unsends (a deleted message keeps its place as a tombstone), so no second request exists.
  useEffect(() => {
    if (!threadId || !real) return;
    let live = true;
    let timer: number | undefined;
    let idle = 0;
    const tick = async () => {
      let next = 1500;
      try {
        if (p.sim?.offline) throw new Error('offline');
        if (readyRef.current) {
          const r = await api.pollMessages(threadId, { limit: 40, etag: etag.current });
          if (!live) return;
          failed.current = 0;
          setNetDown(false);
          etag.current = r.etag;
          let items = r.page?.items ?? [];
          if (items.length && r.page?.nextBefore && lastSeq.current != null && Number(items[0].seq) > Number(lastSeq.current)) items = (await api.messages(threadId, { after: lastSeq.current, limit: 88 })).items; // more than a window arrived: read from where we were
          const fresh = items.filter((m) => !seen.current.has(m.id) && !m.deleted && Number(m.seq) > Number(lastSeq.current ?? -1));
          const gone = items.filter((m) => m.deleted && seen.current.has(m.id) && !goneSeen.current.has(m.id));
          if (gone.length) {
            gone.forEach((m) => goneSeen.current.add(m.id));
            const ids = new Set(gone.map((m) => m.id));
            setMsgs((c) => c.filter((m) => !ids.has(m.id)));
            setEntries((c) => c.map((e) => (e.msgId && ids.has(e.msgId)) || [...ids].some((id) => e.key.startsWith(`${id}.`)) ? placeholderOf(e) : e));
          }
          if (fresh.length) {
            lastSeq.current = fresh[fresh.length - 1].seq;
            setMsgs((c) => { const have = new Set(c.map((m) => m.id)); return [...c, ...fresh.filter((m) => !have.has(m.id))]; });
            for (const m of fresh) {
              seen.current.add(m.id);
              if (m.senderId === meId) continue;
              inbox.current.push(m);
              setUnread(inbox.current.length);
            }
            pump();
            void api.markRead(threadId);
          }
          idle = fresh.length || gone.length ? 0 : idle + 1;
          next = pollDelayMs({ idleTicks: idle, failures: 0, hidden: typeof document !== 'undefined' && document.hidden });
        }
      } catch {
        failed.current += 1;
        if (failed.current >= 2) setNetDown(true);
        next = pollDelayMs({ idleTicks: idle, failures: failed.current, hidden: typeof document !== 'undefined' && document.hidden });
      }
      if (live) timer = window.setTimeout(() => void tick(), next);
    };
    timer = window.setTimeout(() => void tick(), 600);
    const wake = () => { if (document.visibilityState === 'visible') { idle = 0; if (timer) clearTimeout(timer); timer = window.setTimeout(() => void tick(), 50); } };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => { live = false; if (timer) clearTimeout(timer); document.removeEventListener('visibilitychange', wake); window.removeEventListener('online', wake); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, threadId, pump, p.sim?.offline, real, meId]);

  // older history (core): pages of 40 before the oldest one shown, when the list is scrolled to its top; they go in front as instant entries
  const olderBefore = useRef<string | null>(null);
  const loadingOlder = useRef(false);
  const goneSeen = useRef(new Set<string>());
  const loadOlder = useCallback(async () => {
    if (!real || !threadId || !olderBefore.current || loadingOlder.current) return;
    loadingOlder.current = true;
    try {
      const pg = await api.messages(threadId, { before: olderBefore.current, limit: 40 });
      olderBefore.current = pg.nextBefore;
      const hist: Entry[] = [];
      pg.items.forEach((m) => {
        if (m.deleted || seen.current.has(m.id)) return;
        seen.current.add(m.id);
        const side = m.senderId === meId ? 'me' as const : 'them' as const;
        const src = imgOf(m);
        const wch = m.kind === 'work' ? readWorkCard(m.meta) : null;
        if (wch) hist.push({ key: `${m.id}.h`, side, kind: 'cards', cards: wch.items, chunks: [], instant: true });
        else if (m.kind === 'image' && src) hist.push({ key: `${m.id}.h`, side, kind: 'image', chunks: [], src, instant: true, msgId: m.id, status: 'sent' });
        else if (m.text) hist.push({ key: `${m.id}.h`, side, kind: 'text', chunks: [{ key: `${m.id}.h0`, plan: renderPlan({ text: m.text, speaker: { id: m.senderId ?? '' }, meta: m.meta }) }], instant: true });
      });
      if (hist.length) setEntries((c) => [...hist, ...c]);
    } catch { /* the next scroll tries again */ } finally { loadingOlder.current = false; }
  }, [api, real, threadId, meId]);

  // ---- sending. The sticker for a message is the SENDER's: picked by hand (default: what is selected, with the slides during speech as marks),
  // or chosen by the mood rules (自動), or neutral (ふつうだけ). It travels in meta.slot / meta.marks.
  const micCtor: RecognizerCtor | null = useMemo(() => (p.mic === 'fake' ? fakeRecognizer(p.micScript ?? 'ありがとう。でも、驚いたよ。') : p.mic === 'denied' ? fakeRecognizer('', { fail: 'not-allowed' }) : p.mic === 'unsupported' ? null : recognizerCtor()), [p.mic, p.micScript]);
  const micEnv = useMemo(() => currentMicEnv(), []);
  const avail = useMemo(() => speechAvailability(micCtor, micEnv), [micCtor, micEnv]);
  // no 'dead' latch (owner 12/21: the mic stopped for good after ONE refused take): every press re-checks; only a browser with no recogniser stays blocked
  const micBlocked = !avail.ok;
  const showNotice = useCallback((fault: MicFault) => {
    const a = micAdvice(fault, micEnv);
    setNotice({ text: a.text, alt: fault === 'denied' ? denyAlt(micEnv) ?? undefined : undefined, keys: a.action === 'keys' || fault === 'denied' || fault === 'unsupported' || fault === 'dictation' || fault === 'lang', retry: a.action !== 'keys' });
    later(() => setNotice((n) => (n && n.text === a.text ? null : n)), 7000);
  }, [micEnv]);

  /** your own line, as the friend sees it: your figure with the chosen sticker, then back to the friend */
  const startPreview = (t: string, slot: string, marks: Mark[] | undefined, line: RenderPlan, key: string) => {
    const m = getPv();
    if (m.busy || busy.current || phaseRef.current === 'approach' || phaseRef.current === 'cutover') return;
    const st = resolveSticker(p.myPack, slot);
    const kind = !st ? 'none' : st.kind === 'motion' && st.motion ? 'motion' : 'still';
    const pl = planPreview({ enabled: ownOn, sticker: kind, stickerMs: st?.motion?.durationMs, speakMs: line.seconds * 1000, calm });
    if (!pl) return;
    const cut = splitDisplayLines(t, cplRef.current, duoRef.current ? 2 : 0);
    const shortT = cut.length > 2 ? cut.slice(0, 2).join('') : t;
    const rp = renderPlan({ text: shortT, speaker: { id: ME }, meta: metaOf(renderPlan({ text: shortT, speaker: { id: ME } }), slot, shortT === t ? marks : []) });
    if (duoRef.current) { setDuoMe({ rp, key: `${key}.pv` }); later(() => setDuoMe(null), Math.min(1800, Math.max(1000, rp.seconds * 1000))); return; } // two-shot: my figure plays it in place
    if (!m.start(pl)) return;
    setPv({ plan: pl, rp, key: `${key}.pv` });
  };
  const deliver = async (o: { text: string; slot: string; marks?: Mark[] } | { img: string }, retryKey?: string) => {
    if (!threadId) return;
    const key = retryKey ?? `${Date.now()}.me`;
    const isImg = 'img' in o;
    const plan = !isImg ? renderPlan({ text: o.text, speaker: { id: ME } }) : null;
    const meta = !isImg && plan ? metaOf(plan, o.slot, o.marks) : { v: 1, mood: 'calm', img: (o as { img: string }).img };
    if (!isImg && plan && !retryKey) startPreview((o as { text: string }).text, (o as { slot: string }).slot, (o as { marks?: Mark[] }).marks, plan, key);
    setEntries((c) => [...c.filter((l) => l.key !== key), { key, side: 'me' as const, kind: isImg ? 'image' as const : 'text' as const, chunks: plan ? [{ key: `${key}.0`, plan }] : [], src: isImg ? (o as { img: string }).img : undefined, status: 'sending' as const, text: plan?.text, slot: isImg ? 'neutral' : (o as { slot: string }).slot, marks: isImg ? undefined : (o as { marks?: Mark[] }).marks }].slice(-80));
    try {
      if (p.sim?.offline || netDown || (typeof navigator !== 'undefined' && navigator.onLine === false)) throw new Error('offline');
      if (failFirst.current) { failFirst.current = false; throw new Error('send failed'); }
      const r = isImg ? await api.send(threadId, { kind: 'image', mediaId: 'local', meta: meta as Record<string, unknown>, text: '' }) : await api.send(threadId, { kind: 'text', text: (o as { text: string }).text, meta: meta as Record<string, unknown> }, real ? sendKeyOf(key) : undefined);
      seen.current.add(r.message.id);
      lastSeq.current = r.message.seq;
      setMsgs((c) => (c.some((m) => m.id === r.message.id) ? c : [...c, r.message]));
      // the undo window: for about 3 seconds the sent line can be pulled back and edited
      setEntries((c) => c.map((l) => (l.key === key ? { ...l, status: 'sent' as const, msgId: r.message.id, undo: !isImg } : l)));
      if (!isImg) later(() => setEntries((c) => c.map((l) => (l.key === key ? { ...l, undo: false } : l))), UNDO_MS);
      if (real) return;
      const answer = isImg ? 'わあ、いい絵だね！' : replyTo((o as { text: string }).text);
      // lab: a friend with that motion sticker answers with it (so the receiving side can be seen)
      const echo = !isImg && p.stickers?.slots.find((sl) => sl.id === (o as { slot: string }).slot && sl.kind === 'motion') ? (o as { slot: string }).slot : undefined;
      const rt = window.setTimeout(() => { replyTimers.current.delete(key); void world.friendApi(friendId).send(threadId, { kind: 'text', text: answer, meta: metaOf(renderPlan({ text: answer, speaker: { id: friendId } }), echo) }); }, isImg ? 1000 : UNDO_MS + 700);
      replyTimers.current.set(key, rt);
      timers.current.push(rt);
    } catch {
      setEntries((c) => c.map((l) => (l.key === key ? { ...l, status: 'failed' as const } : l)));
    }
  };
  /** the Bluena picker (owner 12/21): items from your shelf go into the chat as a work card (by reference; no mana) */
  const [sheet, setSheet] = useState(false);
  const cardPv = useCardPreview();
  const kbInset = useKeyboardInset();
  // pictures / videos from the phone (MOCK: local object URLs, shown as a media card; revoked when the chat closes)
  const sentMedia = useRef<AttachItem[]>([]);
  useEffect(() => () => { sentMedia.current.forEach(revokeItem); }, []);
  // ---- attachments (a picture / video from the phone, or Bluena items) are MESSAGES: a draft (phone) or the picker's own おくる (Bluena) -> sending -> sent / failed (retry). Mock only: nothing leaves the device.
  const attachFailOnce = useRef(!!p.attachFail);
  // core on: pictures go to the core (register -> store -> complete -> an image message), only when the core says uploads are open; videos are not part of this stage. Off: the mock cards, as before.
  const [imgOpen, setImgOpen] = useState(false);
  useEffect(() => { if (!real) return; let live = true; void chatImageOpen().then((o) => { if (live) setImgOpen(o); }); return () => { live = false; }; }, [real]);
  const [quiet, setQuiet] = useState<string | null>(null);
  const say = (t: string) => { setQuiet(t); later(() => setQuiet((c) => (c === t ? null : c)), 4200); };
  const photoItems = useRef(new Map<string, AttachItem>());
  const photoMedia = useRef(new Map<string, string>());
  const attach = useAttach(false, (items) => {
    sentMedia.current.push(...items);
    if (!real) { void deliverCards(toCards(items)); return; }
    const pics = items.filter((i) => i.kind === 'image');
    if (pics.length < items.length) say('ビデオは まだ おくれないよ');
    pics.forEach((i) => void deliverPhoto(i));
  });
  const deliverPhoto = async (it: AttachItem, retryKey?: string) => {
    if (!threadId) return;
    const key = retryKey ?? `${Date.now()}.ph${it.id.slice(-4)}`;
    photoItems.current.set(key, it);
    setEntries((c) => (retryKey ? c.map((l) => (l.key === key ? { ...l, status: 'sending' as const } : l)) : [...c, { key, side: 'me' as const, kind: 'image' as const, chunks: [], src: it.thumb, status: 'sending' as const, instant: true }].slice(-80)));
    try {
      if (p.sim?.offline || (typeof navigator !== 'undefined' && navigator.onLine === false)) throw new Error('offline');
      let mediaId = photoMedia.current.get(key);
      if (!mediaId) {
        const up = await uploadChatImage(await prepareJpeg(await (await fetch(it.url)).blob()));
        if (!up.ok) { say(uploadNoteJa(up)); throw new Error(up.code); }
        mediaId = up.mediaId;
        photoMedia.current.set(key, mediaId);
      }
      const r = await api.send(threadId, { kind: 'image', mediaId, meta: { v: 1, mood: 'calm' } }, sendKeyOf(key));
      seen.current.add(r.message.id); lastSeq.current = r.message.seq; setMsgs((c) => (c.some((m) => m.id === r.message.id) ? c : [...c, r.message]));
      setEntries((c) => c.map((l) => (l.key === key ? { ...l, status: 'sent' as const, msgId: r.message.id } : l)));
    } catch {
      setEntries((c) => c.map((l) => (l.key === key ? { ...l, status: 'failed' as const } : l)));
    }
  };
  const deliverCards = async (items: CardItem[], retryKey?: string) => {
    if (!threadId) return;
    const wc = workCardMeta(items);
    if (!wc) return;
    const key = retryKey ?? `${Date.now()}.card`;
    setEntries((c) => (retryKey ? c.map((l) => (l.key === key ? { ...l, status: 'sending' as const } : l)) : [...c, { key, side: 'me' as const, kind: 'cards' as const, cards: items, chunks: [], status: 'sending' as const, instant: true }]));
    await new Promise<void>((ok) => { const t = window.setTimeout(ok, DELIVERY_MS); timers.current.push(t); });
    try {
      if (p.sim?.offline || netDown || (typeof navigator !== 'undefined' && navigator.onLine === false)) throw new Error('offline');
      if (attachFailOnce.current) { attachFailOnce.current = false; throw new Error('send failed'); }
      const r = await api.send(threadId, { kind: 'work', workId: wc.workId, meta: wc.meta }, real ? sendKeyOf(key) : undefined);
      seen.current.add(r.message.id); lastSeq.current = r.message.seq; setMsgs((c) => (c.some((m) => m.id === r.message.id) ? c : [...c, r.message]));
      setEntries((c) => c.map((l) => (l.key === key ? { ...l, status: 'sent' as const, msgId: r.message.id } : l)));
      if (real) return;
      const answer = items.some((i) => i.media) ? 'わあ、いいね！ ありがとう' : 'わあ、すてき！';
      const rt = window.setTimeout(() => { replyTimers.current.delete(key); void world.friendApi(friendId).send(threadId, { kind: 'text', text: answer, meta: metaOf(renderPlan({ text: answer, speaker: { id: friendId } })) }); }, 3000);
      replyTimers.current.set(key, rt); timers.current.push(rt);
    } catch {
      setEntries((c) => c.map((l) => (l.key === key ? { ...l, status: 'failed' as const } : l)));
    }
  };
  const retryCards = (key: string) => { const l = entries.find((x) => x.key === key); if (l?.cards) void deliverCards(l.cards, key); };
  const sendCards = async (items: CardItem[]) => { setSheet(false); void deliverCards(items); };
  // received items: open (the viewer), put away in Bluena (a mock library; idempotent; the bag's rules), report (a quiet entry)
  const [lib, setLib] = useState<CollectionSource>(emptyLib);
  const [viewer, setViewer] = useState<CardItem | null>(null);
  const libRef = useRef(lib); libRef.current = lib;
  const entriesRef = useRef(entries); entriesRef.current = entries;
  const openItem = (ek: string, it: CardItem) => { setViewer(it); setEntries((c) => c.map((l) => (l.key === ek && l.side === 'them' ? { ...l, opened: true } : l))); };
  const saveItem = (ek: string) => {
    const l = entries.find((x) => x.key === ek);
    const it = l?.cards?.[0];
    if (!l || !it || l.side !== 'them') return;
    const apply = (over: boolean) => {
      const bag = over ? { usedBytes: 6_000_000_000, paidBytes: 5_000_000_000, over: true, overBytes: 1_000_000_000 } : { usedBytes: 120_000_000, paidBytes: 5_000_000_000, over: false, overBytes: 0 };
      const r = saveReceived(libRef.current, it, { id: friendId, name: NAMES[friendId] ?? '' }, bag, Date.now());
      if (r.lib !== libRef.current) setLib(r.lib);
      if (r.state === 'full') { setEntries((c) => c.map((x) => (x.key === ek ? { ...x, saveNote: r.note } : x))); later(() => setEntries((c) => c.map((x) => (x.key === ek ? { ...x, saveNote: null } : x))), 4500); }
    };
    // core on (?core=1): the core keeps the copy (idempotent, bag + 8888 rules, removed again when the sender unsends); this view only shows the quiet 'saved' state. Off: the mock library, as before.
    if (bluenaIsCore()) {
      void bluenaStore().collectMessage(ek.replace(/\.[a-z]$/, '')).then((res) => {
        if (res.ok) apply(false);
        else if (res.error.code === 'BAG_FULL' || res.error.code === 'SAVED_LIMIT') apply(true);
      });
      return;
    }
    apply(!!p.bagFull);
  };
  useEffect(() => {
    if (!p.mockRecv || !p.mockRecvUnsend) return;
    const t = window.setTimeout(() => { const l = entriesRef.current.find((x) => x.side === 'them' && x.kind === 'cards' && !x.retracted); if (!l) return; const r = receiverSideUnsent(entriesRef.current, libRef.current, l.key); setEntries(r.entries); setLib(r.lib); }, 11000);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.mockRecv, p.mockRecvUnsend]);
  const reportItem = (ek: string) => setEntries((c) => reportEntry(c, ek));
  // lab: the friend sends you a picture and then a work card (synthetic pictures drawn here, never real photos)
  useEffect(() => {
    if (!p.mockRecv || !threadId || real) return;
    const mk = (id: string, title: string, a: string, b: string, kind: 'art' | 'song', media?: 'image') => ({ id, title, kind, media, planet: 'jupiter', bytes: 180000, aspect: media ? 1.33 : 1, imageUrl: `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='400' height='300' viewBox='0 0 400 300'><rect width='400' height='300' fill='${a}'/><circle cx='120' cy='110' r='54' fill='${b}'/><path d='M0 230 C90 180 190 270 400 200 L400 300 L0 300 Z' fill='${b}' opacity='.7'/></svg>`)}` });
    const t1 = window.setTimeout(() => { const it = mk('recv-pic-1', 'おはなの しゃしん', '#a9c8f0', '#fff0b8', 'art', 'image'); void world.friendApi(friendId).send(threadId, { kind: 'work', workId: it.id, meta: { wc: { v: 1, items: [it] } } }); }, 3500);
    const t2 = window.setTimeout(() => { const it = mk('recv-work-1', 'ほしぞらの え', '#2c3478', '#ffd67a', 'art'); void world.friendApi(friendId).send(threadId, { kind: 'work', workId: it.id, meta: { wc: { v: 1, items: [it] } } }); }, 14000);
    timers.current.push(t1, t2);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.mockRecv, threadId]);
  /** pull a just-sent line back: the message is deleted, the words return to the keyboard to edit */
  const retract = async (l: Entry) => {
    if (!threadId || !l.msgId || !l.text) return;
    const rt = replyTimers.current.get(l.key);
    if (rt) { clearTimeout(rt); replyTimers.current.delete(l.key); }
    try { await api.deleteMessage(threadId, l.msgId); } catch { /* the line is removed here anyway */ }
    setMsgs((c) => c.filter((m) => m.id !== l.msgId));
    setEntries((c) => c.filter((m) => m.key !== l.key));
    setText(l.text);
    setKb(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  };
  const retry = (l: Entry) => { const ph = photoItems.current.get(l.key); if (ph) void deliverPhoto(ph, l.key); else if (l.kind === 'text' && l.text) void deliver({ text: l.text, slot: l.slot ?? 'neutral', marks: l.marks }, l.key); else if (l.src) void deliver({ img: l.src }, l.key); };

  /** what a finished message carries: the sticker you chose (the one on the arc when you started, plus the slides while talking as marks) */
  const stickerFor = (t: string, base: string, marks: Mark[]): { slot: string; marks: Mark[] } => {
    const n = [...t].length;
    return { slot: base, marks: marks.filter((k) => k.at > 0 && k.at < n) };
  };

  // the keyboard
  const kbCur = kbBase ?? selOk;
  const onStripPick = (id: string) => {
    const caret = inputRef.current?.selectionStart ?? text.length;
    const idx = [...text.slice(0, caret)].length;
    if (!text.trim() || idx === 0) { setKbBase(id); setTextMarks([]); }
    else setTextMarks((m) => [...m.filter((k) => k.at !== idx), { at: idx, slot: id }].sort((a, b) => a.at - b.at).slice(0, 12));
    setSel(id);
  };
  const segments = useMemo(() => {
    if (!textMarks.length) return [] as { text: string; slot: string }[];
    const cs = [...text];
    const cuts = textMarks.filter((k) => k.at > 0 && k.at < cs.length);
    const out: { text: string; slot: string }[] = [];
    let from = 0;
    let slot = kbCur;
    for (const k of cuts) { out.push({ text: cs.slice(from, k.at).join(''), slot }); from = k.at; slot = k.slot; }
    out.push({ text: cs.slice(from).join(''), slot });
    return out;
  }, [textMarks, text, kbCur]);
  const submit = () => {
    const t = text.trim();
    if (!t) return;
    const st = stickerFor(t, kbCur, textMarks);
    setText('');
    setTextMarks([]);
    setKbBase(null);
    void deliver({ text: t, ...st });
  };

  /** the draft: sent after DRAFT_MS unless it is cancelled or edited; a new take / a typed send flushes it at once */
  const clearDraftTimer = () => { if (draftTimer.current) { clearTimeout(draftTimer.current); draftTimer.current = null; } };
  const sendDraft = () => { clearDraftTimer(); const d = draftRef.current; draftRef.current = null; setDraft(null); if (d) void deliver(d); };
  const holdDraft = (d: NonNullable<typeof draft>) => {
    clearDraftTimer(); draftRef.current = d; setDraft(d);
    draftTimer.current = window.setTimeout(sendDraft, DRAFT_MS);
    timers.current.push(draftTimer.current);
  };
  const cancelDraft = () => { clearDraftTimer(); draftRef.current = null; setDraft(null); };
  const editDraft = () => {
    const d = draftRef.current; if (!d) return;
    cancelDraft(); setText(d.text); setKb(true);
    window.setTimeout(() => inputRef.current?.focus(), 120);
  };
  // the mic: hold to talk, slide sideways to switch the sticker (a mark), slide up to cancel
  const onTalkStart = () => {
    if (!micCtor) return;
    if (draftRef.current) sendDraft();
    setNotice(null);
    liveRef.current = { base: selOk, marks: [], text: '' };
    setLiveText('');
    const d = new Dictation(micCtor, { maxRestarts: micEnv.os === 'ios' ? MAX_RESTARTS_IOS : undefined });
    dict.current = d;
    setTalking(true);
    d.start({
      onText: (t) => { liveRef.current.text = t; setLiveText(t); },
      onFault: (f) => { setTalking(false); setLiveText(''); setMicErr(String(f)); showNotice(f); },
      onEnd: (t, capped) => {
        setTalking(false);
        setLiveText('');
        if (!t) { showNotice('empty'); return; }
        const lr = liveRef.current;
        const st = stickerFor(t, lr.base, lr.marks);
        if (capped) setNotice({ text: 'ながいので ここまでを おくったよ', keys: false });
        if (duoRef.current) { holdDraft({ text: t, ...st }); return; }
        void deliver({ text: t, ...st });
      },
    });
  };
  /** 'もういちど ためす' on the note: ONE fresh start attempt (a tap = a user gesture); it is dropped after 0.7 s if nothing was refused, and the note then stays gone */
  const retryMic = () => {
    setNotice(null);
    if (!micCtor) return;
    const d = new Dictation(micCtor, { maxRestarts: 0 });
    dict.current = d;
    let faulted = false;
    d.start({ onText: () => {}, onFault: (f) => { faulted = true; setMicErr(String(f)); showNotice(f); }, onEnd: () => {} });
    later(() => { if (!faulted) d.cancel(); }, 700);
  };
  // the person may fix the setting and come back: the old note goes, the next press tries afresh
  useEffect(() => {
    const on = () => { if (document.visibilityState === 'visible') setNotice((n) => (n && n.retry ? null : n)); };
    document.addEventListener('visibilitychange', on);
    window.addEventListener('focus', on);
    return () => { document.removeEventListener('visibilitychange', on); window.removeEventListener('focus', on); };
  }, []);
  const onTalkEnd = (cancel: boolean) => {
    const d = dict.current;
    if (!d?.running) { setTalking(false); return; }
    if (cancel) { d.cancel(); setTalking(false); setLiveText(''); } else d.stop();
  };
  const onSel = (id: string, from: 'arc' | 'slide' | 'strip') => {
    setSel(id);
    if ((from === 'slide' || from === 'arc') && talking) {
      const lr = liveRef.current;
      const at = [...lr.text].length;
      if (at === 0) lr.base = id;
      else lr.marks = [...lr.marks.filter((k) => k.at !== at), { at, slot: id }].slice(0, 12);
    }
  };
  useEffect(() => {
    if (LS('obolo.moonchat.hint1')) return;
    setHint(true);
    LS('obolo.moonchat.hint1', '1');
    const t = window.setTimeout(() => setHint(false), 7000);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => () => { dict.current?.cancel(); }, []);
  // Escape is the only key that leaves (with the back button); no swipe / drag does
  useEffect(() => {
    if (!p.onClose) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') p.onClose?.(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [p.onClose]);

  // ---- layout: the figure stands on the floor line, the timeline of lines is in the upper part of the screen
  const cm = composerMetrics(layout, size.w, size.h, kb, false, segments.length > 0, duoQ && size.w < 760, barExtra);
  const bottomUi = cm.bottom;
  const art = useArtBox(resolveSticker(p.stickers, 'neutral')?.still.url ?? `/lab/chibi2d/${friendId}.webp`);
  const feetFrac = art.feet;
  const G = groundLayout({ w: size.w, h: size.h, bottomUi, feet: p.feet, align: p.align ? { a: p.align, art } : null });
  // the picture has a transparent margin under the boots: shift it so the FEET (the last opaque row) stand exactly on the floor line
  const { compact, small, figH, figW, figLeft, text: T, base, floorY } = G;
  const figTop = floorY - figH * feetFrac;
  compactRef.current = compact;
  swipeOff.current = !p.onClose || phase === 'approach' || phase === 'cutover' || talking || sheet || kb || voiceSheet || !!pv || !!cardPv.it || hist.open; // an open history scrolls: a vertical drag never leaves the chat then
  // the big bubble (?bubble=1) has its own measure: lines are cut for ITS text width (up to the viewport minus 12 px margins on a phone)
  const duo = duoQ && order === 'bottom';
  duoRef.current = duo;
  const dz = duoLayout({ w: size.w, h: size.h, bottomUi, overlap: !kb ? overlapFor(cm.arcH) : 0 });
  // the scenery behind follows the camera push (same easing as the figures' camera, with parallax)
  const bdCss = duo && settled ? backdropCss(dz, duoPoses(dz, dFocus.focus).cam) : null;
  const onBackdropRef = useRef(p.onBackdrop); onBackdropRef.current = p.onBackdrop;
  useEffect(() => { onBackdropRef.current?.(bdCss ? { ...bdCss, ms: calm ? 0 : DOLLY.ms } : null); }, [bdCss?.transform, bdCss?.origin, calm]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onBackdropRef.current?.(null), []);
  // while you speak the camera is on YOUR figure; it lets go a moment after the take ends (a sent line takes over with its own hold)
  useEffect(() => {
    if (!duo) return;
    if (talking || draft) { setDFocus({ focus: 'me', releaseAt: Infinity }); return; }
    const t = window.setTimeout(() => setDFocus((f) => (f.releaseAt === Infinity ? IDLE : f)), 2200);
    return () => clearTimeout(t);
  }, [duo, talking, !!draft]);
  const bubbleMaxW = duo ? dz.bubbleMaxW : Math.round(compact ? size.w * 0.9 : size.w * 0.62);
  /** the bubble's body text: ~20 px phone, ~23 px iPad (rounded face, weight 700, line height 1.35 via [data-body]); the older list is smaller */
  const bubbleBase = compact ? 20 : 23;
  const oldBase = compact ? 15.5 : 16.5;
  const bubblePad = compact ? 22 : 30;
  // duo: the lines are cut for the PAGE plan (wide bubble, readable font, 4+ rows); a long message turns pages instead of shrinking into a tall column of small text
  const pp = duo ? pagePlan(dz, bubbleBase, compact ? DUO_PAD.phone : DUO_PAD.pad) : null;
  cplRef.current = pp ? pp.cpl : order === 'bottom' ? Math.max(8, Math.floor(textMaxWidth(bubbleMaxW, { pad: bubblePad, p: HUG_P }) / (bubbleBase * 1.0))) : charsPerLine(T.width, base * 0.9);
  calmRef.current = calm;
  const myBase = compact ? 20 : 26;
  const from = p.enterFrom;
  const hidden = phase === 'approach';
  const cut = phase === 'cutover';
  const figStyle = !entered && from ? { transform: `translate(${from.x * size.w}px, ${from.y * size.h}px) scale(${from.scale})`, opacity: 0 } : hidden ? { transform: 'scale(1.1)', opacity: 0 } : { transform: 'none', opacity: 1 };
  const name = p.name ?? NAMES[friendId] ?? '';
  const empty = loaded && entries.length === 0 && !hidden && !cut && !talking;
  const shown = displayOrder(entries, order);
  const bubbleOn = order === 'bottom';
  // solo: the newest FRIEND line is in the bubble; duo: the newest line of either side (the bubble leans toward who speaks)
  const lastThem = bubbleOn ? lastLiveText(shown, (e) => duo || (e.side === 'them' && e.kind === 'text')) : -1; // a retracted line is skipped: the bubble shows the one before it
  const lastBKey = lastThem >= 0 ? shown[lastThem].key : '';
  const lastSide = lastThem >= 0 ? shown[lastThem].side : 'them';
  // the bubble on screen is ONE page (bubble) of the newest message; a long message turns into separate bubbles one after another
  const lastE = lastThem >= 0 ? shown[lastThem] : null;
  const curWin = pageWindow(lastE ? (lastE.full ?? lastE.chunks).length : 0, pp?.rows ?? 99, null, lastE ? lastE.chunks.length : 0);
  const bubbleKey = lastE ? `${lastE.key}#${curWin.page}` : '';
  const plateRows = useMemo(() => {
    const by: Record<number, { ix: number; page: number; start: number; end: number; key: string }[]> = {};
    if (!duo) return by;
    plateSlices(shown.map((x) => (x.kind === 'text' ? x.chunks.length : 0)), lastThem, pp?.rows ?? 99, hist.open ? 99 : curWin.page).forEach((x) => { (by[x.ix] ??= []).push(x); });
    return by;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duo, shown, lastThem, pp?.rows, curWin.page, hist.open]);
  // the camera: whoever speaks gets it; it goes back to the neutral two-shot after the line
  useEffect(() => {
    if (!duo || !lastBKey) return;
    if (retractGuard.current) return; // an unsent line: nothing speaks
    const secs = lastSide === 'me' ? 1.4 : cur?.plan.seconds ?? 2;
    setDFocus(focusStart(lastSide === 'me' ? 'me' : 'friend', performance.now(), secs));
    const t = window.setTimeout(() => setDFocus(IDLE), holdMs(secs));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duo, lastBKey]);
  // the cut: the friend's flat figure first stands on the 3D friend, then glides to the left slot; my figure comes in from the right after it
  useEffect(() => {
    if (!duo) { setSettled(false); return; }
    if (phase === 'approach') { setSettled(false); return; }
    const t = window.setTimeout(() => setSettled(true), p.align ? 320 : 30);
    return () => clearTimeout(t);
  }, [duo, phase, p.align]);
  const bubbleH = lastThem >= 0 && !duo ? Math.round(Math.min(Math.max(T.height * 0.55, 150), compact ? 190 : 240)) : 0;
  // a new line scrolls into view when you are at the newest edge; otherwise a "jump to newest" button counts the new ones
  const onList = () => {
    const el = listEl.current;
    if (!el) return;
    const at = order === 'bottom' ? followsNewest(el) : atNewest(el, order);
    pinnedRef.current = at;
    setPinned(at);
    if (at) setUnseen(0);
    if (real && el.scrollTop < 40 && el.scrollHeight > el.clientHeight) void loadOlder();
    if (duo) {
      const nx = onHistScroll(histRef.current, { scrollTop: el.scrollTop, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight });
      if (nx !== histRef.current) { histRef.current = nx; setHist(nx); if (!nx.open) setUnseen(0); }
    }
  };
  const lastKey = entries[entries.length - 1]?.key;
  const nEntries = entries.length;
  const prevN = useRef(0);
  const nChunks = entries.reduce((a, e) => a + e.chunks.length, 0);
  useEffect(() => {
    const el = listEl.current;
    // a line added to the newest message (a long message arriving line by line) keeps the newest edge in view too
    if (el && nChunks >= 0 && pinnedRef.current) el.scrollTop = newestScrollTop(el, order);
    if (el && nEntries > prevN.current) {
      if (pinnedRef.current) el.scrollTop = newestScrollTop(el, order);
      else setUnseen((u) => u + (nEntries - prevN.current));
    }
    prevN.current = nEntries;
  }, [nEntries, nChunks, lastKey, order, liveText]);
  useEffect(() => { const el = listEl.current; if (el && pinnedRef.current) el.scrollTop = newestScrollTop(el, order); }, [order, size.w, size.h, loaded]);
  // the content grows while a line is revealed or a picture loads: when you are at the newest edge, stay there (layout size only: the entry animations' transforms do not count)
  useEffect(() => {
    const c = contentEl.current;
    if (!c || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => { const el = listEl.current; if (el && pinnedRef.current) el.scrollTop = newestScrollTop(el, order); });
    ro.observe(c);
    return () => ro.disconnect();
  }, [order, loaded]);
  const jump = () => { const el = listEl.current; if (el) el.scrollTo({ top: newestScrollTop(el, order), behavior: calm ? 'auto' : 'smooth' }); setUnseen(0); };
  // the bubble that leaves does NOT vanish: it flies up and changes into its history plate (same key), ~0.4 s; the newest bubble stays at its fixed base. Reduced motion: a quick cross-fade.
  const bubbleHost = useRef<HTMLDivElement>(null);
  const bubbleSnap = useRef<{ key: string; node: HTMLElement; r: Rect } | null>(null);
  const [ghost, setGhost] = useState<{ id: number; node: HTMLElement; from: Rect; to: Rect | null; key: string } | null>(null);
  const nArr = lastE ? lastE.chunks.length : 0;
  // 1) the moment the bubble changes (before paint): the old one stays on screen as a ghost at its place, so there is no blank frame
  useLayoutEffect(() => {
    if (!duo || !bubbleKey) return;
    const prev = bubbleSnap.current;
    if (prev && prev.key !== bubbleKey && !calm) setGhost({ id: Date.now(), node: prev.node, from: prev.r, to: null, key: prev.key });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duo, bubbleKey]);
  // 2) a frame later the plate has its place: the ghost glides into it
  useEffect(() => {
    if (!ghost || ghost.to) return;
    const id = requestAnimationFrame(() => {
      const plate = (box.current?.querySelector(`[data-plate="${ghost.key}"] [data-body]`) ?? box.current?.querySelector(`[data-plate="${ghost.key}"]`)) as HTMLElement | null, b0 = box.current?.getBoundingClientRect();
      if (!plate || !b0) { setGhost(null); return; }
      const pr = plate.getBoundingClientRect();
      setGhost((g) => (g && g.id === ghost.id ? { ...g, to: { l: pr.left - b0.left, t: pr.top - b0.top, w: pr.width, h: pr.height } } : g));
    });
    return () => cancelAnimationFrame(id);
  }, [ghost]);
  // 3) keep a copy of the bubble on screen (taken once it has its size, and again whenever a line arrives): it is what flies away next time
  useEffect(() => {
    if (!duo || !bubbleKey) { bubbleSnap.current = null; return; }
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => {
        const host = bubbleHost.current, bb = host?.querySelector('[data-bigbubble]') as HTMLElement | null, b0 = box.current?.getBoundingClientRect();
        if (!host || !bb || !b0 || !bb.offsetWidth) return;
        const hr = host.getBoundingClientRect();
        bubbleSnap.current = { key: bubbleKey, node: bb.cloneNode(true) as HTMLElement, r: { l: hr.left - b0.left + bb.offsetLeft, t: hr.top - b0.top + bb.offsetTop, w: bb.offsetWidth, h: bb.offsetHeight } };
      });
    });
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duo, bubbleKey, nArr, calm]);
  // the older plates slide up when a plate is added (the list is bottom-aligned, so adding one moves them instantly: start from the old place and glide)
  const nPlates = Object.values(plateRows).reduce((a, r) => a + r.length, 0);
  const contentH = useRef(0);
  useLayoutEffect(() => {
    const c = contentEl.current;
    if (!c || !duo) return;
    const h = c.scrollHeight, d = h - contentH.current;
    const first = contentH.current === 0;
    contentH.current = h;
    if (!first && d > 2 && !calm && !prefersReduced()) c.animate([{ transform: `translateY(${d}px)` }, { transform: 'translateY(0)' }], { duration: 400, easing: 'cubic-bezier(.4,0,.2,1)' });
  }, [duo, nPlates, calm]);
  // the note 「送信を取り消しました」 shows for 5 s, collapses for 0.3 s, then is gone (judged by timestamps; lib/moonchat/retract.ts); the plates around it slide together, nothing under the finger shifts
  const [nowTs, setNowTs] = useState(() => Date.now());
  useEffect(() => {
    const at = nextNoteChange(entries, Date.now());
    if (at == null) return;
    const t = window.setTimeout(() => setNowTs(Date.now()), Math.max(0, at - Date.now()) + 5);
    return () => clearTimeout(t);
  }, [entries, nowTs]);
  const fingerDown = useRef(false);
  const collapsingN = entries.reduce((n, e) => n + (notePhase(e, nowTs) === 'collapsing' ? 1 : 0), 0);
  const goneN = entries.reduce((n, e) => n + (notePhase(e, nowTs) === 'gone' ? 1 : 0), 0);
  // keep what is on screen where it is while a note collapses / leaves (Safari has no scroll anchoring; the finger's own scrolling is never fought)
  useLayoutEffect(() => {
    const list = listEl.current;
    if (!list || collapsingN === 0 || prefersReduced()) return;
    const lr0 = list.getBoundingClientRect();
    const anchor = [...list.querySelectorAll('[data-plate]:not([data-retracted])')].find((el) => el.getBoundingClientRect().bottom > lr0.top + 2) as HTMLElement | undefined;
    if (!anchor) return;
    const off = anchor.getBoundingClientRect().top - lr0.top;
    const end = performance.now() + RETRACT_COLLAPSE_MS + 60;
    let raf = 0;
    const step = () => {
      const lr = list.getBoundingClientRect();
      const d = anchor.getBoundingClientRect().top - lr.top - off;
      if (!fingerDown.current && Math.abs(d) > 0.5 && !pinnedRef.current) list.scrollTop += d;
      if (performance.now() < end) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [collapsingN]);
  useLayoutEffect(() => { const el = listEl.current; if (el && goneN > 0 && pinnedRef.current) el.scrollTop = newestScrollTop(el, order); }, [goneN]);
  // ---- UNSEND: long-press one of my own plates (or my newest bubble) -> a small menu -> a second tap confirms; the plate becomes a quiet place-holder (lib/moonchat/retract.ts)
  const [menu, setMenu] = useState<{ key: string; kind: 'mine' | 'friend'; l: number; t: number; w: number; h: number; confirm: string | null } | null>(null);
  const menuKindOf = (ent: Entry): 'mine' | 'friend' | null => (canRetract(ent) ? 'mine' : ent.side === 'them' && ent.kind === 'cards' && !ent.retracted && !ent.reported && !!ent.cards?.length ? 'friend' : null);
  const [pressKey, setPressKey] = useState<string | null>(null);
  const lpRef = useRef<{ id: number; x: number; y: number; t1: number; t2: number; fired: boolean } | null>(null);
  const lpFired = useRef(0);
  const confirmTimer = useRef(0);
  const entryKeyOf = (k: string) => k.split('#')[0];
  const lpClear = () => { const r = lpRef.current; if (r) { clearTimeout(r.t1); clearTimeout(r.t2); } lpRef.current = null; setPressKey(null); };
  const openMenu = (key: string, el: HTMLElement) => {
    const ent = entries.find((x) => x.key === entryKeyOf(key));
    const b0 = box.current?.getBoundingClientRect();
    const mk = ent ? menuKindOf(ent) : null;
    if (!ent || !mk || !b0) return;
    const r = el.getBoundingClientRect();
    setMenu({ key: ent.key, kind: mk, l: r.left - b0.left, t: r.top - b0.top, w: r.width, h: r.height, confirm: null });
  };
  const lpProps = (key: string, hit?: (e: { clientX: number; clientY: number }) => HTMLElement | null) => ({
    onPointerDown: (e: React.PointerEvent) => {
      const ent = entries.find((x) => x.key === entryKeyOf(key));
      if (!ent || !menuKindOf(ent) || (e.pointerType === 'mouse' && e.button !== 0)) return;
      lpClear();
      const el = hit ? hit(e) : (e.currentTarget as HTMLElement);
      if (!el) return;
      const r = { id: e.pointerId, x: e.clientX, y: e.clientY, t1: 0, t2: 0, fired: false };
      r.t2 = window.setTimeout(() => setPressKey(key), LONG_PRESS.feedbackMs);
      r.t1 = window.setTimeout(() => { r.fired = true; lpFired.current = Date.now(); setPressKey(null); try { navigator.vibrate?.(12); } catch { /* no haptics */ } openMenu(key, el); }, LONG_PRESS.ms);
      lpRef.current = r;
    },
    onPointerMove: (e: React.PointerEvent) => { const r = lpRef.current; if (r && r.id === e.pointerId && !isLongPressMove(e.clientX - r.x, e.clientY - r.y)) lpClear(); },
    onPointerUp: () => lpClear(),
    onPointerCancel: () => lpClear(),
    onContextMenu: (e: React.MouseEvent) => { const el = hit ? hit(e) : (e.currentTarget as HTMLElement); if (!el) return; e.preventDefault(); lpClear(); lpFired.current = Date.now(); openMenu(key, el); },
  });
  // my newest bubble sits under the history zone's catcher: the catcher forwards a press that lands ON the bubble
  const bubbleLp = duo && lastE && lastE.side === 'me' ? lpProps(lastE.key, (e) => { const bb = bubbleHost.current?.querySelector('[data-bigbubble]') as HTMLElement | null; if (!bb) return null; const r = bb.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom ? bb : null; }) : null;
  const retractGuard = useRef(false);
  const doRetract = async (ek: string) => {
    const ent = entries.find((x) => x.key === ek);
    setMenu(null);
    if (!ent || !canRetract(ent) || !threadId || !ent.msgId) return;
    retractGuard.current = true; later(() => { retractGuard.current = false; }, 900); // taking a line back is quiet: no speaking camera for the bubble that takes its place
    const rt = replyTimers.current.get(ek); if (rt) { clearTimeout(rt); replyTimers.current.delete(ek); }
    const { list, backup } = retractEntries(entries, ek);
    setEntries(list);
    const r = await retractMessage(api, threadId, ent.msgId);
    if (r.ok) setMsgs((c) => withoutMessage(c, ent.msgId as string));
    else { if (backup) setEntries((c) => restoreEntry(c, backup)); setNotice({ text: 'とりけせなかったよ。もういちど ためしてね', keys: false }); }
  };
  const menuTap = (id: 'unsend' | 'save' | 'report') => {
    if (!menu) return;
    if (id === 'save') { saveItem(menu.key); setMenu(null); return; } // idempotent and harmless: no confirm
    if (menu.confirm !== id) { setMenu({ ...menu, confirm: id }); clearTimeout(confirmTimer.current); confirmTimer.current = window.setTimeout(() => setMenu((m) => (m ? { ...m, confirm: null } : m)), LONG_PRESS.confirmMs); return; }
    clearTimeout(confirmTimer.current);
    if (id === 'unsend') void doRetract(menu.key); else { reportItem(menu.key); setMenu(null); }
  };
  // ---- the history zone: the area above the figures. A vertical drag / wheel there goes back through the talk (it never leaves the chat); momentum after the finger lifts
  const histH = Math.max(120, Math.round(dz.bubbleBottom - dz.listTop + 4));
  const zoneDrag = useRef<{ id: number; y: number; t: number; v: number; moved: boolean } | null>(null);
  const zoneRaf = useRef(0);
  const scrollList = (dy: number) => { const el = listEl.current; if (el) el.scrollTop = dragScrollTop({ scrollTop: el.scrollTop, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }, dy); };
  const openHist = (dy: number) => {
    const nx = onHistDrag(histRef.current, dy);
    if (nx !== histRef.current) { stickBottom.current = true; histRef.current = nx; setHist(nx); }
  };
  useLayoutEffect(() => {
    const el = listEl.current;
    if (!el) return;
    if (hist.open && stickBottom.current) { stickBottom.current = false; el.scrollTop = el.scrollHeight; }
    // closed again: the short strip shows the newest lines (the taller list's scroll position would read as 'scrolled back' in the shorter one and open it again)
    if (!hist.open) { el.scrollTop = el.scrollHeight; pinnedRef.current = true; setPinned(true); }
  }, [hist.open]);
  const zoneDown = (e: React.PointerEvent) => { cancelAnimationFrame(zoneRaf.current); zoneDrag.current = { id: e.pointerId, y: e.clientY, t: e.timeStamp, v: 0, moved: false }; };
  const zoneMove = (e: React.PointerEvent) => {
    const d = zoneDrag.current;
    if (!d || d.id !== e.pointerId) return;
    const dy = e.clientY - d.y, dt = Math.max(1, e.timeStamp - d.t);
    if (Math.abs(dy) > HIST.dragSlop) d.moved = true;
    if (!d.moved) return;
    d.v = d.v * 0.6 + 0.4 * (dy / dt);
    d.y = e.clientY; d.t = e.timeStamp;
    if (!histRef.current.open) { if (dy > 0) openHist(dy + HIST.dragSlop); return; }
    scrollList(dy);
  };
  const zoneUp = (e: React.PointerEvent) => {
    const d = zoneDrag.current; zoneDrag.current = null;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved) { if (!(e.currentTarget as HTMLElement).hasAttribute('data-timeline')) skipReveal(); return; } // a tap on the live bubble area completes the line as before (a tap on the plates has its own handler)
    movedRef.current = false;
    let v = d.v, last = performance.now();
    const tick = (now: number) => { const r = inertiaStep(v, Math.min(48, now - last)); last = now; v = r.v; scrollList(r.dy); if (v !== 0) zoneRaf.current = requestAnimationFrame(tick); };
    if (histRef.current.open && Math.abs(v) > HIST.minV) zoneRaf.current = requestAnimationFrame(tick);
  };
  const zoneWheel = (e: React.WheelEvent) => {
    const nx = onHistWheel(histRef.current, e.deltaY);
    if (nx !== histRef.current) { stickBottom.current = true; histRef.current = nx; setHist(nx); }
    else if (histRef.current.open) scrollList(-e.deltaY);
  };
  useEffect(() => () => cancelAnimationFrame(zoneRaf.current), []);
  const backLatest = () => { const el = listEl.current; if (el && el.scrollHeight - el.clientHeight - el.scrollTop <= HIST.closePx) { histRef.current = closedHist(); setHist(closedHist()); setUnseen(0); return; } if (el) el.scrollTo({ top: el.scrollHeight, behavior: calm ? 'auto' : 'smooth' }); setUnseen(0); if (calm || !el) { histRef.current = closedHist(); setHist(closedHist()); } };
  const edgeH = bubbleOn ? 18 : 56; // a short soft top edge when the list is small (bubble mode)
  const edge = order === 'top' ? `linear-gradient(#000 calc(100% - ${edgeH}px), transparent)` : `linear-gradient(transparent, #000 ${edgeH}px)`;

  return (
    <div ref={box} onPointerDownCapture={(e) => { downPt.current = { x: e.clientX, y: e.clientY }; }} onPointerUpCapture={(e) => { const d = downPt.current; downPt.current = null; movedRef.current = !!d && isScrollMove(d, { x: e.clientX, y: e.clientY }); if (motionOn && !movedRef.current) setSkipN((n) => n + 1); if (!movedRef.current) pvM.current?.skip(); }} data-moonchat data-look-me={p.looks?.me ? lookKeyOf(p.looks.me) : undefined} data-look-friend={p.looks?.friend ? lookKeyOf(p.looks.friend) : undefined} data-motion={motionOn ? 1 : 0} data-phase={phase} data-friend={friendId} data-mood={cur?.plan.mood ?? 'none'} data-net={netDown ? 'down' : 'up'} style={{ position: 'absolute', inset: 0, top: kbInset.top, bottom: kbInset.bottom, overflow: 'hidden', fontFamily: FONT, color: CREAM, background: 'transparent' }}>
      <style>{TYPE_CSS}</style>
      <div aria-hidden data-tint style={{ position: 'absolute', inset: 0, background: cur?.plan.colour ?? 'transparent', opacity: cur && cur.plan.mood !== 'calm' && !calm ? 0.07 : 0, transition: 'opacity 900ms ease, background 900ms ease' }} />
      {p.onClose && <button aria-label="もどる" onClick={p.onClose} style={{ position: 'absolute', left: 12, top: 12, width: 44, height: 44, borderRadius: '50%', border: 'none', background: CREAM, cursor: 'pointer', zIndex: 5 }}><svg width="18" height="18" viewBox="0 0 18 18"><path d="M11 3 L5 9 L11 15" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg></button>}

      {quiet && <div data-quiet role="status" style={{ position: 'absolute', top: netDown ? 46 : 10, left: '50%', transform: 'translateX(-50%)', background: '#1d1633ee', border: `2px solid ${CREAM}66`, borderRadius: 999, padding: '4px 14px', fontSize: 13, zIndex: 8, maxWidth: '86%', textAlign: 'center' }}>{quiet}</div>}
      {entries.some((e) => e.status === 'failed') && (
        // the two-shot hides the history rows where a failed line shows its own retry: one quiet chip says it and retries every failed line, oldest first (same keys: nothing is sent twice)
        <button data-retry-chip onClick={() => entries.filter((e) => e.status === 'failed').forEach((e) => (e.kind === 'cards' && e.cards ? void deliverCards(e.cards, e.key) : retry(e)))} style={{ position: 'absolute', top: (netDown ? 46 : 10) + (quiet ? 36 : 0), left: '50%', transform: 'translateX(-50%)', minHeight: 44, padding: '0 16px', background: CREAM, color: INK, border: `2px solid ${NIGHT}`, borderRadius: 999, fontFamily: FONT, fontSize: 14, fontWeight: 700, zIndex: 8, cursor: 'pointer' }}>おくれなかったよ。もういちど</button>
      )}
      {netDown && <div data-offline role="status" style={{ position: 'absolute', top: 10, left: '50%', transform: 'translateX(-50%)', background: '#1d1633ee', border: `2px solid ${CREAM}66`, borderRadius: 999, padding: '4px 14px', fontSize: 13, zIndex: 8 }}>つながっていません</div>}

      {/* the big bubble sits BEHIND the figure (so its tail seems to come from the head) */}
      {micDebug && <div data-micdebug style={{ position: 'absolute', left: 6, top: 6, zIndex: 40, fontSize: 10, fontFamily: 'ui-monospace, monospace', background: '#000a', color: '#9f9', padding: '2px 6px', borderRadius: 6 }}>mic: {p.mic ?? 'real'}{micBlocked ? ' (blocked)' : ''} · {talking ? 'listening' : 'idle'} · err: {micErr} · starts {speechStats.starts} takes {speechStats.takes} restarts {speechStats.restarts}</div>}
      <style>{`[data-body] [data-typeline]{font-family:'M PLUS Rounded 1c','Zen Maru Gothic',system-ui,sans-serif!important;line-height:1.35!important;letter-spacing:.03em!important}[data-body][data-tight] [data-typeline]{line-height:1.25!important}[data-body] [data-mc-char]{font-weight:700!important;-webkit-text-stroke:.1em #1d1633!important}[data-ghost],[data-ghost] *{animation:none!important}@keyframes mc-note-collapse{0%{opacity:1;max-height:64px}50%{opacity:0;max-height:64px}100%{opacity:0;max-height:0}}@keyframes mc-note-fade{0%{opacity:1}100%{opacity:0}}@keyframes mc-plate-in{0%{opacity:0}100%{opacity:1}}@keyframes mc-bubble-in{0%{opacity:0;transform:scale(.92)}100%{opacity:1;transform:none}}@keyframes mc-slideup{0%{opacity:0;transform:translateY(26px)}100%{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){[data-body]{animation:none!important}}`}</style>
      {lastThem >= 0 && (() => {
        const e = shown[lastThem];
        const kk = pp ? pp.k : 1; // the plan's font (a constant of the screen size): it never changes while a line appears
        // the bubble's shape is decided BEFORE the reveal: all lines of this bubble are in the layout from the start (the ones that have not appeared yet hidden), so it never
        // resizes, re-wraps or moves while the text appears. A long message is several separate bubbles, one after another (pages = bubbles).
        const fullAll = e.full ?? e.chunks;
        const win = curWin;
        const pageLines = pp ? fullAll.slice(win.start, win.end) : fullAll;
        const bFocus = lastSide === 'me' ? 'me' : 'friend'; // the bubble's side follows who it belongs to, not the camera: it stays put for the whole line
        return (
          <div ref={bubbleHost} data-bubble-host data-duo={duo ? dFocus.focus : undefined} data-bubble-key={bubbleKey} onClick={duo ? () => skipReveal() : undefined} style={{ ...(duo ? { position: 'absolute', left: Math.round(Math.min(size.w - bubbleMaxW - 8, Math.max(8, bubbleCx(dz, bFocus) - bubbleMaxW / 2))), bottom: size.h - bubbleBottomY(dz, bFocus), width: bubbleMaxW, height: Math.max(80, bubbleBottomY(dz, bFocus) - (dz.listTop + dz.listH + 4)), maxHeight: dz.bubbleMaxH, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', transition: 'opacity .2s ease', opacity: hist.open ? 0 : 1, pointerEvents: hist.open ? 'none' : 'auto', boxSizing: 'border-box', cursor: 'pointer' } : { position: 'absolute', left: Math.round((size.w - bubbleMaxW) / 2), top: Math.max(T.top + 64 + 8, T.top + T.height - bubbleH), width: bubbleMaxW, height: bubbleH, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', paddingBottom: 26, boxSizing: 'border-box' }), ...(e.kind === 'cards' ? { zIndex: 3, pointerEvents: 'none' as const } : null) }}>
            {/* no tail (owner 12/21): a soft hand-painted shape near the head; sized from the measured text, clear padding all round, grows upward from its base */}
            {e.kind === 'cards' ? (
              <div {...(duo ? lpProps(e.key) : null)} style={{ pointerEvents: 'auto', WebkitTouchCallout: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}>
                <AttachBubble key={bubbleKey} items={e.cards ?? []} variant="bubble" side={e.side} seed={e.key} maxW={Math.min(bubbleMaxW, 262)} delivery={e.side === 'me' ? e.status : undefined} online={!(netDown || p.sim?.offline)} reported={e.reported} opened={e.opened} saved={!!e.cards?.[0] && isSaved(lib, e.cards[0])} saveNote={e.saveNote} onOpen={(it) => openItem(e.key, it)} onSave={() => saveItem(e.key)} onRetry={() => retryCards(e.key)} style={duo && !calm ? { animation: 'mc-bubble-in .26s cubic-bezier(.2,.9,.25,1) .08s both', transformOrigin: '50% 100%' } : undefined} />
              </div>
            ) : (
            <BigBubble key={bubbleKey} kind="blob" fill="#26306b" seed={9} innerStyle={undefined} hug={{ p: pp?.p, pad: pp ? pp.pad : bubblePad, maxW: bubbleMaxW, maxH: duo ? dz.bubbleMaxH : Math.max(120, T.top + T.height - 40), minW: 140, minH: 84 }} style={{ flex: 'none', ...(duo && !calm ? { animation: 'mc-bubble-in .26s cubic-bezier(.2,.9,.25,1) .08s both', transformOrigin: '50% 100%' } : null) }}>
              {pageLines.map((c, k) => {
                const real = e.chunks[win.start + k];
                const line = (cc: Chunk, hide: boolean) => <div key={cc.key + (hide ? '.ph' : '')} data-body data-tight={pp && pp.lh < 1.3 ? '' : undefined} style={{ textWrap: 'pretty', lineBreak: 'strict', visibility: hide ? 'hidden' : undefined }} aria-hidden={hide || undefined}><TypeLine plan={cc.plan} base={(cc.plan.text.length > 22 ? bubbleBase * 0.96 : bubbleBase) * kk} calm={calm} atOnce={calm} rv={rvProp} instant={hide || e.instant || cc.instant} tone={e.side === 'me' ? 'me' : 'them'} /></div>;
                return real ? line(real, false) : line(c, true); // a line that has not appeared yet already holds its place (hidden)
              })}
            </BigBubble>
            )}
          </div>
        );
      })()}
      {duo && !kb && (talking || draft) && (() => {
        // the DRAFT: not yet a bubble (dashed outline, see-through fill, small words), right above the sticker row; x cancels, the pencil / the words edit; after DRAFT_MS it is sent and becomes a solid bubble
        const live = talking;
        const words = live ? liveText : draft?.text ?? '';
        const cpl = Math.max(6, Math.floor((size.w - 24 - 88 - 28) / (15 * 1.04)));
        const btn: React.CSSProperties = { flex: 'none', width: 44, height: 44, borderRadius: '50%', border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, display: 'grid', placeItems: 'center' };
        return (
          <BrushPlate dashed="15 8 9 7 21 9 7 8 13 10 6 9" seed={shelfHash('draft')} fill="rgba(24,28,74,.95)" line="#f3e4c2" r={26} data-draft="" data-state={live ? 'listening' : 'pending'} style={{ position: 'absolute', left: 12, width: size.w - 24, bottom: bottomUi + 10, height: 60, zIndex: 8, boxSizing: 'border-box', animation: calm ? undefined : 'mc-plate-in .2s ease-out both' }}>
            <div style={{ display: 'flex', alignItems: 'center', height: 55 }}>
              <button data-draft-cancel aria-label="とりけし" onClick={() => (live ? onTalkEnd(true) : cancelDraft())} style={btn}>
                <svg width="20" height="20" viewBox="0 0 20 20"><path d="M4.5 4.5 C8 8.2 11.8 11.8 15.5 15.5 M15.5 4.5 C11.8 8.2 8 11.8 4.5 15.5" fill="none" stroke={CREAM} strokeWidth="2.6" strokeLinecap="round" /></svg>
              </button>
              <div data-draft-text onClick={live ? undefined : editDraft} style={{ flex: 1, minWidth: 0, height: 42, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', fontFamily: "'M PLUS Rounded 1c','Zen Maru Gothic',system-ui,sans-serif", fontWeight: 700, fontSize: 15, lineHeight: 1.3, color: '#fff3d4', textAlign: 'center', opacity: words ? 1 : 0.8, cursor: live ? 'default' : 'text' }}>
                <span style={{ display: 'block', maxHeight: 40, overflow: 'hidden', wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>{words ? draftTail(words, cpl, 2) : 'きいているよ…'}</span>
              </div>
              {live ? <span style={{ flex: 'none', width: 44 }} /> : (
                <button data-draft-edit aria-label="なおす" onClick={editDraft} style={btn}>
                  <svg width="20" height="20" viewBox="0 0 20 20"><path d="M3.5 16.5 L4.4 12.4 L13.2 3.6 C14 2.8 15.2 2.8 16 3.6 C16.8 4.4 16.8 5.6 16 6.4 L7.2 15.2 Z" fill="none" stroke={CREAM} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" /></svg>
                </button>
              )}
            </div>
          </BrushPlate>
        );
      })()}
      {menu && (() => {
        const items: { id: 'unsend' | 'save' | 'report'; label: string; sure: string; quiet?: boolean }[] = menu.kind === 'mine'
          ? [{ id: 'unsend', label: '送信を取り消す', sure: 'ほんとうに 取り消す' }]
          : [{ id: 'save', label: 'ブルーナにしまう', sure: '' }, { id: 'report', label: '通報', sure: 'ほんとうに 通報する', quiet: true }];
        const W = 214, H = items.length * 48 + 8, x = Math.max(8, Math.min(size.w - W - 8, menu.l + menu.w - W)), below = menu.t + menu.h + H + 12 < size.h - 12, y = below ? menu.t + menu.h + 6 : Math.max(8, menu.t - H - 6);
        return (
          <div data-unsend-layer onPointerDown={() => setMenu(null)} onContextMenu={(e) => e.preventDefault()} style={{ position: 'absolute', inset: 0, zIndex: 12, touchAction: 'none' }}>
            <BrushPlate seed={shelfHash('unsend-menu')} fill="#fff6de" line={NIGHT} r={20} data-unsend-menu="" data-menu-kind={menu.kind} style={{ position: 'absolute', left: x, top: y, width: W, animation: calm ? undefined : 'mc-bubble-in .16s ease-out both', transformOrigin: below ? '50% 0' : '50% 100%' }}>
              {items.map((it) => (
                <button key={it.id} data-unsend-btn={it.id} data-confirm={menu.confirm === it.id ? 1 : 0} onPointerDown={(e) => e.stopPropagation()} onClick={() => menuTap(it.id)} style={{ display: 'block', width: '100%', minHeight: 48, padding: '0 14px', background: 'none', border: 'none', cursor: 'pointer', fontFamily: FONT, fontWeight: 700, fontSize: it.quiet ? 14 : 16, opacity: it.quiet && menu.confirm !== it.id ? 0.7 : 1, color: menu.confirm === it.id ? '#b3341f' : NIGHT }}>{menu.confirm === it.id ? it.sure : it.label}</button>
              ))}
            </BrushPlate>
          </div>
        );
      })()}
      {duo && !kb && !talking && !draft && (attach.tray.items.length > 0 || attach.busy > 0 || attach.tray.note) && (() => {
        // the phone items are a DRAFT too (dashed brush outline, small thumbnails): the x throws them away, the brush-ring send button sends (no auto-send: a picture is not sent by surprise)
        const items = attach.tray.items, note = attach.tray.note ? REJECT_JA[attach.tray.note] : attach.state.note;
        const btn: React.CSSProperties = { flex: 'none', width: 46, height: 46, border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, display: 'grid', placeItems: 'center' };
        return (
          <div data-attach-draft-wrap style={{ position: 'absolute', left: 12, width: size.w - 24, bottom: bottomUi + 10, zIndex: 8 }}>
            <style>{ATTACH_BTN_CSS}</style>
            {note && <div data-attach-note style={{ textAlign: 'center', fontSize: 13, fontFamily: FONT, color: CREAM, marginBottom: 6 }}><span style={{ background: '#1d1633ee', border: `2px solid ${CREAM}66`, borderRadius: 999, padding: '3px 12px' }}>{note}</span></div>}
            <BrushPlate dashed="15 8 9 7 21 9 7 8 13 10 6 9" seed={shelfHash('attach-draft')} fill="rgba(24,28,74,.95)" line="#f3e4c2" r={26} data-attach-draft="" style={{ height: 64, boxSizing: 'border-box', animation: calm ? undefined : 'mc-plate-in .2s ease-out both' }}>
              <div style={{ display: 'flex', alignItems: 'center', height: 59 }}>
                <button data-attach-cancel aria-label="とりけし" onClick={() => attach.clear()} style={btn}><svg width="20" height="20" viewBox="0 0 20 20"><path d="M4.5 4.5 C8 8.2 11.8 11.8 15.5 15.5 M15.5 4.5 C11.8 8.2 8 11.8 4.5 15.5" fill="none" stroke={CREAM} strokeWidth="2.6" strokeLinecap="round" /></svg></button>
                <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, overflow: 'visible' }}>
                  {items.map((it) => (
                    <span key={it.id} data-attach-item={it.kind} style={{ position: 'relative', width: 44, height: 44, flex: 'none' }}>
                      <span style={{ position: 'absolute', inset: 0, borderRadius: 11, overflow: 'hidden', border: `3px solid ${CREAM}`, boxSizing: 'border-box', background: '#4a78c8' }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {it.thumb && <img src={it.thumb} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
                      </span>
                      {it.kind === 'video' && <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" style={{ position: 'absolute', left: 13, top: 13 }}><circle cx="12" cy="12" r="10.5" fill={NIGHT} stroke={CREAM} strokeWidth="2" /><path d="M9.6 7.6 L16.4 12 L9.6 16.4 Z" fill={CREAM} /></svg>}
                      <button data-attach-remove aria-label="はずす" onClick={() => attach.remove(it.id)} style={{ position: 'absolute', right: -20, top: -20, width: 44, height: 44, border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', display: 'grid', placeItems: 'center' }}><svg width="20" height="20" viewBox="-1 -1 24 24" style={{ overflow: 'visible' }} aria-hidden><circle cx="11" cy="11" r="10" fill={CREAM} stroke={NIGHT} strokeWidth="2" /><path d="M7 7.3 C9.2 9.5 12.6 12.8 15 15 M15 7 C12.8 9.4 9.4 12.6 7 15" stroke={NIGHT} strokeWidth="2.2" strokeLinecap="round" fill="none" /></svg></button>
                    </span>
                  ))}
                  {Array.from({ length: attach.busy }, (_, i) => <span key={`b${i}`} data-attach-busy style={{ width: 44, height: 44, borderRadius: 11, border: `3px dashed ${CREAM}88`, boxSizing: 'border-box', flex: 'none', opacity: 0.8, animation: calm ? undefined : 'mc-plate-in .6s ease-in-out infinite alternate' }} />)}
                </div>
                <button data-attach-send aria-label="おくる" disabled={!attach.state.ok} onClick={attach.send} style={{ ...btn, cursor: attach.state.ok ? 'pointer' : 'default' }}><BtnArt kind="send" size={46} glyph={planeGlyph} state={attach.state.ok ? 'idle' : 'disabled'} calm={calm} /></button>
              </div>
            </BrushPlate>
          </div>
        );
      })()}
      <MediaViewer item={viewer} onClose={() => setViewer(null)} />
      {ghost && <BubbleGhost key={ghost.id} g={ghost} reduced={prefersReduced()} onDone={() => setGhost(null)} />}
      {/* the speaker STANDS on the floor line: the picture's bottom is the feet, a flat soft shadow under them */}
      {duo && (() => {
        // the two-shot: both figures on one floor line, a little turned toward each other; the speaker is enlarged (CSS transforms about the feet, flat tint for the listener, no transparency)
        const fromRect = p.align ? { cx: G.feetX, bottom: G.floorY, h: G.figH } : null;
        const origin = `50% ${(feetFrac * 100).toFixed(1)}%`;
        const poses = duoPoses(dz, settled ? dFocus.focus : 'none');
        const seam = !!p.heroBeside && !!p.align; // the 3D pair already stands on the slots: nothing slides, flips or fades in
        const tr = (who: 'friend' | 'me') => (!settled && who === 'friend' && fromRect && !seam ? handoverTransform(dz, fromRect) : poseCss(who, poses[who]));
        const trans = (cutover: boolean) => (calm || !settled ? 'none' : `transform ${cutover ? 350 : FOCUS.moveMs}ms cubic-bezier(.2,.9,.25,1), filter ${FOCUS.moveMs}ms ease, opacity 300ms ease`);
        const box = (who: 'friend' | 'me'): React.CSSProperties => ({ position: 'absolute', left: dz.slot[who] - dz.figW / 2, top: dz.floorY - dz.figH * feetFrac, width: dz.figW, height: dz.figH, transformOrigin: origin, transform: tr(who), transition: trans(false), zIndex: dFocus.focus === who ? 3 : 2 });
        const shadow = <div aria-hidden data-ground-shadow style={{ position: 'absolute', left: '14%', right: '14%', bottom: (1 - feetFrac) * dz.figH - dz.figH * 0.03, height: dz.figH * 0.06, borderRadius: '50%', background: '#0b0820', opacity: 0.42 }} />;
        return (
          <div data-duo-cam="hybrid" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', transformOrigin: `${size.w / 2}px ${dz.floorY}px`, transform: settled ? camCss(poses.cam) : 'none', transition: calm || !settled ? 'none' : `transform ${DOLLY.ms}ms cubic-bezier(.4,0,.2,1)` }}>
            <div data-duo-figure="friend" onClick={() => { if (cur) setCur({ ...cur, key: `${cur.key.split('.')[0]}.${Date.now()}` }); }} style={{ ...box('friend'), opacity: hidden ? 0 : 1, cursor: 'pointer', pointerEvents: 'auto' }}>
              {shadow}
              <div data-flip={needsFlip(friendId, 'left') ? 1 : 0} style={{ width: '100%', height: '100%', transform: (settled || seam) && needsFlip(friendId, 'left') ? 'scaleX(-1)' : 'none', transition: calm || seam ? 'none' : 'transform 280ms ease' }}>
              <FlatFigure id={friendId} h={dz.figH} plan={cur?.plan ?? null} lineKey={cur?.key ?? 'none'} mouth={p.mouth ?? false} calm={calm} stickers={p.stickers ?? null} skipMotion={skipN} onMotion={setMotionOn} mc={p.looks?.friend?.mc ?? previewForFriend(friendId)} acc={p.looks?.friend?.acc ?? null} figureUrl={p.looks?.friend?.figureUrl ?? null} pending={lookPending(p.looks, 'friend')} />
              </div>
            </div>
            <div data-duo-figure="me" style={{ ...box('me'), opacity: settled || seam ? 1 : 0, ...(settled || seam ? null : { transform: `${tr('me')} translateX(40px)` }), transition: calm || seam ? 'none' : `transform ${FOCUS.moveMs}ms cubic-bezier(.2,.9,.25,1), filter ${FOCUS.moveMs}ms ease, opacity 300ms ease` }}>
              {shadow}
              <div data-flip={needsFlip(p.myFigureId ?? 'e01', 'right') ? 1 : 0} style={{ width: '100%', height: '100%', transform: needsFlip(p.myFigureId ?? 'e01', 'right') ? 'scaleX(-1)' : 'none' }}>
              <FlatFigure id={p.myFigureId ?? 'e01'} h={dz.figH} plan={duoMe?.rp ?? null} lineKey={duoMe?.key ?? 'none'} mouth={false} calm={calm} stickers={p.myPack ?? null} mc={p.looks?.me?.mc ?? previewForMe()} acc={p.looks?.me?.acc ?? null} figureUrl={p.looks?.me?.figureUrl ?? null} pending={lookPending(p.looks, 'me')} />
              </div>
            </div>
          </div>
        );
      })()}
      {!duo && (
      <div data-tap-figure data-floor={Math.round(floorY)} onClick={() => { if (cur) setCur({ ...cur, key: `${cur.key.split('.')[0]}.${Date.now()}` }); }} style={{ position: 'absolute', left: figLeft, top: figTop, width: figW, height: figH, transition: `transform ${cut ? CUTOVER_MS : 650}ms cubic-bezier(.2,.9,.25,1)${pv ? '' : `, opacity ${cut ? CUTOVER_MS : 300}ms ease`}`, transformOrigin: '50% 100%', cursor: 'pointer', ...figStyle, opacity: figStyle.opacity }}>
        <div aria-hidden data-ground-shadow style={{ position: 'absolute', left: '14%', right: '14%', bottom: (1 - feetFrac) * figH - figH * 0.03, height: figH * 0.06, borderRadius: '50%', background: '#0b0820', opacity: 0.42 }} />
        <FlatFigure id={friendId} h={figH} plan={cur?.plan ?? null} lineKey={cur?.key ?? 'none'} mouth={p.mouth ?? false} calm={calm} stickers={p.stickers ?? null} skipMotion={skipN} onMotion={setMotionOn} mc={p.looks?.friend?.mc ?? previewForFriend(friendId)} acc={p.looks?.friend?.acc ?? null} figureUrl={p.looks?.friend?.figureUrl ?? null} pending={lookPending(p.looks, 'friend')} />
        {cut && !calm && <CutDabs />}
      </div>
      )}

      {duo && <div aria-hidden data-hist-backdrop style={{ position: 'absolute', left: 0, top: 0, width: size.w, height: histH + 10, background: 'linear-gradient(rgba(7,9,28,.82), rgba(7,9,28,.7) 80%, rgba(7,9,28,0))', opacity: hist.open ? 1 : 0, transition: calm ? 'none' : 'opacity .24s ease', pointerEvents: 'none', zIndex: 2 }} />}
      {duo && !hist.open && <div data-history-zone onPointerDown={(e) => { zoneDown(e); bubbleLp?.onPointerDown(e); }} onPointerMove={(e) => { zoneMove(e); bubbleLp?.onPointerMove(e); }} onPointerUp={(e) => { zoneUp(e); bubbleLp?.onPointerUp(); }} onPointerCancel={() => { zoneDrag.current = null; bubbleLp?.onPointerCancel(); }} onContextMenu={bubbleLp?.onContextMenu} onWheel={zoneWheel} style={{ position: 'absolute', left: 0, top: 0, width: size.w, height: histH, zIndex: 2, touchAction: 'none' }} />}
      {/* ONE vertical chronological timeline in the upper part of the screen (the dark sky): oldest at the top, newest at the bottom (auto-scrolls; scroll up for the past); your lines right, the friend's left; no bubbles; the top edge fades */}
      <div data-timeline onPointerDownCapture={() => { fingerDown.current = true; }} onPointerUpCapture={() => { fingerDown.current = false; }} onPointerCancelCapture={() => { fingerDown.current = false; }} data-history={duo ? (hist.open ? 'open' : 'closed') : undefined} data-order={order} ref={listEl} {...(duo && !hist.open ? { onPointerDown: zoneDown, onPointerMove: zoneMove, onPointerUp: zoneUp, onWheel: zoneWheel } : null)} onScroll={onList} onClick={() => { if (Date.now() - lpFired.current < 600) return; if (movedRef.current) { movedRef.current = false; return; } skipReveal(); }} style={{ position: 'absolute', left: duo ? 12 : T.left, top: duo ? dz.listTop : T.top, width: duo ? size.w - 24 : T.width, height: duo ? (hist.open ? histH : dz.listH) : Math.max(bubbleH ? 84 : 0, T.height - (bubbleH ? bubbleH + 8 : 0)), overflowY: 'auto', overflowX: 'hidden', padding: order === 'top' ? '2px 4px 56px' : `${edgeH}px 4px 6px`, display: 'flex', flexDirection: 'column', maskImage: edge, WebkitMaskImage: edge, opacity: hidden || cut ? 0 : 1, transition: duo && hist.open ? 'height .24s cubic-bezier(.2,.9,.25,1), opacity 300ms' : 'opacity 300ms', zIndex: duo && hist.open ? 4 : 3, overscrollBehavior: 'contain', touchAction: duo && !hist.open ? 'none' : 'pan-y', WebkitOverflowScrolling: 'touch', userSelect: duo ? 'none' : undefined, WebkitUserSelect: duo ? 'none' : undefined }}>
        <div ref={contentEl} data-timeline-content style={{ display: 'flex', flexDirection: 'column', flexShrink: 0, minHeight: '100%', justifyContent: order === 'bottom' ? 'flex-end' : 'flex-start' }}>
        {order === 'top' && !duo && talking && liveText && <TimelineRow live side="me" compact={compact} base={myBase}><TypeLine plan={renderPlan({ text: liveText, speaker: { id: ME } })} base={myBase} calm instant tone="me" /></TimelineRow>}
        {order === 'top' && !duo && talking && !liveText && <div data-live style={{ fontSize: 18, padding: '6px 0', textAlign: 'right', WebkitTextStroke: `0.3em ${NIGHT}`, paintOrder: 'stroke fill' }}>きいているよ…</div>}
        {empty && <div data-empty style={{ fontSize: compact ? 18 : 24, opacity: 0.85, padding: '6px 0', WebkitTextStroke: `0.28em ${NIGHT}`, paintOrder: 'stroke fill', textShadow: `0 0.07em 0 ${NIGHT}` }}>はなしかけてみよう</div>}
        {shown.flatMap((e, ix) => {
          if (ix === lastThem && !duo) return []; // shown in the big bubble below
          // duo: every bubble that has left the screen is a plate of its own (a long message = one plate per bubble); the newest message gives only its earlier bubbles
          if (e.retracted) {
            const ph = notePhase(e, nowTs);
            if (ph === 'gone' || ph == null) return []; // gone from the list (the entry stays in the model)
            return [(
              <div key={e.key} data-plate={e.key} data-retracted={ph} style={ph === 'collapsing' ? { overflow: 'hidden', animation: `${prefersReduced() ? 'mc-note-fade' : 'mc-note-collapse'} ${prefersReduced() ? 160 : RETRACT_COLLAPSE_MS}ms ease both` } : undefined}>
                <TimelineRow side={e.side} compact={compact} base={oldBase} dataKey={e.key}>
                  <BrushPlate seed={shelfHash(e.key)} fill="rgba(24,19,56,.4)" line="#8a8fbd88" style={{ minWidth: 0, padding: compact ? '4px 12px' : '6px 16px', boxSizing: 'border-box' }}>
                    <span style={{ fontSize: Math.round(oldBase * 0.82), opacity: 0.72, fontWeight: 700 }}>送信を取り消しました</span>
                  </BrushPlate>
                </TimelineRow>
              </div>
            )];
          }
          if (duo && e.kind === 'cards') {
            if (ix === lastThem && !hist.open) return []; // it is the bubble on screen
            const pk0 = `${e.key}#0`;
            return [(
              <div key={pk0} data-plate={pk0} {...lpProps(pk0)} style={{ WebkitTouchCallout: 'none', userSelect: 'none', WebkitUserSelect: 'none', transition: 'transform .14s ease', transform: pressKey === pk0 ? 'scale(.96)' : undefined, animation: calm ? undefined : 'mc-plate-in .36s ease-out both' }}>
                <TimelineRow side={e.side} compact={compact} base={oldBase} dataKey={e.key}>
                  <AttachBubble items={e.cards ?? []} variant="plate" side={e.side} seed={e.key} reported={e.reported} saved={!!e.cards?.[0] && isSaved(lib, e.cards[0])} onOpen={(it) => openItem(e.key, it)} />
                </TimelineRow>
              </div>
            )];
          }
          const slices: ({ start: number; end: number; page: number } | null)[] = duo && e.kind === 'text' ? (plateRows[ix] ?? []).filter((x) => x.end > x.start) : [null];
          return slices.map((sl) => {
          const chunksP = sl ? e.chunks.slice(sl.start, sl.end) : e.chunks;
          const pk = sl ? `${e.key}#${sl.page}` : e.key;
          const mineE = e.side === 'me';
          const b = mineE ? myBase : base;
          const old = lastThem >= 0 && !mineE && ix < lastThem;
          const listed = bubbleOn; // bubble mode: the list is small text on dark plates; legacy mode: the old floating text on a softer scrim
          return (
            <div key={pk} data-plate={pk} {...(duo && mineE ? lpProps(pk) : null)} style={{ ...(listed && !calm && (old || mineE) ? { animation: duo ? 'mc-plate-in .36s ease-out both' : 'mc-slideup .2s ease-out both' } : null), ...(duo && mineE ? { WebkitTouchCallout: 'none', userSelect: 'none', WebkitUserSelect: 'none', transition: 'transform .14s ease', transform: pressKey === pk ? 'scale(.96)' : undefined } : null) }}>
            <TimelineRow side={e.side} compact={compact} base={b} status={e.status} dataKey={e.key}>
              {e.status === 'failed' && <button data-retry onClick={() => retry(e)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flex: 'none', background: 'none', border: 'none', cursor: 'pointer', color: CREAM, fontFamily: FONT, padding: 0, minHeight: 44 }}><svg width="26" height="26" viewBox="0 0 26 26"><circle cx="13" cy="13" r="12" fill="#e8573d" stroke={NIGHT} strokeWidth="2" /><path d="M13 6 L13 15" stroke="#fff" strokeWidth="3" strokeLinecap="round" /><circle cx="13" cy="19.5" r="1.8" fill="#fff" /></svg><span style={{ fontSize: 13, WebkitTextStroke: `0.3em ${NIGHT}`, paintOrder: 'stroke fill' }}>もういちど</span></button>}
              {e.kind === 'cards' && e.cards ? <WorkCardView items={e.cards} side={mineE ? 'me' : 'them'} base={compact ? 15 : 18} onOpen={cardPv.open} /> : e.kind === 'image' && e.src ? <FloatPic src={e.src} h={compact ? 100 : 140} tilt={mineE ? 1.5 : -1.5} /> : (
                <BrushPlate seed={shelfHash(pk)} fill={listed ? 'rgba(24,19,56,.82)' : 'rgba(24,19,56,.5)'} line={listed ? '#8a8fbd' : 'transparent'} data-body={listed ? '' : undefined} style={{ minWidth: 0, opacity: e.status === 'sending' ? 0.7 : 1, padding: listed ? (compact ? '5px 12px' : '7px 16px') : (compact ? '2px 10px' : '3px 14px'), boxSizing: 'border-box', maxWidth: '100%' }}>
                  {chunksP.map((c) => <div key={c.key}><TypeLine plan={c.plan} base={listed ? oldBase : (c.plan.text.length > 22 && !mineE ? base * 0.9 : b)} calm={calm || mineE} atOnce={calm} rv={rvProp} instant={e.instant || c.instant || (lastThem >= 0 && !mineE && shown.indexOf(e) < lastThem)} tone={mineE ? 'me' : 'them'} /></div>)}
                </BrushPlate>
              )}
              {e.undo && <button data-undo onClick={() => void retract(e)} style={{ flex: 'none', minHeight: 44, padding: '0 14px', borderRadius: 999, border: `2px solid ${CREAM}`, background: '#1d1633ee', color: CREAM, fontFamily: FONT, fontSize: 14, cursor: 'pointer' }}>なおす</button>}
            </TimelineRow>
            </div>
          );
          });
        })}
        {order === 'bottom' && !duo && talking && liveText && <TimelineRow live side="me" compact={compact} base={myBase}><TypeLine plan={renderPlan({ text: liveText, speaker: { id: ME } })} base={myBase} calm instant tone="me" /></TimelineRow>}
        {order === 'bottom' && !duo && talking && !liveText && <div data-live style={{ fontSize: 18, padding: '6px 0', textAlign: 'right', WebkitTextStroke: `0.3em ${NIGHT}`, paintOrder: 'stroke fill' }}>きいているよ…</div>}
        </div>
      </div>
      {duo && hist.open && (
        <button data-jump data-hist-latest aria-label="いちばん あたらしい ところへ" onClick={backLatest} style={{ position: 'absolute', right: 14, top: Math.max(8, histH - 54), width: 44, height: 44, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer', zIndex: 6 }}>
          <BtnArt kind="cancel" size={44} glyph={({ color }) => <path d="M5.5 9.2 C8.4 12 10.2 14 12 15.8 C13.8 14 15.6 12 18.5 9.2" fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />} calm={calm} />
          {unseen > 0 && <span data-unseen style={{ position: 'absolute', right: -8, top: -8, display: 'inline-flex' }}><UnreadMark n={unseen} scale={0.55} /></span>}
        </button>
      )}
      {!duo && !pinned && (
        <button data-jump aria-label="いちばん あたらしい ところへ" onClick={jump} style={{ position: 'absolute', left: T.left + T.width - 52, top: order === 'top' ? T.top + 4 : T.top + T.height - 52, width: 48, height: 48, borderRadius: '50%', border: `2px solid ${CREAM}aa`, background: '#1d1633ee', cursor: 'pointer', padding: 0, display: 'grid', placeItems: 'center', zIndex: 6 }}>
          <svg width="18" height="18" viewBox="0 0 14 14" style={{ transform: order === 'top' ? undefined : 'rotate(180deg)' }}><path d="M2 9 L7 4 L12 9" fill="none" stroke={CREAM} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          {unseen > 0 && <span data-unseen style={{ position: 'absolute', right: -10, top: -10, display: 'inline-flex' }}><UnreadMark n={unseen} scale={0.55} /></span>}
        </button>
      )}

      {/* the live words while you talk, and the notices */}
      {notice && (
        <div data-notice role="status" style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: bottomUi + 14, maxWidth: Math.min(size.w - 24, 420), background: '#1d1633f2', border: `2px solid ${CREAM}77`, borderRadius: 16, padding: '8px 14px', fontSize: 14, lineHeight: 1.45, zIndex: 9, display: 'flex', gap: 10, alignItems: 'center' }}>
          <span>{notice.text}{notice.alt && <><br /><span style={{ opacity: 0.85, fontSize: 13 }}>{notice.alt}</span></>}</span>
          {notice.retry && <button data-notice-retry onClick={retryMic} style={{ flex: 'none', minHeight: 44, padding: '0 12px', borderRadius: 999, border: `2px solid ${CREAM}`, background: 'transparent', color: CREAM, fontFamily: FONT, fontSize: 13, cursor: 'pointer' }}>もういちど ためす</button>}
          {notice.keys && <button data-notice-kb onClick={() => { setKb(true); setNotice(null); }} style={{ flex: 'none', minHeight: 44, padding: '0 12px', borderRadius: 999, border: 'none', background: CREAM, color: NIGHT, fontFamily: FONT, fontSize: 13, cursor: 'pointer' }}>キーボード</button>}
        </div>
      )}
      <Composer compactTray={duoQ && size.w < 760}
        layout={layout}
        w={size.w}
        h={size.h}
        pack={p.myPack ?? null}
        sel={selOk}
        setSel={onSel}
        kb={kb}
        setKb={setKb}
        text={text}
        setText={setText}
        inputRef={inputRef}
        onBarExtra={setBarExtra}
        onSendText={submit}
        onStripPick={onStripPick}
        strip={{ chosen: textMarks.length ? textMarks[textMarks.length - 1].slot : kbCur }}
        segments={segments}
        talking={talking}
        cancelling={false}
        onTalkStart={onTalkStart}
        onTalkEnd={onTalkEnd}
        micStyle={micStyle}
        liveText={liveText}
        leftTools={p.leftTools}
        micBlocked={micBlocked}
        onBlocked={() => { if (micBlocked) showNotice('unsupported'); else { setHint(true); later(() => setHint(false), 3500); } }}
        hint={hint}
        calm={calm}
        onBluena={real && !bluenaIsCore() ? undefined : () => setSheet(true)}
        attach={real && !imgOpen ? undefined : attach}
        hideAttachTray={duo}
      >
        {[...text].length > MAX_TEXT * 0.9 && <span data-count style={{ position: 'absolute', right: 80, bottom: bottomUi + 4, fontSize: 11, opacity: 0.8 }}>{MAX_TEXT - [...text].length}</span>}
      </Composer>

      {!duo && <b style={{ position: 'absolute', left: figLeft + figW / 2, transform: 'translateX(-50%)', top: Math.max(8, figTop - 30), fontSize: 16, pointerEvents: 'none', color: CREAM, WebkitTextStroke: `4px ${NIGHT}`, paintOrder: 'stroke fill', display: 'flex', gap: 6, alignItems: 'center' }}>{name}{unread > 0 && <span data-unread={unread} style={{ WebkitTextStroke: '0', display: 'inline-flex' }}><UnreadMark n={unread} scale={0.62} /></span>}</b>}

      {pv && !duo && <OwnPreview machine={getPv()} plan={pv.plan} rp={pv.rp} lineKey={pv.key} host={box.current} figId={p.myFigureId ?? 'e01'} look={p.looks?.me ?? null} pack={p.myPack ?? null} name="あなた" calm={calm} geo={bubbleGeom({ w: size.w, h: size.h, bottomUi })} base={base} onDone={() => setPv(null)} />}

      {!(p.chrome ?? !compact) && (
        // the one simple sound setting for everyone (the lab chrome below has its own): the babble on / off, saved on this device
        <button data-babble-toggle={babbleOn ? 'on' : 'off'} aria-pressed={babbleOn} aria-label="おと" onClick={toggleBabble} style={{ position: 'absolute', right: 12, top: 12, minWidth: 44, height: 44, padding: '0 12px', borderRadius: 999, border: `2px solid ${CREAM}`, background: babbleOn ? CREAM : 'rgba(0,0,0,0.25)', color: babbleOn ? INK : CREAM, fontFamily: FONT, fontSize: 13, cursor: 'pointer', zIndex: 5, WebkitTapHighlightColor: 'transparent' }}>{babbleOn ? 'おと' : 'おと ×'}</button>
      )}
      {(p.chrome ?? !compact) && (
        <div data-lab-chrome style={{ position: 'absolute', right: 10, top: 8, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end', maxWidth: compact ? '70%' : '56%', zIndex: 6, fontSize: 12 }}>
          {FRIEND_IDS.map((id) => (
            <button key={id} data-pick={id} aria-label={NAMES[id]} onClick={() => setFriendId(id)} style={{ width: 28, height: 28, borderRadius: '50%', border: `2px solid ${id === friendId ? CREAM : 'transparent'}`, padding: 0, background: `#f3e4c2 url(/lab/chibi2d/${id}-t.webp) 50% 3%/210% auto no-repeat`, cursor: 'pointer' }} />
          ))}
          <button data-mic-style={micStyle} onClick={() => setMicStyle(MIC_STYLES[(MIC_STYLES.indexOf(micStyle) + 1) % MIC_STYLES.length])} style={{ padding: '3px 8px', borderRadius: 999, border: `2px solid ${CREAM}`, background: 'transparent', color: CREAM, fontFamily: FONT, fontSize: 12, cursor: 'pointer' }}>マイク：{MIC_STYLE_JA[micStyle]}</button>
          <button data-babble-toggle={babbleOn ? 'on' : 'off'} onClick={toggleBabble} style={{ padding: '3px 8px', borderRadius: 999, border: `2px solid ${CREAM}`, background: babbleOn ? CREAM : 'transparent', color: babbleOn ? NIGHT : CREAM, fontFamily: FONT, fontSize: 12, cursor: 'pointer' }}>{babbleOn ? 'おと：あり' : 'おと：なし'}</button>
          <button data-voice-toggle={voiceOn ? 'on' : 'off'} onClick={toggleVoice} style={{ padding: '3px 8px', borderRadius: 999, border: `2px solid ${CREAM}`, background: voiceOn ? CREAM : 'transparent', color: voiceOn ? NIGHT : CREAM, fontFamily: FONT, fontSize: 12, cursor: 'pointer' }}>{voiceOn ? 'こえ：あり' : 'こえ：なし'}</button>
          {p.voiceLab && <button data-voice-sheet-open onClick={() => setVoiceSheet((v) => !v)} style={{ padding: '3px 8px', borderRadius: 999, border: `2px solid ${CREAM}`, background: 'transparent', color: CREAM, fontFamily: FONT, fontSize: 12, cursor: 'pointer' }}>こえの設定</button>}
          <button data-own-toggle={ownOn ? 'on' : 'off'} onClick={() => setOwnOn(!ownOn)} style={{ padding: '3px 8px', borderRadius: 999, border: `2px solid ${CREAM}`, background: ownOn ? CREAM : 'transparent', color: ownOn ? NIGHT : CREAM, fontFamily: FONT, fontSize: 12, cursor: 'pointer' }}>{ownOn ? 'じぶんの見え方：する' : 'じぶんの見え方：しない'}</button>
          {(['normal', 'reduced'] as const).map((v) => (
            <button key={v} data-effects={v} onClick={() => setFx(v)} style={{ padding: '3px 8px', borderRadius: 999, border: `2px solid ${CREAM}`, background: effects === v ? CREAM : 'transparent', color: effects === v ? NIGHT : CREAM, fontFamily: FONT, fontSize: 12, cursor: 'pointer' }}>{v === 'normal' ? 'エフェクト：ふつう' : 'ひかえめ'}</button>
          ))}
        </div>
      )}
      <BabbleDebug />
      <BluenaSheet open={sheet} w={size.w} onSend={(it) => void sendCards(it)} onClose={() => setSheet(false)} />
      <CardPreview item={cardPv.it} onClose={cardPv.close} />
      {p.voiceLab && voiceSheet && <VoiceSheet ids={FRIEND_IDS} names={NAMES} queue={vq.current} tune={tune} onTune={setTune} onClose={() => setVoiceSheet(false)} initial={friendId} />}
    </div>
  );
}

/** one row of the timeline: your own lines carry a small soft marker and a different soft colour (TypeLine tone 'me'); the friend's are in the main light colour */

type Rect = { l: number; t: number; w: number; h: number };
const prefersReduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/** the bubble that just made way: a copy of it flies up from its place and shrinks into its history plate (opacity out in the second half) */
function BubbleGhost({ g, reduced, onDone }: { g: { id: number; node: HTMLElement; from: Rect; to: Rect | null }; reduced: boolean; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || el.firstChild === g.node) return;
    g.node.style.position = 'absolute'; g.node.style.left = '0'; g.node.style.top = '0'; g.node.style.margin = '0'; g.node.style.visibility = 'visible';
    el.appendChild(g.node);
  }, [g.node]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !g.to) return;
    const dx = g.to.l - g.from.l, dy = g.to.t - g.from.t, sx = g.to.w / g.from.w, sy = g.to.h / g.from.h;
    const kf: Keyframe[] = reduced
      ? [{ opacity: 1 }, { opacity: 0 }]
      : [{ transform: 'translate(0,0) scale(1,1)', opacity: 1, offset: 0 }, { opacity: 1, offset: 0.55 }, { transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})`, opacity: 0, offset: 1 }];
    const a = el.animate(kf, { duration: reduced ? 160 : 420, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
    a.onfinish = onDone;
    return () => { a.cancel(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.to]);
  return <div ref={ref} data-ghost style={{ position: 'absolute', left: g.from.l, top: g.from.t, width: g.from.w, height: g.from.h, transformOrigin: '0 0', pointerEvents: 'none', zIndex: 4 }} />;
}

function TimelineRow({ side, compact, base, status, dataKey, live, children }: { side: 'them' | 'me'; compact: boolean; base: number; status?: string; dataKey?: string; live?: boolean; children: React.ReactNode }) {
  const me = side === 'me';
  return (
    <div data-entry={dataKey} data-side={side} data-status={status} data-live={live ? 1 : undefined} style={{ display: 'flex', justifyContent: me ? 'flex-end' : 'flex-start', margin: compact ? '0 0 10px' : '0 0 14px', flex: 'none' }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', justifyContent: me ? 'flex-end' : 'flex-start', maxWidth: me ? `${OWN_MAX * 100}%` : '100%', minWidth: 0 }}>
        {children}
      </div>
    </div>
  );
}

/** a picture sent in the chat, in the timeline (flat cream edge, a little tilt; no frame plate) */
function FloatPic({ src, h, tilt }: { src: string; h: number; tilt: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img data-floatpic src={src} alt="" draggable={false} style={{ height: h, maxWidth: '100%', objectFit: 'cover', borderRadius: 10, border: `4px solid ${CREAM}`, boxShadow: `0 4px 0 ${NIGHT}88`, transform: `rotate(${tilt}deg)`, display: 'block' }} />
  );
}

/** a few flat white brush dabs that scatter as the 2D figure takes over from the 3D one (no glow, no blur) */
function CutDabs() {
  const pts = [[12, 20, 18], [84, 14, 14], [20, 52, 12], [90, 48, 20], [50, 6, 16], [70, 70, 12], [8, 78, 14]];
  return (
    <>
      {pts.map(([x, y, s], i) => (
        <svg key={i} aria-hidden width={s * 2} height={s * 2} viewBox="-10 -10 20 20" style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, pointerEvents: 'none', overflow: 'visible' }}>
          <path data-mc-anim d="M0 -9 L3 -3 L9 0 L3 3 L0 9 L-3 3 L-9 0 L-3 -3 Z" fill="#fff" style={{ transformBox: 'fill-box', transformOrigin: 'center', animation: `mc-dab ${CUTOVER_MS}ms ease-out ${i * 40}ms 1 both` }} />
        </svg>
      ))}
    </>
  );
}
