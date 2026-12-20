'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatApi, ChatMessage } from '@/lib/core/chat/types';
import { lightMode } from '@/lib/perf/lightMode';
import { FX_LEVEL_LABEL, type FxLevel } from '@/lib/talk/chatFx';
import { MOON_LEVEL, renderPlan, type Level, type RenderPlan } from '@/lib/moonchat/adapter';
import { FRIEND_IDS } from '@/lib/moonchat/faceBoxes';
import { ME, NAMES, OPENING, buildChatWorld, metaFor, replyTo, type ChatWorld } from '@/lib/moonchat/world';
import { FlatFigure } from './FlatFigure';
import { FONT, Particles, TYPE_CSS, TypeLine } from './TypeLine';

/**
 * The Moon's 1-1 expressive chat (stage 1): a thin new view — it imports only the pure expression brain (through lib/moonchat/adapter)
 * and the core chat client interface (`ChatApi`: the mock in the lab, the real client later). NOT TalkScene / DachiThread.
 *   - the friend's latest line is typeset (manga typography + the mood's text effect), not put in a bubble
 *   - the flat chibi acts it: expression, motion, mouth, marks; the backdrop swaps with the mood; a one-figure camera pushes in
 *   - tap the figure: first tap = just the latest line (`mode: 'bubble'`), second tap = the chat (`'chat'`: log + composer)
 *   - `enterFrom` (fractions of the stage + a scale) is the hand-over hook: the figure slides/scales in from where the 3D friend stood
 *   - the ▶ per message is a disabled placeholder (stage 3: the stock voice bank needs a reading source the new core does not have yet)
 */
const INK = '#6b4a2e';
const CREAM = '#fff6de';

export type MoonChatViewProps = {
  world?: ChatWorld;
  friendId: string;
  level?: Level;
  mode?: 'bubble' | 'chat';
  enterFrom?: { x: number; y: number; scale: number } | null;
  onClose?: () => void;
  /** lab chrome: the friend picker, the dial, the mouth switch */
  chrome?: boolean | undefined;
  /** play a first line from the friend ('' = none: the figure listens) */
  firstLine?: string;
  mouth?: boolean;
};

const MOOD_PLATE: Record<string, string> = { celebrate: 'celebrate', storm: 'storm', love: 'love', surprise: 'surprise', magic: 'magic', laugh: 'laugh' };
const PLAY_TITLE = 'こえは、このあと（まだ）';

export function MoonChatView(p: MoonChatViewProps) {
  const world = useMemo(() => p.world ?? buildChatWorld(), [p.world]);
  const [friendId, setFriendId] = useState(p.friendId);
  const [level, setLevel] = useState<Level>(p.level ?? MOON_LEVEL);
  const [mode, setMode] = useState<'bubble' | 'chat'>(p.mode ?? 'chat');
  const [mouth, setMouth] = useState(p.mouth ?? true);
  const light = useMemo(() => lightMode(), []);
  const reduced = useMemo(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  const calm = light || reduced;
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1180, h: 820 });
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [cur, setCur] = useState<{ key: string; plan: RenderPlan } | null>(null);
  const [text, setText] = useState('');
  const [entered, setEntered] = useState(!p.enterFrom);
  const lastSeq = useRef<string | undefined>(undefined);
  const etag = useRef<string | null>(null);
  const seen = useRef(new Set<string>());
  const api = world.api;
  const levelRef = useRef(level);
  levelRef.current = level;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!p.enterFrom) return;
    const t = requestAnimationFrame(() => requestAnimationFrame(() => setEntered(true)));
    return () => cancelAnimationFrame(t);
  }, [p.enterFrom]);

  const show = useCallback((m: ChatMessage) => {
    if (!m.text) return;
    setCur({ key: `${m.id}.${Date.now()}`, plan: renderPlan({ text: m.text, speaker: { id: m.senderId ?? friendId }, level: levelRef.current, meta: m.meta }) });
  }, [friendId]);

  // open the 1-1 thread with this friend
  useEffect(() => {
    let live = true;
    seen.current = new Set();
    setMsgs([]);
    setCur(null);
    void (async () => {
      const th = await api.openDm(friendId);
      if (!live) return;
      setThreadId(th.id);
      const first = p.firstLine ?? OPENING;
      if (first) {
        const them = world.friendApi(friendId);
        window.setTimeout(() => { void them.send(th.id, { kind: 'text', text: first, meta: metaFor(first, friendId) }); }, 500);
      }
      const page = await api.messages(th.id, { limit: 60 });
      if (!live) return;
      setMsgs(page.items);
      page.items.forEach((m) => seen.current.add(m.id));
      lastSeq.current = page.items[page.items.length - 1]?.seq;
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [friendId, api]);

  // polling (the real core polls with If-None-Match; the mock answers at once): a new line from the friend plays
  useEffect(() => {
    if (!threadId) return;
    const iv = setInterval(async () => {
      const r = await api.pollMessages(threadId, { after: lastSeq.current, etag: etag.current });
      etag.current = r.etag;
      const items = r.page?.items ?? [];
      if (!items.length) return;
      lastSeq.current = items[items.length - 1].seq;
      setMsgs((c) => { const ids = new Set(c.map((m) => m.id)); return [...c, ...items.filter((m) => !ids.has(m.id))]; });
      const their = [...items].reverse().find((m) => m.senderId !== ME && m.text && !seen.current.has(m.id));
      items.forEach((m) => seen.current.add(m.id));
      if (their) show(their);
      void api.markRead(threadId);
    }, 400);
    return () => clearInterval(iv);
  }, [api, threadId, show]);

  const log = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = log.current; if (el) el.scrollTop = el.scrollHeight; }, [msgs.length, mode]);

  const submit = async () => {
    const t = text.trim();
    if (!t || !threadId) return;
    setText('');
    const r = await api.send(threadId, { kind: 'text', text: t, meta: metaFor(t, ME) });
    seen.current.add(r.message.id);
    lastSeq.current = r.message.seq;
    setMsgs((c) => [...c, r.message]);
    const answer = replyTo(t);
    window.setTimeout(() => { void world.friendApi(friendId).send(threadId, { kind: 'text', text: answer, meta: metaFor(answer, friendId) }); }, 1000);
  };

  const compact = size.w < 760;
  const figH = compact ? Math.min(size.h * 0.44, 420) : size.h * 0.88;
  const figW = (figH * 512) / 768;
  const base = compact ? (cur && cur.plan.long ? 19 : 24) : cur && cur.plan.long ? 26 : cur && cur.plan.text.length > 24 ? 32 : 40;
  const plateKind = cur?.plan.backdrop ? MOOD_PLATE[cur.plan.backdrop] : null;
  const from = p.enterFrom;
  const figStyle = !entered && from ? { transform: `translate(${from.x * size.w}px, ${from.y * size.h}px) scale(${from.scale})`, opacity: 0.0 } : { transform: 'none', opacity: 1 };
  const name = NAMES[friendId] ?? '';
  const chat = mode === 'chat';

  return (
    <div ref={box} data-moonchat data-friend={friendId} data-mode={mode} data-mood={cur?.plan.mood ?? 'none'} style={{ position: 'absolute', inset: 0, overflow: 'hidden', fontFamily: FONT, color: INK, background: '#cdb98f' }}>
      <style>{TYPE_CSS}</style>
      {/* the room: the Moon plate, and the mood's plate fading in over it */}
      <div aria-hidden style={{ position: 'absolute', inset: 0, background: 'url(/talk/bg-moon-chat.webp) center/cover' }} />
      {(['celebrate', 'storm', 'love', 'surprise', 'magic', 'laugh'] as const).map((k) => (
        <div key={k} aria-hidden data-plate={k} style={{ position: 'absolute', inset: 0, background: `url(/ui/chatfx/bg-${k}.webp) center/cover`, opacity: plateKind === k ? 0.82 : 0, transition: 'opacity 700ms ease', willChange: calm ? undefined : 'opacity' }} />
      ))}
      {p.onClose && <button aria-label="もどる" onClick={p.onClose} style={{ position: 'absolute', left: 12, top: 12, width: 44, height: 44, borderRadius: '50%', border: 'none', background: CREAM, cursor: 'pointer', zIndex: 5 }}><svg width="18" height="18" viewBox="0 0 18 18"><path d="M11 3 L5 9 L11 15" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg></button>}

      {/* the speaker: tap = the line, tap again = the chat */}
      <div onClick={() => (chat ? cur && setCur({ ...cur, key: `${cur.key.split('.')[0]}.${Date.now()}` }) : setMode('chat'))} data-tap-figure style={{ position: 'absolute', left: compact ? (size.w - figW) / 2 : size.w * 0.02, bottom: compact ? size.h - figH - (chat ? 6 : 0) - 8 : size.h * 0.012, width: figW, height: figH, transition: 'transform 650ms cubic-bezier(.2,.9,.25,1), opacity 300ms', transformOrigin: '50% 100%', cursor: 'pointer', ...figStyle }}>
        <div aria-hidden style={{ position: 'absolute', left: '12%', right: '12%', bottom: -figH * 0.012, height: figH * 0.05, borderRadius: '50%', background: '#4a331c', opacity: 0.22 }} />
        <FlatFigure id={friendId} h={figH} plan={cur?.plan ?? null} lineKey={cur?.key ?? 'none'} mouth={mouth} calm={calm} />
        {!calm && cur?.plan.particles && <div key={`pt-${cur.key}`} style={{ position: 'absolute', inset: 0 }}><Particles kind={cur.plan.particles} n={light ? 0 : 12} /></div>}
      </div>

      {/* the typography + the chat */}
      <div style={{ position: 'absolute', ...(compact ? { left: 14, right: 14, top: figH + 16, bottom: 0 } : { left: size.w * 0.44, right: 22, top: 0, bottom: 0 }), display: 'flex', flexDirection: 'column', minHeight: 0, pointerEvents: 'none' }}>
        <div style={{ position: 'relative', flex: chat ? '0 0 auto' : 1, minHeight: compact ? 90 : 250, maxHeight: compact ? 150 : 360, display: 'flex', alignItems: 'center', padding: compact ? '8px 4px' : '40px 6px 6px', marginTop: compact ? 0 : '6%' }}>
          {cur && (
            <div key={cur.key} data-line={cur.plan.mood} style={{ position: 'relative', padding: compact ? '10px 16px' : '18px 28px', maxWidth: '100%', pointerEvents: 'auto' }}>
              <div aria-hidden style={{ position: 'absolute', inset: 0, background: '#fff6dcf2', borderRadius: '34% 40% 38% 32% / 46% 42% 40% 44%', borderLeft: `6px solid ${cur.plan.colour}`, boxShadow: '0 4px 0 #6b4a2e22' }} />
              <div style={{ position: 'relative' }}>
                <TypeLine plan={cur.plan} base={base} calm={calm} />
                <PlayButton style={{ position: 'absolute', right: -6, bottom: -10 }} />
              </div>
            </div>
          )}
        </div>
        {chat && (
          <>
            <div ref={log} data-chat-log style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '4px 2px 6px', pointerEvents: 'auto', maskImage: 'linear-gradient(transparent 0, #000 18px)' }}>
              {msgs.filter((m) => m.text && !m.deleted).slice(-8).map((m) => {
                const mine = m.senderId === ME;
                return (
                  <div key={m.id} data-msg={m.id} data-mine={mine ? 1 : 0} style={{ display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start', alignItems: 'center', gap: 6, margin: '4px 0' }}>
                    {!mine && <PlayButton small />}
                    <div onClick={mine ? undefined : () => show(m)} style={{ maxWidth: '80%', fontSize: compact ? 15 : 17, lineHeight: 1.45, padding: '6px 14px', borderRadius: 16, background: mine ? '#ffe9a8f0' : '#fffdf6e6', border: `2px solid ${INK}2a`, cursor: mine ? 'default' : 'pointer', wordBreak: 'break-word' }}>{m.text}</div>
                  </div>
                );
              })}
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '8px 2px max(14px, env(safe-area-inset-bottom)) 2px', pointerEvents: 'auto' }}>
              <input data-chat-input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) void submit(); }} style={{ flex: 1, minWidth: 0, fontSize: 17, padding: '11px 18px', borderRadius: 999, border: `2px solid ${INK}55`, background: '#fffaf0', color: INK, fontFamily: FONT, outline: 'none' }} />
              <button data-chat-send aria-label="おくる" onClick={() => void submit()} style={{ width: 48, height: 48, borderRadius: '50%', border: 'none', background: INK, cursor: 'pointer', flex: 'none' }}><svg width="20" height="20" viewBox="0 0 20 20"><path d="M3 10 L17 3 L13 17 L10 11 Z" fill={CREAM} /></svg></button>
            </div>
          </>
        )}
      </div>
      <b style={{ position: 'absolute', textAlign: 'center', top: 16, fontSize: 18, pointerEvents: 'none', background: '#fff6dcee', borderRadius: 999, padding: '2px 14px', width: 'auto', left: compact ? '50%' : size.w * 0.02 + figW / 2, transform: 'translateX(-50%)' }}>{name}</b>

      {(p.chrome ?? !compact) && (
        <div data-lab-chrome style={{ position: 'absolute', right: 10, top: 8, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end', maxWidth: compact ? '70%' : '56%', zIndex: 6, fontSize: 12 }}>
          {FRIEND_IDS.map((id) => (
            <button key={id} data-pick={id} aria-label={NAMES[id]} onClick={() => setFriendId(id)} style={{ width: 28, height: 28, borderRadius: '50%', border: `2px solid ${id === friendId ? INK : 'transparent'}`, padding: 0, background: `#f3e4c2 url(/lab/chibi2d/${id}-t.webp) 50% 3%/210% auto no-repeat`, cursor: 'pointer' }} />
          ))}
          {(['calm', 'normal', 'strong'] as FxLevel[]).map((l) => (
            <button key={l} data-level={l} onClick={() => setLevel({ gag: l, show: l })} style={{ padding: '3px 8px', borderRadius: 999, border: `2px solid ${INK}`, background: level.show === l ? INK : 'transparent', color: level.show === l ? CREAM : INK, fontFamily: FONT, fontSize: 12, cursor: 'pointer' }}>{FX_LEVEL_LABEL[l]}</button>
          ))}
          <button data-mouth-toggle onClick={() => setMouth((v) => !v)} style={{ padding: '3px 8px', borderRadius: 999, border: `2px solid ${INK}`, background: mouth ? INK : 'transparent', color: mouth ? CREAM : INK, fontFamily: FONT, fontSize: 12, cursor: 'pointer' }}>くち</button>
        </div>
      )}
    </div>
  );
}

/** the voice ▶: a disabled placeholder (stage 3) */
function PlayButton({ small, style }: { small?: boolean; style?: React.CSSProperties }) {
  const s = small ? 26 : 34;
  return (
    <button data-voice="stage3" disabled title={PLAY_TITLE} aria-label="よむ" style={{ width: s, height: s, borderRadius: '50%', border: `2px solid ${INK}44`, background: '#f3e4c2', opacity: 0.5, cursor: 'not-allowed', padding: 0, flex: 'none', display: 'grid', placeItems: 'center', ...style }}>
      <svg width={s * 0.4} height={s * 0.4} viewBox="0 0 10 10"><path d="M2 1 L9 5 L2 9 Z" fill={INK} /></svg>
    </button>
  );
}
