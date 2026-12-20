'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatApi, ChatMessage } from '@/lib/core/chat/types';
import { lightMode } from '@/lib/perf/lightMode';
import { autoSlot, metaOf, renderPlan, type Mark, type RenderPlan } from '@/lib/moonchat/adapter';
import { chunkText } from '@/lib/moonchat/chunks';
import { FRIEND_IDS } from '@/lib/moonchat/faceBoxes';
import { autoStickerId, orderedSlots, packUrls, usablePack, type StickerPack } from '@/lib/moonchat/stickers';
import { Dictation, currentMicEnv, fakeRecognizer, recognizerCtor, speechAvailability, type RecognizerCtor } from '@/lib/moonchat/speech';
import { micAdvice, type MicFault } from '@/lib/mic/core';
import { ME, NAMES, OPENING, PICS, buildChatWorld, replyTo, type ChatWorld } from '@/lib/moonchat/world';
import { speakSeconds } from '@/lib/moonchat/mouth';
import type { FlapMode } from '@/lib/moonchat/flap';
import { Composer, composerMetrics, type Layout, type StickerMode } from './Composer';
import { FlatFigure } from './FlatFigure';
import { FONT, TYPE_CSS, TypeLine } from './TypeLine';

/**
 * The Moon's 1-1 expressive chat (lab, stage 1c). An OVERLAY on the plaza: transparent, no bubbles, no plate, no mood backdrop.
 *   - the friend's lines FLOAT beside the figure (manga typography, light letters with a dark flat edge); long messages come as short
 *     chunks at the voice's pace; older lines drift up and fade; pull the text layer (drag / wheel / the little handle) to read the whole
 *     history; pictures float too; your own lines float lower on the other side
 *   - the speaker's stickers (one closed-mouth picture per feeling, chosen by the SENDER: carried in meta.slot) or, with none, the flat chibi
 *   - sender side: a strip of your 8 stickers above the input (auto-chosen outlined, tap another to override this message);
 *     setting 自動 / いつも自分で / ふつうだけ (local)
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
  /** the friend's stickers (the speaker's look); null = the flat chibi */
  stickers?: StickerPack | null;
  /** YOUR stickers (the strip); null = the strip shows your chibi's head for every slot */
  myPack?: StickerPack | null;
  /** 'arc' (default): stickers on an arc above the big mic; 'split': a strip above the mic */
  composer?: Layout;
  /** open the keyboard composer at the start */
  keyboard?: boolean;
  /** lab: 'fake' (a scripted recogniser, text in micScript), 'denied', 'unsupported'; omit = the browser's own */
  mic?: 'fake' | 'denied' | 'unsupported';
  micScript?: string;
  /** the mouth-flap swap experiment: 'none' (default, closed only) | 'raw' | 'head' and the minimum dwell per picture (ms) */
  flap?: FlapMode;
  flapMs?: number;
  /** the friend's first line carries this meta (marks etc.) */
  firstMeta?: Record<string, unknown>;
  effects?: 'normal' | 'reduced';
  phase?: Phase;
  autoCutover?: number;
  onPhase?: (p: Phase) => void;
  onReady?: () => void;
  enterFrom?: { x: number; y: number; scale: number } | null;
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
  /** lab: simulate a failing network */
  sim?: { offline?: boolean; failFirstSend?: boolean };
};

type Line = { key: string; side: 'them' | 'me'; kind: 'text' | 'image'; plan?: RenderPlan; src?: string; delay: number; status?: 'sending' | 'sent' | 'failed'; text?: string; slot?: string; marks?: Mark[]; msgId?: string; undo?: boolean };
type Notice = { text: string; keys: boolean };
const LS = (k: string, v?: string): string | null => { try { if (v !== undefined) localStorage.setItem(k, v); return localStorage.getItem(k); } catch { return null; } };
export const UNDO_MS = 3000;
const imgOf = (m: ChatMessage): string | null => (m.media?.url ?? (typeof m.meta?.img === 'string' ? (m.meta.img as string) : null));

export function MoonChatView(p: MoonChatViewProps) {
  const world = useMemo(() => p.world ?? buildChatWorld(), [p.world]);
  const [friendId, setFriendId] = useState(p.friendId);
  const [effects, setEffects] = useState<'normal' | 'reduced'>(() => { try { return p.effects ?? (localStorage.getItem('obolo.moonchat.effects') === 'reduced' ? 'reduced' : 'normal'); } catch { return p.effects ?? 'normal'; } });
  const setFx = (v: 'normal' | 'reduced') => { setEffects(v); try { localStorage.setItem('obolo.moonchat.effects', v); } catch { /* not saved */ } };
  const [mode, setModeS] = useState<StickerMode>(() => { const v = LS('obolo.moonchat.sticker2'); return v === 'auto' || v === 'plain' ? v : 'manual'; });
  const setMode = (m: StickerMode) => { setModeS(m); LS('obolo.moonchat.sticker2', m); setPick(null); };
  const light = useMemo(() => lightMode(), []);
  const reduced = useMemo(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  const calm = light || reduced || effects === 'reduced';
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1180, h: 820 });
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [cur, setCur] = useState<{ key: string; plan: RenderPlan } | null>(null);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [pick, setPick] = useState<string | null>(null);
  const layout: Layout = p.composer ?? 'arc';
  const [kb, setKb] = useState(!!p.keyboard);
  const [sel, setSelS] = useState<string>(() => LS('obolo.moonchat.lastSticker') ?? 'neutral');
  const setSel = (id: string) => { setSelS(id); LS('obolo.moonchat.lastSticker', id); };
  // the selection must exist in YOUR pack (the old 8-emotion ids are not in the pack of three): else the first sticker
  const selOk = p.myPack?.slots.some((x) => x.id === sel) ? sel : orderedSlots(p.myPack)[0]?.id ?? 'neutral';
  const [kbBase, setKbBase] = useState<string | null>(null);
  const [textMarks, setTextMarks] = useState<Mark[]>([]);
  const [talking, setTalking] = useState(false);
  const [liveText, setLiveText] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [hint, setHint] = useState(false);
  const [micDead, setMicDead] = useState(false);
  const [skipN, setSkipN] = useState(0);
  const [motionOn, setMotionOn] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const dict = useRef<Dictation | null>(null);
  const liveRef = useRef<{ base: string; marks: Mark[]; text: string }>({ base: 'neutral', marks: [], text: '' });
  const replyTimers = useRef(new Map<string, number>());
  const [tray, setTray] = useState(false);
  const [history, setHistory] = useState(false);
  const [newWhileReading, setNewWhileReading] = useState(0);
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
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const histRef = useRef(history);
  histRef.current = history;
  const histEl = useRef<HTMLDivElement>(null);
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

  // ---- the friend's lines: a queue, one message at a time (long ones as chunks at the voice's pace)
  const play = useCallback((m: ChatMessage) => {
    const src = imgOf(m);
    if (m.kind === 'image' && src) {
      setLines((c) => [...c, { key: `${m.id}.i`, side: 'them' as const, kind: 'image' as const, src, delay: 0 }].slice(-14));
      return 1.4;
    }
    if (!m.text) return 0.2;
    const whole = renderPlan({ text: m.text, speaker: { id: m.senderId ?? friendId }, meta: m.meta });
    setCur({ key: `${m.id}.${Date.now()}`, plan: whole });
    const chunks = chunkText(m.text, compactRef.current ? 30 : 44);
    let at = 0;
    chunks.forEach((c, i) => {
      const plan = renderPlan({ text: c, speaker: { id: m.senderId ?? friendId }, meta: { v: 1, mood: whole.mood, slot: whole.expr } });
      const add = () => setLines((cl) => [...cl, { key: `${m.id}.${i}`, side: 'them' as const, kind: 'text' as const, plan, delay: 0 }].slice(-14));
      if (i === 0) add(); else later(add, at * 1000);
      at += speakSeconds(c) + 0.15;
    });
    return Math.max(whole.seconds, at);
  }, [friendId]);
  const compactRef = useRef(false);
  const pump = useCallback(() => {
    if (busy.current || phaseRef.current === 'approach' || phaseRef.current === 'cutover') return;
    const m = inbox.current.shift();
    if (!m) return;
    busy.current = true;
    if (!p.phase) setInner('speaking');
    p.onPhase?.('speaking');
    if (histRef.current) setNewWhileReading((n) => n + 1);
    setUnread(inbox.current.length);
    const secs = play(m);
    later(() => { busy.current = false; if (!inbox.current.length && !p.phase) setInner('idle'); pump(); }, secs * 1000 + 450);
  }, [play, p]);
  useEffect(() => { pump(); }, [phase, pump]);

  useEffect(() => {
    let live = true;
    seen.current = new Set();
    timers.current.forEach(clearTimeout); timers.current = [];
    inbox.current = []; busy.current = false;
    setLines([]); setCur(null); setMsgs([]); setLoaded(false); setHistory(false); setNewWhileReading(0);
    void (async () => {
      try {
        const th = await api.openDm(friendId);
        if (!live) return;
        setThreadId(th.id);
        const them = world.friendApi(friendId);
        for (let i = 0; i < (p.unread ?? 0); i++) await them.send(th.id, { kind: 'text', text: ['ねえねえ！', 'きいてる？', 'あとでおしえてね！'][i % 3] });
        if (p.firstImage) await them.send(th.id, { kind: 'image', mediaId: 'local', meta: { img: p.firstImage }, text: '' }).catch(() => null);
        const first = p.firstLine ?? (p.unread || p.firstImage ? '' : OPENING);
        if (first) later(() => { void them.send(th.id, { kind: 'text', text: first, meta: p.firstMeta && first === p.firstLine ? p.firstMeta : metaOf(renderPlan({ text: first, speaker: { id: friendId } })) }); }, p.autoCutover ? p.autoCutover + 900 : 500);
        const page = await api.messages(th.id, { limit: 60 });
        if (!live) return;
        const t2 = await api.thread(th.id);
        setMsgs(page.items);
        lastSeq.current = undefined; // the poll below delivers everything after what was read before opening (unread ones play)
        const readUpTo = t2.lastReadSeq;
        page.items.forEach((m) => { if (m.senderId === ME || (readUpTo != null && Number(m.seq) <= Number(readUpTo)) || !t2.unread) seen.current.add(m.id); else inbox.current.push(m); });
        lastSeq.current = page.items[page.items.length - 1]?.seq;
        setUnread(inbox.current.length);
        setLoaded(true);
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
    if (!threadId) return;
    const iv = setInterval(async () => {
      try {
        if (p.sim?.offline) throw new Error('offline');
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
          if (m.senderId === ME) continue;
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

  // ---- sending. The sticker for a message is the SENDER's: picked by hand (default: what is selected, with the slides during speech as marks),
  // or chosen by the mood rules (自動), or neutral (ふつうだけ). It travels in meta.slot / meta.marks.
  const micCtor: RecognizerCtor | null = useMemo(() => (p.mic === 'fake' ? fakeRecognizer(p.micScript ?? 'ありがとう。でも、驚いたよ。') : p.mic === 'denied' ? fakeRecognizer('', { fail: 'not-allowed' }) : p.mic === 'unsupported' ? null : recognizerCtor()), [p.mic, p.micScript]);
  const micEnv = useMemo(() => currentMicEnv(), []);
  const avail = useMemo(() => speechAvailability(micCtor, micEnv), [micCtor, micEnv]);
  const micBlocked = !avail.ok || micDead;
  const showNotice = useCallback((fault: MicFault) => {
    const a = micAdvice(fault, micEnv);
    setNotice({ text: a.text, keys: a.action === 'keys' || fault === 'denied' || fault === 'unsupported' });
    later(() => setNotice((n) => (n && n.text === a.text ? null : n)), 7000);
  }, [micEnv]);

  const deliver = async (o: { text: string; slot: string; marks?: Mark[] } | { img: string }, retryKey?: string) => {
    if (!threadId) return;
    const key = retryKey ?? `${Date.now()}.me`;
    const isImg = 'img' in o;
    const plan = !isImg ? renderPlan({ text: o.text, speaker: { id: ME } }) : null;
    const meta = !isImg && plan ? metaOf(plan, o.slot, o.marks) : { v: 1, mood: 'calm', img: (o as { img: string }).img };
    setLines((c) => [...c.filter((l) => l.key !== key), { key, side: 'me' as const, kind: isImg ? 'image' as const : 'text' as const, plan: plan ?? undefined, src: isImg ? (o as { img: string }).img : undefined, delay: 0, status: 'sending' as const, text: plan?.text, slot: isImg ? 'neutral' : (o as { slot: string }).slot, marks: isImg ? undefined : (o as { marks?: Mark[] }).marks }].slice(-14));
    try {
      if (p.sim?.offline || netDown || (typeof navigator !== 'undefined' && navigator.onLine === false)) throw new Error('offline');
      if (failFirst.current) { failFirst.current = false; throw new Error('send failed'); }
      const r = isImg ? await api.send(threadId, { kind: 'image', mediaId: 'local', meta: meta as Record<string, unknown>, text: '' }) : await api.send(threadId, { kind: 'text', text: (o as { text: string }).text, meta: meta as Record<string, unknown> });
      seen.current.add(r.message.id);
      lastSeq.current = r.message.seq;
      setMsgs((c) => (c.some((m) => m.id === r.message.id) ? c : [...c, r.message]));
      // the undo window: for about 3 seconds the sent line can be pulled back and edited
      setLines((c) => c.map((l) => (l.key === key ? { ...l, status: 'sent' as const, msgId: r.message.id, undo: !isImg } : l)));
      if (!isImg) later(() => setLines((c) => c.map((l) => (l.key === key ? { ...l, undo: false } : l))), UNDO_MS);
      const answer = isImg ? 'わあ、いい絵だね！' : replyTo((o as { text: string }).text);
      // lab: a friend with that motion sticker answers with it (so the receiving side can be seen)
      const echo = !isImg && p.stickers?.slots.find((sl) => sl.id === (o as { slot: string }).slot && sl.kind === 'motion') ? (o as { slot: string }).slot : undefined;
      const rt = window.setTimeout(() => { replyTimers.current.delete(key); void world.friendApi(friendId).send(threadId, { kind: 'text', text: answer, meta: metaOf(renderPlan({ text: answer, speaker: { id: friendId } }), echo) }); }, isImg ? 1000 : UNDO_MS + 700);
      replyTimers.current.set(key, rt);
      timers.current.push(rt);
    } catch {
      setLines((c) => c.map((l) => (l.key === key ? { ...l, status: 'failed' as const } : l)));
    }
  };
  /** pull a just-sent line back: the message is deleted, the words return to the keyboard to edit */
  const retract = async (l: Line) => {
    if (!threadId || !l.msgId || !l.text) return;
    const rt = replyTimers.current.get(l.key);
    if (rt) { clearTimeout(rt); replyTimers.current.delete(l.key); }
    try { await api.deleteMessage(threadId, l.msgId); } catch { /* the line is removed here anyway */ }
    setMsgs((c) => c.filter((m) => m.id !== l.msgId));
    setLines((c) => c.filter((m) => m.key !== l.key));
    setText(l.text);
    setKb(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  };
  const retry = (l: Line) => { if (l.kind === 'text' && l.text) void deliver({ text: l.text, slot: l.slot ?? 'neutral', marks: l.marks }, l.key); else if (l.src) void deliver({ img: l.src }, l.key); };

  /** what a finished message carries: by the sticker setting */
  const stickerFor = (t: string, base: string, marks: Mark[]): { slot: string; marks: Mark[] } => {
    const n = [...t].length;
    if (mode === 'plain') return { slot: orderedSlots(p.myPack)[0]?.id ?? 'neutral', marks: [] };
    if (mode === 'auto') return { slot: pick ?? autoStickerId(p.myPack, autoSlot(t)), marks: [] };
    return { slot: base, marks: marks.filter((k) => k.at > 0 && k.at < n) };
  };

  // the keyboard
  const textNow = text.trim();
  const kbCur = kbBase ?? selOk;
  const onStripPick = (id: string) => {
    if (mode === 'auto') { setPick(pick === id ? null : id); return; }
    const caret = inputRef.current?.selectionStart ?? text.length;
    const idx = [...text.slice(0, caret)].length;
    if (!text.trim() || idx === 0) { setKbBase(id); setTextMarks([]); }
    else setTextMarks((m) => [...m.filter((k) => k.at !== idx), { at: idx, slot: id }].sort((a, b) => a.at - b.at).slice(0, 12));
    setSel(id);
  };
  const segments = useMemo(() => {
    if (mode !== 'manual' || !textMarks.length) return [] as { text: string; slot: string }[];
    const cs = [...text];
    const cuts = textMarks.filter((k) => k.at > 0 && k.at < cs.length);
    const out: { text: string; slot: string }[] = [];
    let from = 0;
    let slot = kbCur;
    for (const k of cuts) { out.push({ text: cs.slice(from, k.at).join(''), slot }); from = k.at; slot = k.slot; }
    out.push({ text: cs.slice(from).join(''), slot });
    return out;
  }, [mode, textMarks, text, kbCur]);
  const submit = () => {
    const t = text.trim();
    if (!t) return;
    const st = stickerFor(t, kbCur, textMarks);
    setText('');
    setTextMarks([]);
    setKbBase(null);
    if (mode === 'auto') setPick(null);
    void deliver({ text: t, ...st });
  };

  // the mic: hold to talk, slide sideways to switch the sticker (a mark), slide up to cancel
  const onTalkStart = () => {
    if (!micCtor) return;
    setNotice(null);
    liveRef.current = { base: selOk, marks: [], text: '' };
    setLiveText('');
    const d = new Dictation(micCtor);
    dict.current = d;
    setTalking(true);
    d.start({
      onText: (t) => { liveRef.current.text = t; setLiveText(t); },
      onFault: (f) => { setTalking(false); setLiveText(''); if (f === 'denied' || f === 'unsupported') setMicDead(true); showNotice(f); },
      onEnd: (t, capped) => {
        setTalking(false);
        setLiveText('');
        if (!t) { showNotice('empty'); return; }
        const lr = liveRef.current;
        const st = stickerFor(t, lr.base, lr.marks);
        if (capped) setNotice({ text: 'ながいので ここまでを おくったよ', keys: false });
        void deliver({ text: t, ...st });
      },
    });
  };
  const onTalkEnd = (cancel: boolean) => {
    const d = dict.current;
    if (!d?.running) { setTalking(false); return; }
    if (cancel) { d.cancel(); setTalking(false); setLiveText(''); } else d.stop();
  };
  const onSel = (id: string, from: 'arc' | 'slide' | 'strip') => {
    setSel(id);
    if (from === 'slide' && talking) {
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

  // ---- layout
  const compact = size.w < 760;
  compactRef.current = compact;
  const small = size.h < 640;
  const figH = compact ? Math.min(size.h * (small ? 0.4 : 0.42), 400) : size.h * 0.9;
  const figW = (figH * 512) / 768;
  const figLeft = compact ? (size.w - figW) / 2 : size.w * 0.1;
  const base = compact ? (small ? 20 : 24) : 36;
  const textLeft = compact ? 18 : figLeft + figW + 24;
  const textW = compact ? size.w - 36 : Math.max(260, size.w - textLeft - 30);
  const bottomUi = composerMetrics(layout, size.w, size.h, kb, mode, segments.length > 0).bottom;
  const from = p.enterFrom;
  const hidden = phase === 'approach';
  const cut = phase === 'cutover';
  const figStyle = !entered && from ? { transform: `translate(${from.x * size.w}px, ${from.y * size.h}px) scale(${from.scale})`, opacity: 0 } : hidden ? { transform: 'scale(1.1)', opacity: 0 } : { transform: 'none', opacity: 1 };
  const name = NAMES[friendId] ?? '';
  const mine = lines.filter((l) => l.side === 'me').slice(-3).reverse();
  const them = lines.filter((l) => l.side === 'them').slice(-5).reverse();
  const hOf = (l: Line, b: number, w: number) => (l.kind === 'image' ? (compact ? 120 : 170) + 16 : Math.max(1, Math.ceil(([...(l.plan?.text ?? '')].length * b * 1.05) / w)) * b * 1.55 + 14);
  const stack = (arr: Line[], b: number, w: number, fade: number[]) => {
    let off = 0;
    return arr.map((l, i) => { const y = off; off += hOf(l, b, w); return { l, y, o: fade[i] ?? 0 }; });
  };
  const zoneBottom = compact ? Math.min(size.h - bottomUi - 90, size.h * (small ? 0.8 : 0.76)) : Math.min(size.h * 0.62, size.h - bottomUi - 64);
  const myBase = compact ? 20 : 26;
  const myW = compact ? size.w * 0.7 : Math.min(textW, 420);
  const empty = loaded && msgs.length === 0 && lines.length === 0 && !hidden && !cut && !talking;

  const openHistory = () => { if (!histRef.current) { setHistory(true); setNewWhileReading(0); requestAnimationFrame(() => { const el = histEl.current; if (el) el.scrollTop = el.scrollHeight; }); } };
  const closeHistory = () => { setHistory(false); setNewWhileReading(0); };
  const drag = useRef<{ y: number } | null>(null);
  const histMsgs = msgs.filter((m) => (m.text || imgOf(m)) && !m.deleted);

  return (
    <div ref={box} onPointerDownCapture={() => { if (motionOn) setSkipN((n) => n + 1); }} data-moonchat data-motion={motionOn ? 1 : 0} data-phase={phase} data-friend={friendId} data-mood={cur?.plan.mood ?? 'none'} data-net={netDown ? 'down' : 'up'} style={{ position: 'absolute', inset: 0, overflow: 'hidden', fontFamily: FONT, color: CREAM, background: 'transparent' }}>
      <style>{TYPE_CSS}</style>
      <div aria-hidden data-tint style={{ position: 'absolute', inset: 0, background: cur?.plan.colour ?? 'transparent', opacity: cur && cur.plan.mood !== 'calm' && !calm ? 0.07 : 0, transition: 'opacity 900ms ease, background 900ms ease' }} />
      {p.onClose && <button aria-label="もどる" onClick={p.onClose} style={{ position: 'absolute', left: 12, top: 12, width: 44, height: 44, borderRadius: '50%', border: 'none', background: CREAM, cursor: 'pointer', zIndex: 5 }}><svg width="18" height="18" viewBox="0 0 18 18"><path d="M11 3 L5 9 L11 15" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg></button>}

      {netDown && <div data-offline role="status" style={{ position: 'absolute', top: 10, left: '50%', transform: 'translateX(-50%)', background: '#1d1633ee', border: `2px solid ${CREAM}66`, borderRadius: 999, padding: '4px 14px', fontSize: 13, zIndex: 8 }}>つながっていません</div>}

      {/* the speaker, frontal and big */}
      <div data-tap-figure onClick={() => { if (history) closeHistory(); else if (cur) setCur({ ...cur, key: `${cur.key.split('.')[0]}.${Date.now()}` }); }} style={{ position: 'absolute', left: figLeft, bottom: compact ? size.h - figH - (small ? 44 : 70) : size.h * 0.01, width: figW, height: figH, transition: `transform ${cut ? CUTOVER_MS : 650}ms cubic-bezier(.2,.9,.25,1), opacity ${cut ? CUTOVER_MS : 300}ms ease`, transformOrigin: '50% 60%', cursor: 'pointer', ...figStyle }}>
        <div aria-hidden style={{ position: 'absolute', left: '14%', right: '14%', bottom: -figH * 0.01, height: figH * 0.045, borderRadius: '50%', background: '#0b0820', opacity: 0.35 }} />
        <FlatFigure id={friendId} h={figH} plan={cur?.plan ?? null} lineKey={cur?.key ?? 'none'} mouth={p.mouth ?? false} calm={calm} stickers={p.stickers ?? null} flap={p.flap ?? 'none'} flapMs={p.flapMs} skipMotion={skipN} onMotion={setMotionOn} />
        {cut && !calm && <CutDabs />}
      </div>

      {/* the friend's lines, floating (pull the layer to read the history) */}
      <div data-floating onWheel={(e) => { if (e.deltaY !== 0) openHistory(); }} onPointerDown={(e) => { drag.current = { y: e.clientY }; }} onPointerMove={(e) => { if (drag.current && Math.abs(e.clientY - drag.current.y) > 34) { drag.current = null; openHistory(); } }} onPointerUp={() => { drag.current = null; }} style={{ position: 'absolute', left: textLeft, width: textW, top: 0, bottom: size.h - zoneBottom, touchAction: 'none', opacity: history ? 0 : 1, transition: 'opacity 250ms', pointerEvents: history ? 'none' : 'auto' }}>
        {stack(them, base, textW, [1, 0.7, 0.45, 0.25, 0.1]).map(({ l, y, o }) => {
          const long = (l.plan?.text.length ?? 0) > 22;
          const b = long ? base * 0.9 : base;
          return (
            <div key={l.key} data-line={l.plan?.mood ?? 'image'} data-age={them.indexOf(l)} style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', transform: `translateY(${-y}px)`, opacity: hidden || cut ? 0 : o, transition: 'transform 800ms cubic-bezier(.3,.8,.3,1), opacity 800ms ease' }}>
              {l.kind === 'image' && l.src ? <FloatPic src={l.src} h={compact ? 120 : 170} tilt={-2.5} /> : l.plan && <TypeLine plan={l.plan} base={b} calm={calm || o < 1} delay={l.delay} />}
            </div>
          );
        })}
        {empty && <div data-empty style={{ position: 'absolute', left: 0, bottom: 0, fontSize: compact ? 18 : 24, opacity: 0.85, WebkitTextStroke: `0.28em ${NIGHT}`, paintOrder: 'stroke fill', textShadow: `0 0.07em 0 ${NIGHT}` }}>はなしかけてみよう</div>}
        {them.length > 0 && !history && <button aria-label="むかしのことば" data-history-handle onClick={openHistory} style={{ position: 'absolute', right: 0, top: Math.max(0, zoneBottom * 0.12), width: 34, height: 34, borderRadius: '50%', border: `2px solid ${CREAM}66`, background: '#1d163388', cursor: 'pointer', padding: 0, display: 'grid', placeItems: 'center' }}><svg width="14" height="14" viewBox="0 0 14 14"><path d="M2 9 L7 4 L12 9" fill="none" stroke={CREAM} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg></button>}
      </div>

      {/* the whole history (pulled up): scrolls; older lines reopen */}
      {history && (
        <div data-history ref={histEl} style={{ display: 'flex', flexDirection: 'column', position: 'absolute', left: textLeft, width: textW, top: 56, bottom: bottomUi + 90, overflowY: 'auto', padding: '30px 4px 6px', maskImage: 'linear-gradient(transparent 0, #000 36px)', WebkitMaskImage: 'linear-gradient(transparent 0, #000 36px)', zIndex: 4 }}>
          <div style={{ flex: 1 }} />
          {histMsgs.map((m) => {
            const isMe = m.senderId === ME;
            const src = imgOf(m);
            return (
              <div key={m.id} data-hmsg={isMe ? 'me' : 'them'} style={{ display: 'flex', justifyContent: isMe ? 'flex-end' : 'flex-start', margin: '8px 0', textAlign: isMe ? 'right' : 'left' }}>
                {m.kind === 'image' && src ? <FloatPic src={src} h={compact ? 90 : 120} tilt={isMe ? 2 : -2} /> : m.text ? <TypeLine plan={renderPlan({ text: m.text, speaker: { id: m.senderId ?? '' }, meta: m.meta })} base={compact ? 17 : 22} calm instant tone={isMe ? 'me' : 'them'} /> : null}
              </div>
            );
          })}
        </div>
      )}
      {history && <button data-history-close aria-label="おりる" onClick={closeHistory} style={{ position: 'absolute', left: textLeft + textW - 40, top: 16, width: 38, height: 38, borderRadius: '50%', border: `2px solid ${CREAM}88`, background: '#1d1633cc', cursor: 'pointer', padding: 0, display: 'grid', placeItems: 'center', zIndex: 6 }}><svg width="14" height="14" viewBox="0 0 14 14"><path d="M2 5 L7 10 L12 5" fill="none" stroke={CREAM} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg></button>}
      {history && newWhileReading > 0 && <div data-newbadge style={{ position: 'absolute', left: textLeft, top: 20, background: '#e8573d', borderRadius: 999, padding: '2px 12px', fontSize: 13, zIndex: 6 }}>あたらしい {newWhileReading}</div>}

      {/* your own lines, lower on the other side */}
      {!history && (
        <div style={{ position: 'absolute', right: compact ? 18 : 26, width: myW, bottom: bottomUi + (compact ? 10 : 18), height: 0, pointerEvents: 'none' }}>
          {stack(mine, myBase, myW, [0.95, 0.45, 0.2]).map(({ l, y, o }) => (
            <div key={l.key} data-line-me data-status={l.status} onClick={l.status === 'failed' ? () => retry(l) : undefined} style={{ position: 'absolute', right: 0, bottom: 0, maxWidth: '100%', transform: `translateY(${-y}px)`, opacity: l.status === 'failed' ? 0.9 : o, textAlign: 'right', transition: 'transform 800ms cubic-bezier(.3,.8,.3,1), opacity 800ms ease', pointerEvents: l.status === 'failed' || l.undo ? 'auto' : 'none', cursor: l.status === 'failed' ? 'pointer' : undefined, display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'flex-end' }}>
              {l.status === 'failed' && <span data-retry style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flex: 'none' }}><svg width="26" height="26" viewBox="0 0 26 26"><circle cx="13" cy="13" r="12" fill="#e8573d" stroke={NIGHT} strokeWidth="2" /><path d="M13 6 L13 15" stroke="#fff" strokeWidth="3" strokeLinecap="round" /><circle cx="13" cy="19.5" r="1.8" fill="#fff" /></svg><span style={{ fontSize: 13, WebkitTextStroke: `0.3em ${NIGHT}`, paintOrder: 'stroke fill' }}>もういちど</span></span>}
              {l.undo && <button data-undo onClick={() => void retract(l)} style={{ flex: 'none', minHeight: 44, padding: '0 14px', borderRadius: 999, border: `2px solid ${CREAM}`, background: '#1d1633ee', color: CREAM, fontFamily: FONT, fontSize: 14, cursor: 'pointer', pointerEvents: 'auto' }}>なおす</button>}
              <div style={{ display: 'inline-block', opacity: l.status === 'sending' ? 0.7 : 1 }}>{l.kind === 'image' && l.src ? <FloatPic src={l.src} h={compact ? 90 : 120} tilt={2.5} /> : l.plan && <TypeLine plan={l.plan} base={myBase} calm tone="me" />}</div>
            </div>
          ))}
        </div>
      )}

      {/* the live words while you talk, and the notices */}
      {talking && (
        <div data-live style={{ position: 'absolute', right: compact ? 18 : 26, width: myW, bottom: bottomUi + 76, textAlign: 'right', pointerEvents: 'none', zIndex: 3 }}>
          {liveText ? <div style={{ display: 'inline-block' }}><TypeLine plan={renderPlan({ text: liveText, speaker: { id: ME } })} base={myBase} calm instant tone="me" /></div> : <span style={{ fontSize: 18, WebkitTextStroke: `0.3em ${NIGHT}`, paintOrder: 'stroke fill' }}>きいているよ…</span>}
        </div>
      )}
      {notice && (
        <div data-notice role="status" style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: bottomUi + 14, maxWidth: Math.min(size.w - 24, 420), background: '#1d1633f2', border: `2px solid ${CREAM}77`, borderRadius: 16, padding: '8px 14px', fontSize: 14, lineHeight: 1.45, zIndex: 9, display: 'flex', gap: 10, alignItems: 'center' }}>
          <span>{notice.text}</span>
          {notice.keys && <button data-notice-kb onClick={() => { setKb(true); setNotice(null); }} style={{ flex: 'none', minHeight: 44, padding: '0 12px', borderRadius: 999, border: 'none', background: CREAM, color: NIGHT, fontFamily: FONT, fontSize: 13, cursor: 'pointer' }}>キーボード</button>}
        </div>
      )}
      {tray && (
        <div data-tray style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', width: Math.min(size.w - 28, 460), bottom: bottomUi + 8, display: 'flex', gap: 8, padding: 8, background: '#1d1633ee', borderRadius: 14, border: `2px solid ${CREAM}44`, overflowX: 'auto', zIndex: 9 }}>
          {PICS.map((u) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={u} data-pic src={u} alt="" onClick={() => { setTray(false); void deliver({ img: u }); }} style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 10, cursor: 'pointer', flex: 'none' }} />
          ))}
        </div>
      )}
      <Composer
        layout={layout}
        w={size.w}
        h={size.h}
        pack={p.myPack ?? null}
        sel={mode === 'plain' ? orderedSlots(p.myPack)[0]?.id ?? 'neutral' : selOk}
        setSel={onSel}
        mode={mode}
        setMode={setMode}
        kb={kb}
        setKb={setKb}
        text={text}
        setText={setText}
        inputRef={inputRef}
        onSendText={submit}
        onStripPick={onStripPick}
        strip={{ chosen: mode === 'auto' ? pick : mode === 'manual' ? (textMarks.length ? textMarks[textMarks.length - 1].slot : kbCur) : null, auto: mode === 'auto' && textNow ? autoStickerId(p.myPack, autoSlot(text)) : null }}
        segments={segments}
        talking={talking}
        cancelling={false}
        onTalkStart={onTalkStart}
        onTalkEnd={onTalkEnd}
        micBlocked={micBlocked}
        onBlocked={() => { if (micBlocked) showNotice(micDead ? 'denied' : 'unsupported'); else { setHint(true); later(() => setHint(false), 3500); } }}
        hint={hint}
        calm={calm}
        onPicToggle={() => setTray((v) => !v)}
      >
        {[...text].length > MAX_TEXT * 0.9 && <span data-count style={{ position: 'absolute', right: 80, bottom: bottomUi + 4, fontSize: 11, opacity: 0.8 }}>{MAX_TEXT - [...text].length}</span>}
      </Composer>

      <b style={{ position: 'absolute', left: figLeft + figW / 2, transform: 'translateX(-50%)', top: 16, fontSize: 16, pointerEvents: 'none', color: CREAM, WebkitTextStroke: `4px ${NIGHT}`, paintOrder: 'stroke fill', display: 'flex', gap: 6, alignItems: 'center' }}>{name}{unread > 0 && <span data-unread={unread} style={{ background: '#e8573d', borderRadius: 999, padding: '0 8px', fontSize: 12, WebkitTextStroke: '0', lineHeight: '18px' }}>{unread}</span>}</b>

      {(p.chrome ?? !compact) && (
        <div data-lab-chrome style={{ position: 'absolute', right: 10, top: 8, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end', maxWidth: compact ? '70%' : '56%', zIndex: 6, fontSize: 12 }}>
          {FRIEND_IDS.map((id) => (
            <button key={id} data-pick={id} aria-label={NAMES[id]} onClick={() => setFriendId(id)} style={{ width: 28, height: 28, borderRadius: '50%', border: `2px solid ${id === friendId ? CREAM : 'transparent'}`, padding: 0, background: `#f3e4c2 url(/lab/chibi2d/${id}-t.webp) 50% 3%/210% auto no-repeat`, cursor: 'pointer' }} />
          ))}
          {(['normal', 'reduced'] as const).map((v) => (
            <button key={v} data-effects={v} onClick={() => setFx(v)} style={{ padding: '3px 8px', borderRadius: 999, border: `2px solid ${CREAM}`, background: effects === v ? CREAM : 'transparent', color: effects === v ? NIGHT : CREAM, fontFamily: FONT, fontSize: 12, cursor: 'pointer' }}>{v === 'normal' ? 'エフェクト：ふつう' : 'ひかえめ'}</button>
          ))}
        </div>
      )}
    </div>
  );
}

/** a picture sent in the chat, floating beside the figure (flat cream edge, a little tilt; no frame plate) */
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
