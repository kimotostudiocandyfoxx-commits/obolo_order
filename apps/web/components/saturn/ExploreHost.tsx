'use client';
// SATURN EXPLORE: the host that runs the flow (lib/saturnplay/explore/flow.ts, a pure reducer) and mounts ONE 3D scene at a time:
//   HOME (My Saturn + cliff + 3 ramps) -> TAKEOFF -> SKY (SaturnSky) -> DESCEND -> COURSE (CourseScene) -> そらへ -> SKY ... -> ホーム -> LAND_HOME (My Saturn, landing cutscene on the ramp nearest to where you left the sky) -> HOME.
// `visit` = a friend's user id: HOME -> TAKEOFF (starts at once) -> COURSE of that friend, no sky stop. `savePlace` remembers the sky / the course for 30 min (a reload returns there).
// The previous canvas is unmounted (its effect cleanup disposes the renderer and the context) before the next one mounts: the iOS WebGL context limit. Used by the lab (?explore=1&flow=1, fake feed) and by SaturnReal behind the `saturnExplore` area.
import { useEffect, useReducer, useRef, useState } from 'react';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import type { GenreId } from '@/lib/saturnplay/config';
import type { SaturnSource } from '@/lib/saturnplay/types';
import { FAKE_HOST_STAGE } from '@/lib/saturnplay/fakeFeed';
import { initialExplore, reduceExplore, sceneOf, type ExploreEvent, type ExploreMode, type ExploreState } from '@/lib/saturnplay/explore/flow';
import { loadPlace, placeFromState, restoreState, savePlace } from '@/lib/saturnplay/explore/placeStore';
import { SaturnPlay } from './SaturnPlay';
import { SaturnSky } from './SaturnSky';
import { CourseScene } from './CourseScene';

export type ExploreHostProps = { source: SaturnSource; avatar: { animal: ProfileAnimalId; colour: MemberColorId; look?: LookId | null }; manual?: boolean; reducedMotion?: boolean; noRider?: boolean; maxDpr?: number; mood?: 'day' | 'evening'; onExit?: () => void; /** QA: start in this mode (lab) */ startMode?: 'HOME' | 'SKY'; /** a friend's user id: take off at once and race their course */ visit?: string | null; /** remember the sky / course for a reload (30 min) */ savePlace?: boolean };
const store = () => { try { return typeof sessionStorage === 'undefined' ? null : sessionStorage; } catch { return null; } };
export default function ExploreHost(p: ExploreHostProps) {
  const [s, send] = useReducer(reduceExplore, undefined, (): ExploreState => {
    const i = initialExplore();
    if (p.visit) return reduceExplore(i, { t: 'visit', course: { kind: 'host', host: p.visit, id: 'host:' + p.visit } });
    if (p.startMode === 'SKY') return reduceExplore(reduceExplore(i, { t: 'leaveHome' }), { t: 'takeoffDone' });
    return (p.savePlace ? restoreState(loadPlace(store(), Date.now())) : null) ?? i;
  });
  const [ramp, setRamp] = useState<'left' | 'centre' | 'right'>('centre');
  const trace = useRef<ExploreMode[]>([]);
  useEffect(() => { trace.current.push(s.mode); (window as unknown as { __exploreMode?: () => unknown }).__exploreMode = () => ({ mode: s.mode, course: s.course, skyAt: s.skyAt, ramp, trace: trace.current }); if (p.savePlace) savePlace(store(), placeFromState(s, Date.now())); }, [s, ramp]); // eslint-disable-line react-hooks/exhaustive-deps
  const d = (e: ExploreEvent) => send(e); const scene = sceneOf(s.mode); const common = { source: p.source, avatar: p.avatar, manual: p.manual, reducedMotion: p.reducedMotion, noRider: p.noRider, maxDpr: p.maxDpr };
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      {scene === 'home' && <SaturnPlay key="home" {...common} mood={p.mood} explore exploreLanding={s.mode === 'LAND_HOME' ? ramp : undefined} exploreAuto={s.mode === 'TAKEOFF'} onExit={p.onExit} onTakeoffDone={() => { d({ t: 'leaveHome' }); d({ t: 'takeoffDone' }); }} onLanded={() => d({ t: 'landDone' })} />}
      {scene === 'sky' && <SaturnSky key={`sky-${s.skyAt ?? 'start'}`} {...common} startAt={s.skyAt} onBack={() => { setRamp('centre'); d({ t: 'back' }); }} onHome={(r) => { setRamp(r); d({ t: 'home' }); }} onDescend={(c) => { d({ t: 'descend', course: c }); d({ t: 'descendDone' }); }} />}
      {scene === 'course' && s.course && <CourseScene key={`course-${s.course.id}`} {...common} genre={s.course.genre as GenreId | undefined} variant={s.course.variant} host={s.course.host} hallStage={s.course.stage ?? (p.source.mode === 'fake' && s.course.kind === 'host' ? FAKE_HOST_STAGE : 0)} courseId={s.course.id} onLeave={(to) => d({ t: to === 'home' ? 'home' : 'leaveCourse' })} />}
    </div>
  );
}
