'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatRingFriend, ChatThread } from '@/lib/core/chat/types';
import { lightMode } from '@/lib/perf/lightMode';
import { BLUENA_ITEMS, buildMoonWorld, type BluenaItem } from '@/lib/moon/moonMock';
import { friendSourceFrom, heroSourceFrom } from '@/lib/moon3d/friendSource';
import { pickFriends } from '@/lib/moon3d/orbits';
import { idle as tapIdle, tap, closeChat, type Target, type TapState, type Who } from '@/lib/moon3d/tapLogic';
import type { Phase } from '@/lib/moon3d/stateMachine';
import { CREAM, FONT, INK, UnreadBadge } from '@/components/moon/art';
import { BluenaButton } from '@/components/moon/Bluena';
import { ChatThread as ChatView } from '@/components/moon/ChatThread';
import { preloadSofaAssets } from './SofaModel';
import { craterFrom, floorFrom } from '@/lib/moon3d/groundOpts';
import { sofaVariantFrom } from '@/lib/moon3d/sofaGlb';
import { createMoonWorld, type MoonWorld, type Proj } from './moonWorld';

/**
 * /lab/moon3d: My Moon as a 3D plaza (first version, dummy data only, not wired to the core).
 * Queries: ?data=mock (default)  ?light=1|0  ?sofa=placeholder  ?dome=1 (dome up from the start)  ?nav=0 (no travel; the My~ gates are not in this version)
 *          ?friends=moon (default: the Moon friend, 1.276x a Jupiter friend) | jupiter | standin (the Moon kit's coded body)
 *          ?sofa=a|b (default b = final; placeholder = the lathe crescent)  ?floor=1..5|4|4a..4f (default 4, the quilt)  ?crater=a|b|c|none (default none)
 *          ?hero=moon (default: the Moon friend body with the player's head, always floating) | avatar (the walking Planet-mini avatar)
 *          ?move=walk (default) | float (the avatar hero only)  ?avatar=standin (the avatar hero's stand-in)  ?member=<id>  ?stream=N  ?debug=1
 */
export function Moon3DLab() {
  const light = useMemo(() => lightMode(), []);
  const params = useMemo(() => (typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search)), []);
  const data = params.get('data') ?? 'mock';
  const world = useMemo(() => buildMoonWorld(), []);
  const api = world.api;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wref = useRef<MoonWorld | null>(null);
  const [friends, setFriends] = useState<ChatRingFriend[]>([]);
  const [lines, setLines] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const [phase, setPhase] = useState<Phase>('plaza');
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [tapState, setTapState] = useState<TapState>(tapIdle);
  const [bubble, setBubble] = useState<string | null>(null);
  const tapRef = useRef<TapState>(tapIdle);
  const phaseRef = useRef<Phase>('plaza');
  const [stream, setStream] = useState(Number(params.get('stream') ?? 0) || 0);
  const [, setRev] = useState(0);
  const bluenaPick = useRef<((it: BluenaItem) => void) | null>(null);
  const badgeEls = useRef(new Map<string, HTMLElement>());
  const bubbleEl = useRef<HTMLDivElement>(null);
  const bubbleId = useRef<string | null>(null);
  const debugEl = useRef<HTMLPreElement>(null);

  const loadRing = useCallback(async () => {
    const all: ChatRingFriend[] = [];
    let cursor: string | undefined;
    do { const r = await api.ring({ cursor, limit: 12 }); all.push(...r.items); cursor = r.nextCursor ?? undefined; } while (cursor);
    setFriends(all);
    const t = await api.threads({ type: 'dm', limit: 50 });
    const m: Record<string, string> = {};
    for (const th of t.items) { const o = th.members.find((x) => x.userId !== 'me'); if (o && th.lastMessage?.preview) m[o.userId] = th.lastMessage.preview; }
    setLines(m);
  }, [api]);
  useEffect(() => { void loadRing(); }, [loadRing]);
  useEffect(() => { const iv = setInterval(() => { if (!tapRef.current.chat) void loadRing(); }, 3000); return () => clearInterval(iv); }, [loadRing]);
  // more friends stream in slowly while the plaza is idle
  useEffect(() => { const iv = setInterval(() => { if (!tapRef.current.chat && phaseRef.current === 'plaza') setStream((s) => s + 1); }, 22000); return () => clearInterval(iv); }, []);

  const picks = useMemo(() => pickFriends(friends, stream), [friends, stream]);
  useEffect(() => { wref.current?.setFriends(picks, friends.map((f) => ({ id: f.userId, colour: f.memberColor }))); }, [picks, friends, loaded]);

  const applyTap = useCallback((t: Target) => {
    const w = wref.current;
    const r = tap(tapRef.current, t, phaseRef.current, bubbleId.current, performance.now());
    tapRef.current = r.state; setTapState(r.state);
    const e = r.effect;
    if (e.type === 'openChat') {
      w?.clearPreview();
      w?.faceCamera(e.who);
      void (e.who.kind === 'bati' ? api.openBati() : api.openDm(e.who.id)).then(setThread);
    } else if (e.type === 'dash') w?.dashToFriend(e.id);
    else if (e.type === 'clearPreview') w?.clearPreview();
    else if (e.type === 'sit') w?.sit(0);
    else if (e.type === 'stand') w?.stand();
  }, [api]);
  const applyTapRef = useRef(applyTap);
  applyTapRef.current = applyTap;

  const onProject = useCallback((list: Proj[]) => {
    for (const p of list) {
      const el = badgeEls.current.get(p.id);
      if (el) { el.style.display = p.vis ? 'block' : 'none'; if (p.vis) el.style.transform = `translate(${p.x + p.px * 0.25}px, ${p.y + p.px * 0.08}px) translate(0,-100%)`; }
      if (p.id === bubbleId.current && bubbleEl.current) {
        const b = bubbleEl.current;
        b.style.display = p.vis ? 'block' : 'none';
        if (p.vis) b.style.transform = `translate(${p.x}px, ${p.y - 16}px) translate(-50%, -100%)`;
      }
    }
    if (debugEl.current && wref.current) { const s = wref.current.stats(), st = wref.current.state(); debugEl.current.textContent = `draws ${s.draws}  tris ${s.tris}\nfps ${st.fps.toFixed(0)}  worst ${st.worstFrameMs.toFixed(0)}ms\n${st.phase}  dome ${st.domeP.toFixed(2)}  ${st.move}${st.avatarReal ? '' : ' standin'}`; }
  }, []);
  const onProjectRef = useRef(onProject);
  onProjectRef.current = onProject;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let gone = false;
    let w: MoonWorld | null = null;
    // the sofa and the ring are fetched BEFORE the plaza is built (no pop-in); ?sofa=placeholder skips them
    const sofaV = sofaVariantFrom(params.get('sofa'));
    void (params.get('sofa') === 'placeholder' ? Promise.resolve(null) : preloadSofaAssets(sofaV)).then(() => {
      if (gone) return;
      w = createMoonWorld({
      canvas, light,
      move: params.get('move') === 'float' ? 'float' : 'walk',
      hero: heroSourceFrom(params.get('hero')),
      forceDome: params.get('dome') === '1',
      standIn: params.get('avatar') === 'standin',
      sofa: params.get('sofa') === 'placeholder' ? 'placeholder' : 'glb',
      sofaVariant: sofaV,
      floor: floorFrom(params.get('floor')),
      crater: craterFrom(params.get('crater')),
      friendSource: friendSourceFrom(params.get('friends')),
      member: params.get('member') ?? 'p2',
      pics: BLUENA_ITEMS.slice(0, 6).map((b) => b.img),
      dpr: Number(params.get('dpr')) || 1, // 1x (R-PERF-01); ?dpr= overrides
      onPhase: (p) => { phaseRef.current = p; setPhase(p); },
      onTap: (t) => applyTapRef.current(t),
      onPreview: (id) => { bubbleId.current = id; setBubble(id); },
      onProject: (l) => onProjectRef.current(l),
    });
      wref.current = w;
      setLoaded(true);
      (window as unknown as { __moon3d: unknown }).__moon3d = { world: w, tap: (t: Target) => applyTapRef.current(t) };
    });
    return () => { gone = true; w?.dispose(); wref.current = null; };
  }, [light, params]);

  const closeThread = () => {
    setThread(null);
    const s = closeChat(tapRef.current);
    tapRef.current = s; setTapState(s);
    wref.current?.faceCamera(null);
    void loadRing();
  };
  const bubbleFriend = bubble ? friends.find((f) => f.userId === bubble) : null;
  const shown = new Set(picks.map((o) => o.userId));
  const compact = typeof window !== 'undefined' && window.innerWidth < 700;
  const showUi = phase === 'plaza' && !thread;
  void data;

  return (
    <div data-moon3d data-phase={phase} style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: '#0d1334', fontFamily: FONT, color: INK, touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}>
      <div style={{ position: 'absolute', inset: 0 }}>
        <canvas ref={canvasRef} data-moon3d-canvas style={{ width: '100%', height: '100%', display: 'block' }} />
      </div>
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
        {friends.filter((f) => f.unread > 0 && shown.has(f.userId)).map((f) => (
          <div key={f.userId} ref={(el) => { if (el) badgeEls.current.set(f.userId, el); else badgeEls.current.delete(f.userId); }} data-badge={f.userId} style={{ position: 'absolute', left: 0, top: 0, display: 'none', visibility: showUi ? 'visible' : 'hidden' }}>
            <UnreadBadge n={f.unread} size={22} />
          </div>
        ))}
        {bubble && showUi && (
          <div ref={bubbleEl} data-bubble={bubble} style={{ position: 'absolute', left: 0, top: 0, display: 'none', maxWidth: 230 }}>
            <div style={{ background: CREAM, border: `2px solid ${INK}44`, borderRadius: 16, padding: '8px 14px', fontSize: 16, lineHeight: 1.4, color: INK, boxShadow: `0 2px 0 ${INK}22` }}>
              <b style={{ fontSize: 13, display: 'block', opacity: 0.7 }}>{bubbleFriend?.displayName}</b>
              {lines[bubble] ?? '…'}
            </div>
            <svg width="22" height="12" viewBox="0 0 22 12" style={{ display: 'block', margin: '-2px auto 0' }}><path d="M3 0 L11 11 L19 0 Z" fill={CREAM} stroke={`${INK}44`} strokeWidth="2" strokeLinejoin="round" /><path d="M5 0 L17 0" stroke={CREAM} strokeWidth="3" /></svg>
          </div>
        )}
      </div>
      {(phase === 'seated' || phase === 'seatedLoading') && !thread && (
        <button data-stand aria-label="もどる" onClick={() => wref.current?.stand()} style={{ position: 'absolute', left: 16, top: 16, width: 52, height: 52, borderRadius: '50%', border: 'none', background: CREAM, cursor: 'pointer', boxShadow: `0 3px 0 ${INK}33`, zIndex: 20 }}>
          <svg width="20" height="20" viewBox="0 0 18 18"><path d="M11 3 L5 9 L11 15" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      )}
      {params.get('debug') === '1' && <pre ref={debugEl} style={{ position: 'absolute', right: 8, top: 8, margin: 0, padding: '4px 8px', background: '#000a', color: '#fff', fontSize: 11, zIndex: 40, pointerEvents: 'none' }} />}
      {thread && <ChatView key={thread.id} api={api} friendApi={world.friendApi} thread={thread} bati={thread.type === 'bati'} compact={compact} onBack={closeThread} onChanged={() => setRev((r) => r + 1)} bluenaPick={bluenaPick} />}
      <BluenaButton onPick={thread ? (it) => bluenaPick.current?.(it) : undefined} />
    </div>
  );
}
export type { Who };
