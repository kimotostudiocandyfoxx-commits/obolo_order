import { describe, expect, it } from 'vitest';
import { CAM_CLEAR, CHAT_SHARE, PATH_HIDE, chatDistFor, circlesOfSolids, detourOffset, heroInFrame, hideSchedule, pathAt, pathDistance, pickChatCamera, type Circle, type Frame } from './chatCam';

const bound = { centre: { x: 0, z: 0 }, r: 14 };
const sofa: Circle[] = [{ x: 0, z: 0, r: 3.2 }];
const d = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('chat camera side', () => {
  it('open ground: the camera takes the hero side, at the requested distance, and the friend turns toward it', () => {
    const p = pickChatCamera({ friend: { x: 8, z: 8 }, hero: { x: 8, z: 14 }, dist: 2.6, circles: sofa, bound });
    expect(p.clear).toBe(true); expect(d(p.cam, { x: 8, z: 8 })).toBeCloseTo(2.6, 6);
    expect(p.dir.z).toBeGreaterThan(0.8); // toward the hero (+z)
    expect(Math.sin(p.yaw)).toBeCloseTo(p.dir.x, 6); expect(Math.cos(p.yaw)).toBeCloseTo(p.dir.z, 6);
  });
  it('never inside an obstacle, never through the sofa, never inside the hero, always inside the plaza (many friend / hero places)', () => {
    for (let fa = 0; fa < 360; fa += 30) for (const fr of [4.2, 6, 9, 12.5]) for (let ha = 0; ha < 360; ha += 90) {
      const friend = { x: Math.sin((fa * Math.PI) / 180) * fr, z: Math.cos((fa * Math.PI) / 180) * fr };
      const hero = { x: Math.sin((ha * Math.PI) / 180) * 9, z: Math.cos((ha * Math.PI) / 180) * 9 };
      if (d(friend, hero) < 1) continue;
      const p = pickChatCamera({ friend, hero, dist: 2.6, circles: sofa, bound });
      expect(p.clear).toBe(true);
      expect(Math.hypot(p.cam.x, p.cam.z) - 3.2).toBeGreaterThanOrEqual(CAM_CLEAR - 1e-9);
      expect(d(p.cam, hero)).toBeGreaterThan(0.3);
      expect(Math.hypot(p.cam.x, p.cam.z)).toBeLessThanOrEqual(bound.r + 1e-9);
    }
  });
  it('a friend next to the sofa on the far side from the hero: the camera does not go through the sofa', () => {
    const friend = { x: 0, z: -4.2 }, hero = { x: 0, z: 10 }; // the sofa is between them
    const p = pickChatCamera({ friend, hero, dist: 2.6, circles: sofa, bound });
    expect(p.clear).toBe(true);
    for (let t = 0.2; t <= 1; t += 0.1) expect(Math.hypot(friend.x + p.dir.x * 2.6 * t, friend.z + p.dir.z * 2.6 * t)).toBeGreaterThan(3.2);
  });
  it('a friend at the plaza edge: the camera comes from the inside, not from outside the plaza', () => {
    const p = pickChatCamera({ friend: { x: 0, z: 13.5 }, hero: { x: 0, z: 18 }, dist: 2.6, circles: sofa, bound });
    expect(Math.hypot(p.cam.x, p.cam.z)).toBeLessThanOrEqual(14 + 1e-9);
    expect(p.dir.z).toBeLessThan(0.5);
  });
  it('a cramped spot shortens the distance instead of failing', () => {
    const tight: Circle[] = [{ x: 0, z: 0, r: 3.2 }, { x: 4, z: 0, r: 1.5 }, { x: -4, z: 0, r: 1.5 }, { x: 0, z: 4.5, r: 1.5 }];
    const p = pickChatCamera({ friend: { x: 0, z: 2.8 + 3.2 - 1.7 }, hero: { x: 0, z: 9 }, dist: 2.6, circles: tight, bound });
    expect(Number.isFinite(p.cam.x)).toBe(true);
    expect(p.dist).toBeLessThanOrEqual(2.6);
  });
  it('the friend is not moved: the pick depends only on where things are (deterministic)', () => {
    const a = pickChatCamera({ friend: { x: 5, z: 5 }, hero: { x: 0, z: 12 }, dist: 2.6, circles: sofa, bound });
    const b = pickChatCamera({ friend: { x: 5, z: 5 }, hero: { x: 0, z: 12 }, dist: 2.6, circles: sofa, bound });
    expect(a).toEqual(b);
  });
  it('capsule solids become circles along their axis in avatar heights', () => {
    const c = circlesOfSolids([{ x: 0, z: 0, yaw: 0, half: 2.9, r: 2.9 }], 1 / 2.9);
    expect(c.length).toBeGreaterThanOrEqual(2); expect(c.every((k) => Math.abs(k.r - 1) < 1e-9)).toBe(true);
    expect(Math.min(...c.map((k) => k.x))).toBeCloseTo(-1, 6); expect(Math.max(...c.map((k) => k.x))).toBeCloseTo(1, 6);
  });
  it('the camera way bulges round an obstacle on the line, and stays straight when the line is clear', () => {
    const a = { x: 0, z: 20 }, b = { x: 0, z: -9 };
    const straight = detourOffset(a, b, [{ x: 20, z: 0, r: 2 }]);
    expect(straight).toEqual({ x: 0, z: 0 });
    const c = detourOffset(a, b, sofa, 1.2);
    for (let i = 0; i <= 20; i++) { const k = i / 20; const p = { x: a.x + (b.x - a.x) * k + 4 * k * (1 - k) * c.x, z: a.z + (b.z - a.z) * k + 4 * k * (1 - k) * c.z }; expect(Math.hypot(p.x, p.z) - 3.2).toBeGreaterThanOrEqual(1.2 - 0.12); }
    expect(Math.abs(c.x)).toBeGreaterThan(1);
  });
});

const frame: Frame = { fovV: 46, aspect: 1.44 };
describe('the hero in the chat picture (owner 12/21)', () => {
  const friend = { x: 8, z: 8 };
  it('a hero in front of the friend (between the lens and the friend) is in the frame; one behind the lens or far to the side is not', () => {
    const cam = { x: 8, z: 10.6 };
    expect(heroInFrame(cam, friend, { x: 8, z: 9.4 }, frame).inFrame).toBe(true); // in front of the friend
    expect(heroInFrame(cam, friend, { x: 8, z: 12 }, frame).inFrame).toBe(false); // behind the lens
    expect(heroInFrame(cam, friend, { x: 20, z: 10.6 }, frame).inFrame).toBe(false); // far to the side
    expect(heroInFrame(cam, friend, { x: 8, z: 6.8 }, frame)).toMatchObject({ inFrame: true, behind: true }); // straight behind the friend: the friend hides it
  });
  it('with a frame the camera does NOT take the hero side: the hero (1.2 from the friend) ends behind the friend or out of the picture', () => {
    const hero = { x: 8, z: 9.2 }; // dashed to 1.2 from the friend, on the +z side
    const old = pickChatCamera({ friend, hero, dist: 2.6, circles: sofa, bound });
    expect(old.dir.z).toBeGreaterThan(0.8); // the old rule: the hero's side
    expect(heroInFrame(old.cam, friend, hero, frame).inFrame).toBe(true); // ... and the hero is right in the picture
    const p = pickChatCamera({ friend, hero, dist: 2.6, circles: sofa, bound, frame });
    expect(p.dir.z).toBeLessThan(-0.7); // the far side: the hero is straight behind the friend
    const hf = heroInFrame(p.cam, friend, hero, frame, 0.15);
    expect(hf.inFrame && !hf.behind).toBe(false);
  });
  it('a hero beside the friend: the pick never leaves it standing in the open next to the friend when a side hides it', () => {
    for (let a = 0; a < 360; a += 45) {
      const hero = { x: friend.x + Math.sin((a * Math.PI) / 180) * 1.2, z: friend.z + Math.cos((a * Math.PI) / 180) * 1.2 };
      const p = pickChatCamera({ friend, hero, dist: 2.6, circles: sofa, bound, frame });
      expect(p.clear).toBe(true);
      const hf = heroInFrame(p.cam, friend, hero, frame, 0.15);
      expect(hf.inFrame && !hf.behind).toBe(false);
    }
  });
});

describe('hiding figures near the camera (owner 12/21: hero in front of the lens / camera through a figure)', () => {
  const from = { x: 0, z: 26 }, to = { x: 8, z: 10.6 }, target = { x: 8, z: 8 }, none = { x: 0, z: 0 };
  const fig = (id: string, x: number, z: number) => ({ id, x, z });
  it('a hero in front of the friend (in the end frustum) is scheduled to go; one far outside the picture and the way stays', () => {
    const r = hideSchedule({ from, to, detour: none, target, frame, figs: [fig('hero', 8, 9.4), fig('far', -20, 5), fig('behindLens', 8, 14)] });
    expect(r.hero).not.toBeNull(); expect(r.hero!).toBeLessThanOrEqual(0.5);
    expect(r.far).toBeNull();
    expect(r.behindLens).not.toBeNull(); // 3.4 behind the lens is inside the picture's way (the camera passes within 1.5 of it on the last stretch? no: 3.4 away) -> only the frustum decides
  });
  it('a figure within PATH_HIDE of the camera way is hidden from just before the camera gets there; a figure beyond is not', () => {
    const r = hideSchedule({ from, to, detour: none, target, frame, figs: [fig('onWay', 4, 18.3), fig('wide', 4 + PATH_HIDE + 3, 18.3)] });
    expect(r.onWay).not.toBeNull();
    const q = pathAt(from, to, none, r.onWay!);
    expect(Math.hypot(q.x - 4, q.z - 18.3)).toBeGreaterThan(PATH_HIDE * 0.9); // gone before the camera is on it
    expect(pathDistance(from, to, none, { x: 4, z: 18.3 }).d).toBeLessThan(PATH_HIDE);
    expect(r.wide).toBeNull();
  });
  it('with the bulge: the way is the bulged one (a figure on the straight line but clear of the bulge stays)', () => {
    const detour = { x: 6, z: 0 };
    const mid = pathAt(from, to, detour, 0.5), straight = pathAt(from, to, none, 0.5);
    expect(Math.hypot(mid.x - straight.x, mid.z - straight.z)).toBeGreaterThan(5);
    const r = hideSchedule({ from, to, detour, target, frame, figs: [fig('onStraight', straight.x, straight.z)] });
    expect(r.onStraight).toBeNull();
  });
  it('the way starts at the camera (k = 0) and ends at the chat point (k = 1)', () => {
    expect(pathAt(from, to, { x: 3, z: -2 }, 0)).toEqual(from); expect(pathAt(from, to, { x: 3, z: -2 }, 1)).toEqual(to);
  });
});


describe('the chat distance scales with the target (Bati, owner 12/21)', () => {
  it('a small target gets a close camera, a friend about the old distance, never under the safe minimum', () => {
    const friendH = 1.21, batiH = 0.32, fov = 46;
    const df = chatDistFor(friendH, fov), db = chatDistFor(batiH, fov);
    expect(df).toBeGreaterThan(2.7); expect(df).toBeLessThan(3.6); // the friend's 2.6 hero heights = 3.15
    expect(db).toBeLessThan(df / 2.5); expect(db).toBeGreaterThanOrEqual(0.6);
    expect(chatDistFor(0.05, fov)).toBe(0.6); // min safe
    expect(chatDistFor(50, fov)).toBe(8); // max
  });
  it('on a tall phone a wide figure is limited by the width (it stays inside the picture), on a wide screen the height rule applies', () => {
    const phone = chatDistFor(0.32, 46, { aspect: 390 / 844 }), ipad = chatDistFor(0.32, 46, { aspect: 1.44 });
    expect(phone).toBeGreaterThan(ipad * 1.8);
    const halfW = phone * Math.tan((23 * Math.PI) / 180) * (390 / 844); // half the picture width at the target, units
    expect((0.32 * 1.3) / 2 / halfW).toBeLessThanOrEqual(0.62 + 1e-9);
  });
  it('the target fills the same share of the picture whatever its size (above the minimum)', () => {
    for (const h of [0.5, 0.8, 1.2, 2]) { const d = chatDistFor(h, 46, { minSafe: 0.1 }); expect(h / (2 * d * Math.tan((23 * Math.PI) / 180))).toBeCloseTo(CHAT_SHARE, 6); }
  });
  it('a pick at that distance is clear and keeps the hero out of the picture or behind the target', () => {
    const bati = { x: 8, z: 8 }, hero = { x: 9, z: 8.8 }, d = chatDistFor(0.32, 46);
    const p = pickChatCamera({ friend: bati, hero, dist: d, circles: sofa, bound, heroR: 0.7, frame });
    expect(p.clear).toBe(true); expect(p.dist).toBeLessThanOrEqual(d + 1e-9);
    const hf = heroInFrame(p.cam, bati, hero, frame, 0.3);
    expect(hf.inFrame && !hf.behind).toBe(false);
  });
});
