import { describe, expect, it } from 'vitest';
import { BUILTIN_POSES, LIVE_MAX, libraryPoses, liveAccentAt, liveClip, liveExpr, liveRigsOf, liveStandView, liveTags, pickLivePose, sampleRigOf, turnDir } from './livePose';

const all = () => true;

describe('ライブ: what a line makes the moving figure do', () => {
  it('everyday lines talk standing; a greeting or a goodbye waves', () => {
    expect(pickLivePose({ text: 'うーん、どうやって作ってるんだろう', mood: 'calm', level: 1, seed: 'a', has: all })).toBeNull();
    expect(pickLivePose({ text: 'やっほー！ひさしぶり', mood: 'joy', level: 1, seed: 'a', has: all })?.id).toBe('wave');
    expect(pickLivePose({ text: 'またね、おやすみ', mood: 'calm', level: 1, seed: 'a', has: all })?.id).toBe('wave');
  });
  it('a big line strikes a level-2 pose that fits; the climax a level-3 one', () => {
    expect(pickLivePose({ text: 'みて、これ新しい曲つくったの！', mood: 'joy', level: 2, seed: 'a', has: all })?.level).toBe(2);
    expect(pickLivePose({ text: 'おめでとう！これは伝説の一曲になる！', mood: 'celebrate', level: 3, seed: 'a', has: all })?.id).toBe('fly');
  });
  it('only poses the rig has; the same line always strikes the same pose', () => {
    expect(pickLivePose({ text: 'おめでとう！', mood: 'celebrate', level: 3, seed: 'a', has: (v) => v !== 'fly' })?.id).not.toBe('fly');
    expect(pickLivePose({ text: 'おめでとう！', mood: 'celebrate', level: 3, seed: 'a', has: () => false })).toBeNull();
    const again = () => pickLivePose({ text: 'あはは', mood: 'laugh', level: 2, seed: 'line-7', has: all })?.id;
    expect(again()).toBe(again());
  });
  it('the pose library joins by itself: its words call a pose by name, and it wins over the built-in ones', () => {
    const more = libraryPoses({
      poses: {
        doya_armscross: { cat: 'doya', mood: ['proud'], tr: ['まかせて', '余裕'], accent: 'bob', views: ['doya_armscross'] },
        kami_open: { cat: 'kami', mood: ['holy'], tr: ['奇跡'], accent: 'float', views: ['kami_open', 'kami_open@q3'] },
        gr_bow: { cat: 'gr', mood: ['greet'], tr: ['よろしく'], views: ['gr_bow'] },
      },
    });
    expect(more.map((p) => [p.id, p.level])).toEqual([['doya_armscross', 2], ['kami_open', 3], ['gr_bow', 1]]);
    expect(pickLivePose({ text: 'まかせて、天才だからね', mood: 'praise', level: 2, seed: 's', has: all, more })?.id).toBe('doya_armscross');
    expect(pickLivePose({ text: 'これは奇跡だ', mood: 'moved', level: 3, seed: 's', has: all, more })?.id).toBe('kami_open');
    // a level-1 line never strikes a ドヤ pose just because a word matched
    expect(pickLivePose({ text: '余裕かな', mood: 'calm', level: 1, seed: 's', has: all, more })).toBeNull();
    expect(more[0].accent).toBe('bob');
    expect(libraryPoses(null)).toEqual([]);
  });
  it('tags, faces, clips, views', () => {
    expect(liveTags('これ見て？', 'joy')).toEqual(expect.arrayContaining(['joy', 'point', 'question']));
    expect(liveExpr('smile')).toBe('smile');
    expect(liveExpr('normal', 'shock')).toBe('surprise');
    expect(liveExpr('normal', 'calm')).toBeUndefined();
    expect(liveClip('talk')).toBe('talk');
    expect(liveClip('idle', 'thinking')).toBe('tilt');
    expect(liveStandView({ back: true, has: all })).toBe('back');
    expect(liveStandView({ back: false, has: (v) => v === 'front' })).toBe('front');
    expect(turnDir('q3', 'wave')).toBe(1);
    expect(turnDir('wave', 'q3')).toBe(-1);
    for (const p of BUILTIN_POSES) expect(p.tags.length).toBeGreaterThan(0);
  });
  it('accents stay small and end near rest', () => {
    for (const a of ['bob', 'float', 'pop', 'sway', 'none'] as const)
      for (const t of [0, 0.1, 0.5, 1, 3]) {
        const k = liveAccentAt(a, t);
        expect(Math.abs(k.lift)).toBeLessThan(0.06);
        expect(Math.abs(k.scale - 1)).toBeLessThan(0.06);
      }
    expect(liveAccentAt('pop', 3).scale).toBeCloseTo(1, 2);
  });
  it('rigs: a member’s own first, samples only with the tester switch, never more than LIVE_MAX', () => {
    const people = [
      { id: 'them', look: { rig: { face: 'm-1', robe: 'teal', ears: 'cat' } } },
      { id: 'x', look: {} },
      { id: 'me', look: null },
    ];
    const live = { them: true, x: true, me: true } as const;
    expect(liveRigsOf(people, live, false)).toEqual({ them: { base: '/rig/member-43', face: 'm-1', robe: 'teal', ears: 'cat' } });
    const s = liveRigsOf(people, live, true);
    expect(Object.keys(s)).toEqual(['them', 'x', 'me']);
    expect(s.x).toEqual({ base: '/rig/member-43', ...sampleRigOf('x') });
    expect(liveRigsOf(people, { x: true }, true).them).toBeUndefined();
    expect(Object.keys(liveRigsOf(people, live, true, (id) => id === 'x'))).toEqual(['them', 'me']);
    const many = Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, look: null }));
    expect(Object.keys(liveRigsOf(many, Object.fromEntries(many.map((m) => [m.id, true as const])), true)).length).toBe(LIVE_MAX);
    expect(liveRigsOf([{ id: 'd', look: { rig: { body: 'member-43d', face: 'f' } } }], { d: true }, false).d.base).toBe('/rig/member-43d');
  });
});
