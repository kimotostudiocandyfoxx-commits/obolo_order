// Mercury jelly (mercury-slime, createBati('mercury')): a softer, lighter, less saturated colour with a light aqua / water-blue cast, lighter at the top (owner 2026-12-29: the pink was too dark and dense).
// A pure material tint, no GLB edit and NO real transparency (iOS-safe): the fragment colour after the texture is desaturated, lifted towards white, mixed with aqua, and lifted more towards the top of the bell (object-space y).
// `?jelly=old` switches it off (before / after).
import * as THREE from 'three';

export type JellyTint = { desat: number; lift: number; aqua: number; top: number; aquaColor: string };
export const JELLY_TINT: JellyTint = { desat: 0.2, lift: 0.07, aqua: 0.3, top: 0.1, aquaColor: '#8fd8e8' };
export const jellyTintFromQuery = (): JellyTint => { const q = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('jt'); if (!q) return JELLY_TINT; const [d, l, a, t] = q.split(',').map(Number); return { ...JELLY_TINT, desat: d, lift: l, aqua: a, top: t }; }; // ?jt=desat,lift,aqua,top for the lab
export const jellyTintOff = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('jelly') === 'old';
const isTinted = (m: THREE.Material) => !!(m.userData as { jellyTint?: boolean }).jellyTint;

/** patch every textured, front-faced mesh material under `root` (ink hulls = BackSide are left alone); returns the number of materials patched */
export function tintJelly(root: THREE.Object3D, t: JellyTint = jellyTintFromQuery()): number {
  const box = new THREE.Box3().setFromObject(root); const y0 = box.min.y, y1 = box.max.y; let n = 0; const done = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh; if (!mesh.isMesh || mesh.name === 'riderBowl' || mesh.name === 'batiGlasses' || mesh.name === 'batiArms' || mesh.name === 'batiCap') return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m, i) => {
      if (m.side === THREE.BackSide || done.has(m) || isTinted(m)) return; const mm = m as THREE.MeshStandardMaterial; if (!mm.map && !(mm.color && mm.vertexColors)) return;
      const c = m.clone(); c.userData = { ...m.userData, jellyTint: true }; done.add(c);
      c.onBeforeCompile = (sh) => {
        sh.uniforms.jtY = { value: new THREE.Vector2(y0, y1) };
        sh.vertexShader = 'varying float vJy;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvJy = (modelMatrix * vec4(transformed, 1.0)).y;');
        sh.fragmentShader = 'varying float vJy;\nuniform vec2 jtY;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          { float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
            vec3 c = mix(diffuseColor.rgb, vec3(lum), ${t.desat.toFixed(3)});
            float up = smoothstep(jtY.x, jtY.y, vJy);
            c = mix(c, vec3(1.0), ${t.lift.toFixed(3)} + ${t.top.toFixed(3)} * up);
            c = mix(c, vec3(${new THREE.Color(t.aquaColor).r.toFixed(3)}, ${new THREE.Color(t.aquaColor).g.toFixed(3)}, ${new THREE.Color(t.aquaColor).b.toFixed(3)}), ${t.aqua.toFixed(3)} * (0.6 + 0.4 * up));
            diffuseColor.rgb = c; }`);
      };
      c.customProgramCacheKey = () => 'jellytint1';
      if (Array.isArray(mesh.material)) (mesh.material as THREE.Material[])[i] = c; else mesh.material = c; n++;
    });
  });
  return n;
}
