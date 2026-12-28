import { Suspense } from 'react';
import { TempleStartLab } from './Lab';

/**
 * /lab/templestart: the start flow (gate in first person -> MONBAN's reception -> hall -> fitting room -> overhead walk to the rocket -> launch) on MOCK adapters (nothing leaves the page). Not linked from the app.
 * Design: design/spec/moon-core/TEMPLE-START.md.
 *   ?step=gate|reception|path|hall|fitting|exit|rocket|launch   start at a step (QA); the saved progress is used otherwise (?fresh=1 forgets it)
 *   ?fail=reception|avatar   the first save of that kind fails (error / retry)     ?delay=350 (mock net, ms)     ?reduced=1 (no motion: cuts)     ?nowebgl=1 (the 「この たんまつ では うごかないよ」 notice; there is no 2D flow)
 *   ?persist=0 (do not keep the progress)   ?dpr=2   ?outline=0   ?monban=prim
 */
export default function Page() {
  return <Suspense fallback={null}><TempleStartLab /></Suspense>;
}
