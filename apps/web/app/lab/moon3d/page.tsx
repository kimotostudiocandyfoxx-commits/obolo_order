import { preload } from 'react-dom';
import { Moon3DPlaza } from '@/components/moon3d/Moon3DPlaza';

/**
 * /lab/moon3d: My Moon as a 3D plaza (first version, dummy data, not wired to the core).
 * Queries: ?light=1|0  ?sofa=placeholder  ?dome=1  ?nav=0  ?move=walk|float  ?avatar=standin  ?debug=1
 *
 * The models the plaza needs before it can show anything are asked for in the page's HTML head (perf audit 2026-12-22): they download while the scripts download and run.
 * as=fetch + crossOrigin matches how three's loaders ask for them (same file, same mode), so each is fetched once.
 */
const FIRST: string[] = ['/lab/moon/sofa_b.glb', '/lab/moon/cloudring.glb', '/lab/moon/summon_shell.glb', '/lab/moon/friend_body_stand.glb', '/lab/planet-mini/heads/p2.glb'];

export default async function Moon3DPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  // only for the default look: ?sofa=a / ?sofa=placeholder / ?hero=... / ?member=... ask for other files
  if (!q.sofa && !q.hero && !q.member && !q.summon) for (const href of FIRST) preload(href, { as: 'fetch', crossOrigin: 'anonymous' });
  return <Moon3DPlaza />;
}
