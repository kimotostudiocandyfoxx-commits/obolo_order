import type { ChatBand, ChatRingFriend } from '@/lib/core/chat/types';
import { pickVisible, SHOWN } from '@/lib/moon/ringLayout';
import { ORBIT } from './params';

/**
 * The friends of the 3D Moon plaza fly slowly around the plaza centre. The 2D ring's bucketing (near <= 7 d, mid <= 30 d, far = older or never chatted;
 * about 12 drawn, more stream in) is reused as is; the band decides the orbit: near = low, close and big, far = high, far and small. Pure maths.
 */
export type Orbit = {
  userId: string;
  band: ChatBand;
  radius: number;
  height: number;
  scale: number;
  /** angular speed, rad/s (negative = the other way round) */
  omega: number;
  phase: number;
  bobAmp: number;
  bobPhase: number;
};
export type OrbitPoint = { x: number; y: number; z: number; /** the way it is flying (radians about Y) */ heading: number };

const PHI = 0.6180339887;
const BAND_DIR: Record<ChatBand, number> = { near: 1, mid: -1, far: 1 };

/** the orbits of the friends that are drawn now (<= SHOWN), in the order pickVisible gives */
export function planOrbits(friends: ChatRingFriend[], streamStep = 0): Orbit[] {
  const vis = pickVisible(friends, streamStep);
  const n: Record<ChatBand, number> = { near: 0, mid: 0, far: 0 };
  for (const v of vis) n[v.band]++;
  const k: Record<ChatBand, number> = { near: 0, mid: 0, far: 0 };
  const off: Record<ChatBand, number> = { near: 0.4, mid: 1.9, far: 3.3 };
  return vis.map(({ friend, band }, idx) => {
    const i = k[band]++;
    const o = ORBIT[band];
    const spread = (i / Math.max(1, n[band])) * Math.PI * 2;
    return {
      userId: friend.userId,
      band,
      radius: o.r + ((i % 3) - 1) * 0.45,
      height: o.h + (i % 2 ? 0.45 : -0.15) + (idx % 3) * 0.12,
      scale: o.scale * (0.94 + ((i * PHI) % 1) * 0.12),
      omega: (BAND_DIR[band] * o.speed) / o.r,
      phase: off[band] + spread,
      bobAmp: 0.12 + (idx % 3) * 0.05,
      bobPhase: idx * 1.7,
    };
  });
}

export function orbitPoint(o: Orbit, t: number): OrbitPoint {
  const a = o.phase + o.omega * t;
  const x = Math.cos(a) * o.radius;
  const z = Math.sin(a) * o.radius;
  const y = o.height + Math.sin(t * 0.9 + o.bobPhase) * o.bobAmp;
  const sg = Math.sign(o.omega || 1);
  const tx = -Math.sin(a) * sg;
  const tz = Math.cos(a) * sg;
  return { x, y, z, heading: Math.atan2(tx, tz) };
}

export const drawnCount = (friends: ChatRingFriend[], streamStep = 0) => Math.min(SHOWN, pickVisible(friends, streamStep).length);

/** a friend's body colour: the member colour when the ring has one, else a soft colour from the id (stable) */
export function friendColour(f: Pick<ChatRingFriend, 'userId' | 'memberColor'>): string {
  if (f.memberColor && /^#[0-9a-f]{6}$/i.test(f.memberColor)) return f.memberColor;
  let h = 0;
  for (const c of f.userId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `hsl(${h % 360} 72% 64%)`;
}
