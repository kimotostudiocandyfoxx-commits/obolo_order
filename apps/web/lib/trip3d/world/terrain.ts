/**
 * Terrain of the closed sphere (client 2026-12-16 "fly anywhere and still know where you are"): fixed, analytic fields of a planet
 * direction — no textures, no meshes. The same functions run in JS (where trees, creatures and the player's ground clearance are
 * placed) and in the ground shader (a GLSL mirror generated from the same numbers by `terrainGLSL`), so what is drawn and what is
 * placed always agree.
 *
 * Landmarks (angles are measured from My Tree, the home; azimuth around it from the tangent basis):
 *  - RIVER: a ring all the way round the planet at angle `riverAng` from home (π/2 = a great circle a quarter lap away), gently
 *    meandering and slightly varying in width — crossing it tells you roughly how far you are.
 *  - LAKE: one big lake at the antipode (the far side of the planet), with an island in the middle (the secret grove).
 *  - MOUNTAINS: a range in one azimuth sector between My Tree and the river.
 *  - CANYON: on the opposite azimuth sector a deep canyon (a trough with raised mesa edges), crossed by a bridge.
 */
import { tangentBasis } from './sphereCells';
import { dot, type V3 } from './sphere';

export type TerrainCfg = {
  R: number;
  home: V3;
  riverAng: number;
  riverW: number;
  lake: { r: number; island: number };
  mount: { az: number; a0: number; a1: number; spread: number; h: number };
  canyon: { az: number; ang: number; w: number; depth: number; span: number };
};

export type Terrain = { h: number; water: number; river: number; lake: number; mount: number; canyon: number; /** 0..1 how close to water (a clear shore of meadow is kept free of big trees) */ shore: number };

const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** the terrain at a planet direction (unit vector) */
export function terrainAt(c: TerrainCfg, d: V3, out: Terrain = { h: 0, water: 0, river: 0, lake: 0, mount: 0, canyon: 0, shore: 0 }): Terrain {
  const { e1, e2 } = tangentBasis(c.home);
  const ang = Math.acos(Math.max(-1, Math.min(1, dot(d, c.home))));
  const az = Math.atan2(dot(d, e2), dot(d, e1));
  let h = 0;
  // river ring
  const wig = 0.05 * Math.sin(3 * az + 0.7) + 0.025 * Math.sin(7 * az + 2.0);
  const dR = Math.abs(ang - c.riverAng - wig) * c.R;
  const hw = c.riverW * 0.5 * (1 + 0.25 * Math.sin(5 * az + 1.0));
  const river = 1 - sstep(hw * 0.86, hw, dR);
  h -= 3.2 * (1 - sstep(0, hw * 1.7, dR));
  // lake at the antipode, with an island
  const dL = (Math.PI - ang) * c.R;
  const lr = c.lake.r * (1 + 0.1 * Math.sin(3 * az + 0.5) + 0.06 * Math.sin(5 * az));
  const lakeIn = 1 - sstep(lr * 0.93, lr, dL);
  const lake = lakeIn * sstep(c.lake.island - 2, c.lake.island + 3, dL);
  h -= 3.2 * lakeIn * (1 - 0.8 * (1 - sstep(c.lake.island - 2, c.lake.island + 3, dL)));
  // mountains
  const m = c.mount;
  const dAz = Math.abs(wrap(az - m.az));
  const mMask = sstep(m.a0 - 0.15, m.a0 + 0.1, ang) * (1 - sstep(m.a1 - 0.1, m.a1 + 0.15, ang)) * (1 - sstep(m.spread * 0.6, m.spread, dAz));
  const u = ang * 7 + az * 5;
  const v = ang * 3 - az * 9;
  const ridge = (1 - Math.abs(Math.sin(u + 0.6 * Math.sin(v)))) * (0.55 + 0.45 * Math.sin(v * 1.7 + 1));
  h += mMask * m.h * (0.35 + 0.65 * ridge * ridge);
  // canyon: a trough with raised mesa edges
  const k = c.canyon;
  const dC = Math.abs(ang - k.ang - 0.04 * Math.sin(6 * az)) * c.R;
  const aMask = 1 - sstep(k.span * 0.7, k.span, Math.abs(wrap(az - k.az)));
  const trough = (1 - sstep(k.w * 0.45, k.w * 0.8, dC)) * aMask;
  h -= k.depth * trough;
  h += 12 * aMask * sstep(k.w * 0.7, k.w * 1.6, dC) * (1 - sstep(k.w * 2.2, k.w * 3.4, dC));
  out.shore = Math.max(1 - sstep(hw * 1.2, hw * 3.4, dR), (1 - sstep(lr * 1.0, lr * 1.45, dL)) * sstep(c.lake.island - 2, c.lake.island + 3, dL));
  out.h = h;
  out.river = river;
  out.lake = lake;
  out.water = Math.max(river, lake);
  out.mount = mMask;
  out.canyon = trough;
  return out;
}

/** GLSL mirror of terrainAt: `float terrainH(vec3 d)`, `vec4 terrainMasks(vec3 d)` = (river, lake, mount, canyon), plus `float terrainAz(vec3 d)` for flow coordinates */
export function terrainGLSL(c: TerrainCfg): string {
  const { e1, e2 } = tangentBasis(c.home);
  const f = (n: number) => n.toFixed(6);
  const v3 = (v: V3) => `vec3(${f(v[0])}, ${f(v[1])}, ${f(v[2])})`;
  return /* glsl */ `
const vec3 T_HOME = ${v3(c.home)};
const vec3 T_E1 = ${v3(e1)};
const vec3 T_E2 = ${v3(e2)};
const float T_R = ${f(c.R)};
float tStep(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
float tWrap(float a) { return atan(sin(a), cos(a)); }
float tAng(vec3 d) { return acos(clamp(dot(d, T_HOME), -1.0, 1.0)); }
float tAz(vec3 d) { return atan(dot(d, T_E2), dot(d, T_E1)); }
// x = river, y = lake, z = mountain mask, w = canyon trough
vec4 terrainMasks(vec3 d, out float h) {
  float ang = tAng(d); float az = tAz(d);
  h = 0.0;
  float wig = 0.05 * sin(3.0 * az + 0.7) + 0.025 * sin(7.0 * az + 2.0);
  float dR = abs(ang - ${f(c.riverAng)} - wig) * T_R;
  float hw = ${f(c.riverW)} * 0.5 * (1.0 + 0.25 * sin(5.0 * az + 1.0));
  float river = 1.0 - tStep(hw * 0.86, hw, dR);
  h -= 3.2 * (1.0 - tStep(0.0, hw * 1.7, dR));
  float dL = (3.14159265 - ang) * T_R;
  float lr = ${f(c.lake.r)} * (1.0 + 0.1 * sin(3.0 * az + 0.5) + 0.06 * sin(5.0 * az));
  float lakeIn = 1.0 - tStep(lr * 0.93, lr, dL);
  float isl = tStep(${f(c.lake.island - 2)}, ${f(c.lake.island + 3)}, dL);
  float lake = lakeIn * isl;
  h -= 3.2 * lakeIn * (1.0 - 0.8 * (1.0 - isl));
  float dAz = abs(tWrap(az - ${f(c.mount.az)}));
  float mMask = tStep(${f(c.mount.a0 - 0.15)}, ${f(c.mount.a0 + 0.1)}, ang) * (1.0 - tStep(${f(c.mount.a1 - 0.1)}, ${f(c.mount.a1 + 0.15)}, ang)) * (1.0 - tStep(${f(c.mount.spread * 0.6)}, ${f(c.mount.spread)}, dAz));
  float u = ang * 7.0 + az * 5.0;
  float v = ang * 3.0 - az * 9.0;
  float ridge = (1.0 - abs(sin(u + 0.6 * sin(v)))) * (0.55 + 0.45 * sin(v * 1.7 + 1.0));
  h += mMask * ${f(c.mount.h)} * (0.35 + 0.65 * ridge * ridge);
  float dC = abs(ang - ${f(c.canyon.ang)} - 0.04 * sin(6.0 * az)) * T_R;
  float aMask = 1.0 - tStep(${f(c.canyon.span * 0.7)}, ${f(c.canyon.span)}, abs(tWrap(az - ${f(c.canyon.az)})));
  float trough = (1.0 - tStep(${f(c.canyon.w * 0.45)}, ${f(c.canyon.w * 0.8)}, dC)) * aMask;
  h -= ${f(c.canyon.depth)} * trough;
  h += 12.0 * aMask * tStep(${f(c.canyon.w * 0.7)}, ${f(c.canyon.w * 1.6)}, dC) * (1.0 - tStep(${f(c.canyon.w * 2.2)}, ${f(c.canyon.w * 3.4)}, dC));
  return vec4(river, lake, mMask, trough);
}
`;
}
