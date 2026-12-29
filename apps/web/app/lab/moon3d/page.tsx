import { preload } from 'react-dom';
import { Moon3DPlaza } from '@/components/moon3d/Moon3DPlaza';
import { BrushArrival } from '@/components/moon3d/BrushArrival';

/**
 * /lab/moon3d: My Moon as a 3D plaza (first version, dummy data, not wired to the core).
 * Queries: ?light=1|0  ?sofa=placeholder  ?dome=1  ?nav=0  ?move=walk|float  ?avatar=standin  ?debug=1
 *
 * The models the plaza needs before it can show anything are asked for in the page's HTML head (perf audit 2026-12-22): they download while the scripts download and run.
 * as=fetch + crossOrigin matches how three's loaders ask for them (same file, same mode), so each is fetched once.
 */
const FIRST: string[] = ['/lab/moon/sofa_b.glb', '/lab/moon/cloudring.glb', '/lab/moon/summon_shell.glb']; // the plaza is not built until these are in
const THEN: string[] = ['/lab/moon/friend_body_stand.glb', '/lab/planet-mini/heads/p2.glb', '/lab/moon/rocket_door.glb']; // the rocket is added to the plaza when it has loaded (it no longer holds the first frame): ?rocket=0 skips it // the hero's body and head: needed right after, but they must not slow the ones above on a slow line

export default async function Moon3DPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  // only for the default look: ?sofa=a / ?sofa=placeholder / ?hero=... / ?member=... ask for other files
  if (!q.sofa && !q.hero && !q.member && !q.summon) {
    for (const href of FIRST) preload(href, { as: 'fetch', crossOrigin: 'anonymous' });
    for (const href of THEN) if (href !== '/lab/moon/rocket_door.glb' || q.rocket !== '0') preload(href, { as: 'fetch', crossOrigin: 'anonymous', fetchPriority: 'low' });
  }
  return <><BrushArrival planet="moon" /><Moon3DPlaza /></>;
}
