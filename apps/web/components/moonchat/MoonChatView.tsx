'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatApi, ChatMessage } from '@/lib/core/chat/types';
import { lightMode } from '@/lib/perf/lightMode';
import { autoSlot, metaOf, renderPlan, type Expr, type RenderPlan } from '@/lib/moonchat/adapter';
import { chunkText } from '@/lib/moonchat/chunks';
import { FRIEND_IDS } from '@/lib/moonchat/faceBoxes';
import { SLOT_JA, SLOT_NAMES, stickerUrls, usable, type StickerSet } from '@/lib/moonchat/stickers';
import { ME, NAMES, OPENING, PICS, buildChatWorld, replyTo, type ChatWorld } from '@/lib/moonchat/world';
import { speakSeconds } from '@/lib/moonchat/mouth';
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
export type StickerMode = 'auto' | 'manual' | 'plain';
const MODE_JA: Record<StickerMode, string> = { auto: '自動', manual: 'いつも自分で', plain: 'ふつうだけ' };
const MODES: StickerMode[] = ['auto', 'manual', 'plain'];
const MAX_TEXT = 2000;

export type MoonChatViewProps = {
  world?: ChatWorld;
  friendId: string;
  /** the friend's stickers (the speaker's look); null = the flat chibi */
  stickers?: StickerSet | null;
  /** YOUR stickers (the strip); null = the strip shows your chibi's head for every slot */
  mySet?: StickerSet | null;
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

type Line = { key: string; side: 'them' | 'me'; kind: 'text' | 'image'; plan?: RenderPlan; src?: string; delay: number; status?: 'sending' | 'sent' | 'failed'; text?: string; slot?: Expr };
const imgOf = (m: ChatMessage): string | null => (m.media?.url ?? (typeof m.meta?.img === 'string' ? (m.meta.img as string) : null));

export function MoonChatView(p: MoonChatViewProps) {
  const world = useMemo(() => p.world ?? buildChatWorld(), [p.world]);
  const [friendId, setFriendId] = useState(p.friendId);
  const [effects, setEffects] = useState<'normal' | 'reduced'>(() => { try { return p.effects ?? (localStorage.getItem('obolo.moonchat.effects') === 'reduced' ? 'reduced' : 'normal'); } catch { return p.effects ?? 'normal'; } });
  const setFx = (v: 'normal' | 'reduced') => { setEffects(v); try { localStorage.setItem('obolo.moonchat.effects', v); } catch { /* not saved */ } };
  const [mode, setModeS] = useState<StickerMode>(() => { try { const v = localStorage.getItem('obolo.moonchat.sticker'); return v === 'manual' || v === 'plain' ? v : 'auto'; } catch { return 'auto'; } });
  const setMode = (m: StickerMode) => { setModeS(m); try { localStorage.setItem('obolo.moonchat.sticker', m); } catch { /* not saved */ } };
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
  const [pick, setPick] = useState<Expr | null>(null);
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
    const urls = usable(p.stickers) ? stickerUrls(p.stickers.slots) : [`/lab/chibi2d/${friendId}.webp`];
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
        if (first) later(() => { void them.send(th.id, { kind: 'text', text: first, meta: metaOf(renderPlan({ text: first, speaker: { id: friendId } })) }); }, p.autoCutover ? p.autoCutover + 900 : 500);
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

  // ---- sending: the sticker for this message is the sender's (auto = the mood rules, or the picked one)
  const auto = useMemo(() => autoSlot(text), [text]);
  const slotNow: Expr = mode === 'plain' ? 'neutral' : pick ?? (mode === 'auto' ? auto : 'neutral');
  const send = async (body: { kind: 'text'; text: string } | { kind: 'image'; img: string }, retryKey?: string) => {
    if (!threadId) return;
    const key = retryKey ?? `${Date.now()}.me`;
    const isImg = body.kind === 'image';
    const plan = !isImg ? renderPlan({ text: body.text, speaker: { id: ME } }) : null;
    const slot: Expr = isImg ? 'neutral' : slotNow;
    const meta = plan ? metaOf(plan, slot) : { v: 1, mood: 'calm', img: (body as { img: string }).img };
    setLines((c) => [...c.filter((l) => l.key !== key), { key, side: 'me' as const, kind: isImg ? 'image' as const : 'text' as const, plan: plan ?? undefined, src: isImg ? (body as { img: string }).img : undefined, delay: 0, status: 'sending' as const, text: plan?.text, slot }].slice(-14));
    try {
      if (p.sim?.offline || netDown || (typeof navigator !== 'undefined' && navigator.onLine === false)) throw new Error('offline');
      if (failFirst.current) { failFirst.current = false; throw new Error('send failed'); }
      const r = isImg ? await api.send(threadId, { kind: 'image', mediaId: 'local', meta: meta as Record<string, unknown>, text: '' }) : await api.send(threadId, { kind: 'text', text: body.text, meta: meta as Record<string, unknown> });
      seen.current.add(r.message.id);
      lastSeq.current = r.message.seq;
      setMsgs((c) => (c.some((m) => m.id === r.message.id) ? c : [...c, r.message]));
      setLines((c) => c.map((l) => (l.key === key ? { ...l, status: 'sent' as const } : l)));
      const answer = isImg ? 'わあ、いい絵だね！' : replyTo(body.text);
      later(() => { void world.friendApi(friendId).send(threadId, { kind: 'text', text: answer, meta: metaOf(renderPlan({ text: answer, speaker: { id: friendId } })) }); }, 1000);
    } catch {
      setLines((c) => c.map((l) => (l.key === key ? { ...l, status: 'failed' as const } : l)));
    }
  };
  const submit = () => {
    const t = text.trim();
    if (!t) return;
    setText('');
    if (mode === 'auto') setPick(null);
    void send({ kind: 'text', text: t });
  };
  const retry = (l: Line) => { if (l.kind === 'text' && l.text) void send({ kind: 'text', text: l.text }, l.key); else if (l.src) void send({ kind: 'image', img: l.src }, l.key); };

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
  const stripH = mode === 'plain' ? 0 : 58;
  const composerH = 64;
  const bottomUi = composerH + stripH;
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
  const zoneBottom = compact ? Math.min(size.h - bottomUi - 90, size.h * (small ? 0.8 : 0.76)) : size.h * 0.62;
  const myBase = compact ? 20 : 26;
  const myW = compact ? size.w * 0.7 : Math.min(textW, 420);
  const empty = loaded && msgs.length === 0 && lines.length === 0 && !hidden && !cut;

  const openHistory = () => { if (!histRef.current) { setHistory(true); setNewWhileReading(0); requestAnimationFrame(() => { const el = histEl.current; if (el) el.scrollTop = el.scrollHeight; }); } };
  const closeHistory = () => { setHistory(false); setNewWhileReading(0); };
  const drag = useRef<{ y: number } | null>(null);
  const histMsgs = msgs.filter((m) => (m.text || imgOf(m)) && !m.deleted);

  // the strip's thumbnails: your sticker for each slot (or your chibi's head where you have none)
  const mine8 = p.mySet?.slots;
  const thumbFor = (s: Expr) => {
    const u = mine8?.[s] ?? mine8?.neutral;
    return u ? `url(${u}) 50% 4%/190% auto no-repeat` : `url(/lab/chibi2d/e01-t.webp) 50% 3%/210% auto no-repeat`;
  };

  return (
    <div ref={box} data-moonchat data-phase={phase} data-friend={friendId} data-mood={cur?.plan.mood ?? 'none'} data-net={netDown ? 'down' : 'up'} style={{ position: 'absolute', inset: 0, overflow: 'hidden', fontFamily: FONT, color: CREAM, background: 'transparent' }}>
      <style>{TYPE_CSS}</style>
      <div aria-hidden data-tint style={{ position: 'absolute', inset: 0, background: cur?.plan.colour ?? 'transparent', opacity: cur && cur.plan.mood !== 'calm' && !calm ? 0.07 : 0, transition: 'opacity 900ms ease, background 900ms ease' }} />
      {p.onClose && <button aria-label="もどる" onClick={p.onClose} style={{ position: 'absolute', left: 12, top: 12, width: 44, height: 44, borderRadius: '50%', border: 'none', background: CREAM, cursor: 'pointer', zIndex: 5 }}><svg width="18" height="18" viewBox="0 0 18 18"><path d="M11 3 L5 9 L11 15" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg></button>}

      {netDown && <div data-offline role="status" style={{ position: 'absolute', top: 10, left: '50%', transform: 'translateX(-50%)', background: '#1d1633ee', border: `2px solid ${CREAM}66`, borderRadius: 999, padding: '4px 14px', fontSize: 13, zIndex: 8 }}>つながっていません</div>}

      {/* the speaker, frontal and big */}
      <div data-tap-figure onClick={() => { if (history) closeHistory(); else if (cur) setCur({ ...cur, key: `${cur.key.split('.')[0]}.${Date.now()}` }); }} style={{ position: 'absolute', left: figLeft, bottom: compact ? size.h - figH - (small ? 44 : 70) : size.h * 0.01, width: figW, height: figH, transition: `transform ${cut ? CUTOVER_MS : 650}ms cubic-bezier(.2,.9,.25,1), opacity ${cut ? CUTOVER_MS : 300}ms ease`, transformOrigin: '50% 60%', cursor: 'pointer', ...figStyle }}>
        <div aria-hidden style={{ position: 'absolute', left: '14%', right: '14%', bottom: -figH * 0.01, height: figH * 0.045, borderRadius: '50%', background: '#0b0820', opacity: 0.35 }} />
        <FlatFigure id={friendId} h={figH} plan={cur?.plan ?? null} lineKey={cur?.key ?? 'none'} mouth={p.mouth ?? false} calm={calm} stickers={p.stickers ?? null} />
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
            <div key={l.key} data-line-me data-status={l.status} onClick={l.status === 'failed' ? () => retry(l) : undefined} style={{ position: 'absolute', right: 0, bottom: 0, maxWidth: '100%', transform: `translateY(${-y}px)`, opacity: l.status === 'failed' ? 0.9 : o, textAlign: 'right', transition: 'transform 800ms cubic-bezier(.3,.8,.3,1), opacity 800ms ease', pointerEvents: l.status === 'failed' ? 'auto' : 'none', cursor: l.status === 'failed' ? 'pointer' : undefined, display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'flex-end' }}>
              {l.status === 'failed' && <span data-retry style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flex: 'none' }}><svg width="26" height="26" viewBox="0 0 26 26"><circle cx="13" cy="13" r="12" fill="#e8573d" stroke={NIGHT} strokeWidth="2" /><path d="M13 6 L13 15" stroke="#fff" strokeWidth="3" strokeLinecap="round" /><circle cx="13" cy="19.5" r="1.8" fill="#fff" /></svg><span style={{ fontSize: 13, WebkitTextStroke: `0.3em ${NIGHT}`, paintOrder: 'stroke fill' }}>もういちど</span></span>}
              <div style={{ display: 'inline-block', opacity: l.status === 'sending' ? 0.7 : 1 }}>{l.kind === 'image' && l.src ? <FloatPic src={l.src} h={compact ? 90 : 120} tilt={2.5} /> : l.plan && <TypeLine plan={l.plan} base={myBase} calm tone="me" />}</div>
            </div>
          ))}
        </div>
      )}

      {/* the sticker strip (sender side) */}
      {mode !== 'plain' && (
        <div data-strip style={{ position: 'absolute', left: compact ? 14 : '50%', right: 14, bottom: composerH, height: stripH, display: 'flex', alignItems: 'center', gap: 8 }}>
          <button data-sticker-mode onClick={() => setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length])} title="ステッカーのえらびかた" style={{ flex: 'none', height: 34, padding: '0 10px', borderRadius: 999, border: `2px solid ${CREAM}88`, background: '#1d1633cc', color: CREAM, fontFamily: FONT, fontSize: 12, cursor: 'pointer' }}>{MODE_JA[mode]}</button>
          <div data-strip-scroll style={{ flex: 1, minWidth: 0, display: 'flex', gap: 8, overflowX: 'auto', alignItems: 'center', padding: '4px 2px', scrollSnapType: 'x proximity' }}>
            {SLOT_NAMES.map((s) => {
              const chosen = (pick ?? (mode === 'auto' ? auto : null)) === s;
              const isAuto = mode === 'auto' && auto === s && !!text.trim();
              return (
                <button key={s} data-slot={s} data-chosen={chosen ? 1 : 0} data-auto={isAuto ? 1 : 0} title={SLOT_JA[s]} aria-label={SLOT_JA[s]} onClick={() => setPick(pick === s && mode === 'auto' ? null : s)} style={{ flex: 'none', width: 46, height: 46, borderRadius: '50%', padding: 0, cursor: 'pointer', scrollSnapAlign: 'start', background: `#f3e4c2 ${thumbFor(s)}`, border: chosen ? `4px solid ${CREAM}` : isAuto ? `3px dashed ${CREAM}` : `2px solid ${CREAM}33`, boxShadow: chosen ? `0 0 0 2px ${NIGHT}` : undefined }} />
              );
            })}
          </div>
        </div>
      )}

      {/* the small input */}
      <div style={{ position: 'absolute', left: compact ? 14 : '50%', right: 14, bottom: 0, height: composerH, display: 'flex', gap: 8, alignItems: 'center', padding: '0 2px max(8px, env(safe-area-inset-bottom)) 2px' }}>
        {tray && (
          <div data-tray style={{ position: 'absolute', left: 0, right: 0, bottom: composerH + stripH + 6, display: 'flex', gap: 8, padding: 8, background: '#1d1633ee', borderRadius: 14, border: `2px solid ${CREAM}44`, overflowX: 'auto' }}>
            {PICS.map((u) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={u} data-pic src={u} alt="" onClick={() => { setTray(false); void send({ kind: 'image', img: u }); }} style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 10, cursor: 'pointer', flex: 'none' }} />
            ))}
          </div>
        )}
        <button data-pic-toggle aria-label="しゃしん" onClick={() => setTray((v) => !v)} style={{ width: 40, height: 40, borderRadius: '50%', border: `2px solid ${CREAM}66`, background: 'transparent', cursor: 'pointer', flex: 'none', padding: 0, display: 'grid', placeItems: 'center' }}><svg width="20" height="20" viewBox="0 0 22 22"><rect x="2" y="4" width="18" height="14" rx="3" fill="none" stroke={CREAM} strokeWidth="2" /><circle cx="8" cy="9.5" r="2" fill={CREAM} /><path d="M3 16 L9 11 L13 14 L16 12 L20 16" fill="none" stroke={CREAM} strokeWidth="2" strokeLinejoin="round" /></svg></button>
        <input data-chat-input value={text} maxLength={MAX_TEXT} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) submit(); }} style={{ flex: 1, minWidth: 0, fontSize: 17, padding: '10px 18px', borderRadius: 999, border: `2px solid ${CREAM}55`, background: '#1d163399', color: CREAM, fontFamily: FONT, outline: 'none' }} />
        {[...text].length > MAX_TEXT * 0.9 && <span data-count style={{ fontSize: 11, opacity: 0.8 }}>{MAX_TEXT - [...text].length}</span>}
        <button data-chat-send aria-label="おくる" disabled={!text.trim()} onClick={submit} style={{ width: 44, height: 44, borderRadius: '50%', border: 'none', background: CREAM, cursor: text.trim() ? 'pointer' : 'default', opacity: text.trim() ? 1 : 0.5, flex: 'none' }}><svg width="18" height="18" viewBox="0 0 20 20"><path d="M3 10 L17 3 L13 17 L10 11 Z" fill={NIGHT} /></svg></button>
        <button data-voice="stage3" disabled title="こえは、このあと（まだ）" aria-label="よむ" style={{ width: 38, height: 38, borderRadius: '50%', border: `2px solid ${CREAM}44`, background: 'transparent', opacity: 0.45, cursor: 'not-allowed', padding: 0, flex: 'none', display: 'grid', placeItems: 'center' }}><svg width="14" height="14" viewBox="0 0 10 10"><path d="M2 1 L9 5 L2 9 Z" fill={CREAM} /></svg></button>
      </div>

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
