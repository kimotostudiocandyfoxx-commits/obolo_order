import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeOutlineMat, merge, paint, R, T, TR, type Decorate, type Part } from './hallBuild';
import { MEADOW_TILE, PAL, backdropTex, bannerTex, doorTex, flowerTex, grassTex, meadowSkyTex, meadowTex, pathTex, treeTex, wallDetailTex } from './templeArt';
import { BUILD_Z, DEFAULT_MEADOW, DOOR_Z, GATE_Z, PATH_L, PATH_Z0, PATH_ROCKS, pathEdge, type MeadowId } from '@/lib/temple/gate';
import { loadGateGlb } from './gateAssets';
import type { Area } from '@/lib/temple/hall';

/**
 * The gate front (stage T4): a great flower meadow, a straight pale stone path, the cream gate arch with the ringed-planet emblem and a star, two lavender banners, lavender-roofed spires and domed side towers,
 * low walls, flowering trees, and at the path's end the temple building with its glass dome and the big arched main door (the exit to the hall). Same recipe as the hall: vertex-baked colours merged into ONE
 * stone draw, one brown brush-outline hull draw (big shapes only), painted textures made once, the Moon's globe bend on every material, no lights, no bloom. Outdoors, so grass / flowers / trees are wanted:
 * instanced cards (billboards face +z, the camera never turns) with a sway in the vertex shader, one draw per kind. ~14 draws, ~35k triangles.
 */
export type GateBuild = { group: THREE.Group; sky: THREE.Object3D; update: (t: number) => void; tris: () => number; dispose: () => void };

const BACK_Z = -96, BACK_Y = -7.8, BACK_H = 36; // the backdrop card (unbent, like the sky: it is a picture of the far world): its tree line lands ~1.5 above the camera's horizon
const CREAM = '#f6eedf', CREAMD = '#ebdfca', LAV = '#c9bbe6', LAVD = '#b3a2d6', ROOF = '#bfaee3';
const rngOf = (seed: number) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

export function buildGate(o: { area: Area; light: boolean; decorate: Decorate; outline?: boolean; /** ?gate=gen: the arch and the temple building are the generated models (procedural ones stand in until they arrive, or if they fail) */ gen?: boolean; /** ?meadow=a..e: which painting the ground gets */ meadow?: MeadowId }): GateBuild {
  let gone = false;
  const disposables: { dispose(): void }[] = [];
  const keep = <T2 extends { dispose(): void }>(x: T2) => (disposables.push(x), x);
  const group = new THREE.Group(); group.name = 'gate';
  const seg = o.light ? 0.7 : 1;
  const radial = (n: number) => Math.max(8, Math.round(n * seg));
  const stone: Part[] = [], hulls: Part[] = [];
  // ?gate=gen: the arch and the temple building are collected apart so they can be swapped for the generated models
  const archP: Part[] = [], archH: Part[] = [], templeP: Part[] = [], templeH: Part[] = [], sideP: Part[] = [], sideH: Part[] = [];
  let cur = stone, curH = hulls;
  const wantOutline = o.outline !== false;
  const hull = (g: Part, m?: THREE.Matrix4) => { if (!wantOutline) return; const c = g.index ? g.toNonIndexed() : g.clone(); c.deleteAttribute('uv'); for (const k of Object.keys(c.attributes)) if (k !== 'position' && k !== 'normal') c.deleteAttribute(k); if (m) c.applyMatrix4(m); curH.push(c); };
  const add = (g: Part, c: THREE.ColorRepresentation | ((p: THREE.Vector3) => THREE.ColorRepresentation), m: THREE.Matrix4, outlined = true) => { cur.push(paint(g, c, m)); if (outlined) hull(g, m); };
  const into = (k: 'base' | 'arch' | 'temple' | 'side') => { if (!o.gen) { cur = stone; curH = hulls; return; } cur = k === 'arch' ? archP : k === 'temple' ? templeP : k === 'side' ? sideP : stone; curH = k === 'arch' ? archH : k === 'temple' ? templeH : k === 'side' ? sideH : hulls; };

  // ---- the gate: two pillars with capitals, the round arch, the ringed-planet emblem and the star above it ----
  const GX = 3.5;
  into('arch');
  for (const sx of [-1, 1]) {
    add(new THREE.BoxGeometry(1.5, 6.6, 1.5), CREAM, T(sx * GX, 3.3, GATE_Z));
    add(new THREE.BoxGeometry(1.9, 0.5, 1.9), CREAMD, T(sx * GX, 6.85, GATE_Z));
    add(new THREE.BoxGeometry(1.9, 0.7, 1.9), CREAMD, T(sx * GX, 0.35, GATE_Z));
    add(new THREE.CylinderGeometry(0.55, 0.62, 1.2, radial(14)), CREAM, T(sx * (GX + 2.0), 0.6, GATE_Z + 0.4)); // a little plinth with a lavender cap
    cur.push(paint(new THREE.CylinderGeometry(0.62, 0.62, 0.14, radial(14)), LAV, T(sx * (GX + 2.0), 1.27, GATE_Z + 0.4)));
  }
  add(new THREE.TorusGeometry(GX, 0.62, 8, radial(32), Math.PI), CREAM, T(0, 6.6, GATE_Z));
  cur.push(paint(new THREE.TorusGeometry(GX, 0.1, 5, radial(32), Math.PI), PAL.gold, T(0, 6.6, GATE_Z + 0.5)));
  add(new THREE.BoxGeometry(2 * GX + 1.5, 0.5, 1.4), CREAMD, T(0, 10.1, GATE_Z), false); // lintel under the emblem
  // the emblem: a pale blue-lavender planet with a tilted gold-lavender ring, a star on top
  add(new THREE.SphereGeometry(1.15, radial(20), 12), (p) => (p.y > 0 ? '#c9d9f2' : '#b4c3e6'), T(0, 11.5, GATE_Z + 0.1));
  cur.push(paint(new THREE.TorusGeometry(2.0, 0.08, 6, radial(40)), '#d9c68f', T(0, 11.5, GATE_Z + 0.1).multiply(R(1.25, 0, 0.35))));
  cur.push(paint(new THREE.TorusGeometry(2.7, 0.16, 6, radial(36), Math.PI * 1.15), CREAM, T(0, 11.5, GATE_Z).multiply(R(0, 0, -Math.PI * 0.075))));
  const star = new THREE.Shape(); for (let k = 0; k < 8; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 4, rr = k % 2 ? 0.28 : 1.0; if (k === 0) star.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else star.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } star.closePath();
  cur.push(paint(new THREE.ExtrudeGeometry(star, { depth: 0.12, bevelEnabled: false }), PAL.gold, T(0, 13.6, GATE_Z - 0.05)));
  // low walls beside the gate, with a cream cap and a lavender coping
  into('base');
  for (const sx of [-1, 1]) {
    add(new THREE.BoxGeometry(8.6, 2.2, 0.9), CREAM, T(sx * (GX + 0.8 + 4.5), 1.1, GATE_Z), true);
    cur.push(paint(new THREE.BoxGeometry(8.8, 0.18, 1.1), LAV, T(sx * (GX + 0.8 + 4.5), 2.3, GATE_Z)));
  }
  // spires with lavender cone roofs, and domed side towers
  const spire = (x: number, h: number, r: number, z = GATE_Z) => {
    add(new THREE.CylinderGeometry(r, r * 1.1, h, radial(16)), CREAM, T(x, h / 2, z));
    cur.push(paint(new THREE.TorusGeometry(r * 1.02, 0.07, 5, radial(16)), PAL.gold, TR(x, h * 0.72, z, Math.PI / 2)));
    add(new THREE.CylinderGeometry(r * 1.3, r * 1.3, 0.25, radial(16)), CREAMD, T(x, h + 0.12, z), false);
    add(new THREE.ConeGeometry(r * 1.35, r * 3.4, radial(16)), ROOF, T(x, h + 0.25 + r * 1.7, z), true);
    cur.push(paint(new THREE.SphereGeometry(0.14, 6, 5), PAL.gold, T(x, h + 0.25 + r * 3.4 + 0.1, z)));
  };
  into('arch');
  for (const sx of [-1, 1]) { add(new THREE.ConeGeometry(0.95, 3.4, radial(14)), ROOF, T(sx * GX, 7.1 + 1.7, GATE_Z)); cur.push(paint(new THREE.SphereGeometry(0.14, 6, 5), PAL.gold, T(sx * GX, 10.6, GATE_Z))); }
  into('base');
  for (const sx of [-1, 1]) { into('side'); spire(sx * 7.8, 10.5, 1.05); into('arch'); spire(sx * 5.6, 8.0, 0.55); into('base'); }
  const tower = (x: number, z: number) => {
    add(new THREE.CylinderGeometry(1.7, 1.8, 3.6, radial(20)), CREAM, T(x, 1.8, z));
    add(new THREE.SphereGeometry(1.85, radial(20), 10, 0, Math.PI * 2, 0, Math.PI / 2), '#cbbfe8', T(x, 3.6, z));
    cur.push(paint(new THREE.TorusGeometry(1.8, 0.08, 5, radial(20)), PAL.gold, TR(x, 3.62, z, Math.PI / 2)));
  };
  into('side');
  for (const sx of [-1, 1]) tower(sx * 11.8, GATE_Z - 0.5);
  into('base');

  // ---- the temple building at the end of the path: cream base, the glass dome on a drum, flanking spires, steps, the arched main door ----
  into('temple');
  const BZ = BUILD_Z, FRONT = DOOR_Z;
  add(new THREE.BoxGeometry(19, 4.6, 8), CREAM, T(0, 2.3, BZ));
  cur.push(paint(new THREE.BoxGeometry(19.4, 0.3, 8.4), LAV, T(0, 4.7, BZ)));
  for (const k of [-1, 0, 1]) add(new THREE.BoxGeometry(5 - Math.abs(k) * 1.2, 0.25, 1.3 - Math.abs(k) * 0.3), CREAMD, T(0, 0.12 + (k === 0 ? 0.0 : 0), FRONT + 0.9 + (k === 0 ? 0.3 : 0)), false);
  add(new THREE.CylinderGeometry(5.8, 6.0, 1.5, radial(32)), CREAM, T(0, 5.65, BZ));
  cur.push(paint(new THREE.TorusGeometry(5.85, 0.14, 6, radial(32)), PAL.gold, TR(0, 6.42, BZ, Math.PI / 2)));
  const DR = 5.7, DY = 6.4;
  // dome ribs
  const meridians = o.light ? 8 : 12;
  for (let m = 0; m < meridians; m++) {
    const a = (m / meridians) * Math.PI * 2;
    const pts = Array.from({ length: 6 }, (_, i) => { const e = (i / 5) * (Math.PI / 2); return new THREE.Vector3(Math.cos(a) * Math.cos(e) * DR, Math.sin(e) * DR, Math.sin(a) * Math.cos(e) * DR); });
    cur.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.07, 4, false), PAL.gold, T(0, DY, BZ)));
  }
  cur.push(paint(new THREE.TorusGeometry(DR * 0.55, 0.06, 5, radial(28)), PAL.gold, TR(0, DY + Math.sin(0.99) * DR, BZ, Math.PI / 2).multiply(new THREE.Matrix4().makeScale(1, 1, 1))));
  add(new THREE.CylinderGeometry(0.5, 0.7, 1.2, 10), CREAM, T(0, DY + DR + 0.2, BZ), false);
  add(new THREE.ConeGeometry(0.55, 2.2, 10), ROOF, T(0, DY + DR + 1.9, BZ), false);
  cur.push(paint(new THREE.SphereGeometry(0.16, 6, 5), PAL.gold, T(0, DY + DR + 3.1, BZ)));
  for (const sx of [-1, 1]) {
    const x = sx * 7.8, z = FRONT - 0.5;
    add(new THREE.CylinderGeometry(1.15, 1.25, 8.4, radial(16)), CREAM, T(x, 4.2, z));
    add(new THREE.ConeGeometry(1.55, 4.0, radial(16)), ROOF, T(x, 8.4 + 2.0, z));
    cur.push(paint(new THREE.SphereGeometry(0.16, 6, 5), PAL.gold, T(x, 12.5, z)));
    add(new THREE.CylinderGeometry(1.6, 1.7, 3.2, radial(18)), CREAM, T(sx * 4.4, 1.6 + 4.6, BZ + 1.2), false);
    add(new THREE.SphereGeometry(1.7, radial(18), 8, 0, Math.PI * 2, 0, Math.PI / 2), '#cbbfe8', T(sx * 4.4, 8.2, BZ + 1.2), false);
  }
  // the door frame: two jambs and a round arch, cream with a gold line
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.5, 3.3, 0.6), CREAMD, T(sx * 1.85, 1.65, FRONT + 0.1));
  add(new THREE.TorusGeometry(1.85, 0.25, 7, radial(24), Math.PI), CREAMD, T(0, 3.3, FRONT + 0.1));
  const stoneGeo = keep(merge(stone));
  const stoneMat = keep(o.decorate(new THREE.MeshBasicMaterial({ vertexColors: true }), 'gstone'));
  const stoneMesh = new THREE.Mesh(stoneGeo, stoneMat); stoneMesh.frustumCulled = false; group.add(stoneMesh);
  const om = wantOutline ? keep(makeOutlineMat(o.decorate, 0.035)) : null;
  if (om && hulls.length) group.add(Object.assign(new THREE.Mesh(keep(merge(hulls)), om), { frustumCulled: false }));
  /** the procedural arch / temple stand-ins (only with ?gate=gen): visible until the generated model is in */
  const standIn: THREE.Object3D[] = [];
  if (o.gen) for (const [ps, hs] of [[archP, archH], [templeP, templeH], [sideP, sideH]] as const) {
    const m = new THREE.Mesh(keep(merge(ps)), stoneMat); m.frustumCulled = false; group.add(m); standIn.push(m);
    if (om && hs.length) { const h = new THREE.Mesh(keep(merge(hs)), om); h.frustumCulled = false; group.add(h); standIn.push(h); }
  }

  // ---- glass dome (translucent pastel facets) ----
  {
    const sg = new THREE.SphereGeometry(DR, o.light ? 12 : 18, o.light ? 5 : 8, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(); sg.computeVertexNormals(); sg.deleteAttribute('uv');
    const pos = sg.attributes.position as THREE.BufferAttribute, cs = ['#bfe0f6', '#d9cdf0', '#f4d3e0', '#e9f2fb'], cols = new Float32Array(pos.count * 4);
    for (let t = 0; t < pos.count; t += 3) { const c = new THREE.Color(cs[((t / 3) * 7 + Math.floor(t / 48)) % cs.length]); for (let k = 0; k < 3; k++) { cols[(t + k) * 4] = c.r; cols[(t + k) * 4 + 1] = c.g; cols[(t + k) * 4 + 2] = c.b; cols[(t + k) * 4 + 3] = 0.55; } }
    sg.setAttribute('color', new THREE.BufferAttribute(cols, 4)); sg.translate(0, DY, BZ);
    const gm = keep(o.decorate(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), 'gglass'));
    const glass = new THREE.Mesh(keep(sg), gm); glass.renderOrder = 3; glass.frustumCulled = false; group.add(glass); if (o.gen) standIn.push(glass);
  }
  // ---- the main door (painted, transparent corners) and the two banners on the gate ----
  {
    const dg = new THREE.PlaneGeometry(3.2, 4.8); dg.translate(0, 2.4, FRONT + 0.05);
    const dm = keep(o.decorate(new THREE.MeshBasicMaterial({ map: keep(doorTex()), transparent: true, alphaTest: 0.4 }), 'gdoor'));
    const doorMesh = Object.assign(new THREE.Mesh(keep(dg), dm), { frustumCulled: false }); group.add(doorMesh); if (o.gen) standIn.push(doorMesh);
    const bs: Part[] = [];
    for (const sx of [-1, 1]) { const b = new THREE.PlaneGeometry(1.3, 4.6); b.translate(sx * GX, 4.5, GATE_Z + 0.82); bs.push(b); }
    // banners hang on the inner faces of the pillars, facing the path
    const bm = keep(o.decorate(new THREE.MeshBasicMaterial({ map: keep(bannerTex()), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }), 'gbanner'));
    const bannerMesh = Object.assign(new THREE.Mesh(keep(merge(bs)), bm), { frustumCulled: false }); group.add(bannerMesh); if (o.gen) standIn.push(bannerMesh);
  }

  // ---- the meadow ground (one bent mesh, painted tile + a soft haze toward the far edge) and the path ----
  {
    const X = 130, Z = 150, cz = -30, meadow = o.meadow ?? DEFAULT_MEADOW, tile = MEADOW_TILE[meadow];
    const g = new THREE.PlaneGeometry(X, Z, o.gen ? 28 : o.light ? 52 : 72, o.gen ? 30 : o.light ? 56 : 78); /* gen: the triangle budget goes to the models and the path's stones */ g.rotateX(-Math.PI / 2); g.translate(0, 0, cz);
    const pos = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute, cols = new Float32Array(pos.count * 3);
    const haze = new THREE.Color('#e6eddc');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i); uv.setXY(i, x / tile, z / tile);
      const d = Math.hypot(x * 0.8, z + 12), k = THREE.MathUtils.smoothstep(d, 34, 62);
      const w = 0.5 + 0.5 * Math.sin(x * 0.17 + 1.1) * Math.sin(z * 0.11 + 0.4);
      const c = new THREE.Color(1, 1, 1).lerp(new THREE.Color('#f3f8e6'), w * 0.5).lerp(haze, k * 0.85);
      cols.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const gm = keep(o.decorate(new THREE.MeshBasicMaterial({ map: keep(meadowTex(meadow)), vertexColors: true }), 'gground'));
    group.add(Object.assign(new THREE.Mesh(keep(g), gm), { frustumCulled: false }));
    // the path: a ribbon whose two edges wander (pathEdge: drifting width, swells, scalloped bites), 3 columns across, a row every ~0.3; UVs as the old straight plane had them (2 tiles across 3.2, 1.5 per 3.2 along)
    const L = PATH_L, rows = 110;
    const ribbon = (grow: (z: number, side: -1 | 1) => number, y: number, withUv: boolean) => {
      const P = new Float32Array((rows + 1) * 9), U = new Float32Array((rows + 1) * 6), C = new Float32Array((rows + 1) * 9), idx: number[] = [], col = new THREE.Color();
      for (let i = 0; i <= rows; i++) {
        const z = PATH_Z0 - (L * i) / rows, xl = grow(z, -1), xr = grow(z, 1);
        [xl, (xl + xr) / 2, xr].forEach((x, k) => { const n = i * 3 + k; P.set([x, y, z], n * 3); U.set([(x + 1.6) * (2 / 3.2), (PATH_Z0 - z) * (1.5 / 3.2)], n * 2); col.set('#e7dabd').lerp(new THREE.Color('#f1e5d2'), 0.5 + 0.5 * Math.sin(z * 2.1 + k)); C.set([col.r, col.g, col.b], n * 3); });
        if (i < rows) for (let k = 0; k < 2; k++) { const a0 = i * 3 + k, b0 = a0 + 1, a1 = a0 + 3, b1 = a1 + 1; idx.push(a0, b0, a1, b0, b1, a1); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      if (withUv) g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); else g.setAttribute('color', new THREE.BufferAttribute(C, 3));
      g.setIndex(idx); return g;
    };
    const pg = ribbon(pathEdge, 0.03, true);
    // a soft rim under the path (0.14 wider all along the edge, earthy cream): the "worn edge" where the stones meet the turf
    const rim = ribbon((z, side) => pathEdge(z, side) + side * 0.14, 0.02, false);
    group.add(Object.assign(new THREE.Mesh(keep(rim), keep(o.decorate(new THREE.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 'gpathrim'))), { frustumCulled: false, renderOrder: 0 }));
    const pm = keep(o.decorate(new THREE.MeshBasicMaterial({ map: keep(pathTex()), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'gpath'));
    pm.map!.repeat.set(1, 1);
    group.add(Object.assign(new THREE.Mesh(keep(pg), pm), { frustumCulled: false, renderOrder: 1 }));
    // ?gate=gen: the painted flagstone tile (A10, seamless, 512) replaces the procedural slabs once it is in; 3.76 world units per tile across, same along the path
    if (o.gen) new THREE.TextureLoader().load('/temple/gate/path.webp', (t) => {
      if (gone) { t.dispose(); return; }
      t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.repeat.set(0.425, (L / 3.76) / ((L / 3.2) * 1.5));
      pm.map = keep(t); pm.needsUpdate = true;
    });
  }

  // ---- the stone detail layer: the generated buildings' own texture is soft (1024 px for a whole building), so a tiled 512 px ashlar / speckle layer is multiplied over their CREAM stone in world space (up close only) ----
  const detailTex = keep(wallDetailTex());
  const withDetail = (m: THREE.MeshBasicMaterial, k: number) => {
    const prev = m.onBeforeCompile, pk = m.customProgramCacheKey;
    m.onBeforeCompile = (sh, rd) => {
      prev?.call(m, sh, rd);
      sh.uniforms.uDetail = { value: detailTex }; sh.uniforms.uDetK = { value: k };
      sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
vWp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif`);
      sh.fragmentShader = 'varying vec3 vWp;\nuniform sampler2D uDetail;\nuniform float uDetK;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
{
  vec3 dn = abs(normalize(cross(dFdx(vWp), dFdy(vWp))));
  vec2 duv = dn.z > 0.55 ? vWp.xy : (dn.x > 0.55 ? vWp.zy : vWp.xz);
  float dl = texture2D(uDetail, duv * 0.25).r;
  float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  float sat = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
  float cream = smoothstep(0.74, 0.88, lum) * (1.0 - smoothstep(0.14, 0.26, sat));
  float nearK = 1.0 - smoothstep(30.0, 70.0, length(vWp - cameraPosition));
  diffuseColor.rgb *= 1.0 + (dl - 0.5) * uDetK * 2.0 * cream * nearK;
}`);
    };
    m.customProgramCacheKey = () => (pk ? pk.call(m) : '') + 'detail';
    return m;
  };

  // ---- the far backdrop: one painted card (mountains, tree line, towers, blossom trees) behind the temple, bent with the ground ----
  {
    const bg = new THREE.PlaneGeometry(BACK_H * 4, BACK_H); bg.translate(0, BACK_H / 2 + BACK_Y, BACK_Z);
    const bm = keep(new THREE.MeshBasicMaterial({ map: keep(backdropTex()), transparent: true, depthWrite: false, fog: false }));
    group.add(Object.assign(new THREE.Mesh(keep(bg), bm), { frustumCulled: false, renderOrder: -5, name: 'backdrop' }));
  }

  // ---- instanced cards: grass tufts, flowers (tinted), flowering trees ----
  const swayT = { value: 0 };
  const sway = (m: THREE.MeshBasicMaterial, amp: number) => { m.onBeforeCompile = (sh) => { sh.uniforms.uSw = swayT; sh.vertexShader = 'uniform float uSw;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed.x += sin(uSw * 1.3 + instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 0.6) * ${amp.toFixed(3)} * position.y;`); }; };
  const layer = (tex: THREE.Texture, n: number, w: number, h: number, crossed: boolean, amp: number, key: string, place: (i: number, r: () => number) => { x: number; z: number; s: number; tint?: THREE.ColorRepresentation } | null, seed: number) => {
    const parts: Part[] = []; const q = new THREE.PlaneGeometry(w, h); q.translate(0, h / 2, 0); parts.push(q); if (crossed) { const q2 = q.clone(); q2.rotateY(Math.PI / 2); parts.push(q2); }
    const geo = keep(mergeGeometries(parts.map((p) => { const c = p.clone(); return c; }), false)!);
    const m = keep(new THREE.MeshBasicMaterial({ map: keep(tex), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }));
    if (amp > 0) sway(m, amp);
    o.decorate(m, key); if (amp > 0) m.customProgramCacheKey = () => key + 'sway';
    const im = new THREE.InstancedMesh(geo, m, n);
    const r = rngOf(seed), mat = new THREE.Matrix4(), qn = new THREE.Quaternion(), e = new THREE.Euler(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
    let c = 0;
    for (let i = 0; i < n * 3 && c < n; i++) { const p = place(i, r); if (!p) continue; e.set(0, crossed ? r() * 3 : 0, 0); qn.setFromEuler(e); im.setMatrixAt(c, mat.compose(pv.set(p.x, 0, p.z), qn, sv.set(p.s, p.s, p.s))); im.setColorAt(c, new THREE.Color(p.tint ?? '#ffffff')); c++; }
    im.count = c; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.frustumCulled = false;
    group.add(im); disposables.push(im);
    return c;
  };
  const clearOfPath = (x: number, z: number) => Math.abs(x) > Math.abs(pathEdge(z, x < 0 ? -1 : 1)) + 0.12 && !(Math.abs(z - GATE_Z) < 1.3 && Math.abs(x) > 2.4 && Math.abs(x) < 13) && !(z < DOOR_Z + 1.5);
  /** a spot on the path's edge (grass tufts break it: a little over the edge on the stones, mostly just outside) / a spot a little outside it (flower clumps) */
  const atEdge = (r: () => number, from: number, to: number) => { const side = r() < 0.5 ? -1 : 1, z = 13.5 - r() * 42, x = pathEdge(z, side) + side * (from + r() * (to - from)); return { x, z }; };
  // the cards face +z and the camera never turns, so a single quad (2 triangles) does the work of the old crossed pair: twice the density for the same triangles (owner: meadow flower density)
  const nGrass = o.light ? 520 : 900, nFlower = o.light ? 760 : 1400;
  layer(grassTex(), nGrass, 1.1, 0.9, false, 0.06, 'ggrass', (i, r) => {
    if (i % 9 === 0) { const p = atEdge(r, -0.15, 0.3); return p.z < DOOR_Z + 2 || Math.abs(p.z - GATE_Z) < 1.2 ? null : { ...p, s: 0.4 + r() * 0.4, tint: new THREE.Color().setHSL(0.2 + r() * 0.07, 0.5, 0.78 + r() * 0.15) }; } // tufts breaking the edge
    const x = (r() - 0.5) * 30, z = 14 - r() * 44; return clearOfPath(x, z) ? { x, z, s: 0.8 + r() * 0.8, tint: new THREE.Color().setHSL(0.2 + r() * 0.07, 0.5, 0.8 + r() * 0.15) } : null;
  }, 5);
  const ft = ['#ffffff', '#fbd0de', '#e0d2f5', '#ffffff', '#fff0b8', '#f9c9d6'];
  layer(flowerTex(), nFlower, 0.6, 0.8, false, 0.09, 'gflower', (i, r) => {
    if (i % 8 === 0) { const p = atEdge(r, 0.9, 2.2); return clearOfPath(p.x, p.z) ? { ...p, s: 0.8 + r() * 0.9, tint: ft[i % ft.length] } : null; } // flower clumps along both sides
    const x = (r() - 0.5) * 28, z = 13 - r() * 42; return clearOfPath(x, z) ? { x, z, s: 1.0 + r() * 1.1, tint: ft[i % ft.length] } : null;
  }, 9);
  // ---- stones along both sides of the path (lib/temple/gate.ts PATH_ROCKS): ONE instanced low-poly lump (80 triangles, flat-shaded vertex colours: cool lit tops, lavender-grey flanks, tinted per stone), and a brown
  // brush-outline hull for the bigger ones only (the hall's rule: big shapes only) ----
  {
    const hash = (x: number, y: number, z: number) => { const v = Math.sin(Math.round(x * 500) * 12.9898 + Math.round(y * 500) * 78.233 + Math.round(z * 500) * 37.719) * 43758.5453; return v - Math.floor(v); };
    const lump = new THREE.IcosahedronGeometry(1, 1), pa = lump.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), k = 0.8 + 0.4 * hash(x, y, z); pa.setXYZ(i, x * k, Math.max(y * 0.66 * k, -0.1), z * k * 0.92); }
    const hullG = mergeVertices((() => { const h = lump.clone(); h.deleteAttribute('normal'); h.deleteAttribute('uv'); return h; })()); hullG.computeVertexNormals();
    const rockG = lump.clone(); rockG.computeVertexNormals(); rockG.deleteAttribute('uv');
    const rn = rockG.attributes.normal as THREE.BufferAttribute, rp = rockG.attributes.position as THREE.BufferAttribute, rc = new Float32Array(rp.count * 3), lo = new THREE.Color('#c0b7c8'), hi = new THREE.Color('#ece3d3'), cc = new THREE.Color();
    for (let i = 0; i < rp.count; i++) { const f = THREE.MathUtils.clamp(rn.getY(i) * 0.55 + 0.4 + (hash(rn.getX(i), rn.getY(i), rn.getZ(i)) - 0.5) * 0.14 + (rp.getY(i) < 0 ? -0.2 : 0), 0, 1); cc.copy(lo).lerp(hi, f); rc.set([cc.r, cc.g, cc.b], i * 3); }
    rockG.setAttribute('color', new THREE.BufferAttribute(rc, 3));
    const rocks = o.light ? PATH_ROCKS.filter((_, i) => i % 3 !== 2) : PATH_ROCKS, big = rocks.filter((k) => k.r >= 0.3);
    const tones = ['#ffffff', '#fbe0e4', '#e6e0f6', '#e4eedb'], m4 = new THREE.Matrix4(), qn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, list: typeof rocks, tint: boolean) => {
      const im = new THREE.InstancedMesh(keep(geo), mat, list.length);
      list.forEach((k, i) => { im.setMatrixAt(i, m4.compose(new THREE.Vector3(k.x, 0, k.z), qn.setFromAxisAngle(up, k.ry), new THREE.Vector3(k.r * 1.2, k.r * (1.3 + k.h * 0.9), k.r * 1.2))); if (tint) im.setColorAt(i, new THREE.Color(tones[k.tone])); });
      im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; group.add(im); disposables.push(im); return im;
    };
    mk(rockG, keep(o.decorate(new THREE.MeshBasicMaterial({ vertexColors: true }), 'grock')), rocks, true);
    if (wantOutline) mk(hullG, keep(makeOutlineMat(o.decorate, 0.05)), big, false);
  }
  const nBefore = group.children.length;
  layer(treeTex(), o.light ? 14 : 24, 4.4, 5.5, false, 0.015, 'gtree', (i, r) => { const side = i % 2 ? 1 : -1, x = side * (6 + r() * (i > 12 ? 16 : 5)), z = 10 - r() * 38; return (Math.abs(z - GATE_Z) < 3.2 && Math.abs(x) < 14) || (z < -24 && Math.abs(x) < 11) ? null : { x, z, s: 0.8 + r() * 0.6, tint: ['#ffffff', '#fff3f6', '#fdebf2'][i % 3] }; }, 13);
  const treeCards = group.children.slice(nBefore);

  // ---- ?gate=gen: the generated arch and temple building (GATE-ASSETS-PLAN A1, A2); the procedural stand-ins are hidden once BOTH are in (one swap, never a half-and-half gate) ----
  if (o.gen) {
    // placement: the model's bounding box is centred in x; arch: z centre 0.17 behind its front face; temple: the door wall is at z +4.7 inside the model, so it lands on DOOR_Z (the exit rectangle)
    const place: Record<string, THREE.Vector3> = { arch: new THREE.Vector3(0, 0, GATE_Z - 0.17), temple: new THREE.Vector3(0, 0, DOOR_Z - 4.7) };
    // instanced pieces (one draw each): the domed side towers (A3) and the spires with banners (A4; the right-hand ones are mirrored so every banner points at the path)
    const inst: Record<string, { x: number; z: number; s: number; mirror?: boolean }[]> = {
      tower: [-1, 1].map((sx) => ({ x: sx * 11.8, z: GATE_Z - 0.5, s: 1 })),
      spire: [-1, 1].flatMap((sx) => [{ x: sx * 7.9, z: GATE_Z, s: 1, mirror: sx > 0 }, { x: sx * 13.4, z: GATE_Z, s: 0.86, mirror: sx > 0 }]),
    };
    const names = ['arch', 'temple', 'tower', 'spire'] as const;
    void Promise.all(names.map((n) => loadGateGlb(n))).then((gl) => {
      if (gone) return;
      gl.forEach((g, i) => {
        const n = names[i];
        const mat = withDetail(keep(o.decorate(new THREE.MeshBasicMaterial({ map: keep(g.map) }), 'ggen')), n === 'temple' ? 0.5 : 0.4);
        if (inst[n]) {
          const im = new THREE.InstancedMesh(keep(g.geo), mat, inst[n].length), m4 = new THREE.Matrix4();
          inst[n].forEach((p, k) => im.setMatrixAt(k, m4.compose(new THREE.Vector3(p.x, 0, p.z), new THREE.Quaternion(), new THREE.Vector3((p.mirror ? -1 : 1) * p.s, p.s, p.s))));
          im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; group.add(im); disposables.push(im);
        } else {
          const mesh = new THREE.Mesh(keep(g.geo), mat); mesh.position.copy(place[n]); mesh.frustumCulled = false; group.add(mesh);
        }
        // no inverted-hull outline on the generated models: their painted textures already carry the thin brown ink line, and a low-poly hull leaks out at the spires (tried: brown wedges)
      });
      for (const ob of standIn) ob.visible = false;
    }).catch(() => undefined);
    // ---- the painted main door (A9: the generated door picture with its stone frame and ivy, 683x1024, alpha cut) stands in front of the temple model's own (blurry, 1024 px for the whole building) door ----
    new THREE.TextureLoader().load('/temple/gate/door.webp', (t) => {
      if (gone) { t.dispose(); return; }
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const D = { y: 1.0, h: 5.4, z: DOOR_Z + 0.12, x: 0 }, w = D.h * (683 / 1024);
      const g = new THREE.PlaneGeometry(w, D.h); g.translate(D.x, D.y + D.h / 2, D.z);
      const dm = keep(o.decorate(new THREE.MeshBasicMaterial({ map: keep(t), transparent: true, alphaTest: 0.35 }), 'gdoorpaint'));
      const mesh = Object.assign(new THREE.Mesh(keep(g), dm), { frustumCulled: false, name: 'doorpaint' }); group.add(mesh);
    });
    // ---- vines (A8: a painted alpha strip, two on each pillar, hung on the arch's front face) ----
    new THREE.TextureLoader().load('/temple/gate/vine.webp', (t) => {
      if (gone) { t.dispose(); return; }
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const H = 6.6, Wd = H * (137 / 1024), vs: Part[] = [];
      for (const [x, y0, h] of [[-5.05, 0.9, 6.6], [-3.55, 1.6, 5.4], [3.55, 1.6, 5.4], [5.05, 0.9, 6.6]] as const) { const q = new THREE.PlaneGeometry(Wd * (h / H), h); q.translate(x, y0 + h / 2, GATE_Z + 1.06); vs.push(q); }
      const vm = keep(o.decorate(new THREE.MeshBasicMaterial({ map: keep(t), transparent: true, alphaTest: 0.5 }), 'gvine'));
      group.add(Object.assign(new THREE.Mesh(keep(merge(vs)), vm), { frustumCulled: false }));
    });
    // ---- the two lavender banners (the painted procedural banner texture) hang on the arch pillars' front faces, between the vines (the concept has them there) ----
    {
      const bs: Part[] = [];
      for (const sx of [-1, 1]) { const b = new THREE.PlaneGeometry(1.15, 4.1); b.translate(sx * 4.3, 4.9, GATE_Z + 1.12); bs.push(b); }
      const bm = keep(o.decorate(new THREE.MeshBasicMaterial({ map: keep(bannerTex()), transparent: true, alphaTest: 0.4 }), 'gbanner2'));
      group.add(Object.assign(new THREE.Mesh(keep(merge(bs)), bm), { frustumCulled: false, name: 'banners' }));
    }
    // ---- the rest of the kit (optional models: A5 cypress, A6 flowering tree, A7 urn, A3b low house), each one InstancedMesh (one draw) ----
    const faceCam = (x: number) => Math.atan2(-x, 16); // the walking camera is ~10 behind the hero and centred on the path: its direction seen from a thing at x
    const kit: Record<string, { x: number; z: number; s: number; ry?: number }[]> = {
      // the cypress rows (concept: tall dark columns all along the path and behind the walls); x is the right-hand side, mirrored to the left with a different size
      cypress: ([[6.4, 8.5], [8.6, -9], [5.9, -24.5], [10.8, -6.5], [12.5, -14.5], [8.4, -19.5], [10.4, -26]] as [number, number][]).flatMap(([x, z], i) => [-1, 1].map((sx) => ({ x: sx * x, z, s: 0.8 + ((i * 3 + (sx > 0 ? 1 : 0)) % 5) * 0.09, ry: faceCam(sx * x) + Math.sin(i * 1.9 + sx) * 0.1 }))), // the cypress's texture is stretched on its two sides (azimuth +-60..120 deg: 0.011 texel/area against 0.019): each one is turned to FACE the walking camera, so only the thin limb shows the sides
      tree: [[9.8, 9], [12.5, 2.5], [10.2, -16], [13.5, -11], [7.6, -13]].flatMap(([x, z], i) => [-1, 1].map((sx) => ({ x: sx * x, z, s: 0.9 + ((i + (sx > 0 ? 1 : 0)) % 3) * 0.12, ry: faceCam(sx * x) + Math.sin(i * 2.3 + sx) * 0.25 }))),
      urn: [[6.9, GATE_Z + 1.4], [2.7, -18]].flatMap(([x, z]) => [-1, 1].map((sx) => ({ x: sx * x, z, s: 1 }))),
      house: [[-17.5, GATE_Z - 2.5, 0.35], [17.5, GATE_Z - 1.5, -0.3]].map(([x, z, ry]) => ({ x, z, s: 1, ry })),
    };
    for (const n of ['cypress', 'tree', 'urn', 'house'] as const) void loadGateGlb(n).then((g) => {
      if (gone) return;
      const mat = keep(o.decorate(new THREE.MeshBasicMaterial({ map: keep(g.map) }), 'ggen'));
      const im = new THREE.InstancedMesh(keep(g.geo), mat, kit[n].length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
      kit[n].forEach((p, k) => im.setMatrixAt(k, m4.compose(new THREE.Vector3(p.x, 0, p.z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.ry ?? 0), new THREE.Vector3(p.s, p.s, p.s))));
      im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; group.add(im); disposables.push(im);
      if (n === 'tree') for (const c of treeCards) c.visible = false; // the painted tree cards give way to the modelled trees
    }).catch(() => undefined);
  }

  // ---- the sky (follows the camera) ----
  const sky = new THREE.Mesh(new THREE.SphereGeometry(320, 24, 12), keep(new THREE.MeshBasicMaterial({ map: keep(meadowSkyTex()), side: THREE.BackSide, fog: false, depthWrite: false })));
  sky.renderOrder = -10; sky.frustumCulled = false; sky.rotation.x = -0.22; disposables.push(sky.geometry);

  // ---- drifting pink-white petals (one Points draw) ----
  const MOTES = o.light ? 24 : 40, motePos = new Float32Array(MOTES * 3), seeds: number[] = [];
  for (let i = 0; i < MOTES; i++) { seeds.push((i * 12.9898) % 6.283); motePos.set([(Math.random() - 0.5) * 14, Math.random() * 7, 12 - Math.random() * 30], i * 3); }
  const mg = keep(new THREE.BufferGeometry()); mg.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const mm = keep(o.decorate(new THREE.PointsMaterial({ color: '#fbdde6', size: 0.13, sizeAttenuation: true, transparent: true, opacity: 0.85, depthWrite: false }), 'gmote'));
  group.add(Object.assign(new THREE.Points(mg, mm), { frustumCulled: false }));

  const update = (t: number) => {
    swayT.value = t;
    for (let i = 0; i < MOTES; i++) { motePos[i * 3 + 1] -= 0.0045 + (i % 5) * 0.0007; if (motePos[i * 3 + 1] < 0.2) motePos[i * 3 + 1] = 7; motePos[i * 3] += Math.sin(t * 0.6 + seeds[i]) * 0.004 + 0.0015; }
    mg.attributes.position.needsUpdate = true;
  };
  const tris = () => { let n = 0; group.traverse((ob) => { const m = ob as THREE.Mesh; if (m.isMesh && m.visible) { const g = m.geometry; n += (g.index ? g.index.count / 3 : g.attributes.position.count / 3) * ((m as unknown as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1); } }); return Math.round(n); };
  void o.area;
  return { group, sky, update, tris, dispose: () => { gone = true; group.removeFromParent(); for (const d of disposables) d.dispose(); } };
}
