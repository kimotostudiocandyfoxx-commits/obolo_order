import * as THREE from 'three';
import { bendRigid } from './rigid';

/**
 * PAINTED ALPHA CARDS (one cut-out sheet per kind, e.g. 8 snowy trees in a 4 x 2 grid, made by the art jobs plutoC1 / plutoC2 / plutoC3): every prop is a 2-triangle upright card cut from the sheet, drawn instanced (ONE draw per sheet, hundreds
 * of trees for a few hundred triangles) and bent onto the sphere by the shared bend patch. The camera of the play scene is always south of the player, so the cards simply face +z (no billboarding). `loadCards` resolves null when the sheet does
 * not exist yet: the scene keeps its procedural stand-ins until the painted art lands.
 */
const UP = new THREE.Vector3(0, 1, 0);
/** the camera and the rider (world positions, updated every frame by the scene): cards of a `clear` sheet that stand between them dissolve (dithered) so the rider is never hidden behind a tree or a bush */
export const CARD_CLEAR = { cam: new THREE.Vector3(), rider: new THREE.Vector3(), on: { value: 1 } };
export type CardItem = { x: number; y: number; z: number; h: number; cell: number; flip?: boolean; /** turn round the vertical axis (radians; 0 faces the camera behind the start) */ yaw?: number };
export type CardSheet = { url: string; cols: number; rows: number; /** width / height of one cell's picture (the card keeps it) */ aspect: number };
export function loadCards(sheet: CardSheet, items: readonly CardItem[], key: string, capacity = items.length, opts: { clear?: boolean } = {}): Promise<{ mesh: THREE.InstancedMesh; /** replace the items (at most the capacity given at load): the floating books move every frame */ set(items: readonly CardItem[]): void; dispose(): void } | null> {
  return new Promise((resolve) => {
    new THREE.TextureLoader().load(sheet.url, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0); const n = Math.max(1, capacity, items.length);
      const uvr = new Float32Array(n * 4); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
      const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide });
      mat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 uvr;' + (opts.clear ? '\nuniform vec3 uCam;\nuniform vec3 uRider;\nvarying float vClear;' : '')).replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = vMapUv * uvr.zw + uvr.xy;\n#endif');
        if (opts.clear) {
          sh.uniforms.uCam = { value: CARD_CLEAR.cam }; sh.uniforms.uRider = { value: CARD_CLEAR.rider };
          sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vClear = 1.0;\n#ifdef USE_INSTANCING\n { vec3 io = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; vec2 a = uCam.xz, ab = uRider.xz - uCam.xz; float t = dot(io.xz - a, ab) / max(dot(ab, ab), 0.0001); float d = length(io.xz - (a + ab * clamp(t, 0.0, 1.0))); vClear = (t > 0.0 && t < 1.02) ? smoothstep(2.4, 5.6, d) : 1.0; }\n#endif');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vClear;').replace('#include <map_fragment>', '#include <map_fragment>\n if (vClear < 0.999 && fract(dot(gl_FragCoord.xy, vec2(0.7548776662, 0.5698402910))) > vClear) discard;');
        }
      };
      bendRigid(mat, 'pl-card-' + key);
      const im = new THREE.InstancedMesh(g, mat, n); im.name = 'cards-' + key; im.frustumCulled = false; im.count = items.length;
      const set = (list: readonly CardItem[]) => {
        const k = Math.min(list.length, n); im.count = k;
        for (let i = 0; i < k; i++) { const it = list[i]; const c = it.cell % sheet.cols, r = Math.floor(it.cell / sheet.cols) % sheet.rows; const w = it.h * sheet.aspect * (it.flip ? -1 : 1);
          q.setFromAxisAngle(UP, it.yaw ?? 0); m4.compose(p.set(it.x, it.y, it.z), q, sc.set(w, it.h, 1)); im.setMatrixAt(i, m4); uvr[i * 4] = c / sheet.cols; uvr[i * 4 + 1] = 1 - (r + 1) / sheet.rows; uvr[i * 4 + 2] = 1 / sheet.cols; uvr[i * 4 + 3] = 1 / sheet.rows; }
        im.instanceMatrix.needsUpdate = true; (g.getAttribute('uvr') as THREE.BufferAttribute).needsUpdate = true;
      };
      g.setAttribute('uvr', new THREE.InstancedBufferAttribute(uvr, 4)); set(items);
      resolve({ mesh: im, set, dispose: () => { g.dispose(); mat.dispose(); tex.dispose(); } });
    }, undefined, () => resolve(null));
  });
}
