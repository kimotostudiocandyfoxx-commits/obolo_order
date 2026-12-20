import * as THREE from 'three';
import { bendY, toon } from './look';
import type { GekiLook } from '@/lib/gekioshi/config';

/**
 * 激推しモード: the hero's transformed look (design/spec/gekioshi.md). Reuses the existing hero model: a non-uniform scale on the hero group (the body
 * stretches along its length and the wings widen), a soft pastel rainbow recolour of the Bati's own materials (ONE shared uniform pair, patched in once at
 * attach), and ONE instanced mesh (a small sphere) that draws the tail puffs, the white "kuta" cloud at the end and the two horn nubs: one extra draw while
 * transformed, none otherwise. Flat painted colours only: no glow, no bloom. Everything is allocated once; per frame nothing is allocated. Reduced motion: no
 * shake, no hue cycle (a fixed pastel tint), the stretch itself stays (it is a pose, not a motion).
 */
type Tint = { mat: THREE.Material };
/** ONE pair of uniforms shared by every tinted material: the recolour is one vec3 write per frame (the shader patch compiles once, at attach) */
const GK_TINT = { uGeki: { value: new THREE.Vector3(1, 1, 1) }, uGekiMix: { value: 0 } };
const PASTEL = ['#ffb3c7', '#ffd1a3', '#fff0a8', '#b9f0c0', '#a9e3ff', '#c9b8ff'];

export function createGekiRig(o: { scene: THREE.Scene; player: THREE.Group; look: GekiLook; reduced: boolean; keep: <T extends { dispose(): void }>(x: T) => T }) {
  const { scene, player, look, reduced, keep } = o;
  const tints: Tint[] = [];
  const tmp = new THREE.Color(), tmp2 = new THREE.Color();
  // the hero's bounds in the player's own space (measured once, with the player at identity): where the tail and horns go
  const bounds = new THREE.Box3(new THREE.Vector3(-1, 0, -1.5), new THREE.Vector3(1, 2.9, 1.5));
  let attached = false;

  // ---- tail puffs: one instanced mesh, a chain that follows the hero's back (the cloud at the end too)
  const NP = Math.max(0, Math.round(look.tailPuffs));
  /** the white cloud of the end: this many extra puffs */
  const CLOUD = 6;
  const puffMat = keep(toon({ color: '#ffffff' }, 'gekipuff'));
  const puffs = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(1, 10, 7)), puffMat, Math.max(1, NP + CLOUD + 2));
  puffs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, NP + CLOUD + 2) * 3), 3);
  puffs.frustumCulled = false;
  puffs.visible = false;
  puffs.count = 0;
  scene.add(puffs);
  const chain = Array.from({ length: Math.max(1, NP + CLOUD + 2) }, () => new THREE.Vector3());
  let chainReady = false;
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3(), v3 = new THREE.Vector3();

  // ---- horn nubs: two more instances of the SAME puff mesh (tiny stretched ellipsoids at the head): no extra draw
  const ee = new THREE.Euler(), hv = new THREE.Vector3();
  /** head spot in the player's space (set from the bounds; the lab's ?gekiHead=x,y,z overrides it while tuning) */
  const head = new THREE.Vector3(0, 2, 0.4);
  if (typeof window !== 'undefined') {
    const q = new URLSearchParams(window.location.search).get('gekiHead');
    const a = q?.split(',').map(Number);
    if (a && a.length === 3 && a.every(Number.isFinite)) head.fromArray(a);
  }

  return {
    bounds,
    tints,
    head,
    puffs,
    /** the hero model arrived: measure it (player at identity) and collect the materials to tint (never the face: a textured mesh under a bone) */
    attach(root: THREE.Object3D) {
      const keepP = player.position.clone(), keepR = player.rotation.clone(), keepS = player.scale.clone();
      player.position.set(0, 0, 0); player.rotation.set(0, 0, 0); player.scale.set(1, 1, 1);
      player.updateMatrixWorld(true);
      bounds.setFromObject(root);
      player.position.copy(keepP); player.rotation.copy(keepR); player.scale.copy(keepS);
      const under = (n: THREE.Object3D) => { for (let p = n.parent; p; p = p.parent) if ((p as THREE.Bone).isBone) return true; return false; };
      const seen = new Set<THREE.Material>();
      // the Bati's own textured lit meshes (body, wings): never the person (a skinned body, the face and eyes are unlit Basic materials, the hair a plain colour)
      root.traverse((n) => {
        const m = n as THREE.Mesh;
        if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || (m.material as THREE.Material).side === THREE.BackSide) return;
        const mat = m.material as THREE.MeshLambertMaterial;
        // (the Bati's painted shell is an unlit Basic mesh over its lit body: tint both; tiny Basic meshes are the member's)
        const tris = (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
        if (!mat.map || seen.has(mat) || under(m) || (mat.type !== 'MeshLambertMaterial' && !(mat.type === 'MeshBasicMaterial' && tris >= 100))) return;
        seen.add(mat);
        // recolour in the shader, keeping the painted shading: the texture's brightness becomes the tint's (a flat pastel wash, still the same painting)
        const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;
        mat.onBeforeCompile = (sh, r) => {
          prev?.call(mat, sh, r);
          sh.uniforms.uGeki = GK_TINT.uGeki;
          sh.uniforms.uGekiMix = GK_TINT.uGekiMix;
          sh.fragmentShader = 'uniform vec3 uGeki; uniform float uGekiMix;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) * 0.55 + 0.45) * uGeki, uGekiMix);');
        };
        mat.customProgramCacheKey = () => (prevKey ? prevKey.call(mat) : '') + 'geki';
        mat.needsUpdate = true;
        tints.push({ mat });
      });
      // head: the front (+z), a little above the middle of the body; tuned from the frame strips
      const sz = bounds.max.z - bounds.min.z;
      if (!new URLSearchParams(window.location.search).get('gekiHead')) head.set((bounds.min.x + bounds.max.x) / 2, bounds.min.y + (bounds.max.y - bounds.min.y) * 0.8, bounds.max.z - sz * 0.22);
      attached = true;
    },
    /**
     * every frame while the mode shows (morph 0 = normal ... 1 = transformed; brace 0..1 = the strain). `hero` = the world pose (y = the height WITHOUT the globe's bend: the puffs add it themselves), `phase` for the end cloud.
     * Returns true while anything of the mode is drawn (the caller may skip the rest when false).
     */
    update(dt: number, t: number, hero: { x: number; z: number; y: number; face: number }, s: { morph: number; brace: number; phase: string; endT: number; endSec: number; holdP: number }): boolean {
      if (!attached) return false;
      const mm = s.morph, ending = s.phase === 'ending';
      const sm = mm * mm * (3 - 2 * mm);
      // ---- body: stretch along its length (local z), wider wings (x), a pose; the strain squashes it and shakes a little (never with reduced motion)
      const br = s.brace, wob = reduced ? 0 : Math.sin(t * 34) * br * (0.5 + 0.5 * br);
      // (the stretch overshoots a little and settles: a pop, not a slide)
      const sb = mm >= 1 ? 1 : mm <= 0 ? 0 : 1 + 2.70158 * Math.pow(mm - 1, 3) + 1.70158 * Math.pow(mm - 1, 2);
      let sx = 1 + (look.wing - 1) * sb, sy = 1 + 0.05 * sb, sz = 1 + (look.stretch - 1) * sb;
      sx *= 1 + 0.16 * br; sy *= 1 - 0.24 * br; sz *= 1 - 0.06 * br;
      if (ending) { // くたっ: the body slumps and widens a little, then settles back
        const k = Math.min(1, s.endT / s.endSec), droop = Math.sin(Math.min(1, k * 1.6) * Math.PI) * (1 - k * 0.4);
        sy *= 1 - 0.2 * droop; sx *= 1 + 0.08 * droop;
      }
      player.scale.set(sx, sy, sz);
      player.rotation.z = reduced ? 0 : wob * 0.07 + (ending ? Math.sin(Math.min(1, s.endT / s.endSec) * Math.PI) * 0.12 : 0);
      player.position.y += Math.abs(wob) * 0.05 - br * 0.12;
      // ---- tint: a soft pastel rainbow, slowly (<= 3 Hz by config; fixed with reduced motion)
      const hue = reduced ? 0.92 : (t * look.hueHz) % 1;
      tmp.setHSL(hue, look.tint.s, look.tint.l);
      if (reduced) tmp.set(PASTEL[0]);
      GK_TINT.uGeki.value.set(tmp.r, tmp.g, tmp.b);
      GK_TINT.uGekiMix.value = look.tint.mix * sm;
      // ---- the tail puffs: a chain behind the hero (and the white cloud on the end)
      const n = NP + (ending ? CLOUD : 0);
      if (mm < 0.02) { puffs.visible = false; chainReady = false; return br > 0.01; }
      const fx = Math.sin(hero.face), fz = -Math.cos(hero.face); // the heading (face 0 = toward -z)
      const back = (bounds.max.z - bounds.min.z) * 0.5 * Math.min(sz, 1.15);
      // the world position of the hero's back; the bend is the globe's curve under the hero
      const ax = hero.x - fx * back, az = hero.z - fz * back, ay = hero.y + (bounds.max.y - bounds.min.y) * 0.3 * sy;
      if (!chainReady) { for (let i = 0; i < chain.length; i++) chain[i].set(ax - fx * i * 0.5, ay, az - fz * i * 0.5); chainReady = true; }
      const gap = look.puffSize * 0.62, ease = 1 - Math.exp(-11 * dt);
      for (let i = 0; i < n; i++) {
        const prev = i === 0 ? v3.set(ax, ay, az) : chain[i - 1];
        const px = prev.x - fx * gap * (i === 0 ? 0.4 : 1), pz = prev.z - fz * gap * (i === 0 ? 0.4 : 1);
        const wig = reduced ? 0 : Math.sin(t * 5 + i * 0.9) * 0.1;
        chain[i].x += (px - chain[i].x) * ease;
        chain[i].z += (pz - chain[i].z) * ease;
        chain[i].y += (ay + wig + i * 0.16 - chain[i].y) * ease;
        // never farther behind than the gap allows (a fast turn does not leave a puff behind)
        const lx = chain[i].x - (i === 0 ? ax : chain[i - 1].x), lz = chain[i].z - (i === 0 ? az : chain[i - 1].z), ld = Math.hypot(lx, lz);
        if (ld > gap * 1.5) { chain[i].x -= lx * (1 - (gap * 1.5) / ld); chain[i].z -= lz * (1 - (gap * 1.5) / ld); }
        // the end cloud: the last puffs burst round the hero
        let size = look.puffSize * (0.85 - (i / Math.max(1, NP)) * 0.6) * sm;
        if (ending) {
          const e = Math.min(1, s.endT / s.endSec);
          if (i >= NP) { const j = i - NP, a = (j / CLOUD) * Math.PI * 2 + 0.6, rr = 0.35 + e * (1.1 + (j % 2) * 0.5); chain[i].set(hero.x + Math.cos(a) * rr, hero.y + 0.9 + e * (0.7 + (j % 3) * 0.25), hero.z + Math.sin(a) * rr * 0.8); size = (0.42 + (j % 3) * 0.1) * Math.sin(Math.PI * Math.min(1, e * 1.05)); }
          else size *= 1 + e * 0.5;
        }
        s3.setScalar(Math.max(0.001, size));
        v3.set(chain[i].x, chain[i].y + bendY(chain[i].x, chain[i].z), chain[i].z);
        m4.compose(v3, q4.identity(), s3);
        puffs.setMatrixAt(i, m4);
        const cyc = reduced ? PASTEL[i % PASTEL.length] : null;
        if (ending) tmp2.set('#ffffff'); else if (cyc) tmp2.set(cyc); else tmp2.setHSL((hue + 0.14 * (i + 1)) % 1, 0.8, 0.72);
        puffs.setColorAt(i, tmp2);
      }
      // the two horn nubs (after the tail and cloud): at the head, tilted out, in the hero's frame
      let cnt = n;
      if (look.horns) {
        const c = Math.cos(Math.PI - hero.face), sn = Math.sin(Math.PI - hero.face);
        for (const side of [-1, 1]) {
          // head offset in the player's space (stretched with the body), rotated to the world (rotation.y = PI - face)
          const lx = (head.x + side * 0.26) * sx, ly = head.y * sy + 0.18, lz = head.z * sz;
          hv.set(hero.x + lx * c + lz * sn, hero.y + ly + bendY(hero.x, hero.z), hero.z - lx * sn + lz * c);
          q4.setFromEuler(ee.set(0, Math.PI - hero.face, -side * 0.4));
          s3.set(0.1, 0.3, 0.1).multiplyScalar(Math.max(0.001, sm));
          m4.compose(hv, q4, s3);
          puffs.setMatrixAt(cnt, m4);
          tmp2.set('#ffd9a0');
          puffs.setColorAt(cnt, tmp2);
          cnt++;
        }
      }
      puffs.count = cnt;
      puffs.visible = true;
      puffs.instanceMatrix.needsUpdate = true;
      if (puffs.instanceColor) puffs.instanceColor.needsUpdate = true;
      return true;
    },
    /** back to the plain hero (the tint and scale restored) */
    reset() {
      GK_TINT.uGekiMix.value = 0;
      player.scale.set(1, 1, 1);
      player.rotation.z = 0;
      puffs.visible = false;
      chainReady = false;
    },
  };
}
