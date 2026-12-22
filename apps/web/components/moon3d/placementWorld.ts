import * as THREE from 'three';
import type { Solid } from '@/lib/meadow/world';
import { SPOTS, VISIBLE, itemById, itemPose, itemSolid, type Catalog, type CatalogItem, type PlacedItem } from '@/lib/moon3d/itemPlacement';
import type { PlacementController } from '@/lib/moon3d/placementController';
import { toonMat, canvasTex, rng } from './paint';
import { SHAPES } from './placementItems';
import { loadItemGlb, loadedItem } from './placementGlb';

/**
 * The placed items in the Moon plaza (design/spec/moon-core/PLACEMENT.md), behind ?place=1:
 *  - one INSTANCED mesh per catalog item kind (one draw per kind in use, never more than the catalog's size), ONE shared toon material (vertex colours, no texture), the plaza's globe bend;
 *  - at most VISIBLE.totalMax instances drawn (own first, then the nearest 3 of friends'), nothing beyond VISIBLE.cullR from the hero;
 *  - a soft blob shadow per item through the world's shared shadow batch, a walk collider (`solids`) for every drawn item with a footprint;
 *  - in edit mode, one hand-painted ring per spot (one instanced draw of 8 quads, one 128 px canvas texture) and tap hit-testing on the spots and on the items.
 * The world owns the frame: it calls `frame(t, dt, hero)` once per frame and `tap(x, y)` from its pointer-up (canvas pixels; true = consumed).
 */
export type PlaceWorldOpts = {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  decorate: <M extends THREE.Material>(m: M, key: string) => M;
  controller: PlacementController;
  catalog: Catalog;
  /** the world's walk colliders (Jupiter units); items add and remove their own */
  solids: Solid[];
  /** HERO_H (Jupiter units per avatar height) and the walker's radius (avatar heights) */
  hero: number; walkerR: number;
  shadow: (x: number, z: number, sx: number, sz?: number) => void;
  /** a world point (avatar heights, unbent) as the bend draws it, in canvas pixels; z < 1 = in front of the camera */
  project: (x: number, y: number, z: number) => { x: number; y: number; z: number };
  reduced: boolean;
};
export type PlaceWorld = {
  group: THREE.Group;
  frame: (t: number, dt: number, hero: { x: number; z: number }) => void;
  tap: (sx: number, sy: number) => boolean;
  stats: () => { drawn: number; kinds: number; tris: number; solids: number; ringsOn: boolean; /** the walk colliders in avatar heights (tests) */ colliders: { x: number; z: number; r: number }[] };
  /** small transparent PNG data URLs of every catalog item (rendered once through the world's renderer, cached) */
  previews: () => Promise<Record<string, string>>;
  dispose: () => void;
};

/** the hand-painted ring (a wobbly dashed brush circle and a small plus): white on transparent, tinted per instance */
function ringTexture(): THREE.CanvasTexture {
  return canvasTex(128, 128, (g, w, h) => {
    const r = rng(5);
    g.clearRect(0, 0, w, h);
    g.lineCap = 'round'; g.strokeStyle = '#ffffff'; g.fillStyle = '#ffffff';
    const R = 52;
    for (let pass = 0; pass < 2; pass++) {
      g.lineWidth = pass ? 4 : 6.5; g.globalAlpha = pass ? 0.7 : 1;
      let a = r() * 6.28;
      for (let k = 0; k < 14; k++) {
        const len = 0.3 + r() * 0.08, jit = (r() - 0.5) * 3;
        g.beginPath();
        for (let i = 0; i <= 8; i++) { const aa = a + (len * i) / 8, rr = R + jit + Math.sin(aa * 3 + pass) * 1.6; const x = w / 2 + Math.cos(aa) * rr, y = h / 2 + Math.sin(aa) * rr; i ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
        a += len + 0.14;
      }
    }
    g.globalAlpha = 1; g.lineWidth = 6;
    g.beginPath(); g.moveTo(w / 2 - 12, h / 2 + 1); g.lineTo(w / 2 + 12, h / 2 - 1); g.moveTo(w / 2 + 1, h / 2 - 12); g.lineTo(w / 2 - 1, h / 2 + 12); g.stroke();
  });
}

const segDist = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, t = L2 < 1e-6 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
};

export function createPlacementWorld(o: PlaceWorldOpts): PlaceWorld {
  const group = new THREE.Group();
  group.name = 'moon-placement';
  o.scene.add(group);
  const { controller: ctl, catalog } = o;
  const mat = o.decorate(toonMat({ vertexColors: true }), 'place');
  type Kind = { item: CatalogItem; mesh: THREE.InstancedMesh; tris: number; mat: THREE.Material };
  const kinds = new Map<string, Kind>();
  const texMats: THREE.Material[] = [];
  const asked = new Set<string>();
  /** generated items: start the GLB load once (all of them at creation); the world redraws when one arrives */
  const ask = (it: CatalogItem) => {
    if (SHAPES[it.shape] || it.source === 'builtin' || asked.has(it.id)) return;
    asked.add(it.id);
    loadItemGlb(it.shape).then(() => { dirty = true; }, () => { /* not drawn */ });
  };
  const kindOf = (it: CatalogItem): Kind | null => {
    let k = kinds.get(it.id);
    if (k) return k;
    let geo: THREE.BufferGeometry, kmat: THREE.Material = mat;
    const make = SHAPES[it.shape] as (() => THREE.BufferGeometry) | undefined;
    if (make) geo = make();
    else {
      const li = it.source === 'generated' ? loadedItem(it.shape) : null;
      if (!li) { ask(it); return null; } // a generated item whose model is not loaded yet: not drawn (it is drawn as soon as the GLB arrives)
      geo = li.geo;
      kmat = o.decorate(toonMat({ map: li.map }), 'placetex');
      texMats.push(kmat);
    }
    const mesh = new THREE.InstancedMesh(geo, kmat, VISIBLE.totalMax);
    mesh.frustumCulled = false; mesh.count = 0; mesh.name = `place-${it.id}`;
    group.add(mesh);
    k = { item: it, mesh, tris: geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3, mat: kmat };
    kinds.set(it.id, k);
    return k;
  };
  for (const it of catalog) ask(it);

  // ---- the spot rings (edit mode only) ----
  const ringTex = ringTexture();
  const ringGeo = new THREE.PlaneGeometry(1, 1); ringGeo.rotateX(-Math.PI / 2);
  const ringMat = o.decorate(new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, color: '#ffffff' }), 'placering');
  const rings = new THREE.InstancedMesh(ringGeo, ringMat, SPOTS.length);
  rings.frustumCulled = false; rings.renderOrder = 2; rings.visible = false; rings.name = 'place-rings';
  rings.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(SPOTS.length * 3), 3);
  group.add(rings);

  // ---- state mirrored from the controller ----
  type Slot = { p: PlacedItem; it: CatalogItem; k: Kind; idx: number; x: number; z: number; yaw: number; s: number; ph: number };
  let slots: Slot[] = [];
  const mySolids = new Map<string, Solid>();
  let lastHero = { x: 1e9, z: 1e9 }, dirty = true;
  let ringsOn = false;
  const unsub = ctl.subscribe(() => { dirty = true; });
  const m4 = new THREE.Matrix4(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3(), e3 = new THREE.Euler();
  const UP = new THREE.Vector3(0, 1, 0);

  function sync(hero: { x: number; z: number }) {
    const drawn = ctl.drawn(hero);
    const cnt = new Map<string, number>();
    slots = [];
    for (const p of drawn) {
      const it = itemById(catalog, p.item), pose = it && itemPose(p, it);
      const k = it && kindOf(it);
      if (!it || !pose || !k) continue;
      const idx = cnt.get(it.id) ?? 0;
      cnt.set(it.id, idx + 1);
      slots.push({ p, it, k, idx, x: pose.x, z: pose.z, yaw: pose.yaw, s: pose.s, ph: (p.spot.charCodeAt(1) * 1.7) % 6.28 });
    }
    for (const k of kinds.values()) k.mesh.count = cnt.get(k.item.id) ?? 0;
    // colliders: drawn items with a footprint (an item that is hidden again leaves the list)
    const want = new Map<string, Solid>();
    for (const sl of slots) { const c = itemSolid(sl.p, sl.it, o.walkerR, o.hero); if (c) want.set(sl.p.spot + ':' + sl.p.item, c); }
    for (const [key, c] of mySolids) if (!want.has(key)) { const i = o.solids.indexOf(c); if (i >= 0) o.solids.splice(i, 1); mySolids.delete(key); }
    for (const [key, c] of want) if (!mySolids.has(key)) { o.solids.push(c); mySolids.set(key, c); }
    dirty = false;
  }
  const idle = (sl: Slot, t: number) => {
    // a tiny painted idle (reduced motion: none): sway = a slow lean about the base, bob = a hair of lift, spin = a slow turn
    let rx = 0, rz = 0, dy = 0, yaw = sl.yaw;
    if (!o.reduced) {
      if (sl.it.anim === 'sway') { rx = 0.04 * Math.sin(t * 0.9 + sl.ph); rz = 0.05 * Math.sin(t * 0.7 + sl.ph * 2); }
      else if (sl.it.anim === 'bob') dy = 0.025 * (1 + Math.sin(t * 1.4 + sl.ph));
      else if (sl.it.anim === 'spin') yaw += t * 0.35 + sl.ph;
    }
    qa.setFromAxisAngle(UP, yaw);
    if (rx || rz) { qb.setFromEuler(e3.set(rx, 0, rz)); qa.multiply(qb); }
    m4.compose(p3.set(sl.x, dy, sl.z), qa, s3.setScalar(sl.s));
    sl.k.mesh.setMatrixAt(sl.idx, m4);
  };

  const COL_EMPTY = new THREE.Color('#7a5638'), COL_FULL = new THREE.Color('#c2ac92'), COL_SEL = new THREE.Color('#e0798f');
  function frame(t: number, _dt: number, hero: { x: number; z: number }) {
    const edit = ctl.state().edit;
    if (dirty || Math.hypot(hero.x - lastHero.x, hero.z - lastHero.z) > 0.8) { lastHero = { x: hero.x, z: hero.z }; sync(hero); }
    for (const sl of slots) {
      idle(sl, t);
      const r = Math.max(sl.it.footprintR * sl.s, 0.16);
      o.shadow(sl.x, sl.z, r * 2.3, r * 2.0);
    }
    for (const k of kinds.values()) k.mesh.instanceMatrix.needsUpdate = true;
    if (edit !== ringsOn) { ringsOn = edit; rings.visible = edit; }
    if (edit) {
      const sel = ctl.state().sheet?.spot, full = new Set(slots.map((s) => s.p.spot));
      SPOTS.forEach((sp, i) => {
        const pulse = o.reduced ? 1 : 1 + 0.035 * Math.sin(t * 2.1 + i * 1.3);
        const d = sp.r * 2.15 * pulse * (sel === sp.id ? 1.1 : 1);
        m4.compose(p3.set(sp.x, 0.03, sp.z), qa.setFromAxisAngle(UP, i * 0.9), s3.set(d, 1, d));
        rings.setMatrixAt(i, m4);
        rings.setColorAt(i, sel === sp.id ? COL_SEL : full.has(sp.id) ? COL_FULL : COL_EMPTY);
      });
      rings.instanceMatrix.needsUpdate = true;
      if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
    }
  }

  /** a tap (canvas pixels): in edit mode a hit on a spot or on its item opens that spot's sheet; with a sheet open any other tap closes it; true = the tap is used up */
  function tap(sx: number, sy: number): boolean {
    const st = ctl.state();
    if (!st.edit) return false;
    let best: { id: string; d: number } | null = null;
    for (const sp of SPOTS) {
      const b = o.project(sp.x, 0.03, sp.z), e = o.project(sp.x + sp.r, 0.03, sp.z);
      if (b.z >= 1) continue;
      const slot = slots.find((s) => s.p.spot === sp.id);
      const rpx = Math.max(Math.hypot(e.x - b.x, e.y - b.y), 26);
      let d = Math.hypot(b.x - sx, b.y - sy);
      if (slot) { const top = o.project(sp.x, slot.it.height * slot.s, sp.z); d = Math.min(d, segDist(sx, sy, b.x, b.y, top.x, top.y)); }
      const score = d / rpx;
      if (score < 1.1 && (!best || score < best.d)) best = { id: sp.id, d: score };
    }
    if (best) { ctl.openSheet(best.id); return true; }
    if (st.sheet) { ctl.closeSheet(); return true; }
    return false;
  }

  // ---- previews of the catalog (drawn once, with the world's own renderer, into a small target) ----
  let prev: Promise<Record<string, string>> | null = null;
  function previews(): Promise<Record<string, string>> {
    prev ??= (async () => {
      const out: Record<string, string> = {};
      const N = 144;
      const rt = new THREE.WebGLRenderTarget(N, N, { samples: 4 });
      rt.texture.colorSpace = THREE.SRGBColorSpace;
      const sc = new THREE.Scene();
      sc.add(new THREE.AmbientLight('#ffffff', 1.7));
      const sun = new THREE.DirectionalLight('#fff4e0', 2.0); sun.position.set(-6, 10, 7); sc.add(sun);
      const pm = toonMat({ vertexColors: true });
      const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
      const buf = new Uint8Array(N * N * 4), cv = document.createElement('canvas'); cv.width = cv.height = N;
      const g = cv.getContext('2d')!, img = g.createImageData(N, N);
      const prevRT = o.renderer.getRenderTarget(), prevClear = new THREE.Color(), prevAlpha = o.renderer.getClearAlpha();
      o.renderer.getClearColor(prevClear);
      o.renderer.setClearColor(0xffffff, 0);
      for (const it of catalog) {
        const make = SHAPES[it.shape] as (() => THREE.BufferGeometry) | undefined;
        let geo: THREE.BufferGeometry, pmat: THREE.Material = pm;
        if (make) geo = make();
        else {
          if (it.source !== 'generated') continue;
          try { const li = await loadItemGlb(it.shape); geo = li.geo; pmat = toonMat({ map: li.map }); } catch { continue; }
        }
        const mesh = new THREE.Mesh(geo, pmat);
        sc.add(mesh);
        const bb = geo.boundingBox!, h = bb.max.y, w = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z), R = Math.max(h, w) * 0.62 + 0.05;
        cam.position.set(R * 1.7, h * 0.5 + R * 0.75, R * 2.6).multiplyScalar(1.05); cam.lookAt(0, h * 0.48, 0);
        cam.fov = 2 * Math.atan(R / cam.position.length()) * (180 / Math.PI) * 1.18; cam.updateProjectionMatrix();
        o.renderer.setRenderTarget(rt); o.renderer.clear(); o.renderer.render(sc, cam);
        o.renderer.readRenderTargetPixels(rt, 0, 0, N, N, buf);
        for (let y = 0; y < N; y++) img.data.set(buf.subarray((N - 1 - y) * N * 4, (N - y) * N * 4), y * N * 4);
        g.putImageData(img, 0, 0);
        out[it.id] = cv.toDataURL('image/png');
        sc.remove(mesh); if (make) geo.dispose(); if (pmat !== pm) pmat.dispose();
      }
      o.renderer.setRenderTarget(prevRT); o.renderer.setClearColor(prevClear, prevAlpha);
      rt.dispose(); pm.dispose();
      return out;
    })();
    return prev;
  }

  return {
    group, frame, tap, previews,
    stats: () => ({ drawn: slots.length, kinds: [...kinds.values()].filter((k) => k.mesh.count > 0).length, tris: slots.reduce((s, sl) => s + sl.k.tris, 0), solids: mySolids.size, ringsOn, colliders: [...mySolids.values()].map((c) => ({ x: c.x / o.hero, z: c.z / o.hero, r: c.r / o.hero })) }),
    dispose() {
      unsub();
      for (const c of mySolids.values()) { const i = o.solids.indexOf(c); if (i >= 0) o.solids.splice(i, 1); }
      mySolids.clear();
      for (const k of kinds.values()) { if (SHAPES[k.item.shape]) k.mesh.geometry.dispose(); k.mesh.dispose(); }
      for (const m of texMats) m.dispose();
      ringGeo.dispose(); ringMat.dispose(); ringTex.dispose(); rings.dispose(); mat.dispose();
      o.scene.remove(group);
    },
  };
}
