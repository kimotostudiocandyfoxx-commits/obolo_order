'use client';
// SATURN EXPLORE: the host that runs the flow (lib/saturnplay/explore/flow.ts, a pure reducer) and mounts ONE 3D scene at a time:
//   HOME (My Saturn + cliff + 3 ramps) -> TAKEOFF -> SKY (SaturnSky) -> DESCEND -> COURSE (CourseScene) -> そらへ -> SKY ... -> ホーム -> LAND_HOME (My Saturn, landing cutscene) -> HOME.
// The previous canvas is unmounted (its effect cleanup disposes the renderer and the context) before the next one mounts: the iOS WebGL context limit. Used by the lab (?explore=1&flow=1, fake feed) and by SaturnReal behind the `saturnExplore` area.
import { useEffect, useReducer, useRef } from 'react';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import type { GenreId } from '@/lib/saturnplay/config';
import type { SaturnSource } from '@/lib/saturnplay/types';
import { initialExplore, reduceExplore, sceneOf, type ExploreEvent, type ExploreMode } from '@/lib/saturnplay/explore/flow';
import { FAKE_HOST_STAGE } from '@/lib/saturnplay/fakeFeed';
import { SaturnPlay } from './SaturnPlay';
import { SaturnSky } from './SaturnSky';
import { CourseScene } from './CourseScene';

export type ExploreHostProps = { source: SaturnSource; avatar: { animal: ProfileAnimalId; colour: MemberColorId; look?: LookId | null }; manual?: boolean; reducedMotion?: boolean; noRider?: boolean; maxDpr?: number; mood?: 'day' | 'evening'; onExit?: () => void; /** QA: start in this mode (lab) */ startMode?: 'HOME' | 'SKY' };
export default function ExploreHost(p: ExploreHostProps) {
  const [s, send] = useReducer(reduceExplore, undefined, () => { const i = initialExplore(); return p.startMode === 'SKY' ? reduceExplore(reduceExplore(i, { t: 'leaveHome' }), { t: 'takeoffDone' }) : i; });
  const trace = useRef<ExploreMode[]>([]); useEffect(() => { trace.current.push(s.mode); (window as unknown as { __exploreMode?: () => unknown }).__exploreMode = () => ({ mode: s.mode, course: s.course, skyAt: s.skyAt, trace: trace.current }); }, [s.mode, s.course, s.skyAt]);
  const d = (e: ExploreEvent) => send(e); const scene = sceneOf(s.mode); const common = { source: p.source, avatar: p.avatar, manual: p.manual, reducedMotion: p.reducedMotion, noRider: p.noRider, maxDpr: p.maxDpr };
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      {scene === 'home' && <SaturnPlay key="home" {...common} mood={p.mood} explore exploreLanding={s.mode === 'LAND_HOME' ? 'centre' : undefined} onExit={p.onExit} onTakeoffDone={() => { d({ t: 'leaveHome' }); d({ t: 'takeoffDone' }); }} onLanded={() => d({ t: 'landDone' })} />}
      {scene === 'sky' && <SaturnSky key={`sky-${s.skyAt ?? 'start'}`} {...common} startAt={s.skyAt} onBack={() => d({ t: 'back' })} onHome={() => d({ t: 'home' })} onDescend={(c) => { d({ t: 'descend', course: c }); d({ t: 'descendDone' }); }} />}
      {scene === 'course' && s.course && <CourseScene key={`course-${s.course.id}`} {...common} genre={s.course.genre as GenreId | undefined} variant={s.course.variant} host={s.course.host} hallStage={s.course.stage ?? (p.source.mode === 'fake' && s.course.kind === 'host' ? FAKE_HOST_STAGE : 0)} courseId={s.course.id} onLeave={(to) => d({ t: to === 'home' ? 'home' : 'leaveCourse' })} />}
    </div>
  );
}
