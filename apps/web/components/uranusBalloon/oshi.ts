import * as THREE from 'three';
import { GENRES, OSHI, OSHI_SITES, landed, type OshiBase } from '@/lib/uranusBalloon/config';
import { SIDE, ball, bendRigid, intoCell, loadModel, merge, paintMat, ring, rope, sag, type Model } from './kit';

/**
 * The 8 推しのバルーン. Three Tripo bodies (balloon + collar + round house), one Tripo spiral stair; ring, ropes and brass balls are code meshes with the painted cloth / rope bands. Everything of one base is ONE geometry, drawn as an InstancedMesh (a full and a
 * far version), all from one 2048 atlas. The patch colours are swapped in the shader (the painted blue / pink / mint / lilac of the cloth -> the genre's four colours; cream, stitches and brass stay). While nobody is near a balloon floats at its sky place;
 * it comes down when the visitor approaches.
 */
const BASES: readonly OshiBase[] = ['oshi-a', 'oshi-b', 'oshi-c']; const P = '/uranus-balloon/';
const CELL: Record<OshiBase, [number, number]> = { 'oshi-a': [0, 0], 'oshi-b': [0.5, 0], 'oshi-c': [0, 0.5] }; const STAIR: [number, number, number, number] = [0.5, 0.5, 0.25, 0.25], BANDS: [number, number, number, number] = [0.5, 0.75, 0.5, 0.25];
/** the cloth colours as Tripo painted them (sRGB) and their linear chroma (r, g share): blue, pink, mint, lilac, cream */
export const PAINTED = ['#b7cbe6', '#ecc3c3', '#d4dccd', '#d8c8de'] as const; export const CHROMA = [[0.245, 0.318], [0.43, 0.29], [0.325, 0.362], [0.335, 0.288], [0.398, 0.333]] as const;

/** house radius, eave height and the floor rim (where the stair lands) as fractions of the body height (read off the turnaround sheets; the vines hide them from a measurement) */
const HOUSE: Record<OshiBase, readonly [number, number, number]> = { 'oshi-a': [0.24, 0.3, 0.035], 'oshi-b': [0.425, 0.37, 0.075], 'oshi-c': [0.24, 0.38, 0.065] };
type Shape = { collar: number; houseR: number; eave: number; rim: number; ballR: number; ballY: number };
/** where the collar, the eave and the widest line of the balloon are: measured on the model */
function measure(m: Model & { base: OshiBase }, H: number): Shape {
  const p = m.geo.attributes.position, N = 50, rows: number[][] = Array.from({ length: N }, () => []); for (let i = 0; i < p.count; i++) rows[Math.min(N - 1, Math.max(0, Math.floor((p.getY(i) / H) * N)))].push(Math.hypot(p.getX(i), p.getZ(i)));
  const r = rows.map((a) => { a.sort((x, y) => x - y); return a.length ? a[Math.floor(a.length * 0.75)] : 0; }); let c = 10; for (let i = 12; i < 27; i++) if (r[i] > 0 && r[i] < r[c]) c = i; let w = 30; for (let i = 28; i < 48; i++) if (Math.max(...rows[i], 0) > Math.max(...rows[w], 0)) w = i;
  return { collar: (c / N) * H, houseR: HOUSE[m.base][0] * H, eave: HOUSE[m.base][1] * H, rim: HOUSE[m.base][2] * H, ballR: Math.max(...rows[w]), ballY: ((w + 0.5) / N) * H };
}
function assemble(body: Model, stair: Model | null, base: OshiBase, lo: boolean, sh: Shape): THREE.BufferGeometry {
  const g = body.geo.clone(), pos = g.attributes.position, kind = g.attributes.aKind as THREE.BufferAttribute; for (let i = 0; i < pos.count; i++) if (pos.getY(i) > sh.collar + 0.25) kind.setX(i, 1); const [cx, cy] = CELL[base]; intoCell(g, cx, cy, 0.5, 0.5); const parts = [g];
  // the tilted ring, its brass balls and the ropes down to the eave
  const tilt = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.16, 0, 0.2)).setPosition(0, sh.ballY - 0.05 * sh.ballR, 0); const rIn = sh.ballR * 1.03, rOut = sh.ballR * 1.47; const cloth = ring(rIn, rOut, sh.ballR * 0.07, lo ? 24 : 48); cloth.applyMatrix4(tilt); const code = [cloth];
  const n = lo ? 5 : 6; for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2 + 0.25, top = new THREE.Vector3(Math.cos(a) * rOut * 0.86, 0.02, Math.sin(a) * rOut * 0.86).applyMatrix4(tilt), low = new THREE.Vector3(Math.cos(a) * sh.houseR * 1.02, sh.eave, Math.sin(a) * sh.houseR * 1.02); code.push(ball(sh.ballR * 0.07, top.x, top.y + sh.ballR * 0.07, top.z, undefined, lo ? 6 : 9), rope(sag(top, low, 0.12, lo ? 2 : 4), 0.085, lo ? 3 : 5)); if (!lo) code.push(ball(0.15, low.x, low.y, low.z, undefined, 7)); }
  code.forEach((c) => { intoCell(c, ...BANDS); parts.push(c); });
  if (stair) { const s = stair.geo.clone(), f = (OSHI.floor + sh.rim) / OSHI.floor; s.scale(1.4, f, 1.4); s.translate(sh.houseR * 0.93, -OSHI.floor, sh.houseR * 0.62); intoCell(s, ...STAIR); parts.push(s); }
  return merge(parts);
}
/** QA: ?land=1 = all eight stand at their landing places (the overview of the goal painting uranusG1) */
const LAND_ALL = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('land') === '1';
export type OshiSet = { group: THREE.Group; ready: Promise<number>; update(t: number, dt: number, who: { x: number; z: number }, focus: { x: number; z: number }, cam: THREE.PerspectiveCamera, k: number, reduced: boolean, visiting: string | null): void; /** where a balloon is now and how far it is down */ at(id: string): { x: number; y: number; z: number; down: number } | null; tris(): { near: number; far: number }; dispose(): void };
export function createOshi(near: number, lowBody = false): OshiSet {
  const group = new THREE.Group(); group.name = 'oshiBalloons'; const cv = document.createElement('canvas'); cv.width = cv.height = 2048; const ctx = cv.getContext('2d')!; ctx.fillStyle = '#efe2d2'; ctx.fillRect(0, 0, 2048, 2048); const atlas = new THREE.CanvasTexture(cv); atlas.colorSpace = THREE.SRGBColorSpace; atlas.flipY = false; atlas.anisotropy = 4;
  const put = (im: unknown, x: number, y: number, w: number, h: number) => { ctx.drawImage(im as CanvasImageSource, x * 2048, y * 2048, w * 2048, h * 2048); atlas.needsUpdate = true; };
  const pal: THREE.Vector3[] = []; for (const g of GENRES) g.patches.forEach((c, i) => { const a = new THREE.Color(c), b = new THREE.Color(PAINTED[i]); pal.push(new THREE.Vector3(1 + (a.r / b.r - 1) * 0.8, 1 + (a.g / b.g - 1) * 0.8, 1 + (a.b / b.b - 1) * 0.8)); });
  const mat = bendRigid(paintMat(atlas, { grade: true, uniforms: { uPal: { value: pal } }, head: 'attribute vec2 iPick;\nvarying vec2 vPick;\n', vert: `vPick = iPick;\n#ifdef USE_MAP\nif (aKind > 1.5) vMapUv.y += iPick.y * ${(BANDS[3] / 6).toFixed(6)};\n#endif`, frag: `if (vKind > 0.5 && vKind < 1.5) { vec3 c0 = diffuseColor.rgb; vec2 q = c0.rg / max(c0.r + c0.g + c0.b, 1e-3); vec3 k = vec3(0.0); float w = 0.0, e; int o = int(vPick.x + 0.5) * 4;
${CHROMA.map(([r, g], i) => `e = exp(-2600.0 * dot(q - vec2(${r}, ${g}), q - vec2(${r}, ${g}))) + ${i === 4 ? '1e-3' : '0.0'}; w += e; k += e * ${i === 4 ? 'vec3(1.0)' : `uPal[o + ${i}]`};`).join('\n')}
diffuseColor.rgb = min(c0 * k / w, vec3(1.0)); }` }), 'ub-oshi', 0);
  const orig = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { orig.call(mat, s, r); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uPal[32];'); };
  type Set = { base: OshiBase; idx: number[]; hi: THREE.InstancedMesh; lo: THREE.InstancedMesh; hiT: number; loT: number }; const sets: Set[] = [];
  const S = OSHI_SITES.map((s, i) => ({ s, x: s.sky[0], y: s.sky[1], z: s.sky[2], down: 0, shy: 0, ph: i * 1.3 })); let first = true; const tri = (g: THREE.BufferGeometry) => g.index!.count / 3;
  const mk = (g: THREE.BufferGeometry, n: number, name: string) => { const im = new THREE.InstancedMesh(g, mat, n); im.geometry.setAttribute('iPick', new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2)); im.frustumCulled = false; im.count = 0; im.name = name; group.add(im); return im; };
  const ready = (async () => {
    void new THREE.ImageLoader().loadAsync(P + 'bands.webp').then((im) => put(im, ...BANDS)).catch(() => undefined); const sH = OSHI.floor / 0.917; const [st, stLo] = await Promise.all([loadModel(P + 'stair.glb', sH, 0.3), loadModel(P + 'stair-lo.glb', sH, 0.3, P + 'stair.glb')]); if (st?.map) put(st.map.image, ...STAIR);
    await Promise.all(BASES.map(async (base) => {
      const H = OSHI.height[base]; const [hi, lo] = await Promise.all([loadModel(`${P}${base}.glb`, H, 0.5), loadModel(`${P}${base}-lo.glb`, H, 0.5, `${P}${base}.glb`)]); if (!hi) return; if (hi.map) put(hi.map.image, CELL[base][0], CELL[base][1], 0.5, 0.5);
      const sh = measure({ ...hi, base }, H), idx = OSHI_SITES.map((_, i) => i).filter((i) => GENRES[i].base === base); const gh = assemble(hi, st, base, false, sh), gl = assemble(lowBody && lo ? lo : hi, stLo ?? st, base, true, sh); sets.push({ base, idx, hi: mk(gh, idx.length, base), lo: mk(gl, idx.length, base + 'Far'), hiT: tri(gh), loT: tri(gl) });
    })); return sets.length;
  })();
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  return {
    group, ready,
    update(t, dt, who, f, cam, k, reduced, visiting) {
      const rate = first ? 1 : 1 - Math.exp(-dt * 1.6); first = false;
      for (const o of S) { const here = o.s.id === visiting, hides = (px: number, pz: number) => !here && !LAND_ALL && ((pz > f.z - 7 && Math.abs(px - f.x) < 13) || (visiting !== null && visiting !== 'my' && pz > f.z - 48 && Math.abs(px - f.x) < 10)); // a balloon between the camera and the visitor (or right beside them) or straight behind the one being visited) keeps out of the picture: it goes up until it is the one being visited
        o.down += ((LAND_ALL || here ? 1 : hides(o.s.cx, o.s.cz) ? 0 : landed(o.s, who.x, who.z)) - o.down) * rate; o.shy += ((hides(o.x, o.z) ? 1 : 0) - o.shy) * rate; const d = o.down, bob = reduced ? 0 : Math.sin(t * 0.7 + o.ph) * 0.35 * (1 - d * 0.85), x = o.s.sky[0] + (o.s.cx - o.s.sky[0]) * d, z = o.s.sky[2] + (o.s.cz - o.s.sky[2]) * d; o.x = x; o.z = z; o.y = (o.s.sky[1] + OSHI.floor + o.shy * 17) * (1 - d) + OSHI.floor * d + bob + k * (SIDE * (x - f.x) ** 2 + (z - f.z) ** 2) * (1 - d); }
      const order = S.map((o, i) => [Math.hypot(o.x - f.x, o.z - f.z), i] as const).sort((a, b) => a[0] - b[0]); const full = new Set(order.slice(0, near).filter((a) => a[0] < 24).map((a) => a[1]));
      const half = Math.tan((cam.fov * Math.PI) / 360) * cam.aspect; const seen = (x: number, z: number) => { const d = cam.position.z - z; return d > -6 && Math.abs(x - cam.position.x) < Math.max(0, d) * half * 1.1 + 9; }; // the camera looks north: what is behind it or beside the picture is not drawn
      for (const s of sets) { let a = 0, b = 0; for (const i of s.idx) { const o = S[i]; if (!seen(o.x, o.z)) continue; const im = full.has(i) ? s.hi : s.lo, n = im === s.hi ? a++ : b++; const dz = cam.position.z - o.z, pitch = (1 - o.down) * Math.max(-0.2, Math.min(0.75, Math.atan2(o.y - k * (SIDE * (o.x - f.x) ** 2 + (o.z - f.z) ** 2) + 5 - cam.position.y, Math.max(8, dz)) + 0.1)); const yaw = Math.max(-0.35, Math.min(0.35, -o.x * 0.012)); q.setFromEuler(e.set(pitch + (reduced ? 0 : Math.sin(t * 0.5 + o.ph) * 0.02), yaw, reduced ? 0 : Math.sin(t * 0.6 + o.ph * 2) * 0.03 * (1 - o.down * 0.7))); im.setMatrixAt(n, M.compose(v.set(o.x, o.y, o.z), q, one)); (im.geometry.attributes.iPick as THREE.InstancedBufferAttribute).setXY(n, i, GENRES[i].ring); } for (const [im, n] of [[s.hi, a], [s.lo, b]] as const) { im.count = n; im.visible = n > 0; im.instanceMatrix.needsUpdate = true; im.geometry.attributes.iPick.needsUpdate = true; } }
    },
    at: (id) => { const o = S.find((x) => x.s.id === id); return o ? { x: o.x, y: o.y, z: o.z, down: o.down } : null; },
    tris: () => ({ near: Math.round(sets.reduce((n, s) => n + s.hiT, 0) / Math.max(1, sets.length)), far: Math.round(sets.reduce((n, s) => n + s.loT, 0) / Math.max(1, sets.length)) }),
    dispose() { for (const s of sets) { s.hi.geometry.dispose(); s.lo.geometry.dispose(); s.hi.dispose(); s.lo.dispose(); } mat.dispose(); atlas.dispose(); },
  };
}
