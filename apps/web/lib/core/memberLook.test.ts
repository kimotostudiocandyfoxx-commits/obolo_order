import { describe, expect, it } from 'vitest';
import { memberLookOf, myLookOf, pendingLook } from './memberLook';
import { MEMBER_COLOR_IDS, memberColorOf } from '@/lib/planet/memberColor';
import { KIT_CHIBI, KIT_MEMBERS, realStandInChibi, realStandInKit, setStandInPool, standInChibiOf, standInKitOf, whoOf } from '@/lib/moon3d/friendSource';
import { standInFor } from '@/lib/profile/look';
import { STAND_IN_FIGURE } from '@/components/profile/theme';
import { IDENTITY_GRADE } from '@/lib/moon3d/demoFriends';

const ready = { state: 'ready', version: 1, urls: { m: '/h/m.glb', s: '/h/s.glb' }, fit: { s: 1, dy: 0, dx: 0, yaw: 0 }, colours: { skin: '#aa8866', hair: '#221100' } };
const face = { memberColor: 'sky', robeStyle: 'full', avatar: { kind: 'face', id: null }, earsId: 'wolf', glassesId: 'round', glassesWear: 'eyes', figureUrl: 'http://m/fig.webp' };

describe('memberLookOf: one look for a member on every screen', () => {
  it('nothing known yet = pending: no colour, never a default to draw', () => {
    const l = memberLookOf('u1', null);
    expect(l.known).toBe(false); expect(l.mc).toBeNull(); expect(l.key).toBe('pending'); expect(l.figureUrl).toBeNull();
    expect(pendingLook('u1').known).toBe(false);
  });
  it('the saved colour + robe style are the look (never the art\'s own red); a legacy row with no colour gets the id\'s deterministic colour, the same each time', () => {
    const a = memberLookOf('u1', { memberColor: 'sakura', robeStyle: 'whitish' });
    expect(a.mc).toEqual({ color: 'sakura', style: 'whitish' }); expect(a.known).toBe(true);
    const b = memberLookOf('u2', { memberColor: null, robeStyle: null });
    expect(b.mc?.color).toBe(memberColorOf('u2')); expect(MEMBER_COLOR_IDS).toContain(b.mc!.color); expect(b.mc?.style).toBe('whitish');
    expect(memberLookOf('u2', {}).key).toBe(b.key);
    expect(memberLookOf('u3', { memberColor: 'not-a-colour' }).mc?.color).toBe(memberColorOf('u3'));
  });
  it('no generated figure and no 3D head = the paired stand-in in the member colour; ears / sunglasses of a face avatar are an overlay, an animal avatar has none', () => {
    const l = memberLookOf('u1', { ...face, figureUrl: null });
    expect(l.tier).toBe('standin'); expect(l.figureUrl).toBeNull(); expect(l.head).toBeNull();
    expect(l.acc).toMatchObject({ ears: 'wolf', glasses: 'round' }); expect(l.chibi).toBe(standInFor('u1'));
    expect(memberLookOf('u1', { memberColor: 'sakura', avatar: { kind: 'animal', id: 'fox' }, earsId: 'wolf' }).acc).toBeNull();
  });
  it('a 2D figure WITHOUT a 3D head is not drawn in the scene (the plaza could not draw it: the hand-over would flip); the profile-level figure is still reported', () => {
    const l = memberLookOf('u1', face);
    expect(l.tier).toBe('standin'); expect(l.figureUrl).toBeNull(); expect(l.profileFigureUrl).toBe('http://m/fig.webp'); expect(l.acc).not.toBeNull();
  });
  it('a ready 3D head + the figure = the same face in the plaza and the chat: figure drawn, ears / glasses painted in (no overlay)', () => {
    const l = memberLookOf('u1', { ...face, head3d: ready });
    expect(l.tier).toBe('head3d'); expect(l.figureUrl).toBe('http://m/fig.webp'); expect(l.acc).toBeNull(); expect(l.head?.m).toBe('/h/m.glb'); expect(l.head?.mc).toEqual({ color: 'sky', style: 'full' });
    expect(memberLookOf('u1', { ...face, head3d: { state: 'running' } }).tier).toBe('standin');
  });
  it('the plaza (ring item) and the chat (the same ring item) resolve to the same key; my own is the same function', () => {
    const ring = { userId: 'f1', ...face, head3d: ready };
    expect(memberLookOf('f1', ring).key).toBe(memberLookOf('f1', { ...ring }).key);
    expect(myLookOf('me', face).key).toBe(memberLookOf('me', face, true).key);
    expect(memberLookOf('f1', face).key.startsWith('sky|full|wolf|round|standin')).toBe(true);
  });
  it('one rule: a member\'s stand-in is the same chibi for themselves and for a friend (the paired pool one), never the lab e05', () => {
    for (const id of ['me', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) {
      expect(myLookOf(id, { memberColor: 'coral' }).chibi).toBe(memberLookOf(id, { memberColor: 'coral' }).chibi);
      expect(myLookOf(id, { memberColor: 'coral' }).key).toBe(memberLookOf(id, { memberColor: 'coral' }).key);
      expect(memberLookOf(id, { memberColor: 'coral' }).chibi).not.toBe(STAND_IN_FIGURE);
    }
  });
});

describe('the paired stand-in: the plaza\'s 3D kit head and the chat\'s chibi are the same person', () => {
  it('the real-member pool only holds good / rough pairs (no p1 / p7 BAD pairs, not the player\'s own e05)', () => {
    for (let i = 0; i < 300; i++) {
      const id = `user-${i}`, k = realStandInKit(id);
      expect(IDENTITY_GRADE[KIT_MEMBERS[k]].grade).not.toBe('bad');
      expect(realStandInChibi(id)).toBe(KIT_CHIBI[KIT_MEMBERS[k]]); expect(realStandInChibi(id)).not.toBe(STAND_IN_FIGURE);
      expect(standInFor(id)).toBe(realStandInChibi(id));
    }
  });
  it("a default animal profile is tier 'animal3d' with ONE AvatarSpec (animal x colour x look [+ robe]); the key and the spec agree on every screen; legacy avatars have no spec and keep their tier", () => {
    const p = { memberColor: 'mint', avatar: { kind: 'animal', id: 'dog' }, avatarLook: 'soft', robePattern: 'ombre' };
    const l = memberLookOf('u9', p);
    expect(l.tier).toBe('animal3d'); expect(l.spec).toEqual({ v: 1, kind: 'animal', animal: 'dog', colour: 'mint', look: 'soft', robe: 'ombre' });
    expect(l.key).toBe('mint|whitish|animal|v1|dog|mint|soft|ombre|-'); expect(myLookOf('u9', p).key).toBe(l.key); expect(l.figureUrl).toBe('dp:dog:mint:soft'); // the old painted token is the legacy fallback
    expect(memberLookOf('u9', { ...p, avatarLook: 'bold' }).key).not.toBe(l.key); expect(memberLookOf('u9', { ...p, robePattern: null }).key).not.toBe(l.key);
    expect(memberLookOf('u9', { memberColor: 'mint', avatar: { kind: 'animal', id: 'dog' } }).spec).toMatchObject({ look: 'normal' }); // no look = ふつう
    expect(memberLookOf('u9', { memberColor: 'mint', avatar: { kind: 'animal', id: 'dog' } }).spec?.robe).toBeUndefined();
    expect(memberLookOf('u1', face).spec).toBeNull(); expect(memberLookOf('u1', { memberColor: 'sakura', avatar: { kind: 'mask', id: 'oni' } }).tier).toBe('standin'); expect(pendingLook('u1').spec).toBeNull();
  });
  it('while the plaza runs the 3D head index and the chat chibi come from the same pick; off, the demo mapping is untouched', () => {
    const id = 'f-demo-7';
    expect(standInKitOf(id)).toBe(whoOf(id)); expect(standInChibiOf(id)).toBe(KIT_CHIBI[KIT_MEMBERS[whoOf(id)]]);
    setStandInPool(true);
    try { for (let i = 0; i < 100; i++) { const u = `x${i}`; expect(standInKitOf(u)).toBe(realStandInKit(u)); expect(standInChibiOf(u)).toBe(standInFor(u)); } } finally { setStandInPool(false); }
    expect(standInKitOf(id)).toBe(whoOf(id));
  });
});
