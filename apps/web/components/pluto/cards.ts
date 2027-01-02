import * as THREE from 'three';
import { BEND } from '@/components/meadow/look';
import { bendRigid } from './rigid';

/**
 * PAINTED CUT-OUT CARDS (one sheet per kind in a 4 x 2 grid: public/pluto/trees.webp, props.webp, books.webp, cleaned by scripts/plutoplay/clean-edges.py): every prop is a 2-triangle upright card, drawn instanced (ONE draw per sheet, hundreds of trees for a
 * few hundred triangles) and sunk as one piece onto the sphere. The camera is always south of the rider, so the cards simply face +z.
 * Edges are smooth (alpha to coverage) and the canvas itself stays opaque.
 * CLEAR SIGHT: a card that stands between the camera and the rider (or the house one goes to) fades out softly in about a quarter of a second. Only those few cards leave the big opaque draw; they are drawn once more as a small transparent pass, far to near.
 */
const UP = new THREE.Vector3(0, 1, 0);
export type CardItem = { x: number; y: number; z: number; h: number; cell: number; flip?: boolean; /** turn round the vertical axis (radians; 0 faces the camera) */ yaw?: number; /** only the lower part of the picture (0..1) */ part?: number };
export type CardSheet = { url: string; cols: number; rows: number; /** width / height of one cell's picture (the card keeps it) */ aspect: number };
/** what must stay in sight: a place on the ground and half its width */
export type Spot = { x: number; z: number; half: number };
export type Cards = { group: THREE.Group; /** replace the items (at most the capacity given at load): the floating books move every frame */ set(items: readonly CardItem[]): void; /** every frame: fade what hides a spot */ clear(cam: THREE.Vector3, spots: readonly Spot[], dt: number): void; fading(): number; dispose(): void };
const FADE_CAP = 64, FADE_SEC = 0.28;
/** does the card hide the spot from the camera? (the sight line runs from the camera down to the spot's feet) */
export function hides(it: { x: number; z: number; h: number }, aspect: number, cam: { x: number; y: number; z: number }, s: Spot): boolean {
  const t = (it.z - s.z) / Math.max(0.1, cam.z - s.z); if (t < 0.02 || t > 1) return false;
  if (Math.abs(it.x - (s.x + (cam.x - s.x) * t)) > it.h * aspect * 0.42 + s.half * (1 - t) + 0.2) return false;
  const drop = BEND.uBend.value * ((it.x - BEND.uFocus.value.x) ** 2 + (it.z - BEND.uFocus.value.y) ** 2); return it.h * 0.92 - drop > cam.y * t + 0.1;
}
export function loadCards(sheet: CardSheet, items: readonly CardItem[], key: string, capacity = items.length): Promise<Cards | null> {
  const build = (tex: THREE.Texture): Cards => {
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; const group = new THREE.Group(); group.name = 'cards-' + key;
    const layer = (n: number, soft: boolean) => {
      const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0); g.deleteAttribute('normal'); const rect = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), on = new THREE.InstancedBufferAttribute(new Float32Array(n).fill(1), 1); g.setAttribute('uvr', rect); g.setAttribute('aOn', on);
      const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: soft ? 0.02 : 0.4, side: THREE.DoubleSide });
      if (soft) { mat.transparent = true; mat.depthWrite = false; } else { mat.alphaToCoverage = true; mat.blending = THREE.CustomBlending; mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.ZeroFactor; mat.blendSrcAlpha = THREE.ZeroFactor; mat.blendDstAlpha = THREE.OneFactor; }
      mat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 uvr;\nattribute float aOn;\nvarying float vOn;').replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = vMapUv * uvr.zw + uvr.xy;\n#endif').replace('#include <begin_vertex>', `#include <begin_vertex>\n vOn = aOn;${soft ? '' : ' transformed *= step(0.999, aOn);'}`);
        if (soft) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOn;').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= vOn;');
      };
      bendRigid(mat, 'pl-card-' + key + (soft ? '-soft' : '')); const im = new THREE.InstancedMesh(g, mat, n); im.name = group.name + (soft ? '-soft' : ''); im.frustumCulled = false; im.count = 0; if (soft) { im.renderOrder = 3; im.visible = false; } group.add(im);
      return { im, rect, on, g, mat };
    };
    const N = Math.max(1, capacity, items.length), main = layer(N, false), soft = layer(FADE_CAP, true), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    const put = (l: typeof main, i: number, it: CardItem) => {
      const c = it.cell % sheet.cols, r = Math.floor(it.cell / sheet.cols) % sheet.rows, w = it.h * sheet.aspect * (it.flip ? -1 : 1), part = it.part ?? 1, u = 0.5 / 1536, v = 0.5 / 1024;
      q.setFromAxisAngle(UP, it.yaw ?? 0); m4.compose(p.set(it.x, it.y, it.z), q, sc.set(w, it.h * part, 1)); l.im.setMatrixAt(i, m4); l.rect.setXYZW(i, c / sheet.cols + u, 1 - (r + 1) / sheet.rows + v, 1 / sheet.cols - 2 * u, part / sheet.rows - 2 * v);
    };
    let list: readonly CardItem[] = []; const k = new Float32Array(N).fill(1); let busy: number[] = [], shown = 0;
    const set = (l: readonly CardItem[]) => { list = l; const n = Math.min(l.length, N); main.im.count = n; for (let i = 0; i < n; i++) put(main, i, l[i]); main.im.instanceMatrix.needsUpdate = true; main.rect.needsUpdate = true; };
    set(items);
    return {
      group, set, fading: () => shown,
      clear(cam, spots, dt) {
        const next: number[] = []; let changed = false;
        for (let i = 0; i < main.im.count; i++) {
          const it = list[i], hid = (it.part ?? 1) === 1 && it.z < cam.z + 1 && spots.some((s) => hides(it, sheet.aspect, cam, s)); if (!hid && k[i] === 1) continue;
          const was = k[i]; k[i] = Math.max(0, Math.min(1, was + ((hid ? -1 : 1) * dt) / FADE_SEC)); if (k[i] < 1) next.push(i); if ((was === 1) !== (k[i] === 1)) { main.on.setX(i, k[i] === 1 ? 1 : 0); changed = true; }
        }
        if (changed) main.on.needsUpdate = true; if (!next.length && !busy.length) return; busy = next;
        const draw = next.filter((i) => k[i] > 0.01).sort((a, b) => list[a].z - list[b].z).slice(-FADE_CAP); shown = draw.length; draw.forEach((i, j) => { put(soft, j, list[i]); const x = k[i]; soft.on.setX(j, x * x * (3 - 2 * x)); });
        soft.im.count = draw.length; soft.im.visible = draw.length > 0; soft.im.instanceMatrix.needsUpdate = true; soft.rect.needsUpdate = true; soft.on.needsUpdate = true;
      },
      dispose() { for (const l of [main, soft]) { l.g.dispose(); l.mat.dispose(); } tex.dispose(); },
    };
  };
  return new Promise((resolve) => { const go = (again: boolean) => new THREE.TextureLoader().load(sheet.url, (t) => resolve(build(t)), undefined, () => (again ? go(false) : resolve(null))); go(true); });
}
