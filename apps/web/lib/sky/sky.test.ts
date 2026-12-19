import { describe, expect, it } from 'vitest';
import { HOME_ISLAND, ISLANDS, bearingDeg, compassWord } from './islands';
import { CENTRE, FRESH_H, assignPosts, freshOnly, matchScore, mockIslandPosts, treeOf, type Post } from './posts';
import { inRing, pickerSlots, ringKey, swapAt, takeHome, type RingTree } from './ring';
import { flowNext, skyEnabled, startFlow, type Flow } from './flow';
import { DESCEND_S, fieldFor, flyTo, islandUnder, startDescend, startSky, stepSky } from './sky';
import { buildIslandScene, islandTrees, sleepy } from './island';
import { CATEGORY_BY_ID } from '../trip3d/categoryTrees';
import { RING } from '../meadow/world';

describe('sky layout', () => {
  it('has the four phase-1 islands, each a category with 8 named sub trees', () => {
    expect(ISLANDS.map((i) => i.id)).toEqual(['ramen', 'kpop', 'game', 'cat']);
    for (const i of ISLANDS) {
      expect(CATEGORY_BY_ID.has(i.id)).toBe(true);
      expect(i.subs).toHaveLength(8);
      expect(new Set(i.subs.map((s) => s.id)).size).toBe(8);
      for (const s of i.subs) expect([...s.word].length).toBeLessThanOrEqual(6);
    }
    expect(ISLANDS[0].subs.map((s) => s.word)).toEqual(['とんこつ', '家系', 'つけ麺', '味噌', '二郎系', '激辛', '屋台', 'お取り寄せ']);
  });
  it('names compass bearings (north up, east right)', () => {
    expect(compassWord(bearingDeg(0, 0, 0, -10))).toBe('北');
    expect(compassWord(bearingDeg(0, 0, 10, 0))).toBe('東');
    expect(compassWord(bearingDeg(0, 0, 0, 10))).toBe('南');
    expect(compassWord(bearingDeg(0, 0, -10, -10))).toBe('北西');
  });
  it('finds the island under a point (home and field instances)', () => {
    const f = fieldFor(1);
    const i = f.near(0, 0, 1500)[0];
    expect(islandUnder(i.x, i.z, 1)).toBe(i.id);
    expect(islandUnder(0, 0, 1)).toBe('home');
  });
});

const P = (id: string, tags: string[], title = 'かぜの音', h = 1): Post => ({ id, tags, title, src: '', createdAt: 1e12 - h * 3.6e6, who: 0, name: 'ミオ' });
describe('post -> tree assignment', () => {
  const ramen = ISLANDS[0];
  it('matches tags (3) before title words (1), normalising width and case', () => {
    expect(matchScore(P('a', ['家系']), ramen.subs[1])).toBe(3);
    expect(matchScore(P('a', [], '家系ラーメンの夜'), ramen.subs[1])).toBeGreaterThanOrEqual(1);
    expect(treeOf(P('a', ['ｍｖ']), ISLANDS[1])).toBe('mv');
  });
  it('sends a post to its best tree, a tag beating a title word', () => {
    expect(treeOf(P('a', ['激辛'], '味噌の夜'), ramen)).toBe('gekikara');
    expect(treeOf(P('a', [], '博多の夜'), ramen)).toBe('tonkotsu');
  });
  it('gathers posts that match no sub-concept at the centre tree', () => {
    expect(treeOf(P('a', ['ラーメン'], 'ゆうやけの街'), ramen)).toBe(CENTRE);
  });
  it('keeps the newest few per tree and gives every tree a list (empty = sleeping)', () => {
    const posts = Array.from({ length: 9 }, (_, i) => P('p' + i, ['味噌'], 'x', i + 1));
    const m = assignPosts(posts, ramen, 6);
    expect(m.get('miso')!.map((p) => p.id)).toEqual(['p0', 'p1', 'p2', 'p3', 'p4', 'p5']);
    expect(m.get('yatai')).toEqual([]);
    expect(m.size).toBe(9);
  });
  it('mock posts: every island has one sleeping tree, others have posts, some go to the centre', () => {
    for (const i of ISLANDS) {
      const m = assignPosts(mockIslandPosts(i, 1e12), i);
      const empty = i.subs.filter((s) => m.get(s.id)!.length === 0).map((s) => s.id);
      expect(empty).toEqual([i.subs[7].id]);
      expect(m.get(CENTRE)!.length).toBeGreaterThan(0);
      for (const [, v] of m) expect(v.length).toBeLessThanOrEqual(8);
    }
  });
});

const T = (categoryId: string, subId?: string): RingTree => ({ categoryId, subId, pushedAt: 1, word: subId });
describe('home ring: take home, swap (final, no undo)', () => {
  const full = ['ramen', 'kpop', 'game', 'cat', 'music', 'anime', 'travel', 'sports'].map((c) => T(c));
  it('adds to a ring with room', () => {
    const r = takeHome([T('ramen')], T('ramen', 'iekei'));
    expect(r.kind).toBe('added');
    if (r.kind === 'added') expect(r.ring.map(ringKey)).toEqual(['ramen/', 'ramen/iekei']);
  });
  it('refuses a duplicate (もう庭にあるよ) and asks for a swap when full', () => {
    expect(takeHome([T('ramen', 'iekei')], T('ramen', 'iekei'))).toEqual({ kind: 'dup', slot: 0 });
    expect(takeHome(full, T('cat', 'kuro')).kind).toBe('full');
    expect(takeHome(full, T('cat')).kind).toBe('dup');
  });
  it('swaps one slot (the old tree goes back to its island), fills an empty slot, never makes a duplicate', () => {
    const s = swapAt(full, 3, T('cat', 'kuro'))!;
    expect(s.removed?.categoryId).toBe('cat');
    expect(s.ring[3].subId).toBe('kuro');
    expect(s.ring).toHaveLength(8);
    expect(full[3].subId).toBeUndefined();
    expect(swapAt([T('ramen')], 5, T('cat'))!.ring.map(ringKey)).toEqual(['ramen/', 'cat/']);
    expect(swapAt(full, 0, T('kpop'))).toBe(null);
    expect(swapAt(full, 8, T('x'))).toBe(null);
  });
  it('shows 8 picker slots with empties', () => {
    expect(pickerSlots([T('a'), T('b')]).map((x) => x?.categoryId ?? null)).toEqual(['a', 'b', null, null, null, null, null, null]);
    expect(inRing(full, { categoryId: 'game' })).toBe(true);
  });
});

describe('flow: home / sky / island', () => {
  it('goes home -> lift -> sky -> descend -> island -> lift -> sky -> descend home -> home', () => {
    let f: Flow = { mode: 'home' };
    f = flowNext(f, { t: 'leaveHome' });
    expect(f).toEqual({ mode: 'lift', from: 'home', to: 'sky' });
    f = flowNext(f, { t: 'liftDone' });
    expect(f).toEqual({ mode: 'sky', at: 'home' });
    f = flowNext(f, { t: 'land', to: 'ramen' });
    expect(f).toEqual({ mode: 'descend', to: 'ramen' });
    f = flowNext(f, { t: 'descendDone' });
    expect(f).toEqual({ mode: 'island', id: 'ramen' });
    f = flowNext(f, { t: 'leaveIsland' });
    expect(f).toEqual({ mode: 'lift', from: 'ramen', to: 'sky' });
    f = flowNext(f, { t: 'liftDone' });
    expect(f).toEqual({ mode: 'sky', at: 'ramen' });
    f = flowNext(flowNext(f, { t: 'land', to: 'home' }), { t: 'descendDone' });
    expect(f).toEqual({ mode: 'home' });
  });
  it('the home token on an island lifts straight home; unknown landings and stray events change nothing', () => {
    const f = flowNext({ mode: 'island', id: 'cat' }, { t: 'home' });
    expect(f).toEqual({ mode: 'lift', from: 'cat', to: 'home' });
    expect(flowNext(f, { t: 'liftDone' })).toEqual({ mode: 'home' });
    expect(flowNext({ mode: 'sky', at: 'home' }, { t: 'land', to: 'nowhere' })).toEqual({ mode: 'sky', at: 'home' });
    expect(flowNext({ mode: 'home' }, { t: 'liftDone' })).toEqual({ mode: 'home' });
    expect(flowNext({ mode: 'descend', to: 'cat' }, { t: 'home' })).toEqual({ mode: 'descend', to: 'cat' });
  });
  it('reads the lab flags', () => {
    expect(startFlow('?start=sky')).toEqual({ mode: 'sky', at: 'home' });
    expect(startFlow('?start=game')).toEqual({ mode: 'island', id: 'game' });
    expect(startFlow('?world=meadow')).toEqual({ mode: 'home' });
    expect(skyEnabled('?sky=off')).toBe(false);
    expect(skyEnabled('')).toBe(true);
  });
});

describe('sky flight', () => {
  const still = { hold: false, dx: 0, dz: 0, amt: 0 };
  it('flies toward the finger at the cruise speed, with the meadow feel (up to speed in about half a second), facing it', () => {
    const st = startSky('home', 0, { speed: 84 });
    const z0 = st.z;
    for (let i = 0; i < 30; i++) stepSky(st, { hold: true, dx: 0, dz: -1, amt: 1 }, 1 / 60);
    expect(-st.vz).toBeGreaterThan(84 * 0.9);
    for (let i = 0; i < 90; i++) stepSky(st, { hold: true, dx: 0, dz: -1, amt: 1 }, 1 / 60);
    expect(z0 - st.z).toBeGreaterThan(84 * 1.6);
    expect(Math.abs(st.face)).toBeLessThan(0.05);
  });
  it('flies to a tapped island by autopilot and lands there when asked', () => {
    const st = startSky('home', 0, { speed: 84 });
    const target = fieldFor(1).near(0, 0, 1200)[0];
    flyTo(st, target.id, true);
    let landed = false;
    for (let i = 0; i < 60 * 30 && !landed; i++) landed = stepSky(st, still, 1 / 60) === 'landed';
    expect(landed).toBe(true);
    expect(Math.hypot(st.x - target.x, st.z - target.z)).toBeLessThan(6);
  });
  it('a finger takes over from the autopilot; the descent takes DESCEND_S', () => {
    const st = startSky('home');
    flyTo(st, 'cat');
    stepSky(st, { hold: true, dx: 1, dz: 0, amt: 1 }, 1 / 60);
    expect(st.auto).toBe(null);
    startDescend(st, 'home');
    let n = 0;
    while (stepSky(st, still, 1 / 60) !== 'landed') n++;
    expect((n + 1) / 60).toBeCloseTo(DESCEND_S, 1);
  });
  it('rising from an island puts you just past it (in view ahead, not offering to land again)', () => {
    const ids = ['home', ...fieldFor(1).near(0, 0, 1500).slice(0, 3).map((i) => i.id)];
    for (const at of ids) {
      const st = startSky(at, 120);
      stepSky(st, still, 1 / 60);
      expect(st.over).toBe(null);
    }
  });
  it('leaving home by the rim: you appear above that rim point, facing outward (any direction)', () => {
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 3]) {
      const st = startSky('home', 0, { dir: a });
      expect(Math.atan2(st.z, st.x)).toBeCloseTo(a, 5);
      expect(Math.hypot(st.x, st.z)).toBeGreaterThan(HOME_ISLAND.r);
      const fx = Math.sin(st.face), fz = -Math.cos(st.face);
      expect(fx * Math.cos(a) + fz * Math.sin(a)).toBeCloseTo(1, 5);
    }
  });
  it('the sky has no edge: flying far keeps finding islands', () => {
    const st = startSky('home', 0, { speed: 84 });
    for (let i = 0; i < 60 * 120; i++) stepSky(st, { hold: true, dx: 1, dz: 0, amt: 1 }, 1 / 60);
    expect(st.x).toBeGreaterThan(9000);
    expect(fieldFor(1).near(st.x, st.z, 700).length).toBeGreaterThan(2);
  });
});

describe('island scene', () => {
  it('uses the home template: big tree in the middle, the 8 subs on the ring with their words', () => {
    const sc = buildIslandScene(ISLANDS[0], { now: 1e12 });
    const t = sc.st.trees;
    expect(t[0]).toMatchObject({ x: 0, z: 0, kind: 'home', word: 'ラーメン' });
    expect(t.slice(1).map((x) => x.word)).toEqual(ISLANDS[0].subs.map((s) => s.word));
    for (const x of t.slice(1)) expect(Math.hypot(x.x, x.z)).toBeCloseTo(RING.r, 5);
  });
  it('gives each post one butterfly round its own tree; a sleeping tree has none and a pale crown', () => {
    const sc = buildIslandScene(ISLANDS[1], { now: 1e12 });
    expect(sc.posts.size).toBe(sc.st.friends.length);
    for (const f of sc.st.friends) {
      const tr = sc.st.trees.find((t) => t.uid === f.host)!;
      expect(Math.hypot(f.ax - tr.x, f.az - tr.z)).toBeLessThan(tr.uid === 0 ? 10.5 : 4.5);
    }
    const sleeping = sc.st.trees.filter((t) => t.sleep);
    expect(sleeping).toHaveLength(1);
    expect(sc.st.friends.some((f) => f.host === sleeping[0].uid)).toBe(false);
    expect(sleeping[0].crown).toBe(sleepy(ISLANDS[1].subs[7].crown));
    expect(sc.subOf(0)).toBe(null);
    expect(sc.subOf(3)?.id).toBe(ISLANDS[1].subs[2].id);
    expect(sc.st.friends.length).toBeLessThanOrEqual(56);
  });
  it('marks a sub tree asleep only when it has no posts', () => {
    const t = islandTrees(ISLANDS[2], new Map([['rpg', 2]]));
    expect(t[1].sleep).toBe(false);
    expect(t[2].sleep).toBe(true);
  });
});

describe('quality pass: rim lift-off, first-run ring, back button', () => {
  it('lifts off anywhere on the home rim only when steering outward', async () => {
    const { pushingOut } = await import('./rim');
    const { edgeAt, CZ } = await import('../meadow/world');
    const a = 0.4, e = edgeAt(Math.cos(a) * 10, CZ + Math.sin(a) * 10) - 2;
    const x = Math.cos(a) * e, z = CZ + Math.sin(a) * e;
    expect(pushingOut(x, z, Math.cos(a), Math.sin(a))).toBe(true);
    expect(pushingOut(x, z, -Math.cos(a), -Math.sin(a))).toBe(false);
    expect(pushingOut(x * 0.3, CZ + (z - CZ) * 0.3, Math.cos(a), Math.sin(a))).toBe(false);
  });
  it('starts the sky ring empty (plant into free slots); ?ringdemo=full seeds the 8 placeholder trees', async () => {
    const { loadRing } = await import('./store');
    expect(loadRing('')).toEqual([]);
    expect(loadRing('?ringdemo=full')).toHaveLength(8);
  });
  it('the back button lifts straight home from the sky or an island', () => {
    expect(flowNext({ mode: 'sky', at: 'cat' }, { t: 'back' })).toEqual({ mode: 'lift', from: 'cat', to: 'home' });
    expect(flowNext({ mode: 'island', id: 'cat' }, { t: 'back' })).toEqual({ mode: 'lift', from: 'cat', to: 'home' });
    expect(flowNext({ mode: 'home' }, { t: 'back' })).toEqual({ mode: 'home' });
  });
});

describe('resume after a reload', () => {
  it('returns to a valid saved place, else home', async () => {
    const { startFlow, validPlace, PLACE_TTL_MS } = await import('./flow');
    const now = 1e12;
    const sky = { mode: 'sky', at: 'ramen', x: -40, z: -100, savedAt: now - 1000 };
    expect(startFlow('', sky, now)).toEqual({ mode: 'sky', at: 'ramen' });
    expect(startFlow('', { mode: 'island', at: 'cat', x: 3, z: 20, savedAt: now }, now)).toEqual({ mode: 'island', id: 'cat' });
    expect(startFlow('?start=home', sky, now)).toEqual({ mode: 'home' });
    expect(startFlow('?start=game', sky, now)).toEqual({ mode: 'island', id: 'game' });
    for (const bad of [null, 'x', { ...sky, at: 'nowhere' }, { ...sky, x: NaN }, { ...sky, x: 1e8 }, { ...sky, savedAt: now - PLACE_TTL_MS - 1 }, { mode: 'island', at: 'home', x: 0, z: 0, savedAt: now }, { ...sky, mode: 'moon' }])
      expect(validPlace(bad, now)).toBe(null);
  });
});

describe('only fresh posts fly outside (owner rulebook: <= 88 h)', () => {
  it('the island mock is all fresh, and the feed filter drops older posts', () => {
    const now = 1e12;
    for (const i of ISLANDS) for (const p of mockIslandPosts(i, now)) expect(now - p.createdAt).toBeLessThanOrEqual(FRESH_H * 3600e3);
    const ps = [{ createdAt: now - 87 * 3600e3 }, { createdAt: now - 89 * 3600e3 }];
    expect(freshOnly(ps, now)).toHaveLength(1);
  });
});
