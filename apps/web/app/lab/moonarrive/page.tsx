import { preload } from 'react-dom';
import { Moon3DPlaza } from '@/components/moon3d/Moon3DPlaza';

/**
 * /lab/moonarrive: the Moon ARRIVAL (lib/moon3d/arrival.ts) standalone, as when the Earth Temple's rocket lands: the rocket comes down, the back door opens, the animal walks out, the door closes, the plaza's
 * controls come. ?animal= ?colour= ?look= ?robe= (default dog / sakura) ?arrival=0 (off) ?reduced via the OS setting; every other query is the plaza's (see /lab/moon3d).
 * The same models are asked for in the HTML head as /lab/moon3d does.
 */
const FIRST: string[] = ['/lab/moon/sofa_b.glb', '/lab/moon/cloudring.glb', '/lab/moon/summon_shell.glb']; // the plaza is not built until these are in
const THEN: string[] = ['/lab/moon/friend_body_stand.glb', '/lab/planet-mini/heads/p2.glb', '/lab/moon/rocket_door.glb']; // the rocket is added to the plaza when it has loaded (it no longer holds the first frame): ?rocket=0 skips it // the hero's body and head: needed right after, but they must not slow the ones above on a slow line

export default async function MoonArrivePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  // only for the default look: ?sofa=a / ?sofa=placeholder / ?hero=... / ?member=... ask for other files
  if (!q.sofa && !q.hero && !q.member && !q.summon) {
    for (const href of FIRST) preload(href, { as: 'fetch', crossOrigin: 'anonymous' });
    for (const href of THEN) if (href !== '/lab/moon/rocket_door.glb' || q.rocket !== '0') preload(href, { as: 'fetch', crossOrigin: 'anonymous', fetchPriority: 'low' });
  }
  return <Moon3DPlaza />;
}
