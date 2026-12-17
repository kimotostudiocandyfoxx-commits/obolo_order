'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { BEND, bendCompile } from '@/lib/trip3d/bend';
import { bendPoint } from '@/lib/trip3d/lens';
import { CATEGORIES } from '@/lib/trip3d/categoryTrees';
import type { SphereTripState } from '@/lib/trip3d/engineSphere';
import { catStrokeMaterial, limbGeometry, makeCrownStrokes, makeStrokeAtlas, paintCompile, trunkGeometry } from '@/lib/trip3d/paint';
import type { TripSkin } from '@/lib/trip3d/skins';
import { cardMaterial, makeWatercolorAtlas } from '@/lib/trip3d/ambient';
import { G3D_URLS, WC, g3dNear, type TreeLook } from '@/lib/trip3d/treeStyle';
import { meshTreeMaterial } from '@/lib/trip3d/ambient';
import { useTreeGlbs } from './treeGlb';
import { CATEGORIES as CATS2 } from '@/lib/trip3d/categoryTrees';
import { makeBlobTex } from '@/lib/trip3d/ambient';
import { localYaw, offsetDir, toLocal } from '@/lib/trip3d/world';
import { drawTag } from './spriteAvatar';

/**
 * The category trees of the simple Jupiter (client 2026-12-17): radially symmetric stylised trees — a lathe trunk (three shape
 * families, painted bark) under a round crown of instanced brush strokes with a dark core, hanging ornaments in the category's colour
 * — so the look never changes as you move round them. They GROW from below in ~1 s (ink strokes sweep up the trunk, the trunk forms,
 * the crown's strokes pop in one by one) and dissolve stroke by stroke. All instanced: 3 trunk families + core + strokes + ornaments
 * + the ink + the name tags are a handful of draw calls however many trees there are (≤ 16).
 */
export type TreeApi = { pickTree: (clientX: number, clientY: number) => number | null };

const MAX = 16;
const CARD_SRC = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((k) => `/lab/trip-jupiter/trees/tree-${k}.webp`);
/** the dominant hue (deg) of each picture, for choosing the nearest one */
const CARD_HUE = [75, 275, 185, 12, 210, 345, 95, 22];
/** the watercolour splat trees (multicolour: only a small hue turn per category) */
const SPLAT_SRC = ['a', 'b', 'c'].map((k) => `/lab/trip-jupiter/trees/splat-${k}.webp`);
const ORN_ON: boolean = JSON.parse('false'); // the round glowing dots are gone (client R108)
const G3D_TURN = 0; // tuned by frames: the model's door vs +z
const MAXC = MAX * 4; // crown parts: the main crown + up to 3 lobes per tree
const LOBES = [2, 3, 1, 2, 3, 2, 1, 3, 2, 1, 3, 2];
const NTAG = 12;
const INK = ['#2d3a8c', '#4a63b8', '#1d2358', '#6b86d0', '#c0453a', '#e0a040'];
const smooth = (a: number, b: number, v: number) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

export function CategoryTrees({ st, skin, lo, treeApi, look, slot }: { st: SphereTripState; skin: TripSkin; lo: boolean; treeApi: MutableRefObject<TreeApi | null>; look: TreeLook; /** ?trees=mix: this instance draws only the categories with index % n === k */ slot?: { k: number; n: number } }) {
  const { camera, gl, scene } = useThree();
  const R = skin.sphere!.R;
  const FAR = lo ? 90 : skin.sphere!.view;
  const wc = look === 'petal' || look === 'dab' || look === 'hybrid' ? WC[look] : null;
  const atlas = useMemo(() => (wc ? makeWatercolorAtlas() : makeStrokeAtlas()), [wc]);
  const strokeGeo = useMemo(() => {
    const g = (wc ? makeCrownStrokes(lo ? Math.round(wc.main.n * 0.6) : wc.main.n, 31, wc.main.size, wc.main.cells[0], wc.main.cells[1]) : makeCrownStrokes(lo ? 160 : 360, 31, 0.066)) as THREE.BufferGeometry;
    g.setAttribute('aC0', new THREE.InstancedBufferAttribute(new Float32Array(MAXC * 3), 3));
    g.setAttribute('aC2', new THREE.InstancedBufferAttribute(new Float32Array(MAXC * 3), 3));
    g.setAttribute('aGrow', new THREE.InstancedBufferAttribute(new Float32Array(MAXC), 1));
    return g;
  }, [lo, wc]);
  // multi-scale strokes (look b): extra layers of ever smaller strokes over every crown part; they share the main layer's per-part
  // attributes (palette, growth), so one part index feeds all layers; near trees get the finest layers (instances are sorted near first)
  const layerOn = useMemo(() => { try { const l = new URLSearchParams(window.location.search).get('look') ?? 'all'; return l === 'all' || l === 'b'; } catch { return false; } }, []);
  const LAYERS = useMemo(() => (wc ? wc.layers.map((l, i) => ({ n: lo ? Math.round(l.n * 0.6) : l.n, size: l.size, seed: 41 + i * 2, near: l.near, cells: l.cells })) : lo ? [{ n: 220, size: 0.05, seed: 41, near: 1e9 }, { n: 380, size: 0.03, seed: 43, near: 55 }] : [{ n: 300, size: 0.052, seed: 41, near: 1e9 }, { n: 620, size: 0.03, seed: 43, near: 70 }, { n: 1000, size: 0.017, seed: 47, near: 38 }]).map((l) => ({ ...l, cells: ('cells' in l ? (l as { cells: [number, number] }).cells : [0, 4]) as [number, number] })), [lo, wc]);
  const layerGeos = useMemo(() => LAYERS.map((l) => {
    const g = makeCrownStrokes(l.n, l.seed, l.size, l.cells[0], l.cells[1]) as THREE.BufferGeometry;
    for (const a of ['aC0', 'aC2', 'aGrow']) g.setAttribute(a, strokeGeo.attributes[a]);
    return g;
  }), [LAYERS, strokeGeo]);
  const layerRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const blobTex = useMemo(() => makeBlobTex(), []);
  const shadowRef = useRef<THREE.InstancedMesh>(null);
  // painted-illustration trees (R108 feedback): one picture per slot, hue-shifted per category
  const g3d = look === 'g3d';
  const cardMode = look === 'card' || look === 'splat' || g3d;
  const srcs = look === 'splat' ? SPLAT_SRC : CARD_SRC;
  const cardRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const cardGeos = useMemo(() => srcs.map(() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.translate(0, 0.5, 0);
    g.setAttribute('aHue', new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 1));
    g.setAttribute('aGrow', new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 1));
    g.setAttribute('aHide', new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 1));
    return g;
  }), [srcs]);
  // g3d: the real 3D trees (5k tris each) near, the painted card far; mesh instances share the card's per-instance hue / grow / fade attributes
  const glbs = useTreeGlbs(G3D_URLS, g3d, -Math.PI / 2);
  const meshRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const meshParts = useMemo(() => glbs.map((p) => {
    if (!p) return null;
    const geo = p.geo.clone();
    const n = geo === null ? 0 : MAX * 2;
    for (const a of ['aHue', 'aGrow', 'aHide']) geo.setAttribute(a, new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
    return { geo, mat: p.map ? meshTreeMaterial(p.map, new THREE.Color(skin.fog), FAR * 0.9, FAR * 1.6) : null };
  }), [glbs, skin.fog, FAR]);
  const cardMats = useMemo(() => srcs.map((src) => cardMaterial(src, new THREE.Color(skin.fog), FAR * 0.9, FAR * 1.6)), [skin.fog, FAR, srcs]);
  // which picture a category takes (the one whose own hue is nearest, neighbours differ) and how far its hue turns
  const { cardPic, cardHue } = useMemo(() => {
    const hueOf = (hex: string) => { const c = new THREE.Color(hex); const o = { h: 0, s: 0, l: 0 }; c.getHSL(o); return o.h * 360; };
    const pic: number[] = [];
    const hue: number[] = [];
    CATEGORIES.forEach((cat, i) => {
      if (look === 'splat') { pic.push(i % SPLAT_SRC.length); hue.push(((((i * 53) % 100) - 50) * Math.PI) / 180); return; }
      const th = hueOf(cat.crown[1]);
      let best = 0, bd = 1e9;
      CARD_HUE.forEach((bh, j) => { let d = Math.abs(((th - bh + 540) % 360) - 180); d += ((i + j) % 3) * 12; if (d < bd) (bd = d), (best = j); });
      pic.push(best);
      const rot = ((th - CARD_HUE[best] + 540) % 360) - 180;
      hue.push((Math.max(-70, Math.min(70, rot)) * Math.PI) / 180);
    });
    return { cardPic: pic, cardHue: hue };
  }, [look]);
  const strokeMat = useMemo(() => catStrokeMaterial(atlas, new THREE.Color(skin.fog), FAR * 0.9, FAR * 1.6), [atlas, skin.fog, FAR]);
  const limbGeo = useMemo(() => limbGeometry({ thick: wc ? wc.limb : 1 }), [wc]);
  const limbRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => { (strokeMat.uniforms.uWc as { value: number }).value = wc ? 1 : 0; }, [strokeMat, wc]);
  const trunkGeos = useMemo(() => [0, 1, 2].map(trunkGeometry), []);
  const trunkMat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    m.onBeforeCompile = paintCompile;
    m.customProgramCacheKey = () => 'painttrunk';
    return m;
  }, []);
  const limbMat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, vertexColors: true });
    m.onBeforeCompile = paintCompile;
    m.customProgramCacheKey = () => 'paintlimb';
    return m;
  }, []);
  const coreGeo = useMemo(() => {
    const g = new THREE.SphereGeometry(1, 14, 10);
    const n = g.attributes.normal as THREE.BufferAttribute;
    const cols = new Float32Array(n.count * 3);
    for (let i = 0; i < n.count; i++) {
      const v = 0.5 + 0.55 * Math.pow(n.getY(i) * 0.5 + 0.5, 1.2);
      cols.set([v, v, v], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return g;
  }, []);
  const coreMat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true });
    m.onBeforeCompile = bendCompile;
    m.customProgramCacheKey = () => 'bendcat';
    return m;
  }, []);
  const ornGeo = useMemo(() => new THREE.IcosahedronGeometry(1, 1), []);
  const ornMat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff });
    m.onBeforeCompile = bendCompile;
    m.customProgramCacheKey = () => 'bendorn';
    return m;
  }, []);
  const inkGeo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const inkTex = useMemo(() => {
    const t = new THREE.TextureLoader().load('/brushui/trail-0.webp');
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const inkMat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ map: inkTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
    m.onBeforeCompile = bendCompile;
    m.customProgramCacheKey = () => 'bendink';
    return m;
  }, [inkTex]);
  const tagTex = useMemo(() => Array.from({ length: NTAG }, () => { const c = document.createElement('canvas'); c.width = 256; c.height = 80; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }), []);
  const tagMats = useMemo(() => tagTex.map((tx) => { const m = new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, fog: false }); m.onBeforeCompile = bendCompile; m.customProgramCacheKey = () => 'bendcattag'; return m; }), [tagTex]);
  const tagTxt = useRef<string[]>([]);
  const tagMesh = useRef<(THREE.Mesh | null)[]>([]);
  const trunkRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const coreRef = useRef<THREE.InstancedMesh>(null);
  const strokeRef = useRef<THREE.InstancedMesh>(null);
  const ornRef = useRef<THREE.InstancedMesh>(null);
  const inkRef = useRef<THREE.InstancedMesh>(null);
  const ORN_MAX = MAX * 16;
  const INK_MAX = MAX * 14;
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), s: new THREE.Vector3(), p: new THREE.Vector3(), c: new THREE.Color(), c0: new THREE.Color(), c2: new THREE.Color(), white: new THREE.Color(1, 1, 1), e: new THREE.Euler(0, 0, 0, 'YXZ'), v: new THREE.Vector3(), tl: { x: 0, z: 0, arc: 0 }, tl2: { x: 0, z: 0, arc: 0 } }), []);
  const Y = useMemo(() => new THREE.Vector3(0, 1, 0), []);

  useEffect(() => () => {
    atlas.dispose(); strokeGeo.dispose(); strokeMat.dispose(); trunkGeos.forEach((g) => g.dispose()); trunkMat.dispose(); coreGeo.dispose(); coreMat.dispose(); ornGeo.dispose(); ornMat.dispose(); inkGeo.dispose(); inkTex.dispose(); inkMat.dispose(); tagTex.forEach((t) => t.dispose()); tagMats.forEach((m) => m.dispose());
  }, [atlas, strokeGeo, strokeMat, trunkGeos, trunkMat, coreGeo, coreMat, ornGeo, ornMat, inkGeo, inkTex, inkMat, tagTex, tagMats]);

  // the pick used by the page: a tap on a tree (butterflies are tried first by the page)
  useEffect(() => {
    treeApi.current = {
      pickTree: (cx, cy) => {
        const rect = gl.domElement.getBoundingClientRect();
        const ndcX = ((cx - rect.left) / rect.width) * 2 - 1;
        const ndcY = -((cy - rect.top) / rect.height) * 2 + 1;
        const th = Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360);
        let best: number | null = null;
        let bd = 1e9;
        for (const t of st.trees) {
          if (t.k < 0.5 || t.state === 'dying') continue;
          const L = toLocal(st.frame, t.dir, R, tmp.tl);
          const bp = bendPoint(0, 0, L.x, t.h * 0.62, L.z, BEND.radius.value);
          const p = tmp.v.set(bp[0], bp[1], bp[2]).project(camera);
          if (p.z > 1) continue;
          const d3 = Math.hypot(L.x - camera.position.x, t.h * 0.62 - camera.position.y, L.z - camera.position.z);
          const rN = Math.max(0.12, (t.r * 1.15) / (Math.max(8, d3) * th));
          const d = Math.hypot((p.x - ndcX) * (rect.width / rect.height), p.y - ndcY);
          if (d < rN && d < bd) (bd = d), (best = t.uid);
        }
        return best;
      },
    };
    return () => { treeApi.current = null; };
  }, [treeApi, gl, camera, st, R, tmp]);

  useFrame(() => {
    const t = st.t;
    const fog = scene.fog as THREE.Fog | null;
    if (fog) {
      strokeMat.uniforms.uFogC.value.copy(fog.color);
      strokeMat.uniforms.uFogNF.value.set(fog.near, fog.far);
    }
    const cnt = [0, 0, 0];
    const cardCnt = CARD_SRC.map(() => 0);
    const meshCnt = [0, 0, 0];
    let nStroke = 0, nCore = 0, nOrn = 0, nInk = 0, nTag = 0, nLimb = 0, nShadow = 0;
    const c0 = strokeGeo.attributes.aC0 as THREE.InstancedBufferAttribute;
    const c2 = strokeGeo.attributes.aC2 as THREE.InstancedBufferAttribute;
    const gr = strokeGeo.attributes.aGrow as THREE.InstancedBufferAttribute;
    const cam = camera.position;
    // My Tree as a tree of the same look (watercolour variants): a giant one with its own colour zones (the pushed categories' colours, else gold / pink / teal)
    const homeTree = wc && !slot ? { uid: -1, cat: 0, dir: st.world.home().dir, h: 60, r: 25, k: 1, state: 'live', pushed: false, born: 0, nextFill: 0 } : null;
    const zoneCols = ['#d86a9a', '#e8b64a', '#3aa89a'];
    const pushedCols = st.pushed.map((p) => CATS2.find((c) => c.id === p.categoryId)?.crown[1]).filter(Boolean) as string[];
    const homeCat = { ...CATEGORIES[0], crown: [0, 1, 2].map((i) => pushedCols[i] ?? zoneCols[i]) as [string, string, string] };
    const order = (homeTree ? [homeTree as unknown as (typeof st.trees)[number], ...st.trees] : slot ? st.trees.filter((t) => t.cat % slot.n === slot.k) : st.trees).map((tr) => { const l = toLocal(st.frame, tr.dir, R, tmp.tl); return { tr, d: Math.hypot(l.x - cam.x, l.z - cam.z) }; }).sort((a, b) => a.d - b.d);
    const nearN = LAYERS.map(() => 0);
    for (const { tr } of order) {
      if (nStroke + 4 > MAXC) break;
      const L = toLocal(st.frame, tr.dir, R, tmp.tl);
      const dist = Math.hypot(L.x - cam.x, L.z - cam.z);
      if (dist > FAR + 40) continue;
      const yawFix = localYaw(st.frame, tr.dir, R);
      const isHome = tr.uid === -1;
      const cat = isHome ? homeCat : CATEGORIES[tr.cat];
      const k = tr.k;
      const kt = smooth(0, 0.55, k);
      const kc = smooth(0.25, 1, k);
      const H = tr.h;
      const fam = cat.trunk;
      const tIm = trunkRefs.current[fam];
      if (!cardMode && tIm && cnt[fam] < MAX) {
        const s = Math.max(0.01, H * 0.64 * kt);
        tmp.p.set(L.x, 0, L.z);
        tmp.q.setFromAxisAngle(Y, tr.uid * 1.3 + yawFix);
        tmp.s.set(s * (wc ? wc.trunk * (isHome ? 1.5 : 1) : 1), s, s * (wc ? wc.trunk * (isHome ? 1.5 : 1) : 1));
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        tIm.setMatrixAt(cnt[fam], tmp.m);
        tIm.setColorAt(cnt[fam], wc ? tmp.c.set('#5a4636') : tmp.c.set(cat.crown[0]).lerp(tmp.white, 0.78));
        cnt[fam]++;
      }
      const ry = H * 0.26;
      const cy = H * 0.76 * (0.55 + 0.45 * kt);
      const rr = tr.r;
      if (!cardMode && limbRef.current && nLimb < MAX) {
        tmp.p.set(L.x, 0, L.z);
        tmp.q.setFromAxisAngle(Y, tr.uid * 2.1 + yawFix);
        tmp.s.set(Math.max(0.01, rr * kc), Math.max(0.01, H * kt), Math.max(0.01, rr * kc));
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        limbRef.current.setMatrixAt(nLimb, tmp.m);
        limbRef.current.setColorAt(nLimb, wc ? tmp.c.set('#4a3a2c') : tmp.c.set(1, 1, 1));
        nLimb++;
      }
      if (!cardMode && strokeRef.current) {
        const nl = LOBES[tr.cat % LOBES.length];
        tmp.c0.set(cat.crown[0]);
        tmp.c2.set(cat.crown[2]);
        const qy = tr.uid * 2.1 + yawFix;
        const cq = Math.cos(qy), sq = Math.sin(qy);
        for (let j = 0; j <= nl; j++) {
          // part 0 = the main crown; the lobes sit over the ends of three of the six limbs (same azimuths as limbGeometry), so every part is fed by a limb
          let ox = 0, oz = 0, sc = nl ? 0.86 : 1, dy = 0;
          if (j > 0) {
            const a = (((j - 1) * 2 + (tr.cat & 1)) / 6) * Math.PI * 2;
            const ca = Math.cos(a) * 0.46 * rr * kc, sa = Math.sin(a) * 0.46 * rr * kc;
            ox = ca * cq + sa * sq;
            oz = -ca * sq + sa * cq;
            sc = 0.6;
            dy = -ry * kc * (0.1 + 0.18 * (j % 2));
          }
          tmp.p.set(L.x + ox, cy + dy, L.z + oz);
          tmp.q.setFromAxisAngle(Y, qy + j * 1.7);
          tmp.s.set(Math.max(0.01, rr * kc * sc), Math.max(0.01, ry * kc * (j ? 0.78 : 1)), Math.max(0.01, rr * kc * sc));
          tmp.m.compose(tmp.p, tmp.q, tmp.s);
          strokeRef.current.setMatrixAt(nStroke, tmp.m);
          strokeRef.current.setColorAt(nStroke, tmp.c.set(cat.crown[1]));
          c0.setXYZ(nStroke, tmp.c0.r, tmp.c0.g, tmp.c0.b);
          c2.setXYZ(nStroke, tmp.c2.r, tmp.c2.g, tmp.c2.b);
          gr.setX(nStroke, k + (isHome ? 10 : 0));
          nStroke++;
          if (coreRef.current && nCore < MAXC && (!wc || wc.core)) {
            tmp.s.multiply(tmp.v.set(0.8, 0.78, 0.8));
            tmp.m.compose(tmp.p, tmp.q, tmp.s);
            coreRef.current.setMatrixAt(nCore, tmp.m);
            coreRef.current.setColorAt(nCore, wc ? tmp.c.set(cat.crown[1]).lerp(tmp.white, 0.5) : tmp.c.set(cat.crown[0]).multiplyScalar(1.15));
            nCore++;
          }
        }
        LAYERS.forEach((l, li) => { if (dist < l.near) nearN[li] = nStroke; });
      }
      if (cardMode) {
        // the painted illustration tree: two crossed world-fixed planes (never a billboard), hue-shifted toward the category's colour, grown from the ground up
        const pic = cardPic[tr.cat];
        const geo = cardGeos[pic];
        const n = cardCnt[pic];
        if (geo && n + 2 <= MAX * 2) {
          const ht = H * 1.18 * (0.35 + 0.65 * smooth(0, 0.6, k));
          const ha = geo.attributes.aHue as THREE.InstancedBufferAttribute, ga = geo.attributes.aGrow as THREE.InstancedBufferAttribute;
          const near3 = g3d ? g3dNear(dist, false) : 0;
          const hideA = geo.attributes.aHide as THREE.InstancedBufferAttribute;
          for (let c = 0; c < 2; c++) {
            tmp.p.set(L.x, 0, L.z);
            tmp.q.setFromAxisAngle(Y, tr.uid * 2.1 + yawFix + c * Math.PI * 0.5);
            tmp.s.set(ht, ht, ht);
            tmp.m.compose(tmp.p, tmp.q, tmp.s);
            cardRefs.current[pic]!.setMatrixAt(n + c, tmp.m);
            ha.setX(n + c, cardHue[tr.cat]);
            ga.setX(n + c, k);
            hideA.setX(n + c, near3);
          }
          if (g3d && near3 > 0.02) {
            const mi = tr.cat % 2;
            const mp = meshParts[mi];
            const im = meshRefs.current[mi];
            if (mp && im && meshCnt[mi] < MAX) {
              tmp.p.set(L.x, 0, L.z);
              tmp.q.setFromAxisAngle(Y, tr.uid * 2.1 + yawFix);
              tmp.s.set(ht, ht, ht);
              tmp.m.compose(tmp.p, tmp.q, tmp.s);
              const idx = meshCnt[mi]++;
              im.setMatrixAt(idx, tmp.m);
              (mp.geo.attributes.aHue as THREE.InstancedBufferAttribute).setX(idx, (((tr.cat * 47) % 120) - 60) * Math.PI / 180);
              (mp.geo.attributes.aGrow as THREE.InstancedBufferAttribute).setX(idx, k);
              (mp.geo.attributes.aHide as THREE.InstancedBufferAttribute).setX(idx, 1 - near3);
            }
          }
          cardCnt[pic] += 2;
        }
      }
      if (!isHome && shadowRef.current && nShadow < MAX + 1) {
        tmp.p.set(L.x, 0.1, L.z);
        tmp.q.setFromAxisAngle(tmp.v.set(1, 0, 0), -Math.PI / 2);
        const sr = rr * 1.5 * kc;
        tmp.s.set(sr, sr, 1);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        shadowRef.current.setMatrixAt(nShadow++, tmp.m);
      }
      if (ORN_ON && ornRef.current && kc > 0.5) {
        const o = cat.ornament;
        for (let i = 0; i < o.n && nOrn < ORN_MAX; i++) {
          const f = (i * 0.618) % 1;
          const a = i * 2.399 + tr.uid - yawFix;
          const rho = (0.45 + 0.5 * f) * rr * kc;
          const sz = (0.9 + 0.5 * f) * (H / 18) * 0.45 * kc;
          tmp.p.set(L.x + Math.cos(a) * rho, cy - ry * kc * (0.5 + 0.35 * (1 - f)) + Math.sin(t * 1.4 + i) * 0.12, L.z + Math.sin(a) * rho);
          tmp.q.identity();
          tmp.s.set(o.shape[0] * sz, o.shape[1] * sz, o.shape[2] * sz);
          tmp.m.compose(tmp.p, tmp.q, tmp.s);
          ornRef.current.setMatrixAt(nOrn, tmp.m);
          ornRef.current.setColorAt(nOrn, tmp.c.set(o.colour));
          nOrn++;
        }
      }
      if (inkRef.current && k > 0.01 && k < 0.99) {
        for (let i = 0; i < 14 && nInk < INK_MAX; i++) {
          const u = i / 14;
          const prog = Math.min(1, Math.max(0, k * 1.35 - u * 0.45));
          if (prog <= 0) continue;
          const ang = u * 6.28 * 2.3 + tr.uid - yawFix;
          const rad = 1.4 + 1.5 * (1 - prog) + (i % 3) * 0.5;
          tmp.p.set(L.x + Math.cos(ang) * rad, H * 0.95 * prog, L.z + Math.sin(ang) * rad);
          tmp.q.setFromAxisAngle(Y, Math.atan2(cam.x - tmp.p.x, cam.z - tmp.p.z));
          tmp.e.set(0, 0, 1.45 + Math.sin(i) * 0.15, 'YXZ');
          tmp.q.multiply(tmp.q2.setFromEuler(tmp.e));
          const sc = (0.7 + 0.5 * ((i * 0.37) % 1)) * Math.sin(Math.PI * Math.min(1, prog * 1.1));
          tmp.s.set(2.6 * Math.max(0.01, sc), 0.9 * Math.max(0.01, sc), 1);
          tmp.m.compose(tmp.p, tmp.q, tmp.s);
          inkRef.current.setMatrixAt(nInk, tmp.m);
          inkRef.current.setColorAt(nInk, tmp.c.set(INK[i % INK.length]));
          nInk++;
        }
      }
      if (!isHome && k > 0.7 && tr.state !== 'dying' && nTag < NTAG && dist < FAR) {
        const m = tagMesh.current[nTag];
        if (m) {
          const name = tr.pushed ? `${cat.name}（推し）` : cat.name;
          if (tagTxt.current[nTag] !== name) {
            tagTxt.current[nTag] = name;
            drawTag(tagTex[nTag].image as HTMLCanvasElement, name);
            tagTex[nTag].needsUpdate = true;
          }
          m.visible = true;
          m.position.set(L.x, H + 5, L.z);
          m.rotation.y = Math.atan2(cam.x - L.x, cam.z - L.z);
          m.scale.setScalar(1 + Math.max(0, dist - 14) * 0.022);
          nTag++;
        }
      }
    }
    if (shadowRef.current && nShadow < MAX + 1 && (!slot || slot.k === 0)) {
      const hm = st.world.home();
      const HL = toLocal(st.frame, hm.dir, R, tmp.tl);
      if (Math.hypot(HL.x - cam.x, HL.z - cam.z) < FAR + 40) {
        tmp.p.set(HL.x, 0.1, HL.z);
        tmp.q.setFromAxisAngle(tmp.v.set(1, 0, 0), -Math.PI / 2);
        tmp.s.set(26, 26, 1);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        shadowRef.current.setMatrixAt(nShadow++, tmp.m);
      }
    }
    for (let i = nTag; i < NTAG; i++) { const m = tagMesh.current[i]; if (m) m.visible = false; }
    trunkRefs.current.forEach((im, i) => { if (!im) return; im.count = cnt[i]; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; });
    for (const [im, n] of [[shadowRef.current, nShadow], [strokeRef.current, nStroke], [coreRef.current, nCore], [limbRef.current, nLimb], [ornRef.current, nOrn], [inkRef.current, nInk]] as const) {
      if (!im) continue;
      im.count = n;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
    layerRefs.current.forEach((lm, li) => { if (!lm) return; lm.count = layerOn ? nearN[li] : 0; if (strokeRef.current && lm.count) { (lm.instanceMatrix.array as Float32Array).set((strokeRef.current.instanceMatrix.array as Float32Array).subarray(0, lm.count * 16)); lm.instanceMatrix.needsUpdate = true; if (strokeRef.current.instanceColor && lm.instanceColor) { (lm.instanceColor.array as Float32Array).set((strokeRef.current.instanceColor.array as Float32Array).subarray(0, lm.count * 3)); lm.instanceColor.needsUpdate = true; } } });
    if (g3d) {
      // My Tree as a 3D mesh when you are within ~100 units (the card beyond), cross-faded by dither
      const hm = st.world.home();
      const HL = toLocal(st.frame, hm.dir, R, tmp.tl);
      const hd = Math.hypot(HL.x - cam.x, HL.z - cam.z);
      const nh = g3dNear(hd, true);
      const mp = meshParts[2], im = meshRefs.current[2];
      if (mp && im && nh > 0.02) {
        tmp.p.set(HL.x, 0, HL.z);
        // the door faces the start point (the same bearing the old door card uses)
        const a1 = toLocal(st.frame, offsetDir(hm.dir, 0.3, skin.sphere!.startDist ?? 30, R), R, tmp.tl2);
        tmp.q.setFromAxisAngle(Y, Math.atan2(a1.x - HL.x, a1.z - HL.z) + G3D_TURN);
        const hs1 = (skin.sphere?.landmark?.homeH ?? 45) * 0.89;
        tmp.s.set(hs1, hs1, hs1);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        im.setMatrixAt(0, tmp.m);
        (mp.geo.attributes.aHue as THREE.InstancedBufferAttribute).setX(0, 0);
        (mp.geo.attributes.aGrow as THREE.InstancedBufferAttribute).setX(0, 1);
        (mp.geo.attributes.aHide as THREE.InstancedBufferAttribute).setX(0, 1 - nh);
        meshCnt[2] = 1;
      }
    }
    meshRefs.current.forEach((im, i) => {
      const mp = meshParts[i];
      if (!im || !mp) return;
      im.count = meshCnt[i];
      im.instanceMatrix.needsUpdate = true;
      for (const a of ['aHue', 'aGrow', 'aHide']) (mp.geo.attributes[a] as THREE.InstancedBufferAttribute).needsUpdate = true;
    });
    cardRefs.current.forEach((im, i) => { if (!im) return; im.count = cardMode ? cardCnt[i] : 0; im.instanceMatrix.needsUpdate = true; const g = cardGeos[i]; (g.attributes.aHue as THREE.InstancedBufferAttribute).needsUpdate = true; (g.attributes.aGrow as THREE.InstancedBufferAttribute).needsUpdate = true; (g.attributes.aHide as THREE.InstancedBufferAttribute).needsUpdate = true; });
    c0.needsUpdate = true;
    c2.needsUpdate = true;
    gr.needsUpdate = true;
  });

  const seedColour = (m: THREE.InstancedMesh | null) => { if (m && !m.instanceColor) m.setColorAt(0, tmp.c.setRGB(1, 1, 1)); };
  return (
    <>
      {trunkGeos.map((g, i) => (
        <instancedMesh key={`tr${i}`} ref={(m) => { trunkRefs.current[i] = m; seedColour(m); }} args={[g, trunkMat, MAX]} frustumCulled={false} />
      ))}
      <instancedMesh ref={shadowRef} args={[undefined, undefined, MAX + 1]} frustumCulled={false} renderOrder={-3}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={blobTex} color="#20182e" transparent opacity={0.38} depthWrite={false} onBeforeCompile={bendCompile} customProgramCacheKey={() => 'bendshadow'} />
      </instancedMesh>
      {meshParts.map((mp, i) => (mp && mp.mat ? <instancedMesh key={`ms${i}`} ref={(m) => void (meshRefs.current[i] = m)} args={[mp.geo, mp.mat, i === 2 ? 1 : MAX]} frustumCulled={false} /> : null))}
      {cardGeos.map((g, i) => (
        <instancedMesh key={`cd${i}`} ref={(m) => void (cardRefs.current[i] = m)} args={[g, cardMats[i], MAX * 2]} frustumCulled={false} />
      ))}
      {LAYERS.map((_, li) => (
        <instancedMesh key={`ly${li}`} ref={(m) => { layerRefs.current[li] = m; seedColour(m); }} args={[layerGeos[li], strokeMat, MAXC]} frustumCulled={false} />
      ))}
      <instancedMesh ref={(m) => { limbRef.current = m; seedColour(m); }} args={[limbGeo, limbMat, MAX]} frustumCulled={false} />
      <instancedMesh ref={(m) => { coreRef.current = m; seedColour(m); }} args={[coreGeo, coreMat, MAXC]} frustumCulled={false} />
      <instancedMesh ref={(m) => { strokeRef.current = m; seedColour(m); }} args={[strokeGeo, strokeMat, MAXC]} frustumCulled={false} />
      <instancedMesh ref={(m) => { ornRef.current = m; seedColour(m); }} args={[ornGeo, ornMat, ORN_MAX]} frustumCulled={false} />
      <instancedMesh ref={(m) => { inkRef.current = m; seedColour(m); }} args={[inkGeo, inkMat, INK_MAX]} frustumCulled={false} renderOrder={5} />
      {tagMats.map((mat, i) => (
        <mesh key={`tg${i}`} ref={(m) => void (tagMesh.current[i] = m)} renderOrder={6} visible={false} material={mat}>
          <planeGeometry args={[3.2, 1]} />
        </mesh>
      ))}
    </>
  );
}
