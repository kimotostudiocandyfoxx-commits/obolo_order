import { preload } from 'react-dom';
import { Moon3DPlaza } from '@/components/moon3d/Moon3DPlaza';
import { FurnLabControls } from './FurnLabControls';

/**
 * /lab/moonfurniture: the Moon's default FURNITURE and the "とばす" launch (design/spec/moon-core/FURNITURE-LAUNCH.md). The same plaza as /lab/moon3d with demo works in the pickers (?furndemo=1 is the default here)
 * and a small control strip (lab only): the piece states (?furnstate=real|all|none), a forced core failure (?postfail=NETWORK|ALREADY_POSTED|PLAZA_FULL), reduced motion (?reduced=1).
 * Use it at iPhone portrait 390x844: the 8 pieces round the sofa, a tap on the Jupiter / Mercury piece opens its picker, a tap on a sleeping piece shows its quiet line, a pick walks the hero over and flies the work away.
 */
const FIRST: string[] = ['/lab/moon/sofa_b.glb', '/lab/moon/cloudring.glb', '/lab/moon/summon_shell.glb'];
export default async function MoonFurniturePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  for (const href of FIRST) preload(href, { as: 'fetch', crossOrigin: 'anonymous' });
  return (
    <>
      <Moon3DPlaza defaults={{ furndemo: '1' }} />
      <FurnLabControls postfail={typeof q.postfail === 'string' ? q.postfail : null} />
    </>
  );
}
