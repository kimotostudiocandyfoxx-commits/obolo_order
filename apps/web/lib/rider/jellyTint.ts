// Mercury jelly (mercury-slime, createBati('mercury')): a softer, lighter, less saturated colour with a light aqua / water-blue cast, lighter at the top (owner 2026-12-29: the pink was too dark and dense).
// A pure material tint, no GLB edit and NO real transparency (iOS-safe): the fragment colour after the texture is desaturated, lifted towards white, mixed with aqua, and lifted more towards the top of the bell (object-space y).
// `?jelly=old` switches it off (before / after).
import * as THREE from 'three';

export type JellyTint = { desat: number; lift: number; aqua: number; top: number; aquaColor: string };
export const JELLY_TINT: JellyTint = { desat: 0.2, lift: 0.07, aqua: 0.3, top: 0.1, aquaColor: '#8fd8e8' };
export const jellyTintFromQuery = (): JellyTint => { const q = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('jt'); if (!q) return JELLY_TINT; const [d, l, a, t] = q.split(',').map(Number); return { ...JELLY_TINT, desat: d, lift: l, aqua: a, top: t }; }; // ?jt=desat,lift,aqua,top for the lab
/** the same intent for an sRGB-output renderer (the real app / the plaza; measured 2026-12-30: the linear-lab numbers above read blue-grey there): a pinkish lilac jelly with a soft aqua cast */
export const JELLY_TINT_SRGB: Pick<JellyTint, 'desat' | 'lift' | 'aqua' | 'top'> = { desat: 0.05, lift: 0.12, aqua: 0.15, top: 0.1 };
export const jellyTintOff = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('jelly') === 'old';
const isTinted = (m: THREE.Material) => !!(m.userData as { jellyTint?: boolean }).jellyTint;

export type JellySway = { amp: number; reach: number };
export const JELLY_SWAY: JellySway = { amp: 0.06, reach: 0.4 };
export const jellySwayOff = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('sway') === '0';
export type JellyTinted = { count: number; /** advance the tentacle sway (call once per frame with dt); also reads the mount's world velocity */ update(dt: number): void; stats(): { speed01: number; lag: number; t: number } };

/** patch every textured, front-faced mesh material under `root` (ink hulls = BackSide are left alone); returns the count + `update`: the lower body (the short leg-like tentacles) also SWAYS (vertex shader, no skeleton: the GLB is meshopt / quantised and has none): see below */
export function tintJelly(root: THREE.Object3D, t: JellyTint = jellyTintFromQuery(), sway: JellySway = JELLY_SWAY): JellyTinted {
  const box = new THREE.Box3().setFromObject(root); const y0 = box.min.y, y1 = box.max.y; let n = 0; const done = new Set<THREE.Material>(); const swayOn = !jellySwayOff(); const parts: { uni: { jtT: { value: number }; jtSway: { value: THREE.Vector2 }; jtLag: { value: THREE.Vector3 }; jtObj: { value: THREE.Vector4 } }; mesh: THREE.Mesh }[] = []; let carrierRef: THREE.Object3D | null = null; root.updateMatrixWorld(true);
  root.traverse((o) => {
    const mesh = o as THREE.Mesh; if (!mesh.isMesh || mesh.name === 'riderBowl' || mesh.name === 'batiGlasses' || mesh.name === 'batiArms' || mesh.name === 'batiCap') return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m, i) => {
      if (m.side === THREE.BackSide || done.has(m) || isTinted(m)) return; const mm = m as THREE.MeshStandardMaterial; if (!mm.map && !(mm.color && mm.vertexColors)) return;
      const geo = mesh.geometry as THREE.BufferGeometry; if (!geo.boundingBox) geo.computeBoundingBox(); const gb = geo.boundingBox!; const uni = { jtT: { value: 0 }, jtSway: { value: new THREE.Vector2(sway.amp, 1) }, jtLag: { value: new THREE.Vector3() }, jtObj: { value: new THREE.Vector4(gb.min.y, gb.max.y, Math.max(1e-4, (gb.max.x - gb.min.x) / 2), Math.max(1e-4, (gb.max.z - gb.min.z) / 2)) } }; if (swayOn) { parts.push({ uni, mesh }); carrierRef ??= mesh.parent; }
      const c = m; c.userData = { ...m.userData, jellyTint: true }; done.add(c); /* patched in place: a clone loses the planet-mini rig's per-frame uniforms (the jelly went grey in the plaza) */ c.needsUpdate = true;
      const prevBC = c.onBeforeCompile, prevKey = c.customProgramCacheKey.bind(c); // the original material's own patches (the plaza's bend / brush light) stay
      c.onBeforeCompile = (sh, rdr) => {
        prevBC.call(c, sh, rdr);
        // an sRGB-output renderer (the real app / the plaza): the tint is mixed in display (gamma) space, else pink + aqua cancel to grey in linear light; a linear-output one (the rider lab) keeps the mix it always had
        const gam = (rdr as THREE.WebGLRenderer | undefined)?.outputColorSpace === THREE.SRGBColorSpace;
        const tn: JellyTint = gam && t === JELLY_TINT ? { ...t, ...JELLY_TINT_SRGB } : t; // (?jt= overrides both)
        sh.uniforms.jtY = { value: new THREE.Vector2(y0, y1) }; Object.assign(sh.uniforms, uni);
        // tentacle sway: only the LOWER body (below ~40 % of the height, quadratic fade-in towards the tips), periods 4 s / 2 s (the 4 s flight loop closes), phase from the vertex x / z (each leg its own), + the lagged drag of the mount's velocity
        sh.vertexShader = 'varying float vJy;\nuniform float jtT; uniform vec2 jtSway; uniform vec3 jtLag; uniform vec4 jtObj;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          { float hh = jtObj.y - jtObj.x; float w = 1.0 - smoothstep(jtObj.x + 0.06 * hh, jtObj.x + 0.40 * hh, transformed.y); w *= w;
            float ph = (transformed.x / jtObj.z) * 5.1 + (transformed.z / jtObj.w) * 4.3;
            vec3 d = vec3(sin(jtT * 1.5707963 + ph) * 0.6 + sin(jtT * 3.1415927 + ph * 1.7) * 0.4, 0.5 * sin(jtT * 3.1415927 + ph * 0.9), sin(jtT * 1.5707963 + ph * 1.3 + 1.0) * 0.6 + sin(jtT * 3.1415927 + ph * 0.8 + 2.0) * 0.4);
            transformed += (d * jtSway.x * hh * jtSway.y + jtLag) * w; }
          vJy = (modelMatrix * vec4(transformed, 1.0)).y;`);
        const aq = gam ? new THREE.Color().setStyle(tn.aquaColor, THREE.LinearSRGBColorSpace) : new THREE.Color(tn.aquaColor);
        sh.fragmentShader = 'varying float vJy;\nuniform vec2 jtY;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          { vec3 c0 = ${gam ? 'pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.0 / 2.2))' : 'diffuseColor.rgb'};
            float lum = dot(c0, vec3(0.299, 0.587, 0.114));
            vec3 c = mix(c0, vec3(lum), ${tn.desat.toFixed(3)});
            float up = smoothstep(jtY.x, jtY.y, vJy);
            c = mix(c, vec3(1.0), ${tn.lift.toFixed(3)} + ${tn.top.toFixed(3)} * up);
            c = mix(c, vec3(${aq.r.toFixed(3)}, ${aq.g.toFixed(3)}, ${aq.b.toFixed(3)}), ${tn.aqua.toFixed(3)} * (0.6 + 0.4 * up));
            diffuseColor.rgb = ${gam ? 'pow(c, vec3(2.2))' : 'c'}; }`);
      };
      c.customProgramCacheKey = () => prevKey() + 'jellytint2';
      if (Array.isArray(mesh.material)) (mesh.material as THREE.Material[])[i] = c; else mesh.material = c; n++;
    });
  });
  // per-frame: time (mod 4 s: seamless), the speed factor and the lagged velocity drag
  let tt = 0, sp = 0, first = true; const wpos = new THREE.Vector3(), wprev = new THREE.Vector3(), vel = new THREE.Vector3(), q = new THREE.Quaternion(), lagR = new THREE.Vector3(), tmp = new THREE.Vector3(); const hRoot = y1 - y0; const rootInvM = new THREE.Matrix4(), m3 = new THREE.Matrix3(), lagL = new THREE.Vector3();
  return { count: n, stats: () => ({ speed01: sp, lag: lagR.length(), t: tt }), update(dt) {
    if (!parts.length) return; dt = Math.min(0.05, Math.max(1e-4, dt)); tt = (tt + dt) % 4; (carrierRef ?? root).getWorldPosition(wpos); if (first) { wprev.copy(wpos); first = false; }
    vel.copy(wpos).sub(wprev).divideScalar(dt); wprev.copy(wpos); root.getWorldQuaternion(q).invert(); vel.applyQuaternion(q).divideScalar(root.getWorldScale(tmp).x || 1);
    sp += (Math.min(1, vel.length() / 0.6) - sp) * (1 - Math.exp(-dt * 3)); const k = 1 - Math.exp(-dt * 5); lagR.x += (-vel.x * 0.12 - lagR.x) * k; lagR.y += (-vel.y * 0.12 - lagR.y) * k; lagR.z += (-vel.z * 0.12 - lagR.z) * k; lagR.clampLength(0, 0.12 * hRoot);
    root.updateMatrixWorld(); rootInvM.copy(root.matrixWorld).invert();
    for (const pt of parts) { pt.uni.jtT.value = tt; pt.uni.jtSway.value.y = 1 + 0.8 * sp; m3.setFromMatrix4(new THREE.Matrix4().multiplyMatrices(rootInvM, pt.mesh.matrixWorld)).invert(); lagL.copy(lagR).applyMatrix3(m3); pt.uni.jtLag.value.copy(lagL); } } };
}
