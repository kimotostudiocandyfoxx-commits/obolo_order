'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatApi, ChatMessage, ChatThread as Thread } from '@/lib/core/chat/types';
import { moodOf, type ChatMood } from '@/lib/talk/chatFx';
import { mouthAt, track, type LipTrack, type Viseme } from '@/lib/rig/lipsync';
import { CANNED, DUMMY_PICS, ME, type BluenaItem } from '@/lib/moon/moonMock';
import { CREAM, Dabs, FONT, Figure, INK, Mark, type MarkKind } from './art';
import { batiLook, batiTint, type BatiLook } from '@/lib/bati/looks';

/** the mood of a line -> the flat mark by the head (no emoji, no glow) */
export const MARK_OF: Partial<Record<ChatMood, MarkKind>> = { joy: 'sparkle', praise: 'sparkle', celebrate: 'sparkle', magic: 'sparkle', moved: 'heart', surprise: 'lines', shock: 'lines', angry: 'anger', awkward: 'sweat', fail: 'sweat' };
const OPEN: Record<Viseme, number> = { rest: 0, m: 0, i: 0.3, e: 0.5, a: 1, o: 0.75, u: 0.4, wide: 0.35 };
const openness = (p: { a: Viseme; b: Viseme; k: number; amp: number }) => (OPEN[p.a] * (1 - p.k) + OPEN[p.b] * p.k) * p.amp;

/**
 * The speaker (left): Bati swaps its closed / talking picture (the existing 2D swap), a friend's chibi is a flat picture and nods while speaking.
 * TODO(mouth): a flat open/closed mouth overlay for the per-user chibi (placed from the head's front view; MOON-UI.md §3.1 gap) and the
 * expression-from-words rule set for ordinary users. Today: nod + a flat mark chosen by lib/talk/chatFx moodOf, driven by lib/rig/lipsync.
 */
function Speaker({ bati, look, userId, line, h }: { bati: boolean; look: BatiLook; userId: string; line: { id: string; text: string } | null; h: number }) {
  const [open, setOpen] = useState(0);
  const [mark, setMark] = useState<MarkKind | null>(null);
  const trk = useRef<LipTrack | null>(null);
  useEffect(() => {
    if (!line?.text) return;
    const dur = Math.min(6, 0.45 + [...line.text].length * 0.16);
    trk.current = track(line.text, dur, { seed: line.id.length });
    setMark(MARK_OF[moodOf(line.text)] ?? null);
    const t0 = performance.now();
    let raf = 0;
    let n = 0;
    const tick = (now: number) => {
      const t = (now - t0) / 1000;
      if (t >= dur + 0.2) { setOpen(0); return; }
      if (n++ % 2 === 0) setOpen(openness(mouthAt(trk.current as LipTrack, t)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const off = setTimeout(() => setMark(null), dur * 1000 + 1400);
    return () => { cancelAnimationFrame(raf); clearTimeout(off); setOpen(0); };
  }, [line?.id, line?.text]);
  const nod = open > 0.3 ? 3 : 0;
  return (
    <div data-speaker={bati ? 'bati' : userId} data-open={open > 0.35 ? 1 : 0} style={{ position: 'relative', height: h, display: 'grid', placeItems: 'end center' }}>
      <div style={{ transform: `translateY(${nod}px)`, transition: 'transform 90ms', position: 'relative' }}>
        {bati ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img data-bati-look src={open > 0.35 && look.imageAlt ? look.imageAlt : look.image} alt="" draggable={false} style={{ height: h, maxWidth: '100%', objectFit: 'contain', display: 'block' }} />
        ) : (
          <Figure userId={userId} h={h} />
        )}
        {mark && <Mark kind={mark} size={Math.max(36, h * 0.13)} style={{ right: -h * 0.04, top: h * 0.02 }} />}
        {mark === 'sparkle' && <Dabs w={h * 0.5} h={h * 0.3} n={5} seed={7} style={{ left: -h * 0.04, top: h * 0.06 }} />}
      </div>
    </div>
  );
}

const Bubble = ({ m, mine, onTap }: { m: ChatMessage; mine: boolean; onTap: () => void }) => {
  const img = typeof m.meta?.img === 'string' ? (m.meta.img as string) : null;
  if (m.deleted) return null;
  return (
    <div data-msg={m.id} data-mine={mine ? 1 : 0} style={{ display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start', margin: '6px 0' }}>
      <div onClick={mine ? undefined : onTap} style={{ maxWidth: '78%', background: mine ? '#ffe9a8' : '#fffdf6', border: `2px solid ${INK}33`, borderRadius: 18, borderBottomRightRadius: mine ? 4 : 18, borderBottomLeftRadius: mine ? 18 : 4, padding: img ? 6 : '9px 14px', fontSize: 17, lineHeight: 1.5, color: INK, whiteSpace: 'pre-wrap', wordBreak: 'break-word', cursor: mine ? 'default' : 'pointer' }}>
        {img && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img} alt="" draggable={false} style={{ display: 'block', maxWidth: '100%', maxHeight: 220, borderRadius: 12 }} />
        )}
        {m.text && <div style={{ padding: img ? '6px 8px 2px' : 0 }}>{m.text}</div>}
      </div>
    </div>
  );
};

/**
 * A chat thread (2D, image based): the speaker on the left (big on iPad, small on a phone), the messages and the composer on the right.
 * Opens where it ended: the first unread message, else the last. Text and 2D images; sending works against the mock (local state).
 * `bluenaPick` is the hook the Bluena button uses to put one of the user's own items into this conversation.
 */
export function ChatThread({ api, friendApi, thread, bati, planetId = 'moon', compact, onBack, onChanged, bluenaPick }: {
  api: ChatApi; friendApi: (id: string) => ChatApi; thread: Thread; bati: boolean; /** the planet Bati was tapped on: its look (lib/bati/looks.ts) */ planetId?: string; compact: boolean; onBack: () => void; onChanged: () => void;
  bluenaPick: { current: ((it: BluenaItem) => void) | null };
}) {
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [pics, setPics] = useState(false);
  const [line, setLine] = useState<{ id: string; text: string } | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const lastSeq = useRef<string | undefined>(undefined);
  const etag = useRef<string | null>(null);
  const first = useRef(true);
  const other = thread.members.find((m) => m.userId !== ME);
  const look = batiLook(planetId);
  const name = bati ? look.name : (thread.type === 'group' ? thread.name : other?.displayName) ?? '';
  const speakerId = other?.userId ?? '';

  const merge = useCallback((items: ChatMessage[]) => {
    if (!items.length) return;
    setMsgs((cur) => { const ids = new Set(cur.map((m) => m.id)); return [...cur, ...items.filter((m) => !ids.has(m.id))]; });
    lastSeq.current = items[items.length - 1].seq;
  }, []);

  // open: load, find where it ended, mark read
  useEffect(() => {
    let live = true;
    void (async () => {
      const p = await api.messages(thread.id, { limit: 60 });
      if (!live) return;
      setMsgs(p.items);
      lastSeq.current = p.items[p.items.length - 1]?.seq;
      const firstUnread = p.items.find((m) => thread.lastReadSeq != null ? Number(m.seq) > Number(thread.lastReadSeq) && m.senderId !== ME : m.senderId !== ME);
      const lastTheirs = [...p.items].reverse().find((m) => m.senderId !== ME && m.text);
      requestAnimationFrame(() => {
        const el = logRef.current;
        if (!el) return;
        const target = firstUnread && thread.unread > 0 ? el.querySelector(`[data-msg="${firstUnread.id}"]`) : null;
        if (target) el.scrollTop = (target as HTMLElement).offsetTop - 12;
        else el.scrollTop = el.scrollHeight;
      });
      if (lastTheirs && !bati) setLine({ id: lastTheirs.id, text: lastTheirs.text as string });
      await api.markRead(thread.id);
      onChanged();
      first.current = false;
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thread.id]);

  // polling (the real core polls every 5 s with If-None-Match; the mock answers at once)
  useEffect(() => {
    const iv = setInterval(async () => {
      if (first.current) return;
      const r = await api.pollMessages(thread.id, { after: lastSeq.current, etag: etag.current });
      etag.current = r.etag;
      if (!r.page?.items.length) return;
      merge(r.page.items);
      const their = [...r.page.items].reverse().find((m) => m.senderId !== ME && m.text);
      if (their) setLine({ id: their.id, text: their.text as string });
      await api.markRead(thread.id);
      onChanged();
      requestAnimationFrame(() => { const el = logRef.current; if (el) el.scrollTop = el.scrollHeight; });
    }, 800);
    return () => clearInterval(iv);
  }, [api, thread.id, merge, onChanged]);

  const down = () => requestAnimationFrame(() => { const el = logRef.current; if (el) el.scrollTop = el.scrollHeight; });
  const reply = useCallback((pre?: string) => {
    // a dummy answer from the friend (local, after a moment); Bati answers the same way
    window.setTimeout(async () => {
      try {
        const body = { kind: 'text' as const, text: pre ?? CANNED[Math.floor(Math.random() * CANNED.length)] };
        if (bati) { const id = `bati-${Date.now()}`; const m: ChatMessage = { id, seq: String(Date.now()), threadId: thread.id, senderId: 'bati', kind: 'text', text: body.text, media: null, seconds: null, workId: null, meta: {}, createdAt: new Date().toISOString(), deleted: false }; setMsgs((c) => [...c, m]); setLine({ id, text: body.text }); down(); return; }
        if (thread.type === 'dm' && other) await friendApi(other.userId).send(thread.id, body);
        else if (thread.type === 'group') { const o = thread.members.find((m) => m.userId !== ME); if (o) await friendApi(o.userId).send(thread.id, body); }
      } catch { /* the lab ignores a failed dummy answer */ }
    }, 1100);
  }, [bati, friendApi, other, thread.id, thread.members, thread.type]);

  const send = async (b: { kind: 'text'; text: string } | { kind: 'image'; mediaId: string; meta: Record<string, unknown>; text?: string }) => {
    const r = await api.send(thread.id, b);
    merge([r.message]);
    onChanged();
    down();
    reply();
  };
  const submit = () => { const t = text.trim(); if (!t) return; setText(''); void send({ kind: 'text', text: t }); };
  // the Bluena button: choosing one of the user's own items sends it into this conversation
  useEffect(() => {
    bluenaPick.current = (it) => void send({ kind: 'image', mediaId: `bluena-${it.id}`, meta: { img: it.img, from: 'bluena' } });
    return () => { bluenaPick.current = null; };
  });

  const figH = compact ? 150 : 520;
  return (
    <div data-chat={thread.id} data-type={thread.type} data-planet={bati ? planetId : undefined} onClick={(e) => e.stopPropagation()} style={{ position: 'absolute', inset: 0, zIndex: 50, display: 'flex', flexDirection: compact ? 'column' : 'row', background: bati ? `linear-gradient(${batiTint(look)}, #e8dcc2)` : 'linear-gradient(#cfe0f5, #e8dcc2)', fontFamily: FONT, color: INK }}>
      <div style={{ position: 'relative', flex: compact ? 'none' : '0 0 38%', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', padding: compact ? '8px 0 0' : '0 0 40px' }}>
        <button aria-label="もどる" data-chat-back onClick={onBack} style={{ position: 'absolute', left: 12, top: 12, width: 44, height: 44, borderRadius: '50%', border: 'none', background: CREAM, cursor: 'pointer', zIndex: 2 }}>
          <svg width="18" height="18" viewBox="0 0 18 18"><path d="M11 3 L5 9 L11 15" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <b style={{ position: 'absolute', top: 18, left: 0, right: 0, textAlign: 'center', fontSize: 20, pointerEvents: 'none' }}>{name}</b>
        {thread.type === 'group' ? (
          <div style={{ display: 'flex', gap: compact ? 4 : 10, alignItems: 'flex-end', marginTop: 40 }}>{thread.members.filter((m) => m.userId !== ME).slice(0, 3).map((m) => <Figure key={m.userId} userId={m.userId} h={compact ? 96 : 300} />)}</div>
        ) : (
          <Speaker bati={bati} look={look} userId={speakerId} line={line} h={figH} />
        )}
      </div>
      <div style={{ flex: 1, minHeight: 0, minWidth: 0, display: 'flex', flexDirection: 'column', background: CREAM, borderLeft: compact ? 'none' : `3px solid ${INK}22`, borderTop: compact ? `3px solid ${INK}22` : 'none' }}>
        <div ref={logRef} data-chat-log style={{ position: 'relative', flex: 1, overflowY: 'auto', padding: '14px 18px 8px' }}>
          {msgs.map((m) => <Bubble key={m.id} m={m} mine={m.senderId === ME} onTap={() => m.text && setLine({ id: m.id + Date.now(), text: m.text })} />)}
        </div>
        {pics && (
          <div style={{ display: 'flex', gap: 8, padding: '6px 14px', overflowX: 'auto' }}>
            {DUMMY_PICS.map((p) => (
              <button key={p} data-pic aria-label="おくる" onClick={() => { setPics(false); void send({ kind: 'image', mediaId: 'local', meta: { img: p } }); }} style={{ border: 'none', padding: 0, borderRadius: 10, overflow: 'hidden', width: 64, height: 64, flex: 'none', cursor: 'pointer' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              </button>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '8px 14px max(14px, env(safe-area-inset-bottom)) 14px' }}>
          <div style={{ width: 66, flex: 'none' }} aria-hidden />
          <button data-pic-toggle aria-label="しゃしん" onClick={() => setPics((v) => !v)} style={{ width: 42, height: 42, borderRadius: '50%', border: 'none', background: '#f3e4c2', cursor: 'pointer', flex: 'none' }}>
            <svg width="22" height="22" viewBox="0 0 22 22"><rect x="2" y="4" width="18" height="14" rx="3" fill="none" stroke={INK} strokeWidth="2" /><circle cx="8" cy="9.5" r="2" fill={INK} /><path d="M3 16 L9 11 L13 14 L16 12 L20 16" fill="none" stroke={INK} strokeWidth="2" strokeLinejoin="round" /></svg>
          </button>
          <input data-chat-input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) submit(); }} style={{ flex: 1, minWidth: 0, fontSize: 17, padding: '10px 16px', borderRadius: 999, border: `2px solid ${INK}44`, background: '#fffaf0', color: INK, fontFamily: FONT, outline: 'none' }} />
          <button data-chat-send aria-label="おくる" onClick={submit} style={{ width: 46, height: 46, borderRadius: '50%', border: 'none', background: INK, cursor: 'pointer', flex: 'none' }}>
            <svg width="20" height="20" viewBox="0 0 20 20"><path d="M3 10 L17 3 L13 17 L10 11 Z" fill={CREAM} /></svg>
          </button>
        </div>
      </div>
    </div>
  );
}
