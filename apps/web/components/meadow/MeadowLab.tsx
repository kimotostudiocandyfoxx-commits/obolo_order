'use client';

import { lightMode } from '@/lib/perf/lightMode';
import { BluenaMark } from '@/components/bluena/BluenaMark';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, loadPushed, pushCategory, savePushed, unpushCategory, MAX_PUSHED, type PushedTree } from '@/lib/trip3d/categoryTrees';
import { mockMembers, oldWorks, type Member } from '@/lib/trip3d/works';
import { InkWipe } from '@/components/trip3d/InkWipe';
import { WindowHandoff } from '@/components/transition/WindowHandoff';
import { exitFxOf } from '@/components/transition/exitFx';
import { DIVE_PALETTES as DOOR_PALETTES, DoorDive, diveReady, diveSlow as doorSlow, diveTiming, enterFxOf, type DiveDir } from '@/components/transition/DoorDive';
/** ?enterfx=dive (default: the door dive) | wipe (the old scene wipe) */
const ENTERFX = typeof window === 'undefined' ? 'dive' : enterFxOf(window.location.search);
const EXITFX = typeof window === 'undefined' ? 'new' : exitFxOf(window.location.search);
import { BASE_LOOK, CZ, RX, RZ, TREE_ACCENTS, eightPushed, dashTo, keepFriend, edgeR, gate, pathPoints, startMeadow, steps, type MeadowInput } from '@/lib/meadow/world';
import { PlanetFollowers } from '@/components/follower/PlanetFollowers';
import { MeadowCanvas, type MeadowView } from './MeadowCanvas';
import { syncKept } from '@/lib/sky/kept';
import { MeadowCutin } from './cutin/MeadowCutin';
import { useUiScale } from '@/lib/meadow/useUiScale';
import { useGekioshi } from './useGekioshi';
import { inBluena, loadInbox } from '@/lib/gekioshi/inbox';
import { MeadowFocus } from './cutin/MeadowFocus';
import { useKeySteer } from '@/lib/input/parity';
import { MeadowTapCard } from './cutin/MeadowTapCard';
import { cutinMode } from '@/lib/meadow/cutinLayout';
import { friendNameOf, workNo } from '@/lib/meadow/cutinWork';
import { showFlags } from '@/lib/showtime/flags';
import { flyerName } from '@/lib/showtime/jupiterProvider';
import { SOFA_SOLID, SOFA_SPOT, showtimeOn } from '@/components/showtime/meadowSofa';
import { entranceFurniture, entranceSolid } from '@/lib/moon3d/planetFurniture';
import { furnLayoutSource } from '@/lib/moon3d/furnitureLayoutSource';
import { isReef, reefWordOf } from '@/components/planet/reef/reefWorld';
import { isLibrary, libraryWordOf } from '@/components/planet/library/libraryWorld';
import { samePiece, seatSolid, seatSpotOf, seatTrees, visibleSeats, type SeatSpot } from '@/components/showtime/seat';
import { hasFresh, type ShowSourceSpec } from '@/lib/showtime/source';
import { SELF_ID } from '@/lib/showtime/jupiterProvider';
import { planetProvider } from '@/lib/planet/providers';
import { PaintedEmpty } from '@/components/sky/ui';
import { treeInfo } from '@/lib/oshi/mock';
import { DOOR_FRONT, dashToTree } from '@/lib/oshi/approach';
import { currentPlanet } from '@/lib/planet/current';
import { warpHostOn } from '@/lib/planet/warp';
import { PlanetJump } from '@/components/moon3d/PlanetJump';
import { SkyPlanetToken } from '@/components/planet/warp/SkyPlanetToken';
import { myTreeStage } from '@/lib/meadow/treeGrowth';
import { loadRings } from '@/lib/interior/store';
import { ringsView } from '@/lib/interior/rings';
import { plazaOwnerKey } from '@/lib/interior/mock';
import { memberColorFromSearch } from '@/lib/planet/memberColor';
import { OWN_MOCK_MEMBER_COLOR, VISIT_NEXT_KEY, getPlazaProvider, othersPlazaName, plazaFromSearch, plazaIdOfKey, plazaNameOf, plazaPushed } from '@/lib/planet/plazas';
import { setVisitContext, visitContext, visitStart, visitStep, type CardPhase, type VisitState } from '@/lib/planet/visit';
import { START, VISIT_ARRIVE, addOwner } from '@/lib/meadow/world';
import { playSe } from '@/lib/brushui/sound';
import { hostShowSource } from '@/lib/planet/hostShow';
import { escortActive, runEscort, setEscortTarget, visitFxOf, type Box } from '@/components/transition/escortFx';
import { titleFamily, titleWeight } from '@/components/frame/fonts';
import { planetTheme } from '@/lib/planet/current';
import { rendererOf, sceneReady } from '@/components/sky/SkyWipe';
import { DIVE, diveModeOf, diveSlowOf, handoffPose, type Pose } from '@/lib/showtime/dive';
import { DIVE_PALETTES, DiveStrokes } from '@/components/showtime/DiveStrokes';
import { exploreOn } from '@/lib/planet/current';
import { useCoreLooks } from '@/lib/core/useCoreLooks';

/**
 * /lab/trip-jupiter?world=meadow — the Jupiter meadow (client 2026-12-17; design/spec/meadow-look.md): a small bounded meadow island in
 * Jupiter's sky, a cute simple toon look, a fixed camera. Hold = move toward the finger; tap a friend = fly to it and Bati keeps it;
 * tap a category tree = its panel (推す); the path leads to the one gate (the way out).
 * Lab switches: ?pushed=ramen,kpop ?member=p2 ?pitch=40 ?dist=24 ?debug=1
 */
const TripGallery = dynamic(() => import('@/components/trip3d/TripGallery').then((m) => m.TripGallery), { ssr: false });
const galleryBg = () => currentPlanet().world.galleryBg;
/** inside My Tree: the exhibition room (components/interior; ?interior=old = the old gallery; ?start=interior starts inside) */
const InteriorRoom = dynamic(() => import('@/components/interior/InteriorRoom').then((m) => m.InteriorRoom), { ssr: false });
const WIPE_GOLD = ['#d9a94b', '#fff1d0', '#c98a4e'];
/** inside an oshi tree: its curated gallery (components/oshi; ?treepanel=old|a|b keeps the old tap panel for comparison) */
const OshiTreeRoom = dynamic(() => import('@/components/oshi/OshiTreeRoom').then((m) => m.OshiTreeRoom), { ssr: false });
type OshiAt = { treeId: string; word: string; crown: string; x: number; z: number; /** the tree's uid on the plaza (its door, for the door dive) */ uid?: number };
/** Showtime (components/showtime): the sofa next to My Tree; ?showtime=off hides it, ?start=showtime starts seated */
const Showtime = dynamic(() => import('@/components/showtime/Showtime').then((m) => m.Showtime), { ssr: false });
const WIPE_LILAC = ['#cdbde0', '#fbf3e6', '#b9a7d0'];
/** the visit wipe (someone's plaza and back): gold strokes with a sky-blue accent */
const WIPE_VISIT = ['#d9a94b', '#fff1d0', '#8fb8e8', '#c98a4e', '#f3ead0'];
const playVisitSe = () => playSe('transition');
/** the escort's streak colours: Jupiter's gold / cream / sky, Mercury's sea / sand / shell pink */
const ESCORT_MEADOW = ['#d9a94b', '#fff1d0', '#8fb8e8', '#c98a4e', '#f3ead0'];
const ESCORT_REEF = ['#5fc6c3', '#f4e3c3', '#f6b7c9', '#b9ecd9', '#fff6e6'];
const ESCORT_DOME = ['#f2b48e', '#fff2e4', '#e58b78', '#f6c9a6', '#fde6cf'];
// the prototype's works are the cast's arts (production: the members' real works)
const CASTS = ['croco', 'ebi', 'freezy', 'hatg', 'kaiser', 'longg', 'monban', 'onimonk', 'sapon', 'shari', 'bossg', 'kimorin'];
const WORK_SRC = (n: number) => `/planets/cast/${CASTS[n % CASTS.length]}/art.webp`;
const INK = '#6b4a2e';
const PAPER = '#fff6de';
const round: React.CSSProperties = { background: PAPER, borderRadius: 999, border: `2px solid ${INK}22`, boxShadow: '0 2px 0 #d9c49a', display: 'grid', placeItems: 'center', padding: 0 };
/** simple brush-weight line icons (umber), no emoji */
function Icon({ k, size = 24 }: { k: 'pouch' | 'home' | 'map'; size?: number }) {
  const p = { fill: 'none', stroke: INK, strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      {k === 'pouch' && (<><path {...p} d="M7 9c-2 2-3 5-2 8 1 2 3 3 7 3s6-1 7-3c1-3 0-6-2-8z" fill="#f6c9d6" /><path {...p} d="M8 9h8M9 9l-1-3h8l-1 3" /></>)}
      {k === 'home' && (<><path {...p} d="M4 11l8-6 8 6" /><path {...p} d="M6 10v9h12v-9" fill="#f2e2b8" /><path {...p} d="M10 19v-5h4v5" /></>)}
      {k === 'map' && (<><path {...p} d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2z" fill="#cfe8b0" /><path {...p} d="M9 4v14M15 6v14" /></>)}
    </svg>
  );
}
const token: React.CSSProperties = { background: PAPER, color: INK, border: `2px solid ${INK}33`, borderRadius: 999, boxShadow: '0 2px 0 #d9c49a', fontWeight: 700, fontSize: 13, padding: '6px 12px', lineHeight: 1 };

function labPushed(): PushedTree[] {
  const q0 = new URLSearchParams(window.location.search);
  const q = q0.get('pushed');
  if (q) return q.split(',').filter((id) => CATEGORIES.some((c) => c.id === id)).slice(0, MAX_PUSHED).map((categoryId, i) => ({ categoryId, pushedAt: i }));
  const p = loadPushed();
  return q0.get('look') === 'base' ? (p.length ? p : ['ramen', 'kpop', 'game', 'illust', 'music'].map((categoryId, i) => ({ categoryId, pushedAt: i }))) : eightPushed(p);
}

export function MeadowLab({ onLeave, arrive: arriveIn = false, hold = false, onPrepare }: { /** sky exploration (components/sky): the way out (the gate's そとへ出る, the last stepping cloud) */ onLeave?: (dir?: number) => void; /** came down from the sky (seamless landing): the arrival camera swoops down onto the plaza */ arrive?: boolean; /** preloaded out of sight (seamless sky trips): built, a few frames drawn, then held until shown */ hold?: boolean; /** a way out is near (at the gate, or a lift-off begins): the sky may be built meanwhile */ onPrepare?: () => void } = {}) {
  const leave = useRef(onLeave);
  leave.current = onLeave;
  const left = useRef(false);
  const q = useMemo(() => new URLSearchParams(window.location.search), []);
  const myLook = useCoreLooks().me; // the member's saved look: the animal plaza's hero (components/meadow/animalPlaza.ts; null / core off = the landing's spec or the default animal)
  // whose plaza (マイ＜惑星名＞): mine, or another user's as a read-only guest (design/spec/visit-plaza.md; R-PLAY-13, R-DATA-15/16):
  // ?plaza=<userId> (lib/planet/plazas.ts mock users; the old ?visit=friend1|friend2 maps to ミオ / ソラ), or fly there from a work card's mini
  const plazas = getPlazaProvider();
  const planetId = currentPlanet().id;
  // (a flight asked for from a sky island arrives here: SkyLab brings you home first, then this plaza opens; lib/planet/plazas VISIT_NEXT_KEY)
  const nextFromSky = useMemo(() => { try { const v = sessionStorage.getItem(VISIT_NEXT_KEY); if (v) sessionStorage.removeItem(VISIT_NEXT_KEY); return v && plazas.get(v, currentPlanet().id) ? v : null; } catch { return null; } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [vs, setVs] = useState<VisitState>(() => visitStart(nextFromSky ?? plazaFromSearch(window.location.search, plazas, planetId)));
  const vsRef = useRef(vs);
  vsRef.current = vs;
  const guest = vs.at ? plazas.get(vs.at, planetId) : null;
  const visiting = !!guest;
  const members = useMemo(() => mockMembers(), []);
  // (the old gallery, ?interior=old: the mock member whose works the guest's room borrows)
  const member: Member = members[guest?.roomKey ?? 'me'];
  // the planet in the sky opens the ROCKET destination card (owner 2026-12-29: leaving a planet is by rocket; the card lists the Moon, the Earth and the other released planets, never this planet; MOON-ARRIVAL.md section 10)
  const [depart, setDepart] = useState(false);
  useEffect(() => { const h = () => setDepart(true); window.addEventListener('planet:rocketTap', h); return () => window.removeEventListener('planet:rocketTap', h); }, []); // (PlanetWarp turns a sky tap into this when the planet leaves by rocket)
  const [pushed, setPushed] = useState<PushedTree[]>(() => (guest ? plazaPushed(guest) : labPushed()));
  /** set while a plaza swap is under the wipe: the new meadow state starts at that My-○○'s door (and its owner, if online) */
  const arrive = useRef<null | { owner: number | null }>(null);
  const startTree = q.get('start') === 'oshitree' ? q.get('tree') ?? 'ramen' : null;
  const [inside, setInside] = useState(() => q.get('start') === 'interior' || !!startTree);
  // tapping an oshi tree goes inside it (its gallery) unless ?treepanel=old|a|b asks for the old panel
  const treePanelFlag = ['old', 'a', 'b'].includes(q.get('treepanel') ?? '');
  const [oshi, setOshi] = useState<OshiAt | null>(() => (startTree ? { treeId: startTree, ...treeInfo(startTree), x: 0, z: 8 } : null));
  const interiorOld = q.get('interior') === 'old';
  // flying into My Tree's round door (south face) also goes inside; re-armed once the player has flown away from it
  const doorArmed = useRef(true);
  // Showtime: tap the sofa or fly onto it (re-armed once the player has flown away from it); the meadow closes while seated
  // (a guest may sit too: seats play that plaza's trees, R-PLAY-13)
  const showOn = useMemo(() => showFlags(window.location.search).enabled, []);
  const [seated, setSeated] = useState(() => showOn && q.get('start') === 'showtime');
  const wantSeat = useRef(seated);
  const [seatWipe, setSeatWipe] = useState(0);
  // the cinematic way in / out (lib/showtime/dive.ts, ?showenter=dive|old; reduced motion = the old cross fade wipe): the plaza camera pushes
  // in on the seat with painted strokes round the edges, the stage takes over at that camera and swings down into the seat; out = reverse
  const diveMode = useMemo(() => diveModeOf(window.location.search, !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches), []);
  const diveSlow = useMemo(() => diveSlowOf(window.location.search), []);
  const [diving, setDiving] = useState<null | { pose: Pose; revealed: boolean }>(null);
  const [strokes, setStrokes] = useState<{ run: number; phase: 'in' | 'out' | 'idle' }>({ run: 0, phase: 'idle' });
  const pushEnd = useRef(0);
  const sit = (v: boolean, spot?: SeatSpot) => {
    if (v && diveMode === 'dive' && !diving) {
      const pose = handoffPose(spot ?? SOFA_SPOT, spot ? 'seat' : 'sofa', view.current?.camFov?.() ?? 38);
      wantSeat.current = true;
      setDiving({ pose, revealed: false });
      setStrokes((k) => ({ run: k.run + 1, phase: 'in' }));
      view.current?.diveCam?.(pose, DIVE.push * diveSlow, 'to');
      pushEnd.current = performance.now() + DIVE.push * diveSlow;
      return;
    }
    wantSeat.current = v;
    setSeatWipe((r) => r + 1);
  };
  /** the stage has drawn at the hand-off camera: once the push-in is done, the plaza closes and the stage swings into the seat */
  const onDiveReady = () => {
    window.setTimeout(() => {
      setSeated(true);
      setDiving((d) => d && { ...d, revealed: true });
      window.setTimeout(() => setStrokes((k) => ({ ...k, phase: 'out' })), 120 * diveSlow);
    }, Math.max(0, pushEnd.current - performance.now()));
  };
  /** the eye is back at the hand-off camera: open the plaza under the stage, then pull its camera back while the strokes peel */
  const onDiveExit = () => {
    const pose = diving?.pose;
    wantSeat.current = false;
    // (R132 perf: the plaza stayed mounted, paused, under Showtime: no remount, no load and no shader compile on the way out; it just
    // wakes up at the hand-off camera and pulls back while the strokes peel. A plaza that is not there (e.g. ?start=showtime) is built.)
    const alive = !!view.current;
    const since = alive ? null : rendererOf('meadow');
    if (pose && alive) view.current?.diveCam?.(pose, 1, 'to');
    setSeated(false);
    const t0 = performance.now();
    const poll = () => {
      if (!alive && !sceneReady('meadow', since) && performance.now() - t0 < 6000) return void window.setTimeout(poll, 40);
      if (pose) view.current?.diveCam?.(pose, DIVE.pull * diveSlow, 'from');
      setDiving(null);
      setSeatAt(null);
      window.setTimeout(() => setStrokes((k) => ({ ...k, phase: 'out' })), 60);
    };
    window.setTimeout(poll, alive ? 30 : 60);
  };
  // the oshi tree seats (components/showtime/seat.ts): sitting plays ONLY that tree's posts; a tree with no posts <= 88 h shows a calm note instead
  const [seatAt, setSeatAt] = useState<null | { spot: SeatSpot; source: ShowSourceSpec }>(null);
  const [seatEmpty, setSeatEmpty] = useState<string | null>(null);
  const seatEmptyT = useRef(0);
  const [wipeRun, setWipeRun] = useState(0);
  const wantInside = useRef(q.get('start') === 'interior' || q.get('start') === 'oshitree');
  /**
   * in / out of a room. Through a door (default `?enterfx=dive`): the DOOR DIVE (components/transition/DoorDive): the camera pushes in to the
   * door, strokes close in toward it, the room opens; leaving by the door: the room closes into a tunnel, the plaza returns with its camera at
   * the door pulling back. The window exit (the skylight cinematic) and `?enterfx=wipe` keep the scene wipe.
   */
  const [diveRun, setDiveRun] = useState(0);
  const diveDir = useRef<DiveDir>('in');
  const diveFocus = useRef<{ x: number; y: number } | null>(null);
  const diveReadyRef = useRef<(() => boolean) | undefined>(undefined);
  const pullOut = useRef<number | 'home' | null>(null);
  // the window exit (?exitfx=new): the daylight hand-off with paper strokes at the edges; the plaza camera starts up at the crown
  const [handRun, setHandRun] = useState(0);
  const pullCrown = useRef<number | 'home' | null>(null);
  const goInside = (v: boolean, door?: number | 'home' | 'window', crownOf?: number | 'home') => {
    wantInside.current = v;
    if (!v && door === 'window' && EXITFX === 'new') {
      // (a lab start straight inside a tree has no door on record: the daylight hand-off alone)
      if (crownOf != null && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) pullCrown.current = crownOf;
      diveReadyRef.current = diveReady('out', rendererOf('meadow'), (since) => sceneReady('meadow', since));
      return void setHandRun((r) => r + 1);
    }
    const dive = ENTERFX === 'dive' && door != null && door !== 'window';
    if (!dive) return void setWipeRun((r) => r + 1);
    diveDir.current = v ? 'in' : 'out';
    if (v) {
      // the camera push starts now; the strokes aim between the door's place now and where the push brings it (the screen middle)
      const at = view.current?.dive?.(door as number | 'home', 'in', (diveTiming.pushMs + diveTiming.coverMs * 0.7) * doorSlow()) ?? null;
      const W = window.innerWidth, H = window.innerHeight;
      diveFocus.current = at ? { x: at.x * 0.4 + W * 0.5 * 0.6, y: at.y * 0.4 + H * 0.53 * 0.6 } : null;
    } else pullOut.current = door as number | 'home';
    diveReadyRef.current = diveReady(v ? 'in' : 'out', rendererOf('meadow'), (since) => sceneReady('meadow', since));
    setDiveRun((r) => r + 1);
  };
  const lastTap = useRef<{ id: number; t: number } | null>(null);
  // the friend-tap cut-in (?cutin=off disables it): the preview card waits until it has left
  const [cutOn, setCutOn] = useState(false);
  const uiK = useUiScale();
  const tapMode = useMemo(() => cutinMode(window.location.search), []);
  const [pending, setPending] = useState(0);
  const [run, setRun] = useState(0);
  const st = useMemo(() => {
    const s0 = startMeadow(pushed);
    s0.speedMul = Math.max(0.5, Math.min(3, Number(q.get('speed')) || (q.get('look') === 'base' ? 1 : 2)));
    // a plaza just swapped (or a direct ?plaza= entry): stand in front of its My-○○'s door, facing it; its owner by the door if online
    const a = arrive.current ?? (guest ? { owner: guest.online ? guest.who : null } : null);
    arrive.current = null;
    if (a) Object.assign(s0, { ...VISIT_ARRIVE, face: 0 });
    if (a?.owner != null) addOwner(s0, a.owner);
    // in someone's plaza the butterflies / friends are OTHER users (each with their own plaza, R-DATA-15): no figure wears the host's face
    if (guest) for (const f of s0.friends) if (!f.owner) while (f.who % 6 === guest.who % 6 || f.who === 2) f.who = (f.who % 8) + 1;
    return s0;
  }, [run]); // eslint-disable-line react-hooks/exhaustive-deps
  const keptScene = useMemo(() => Date.now().toString(36), [st]);
  const inp = useRef<MeadowInput>({ hold: false, dx: 0, dz: 0, amt: 0 });
  useKeySteer(inp, !inside && !seated && !diving); // arrows / WASD steer the hero (input parity)
  const view = useRef<MeadowView | null>(null);
  // Bati and Bluena float behind the hero and follow (components/follower): the hero's screen point from the scene, none while it is not drawn
  const heroAt = useCallback(() => view.current?.anchor() ?? null, []);
  // 激推しモード (design/spec/gekioshi.md; lab ?gekioshi=1, default off): the long press on the hero, the run, the sorting on the sofa
  const geki = useGekioshi({ enabled: !visiting, st, view, busy: inside || seated, sit, clearSeat: () => setSeatAt(null), uiK });
  const [hud, setHud] = useState({ n: 0, atGate: false, stats: '', preview: null as null | { id: number; work: number } });
  const prepRef = useRef(onPrepare);
  prepRef.current = onPrepare;
  useEffect(() => { if (hud.atGate && exploreOn()) prepRef.current?.(); }, [hud.atGate]);
  const [panel, setPanel] = useState<number | null>(null);
  const [toast, setToast] = useState('');
  const debug = q.get('debug') === '1';
  const hudOff = (q.get('off') ?? '').split(',').includes('hud');
  const flagNote = ['look', 'brush', 'paint', 'outline', 'post', 'friends3d', 'speed', 'off'].filter((k) => q.get(k)).map((k) => ` ${k}=${q.get(k)}`).join('');
  const map = useRef<HTMLCanvasElement>(null);
  /** 〔ちず〕: the same round map, big, over the plaza (tap anywhere to close) */
  const bigMap = useRef<HTMLCanvasElement>(null);
  const [mapOpen, setMapOpen] = useState(false);
  // My Tree grows with the works displayed inside it (lib/meadow/treeGrowth.ts stageOf; a visited tree shows the host's real stage, owner 12/19);
  // lab: ?mytreestage=0..8 | cycle (steps through the stage-ups every 3.5 s), ?works=N
  const stageFor = (at: string | null) => {
    const g = at ? plazas.get(at, planetId) : null;
    return myTreeStage({
      search: window.location.search, planet: planetId, visiting: !!g,
      // the works inside the My-○○'s room (all rings, cap 88): the guest's generated room holds exactly their worksCount (lib/interior/mock
      // plazaRoom), the own one is the stored rings (lib/interior/rings.ts) — the same room the door opens, so tree and room always agree
      worksInside: () => { const now = Date.now(); return ringsView(loadRings(g ? plazaOwnerKey(g.userId, g.worksCount) : 'me', now), planetId, now).total; },
    });
  };
  const stageNow = () => stageFor(vsRef.current.at);
  const [homeStage, setHomeStage] = useState(stageNow);
  /** the stage the tree last showed outside: coming back out of the room with more works plays the stage-up from it (a plaza swap resets it) */
  const shownStage = useRef(homeStage);
  useEffect(() => {
    if (!inside && !seated) shownStage.current = homeStage;
  });
  // back outside from the room (works may have been recalled / arrived): the tree follows
  useEffect(() => {
    if (!inside && q.get('mytreestage') !== 'cycle') setHomeStage(stageNow());
  }, [inside]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (q.get('mytreestage') !== 'cycle') return;
    setHomeStage(0);
    const id = window.setInterval(() => setHomeStage((s) => (s + 1) % 9), 3500);
    return () => window.clearInterval(id);
  }, [q]);
  // the tree's size relative to the full-grown meadow tree: the door's reach follows it
  const homeK = () => Math.max(0.4, st.homeK ?? 1);

  useEffect(() => {
    const id = window.setInterval(() => {
      const s = view.current?.stats();
      const pv = st.preview != null ? st.friends.find((f) => f.id === st.preview) : null;
      // sky exploration: standing on the last stepping cloud past the gate lifts you off (once)
      // (owner 12/19: walking / flying into the sofa or a tree seat never sits any more; they are solid, and only a tap on them or Enter sits)
      if (!interiorOld) {
        const dh = Math.hypot(st.x, st.z);
        if (dh > 6 * homeK()) doorArmed.current = true;
        else if (doorArmed.current && !wantInside.current && !geki.active() && dh < 3.8 * homeK() && st.z > 2.4 * homeK() && Math.abs(st.x) < 1.6 * Math.max(0.6, homeK()) && inp.current.hold && inp.current.dz < -0.3) (doorArmed.current = false), goInside(true, 'home');
      }
      // ... or holding the finger outward at the rim anywhere for a moment
      // with the sky exploration on, keeps go into the trip-wide Bluena list (the count is the same at home and on the islands)
      // (nothing to update while the gallery / Showtime covers the meadow; and only re-render when a shown value changed: this ran 4x/s with a fresh object each time)
      if (wantInside.current || wantSeat.current) return;
      const next = { n: leave.current ? syncKept(`home-${keptScene}`, st.collected) : st.collected.length + (geki.on ? loadInbox().filter(inBluena).length : 0), atGate: st.atGate, preview: pv ? { id: pv.id, work: pv.id * 5 + pv.who } : null, stats: debug && s ? `fps ${Math.round(s.fps)} (min ${Math.round(s.fpsMin)}) / ${s.calls} calls / ${(s.tris / 1000).toFixed(1)}k tris / dpr ${s.dpr} / tier ${s.tier} / 3D friends ${s.f3d} / cpu ${s.cpuMs.toFixed(1)}ms${flagNote}` : '' };
      setHud((p) => (p.n === next.n && p.atGate === next.atGate && p.stats === next.stats && p.preview?.id === next.preview?.id && p.preview?.work === next.preview?.work ? p : next));
      // the little round map
      // the round map: the small one in the HUD, and the big one when it is open (〔ちず〕); sizes scale with the canvas (u)
      const paintMap = (c: HTMLCanvasElement | null) => {
      if (!c) return;
      const g = c.getContext('2d')!;
      const W = c.width, k = W / 2 / (Math.max(RX, RZ) + 4), u = W / 124;
      const oy = -CZ * k;
      g.clearRect(0, 0, W, W);
      g.save();
      g.beginPath();
      g.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2);
      g.clip();
      g.fillStyle = '#cfe0f5';
      g.fillRect(0, 0, W, W);
      g.beginPath();
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2, r = edgeR(a) * k;
        g.lineTo(W / 2 + Math.cos(a) * r, W / 2 + Math.sin(a) * r);
      }
      g.fillStyle = currentPlanet().world.style === 'reef' ? '#9fe0cf' : currentPlanet().world.style === 'library' ? '#e6dcf6' : currentPlanet().world.style === 'dome' ? '#f6d2b6' : '#8fd06e';
      g.fill();
      g.strokeStyle = '#efd596';
      g.lineWidth = 3 * u;
      g.beginPath();
      for (const [x, z] of pathPoints()) g.lineTo(W / 2 + x * k, W / 2 + oy + z * k);
      g.stroke();
      // the clusters: each oshi tree in its accent with its butterflies as dots round it (My Tree's own cluster in white)
      const ringIx = new Map(st.trees.filter((t) => t.kind === 'ring').map((t, i) => [t.uid, i] as const));
      for (const f of st.friends) {
        if (f.taken) continue;
        const i = ringIx.get(f.host);
        g.fillStyle = i == null ? '#ffffff' : TREE_ACCENTS[i % TREE_ACCENTS.length];
        g.fillRect(W / 2 + f.x * k - u, W / 2 + oy + f.z * k - u, 2 * u, 2 * u);
      }
      for (const t of st.trees) {
        const ri = ringIx.get(t.uid);
        g.fillStyle = t.kind === 'home' ? (currentPlanet().world.style === 'reef' ? '#f19cb8' : currentPlanet().world.style === 'dome' ? '#e0735a' : '#3f8f45') : !BASE_LOOK && ri != null ? TREE_ACCENTS[ri % TREE_ACCENTS.length] : t.cat >= 0 ? CATEGORIES[t.cat].crown[1] : '#5aa854';
        g.beginPath();
        g.arc(W / 2 + t.x * k, W / 2 + oy + t.z * k, (t.kind === 'home' ? 4.5 : 2.4) * u, 0, Math.PI * 2);
        g.fill();
      }
      const gt = gate();
      g.fillStyle = '#b77a45';
      g.fillRect(W / 2 + gt.x * k - 3 * u, W / 2 + oy + gt.z * k - 3 * u, 6 * u, 6 * u);
      g.fillStyle = '#e8584a';
      g.beginPath();
      g.arc(W / 2 + st.x * k, W / 2 + oy + st.z * k, 3.6 * u, 0, Math.PI * 2);
      g.fill();
      g.restore();
      g.strokeStyle = `${INK}88`;
      g.lineWidth = 2 * u;
      g.beginPath();
      g.arc(W / 2, W / 2, W / 2 - 2 * u, 0, Math.PI * 2);
      g.stroke();
      };
      if (!hudOff) paintMap(map.current);
      paintMap(bigMap.current);
    }, 250);
    return () => window.clearInterval(id);
  }, [st]);

  // touch: hold = move toward the finger (screen direction = world direction: the camera never turns); a short tap = pick
  const down = useRef<{ x: number; y: number; t: number; /** the input's own time (event.timeStamp): a busy frame must not turn a tap into a hold */ ts: number; id: number; steered?: boolean; /** 激推しモード: the press began on the hero */ onHero?: boolean; at?: { kind: string; uid?: number } | null } | null>(null);
  const steer = (x: number, y: number) => {
    const a = view.current?.anchor() ?? { x: window.innerWidth / 2, y: window.innerHeight * 0.62 };
    const dx = x - a.x, dy = y - a.y, l = Math.hypot(dx, dy);
    if (l < 14) return void (inp.current = { hold: true, dx: 0, dz: 0, amt: 0 });
    inp.current = { hold: true, dx: dx / l, dz: dy / l, amt: Math.min(1, l / 110) };
  };
  const onDown = (e: React.PointerEvent) => {
    // (the cinematic Showtime entry running: a tap snaps the push-in, nothing else)
    if (diving) return void (diving.revealed || (view.current?.diveCam?.(diving.pose, 1, "to"), (pushEnd.current = performance.now())));
    // one finger steers: a second finger while one is down is ignored (it used to take over and end the first one's hold)
    if (down.current && down.current.id !== e.pointerId) return;
    // what the finger went down on (the sofa / a seat sit only when the press both starts and ends on it)
    const at = view.current?.pick(e.clientX, e.clientY);
    // (激推しモード: a press that starts ON the hero is the strain; the hero stands still until the finger travels)
    const onHero = !at && geki.pressDown(e.clientX, e.clientY);
    down.current = { x: e.clientX, y: e.clientY, t: performance.now(), ts: e.timeStamp, id: e.pointerId, onHero, at: at && (at.kind === 'sofa' || at.kind === 'seat') ? at : null };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = down.current;
    if (!d || d.id !== e.pointerId) return;
    // a finger that travelled is steering: its release is never a tap on the furniture, even back where it began
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) (d.steered = true), geki.pressEnd();
    if (d.onHero && !d.steered) return;
    if (performance.now() - d.t > 140 || d.steered) steer(e.clientX, e.clientY);
  };
  // collecting rule: tap = fly there and see the work; tap the same one again (or double-tap) = keep it in Bluena
  const tapFriend = (id: number) => {
    if (geki.active()) return; // 激推しモード: friends are pulled in by the hero, not tapped
    const now = performance.now();
    const dbl = lastTap.current?.id === id && now - lastTap.current.t < 450;
    lastTap.current = { id, t: now };
    if (st.preview === id || dbl) (tapMode === 'off' ? keepFriend(st, id) : window.dispatchEvent(new CustomEvent('meadow:keepRequest', { detail: { id } })));
    else dashTo(st, id);
  };
  const tapRef = useRef(tapFriend);
  tapRef.current = tapFriend;
  /** an oshi tree's DOOR was tapped (the only way in, owner 12/19): the panel (?treepanel) or dash to stand at the door, then the wipe */
  const enterDoor = (uid: number) => {
    const t = st.trees.find((x) => x.uid === uid);
    const c = t && t.cat >= 0 ? CATEGORIES[t.cat] : null;
    if (treePanelFlag || !t || !c) return setPanel(uid);
    setOshi({ treeId: c.id, word: t.word ?? c.name, crown: t.crown ?? c.crown[1], x: t.x, z: t.z, uid });
    dashToTree(st, t, () => goInside(true, uid), window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, DOOR_FRONT);
  };
  const doorRef = useRef(enterDoor);
  doorRef.current = enterDoor;
  const seatNearRef = useRef<() => boolean>(() => false);
  useEffect(() => {
    // the keyboard / remote focus ring's Enter on a door (MeadowFocus) is a door tap
    // (an Enter by a door with nothing focused, `near`, yields to a seat or the sofa right by the player: seat > door)
    const h = (e: Event) => { const d = (e as CustomEvent<{ uid: number; kind: string; near?: boolean }>).detail; if (d?.kind === 'tree' && !(d.near && seatNearRef.current())) doorRef.current(d.uid); };
    window.addEventListener('meadow:doorTap', h);
    return () => window.removeEventListener('meadow:doorTap', h);
  }, []);
  useEffect(() => {
    // a tap on a friend's floating frame is a tap on the friend
    const h = (e: Event) => { const id = (e as CustomEvent<{ id: number }>).detail?.id; if (id != null) tapRef.current(id); };
    window.addEventListener('meadow:frameTap', h);
    return () => window.removeEventListener('meadow:frameTap', h);
  }, []);
  const onUp = (e: React.PointerEvent) => {
    const d = down.current;
    if (d && d.id !== e.pointerId) return;
    down.current = null;
    geki.pressEnd();
    inp.current = { hold: false, dx: 0, dz: 0, amt: 0 };
    // a cancelled touch (the browser took it over) releases the hold but is never a tap
    if (!d || e.type === 'pointercancel') return;
    if (geki.active()) return; // (a run: no taps on trees, doors, the sofa or friends)
    if (e.timeStamp - d.ts < 260 && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 12) {
      const p = view.current?.pick(e.clientX, e.clientY);
      if (p?.kind === 'friend') tapFriend(p.id);
      else if (p?.kind === 'tree') enterDoor(p.uid);
      else if (p?.kind === 'home') goInside(true, 'home');
      else if (p?.kind === 'sofa' || p?.kind === 'seat') {
        // a real tap on the furniture only: began on the same piece, never the end of a steering hold
        if (!d.steered && samePiece(d.at, p)) p.kind === 'sofa' ? sit(true) : void sitTree(p.uid);
      }
      // the planet in the sky: the planet carousel (components/planet/warp, design/spec/planet-warp.md); a steering hold never opens it
      else if (p?.kind === 'skyPlanet') { if (!d.steered && warpHostOn()) window.dispatchEvent(new CustomEvent('planet:skyTap')); }
      else if (!p) view.current?.fx(e.clientX, e.clientY);
    }
  };
  useEffect(() => {
    // hold without moving the finger still moves (toward where it rests)
    const id = window.setInterval(() => {
      const d = down.current;
      if (d && !(d.onHero && !d.steered) && performance.now() - d.t > 140 && !inp.current.hold) steer(d.x, d.y);
    }, 60);
    return () => window.clearInterval(id);
  }, []);
  const seatSpots = useMemo(() => seatTrees(st.trees).map(seatSpotOf), [st]);
  // the sofa and the tree seats are solid wherever they are drawn (MeadowCanvas: the sofa at home, the seats with Showtime on)
  useEffect(() => { const mf = entranceSolid(currentPlanet().id), own = visitContext() === null && !!mf && entranceFurniture(currentPlanet().id, furnLayoutSource().read()) !== null; st.solids = [...(showtimeOn() ? [SOFA_SOLID, ...seatSpots.map(seatSolid)] : []), ...(own && mf ? [mf] : [])]; }, [st, seatSpots]);
  const showCtx = () => ({
    planet: planetProvider().planet, selfId: SELF_ID, now: Date.now(), pushed: pushed.map((p) => p.categoryId),
    dachi: st.friends.filter((f) => f.host === 0).map((f) => ({ id: `f${f.id}`, name: friendNameOf(f.who), seed: workNo(f.id, f.who) })),
    treeFlyers: st.friends.filter((f) => f.host !== 0).map((f, i) => ({ id: `f${f.id}`, name: flyerName(i), seed: workNo(f.id, f.who), category: CATEGORIES[st.trees.find((t) => t.uid === f.host)?.cat ?? 0]?.id ?? '' })),
  });
  async function sitTree(uid: number) {
    if (!showOn || wantSeat.current || wantInside.current) return;
    const t = st.trees.find((x) => x.uid === uid);
    if (!t) return;
    const cat = CATEGORIES[t.cat];
    // (a reef planet's oshi island is named by its sail word, never Jupiter's category name)
    const source: ShowSourceSpec = { kind: 'tree', id: `tree-${uid}`, word: (isReef() ? reefWordOf(st.trees, uid) : isLibrary() ? libraryWordOf(st.trees, uid) : null) ?? t.word ?? cat?.name ?? '', category: cat?.id };
    const ctx = showCtx();
    // (lab: ?showempty=1 = every seat's tree is empty, to see the note)
    if (showFlags(window.location.search).empty || !hasFresh(source, await planetProvider().load(ctx), ctx.now, SELF_ID)) {
      // nothing <= 88 h at this tree: a calm note, no sitting
      setSeatEmpty(`${source.word}の木は いま ねむっているみたい`);
      window.clearTimeout(seatEmptyT.current);
      seatEmptyT.current = window.setTimeout(() => setSeatEmpty(null), 2600);
      return;
    }
    setSeatAt({ spot: seatSpotOf(t), source });
    sit(true, seatSpotOf(t));
  }
  const seatNear = () => {
    if (!showOn) return false;
    const near = visibleSeats(seatSpots, st.x, st.z)[0];
    return (!!near && Math.hypot(near.x - st.x, near.z - st.z) < 3.5) || Math.hypot(st.x - SOFA_SPOT.x, st.z - SOFA_SPOT.z) < 4.5;
  };
  seatNearRef.current = seatNear;
  // R132 perf: near a seat (the sofa or an oshi seat), warm Showtime up in the background once: its code, My Tree parsed (Jupiter) or the
  // clam model (Mercury), so the cinematic entry does not load or parse anything on the tap
  const warmed = useRef(false);
  useEffect(() => {
    if (!showOn || diveMode !== 'dive') return;
    const id = window.setInterval(() => {
      // (light mode, lib/perf/lightMode: a saver / slow net / low-end device: nothing is warmed ahead)
      if (warmed.current || seated || !seatNear() || lightMode()) return;
      warmed.current = true;
      const idle = (f: () => void) => { const ric = (window as unknown as { requestIdleCallback?: (g: () => void, o?: { timeout: number }) => number }).requestIdleCallback; if (ric) ric(f, { timeout: 2000 }); else window.setTimeout(f, 200); };
      idle(() => void import('@/components/showtime/Showtime'));
      idle(() => void import('@/components/showtime/homeTree').then((m) => !isReef() && m.warmHomeTree(homeStage)));
      idle(() => void import('@/components/showtime/clamModel').then((m) => isReef() && void m.loadClam()));
    }, 500);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showOn, diveMode, seated, homeStage]);
  useEffect(() => {
    // input parity: Enter sits on the sofa or the nearest shown tree seat when the player is right by it
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || seated || inside || !showOn) return;
      const near = visibleSeats(seatSpots, st.x, st.z)[0];
      if (near && Math.hypot(near.x - st.x, near.z - st.z) < 3.5) return void sitTree(near.uid);
      if (Math.hypot(st.x - SOFA_SPOT.x, st.z - SOFA_SPOT.z) < 4.5) sit(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seated, inside, seatSpots, showOn]);
  // is the planet in the sky hidden? (probed ~once a second with two 1 px renders, only on a page with the warp host, only while outside)
  const [skyHidden, setSkyHidden] = useState(false);
  useEffect(() => {
    if (inside || seated) return;
    const id = window.setInterval(() => {
      const v = view.current;
      if (!warpHostOn() || !v?.skyDiscShows || document.hidden) return setSkyHidden(false);
      const hid = !v.skyDiscShows();
      setSkyHidden((h) => (h === hid ? h : hid));
    }, 1000);
    return () => window.clearInterval(id);
  }, [inside, seated]);
  /** 〔おうち〕 on my own plaza (owner 12/19): glide back to the start in front of my My-○○ (about 1 s, eased; reduced motion = at once) */
  const glideHome = () => {
    const x0 = st.x, z0 = st.z, d = Math.hypot(START.x - x0, START.z - z0);
    if (d < 0.5) return;
    const calm = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const ms = calm ? 0 : Math.min(1400, 500 + d * 25), t0 = performance.now();
    const step = () => {
      const u = ms ? Math.min(1, (performance.now() - t0) / ms) : 1, e = u * u * (3 - 2 * u);
      Object.assign(st, { x: x0 + (START.x - x0) * e, z: z0 + (START.z - z0) * e, vx: 0, vz: 0 });
      if (u < 1) requestAnimationFrame(step);
    };
    step();
  };
  const flash = (s: string) => {
    setToast(s);
    window.setTimeout(() => setToast(''), 2000);
  };
  const tree = panel != null ? st.trees.find((t) => t.uid === panel) : null;
  const cat = tree && tree.cat >= 0 ? CATEGORIES[tree.cat] : null;
  const isPushed = !!cat && pushed.some((p) => p.categoryId === cat.id);
  /** 推す from inside an oshi tree (the heart): the same rule as the panel (8 trees max; visitors plant it round their own tree) */
  const pushTree = (id: string) => {
    if (visiting) {
      const mine = loadPushed();
      if (!pushCategory(mine, id).ok) return;
      return savePushed(mine);
    }
    const list = pushed.slice();
    if (list.some((x) => x.categoryId === id)) unpushCategory(list, id);
    else if (!pushCategory(list, id).ok) return flash('推せるのは8本までだよ');
    savePushed(list);
    setPushed(list);
    setRun((r) => r + 1);
  };
  const toggle = () => {
    if (!cat) return;
    if (visiting) {
      const mine = loadPushed();
      if (!pushCategory(mine, cat.id).ok) return flash('もう推しているか、8本までだよ');
      savePushed(mine);
      setPanel(null);
      return flash(`${cat.name}を${currentPlanet().home.name}のまわりに植えたよ`);
    }
    const list = pushed.slice();
    if (isPushed) unpushCategory(list, cat.id);
    else if (!pushCategory(list, cat.id).ok) return flash('推せるのは8本までだよ');
    savePushed(list);
    setPushed(list);
    setPanel(null);
    setRun((r) => r + 1);
  };

  // ---- visiting another user's plaza (lib/planet/visit.ts; design/spec/visit-plaza.md) --------------------------------------------
  const [visitWipe, setVisitWipe] = useState(0);
  const [banner, setBanner] = useState<{ text: string; k: number } | null>(null);
  const coverFrom = useRef<unknown>(null);
  /** one browser-history entry PER HOP (owner 12/19: back = one step along the chain; the HUD home icon = straight home) */
  const urlFor = (at: string | null) => {
    const u = new URL(window.location.href);
    u.searchParams.delete('visit');
    u.searchParams.delete('start');
    if (at) u.searchParams.set('plaza', at);
    else u.searchParams.delete('plaza');
    return u.toString();
  };
  useEffect(() => {
    // arriving from a sky island: this hop is a history entry of its own
    if (nextFromSky) history.pushState({ plaza: nextFromSky }, '', urlFor(nextFromSky));
    // opened straight into someone's plaza (?plaza=, a warp from another planet, the sky): the name banner plays once it is drawn
    if (guest) setBanner({ text: othersPlazaName(guest.displayName, planetId), k: Date.now() });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // the planet warp reads whose plaza you stand in (lib/planet/visit.ts warpDestination)
  useEffect(() => { setVisitContext(vs.to === undefined ? vs.at : vsRef.current.at); return () => setVisitContext(null); }, [vs]);
  /** the escort (default, owner 12/19): the friend takes the hero along through a streak tunnel; else (no pictures yet, ?visitfx=wipe) the wipe */
  const escortWith = useRef<{ src: string; box: Box } | null | undefined>(undefined);
  const dispatch = (e: Parameters<typeof visitStep>[1]) => {
    const r = visitStep(vsRef.current, e, plazas, planetId);
    if (r.s !== vsRef.current) (vsRef.current = r.s), setVs(r.s);
    if (r.fx.wipe) {
      playVisitSe();
      const friend = escortWith.current;
      escortWith.current = undefined;
      const v = view.current;
      const hero = friend !== undefined && !inside && !seated && visitFxOf(window.location.search) === 'escort' ? v?.heroCard?.() : null;
      const hb = hero ? v?.heroBox?.() : null;
      if (hero && hb && v) {
        v.setHero?.(false);
        setEscortTarget({ heroBox: () => view.current?.heroBox?.() ?? null, setHero: (on) => view.current?.setHero?.(on) });
        runEscort({
          hero: { ...hero, box: hb, back: v.heroCard?.('back')?.src ?? null }, friend, palette: currentPlanet().world.style === 'reef' ? ESCORT_REEF : currentPlanet().world.style === 'dome' ? ESCORT_DOME : ESCORT_MEADOW,
          reduced: !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, slow: Number(q.get('escortslow')) || 1,
          onPeak: onVisitCovered, ready: () => sceneReady('meadow', coverFrom.current), stage: document.querySelector('canvas')?.parentElement as HTMLElement | null,
        });
      } else setVisitWipe((n) => n + 1);
    }
    return r.fx;
  };
  /** the card's mini was tapped (or Showtime's author chip): keep / note / fly */
  const tapMini = (userId: string, card: CardPhase, from?: { src: string; box: Box } | null) => {
    escortWith.current = from === undefined ? undefined : from;
    const fx = dispatch({ t: 'tapMini', userId, card });
    escortWith.current = undefined;
    if (fx.wipe && vsRef.current.to) history.pushState({ plaza: vsRef.current.to }, '', urlFor(vsRef.current.to));
    return fx;
  };
  const goHome = () => {
    const fx = dispatch({ t: 'home' });
    if (fx.wipe) history.pushState({ plaza: null }, '', urlFor(null));
  };
  useEffect(() => {
    // back / forward (the edge swipe): to the plaza of that history step (its state, else its URL)
    const pop = (e: PopStateEvent) => {
      const st0 = e.state as { plaza?: string | null; sky?: number } | null;
      if (st0?.sky) return; // the sky's own entry (SkyLab)
      const target = st0 && 'plaza' in st0 ? st0.plaza ?? null : plazaFromSearch(window.location.search, plazas, planetId);
      dispatch({ t: 'goto', userId: target });
    };
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /** under the wipe: swap the plaza (their oshi trees and words, their tree's stage, their owner), stand at the My-○○'s door */
  const onVisitCovered = () => {
    // (a wipe that was not ours to swap: e.g. React's dev double effect plays one on mount; nothing changes then)
    if (vsRef.current.to === undefined) return;
    coverFrom.current = rendererOf('meadow');
    const fx = dispatch({ t: 'covered' });
    const at = fx.arrive ?? null;
    const g = at ? plazas.get(at, planetId) : null;
    // whatever was open (a room, Showtime) closes
    wantInside.current = false;
    wantSeat.current = false;
    setInside(false);
    setOshi(null);
    setSeated(false);
    setSeatAt(null);
    setPanel(null);
    arrive.current = { owner: g?.online ? g.who : null };
    setPushed(g ? plazaPushed(g) : labPushed());
    setHomeStage(stageFor(at));
    shownStage.current = stageFor(at);
    doorArmed.current = false;
    setRun((r) => r + 1);
    // the URL follows (a reload stays at the same plaza); the old ?visit= is replaced by ?plaza=
    if (urlFor(at) !== window.location.href) history.replaceState(history.state, '', urlFor(at));
    setBanner({ text: g ? othersPlazaName(g.displayName, planetId) : plazaNameOf(planetId), k: Date.now() });
  };
  // the name banner plays once the new plaza is on screen (the wipe may hold a moment while it builds)
  const [bannerOn, setBannerOn] = useState(false);
  useEffect(() => {
    setBannerOn(false);
    if (!banner) return;
    let t = 0;
    const t0 = performance.now();
    const poll = () => {
      if (sceneReady('meadow', coverFrom.current) || performance.now() - t0 > 8000) {
        setBannerOn(true);
        t = window.setTimeout(() => setBanner(null), 3200);
      } else t = window.setTimeout(poll, 150);
    };
    poll();
    return () => window.clearTimeout(t);
  }, [banner]);
  /** the card's mini: the user behind a friend figure (none for the owner of the plaza you stand in) */
  const miniOf = (who: number) => {
    const u = plazas.ofWho(who, planetId);
    return u && u.userId !== vsRef.current.at ? { userId: u.userId, name: u.displayName } : null;
  };

  return (
    <div data-plaza={vs.at ?? 'me'} data-guest={visiting ? '1' : undefined} style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: '#b8c6f2', touchAction: 'none', userSelect: 'none', fontFamily: '"M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", system-ui, sans-serif' }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      {/* the meadow closes while the gallery is open (one WebGL context at a time); its state lives here and comes back as it was */}
      {/* (R132 perf: with the cinematic Showtime way in, the plaza stays mounted but paused while seated: the way out needs no rebuild) */}
      {!inside && (!seated || !!diving) && <MeadowCanvas key={run} heroSpec={myLook?.spec ?? null} paused={seated || hold} onSoarStart={onPrepare} arrive={arriveIn && run === 0} st={st} inp={inp} selfMini={2} homeStage={homeStage} homeStageFrom={shownStage.current} geki={geki.runtime ?? undefined} homeColor={memberColorFromSearch(window.location.search) ?? (guest ? guest.memberColor : OWN_MOCK_MEMBER_COLOR)} member={q.get('member') ?? 'p2'} onView={(v) => { view.current = v; if (pullOut.current != null) { v.dive?.(pullOut.current, 'out', 950 * doorSlow()); pullOut.current = null; } if (pullCrown.current != null) v.dive?.(pullCrown.current, 'out', 1500 * doorSlow(), 'crown'); /* (kept until the hand-off ends: a remount gets it too) */ if (escortActive()) (v.setHero?.(false), setEscortTarget({ heroBox: () => view.current?.heroBox?.() ?? null, setHero: (on) => view.current?.setHero?.(on) })); }} soar={onLeave ? (dir) => { if (!left.current && leave.current) (left.current = true), leave.current(dir); } : undefined} />}
      {geki.overlay}
      <PlanetFollowers scene={planetId === 'mercury' ? 'mercury' : 'jupiter'} anchor={heroAt} hidden={hudOff || inside || seated} />
      <div style={{ display: hudOff ? 'none' : 'contents' }}>
      {/* top-left: a round parchment token with Bati's pouch and the count */}
      <div style={{ position: 'absolute', top: 'max(12px, env(safe-area-inset-top))', left: 12, display: 'flex', gap: 8, alignItems: 'center', pointerEvents: 'none' }}>
        <div data-meadow-pouch style={{ ...round, width: Math.max(56, 44 * uiK), height: Math.max(56, 44 * uiK), position: 'relative', fontSize: 16 * uiK }}>
          <BluenaMark size={Math.max(56, 44 * uiK) * 0.84} />
          <span style={{ position: 'absolute', right: -6, bottom: -4, minWidth: 20 * uiK, height: 20 * uiK, borderRadius: 99, background: '#f4a98a', color: '#fff', fontSize: 12 * uiK, fontWeight: 800, display: 'grid', placeItems: 'center', padding: '0 5px', border: `2px solid ${PAPER}` }}>{hud.n + pending}</span>
        </div>
        
      </div>
      {depart && <PlanetJump id="moon" mode="trial" compact={window.innerWidth < 600} rocket={{ here: currentPlanet().id, onGo: (d) => { setDepart(false); window.dispatchEvent(new CustomEvent('meadow:depart', { detail: { dest: d } })); } }} onClose={() => setDepart(false)} />}
      {debug && <div style={{ ...token, position: 'absolute', left: 12, right: 92, bottom: 'calc(max(10px, env(safe-area-inset-bottom)) + 6px)', fontSize: 11, fontWeight: 600, borderRadius: 10, pointerEvents: 'none', lineHeight: 1.3 }}>{hud.stats}</div>}
      {/* top-right: the round map in a parchment rim */}
      <div style={{ position: 'absolute', top: 'max(10px, env(safe-area-inset-top))', right: 10, width: 70 * uiK, height: 70 * uiK, borderRadius: 99, background: PAPER, boxShadow: '0 2px 0 #d9c49a', border: `2px solid ${INK}22`, display: 'grid', placeItems: 'center', pointerEvents: 'none' }}>
        <canvas ref={map} width={Math.round(124 * uiK)} height={Math.round(124 * uiK)} style={{ width: 62 * uiK, height: 62 * uiK }} />
      </div>
      {/* 〔ちず〕 open: the round map, big, centred over the plaza; any tap closes it (owner 12/19) */}
      {mapOpen && (
        <div data-testid="big-map" onPointerDown={(e) => (e.stopPropagation(), setMapOpen(false))} style={{ position: 'absolute', inset: 0, zIndex: 30, display: 'grid', placeItems: 'center', background: '#3a241022' }}>
          <div style={{ width: 'min(84vw, 70vh, 560px)', aspectRatio: '1', borderRadius: '50%', background: PAPER, boxShadow: '0 4px 0 #d9c49a', border: `3px solid ${INK}22`, display: 'grid', placeItems: 'center' }}>
            <canvas ref={bigMap} width={720} height={720} style={{ width: '94%', height: '94%' }} />
          </div>
        </div>
      )}
      {/* right edge under the map: small round tokens (home, map) — kept out of the thumb zone at the bottom (client R113) */}
      {/* (hidden while seated: Showtime covers the plaza and has its own controls there) */}
      <div style={{ position: 'absolute', right: 14, top: `calc(max(10px, env(safe-area-inset-top)) + ${84 * uiK}px)`, display: 'flex', flexDirection: 'column', gap: 10 * uiK, visibility: seated ? 'hidden' : undefined }}>
        <button aria-label="おうち" onPointerDown={(e) => e.stopPropagation()} onClick={() => (visiting ? goHome() : glideHome())} style={{ ...round, width: 42 * uiK, height: 42 * uiK }}><Icon k="home" size={24 * uiK} /></button>
        <button aria-label="ちず" onPointerDown={(e) => e.stopPropagation()} onClick={() => setMapOpen(true)} style={{ ...round, width: 42 * uiK, height: 42 * uiK }}><Icon k="map" size={24 * uiK} /></button>
        {/* the sky planet hidden (a grown My Tree covers the sky): a small planet token opens the same carousel (design/spec/planet-warp.md §3b) */}
        {skyHidden && !inside && !seated && <SkyPlanetToken size={Math.max(56, 46 * uiK)} />}
      </div>
      </div>
      {hud.atGate && exploreOn() && (
        <button onPointerDown={(e) => e.stopPropagation()} onClick={() => (leave.current && ((left.current = true), leave.current(gate().a)))} style={{ ...token, position: 'absolute', top: 'calc(max(12px, env(safe-area-inset-top)) + 64px)', left: '50%', transform: 'translateX(-50%)', fontSize: 15, padding: '10px 18px', minHeight: 44 }}>
          そとへ出る
        </button>
      )}
      {tree && cat && (
        <div onPointerDown={(e) => e.stopPropagation()} style={{ position: 'absolute', left: 12, right: 70, top: 'calc(max(12px, env(safe-area-inset-top)) + 58px)', background: PAPER, color: INK, borderRadius: 18, border: `2px solid ${INK}33`, boxShadow: '0 3px 0 #d9c49a', padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ width: 28, height: 28, borderRadius: 99, background: cat.crown[1], border: `2px solid ${INK}44` }} />
          <div style={{ flex: 1, fontWeight: 800, fontSize: 16 }}>{cat.name}の木</div>
          <button onClick={toggle} style={{ ...token, background: isPushed ? PAPER : '#f4a98a', fontSize: 14 }}>{isPushed ? '推すをやめる' : '推す'}</button>
          <button onClick={() => setPanel(null)} style={{ ...token, fontSize: 14 }}>とじる</button>
        </div>
      )}
      {hud.preview && !tree && tapMode === 'off' && (
        <div onPointerDown={(e) => e.stopPropagation()} style={{ position: 'absolute', left: 12, right: 70, top: 'calc(max(12px, env(safe-area-inset-top)) + 58px)', background: PAPER, color: INK, borderRadius: 18, border: `2px solid ${INK}33`, boxShadow: '0 3px 0 #d9c49a', padding: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={WORK_SRC(hud.preview.work)} alt="" style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 12, border: `2px solid ${INK}22` }} />
          <div style={{ flex: 1, fontSize: 12, lineHeight: 1.4 }}>もう一度タップでブルーナにしまう</div>
          <button onClick={() => hud.preview && keepFriend(st, hud.preview.id)} style={{ ...token, background: '#f4a98a', color: '#fff', fontSize: 14 }}>しまう</button>
        </div>
      )}
      {!inside && !seated && tapMode !== 'off' && <MeadowFocus view={view} />}
      <MeadowCutin onActive={setCutOn} />
      {tapMode !== 'off' && <MeadowTapCard st={st} view={view} hidden={cutOn} onPending={setPending} miniOf={miniOf} onVisit={tapMini} />}
      {inside ? <div style={{ position: 'absolute', inset: 0, zIndex: 5 }} onPointerDown={(e) => e.stopPropagation()}>{oshi ? <OshiTreeRoom treeId={oshi.treeId} word={oshi.word} crown={oshi.crown} pushed={pushed.some((x) => x.categoryId === oshi.treeId)} onPush={() => pushTree(oshi.treeId)} member={q.get('member') ?? 'p2'} onExit={(via) => { Object.assign(st, { x: oshi.x, z: oshi.z + 4.5, vx: 0, vz: 0 }); goInside(false, via === 'window' ? 'window' : oshi.uid, oshi.uid); }} /> : interiorOld ? <TripGallery title={guest ? `${guest.displayName}の${currentPlanet().home.name}のなか` : `${currentPlanet().home.name}のなか`} works={oldWorks(member)} big={false} bg={galleryBg()} onExit={() => goInside(false)} /> : <InteriorRoom key={guest?.userId ?? 'me'} visitKey={guest ? plazaOwnerKey(guest.userId, guest.worksCount) : null} ownerName={guest?.displayName} member={q.get('member') ?? 'p2'} onExit={(via) => { doorArmed.current = false; Object.assign(st, { x: 0, z: 7.5, vx: 0, vz: 0, face: 0 }); goInside(false, via === 'window' ? 'window' : 'home', 'home'); }} />}</div> : null}
      <InkWipe run={wipeRun} onCovered={() => (setInside(wantInside.current), !wantInside.current && setOshi(null))} colors={interiorOld ? undefined : WIPE_GOLD} />
      <WindowHandoff run={handRun} ready={diveReadyRef.current} palette={DOOR_PALETTES[currentPlanet().id] ?? DOOR_PALETTES.jupiter} onCovered={() => (setInside(false), setOshi(null))} onDone={() => (pullCrown.current = null)} />
      <DoorDive run={diveRun} dir={diveDir.current} ready={diveReadyRef.current} focus={() => view.current?.diveAt?.() ?? diveFocus.current} palette={DOOR_PALETTES[currentPlanet().id] ?? DOOR_PALETTES.jupiter} onCovered={() => (view.current?.endDive?.(), setInside(wantInside.current), !wantInside.current && setOshi(null))} />
      {(seated || diving) && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 6, opacity: diving && !diving.revealed ? 0 : 1, pointerEvents: diving && !diving.revealed ? 'none' : undefined }} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          <Showtime
            sorting={geki.sorting}
            homeStage={homeStage}
            trees={st.trees}
            pushed={pushed.map((p) => p.categoryId)}
            dachi={st.friends.filter((f) => f.host === 0).map((f) => ({ id: `f${f.id}`, name: friendNameOf(f.who), seed: workNo(f.id, f.who) }))}
            treeFlyers={st.friends.filter((f) => f.host !== 0).map((f, i) => ({ id: `f${f.id}`, name: flyerName(i), seed: workNo(f.id, f.who), category: CATEGORIES[st.trees.find((t) => t.uid === f.host)?.cat ?? 0]?.id ?? '' }))}
            // (the sofa in someone's plaza plays the HOST's works, owner 12/20; lib/planet/hostShow.ts)
            source={seatAt?.source ?? (guest ? hostShowSource(guest) : undefined)}
            seat={seatAt ? { x: seatAt.spot.x, z: seatAt.spot.z, yaw: seatAt.spot.yaw, treeUid: seatAt.spot.uid } : undefined}
            onExit={() => {
              // stand up where you sat: in front of the sofa, or in front of the tree seat
              const sp = seatAt?.spot ?? SOFA_SPOT;
              Object.assign(st, { x: sp.x + Math.sin(sp.yaw) * (seatAt ? 2.6 : 3.4), z: sp.z + Math.cos(sp.yaw) * (seatAt ? 2.6 : 3.4), vx: 0, vz: 0, face: 0 });
              if (diving) onDiveExit();
              else sit(false);
              geki.sortingOver();
            }}
            dive={diving?.pose}
            revealed={!diving || diving.revealed}
            onReady={onDiveReady}
            onLeaving={() => setStrokes((k) => ({ run: k.run + 1, phase: 'in' }))}
            onVisit={(key) => { const fx = tapMini(plazaIdOfKey(key), 'gone'); if (fx.note) flash(fx.note); }}
          />
        </div>
      )}
      {diveMode === 'dive' && q.get('divestrokes') !== '0' && <DiveStrokes run={strokes.run} phase={strokes.phase} palette={DIVE_PALETTES[currentPlanet().id] ?? DIVE_PALETTES.jupiter} slow={diveSlow} />}
      <InkWipe run={seatWipe} onCovered={() => (setSeated(wantSeat.current), !wantSeat.current && setSeatAt(null))} colors={WIPE_LILAC} />
      {/* flying to someone's plaza and back: the Van Gogh wipe holds until the new plaza has drawn its first frames (max 2.6 s) */}
      <InkWipe run={visitWipe} onCovered={onVisitCovered} ready={() => sceneReady('meadow', coverFrom.current)} colors={WIPE_VISIT} />
      {banner && bannerOn && (
        <div key={banner.k} data-testid="plaza-banner" style={{ ...token, position: 'absolute', top: `calc(max(12px, env(safe-area-inset-top)) + ${60 * uiK}px)`, left: '50%', transform: 'translateX(-50%)', fontSize: 14 * uiK, padding: `${8 * uiK}px ${16 * uiK}px`, whiteSpace: 'nowrap', pointerEvents: 'none', fontFamily: titleFamily(planetTheme()), fontWeight: titleWeight(planetTheme()), animation: 'pz-in 3.2s ease both' }}>
          <style>{'@keyframes pz-in{0%{opacity:0;transform:translate(-50%,-6px)}12%{opacity:1;transform:translate(-50%,0)}82%{opacity:1}100%{opacity:0}}@media (prefers-reduced-motion: reduce){[data-testid=plaza-banner]{animation:none!important}}'}</style>
          {banner.text}
        </div>
      )}
      {seatEmpty && !seated && (
        <div data-testid="seat-empty" onPointerDown={(e) => e.stopPropagation()} style={{ ...token, position: 'absolute', left: '50%', top: '38%', transform: 'translate(-50%,-50%)', borderRadius: 20, padding: '10px 16px', background: '#fffaf0', whiteSpace: 'normal', maxWidth: 'calc(100% - 48px)' }}>
          <PaintedEmpty text={seatEmpty} />
        </div>
      )}
      {toast && <div style={{ ...token, position: 'absolute', top: '42%', left: '50%', transform: 'translateX(-50%)', fontSize: 13, whiteSpace: 'nowrap' }}>{toast}</div>}
    </div>
  );
}
