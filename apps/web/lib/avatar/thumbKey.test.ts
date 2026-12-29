import { describe, expect, it } from 'vitest';
import { SNAP_POSE, snapKey } from '@/lib/chat3d/snapshotCache';
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { MEMBER_COLOR_IDS } from '@/lib/planet/memberColor';
import { LOOK_IDS } from '@/lib/profile/looksOverlay';
import { avatarSpecOf } from './spec';
import { thumbKey } from './thumbKey';

describe('thumbnail cache key', () => {
  const base = avatarSpecOf({ animal: 'cat', colour: 'sky', look: 'normal' })!;
  it('changes with every part of the spec, the size, the framing and the pose', () => {
    const k = thumbKey(base, 96); const others = [
      thumbKey({ ...base, animal: 'dog' }, 96), thumbKey({ ...base, colour: 'mint' }, 96), thumbKey({ ...base, look: 'bold' }, 96), thumbKey({ ...base, robe: 'ombre' }, 96),
      thumbKey({ ...base, kazari: { item: 'bob', colour: 'brown' } }, 96), thumbKey({ ...base, kazari: { item: 'bob', colour: 'black' } }, 96), thumbKey(base, 128), thumbKey(base, 96, 'bust'), thumbKey(base, 96, 'full', 'idle2'),
    ];
    for (const o of others) expect(o).not.toBe(k);
    expect(new Set(others).size).toBe(others.length);
  });
  it('is stable, treats kazari null == absent, and carries the pose version', () => {
    expect(thumbKey(base, 96)).toBe(thumbKey({ ...base, kazari: null }, 96)); expect(thumbKey(base, 96)).toContain(`|${SNAP_POSE}|`);
  });
  it('every animal x colour x look has its own key (no stale picture after a look change)', () => {
    const ks = new Set<string>(); for (const a of PROFILE_ANIMAL_IDS) for (const c of MEMBER_COLOR_IDS) for (const l of LOOK_IDS) ks.add(thumbKey(avatarSpecOf({ animal: a, colour: c, look: l })!, 96));
    expect(ks.size).toBe(8 * 8 * 3);
  });
  it('the old chat key now separates look / robe / kazari too (v4)', () => {
    const i = { kind: 'cat', color: 'sky', expr: 'none', preset: 'bust', px: 64 };
    expect(snapKey(i)).not.toBe(snapKey({ ...i, look: 'soft' })); expect(snapKey(i)).not.toBe(snapKey({ ...i, robe: 'ombre' })); expect(snapKey(i)).not.toBe(snapKey({ ...i, kazari: 'bob.brown' })); expect(snapKey(i)).toMatch(/\|v4$/);
  });
});
