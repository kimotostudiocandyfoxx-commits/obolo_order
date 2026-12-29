'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { lightMode } from '@/lib/perf/lightMode';
import { loadCoreHeads, useFigBody } from '@/lib/core/coreHeads';
import { coreMeId, coreSignedIn } from '@/lib/core/chat/coreMoonWorld';
import { KIT_MEMBERS, realStandInKit, setStandInPool } from '@/lib/moon3d/friendSource';
import { DEFAULT_ROBE_STYLE } from '@/lib/memberColor/robeRecolour';
import { memberColorOf } from '@/lib/planet/memberColor';
import { FIG_BODY } from '@/lib/trip3d/moonWalk';
import { areaFor, areaOf, gateIsGen, hallIsGen } from '@/lib/temple/areas';
import { meadowFrom } from '@/lib/temple/gate';
import { memberInvites, featureOff } from '@/lib/core/invites';
import { InviteSheet } from '@/components/enter/InviteSheet';
import { ROUTES } from '@/lib/core/newWorld';
import { CREAM, FONT, INK } from '@/components/moon/art';
import type { StationId } from '@/lib/temple/hall';
import { createTempleWorld, type TempleProj, type TempleTarget, type TempleWorld } from './templeWorld';
import { ManaHistory } from '@/components/profile/ManaHistory';
import { NoteSheet, RulesSheet } from './TempleSheets';
import { ExitButton, STATION_LABEL, TempleFallback, plate } from './TempleUi';
import { MONBAN_LINES, greetedOnce } from '@/lib/temple/monban';
import { floorFrom } from './templeArt';
import { TEMPLE_TOKENS } from './templeTheme';
import { lampFrom } from './hallBuild';
import { createPortal } from 'react-dom';
import { PlanetPicker } from '@/components/planetPicker/PlanetPicker';
import { Warp, type WarpFrom } from '@/components/player/stage';
import { STAGE } from '@/lib/player/stage';
import { PICKER_INK, openPlanets, planetPicture, type PickerPlanet } from '@/lib/planetPicker/config';
import { getBrushCover, releaseBrushCover } from '@/components/moon3d/brushCover';
import { atRocketPace } from '@/lib/moon3d/rocketSpeed';
import { arrivalArm } from '@/lib/moon3d/arrival';

/**
 * /temple: the hall of the Temple on Earth as a 3D place (stage T1). The member walks like on the Moon plaza (hold to steer, tap a thing); the three stations open the 2D sheets:
 *   ともだちを よぶ -> the invite sheet (components/enter/InviteSheet.tsx, only when the core has member links on), マナ -> the mana history screen (components/profile/ManaHistory.tsx, stage 6A-2), しつもん・きまり -> the rules links.
 * MONBAN greets and explains in 3 soft lines (tap him). 「つきへ もどる」 returns to /enter. No WebGL = the calm still with the same buttons.
 * Rocket hook: a tap on the rocket calls `window.__templeRocketHook?.()` and says one soft line; the launch wiring (components/moon3d/rocketPlay.ts) plugs in there later.
 */
const CORE_LOOK_WAIT_MS = 8000;
type Sheet = null | StationId | 'invite-off' | 'invite-net';
const ALL_OPEN = openPlanets('all');
/** the chooser's `here` is the home it opened on: the Temple is on Earth, which is not one of the nine (the ring starts on the Moon, and no planet says 「いま、ここにいるよ」) */
const HERE_EARTH = 'earth' as unknown as PickerPlanet;
declare global { interface Window { __templeRocketHook?: () => void; __temple?: { world: TempleWorld; tap: (t: TempleTarget) => void }; } }

function webglOk(): boolean {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

export function TempleHall() {
  const light = useMemo(() => lightMode(), []);
  const params = useMemo(() => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search), []);
  const coreOn = useMemo(() => coreSignedIn(), []);
  const meId = useMemo(() => (coreOn ? coreMeId() : null), [coreOn]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wref = useRef<TempleWorld | null>(null);
  const [fallback, setFallback] = useState(false);
  const [ready, setReady] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const sheetRef = useRef<Sheet>(null);
  sheetRef.current = sheet;
  const [line, setLine] = useState<number | null>(null);
  const [rocketNote, setRocketNote] = useState(false);
  const labelEls = useRef(new Map<string, HTMLElement>());
  const bubbleEl = useRef<HTMLDivElement>(null);
  const rootEl = useRef<HTMLDivElement>(null);
  // the two areas: the gate front (default) and the hall; the door fades to the other (a new canvas, the heads are loaded once)
  const [areaId, setAreaId] = useState(() => areaOf(params.get('area')).id);
  const [fadeOn, setFadeOn] = useState(false);
  const cameFrom = useRef<string | null>(null);
  const fadeFrom = useRef<string | null>(null);
  const headsRef = useRef<ReturnType<typeof loadCoreHeads> | null>(null);
  const goTo = useCallback((to: string, from: string) => { fadeFrom.current = from; setFadeOn(true); window.setTimeout(() => { cameFrom.current = from; setReady(false); setSheet(null); setLine(null); setAreaId(to); }, 520); }, []);
  const goToRef = useRef(goTo); goToRef.current = goTo;
  const rocketEl = useRef<HTMLDivElement>(null);
  // the launch: 「のる」 shows near the rocket; during the launch the hall's buttons are away; the seam opens the planet chooser (the existing PlanetPicker) under the brush cover
  const btnEl = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [launching, setLaunching] = useState(false);
  const launchingRef = useRef(false);
  const [picker, setPicker] = useState(false);
  const [warp, setWarp] = useState<{ to: PickerPlanet; from: WarpFrom | null } | null>(null);
  const aliveRef = useRef(true);
  useEffect(() => { aliveRef.current = true; return () => { aliveRef.current = false; }; }, []);
  const lineRef = useRef<number | null>(null);
  lineRef.current = line;
  const nearRef = useRef(false); nearRef.current = near;
  const startLaunchRef = useRef<() => void>(() => undefined);
  const rocketNoteRef = useRef(false);
  rocketNoteRef.current = rocketNote;

  const open = useCallback(async (id: StationId) => {
    if (id !== 'invite') { setSheet(id); return; }
    // the invite sheet is offered only while the core has member links on (a 404 = off); the first answer decides
    const r = await memberInvites.list();
    if (r.ok) setSheet('invite'); else setSheet(featureOff(r) ? 'invite-off' : 'invite-net');
  }, []);
  const openRef = useRef(open); openRef.current = open;

  const onTap = useCallback((t: TempleTarget) => {
    if (t.kind === 'station') { setLine(null); wref.current?.gotoStation(t.id); }
    else if (t.kind === 'monban') { setLine((l) => (l === null || l >= MONBAN_LINES.length - 1 ? 0 : l + 1)); }
    else if (t.kind === 'rocket') { try { window.__templeRocketHook?.(); } catch { /* the hook must never break the hall */ } if (nearRef.current) startLaunchRef.current(); else { setRocketNote(true); window.setTimeout(() => setRocketNote(false), 2400); } }
    else setLine(null);
  }, []);
  const onTapRef = useRef(onTap); onTapRef.current = onTap;

  // the labels and bubbles follow their 3D anchors (written straight into the DOM: no React render per frame)
  const onProject = useCallback((list: TempleProj[]) => {
    for (const p of list) {
      if (p.id === 'intro') { const o = Math.max(0, Math.min(1, (p.px - 0.72) / 0.25)); for (const e of labelEls.current.values()) e.style.opacity = String(o); if (rootEl.current) rootEl.current.dataset.templeIntro = o >= 1 ? '0' : '1'; continue; }
      const el = p.id === 'monban' ? bubbleEl.current : p.id === 'rocket' ? rocketEl.current : p.id === 'rocketbtn' ? btnEl.current : labelEls.current.get(p.id);
      if (!el) continue;
      el.style.visibility = p.vis ? 'visible' : 'hidden';
      let x = p.x;
      if (p.id === 'monban') { const bw = (el.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0, vw = window.innerWidth; if (bw) x = Math.max(bw / 2 + 10, Math.min(vw - bw / 2 - 10, x)); } // the bubble stays on screen
      const y = p.id === 'rocket' ? Math.max(90, p.y) : p.id === 'rocketbtn' ? Math.min(window.innerHeight - 64, Math.max(120, p.y)) : p.y;
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, ${p.id === 'rocketbtn' ? '-50%' : '-100%'})`;
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!webglOk() || params.get('nowebgl') === '1') { setFallback(true); return; }
    let gone = false;
    let w: TempleWorld | null = null;
    if (coreOn) setStandInPool(true);
    const gateGen = gateIsGen(window.location.search); // generated gate is the default; ?gate=proc keeps the procedural one
    const area = areaFor(areaId, gateGen);
    const arrive = cameFrom.current ? area.arrive?.[cameFrom.current] : undefined;
    void (headsRef.current ??= loadCoreHeads(coreOn ? CORE_LOOK_WAIT_MS : undefined)).then((heads) => {
      if (gone) return;
      try {
        w = createTempleWorld({
          canvas, area, light, gateGen, meadow: meadowFrom(window.location.search), ...(arrive ? { start: arrive } : {}), intro: !cameFrom.current, onExit: (to) => goToRef.current(to, area.id), dpr: Number(params.get('dpr')) || 1,
          member: params.get('member') ?? (coreOn && meId ? KIT_MEMBERS[realStandInKit(meId)] : 'p2'),
          heroHead: heads.me?.m ?? null,
          heroRobe: heads.me?.mc ?? heads.meLook?.mc ?? (coreOn ? { color: memberColorOf(meId ?? 'me'), style: DEFAULT_ROBE_STYLE } : null),
          ...((useFigBody(params.get('body'), heads) || (coreOn && params.get('body') !== 'moon')) ? { bodyProfile: FIG_BODY } : {}),
          ...(params.get('cam') ? (() => { const [pitch, dist, fov] = (params.get('cam') ?? '').split(',').map(Number); return pitch && dist && fov ? { cam: { pitch, dist, fov } } : {}; })() : {}),
          ...(params.get('bend') ? { bendK: Number(params.get('bend')) } : {}),
          reduced: params.get('reduced') === '1' || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
          floor: floorFrom(params.get('floor')),
          lamp: lampFrom(params.get('lamp')),
          hallGen: hallIsGen(window.location.search),
          outline: params.get('outline') !== '0',
          monbanModel: params.get('monban') !== 'prim',
          monbanVariant: params.get('monban') ?? undefined,
          ...(params.get('monbanh') ? { monbanH: Number(params.get('monbanh')) } : {}),
          blocked: () => sheetRef.current !== null,
          onTap: (t) => onTapRef.current(t),
          onArrive: (id) => { void openRef.current(id); },
          onProject,
          onNear: (n) => setNear(n),
          onLaunchState: (a) => { launchingRef.current = a; setLaunching(a); if (a) { setSheet(null); setLine(null); } },
          // the seam (the Moon's onLaunchComplete): the planet chooser opens under the brush cover, which lifts to show it; ?arrive=0 = no hand-over (the hall uncovers, the glass whole, the rocket back)
          onLaunchComplete: () => { if (params.get('arrive') === '0') return false; setPicker(true); return true; },
        });
      } catch (e) {
        console.warn('temple: the 3D hall could not start; showing the still', e);
        setFallback(true);
        return;
      }
      wref.current = w;
      window.__temple = { world: w, tap: (t) => onTapRef.current(t) };
      setReady(true);
      // look-development / e2e: ?launch=1 starts the launch by itself once everything is in; ?launchat=<s> replays it to that second and holds (a still)
      const ld = params.get('launch'), la = params.get('launchat');
      if ((ld === '1' || la) && areaFor(areaId, gateGen).id === 'hall') {
        const ww = w;
        const iv = window.setInterval(() => {
          if (gone) { window.clearInterval(iv); return; }
          if (!ww.launch.ready() || !ww.stats().heroReady) return;
          window.clearInterval(iv); ww.skipIntro();
          window.setTimeout(() => { if (gone) return; if (la) ww.launch.at(Number(la)); else ww.launch.start(); }, 600);
        }, 300);
      }
    });
    return () => { gone = true; if (launchingRef.current) releaseBrushCover(); w?.dispose(); wref.current = null; if (coreOn) setStandInPool(false); delete window.__temple; };
  }, [light, params, coreOn, meId, onProject, areaId]);
  // the new area is up: lift the fade
  useEffect(() => { if (ready && fadeOn && areaId !== fadeFrom.current) { const t = window.setTimeout(() => setFadeOn(false), 120); return () => window.clearTimeout(t); } }, [ready, fadeOn, areaId]);

  // MONBAN greets once per browser session, a moment after the hall is up
  useEffect(() => {
    if (!ready || fallback || areaId !== 'hall' || params.get('greet') === '0') return;
    if (greetedOnce(window.sessionStorage)) return;
    // after the arrival swoop has settled
    let t = 0;
    const iv = window.setInterval(() => { if (rootEl.current?.dataset.templeIntro === '0') { window.clearInterval(iv); t = window.setTimeout(() => setLine((l) => (l === null ? 0 : l)), 500); } }, 250);
    return () => { window.clearInterval(iv); window.clearTimeout(t); };
  }, [ready, fallback, params, areaId]);

  const startLaunch = useCallback(() => { if (launchingRef.current || sheetRef.current) return; wref.current?.launch.start(); }, []);
  startLaunchRef.current = startLaunch;
  // the chooser is up under the cover: lift the cover (the Moon's arrival does the same)
  useEffect(() => { if (picker) void getBrushCover()?.animate(1, 0, atRocketPace(1700)); }, [picker]);
  // the chooser closed (no planet picked): paint the cover again, put the hall back under it (the glass whole, the rocket on its dais), lift the cover
  const closePicker = useCallback(async () => {
    const b = getBrushCover();
    await b?.animate(0, 1, atRocketPace(1200));
    if (!aliveRef.current) return;
    setPicker(false); wref.current?.launch.restore();
    await b?.animate(1, 0, atRocketPace(1800));
  }, []);
  const goPlanet = useCallback((to: PickerPlanet, rect: DOMRect | null) => {
    if (to === 'moon') { try { arrivalArm(window.sessionStorage, 'earth'); } catch { /* no storage */ } } // the Moon plays its ARRIVAL: the rocket lands, the animal walks out (lib/moon3d/arrival.ts)
    setWarp({ to, from: rect ? { x: rect.left, y: rect.top, w: rect.width, h: rect.height } : null });
    window.setTimeout(() => { if (aliveRef.current) window.location.assign(`/${to}`); }, 650);
  }, []);
  const exit = useCallback(() => { window.location.assign(ROUTES.enter); }, []);
  const close = useCallback(() => setSheet(null), []);

  const bubbleText = line !== null ? MONBAN_LINES[line] : '';
  const bubble = (
    <div ref={bubbleEl} data-temple-bubble-wrap style={{ position: 'fixed', left: 0, top: 0, zIndex: 20, visibility: 'hidden', pointerEvents: 'none', willChange: 'transform' }}>
      {line !== null && (
        <button type="button" data-temple-bubble onClick={() => setLine((l) => (l !== null && l < MONBAN_LINES.length - 1 ? l + 1 : null))}
          style={{ pointerEvents: 'auto', position: 'relative', width: 'min(76vw, 300px)', marginBottom: 10, padding: '10px 14px', border: `2px solid ${INK}77`, borderRadius: 18, background: `${CREAM}f6`, boxShadow: `0 2px 0 ${INK}33`, color: INK, fontFamily: FONT, fontWeight: 700, fontSize: 16, lineHeight: 1.6, textAlign: 'left', cursor: 'pointer' }}>
          {bubbleText}
          <span aria-hidden style={{ position: 'absolute', right: 12, bottom: 4, fontSize: 11, opacity: 0.6 }}>{line < MONBAN_LINES.length - 1 ? '▼' : ''}</span>
        </button>
      )}
    </div>
  );

  const sheets = (
    <>
      {sheet === 'invite' && <InviteSheet onClose={close} t={TEMPLE_TOKENS} />}
      {sheet === 'invite-off' && <NoteSheet title="ともだちを よぶ" text="もうすこし まっててね。じゅんびが できたら ここで よべるよ。" onClose={close} />}
      {sheet === 'invite-net' && <NoteSheet title="ともだちを よぶ" text="つながらないよ。すこし まってから もういちど ためしてね。" onClose={close} />}
      {sheet === 'mana' && <ManaHistory onClose={close} t={TEMPLE_TOKENS} />}
      {sheet === 'rules' && <RulesSheet onClose={close} />}
    </>
  );

  if (fallback) return <TempleFallback onStation={(id) => void open(id)} onExit={exit}>{sheets}</TempleFallback>;
  return (
    <div ref={rootEl} data-temple data-temple-area={areaId} data-temple-ready={ready ? '1' : '0'} data-core={coreOn ? '1' : '0'} style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: '#e9e3f1', touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}>
      <canvas key={areaId} ref={canvasRef} data-temple-canvas style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none' }} />
      {areaId === 'hall' && (['invite', 'mana', 'rules'] as const).map((id) => (
        <div key={id} ref={(el) => { if (el) labelEls.current.set(id, el); else labelEls.current.delete(id); }} style={{ position: 'fixed', left: 0, top: 0, zIndex: 15, visibility: 'hidden', pointerEvents: 'none', willChange: 'transform', display: launching ? 'none' : 'block' }}>
          <button type="button" data-temple-label={id} onClick={() => { setLine(null); wref.current?.gotoStation(id); }} style={{ ...plate(), minHeight: 40, padding: '0 12px', fontSize: 14, pointerEvents: sheet ? 'none' : 'auto' }}>{STATION_LABEL[id]}</button>
        </div>
      ))}
      <div ref={rocketEl} style={{ position: 'fixed', left: 0, top: 0, zIndex: 15, visibility: 'hidden', pointerEvents: 'none' }}>
        {rocketNote && <div data-temple-rocket-note style={{ ...plate(), minHeight: 40, fontSize: 15, fontWeight: 700 }}>ろけっとの ちかくに いってね</div>}
      </div>
      {areaId === 'hall' && !launching && bubble}
      <div ref={btnEl} style={{ position: 'fixed', left: 0, top: 0, zIndex: 16, visibility: 'hidden', pointerEvents: 'none', willChange: 'transform' }}>
        {near && !launching && !sheet && <button type="button" data-temple-launch onClick={startLaunch} style={{ ...plate(true), pointerEvents: 'auto', minWidth: 96 }}>のる</button>}
      </div>
      {!launching && <ExitButton onExit={exit} />}
      <div data-temple-fade aria-hidden style={{ position: 'fixed', inset: 0, zIndex: 40, background: '#f4eefa', opacity: fadeOn ? 1 : 0, transition: 'opacity 0.5s ease', pointerEvents: fadeOn ? 'auto' : 'none' }} />
      {sheets}
      {picker && <Suspense fallback={null}><PlanetPicker here={HERE_EARTH} open={ALL_OPEN} from={null} onGo={goPlanet} onClose={() => void closePicker()} /></Suspense>}
      {warp && typeof document !== 'undefined' && createPortal(<Warp dir="in" ms={650} from={warp.from} picture={planetPicture(warp.to)} glow={PICKER_INK[warp.to]} shape={warp.to === 'moon' ? 'disc' : STAGE[warp.to].shape} anchor={0.5} testId="temple-picker-warp" />, document.body)}
    </div>
  );
}
