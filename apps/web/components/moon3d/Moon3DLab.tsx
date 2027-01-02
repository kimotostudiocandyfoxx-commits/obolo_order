'use client';

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BabbleDebug } from '@/components/moonchat/BabbleDebug';
import { installBabbleUnlock } from '@/lib/moonchat/babbleWire';
import type { ChatRingFriend, ChatThread } from '@/lib/core/chat/types';
import { lightMode } from '@/lib/perf/lightMode';
import { BLUENA_ITEMS, buildMoonWorld, type BluenaItem } from '@/lib/moon/moonMock';
import { friendSourceFrom, heroSourceFrom } from '@/lib/moon3d/friendSource';
import { pickFriends } from '@/lib/moon3d/orbits';
import { idle as tapIdle, tap, closeChat, type Target, type TapState, type Who } from '@/lib/moon3d/tapLogic';
import { inChat, type Phase } from '@/lib/moon3d/stateMachine';
import { fscaleFrom } from '@/lib/moon3d/scale';
import { CHAT, chatFigureId, setChatFigureResolver } from '@/lib/moon3d/chatFlow';
import type { ChatWorld } from '@/lib/moonchat/world';
import { ART_DEFAULT, cachedArt, measureArt } from '@/components/moonchat/opaque';
import { parseChatLayout } from '@/lib/moonchat/duo';
import { POOF, fadeStyle } from '@/lib/moon3d/poof';
import { cloudDataUrl } from './rocketFx';
import { labPack, lookPack } from '@/lib/moonchat/labPack';
import { parseRevealStyle, parseSpeed } from '@/lib/moonchat/revealStyle';
import { CREAM, FONT, INK } from '@/components/moon/art';
import { UnreadMark } from '@/components/moonmark/UnreadMark';
import { ANCHOR, markScale } from '@/components/moonmark/unreadMark';
import { BluenaButton } from '@/components/moon/Bluena';
import { linkSofaToShelf, emptyShelf } from '@/lib/bluena/sofaLink';
import { bluenaIsCore } from '@/lib/bluena/store';
import { ChatThread as ChatView } from '@/components/moon/ChatThread';
import { preloadSofaAssets } from './SofaModel';
import { loadShellGlb } from './shellGlb';
import { loadRocketGlb } from './rocketModel';
import { rocketOn, rocketOverrideFrom } from '@/lib/moon3d/rocket';
import { craterFrom, floorFrom } from '@/lib/moon3d/groundOpts';
import { sofaVariantFrom } from '@/lib/moon3d/sofaGlb';
import { loadCoreHeads, useFigBody } from '@/lib/core/coreHeads';
import { buildCoreMoonWorld, coreSignedIn, coreMeId } from '@/lib/core/chat/coreMoonWorld';
import { memberLookOf, pendingLook } from '@/lib/core/memberLook';
import { avatarSpecOf, type AvatarSpec } from '@/lib/avatar/spec';
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { MEMBER_COLOR_IDS } from '@/lib/planet/memberColor';
import { LOOK_IDS } from '@/lib/profile/looksOverlay';
import { warmLookArt } from '@/lib/core/warmLook';
import { setStandInPool, KIT_MEMBERS, realStandInKit } from '@/lib/moon3d/friendSource';
import { DEFAULT_ROBE_STYLE } from '@/lib/memberColor/robeRecolour';
import { memberColorOf } from '@/lib/planet/memberColor';
import { useCoreLooks } from '@/lib/core/useCoreLooks';
import { standInFor, type Look } from '@/lib/profile/look';
import { PlazaNotes, type RingState } from '@/components/enter/PlazaNotes';
import { mcOf } from '@/lib/user/head3d';
import { registerHeadFit } from '@/lib/user/head3dFit';
import { FIG_BODY } from '@/lib/trip3d/moonWalk';
import { createMoonWorld, type MoonWorld, type Proj, type WorldOpts } from './moonWorld';
import { mockCollection } from '@/lib/moon3d/domeBrowse';
import type { BrowseUi } from './DomeBrowser';
import type { BrowseFolder, BrowseItem } from '@/lib/moon3d/domeBrowse';
import { DomeBundleColumn } from './DomeBundleColumn';
import { TYPES } from '@/lib/bluena/planetariumTheme';
import { PlButton } from './PlButton';
import { PlacementUI } from './PlacementUI';
import { FurnitureEditButton, FurnitureEditSheet, FurnitureLine, FurniturePicker } from './FurnitureUI';
import { useFurniture, type FurnitureApi } from './useFurniture';
import { furnitureOn, statesFromParam } from '@/lib/moon3d/furniture';
import { DEMO_ITEMS, bluenaSource, fixedSource } from '@/lib/moon3d/furnitureSource';
import { createPlacementSetup } from './placementSetup';
import { SKY_BOT, skyIsWide } from '@/lib/bluena/skyLook';
import { PlanetTitle } from './PlanetTitle';
import { DomeBrowseOverlay, hintSeen, markHintSeen, type Opened } from './DomeBrowseOverlay';
import { SummonPicker, type LabelApi } from './SummonPicker';
import { PlanetJump } from './PlanetJump';
import { destinationById, type Destination } from '@/lib/moon3d/destinations';
import { arrivalArm } from '@/lib/moon3d/arrival';
import { landingKey, landsByRocket } from '@/lib/planet/plaza/rocketSite';
import { jumpModeFrom, planetById } from '@/lib/moon3d/planets';
import { arrivalSet, DEFAULT_PALETTE } from '@/lib/moon3d/brushCover';
import { arrivalTakeOnce, arrivalWanted } from '@/lib/moon3d/arrival';
import { useRouter } from 'next/navigation';
import type { PadEvent } from './SummonPad';
import { mergeEntries, mockSummonSource, summonOn, FIRST_PAGE, type SummonEntry, type SummonSource } from '@/lib/moon3d/summon';

/**
 * /lab/moon3d: My Moon as a 3D plaza (first version, dummy data only, not wired to the core).
 * Queries: ?data=mock (default)  ?light=1|0  ?sofa=placeholder  ?dome=1 (dome up from the start)  ?nav=0 (no travel; the My~ gates are not in this version)
 *          ?friends=moonWalk (default: the standing Moon body, friends walk on the ground) | moon (the floating Moon body) | jupiter | standin
 *          ?sofa=a|b (default b = final; placeholder = the lathe crescent)  ?floor=1..5|4|4a..4g|quilt (default 4g = quilt = the plain quilt; 4d = the same with stars and moons)  ?crater=a|b|c|none (default none)
 *          ?fscale=1|1.3|1.6|2 (figures and all size-derived numbers x N, camera unchanged)  ?cam=near (with fscale: camera distance / N)
 *          ?heads=lod (default: all heads are real 3D, the nearest 3 full (2 in light mode), the rest decimated) | bake (Jupiter's baked head cards) | 3d (all full)  ?realheads=N
 *          ?body=3000 (the prepared 3000-triangle body for all figures; default 950)
 *          ?hero=moonBody (default: the standing walk / run Moon body with the player's head; walk / run by the drag) | avatar (the old walking avatar) | moon (the floating body)
 *          ?friends=moonWalk (friends wander on the ground: state machine only, drawn with the floating body until the walking one lands)
 *          ?summon=1 (default) | 0 (the summon pad beside the sofa: the chat list lives there)
 *          ?move=walk (default) | float (the avatar hero only)  ?avatar=standin (the avatar hero's stand-in)  ?member=<id>  ?stream=N  ?debug=1
 */
/**
 * The flat chat (components/moonchat, another module) is split off and fetched when the first tap puts the bubble up, together with its mock world and the friend's
 * chibi picture, so the second tap never waits for a network: the chunk is in by the time the camera arrives.
 */
const loadChatMod = () => import('@/components/moonchat/MoonChatView');
/** the lab's own-user stickers (the 3 default motion stickers + samples): the own-line preview plays them */
const MY_PACK = labPack('e01');
/** with the core on, my flat figure is MY paired stand-in (standInFor(meId), the same one the 3D hero's kit head goes with), not the lab's e01 */
const myChibiOf = (id: string | null | undefined): string => (id ? standInFor(id, true) : 'e01');
/** how long the real plaza waits for my profile + the ring before it draws (a slow core is waited for; it never draws a default colour meanwhile) */
const CORE_LOOK_WAIT_MS = 8000;
const loadBatiTalk = () => import('@/app/lab/bati-talk/BatiTalk');
/** the Bati chat, layout 5 (owner 12/21): the same component as /lab/bati-talk, mounted over the 3D scene */
const BatiTalkLazy = lazy(() => loadBatiTalk().then((m) => ({ default: m.default })));
const MoonChatLazy = lazy(() => loadChatMod().then((m) => ({ default: m.MoonChatView })));
let chatWorld: Promise<ChatWorld> | null = null;
/** stage 5A (?core=1, signed in): the flat chat that opens from the plaza is the real one (the core's chat world); null = the demo world */
let coreChat: ChatWorld | null = null;
const preloadChat = (userId?: string) => {
  void loadChatMod();
  if (coreChat) { const cw = coreChat; chatWorld = Promise.resolve(cw); } else chatWorld ??= import('@/lib/moonchat/world').then((m) => m.buildChatWorld());
  if (typeof Image !== 'undefined') void measureArt(`/lab/chibi2d/${coreChat ? myChibiOf(coreMeId()) : 'e01'}.webp`); // the hero's flat figure rows too: the two-shot sizes the pair on both before the cut-over
  if (userId && typeof Image !== 'undefined') { void measureArt(`/lab/chibi2d/${chatFigureId(userId)}.webp`); }
  return chatWorld;
};
type ChatOverlay = { hold?: boolean; id: string; fig: string; name?: string; /** stage 5A: the real friend's saved look (member colour, robe, ears, glasses) for the flat figure; null in the demo */ look?: Look | null; align: { cx: number; top: number; bottom: number }; phase: 'cutover' | 'idle'; leaving: boolean; world: ChatWorld };

/** the parts of the ring the plaza draws: a poll that brings no change must not rebuild the friends */
const ringKey = (f: ChatRingFriend) => [f.userId, f.unread, f.band, f.memberColor, f.robeStyle, f.earsId, f.glassesId, f.headVersion, f.lastChatAt].join('|');
const sameRing = (a: ChatRingFriend[], b: ChatRingFriend[]) => a.length === b.length && a.every((f, i) => ringKey(f) === ringKey(b[i]));

/** the seated dome's planet view chosen last (kept for the session) */
let lastDomePlanet = 'moon';
/** lab hook (no core needed): ?head3d=<url of a head GLB>&fit=s,dy,dx,yaw wears that head on the hero with that fit (the stills of the stage-3B heads); absent = nothing changes */
/** the lab's animal friends (?animals=1): 8 animals x 8 colours x 3 looks x 5 robe patterns, spread by the id so the crowd shows every kind */
const LAB_ROBES = ['classic', 'whitish', 'ombre', 'deep', 'midnight'] as const;
function labAnimalOf(id: string): AvatarSpec | null {
  let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return avatarSpecOf({ animal: PROFILE_ANIMAL_IDS[h % PROFILE_ANIMAL_IDS.length], colour: MEMBER_COLOR_IDS[(h >> 3) % MEMBER_COLOR_IDS.length], look: LOOK_IDS[(h >> 6) % LOOK_IDS.length], robe: LAB_ROBES[(h >> 9) % LAB_ROBES.length] });
}
function labHead(q: URLSearchParams): string | null {
  const url = q.get('head3d');
  if (!url || !/^(\/|https:\/\/)/.test(url)) return null;
  const [s, dy, dx, yaw] = (q.get('fit') ?? '').split(',').map(Number);
  registerHeadFit(url, Number.isFinite(s) ? { s, dy: dy || 0, dx: dx || 0, yaw: yaw || 0 } : null);
  return url;
}

/** lab hook: ?mc=<member colour>&robe=whitish|full wears that robe colour (figure body only) */
function mcFromQuery(q: URLSearchParams) { return mcOf(q.get('mc'), q.get('robe')); }

/**
 * `defaults` (stage 5A, the front door /lab/enter): query values used when the address does not name them (e.g. place=1); the address always wins.
 * `onPhaseChange`: the host's navigation hides itself while the plaza is not the plain view (chat, seated, summon pad).
 */
export type Moon3DLabProps = { defaults?: Record<string, string>; onPhaseChange?: (p: Phase) => void };
export function Moon3DLab({ defaults, onPhaseChange }: Moon3DLabProps = {}) {
  const light = useMemo(() => lightMode(), []);
  const params = useMemo(() => {
    const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
    if (defaults) for (const [k, v] of Object.entries(defaults)) if (!q.has(k)) q.set(k, v);
    return q;
  }, [defaults]);
  // stage 5A: ?core=1 + a signed-in member = the REAL plaza (the core's friend ring, the real duo chat); anything else is the demo plaza exactly as before
  const coreOn = useMemo(() => coreSignedIn(), []);
  const meId = useMemo(() => (coreOn ? coreMeId() : null), [coreOn]);
  const cl = useCoreLooks(); // off (no request) unless the core flag is on: my saved look for the flat chat's own figure
  // my look for the flat chat: the saved profile; while it is still loading = pending (the figure is held hidden, never the art's red); if the core cannot say = the deterministic colour of my id
  // stage 5D: the looks the plaza draws, printed so the chat's can be compared (data-look-me, data-look-friend-<id>: lib/core/memberLook.ts keys); the hero's is set when the world is built
  const [heroKey, setHeroKey] = useState<string | null>(null);
  const [friendsLookKey, setFriendsLookKey] = useState<Record<string, string>>({});
  const lookAttrs = useMemo(() => {
    if (!coreOn) return {};
    const a: Record<string, string> = {};
    if (heroKey) a['data-look-me'] = heroKey;
    for (const [id, k] of Object.entries(friendsLookKey)) a[`data-look-friend-${id}`] = k;
    return a;
  }, [coreOn, heroKey, friendsLookKey]);
  const myLookRef = useRef<{ spec: { animal: string; colour: string; look: string; robe?: string } | null } | null>(null);
  const myLook = useMemo(() => (cl.state === 'ready' && cl.me ? cl.me : cl.state === 'loading' || cl.state === 'off' ? pendingLook(meId ?? 'me', true) : memberLookOf(meId ?? 'me', {}, true)), [cl.state, cl.me, meId]);
  myLookRef.current = myLook;
  const data = params.get('data') ?? 'mock';
  // the decoration placement and the furniture are ONE system (owner 2026-12-29): ?place=1 no longer starts the old catalog placement; only ?place=legacy does (a debugging aid)
  const placement = useMemo(() => { const q = new URLSearchParams(params); if (q.get('place') === 'legacy') q.set('place', '1'); else q.delete('place'); return createPlacementSetup(q, meId ?? 'me'); }, [params, meId]);
  useEffect(() => { void placement?.controller.load(); }, [placement]);
  const world = useMemo(() => {
    if (!coreOn || !meId) return buildMoonWorld();
    const w = buildCoreMoonWorld(meId);
    coreChat = w.chat; chatWorld = null; setChatFigureResolver((id) => standInFor(id)); setStandInPool(true); // set before anything asks for a figure (the 3D kit head and the flat chibi of a friend are the same person: lib/moon3d/friendSource.ts)
    return w;
  }, [coreOn, meId]);
  // (set again inside the effect: React's dev double-mount runs the cleanup once before the real mount, and the useMemo above does not run twice)
  useEffect(() => {
    if (!coreOn || !meId) return;
    coreChat = (world as ReturnType<typeof buildCoreMoonWorld>).chat; setChatFigureResolver((id) => standInFor(id)); setStandInPool(true);
    return () => { coreChat = null; chatWorld = null; setChatFigureResolver(null); setStandInPool(false); };
  }, [coreOn, meId, world]);
  const api = world.api;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const backdropEl = useRef<HTMLDivElement>(null);
  // the duo chat's camera push: the scenery follows (a CSS transform on the canvas' wrapper: no extra draw calls, no re-render)
  const onBackdrop = useCallback((b: { transform: string; origin: string; ms: number } | null) => {
    const el = backdropEl.current; if (!el) return;
    el.style.transition = b ? `transform ${b.ms}ms cubic-bezier(.4,0,.2,1)` : 'none';
    el.style.transformOrigin = b ? b.origin : '50% 50%';
    el.style.transform = b ? b.transform : 'none';
  }, []);
  const wref = useRef<MoonWorld | null>(null);
  /** the sofa dome <-> the member's Bluena shelf (core on): lib/bluena/sofaLink.ts */
  const sofaLinkRef = useRef<ReturnType<typeof linkSofaToShelf> | null>(null);
  const sofaCore = useMemo(() => coreOn && bluenaIsCore(), [coreOn]);
  const arrivalPlayedRef = useRef(false); // the Moon arrival plays once per page (a rebuilt world does not replay it)
  const [friends, setFriends] = useState<ChatRingFriend[]>([]);
  const friendsRef = useRef<ChatRingFriend[]>([]);
  friendsRef.current = friends;
  /** stage 5A: did the ring come (the empty / offline notes depend on it); the demo ring is always 'ok' */
  const [ringState, setRingState] = useState<RingState>(coreOn ? 'loading' : 'ok');
  const ringFails = useRef(0);
  const robesRef = useRef<Record<string, { color: import('@/lib/planet/memberColor').MemberColorId; style: import('@/lib/memberColor/robeRecolour').RobeStyle }> | null>(null);
  const [lines, setLines] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const [phase, setPhase] = useState<Phase>('plaza');
  // the seated browser (?browse=folders default | arc, ?mockfolders=N, ?hint=1): the large view and the first-time hint
  const [opened, setOpened] = useState<Opened | null>(null);
  const [hint, setHint] = useState(() => typeof window === 'undefined' ? false : new URLSearchParams(window.location.search).get('hint') === '1' || !hintSeen());
  const reduced = useMemo(() => typeof window !== 'undefined' && (new URLSearchParams(window.location.search).get('reduced') === '1' || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches), []);
  const [bui, setBui] = useState<BrowseUi | null>(null);
  const [renaming, setRenaming] = useState<{ folder: number; title: string } | null>(null);
  // the expanded bundle column over the dome (owner 2026-12-21): a DOM column beside the tapped bundle icon, the same one as the compact sheet's
  const [colUi, setColUi] = useState<{ folder: BrowseFolder; item: BrowseItem; anchor: { x: number; y: number; size: number }; bounds: { x: number; y: number; w: number; h: number } } | null>(null);
  const closeCol = useCallback(() => { setColUi(null); wref.current?.browser?.setColumn(null); }, []);
  useEffect(() => { if (phase !== 'seated' && colUi) closeCol(); }, [phase, colUi, closeCol]);
  // sitting down shows the shelf as it is NOW (a keep on a planet / a picture made in the Bati chat since the last time)
  useEffect(() => { if (phase === 'seated') void sofaLinkRef.current?.refresh(); }, [phase]);
  // the first tap anywhere (also the one that opens a chat) starts the chat babble's audio (iOS needs a gesture); nothing plays before that
  useEffect(() => installBabbleUnlock(), []);
  const [skyWide, setSkyWide] = useState(false);
  useEffect(() => { const f = () => setSkyWide(skyIsWide(window.innerWidth, window.innerHeight)); f(); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  const [planet, setPlanetState] = useState(lastDomePlanet);
  const lightsEl = useRef<HTMLDivElement>(null);
  const [lockedNote, setLockedNote] = useState(0);
  const [lockedShow, setLockedShow] = useState(false);
  useEffect(() => { if (!lockedNote) return; setLockedShow(true); const t = window.setTimeout(() => setLockedShow(false), 1700); return () => window.clearTimeout(t); }, [lockedNote]);
  const choosePlanet = useCallback((id: string) => { lastDomePlanet = id; setPlanetState(id); wref.current?.setDomePlanet(id); }, []);
  const pickRef = useRef(choosePlanet); pickRef.current = choosePlanet;
  const closeOpened = useCallback(() => { setOpened(null); wref.current?.browser?.setOpen(false); }, []);
  // the Moon's default furniture (lib/moon3d/furniture.ts): on by default, off with ?furn=0 or while ?place=1 uses the same spots; ?furnstate=all wakes every piece (preview), ?furndemo=1 lists demo works in the pickers
  const furnOn = useMemo(() => furnitureOn(params.get('furn')), [params]);
  const furnStates = useMemo(() => statesFromParam(params.get('furnstate')), [params]);
  const furnSource = useMemo(() => (params.get('furndemo') === '1' ? fixedSource(DEMO_ITEMS) : bluenaSource()), [params]);
  const fu = useFurniture({ world: () => wref.current, phase, source: furnSource, states: furnStates, enabled: furnOn, startEdit: params.get('place') === 'edit' });
  const fuRef = useRef<FurnitureApi>(fu); fuRef.current = fu;
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [tapState, setTapState] = useState<TapState>(tapIdle);
  const [bubble, setBubble] = useState<string | null>(null);
  const [overlay, setOverlay] = useState<ChatOverlay | null>(null);
  const overlayRef = useRef<ChatOverlay | null>(null);
  /** the Bati chat over the scene (the camera has come in close to Bati): where the 3D Bati is on screen, and whether it is leaving */
  const [batiOv, setBatiOv] = useState<{ align: { cx: number; top: number; bottom: number }; leaving: boolean } | null>(null);
  const batiOvRef = useRef<typeof batiOv>(null);
  const newBatiChat = params.get('batichat') !== 'old';
  const timers = useRef<number[]>([]);
  const tapRef = useRef<TapState>(tapIdle);
  const phaseRef = useRef<Phase>('plaza');
  const [stream, setStream] = useState(Number(params.get('stream') ?? 0) || 0);
  const [, setRev] = useState(0);
  const bluenaPick = useRef<((it: BluenaItem) => void) | null>(null);
  const badgeEls = useRef(new Map<string, HTMLElement>());
  const bubbleEl = useRef<HTMLDivElement>(null);
  const [jumpId, setJumpId] = useState<string | null>(null);
  const [destInside, setDestInside] = useState(false); // the hero is inside the rocket and the destination card is up (owner 2026-12-29: the planets are reached by ROCKET)
  const insideRef = useRef(false); insideRef.current = destInside;
  const rocketJump = params.get('rocketjump') !== '0' && rocketOn(params.get('rocket')); // ?rocketjump=0 = the old 「いく」 jump (no rocket)
  const jumpRef = useRef<string | null>(null);
  jumpRef.current = jumpId;
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;
  useEffect(() => { if (phase !== 'plaza') { setJumpId(null); setDestInside(false); } }, [phase]);
  const bubbleId = useRef<string | null>(null);
  const debugEl = useRef<HTMLPreElement>(null);

  // ---- the summon pad: the chat list is a hologram carousel on the pad (lib/moon3d/summon.ts, SummonPad.tsx, SummonPicker.tsx) ----
  const padOn = useMemo(() => summonOn(params.get('summon')), [params]);
  const [padAlive, setPadAlive] = useState<SummonEntry[]>([]);
  const [padCentre, setPadCentre] = useState<SummonEntry | null>(null);
  const [padEntries, setPadEntries] = useState<SummonEntry[]>([]);
  const [padOpen, setPadOpen] = useState(false);
  const labelApi = useRef<LabelApi | null>(null);
  const summonSrc = useMemo<SummonSource>(() => mockSummonSource(api, world.nameOf, undefined, coreOn && meId ? { me: meId, dmOnly: true } : {}), [api, world, coreOn, meId]);
  const padList = useRef<{ items: SummonEntry[]; next: string | null; busy: boolean }>({ items: [], next: null, busy: false });
  const loadPad = useCallback(async (more: boolean) => {
    const pl = padList.current;
    if (pl.busy || (more && !pl.next)) return;
    pl.busy = true;
    try {
      const r = await summonSrc.list({ cursor: more ? pl.next : null, limit: FIRST_PAGE });
      pl.items = more ? mergeEntries(pl.items, r.items) : mergeEntries([], r.items);
      pl.next = r.next;
      setPadEntries(pl.items);
      wref.current?.summon?.setEntries(pl.items, !!pl.next);
    } finally { pl.busy = false; }
  }, [summonSrc]);
  const padEvRef = useRef<(e: PadEvent) => void>(() => {});

  const loadRing = useCallback(async () => {
    try {
      const all: ChatRingFriend[] = [];
      let cursor: string | undefined;
      do { const r = await api.ring({ cursor, limit: 12 }); all.push(...r.items); cursor = r.nextCursor ?? undefined; } while (cursor && all.length < 60);
      // a friend who joined while the plaza is open is dressed in their member colour / robe at once (the record is read by the friends' drawing every frame)
      if (robesRef.current) for (const f of all) { const rb = mcOf(f.memberColor, f.robeStyle ?? null); if (rb) robesRef.current[f.userId] = rb; }
      ringFails.current = 0; setRingState('ok');
      setFriends((old) => (sameRing(old, all) ? old : all));
      const t = await api.threads({ type: 'dm', limit: 50 });
      const m: Record<string, string> = {};
      for (const th of t.items) { const o = th.members.find((x) => x.userId !== (meId ?? 'me')); if (o && th.lastMessage?.preview) m[o.userId] = th.lastMessage.preview; }
      setLines(m);
    } catch {
      // the core did not answer (core mode only; the demo never fails): keep what is on screen, say it quietly, try again later
      ringFails.current += 1;
      setRingState((st) => (st === 'ok' && ringFails.current < 2 ? st : 'error'));
    }
  }, [api, meId]);
  useEffect(() => { void loadRing(); }, [loadRing]);
  // the demo ring ticks every 3 s; the real one every 10 s (every 40 s after repeated failures), and not while the page is hidden or a chat is open
  const skip = useRef(0);
  useEffect(() => {
    const iv = setInterval(() => {
      if (tapRef.current.chat) return;
      if (coreOn) {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        if (ringFails.current >= 3 && ++skip.current % 4 !== 0) return; // after repeated failures: every 4th tick (40 s)
      }
      void loadRing();
    }, coreOn ? 10_000 : 3000);
    return () => clearInterval(iv);
  }, [loadRing, coreOn]);
  // more friends stream in slowly while the plaza is idle
  useEffect(() => { const iv = setInterval(() => { if (!tapRef.current.chat && phaseRef.current === 'plaza') setStream((s) => s + 1); }, 22000); return () => clearInterval(iv); }, []);

  // the flat pictures of me and of the first few friends are recoloured while the plaza is idle, so a chat opens on figures that are ready
  useEffect(() => { if (coreOn && cl.state === 'ready' && cl.me) warmLookArt(myChibiOf(meId), cl.me, lookPack(myChibiOf(meId))); }, [coreOn, cl.state, cl.me, meId]);
  useEffect(() => { if (coreOn) for (const f of friends.slice(0, 6)) warmLookArt(standInFor(f.userId), memberLookOf(f.userId, f), lookPack(standInFor(f.userId))); }, [coreOn, friends]);
  useEffect(() => { if (coreOn) setFriendsLookKey(Object.fromEntries(friends.map((f) => [f.userId, memberLookOf(f.userId, f).key]))); }, [coreOn, friends]);
  const picks = useMemo(() => pickFriends(friends, stream), [friends, stream]);
  useEffect(() => { wref.current?.setFriends(picks, friends.map((f) => ({ id: f.userId, colour: f.memberColor }))); }, [picks, friends, loaded]);

  const applyTap = useCallback((t: Target) => {
    const w = wref.current;
    const r = tap(tapRef.current, t, phaseRef.current, bubbleId.current, performance.now());
    tapRef.current = r.state; setTapState(r.state);
    const e = r.effect;
    if (e.type === 'openChat') {
      w?.clearPreview();
      if (e.who.kind === 'friend') {
        // a friend: the camera goes to the player's first-person view and the flat chat takes over (onPhase 'chat' mounts it); only from the plaza (the world refuses otherwise)
        void preloadChat(e.who.id);
        if (!w?.startChat(e.who.id)) { const s = closeChat(tapRef.current); tapRef.current = s; setTapState(s); }
      } else if (newBatiChat) {
        // Bati: the camera comes in close, like a friend (the 3D scene stays; the layout-5 chat takes over on arrival)
        void loadBatiTalk();
        if (!w?.startBatiChat()) { const s = closeChat(tapRef.current); tapRef.current = s; setTapState(s); }
      } else {
        w?.faceCamera(e.who);
        void api.openBati().then(setThread);
      }
    } else if (e.type === 'dash') w?.dashToFriend(e.id);
    else if (e.type === 'clearPreview') w?.clearPreview();
    else if (e.type === 'openPad') { void loadPad(false); w?.summon?.open(); }
    else if (e.type === 'openBluena') { try { window.dispatchEvent(new CustomEvent('openBluena')); } catch { /* no window */ } }
    else if (e.type === 'openPlanet') { w?.clearPreview(); setJumpId(e.id); }
    else if (e.type === 'openFurniture') { w?.clearPreview(); fuRef.current.open(e.id); }
    else if (e.type === 'sit') w?.sit(0);
    else if (e.type === 'stand') w?.stand();
  }, [api, loadPad, newBatiChat]);
  /** the flat chat over the 3D scene: mounted when the friend has arrived in front of the camera, starting exactly on the 3D friend */
  const mountChat = useCallback(async () => {
    const w = wref.current, id = tapRef.current.chat?.kind === 'friend' ? tapRef.current.chat.id : null;
    if (!w || !id) return;
    const cw = await preloadChat(id);
    await loadChatMod();
    if (phaseRef.current !== 'chat' || overlayRef.current) return;
    await measureArt(`/lab/chibi2d/${chatFigureId(id)}.webp`); // the picture's head / boots rows are known before the flat chat mounts: its first frame is already on the 3D friend
    if (phaseRef.current !== 'chat' || overlayRef.current) return;
    // the flat figure is drawn exactly over the 3D friend (head top, boots, centre: lib/moonchat/layout.ts alignedFigure); no slide-in
    const r = w.chatRect();
    const rf = friendsRef.current.find((f) => f.userId === id);
    const ov: ChatOverlay = { id, fig: chatFigureId(id), name: rf?.displayName, look: coreOnRef.current ? memberLookOf(id, rf ?? {}) : null, align: { cx: r.cx, top: r.top, bottom: r.bottom }, phase: light ? 'idle' : 'cutover', leaving: false, world: cw, hold: poofOn };
    overlayRef.current = ov; setOverlay(ov);
    // the 3D friend is hidden the moment the flat figure is up (it is opaque and on the very same spot: a one-frame swap), the flat chat's own cut-over then finishes (the lines appear)
    // ... but only once the flat chat says its pictures are loaded (onReady), or after 1.5 s at the latest: the 3D friend is never hidden before the flat one can show
    cutDone.current = false;
    timers.current.push(window.setTimeout(() => startCut(), 1500));
  }, [light]); // eslint-disable-line react-hooks/exhaustive-deps
  const mountBatiChat = useCallback(async () => {
    const w = wref.current;
    if (!w || batiOvRef.current) return;
    await loadBatiTalk();
    if (phaseRef.current !== 'chat' || batiOvRef.current) return;
    const r = w.chatRect();
    // the flat Bati is drawn exactly over the 3D one (head top, boots, centre): a one-frame swap, then the 3D Bati is hidden
    const ov = { align: { cx: r.cx, top: r.top, bottom: r.bottom }, leaving: false };
    batiOvRef.current = ov; setBatiOv(ov);
    timers.current.push(window.setTimeout(() => wref.current?.setChatFriendVisible(false), 120));
  }, []);
  const cutDone = useRef(false);
  const coreOnRef = useRef(coreOn); coreOnRef.current = coreOn;
  /** the hand-over poof's 2D puffs: the 3D puffs' picture, places and sizes at the swap, shrinking away over the flat chat (lib/moon3d/poof.ts) */
  const [puffs, setPuffs] = useState<{ x: number; y: number; d: number; rot: number }[] | null>(null);
  const [puffGo, setPuffGo] = useState(false);
  const poofOn = useMemo(() => !light && !reduced && params.get('poof') !== '0' && parseChatLayout(params.get('chatlayout')) === 'duo', [light, reduced, params]);
  const startCut = useCallback(() => {
    if (cutDone.current || !overlayRef.current) return;
    cutDone.current = true;
    const w = wref.current;
    const finish = () => { if (overlayRef.current) { overlayRef.current = { ...overlayRef.current, phase: 'idle' }; setOverlay(overlayRef.current); } };
    if (poofOn && w?.poof?.()) {
      // the poof: the puffs grow round the two figures; at the peak the 3D figures give way to the flat ones on the same spots and the very same puffs go on as a 2D layer that dissipates
      timers.current.push(window.setTimeout(() => {
        const rects = w.poofRects().filter((r) => r.vis);
        w.setChatFriendVisible(false); w.poofClear();
        if (overlayRef.current) { overlayRef.current = { ...overlayRef.current, hold: false }; setOverlay(overlayRef.current); }
        setPuffs(rects); setPuffGo(false);
        timers.current.push(window.setTimeout(() => setPuffGo(true), 40));
        timers.current.push(window.setTimeout(() => { setPuffs(null); setPuffGo(false); }, POOF.fadeMs + 120));
        timers.current.push(window.setTimeout(finish, CHAT.cutoverMs));
      }, POOF.peakMs));
      return;
    }
    if (overlayRef.current?.hold) { overlayRef.current = { ...overlayRef.current, hold: false }; setOverlay(overlayRef.current); }
    timers.current.push(window.setTimeout(() => wref.current?.setChatFriendVisible(false), CHAT.hideFriendMs));
    if (!light) timers.current.push(window.setTimeout(finish, CHAT.cutoverMs));
  }, [light, poofOn]);
  /** back button / Escape only (no swipe): the flat chat zooms back into the 3D friend and fades, the camera goes back to Jupiter's view, the friends rise */
  const leaveChat = useCallback(() => {
    const w = wref.current;
    if (!w || (phaseRef.current !== 'chat' && phaseRef.current !== 'approachingChat')) return;
    timers.current.forEach((t) => clearTimeout(t)); timers.current = [];
    w.leaveChat(); // shows the 3D friend again
    const bo = batiOvRef.current;
    if (bo) { batiOvRef.current = { ...bo, leaving: true }; setBatiOv(batiOvRef.current); timers.current.push(window.setTimeout(() => { batiOvRef.current = null; setBatiOv(null); }, light ? 120 : CHAT.fadeOutMs)); }
    const ov = overlayRef.current;
    if (ov) { overlayRef.current = { ...ov, leaving: true, phase: 'idle' }; setOverlay(overlayRef.current); timers.current.push(window.setTimeout(() => { overlayRef.current = null; setOverlay(null); }, light ? 120 : CHAT.fadeOutMs)); }
  }, [light]);
  const onPhaseChangeRef = useRef(onPhaseChange); onPhaseChangeRef.current = onPhaseChange;
  const onPhaseRef = useRef<(p: Phase) => void>(() => {});
  onPhaseRef.current = (p) => {
    if (p === 'chat') { if (tapRef.current.chat?.kind === 'bati' && newBatiChat) void mountBatiChat(); else void mountChat(); }
    if (p === 'plaza' && (tapRef.current.chat?.kind === 'friend' || (tapRef.current.chat?.kind === 'bati' && newBatiChat))) {
      batiOvRef.current = null; setBatiOv(null);
      timers.current.forEach((t) => clearTimeout(t)); timers.current = [];
      overlayRef.current = null; setOverlay(null);
      const s = closeChat(tapRef.current); tapRef.current = s; setTapState(s);
      void loadRing();
    }
  };
  useEffect(() => () => { timers.current.forEach((t) => clearTimeout(t)); }, []);
  // the first tap (the bubble is up): fetch the chat chunk, its mock world and the friend's picture now
  useEffect(() => { if (bubble) preloadChat(bubble); }, [bubble]);
  const applyTapRef = useRef(applyTap);
  applyTapRef.current = applyTap;
  padEvRef.current = (e) => {
    const w = wref.current;
    if (e.type === 'labels') labelApi.current?.apply(e.list);
    else if (e.type === 'alive') setPadAlive(e.entries);
    else if (e.type === 'centre') { setPadCentre(e.entry); if (e.entry?.kind === 'friend' && typeof Image !== 'undefined') void measureArt(`/lab/chibi2d/${chatFigureId(e.entry.id)}.webp`); } // the centred friend's art rows are measured while the picker is up
    else if (e.type === 'open') { setPadOpen(true); void loadPad(false); }
    else if (e.type === 'closed') { setPadOpen(false); setPadAlive([]); }
    else if (e.type === 'more') void loadPad(true);
    else if (e.type === 'confirm') { setPadOpen(false); if (e.entry.kind === 'friend') void preloadChat(e.entry.id); else void loadChatMod(); }
    else if (e.type === 'arrived') {
      // the summoned friend stands on the pad: the existing tap-to-chat flow takes over (camera to the first-person view, 3D -> 2D hand-over, the floating chat)
      const en = e.entry;
      if (en.kind === 'friend') {
        const who: Who = { kind: 'friend', id: en.id };
        tapRef.current = { last: null, chat: who }; setTapState(tapRef.current);
        // the summon IS the request to talk: the chat starts a moment after the friend stands (0.4 s)
        window.setTimeout(() => {
          const w2 = wref.current;
          if (!w2 || w2.summon?.phase() !== 'chat') return;
          if (!w2.startChat(en.id)) { const s = closeChat(tapRef.current); tapRef.current = s; setTapState(s); w2.summon?.leftChat(); }
        }, 400);
      } else {
        // a group chat: the thread overlay (the tap state is parked on a chat-in-progress marker so the plaza ignores taps meanwhile)
        tapRef.current = { last: null, chat: { kind: 'bati' } }; setTapState(tapRef.current);
        void api.thread(en.id).then(setThread);
      }
    }
  };

  const onProject = useCallback((list: Proj[]) => {
    for (const p of list) {
      const el = badgeEls.current.get(p.id);
      if (el) { el.style.display = p.vis ? 'block' : 'none'; if (p.vis) el.style.transform = `translate(${p.x + p.px * ANCHOR.dx}px, ${p.y + p.px * ANCHOR.dy}px) translate(0,-100%) scale(${markScale(p.px)})`; }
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
    // the modelled shell pad (?pad=9, the default) is fetched with the sofa: if it does not load, the procedural clam (pad 8) is used
    const shellP = summonOn(params.get('summon')) ? loadShellGlb() : Promise.resolve(null);
    // the decorative rocket (?rocket=0 turns it off; a failed load just leaves it out). Its model is NOT waited for: the world is built without it and takes it when it has loaded (world.addRocket)
    // stage 3B: with ?core=1 the member's own head and their friends' heads come from the core (nothing is requested otherwise; a slow answer is dropped after 1.5 s)
    void Promise.all([params.get('sofa') === 'placeholder' ? Promise.resolve(null) : preloadSofaAssets(sofaV), shellP, loadCoreHeads(coreOn ? CORE_LOOK_WAIT_MS : undefined)]).then(([, shellData, heads]) => {
      if (gone) return;
      // stage 5A: the real plaza dresses every figure in its member colour even before any generated head exists (the figure body takes the robe colour); ?body=moon keeps the Moon body
      const figBody = useFigBody(params.get('body'), heads) || (coreOn && params.get('body') !== 'moon');
      const robes = { ...heads.robes };
      // friends the ring knows but the profile load did not reach (slow answer, more than 30): their colour comes from the same resolver, so none is drawn in the art's own red
      if (coreOn) setHeroKey((heads.meLook ?? memberLookOf(meId ?? 'me', {}, true)).key);
      if (coreOn) for (const f of friendsRef.current) if (!robes[f.userId]) { const m = memberLookOf(f.userId, f).mc; if (m) robes[f.userId] = m; }
      if (figBody && coreOn) robesRef.current = robes;
      // the ARRIVAL (lib/moon3d/arrival.ts): the Earth Temple's launch left the flag (or ?arrival=1 in the lab); once per page. The animal is the member's own avatar (core) or ?animal= ?colour= ?look= ?robe= (the lab)
      let arrival: WorldOpts['arrival'] = null;
      if (!arrivalPlayedRef.current && rocketOn(params.get('rocket'))) {
        let flag = null; try { flag = arrivalTakeOnce(window.sessionStorage); } catch { /* no storage */ }
        const labArrive = typeof window !== 'undefined' && window.location.pathname.startsWith('/lab/moonarrive'); // the QA page: /lab/moonarrive?animal=&colour=&look=&robe=
        if (arrivalWanted(params.get('arrival') ?? (labArrive ? '1' : null), flag)) {
          arrivalPlayedRef.current = true;
          const sp = coreOn ? (heads.meLook ?? memberLookOf(meId ?? 'me', {}, true)).spec : null;
          const q = (k: string) => params.get(k);
          arrival = { spec: q('animal') || labArrive ? { animal: q('animal') ?? 'dog', colour: q('colour') ?? 'sakura', look: q('look'), robe: q('robe') } : flag?.spec ? { ...flag.spec } : sp ? { animal: sp.animal, colour: sp.colour, look: sp.look, robe: sp.robe ?? null } : null, planet: flag?.from ?? q('from') ?? 'earth', onEvent: (ev) => { try { if (ev === 'begin' || ev === 'done') window.dispatchEvent(new CustomEvent('moonArrival', { detail: { busy: ev === 'begin' } })); } catch { /* no window */ } }, reduced: (() => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } })() };
        }
      }
      w = createMoonWorld({
      canvas, light, arrival,
      move: params.get('move') === 'float' ? 'float' : 'walk',
      hero: heroSourceFrom(params.get('hero')),
      fscale: fscaleFrom(params.get('fscale')),
      heads: params.get('heads') === 'bake' || params.get('heads') === 'cards' ? 'bake' : params.get('heads') === '3d' ? '3d' : 'lod',
      realHeads: params.get('realheads') != null ? Math.max(0, Number(params.get('realheads')) || 0) : undefined,
      bodyUrl: params.get('body') === '3000' ? '/lab/moon/friend_body_3000.glb' : undefined,
      camNear: params.get('cam') === 'near',
      forceDome: params.get('dome') === '1',
      onLights: (a) => { const el = lightsEl.current; if (el) el.style.opacity = String(a); },
      standIn: params.get('avatar') === 'standin',
      sofa: params.get('sofa') === 'placeholder' ? 'placeholder' : 'glb',
      sofaVariant: sofaV,
      floor: floorFrom(params.get('floor')),
      crater: craterFrom(params.get('crater')),
      friendSource: friendSourceFrom(params.get('friends')),
      member: params.get('member') ?? (coreOn && meId ? KIT_MEMBERS[realStandInKit(meId)] : 'p2'),
      // the unified 3D ANIMAL hero + friends (Moon hero lane): the member's own spec (core), ?animal= ?colour= ?look= ?robe= (the lab); ?hero=moon|moonBody|avatar keeps the old figures; ?animals=1 (lab) dresses every friend as an animal
      ...(params.get('hero') ? {} : { heroAnimal: params.get('animal') ? { animal: params.get('animal'), colour: params.get('colour') ?? 'sakura', look: params.get('look'), robe: params.get('robe') } : coreOn ? (() => { const sp = (heads.meLook ?? memberLookOf(meId ?? 'me', {}, true)).spec; return sp ? { animal: sp.animal, colour: sp.colour, look: sp.look, robe: sp.robe ?? null } : null; })() : null }),
      friendAnimals: params.get('animals') === '0' ? undefined : coreOn ? (id: string) => memberLookOf(id, friendsRef.current.find((f) => f.userId === id) ?? {}).spec : params.get('animals') ? labAnimalOf : undefined,
      liveAnimals: params.get('live') != null ? Math.max(0, Number(params.get('live')) || 0) : undefined,
      heroHead: heads.me?.m ?? labHead(params),
      heroRobe: heads.me?.mc ?? heads.meLook?.mc ?? (coreOn ? { color: memberColorOf(meId ?? 'me'), style: DEFAULT_ROBE_STYLE } : mcFromQuery(params)),
      ...(figBody ? { bodyProfile: FIG_BODY, friendRobes: robes } : {}),
      friendHeads: heads.friends,
      pics: BLUENA_ITEMS.slice(0, 6).map((b) => b.img),
      browse: {
        sky: { onPick: (id) => pickRef.current(id), onLocked: () => setLockedNote((n) => n + 1), startId: lastDomePlanet },
        // with the core on the sofa's dome is the member's REAL Bluena shelf (the same store as the shelf that follows them): starts empty, filled by lib/bluena/sofaLink.ts; off = the lab's mock
        source: params.get('browse') === 'arc' ? null : sofaCore ? emptyShelf() : mockCollection(Number(params.get('mockfolders')) || 5),
        onLibrary: (p, n) => sofaLinkRef.current?.onLibrary(p, n),
        reduced,
        pl: TYPES[1],
        onEvent: (e) => {
          if (e.type === 'moved') { setHint(false); markHintSeen(); }
          else if (e.type === 'ui') setBui(e.ui);
          else if (e.type === 'rename') setRenaming({ folder: e.folder, title: e.title });
          else if (e.type === 'open') { setOpened({ folder: e.folder, item: e.item }); wref.current?.browser?.setOpen(true); }
          else if (e.type === 'bundle') {
            setColUi((cur) => {
              if (cur && cur.item.id === e.item.id) { wref.current?.browser?.setColumn(null); return null; }
              const w = canvasRef.current?.clientWidth ?? window.innerWidth, h = canvasRef.current?.clientHeight ?? window.innerHeight;
              wref.current?.browser?.setColumn(e.item.id);
              return { folder: e.folder, item: e.item, anchor: e.rect, bounds: { x: 8, y: 72, w: w - 16, h: h - 72 - 16 } };
            });
          }
        },
      },
      dpr: Number(params.get('dpr')) || 1, // 1x (R-PERF-01); ?dpr= overrides
      onPhase: (p) => { phaseRef.current = p; setPhase(p); onPhaseRef.current(p); onPhaseChangeRef.current?.(p); },
      twoShot: { on: parseChatLayout(params.get('chatlayout')) === 'duo', artOf: (id) => cachedArt(`/lab/chibi2d/${chatFigureId(id)}.webp`) ?? ART_DEFAULT, heroArt: () => cachedArt(`/lab/chibi2d/${coreOn ? myChibiOf(meId) : 'e01'}.webp`) ?? ART_DEFAULT },
      onChatCancel: () => { const s = closeChat(tapRef.current); tapRef.current = s; setTapState(s); },
      onTap: (t) => applyTapRef.current(t),
      jump: { on: params.get('jump') !== 'off', still: light || reduced },
      skyBlocked: () => jumpRef.current != null,
      place: placement ? { controller: placement.controller, catalog: placement.catalog, reduced } : null,
      furniture: furnOn ? { states: furnStates, layout: fuRef.current.layout, reduced } : null,
      rocket: rocketOn(params.get('rocket')) ? { override: rocketOverrideFrom(params.get('rocketat')), reduced: (() => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } })(), enter: params.get('rocketenter') !== '0', launch: params.get('rocketlaunch') === '1', onInside: () => { setDestInside(true); setJumpId((j) => j ?? 'jupiter'); }, onLaunchComplete: (planetId, palette) => {
        // the seam to the destination (owner 12/22; 2026-12-29: the rocket's destinations are lib/moon3d/destinations.ts: the released planets and the Earth): hand over by client-side navigation (the brush cover stays up across it;
        // the arrival page uncovers it). ?arrive=0 = stay (the plaza uncovers); a destination that is not released (locked) or missing stays on the plaza too.
        if (params.get('arrive') === '0') return false;
        const dest = destinationById(planetId);
        if (!dest) return false;
        try {
          if (!arrivalSet(window.sessionStorage, dest.id, palette.length >= 5 ? palette : DEFAULT_PALETTE)) return false;
          // the landing there (Jupiter: components/meadow/rocketLanding.ts) shows the member's own animal walking out
          if (landsByRocket(dest.id)) { const sp = myLookRef.current?.spec ?? null; arrivalArm(window.sessionStorage, 'moon', Date.now(), landingKey(dest.id), sp ? { animal: sp.animal, colour: sp.colour, look: sp.look, robe: sp.robe ?? null } : null); }
          routerRef.current.push(dest.arriveRoute ?? dest.route); return true;
        } catch { return false; }
      } } : null,
      summon: summonOn(params.get('summon')) ? { variant: shellData ? 9 : 8, shell: shellData, picker: 'holo', reduced: (() => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } })(), onEvent: (e) => padEvRef.current(e) } : null,
      onPreview: (id) => { bubbleId.current = id; setBubble(id); },
      onProject: (l) => onProjectRef.current(l),
    });
      wref.current = w;
      // the rocket is added when its model is in (the plaza no longer waits for it); a failed load leaves it out
      void (rocketOn(params.get('rocket')) ? loadRocketGlb() : Promise.resolve(null)).then((d) => { if (!gone && rocketOn(params.get('rocket'))) w?.addRocket(d); });
      if (lastDomePlanet !== 'moon') w.setDomePlanet(lastDomePlanet);
      if (w.phase() !== 'plaza') { phaseRef.current = w.phase(); setPhase(w.phase()); onPhaseChangeRef.current?.(w.phase()); } // ?dome=1 starts seated: no transition event comes
      setLoaded(true);
      if (sofaCore && w.browser) { sofaLinkRef.current?.stop(); const l = linkSofaToShelf(() => wref.current?.browser ?? null); sofaLinkRef.current = l; void l.refresh(); }
      void loadPad(false);
      (window as unknown as { __moon3d: unknown }).__moon3d = { world: w, tap: (t: Target) => applyTapRef.current(t) };
    });
    return () => { gone = true; sofaLinkRef.current?.stop(); sofaLinkRef.current = null; w?.dispose(); wref.current = null; try { window.dispatchEvent(new CustomEvent('moonArrival', { detail: { busy: false } })); } catch { /* no window */ } };
  }, [light, params, reduced, placement, coreOn]); // eslint-disable-line react-hooks/exhaustive-deps

  const closeThread = () => {
    setThread(null);
    if (wref.current?.summon?.phase() === 'chat') wref.current.summon.leftChat();
    const s = closeChat(tapRef.current);
    tapRef.current = s; setTapState(s);
    wref.current?.faceCamera(null);
    void loadRing();
  };
  const bubbleFriend = bubble ? friends.find((f) => f.userId === bubble) : null;
  const shown = new Set(picks.map((o) => o.userId));
  const compact = typeof window !== 'undefined' && window.innerWidth < 700;
  const showUi = phase === 'plaza' && !thread;
  useEffect(() => { if (!showUi) placement?.controller.setEdit(false); }, [showUi, placement]); // the rings and the sheet never outlive the plaza view
  const chatting = inChat({ phase });
  void data;

  return (
    <div data-moon3d data-phase={phase} data-furn={furnOn ? fu.phase : 'off'} data-furn-edit-mode={fu.edit ? '1' : '0'} data-core={coreOn ? '1' : '0'} data-friends={friends.length} data-ring={ringState} {...lookAttrs} style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: '#0d1334', fontFamily: FONT, color: INK, touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}>
      <BabbleDebug />
      <div ref={backdropEl} data-backdrop style={{ position: 'absolute', inset: 0 }}>
        <canvas ref={canvasRef} data-moon3d-canvas style={{ width: '100%', height: '100%', display: 'block' }} />
      </div>
      {/* the house lights: a dark layer over the plaza that dims while the hero sits and clears as the dome takes the picture (driven by the world, no re-render) */}
      <div ref={lightsEl} data-house-lights aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', background: '#05050f', opacity: 0, zIndex: 2 }} />
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
        {friends.filter((f) => f.unread > 0 && shown.has(f.userId)).map((f) => (
          <div key={f.userId} ref={(el) => { if (el) badgeEls.current.set(f.userId, el); else badgeEls.current.delete(f.userId); }} data-badge={f.userId} style={{ position: 'absolute', left: 0, top: 0, display: 'none', transformOrigin: '0 100%', visibility: showUi ? 'visible' : 'hidden', opacity: showUi ? 1 : 0, transition: 'opacity 300ms ease' }}>
            <UnreadMark n={f.unread} style={{ opacity: bubble === f.userId ? 0 : 1, transition: 'opacity 200ms ease' }} />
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
      {(phase === 'seated' || phase === 'seatedLoading') && !thread && !opened && (
        <PlButton data-stand glyph="back" label="もどる" onClick={() => wref.current?.stand()} style={{ position: 'absolute', left: 12, top: 12, zIndex: 20 }} />
      )}
      {coreOn && showUi && <PlazaNotes ring={ringState} friends={friends.length} onRetry={() => void loadRing()} />}
      {placement && showUi && <PlacementUI controller={placement.controller} catalog={placement.catalog} compact={compact} previews={() => wref.current?.place?.previews() ?? Promise.resolve({})} spotY={(id) => wref.current?.place?.spotY(id) ?? null} />}
      {padOn && (
        <SummonPicker open={padOpen} alive={padAlive} centre={padCentre} compact={compact} apiRef={labelApi}
          onConfirm={() => wref.current?.summon?.confirm()} onClose={() => wref.current?.summon?.close()} />
      )}
      {furnOn && showUi && !placement && <FurnitureEditButton api={fu} />}
      {furnOn && showUi && <FurnitureEditSheet api={fu} compact={compact} />}
      {furnOn && showUi && <FurniturePicker api={fu} compact={compact} onPick={(id) => { const it = fu.picker?.items.find((i) => i.id === id); if (it) fu.start(it); }} />}
      {furnOn && <FurnitureLine line={fu.line} compact={compact} />}
      {jumpId && phase === 'plaza' && !thread && (
        <PlanetJump id={jumpId} mode={jumpModeFrom(params.get('jump'))} compact={compact}
          rocket={rocketJump ? { inside: destInside, onGo: (d: Destination) => { const inside = insideRef.current; setJumpId(null); setDestInside(false); if (inside) wref.current?.rocket?.launch(d.id); else wref.current?.rocket?.board(d.id); } } : undefined}
          onClose={() => { if (insideRef.current) { setDestInside(false); wref.current?.rocket?.tap(); } setJumpId(null); }} />
      )}
      {params.get('debug') === '1' && <pre ref={debugEl} style={{ position: 'absolute', right: 8, top: 8, margin: 0, padding: '4px 8px', background: '#000a', color: '#fff', fontSize: 11, zIndex: 40, pointerEvents: 'none' }} />}
      {thread && <ChatView key={thread.id} api={api} friendApi={world.friendApi} thread={thread} bati={thread.type === 'bati'} planetId={params.get('batilook') ?? 'moon'} compact={compact} onBack={closeThread} onChanged={() => setRev((r) => r + 1)} bluenaPick={bluenaPick} />}
      {puffs && (
        <div aria-hidden data-poof style={{ position: 'absolute', inset: 0, zIndex: 31, pointerEvents: 'none', overflow: 'hidden' }}>
          {puffs.map((q, i) => { const e = fadeStyle(puffGo ? 1 : 0); return (
            <img key={i} alt="" src={cloudDataUrl()} draggable={false} style={{ position: 'absolute', left: q.x - q.d / 2, top: q.y - q.d / 2, width: q.d, height: q.d, transform: `translateY(${(e.rise * q.d).toFixed(1)}px) scale(${e.scale}) rotate(${(-q.rot).toFixed(3)}rad)`, opacity: e.opacity, transition: puffGo ? `transform ${POOF.fadeMs}ms cubic-bezier(.3,.6,.4,1), opacity ${Math.round(POOF.fadeMs * 0.55)}ms ease ${Math.round(POOF.fadeMs * 0.45)}ms` : 'none' }} />
          ); })}
        </div>
      )}
      {overlay && (
        <div
          data-moonchat-host data-leaving={overlay.leaving ? '1' : '0'}
          style={{ position: 'absolute', inset: 0, zIndex: 30, visibility: overlay.hold ? 'hidden' : 'visible', opacity: overlay.leaving ? 0 : 1, transition: `opacity ${light ? 100 : CHAT.fadeOutMs}ms ease` }}
        >
          <Suspense fallback={null}>
            <MoonChatLazy onBackdrop={onBackdrop} world={overlay.world} friendId={overlay.fig} {...(coreOn ? { peerId: overlay.id, looks: { me: myLook, friend: overlay.look ?? null }, stickers: lookPack(overlay.fig) } : {})} name={overlay.name} phase={overlay.phase} align={overlay.align} heroBeside={parseChatLayout(params.get('chatlayout')) === 'duo'} onClose={leaveChat} onReady={startCut} chrome={false} myPack={coreOn ? lookPack(myChibiOf(meId)) : MY_PACK} myFigureId={coreOn ? myChibiOf(meId) : 'e01'} revealStyle={parseRevealStyle(params.get('reveal')) ?? undefined} revealSpeed={parseSpeed(params.get('speed')) ?? undefined} />
          </Suspense>
        </div>
      )}
      {batiOv && (
        <div data-bati-chat-host data-leaving={batiOv.leaving ? '1' : '0'} style={{ position: 'absolute', inset: 0, zIndex: 30, opacity: batiOv.leaving ? 0 : 1, transition: `opacity ${light ? 100 : CHAT.fadeOutMs}ms ease` }}>
          <Suspense fallback={null}><BatiTalkLazy overlay={{ onBack: leaveChat, align: batiOv.align, leaving: batiOv.leaving }} /></Suspense>
        </div>
      )}
      {phase === 'seated' && colUi && <DomeBundleColumn pl={TYPES[1]} colUi={colUi} edit={!!bui?.edit} reduced={reduced} canvas={canvasRef.current} onClose={closeCol} onPick={(m) => { setOpened({ folder: colUi.folder, item: m }); wref.current?.browser?.setOpen(true); }} onTakeOut={(m) => { wref.current?.browser?.takeOut(colUi.folder.id, colUi.item.id, m.id); closeCol(); }} suppress={() => wref.current?.browser?.suppressNextTap()} />}
      {(phase === 'seated' || phase === 'leaving') && !opened && <PlanetTitle {...{ bottom: skyWide ? SKY_BOT.titleBottomWide : SKY_BOT.titleBottom }} id={planet} reduced={reduced} leaving={phase === 'leaving'} type={TYPES[1]} />}
      {lockedShow && phase === 'seated' && <div data-planet-toast role="status" style={{ position: 'absolute', left: '50%', bottom: skyWide ? SKY_BOT.toastBottomWide : SKY_BOT.toastBottom, transform: 'translateX(-50%)', zIndex: 19, color: '#f4efe4', fontSize: 13, letterSpacing: '0.3em', paddingLeft: '0.3em', padding: '9px 18px', background: 'rgba(8,8,24,0.82)', borderTop: '1px solid #d9c9a0', borderBottom: '1px solid #d9c9a0', whiteSpace: 'nowrap', pointerEvents: 'none' }}>まだ いけないよ</div>}
      <DomeBrowseOverlay pl={TYPES[1]} onFly={furnOn ? (it) => { closeOpened(); fu.start({ id: it.id, kind: it.kind, mine: !!it.mine, posted: it.fly === 'posted' || it.fly === 'back', title: it.title, imageUrl: it.imageUrl }); } : undefined} ui={phase === 'seated' ? bui : null} api={wref.current?.browser ?? null} rename={renaming} onRenameDone={() => setRenaming(null)} opened={opened} hint={hint && phase === 'seated' && params.get('browse') !== 'arc'} reduced={reduced} onClose={closeOpened} />
      {!chatting && <BluenaButton hideButton={!thread && params.get('bluenabtn') !== '1'} onPick={thread ? (it) => bluenaPick.current?.(it) : undefined} />}
    </div>
  );
}
export type { Who };
