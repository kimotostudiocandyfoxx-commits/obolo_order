'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatMessage } from '@/lib/core/chat/types';
import { lightMode } from '@/lib/perf/lightMode';
import { renderPlan, type RenderPlan } from '@/lib/moonchat/adapter';
import { FRIEND_IDS } from '@/lib/moonchat/faceBoxes';
import { stickerUrls, usable, type StickerSet } from '@/lib/moonchat/stickers';
import { ME, NAMES, OPENING, buildChatWorld, metaFor, replyTo, type ChatWorld } from '@/lib/moonchat/world';
import { FlatFigure } from './FlatFigure';
import { FONT, TYPE_CSS, TypeLine } from './TypeLine';

/**
 * The Moon's 1-1 expressive chat, stage 1b (owner redesign 12/20): it is an OVERLAY on the Moon plaza, not a screen.
 *   - TRANSPARENT background: the live 3D canvas (or, in the lab, a stand-in image behind this view) stays visible. No mood backdrops
 *     (kept behind `backdrop` for comparison only); the mood shows as the figure, flat marks, the text effect and a very faint sky tint.
 *   - no bubbles, no plate: lines FLOAT in the air beside the figure (manga typography, light letters with a dark brush edge, appearing at
 *     the voice's pace); older lines drift up and fade; your own typed lines float lower on the other side. A small input sits at the bottom.
 *   - the figure: expression STICKERS (closed/open pairs, lib/moonchat/stickers) when a set is given, else the flat chibi + vector mouth.
 *   - the hand-over from the 3D plaza is a phase sequence: 'approach' (the 3D friend is shown by the caller; the 2D figure is hidden) ->
 *     'cutover' (a soft zoom + cross-fade with flat brush dabs: the 2D figure takes over) -> 'idle' -> 'speaking' (a line is being said).
 *     Uncontrolled in the lab (`autoCutover` plays it); the plaza can drive it with `phase` and listen to `onPhase` / `onReady`.
 */
const INK = '#6b4a2e';
const CREAM = '#fff6de';
export type Phase = 'approach' | 'cutover' | 'idle' | 'speaking';
export const CUTOVER_MS = 700;

export type MoonChatViewProps = {
  world?: ChatWorld;
  friendId: string;
  /** viewer setting (receiver side, local only): 'reduced' = エフェクト ひかえめ (no motion beyond breathing). prefers-reduced-motion and light mode also force it */
  effects?: 'normal' | 'reduced';
  /** the figure source: stickers if given (else the flat chibi) */
  stickers?: StickerSet | null;
  /** controlled phase (the plaza drives it); omit = the view runs the sequence itself */
  phase?: Phase;
  /** uncontrolled: start in 'approach' and cut over by itself after this many ms (the lab's hand-over demo); 0/undefined = start in 'idle' */
  autoCutover?: number;
  onPhase?: (p: Phase) => void;
  /** the 2D figure's picture(s) are loaded: the plaza may cut over now */
  onReady?: () => void;
  enterFrom?: { x: number; y: number; scale: number } | null;
  onClose?: () => void;
  chrome?: boolean | undefined;
  /** play a first line from the friend ('' = none: the figure listens) */
  firstLine?: string;
  /** vector mouth overlay on the flat chibi (fallback path; ?mouth=vector). Ignored when stickers are given */
  mouth?: boolean;
  /** the stage-1 mood plates behind the figure (comparison only; off by default) */
  backdrop?: boolean;
};

const MOOD_PLATE = { celebrate: 'celebrate', storm: 'storm', love: 'love', surprise: 'surprise', magic: 'magic', laugh: 'laugh' } as const;
type Line = { key: string; side: 'them' | 'me'; plan: RenderPlan };

export function MoonChatView(p: MoonChatViewProps) {
  const world = useMemo(() => p.world ?? buildChatWorld(), [p.world]);
  const [friendId, setFriendId] = useState(p.friendId);
  const [effects, setEffects] = useState<'normal' | 'reduced'>(() => { try { return p.effects ?? (localStorage.getItem('obolo.moonchat.effects') === 'reduced' ? 'reduced' : 'normal'); } catch { return p.effects ?? 'normal'; } });
  const setFx = (v: 'normal' | 'reduced') => { setEffects(v); try { localStorage.setItem('obolo.moonchat.effects', v); } catch { /* not saved */ } };
  const [mouth, setMouth] = useState(p.mouth ?? true);
  const light = useMemo(() => lightMode(), []);
  const reduced = useMemo(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  const calm = light || reduced || effects === 'reduced';
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1180, h: 820 });
  const [lines, setLines] = useState<Line[]>([]);
  const [cur, setCur] = useState<{ key: string; plan: RenderPlan } | null>(null);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [inner, setInner] = useState<Phase>(p.autoCutover ? 'approach' : 'idle');
  const phase = p.phase ?? inner;
  const [entered, setEntered] = useState(!p.enterFrom);
  const lastSeq = useRef<string | undefined>(undefined);
  const etag = useRef<string | null>(null);
  const seen = useRef(new Set<string>());
  const queue = useRef<ChatMessage[]>([]);
  const api = world.api;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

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
    if (!p.enterFrom) return;
    const t = requestAnimationFrame(() => requestAnimationFrame(() => setEntered(true)));
    return () => cancelAnimationFrame(t);
  }, [p.enterFrom]);

  // preload the stickers (a swap never waits for the network), then say ready
  const stickerKey = p.stickers?.id ?? '';
  useEffect(() => {
    const urls = usable(p.stickers) ? stickerUrls(p.stickers.slots) : [`/lab/chibi2d/${friendId}.webp`];
    let left = urls.length;
    let dead = false;
    urls.forEach((u) => { const im = new Image(); im.onload = im.onerror = () => { if (!dead && --left === 0) p.onReady?.(); }; im.src = u; });
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [friendId, stickerKey]);
  // the lab's hand-over: approach -> cutover -> idle
  useEffect(() => {
    if (!p.autoCutover || p.phase) return;
    const a = window.setTimeout(() => go('cutover'), p.autoCutover);
    const b = window.setTimeout(() => go('idle'), p.autoCutover + CUTOVER_MS);
    return () => { clearTimeout(a); clearTimeout(b); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.autoCutover, p.phase]);

  const speak = useCallback((m: ChatMessage) => {
    if (!m.text) return;
    const plan = renderPlan({ text: m.text, speaker: { id: m.senderId ?? friendId } });
    const key = `${m.id}.${Date.now()}`;
    setCur({ key, plan });
    setLines((c) => [...c.filter((l) => !l.key.startsWith(`${m.id}.`)), { key, side: 'them' as const, plan }].slice(-10));
    if (!p.phase) setInner('speaking');
    p.onPhase?.('speaking');
    window.setTimeout(() => { if (!p.phase && phaseRef.current === 'speaking') setInner('idle'); }, plan.seconds * 1000 + 600);
  }, [friendId, p]);
  // a line that arrives before the cutover waits for it
  useEffect(() => {
    if (phase === 'approach' || phase === 'cutover') return;
    const q = queue.current.splice(0);
    q.forEach(speak);
  }, [phase, speak]);

  useEffect(() => {
    let live = true;
    seen.current = new Set();
    setLines([]);
    setCur(null);
    void (async () => {
      const th = await api.openDm(friendId);
      if (!live) return;
      setThreadId(th.id);
      const first = p.firstLine ?? OPENING;
      if (first) window.setTimeout(() => { void world.friendApi(friendId).send(th.id, { kind: 'text', text: first, meta: metaFor(first, friendId) }); }, p.autoCutover ? p.autoCutover + 900 : 500);
      const page = await api.messages(th.id, { limit: 60 });
      if (!live) return;
      page.items.forEach((m) => seen.current.add(m.id));
      lastSeq.current = page.items[page.items.length - 1]?.seq;
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [friendId, api]);

  useEffect(() => {
    if (!threadId) return;
    const iv = setInterval(async () => {
      const r = await api.pollMessages(threadId, { after: lastSeq.current, etag: etag.current });
      etag.current = r.etag;
      const items = r.page?.items ?? [];
      if (!items.length) return;
      lastSeq.current = items[items.length - 1].seq;
      for (const m of items) {
        if (seen.current.has(m.id)) continue;
        seen.current.add(m.id);
        if (m.senderId === ME) continue;
        if (phaseRef.current === 'approach' || phaseRef.current === 'cutover') queue.current.push(m);
        else speak(m);
      }
      void api.markRead(threadId);
    }, 400);
    return () => clearInterval(iv);
  }, [api, threadId, speak]);

  const submit = async () => {
    const t = text.trim();
    if (!t || !threadId) return;
    setText('');
    const r = await api.send(threadId, { kind: 'text', text: t, meta: metaFor(t, ME) });
    seen.current.add(r.message.id);
    lastSeq.current = r.message.seq;
    const plan = renderPlan({ text: t, speaker: { id: ME }, meta: r.message.meta });
    setLines((c) => [...c, { key: `${r.message.id}.me`, side: 'me' as const, plan }].slice(-10));
    const answer = replyTo(t);
    window.setTimeout(() => { void world.friendApi(friendId).send(threadId, { kind: 'text', text: answer, meta: metaFor(answer, friendId) }); }, 1000);
  };

  const compact = size.w < 760;
  const figH = compact ? Math.min(size.h * 0.46, 430) : size.h * 0.9;
  const figW = (figH * 512) / 768;
  const figLeft = compact ? (size.w - figW) / 2 : size.w * 0.1;
  const base = compact ? 24 : 36;
  const textLeft = compact ? 18 : figLeft + figW + 24;
  const textW = compact ? size.w - 36 : Math.max(260, size.w - textLeft - 30);
  const plateKind = p.backdrop && cur?.plan.backdrop ? MOOD_PLATE[cur.plan.backdrop] : null;
  const from = p.enterFrom;
  const hidden = phase === 'approach';
  const cut = phase === 'cutover';
  const figStyle = !entered && from ? { transform: `translate(${from.x * size.w}px, ${from.y * size.h}px) scale(${from.scale})`, opacity: 0 } : hidden ? { transform: 'scale(1.1)', opacity: 0 } : { transform: 'none', opacity: 1 };
  const name = NAMES[friendId] ?? '';

  // floating lines: the newest of each side sits at its anchor; older ones drift up (by their estimated height) and fade
  const them = lines.filter((l) => l.side === 'them').slice(-4).reverse();
  const mine = lines.filter((l) => l.side === 'me').slice(-2).reverse();
  const rowsOf = (l: Line, b: number, w: number) => Math.max(1, Math.ceil(([...l.plan.text].length * b * 1.05) / w));
  const stack = (arr: Line[], b: number, w: number, fade: number[]) => {
    let off = 0;
    return arr.map((l, i) => {
      const hgt = rowsOf(l, b, w) * b * 1.55 + 14;
      const y = off;
      off += hgt;
      return { l, y, o: fade[i] ?? 0 };
    });
  };
  const zoneBottom = compact ? size.h * 0.78 : size.h * 0.62;
  const myBase = compact ? 20 : 26;
  const myW = compact ? size.w * 0.7 : Math.min(textW, 420);

  return (
    <div ref={box} data-moonchat data-phase={phase} data-friend={friendId} data-mood={cur?.plan.mood ?? 'none'} style={{ position: 'absolute', inset: 0, overflow: 'hidden', fontFamily: FONT, color: CREAM, background: 'transparent' }}>
      <style>{TYPE_CSS}</style>
      {/* mood: a very faint sky tint only (the old plates stay behind ?backdrop=1) */}
      <div aria-hidden data-tint style={{ position: 'absolute', inset: 0, background: cur?.plan.colour ?? 'transparent', opacity: cur && cur.plan.mood !== 'calm' && !calm ? 0.07 : 0, transition: 'opacity 900ms ease, background 900ms ease' }} />
      {p.backdrop && (['celebrate', 'storm', 'love', 'surprise', 'magic', 'laugh'] as const).map((k) => (
        <div key={k} aria-hidden data-plate={k} style={{ position: 'absolute', inset: 0, background: `url(/ui/chatfx/bg-${k}.webp) center/cover`, opacity: plateKind === k ? 0.82 : 0, transition: 'opacity 700ms ease' }} />
      ))}
      {p.onClose && <button aria-label="もどる" onClick={p.onClose} style={{ position: 'absolute', left: 12, top: 12, width: 44, height: 44, borderRadius: '50%', border: 'none', background: CREAM, cursor: 'pointer', zIndex: 5 }}><svg width="18" height="18" viewBox="0 0 18 18"><path d="M11 3 L5 9 L11 15" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg></button>}

      {/* the speaker, frontal and big; the cutover is a soft zoom + cross-fade with a few flat dabs (no glow) */}
      <div data-tap-figure onClick={() => cur && setCur({ ...cur, key: `${cur.key.split('.')[0]}.${Date.now()}` })} style={{ position: 'absolute', left: figLeft, bottom: compact ? size.h - figH - 70 : size.h * 0.01, width: figW, height: figH, transition: `transform ${cut ? CUTOVER_MS : 650}ms cubic-bezier(.2,.9,.25,1), opacity ${cut ? CUTOVER_MS : 300}ms ease`, transformOrigin: '50% 60%', cursor: 'pointer', ...figStyle }}>
        <div aria-hidden style={{ position: 'absolute', left: '14%', right: '14%', bottom: -figH * 0.01, height: figH * 0.045, borderRadius: '50%', background: '#0b0820', opacity: 0.35 }} />
        <FlatFigure id={friendId} h={figH} plan={cur?.plan ?? null} lineKey={cur?.key ?? 'none'} mouth={mouth} calm={calm} stickers={p.stickers ?? null} />
        {cut && !calm && <CutDabs />}
      </div>

      {/* the friend's lines, floating */}
      <div data-floating style={{ position: 'absolute', left: textLeft, width: textW, top: 0, bottom: size.h - zoneBottom, pointerEvents: 'none' }}>
        {stack(them, base, textW, [1, 0.55, 0.3, 0.12]).map(({ l, y, o }) => {
          const b = l.plan.long ? base * 0.78 : l.plan.text.length > 22 ? base * 0.9 : base;
          return (
            <div key={l.key} data-line={l.plan.mood} data-age={them.indexOf(l)} style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', transform: `translateY(${-y}px)`, opacity: hidden || cut ? 0 : o, transition: 'transform 800ms cubic-bezier(.3,.8,.3,1), opacity 800ms ease' }}>
              <TypeLine plan={l.plan} base={b} calm={calm || o < 1} />
            </div>
          );
        })}
      </div>
      {/* your own lines, lower on the other side */}
      <div aria-hidden={false} style={{ position: 'absolute', right: compact ? 18 : 26, width: myW, bottom: compact ? 92 : 104, height: 0, pointerEvents: 'none' }}>
        {stack(mine, myBase, myW, [0.95, 0.4]).map(({ l, y, o }) => (
          <div key={l.key} data-line-me style={{ position: 'absolute', right: 0, bottom: 0, maxWidth: '100%', transform: `translateY(${-y}px)`, opacity: o, textAlign: 'right', transition: 'transform 800ms cubic-bezier(.3,.8,.3,1), opacity 800ms ease' }}>
            <div style={{ display: 'inline-block' }}><TypeLine plan={l.plan} base={myBase} calm tone="me" /></div>
          </div>
        ))}
      </div>

      {/* the small input */}
      <div style={{ position: 'absolute', left: compact ? 14 : '50%', right: 14, bottom: 0, display: 'flex', gap: 8, alignItems: 'center', padding: '8px 2px max(14px, env(safe-area-inset-bottom)) 2px' }}>
        <input data-chat-input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) void submit(); }} style={{ flex: 1, minWidth: 0, fontSize: 17, padding: '10px 18px', borderRadius: 999, border: `2px solid ${CREAM}55`, background: '#1d163399', color: CREAM, fontFamily: FONT, outline: 'none' }} />
        <button data-chat-send aria-label="おくる" onClick={() => void submit()} style={{ width: 44, height: 44, borderRadius: '50%', border: 'none', background: CREAM, cursor: 'pointer', flex: 'none' }}><svg width="18" height="18" viewBox="0 0 20 20"><path d="M3 10 L17 3 L13 17 L10 11 Z" fill="#1d1633" /></svg></button>
        {/* the voice play button: a disabled placeholder (stage 3) */}
        <button data-voice="stage3" disabled title="こえは、このあと（まだ）" aria-label="よむ" style={{ width: 38, height: 38, borderRadius: '50%', border: `2px solid ${CREAM}44`, background: 'transparent', opacity: 0.45, cursor: 'not-allowed', padding: 0, flex: 'none', display: 'grid', placeItems: 'center' }}><svg width="14" height="14" viewBox="0 0 10 10"><path d="M2 1 L9 5 L2 9 Z" fill={CREAM} /></svg></button>
      </div>
      <b style={{ position: 'absolute', left: figLeft + figW / 2, transform: 'translateX(-50%)', top: 16, fontSize: 16, pointerEvents: 'none', color: CREAM, WebkitTextStroke: '4px #1d1633', paintOrder: 'stroke fill' }}>{name}</b>

      {(p.chrome ?? !compact) && (
        <div data-lab-chrome style={{ position: 'absolute', right: 10, top: 8, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end', maxWidth: compact ? '70%' : '56%', zIndex: 6, fontSize: 12 }}>
          {FRIEND_IDS.map((id) => (
            <button key={id} data-pick={id} aria-label={NAMES[id]} onClick={() => setFriendId(id)} style={{ width: 28, height: 28, borderRadius: '50%', border: `2px solid ${id === friendId ? CREAM : 'transparent'}`, padding: 0, background: `#f3e4c2 url(/lab/chibi2d/${id}-t.webp) 50% 3%/210% auto no-repeat`, cursor: 'pointer' }} />
          ))}
          {(['normal', 'reduced'] as const).map((v) => (
            <button key={v} data-effects={v} onClick={() => setFx(v)} style={{ padding: '3px 8px', borderRadius: 999, border: `2px solid ${CREAM}`, background: effects === v ? CREAM : 'transparent', color: effects === v ? '#1d1633' : CREAM, fontFamily: FONT, fontSize: 12, cursor: 'pointer' }}>{v === 'normal' ? 'エフェクト：ふつう' : 'ひかえめ'}</button>
          ))}
          <button data-mouth-toggle onClick={() => setMouth((v) => !v)} style={{ padding: '3px 8px', borderRadius: 999, border: `2px solid ${CREAM}`, background: mouth ? CREAM : 'transparent', color: mouth ? '#1d1633' : CREAM, fontFamily: FONT, fontSize: 12, cursor: 'pointer' }}>くち</button>
        </div>
      )}
    </div>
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
