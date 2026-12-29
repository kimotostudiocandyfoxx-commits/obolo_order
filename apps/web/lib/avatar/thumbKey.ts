// The cache key of a 2D avatar thumbnail: the WHOLE spec (animal, colour, look, robe, kazari) + the framing + the size + the rig pose version. Pure (tested in thumbKey.test.ts).
import { snapKey } from '@/lib/chat3d/snapshotCache';
import type { AvatarSpec } from './spec';

export type ThumbFraming = 'full' | 'bust' | 'head';
export const thumbKey = (s: Pick<AvatarSpec, 'animal' | 'colour' | 'look' | 'robe' | 'kazari'>, px: number, framing: ThumbFraming = 'full', pose?: string): string =>
  snapKey({ kind: s.animal, color: s.colour, look: s.look, robe: s.robe ?? null, kazari: s.kazari ? `${s.kazari.item}.${s.kazari.colour}` : null, expr: 'none', preset: framing, px }, pose);
