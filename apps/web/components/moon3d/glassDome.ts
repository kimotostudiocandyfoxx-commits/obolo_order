import * as THREE from 'three';
import { DOME, DEG, type V3 } from '@/lib/moon3d/params';
import { PAL, brushBandTex, dabTex } from './paint';
import { createDomePlanetBg, createDomeTheme } from './domeTheme';
import type { DomeStyleId } from '@/lib/bluena/domeThemes';
import { createDomeBg, type DomeBg, type DomeBgVariant } from './domeBg';
import { createSkyBg, type SkyBg } from './skyBg';

/**
 * The translucent glass dome with the user's works projected on it, and the projector cone from Bluena on the table.
 * Flat pale-blue panes (flat shading per pane), thin white frame lines, dummy framed pictures diagonally above the lying viewer,
 * a few flat dry-brush bands for the cone and tiny flat white dabs drifting up it. No glow, no additive blending, no bloom.
 * Everything is built once and hidden; setProgress(0..1) only changes scale / opacity (no allocation while it rises or lowers).
 */
export type GlassDome = {
  group: THREE.Group;
  /** fetch the pictures (they are uploaded to the GPU here, never during the rise); resolves when all are ready */
  load: (renderer?: THREE.WebGLRenderer) => Promise<void>;
  setProgress: (p: number) => void;
  tick: (t: number) => void;
  /** the focused folder (how many works, its id): the constellation of ?domebg=3 */
  setFolder: (n: number, seed: string) => void;
  setPlanet: (id: string) => void;
  setView: (w: number, h: number, pr?: number) => void;
  /** the layered sky (?sky=1), when on */
  sky: SkyBg | null;
  dispose: () => void;
  stats: { pictures: number; tris: number };
};

/** the angular size of one picture as seen from the lying eye (degrees): every picture the same, whatever the distance to the glass */
const PIC_DEG = 11.5;
/** the dome's inside tint: 'night' (default) = deep blue-lavender panes that let the projected works read; 'old' = the first pale-blue version (?tone=old, for comparison) */
export type DomeTone = 'night' | 'old';
/** what the seated view draws on the glass instead of the old arc of six pictures (components/moon3d/DomeBrowser.ts); null = the old arc (?browse=arc) */
export type DomeContent = { group: THREE.Object3D; load: (renderer?: THREE.WebGLRenderer) => Promise<void>; setProgress: (p: number) => void; tick: (t: number) => void; dispose: () => void };
/** ?domebg=old (default: the panes + frame lines) | glass (polished glass-pane frame on a smooth gradient) | 1 (gradient + rim) | 2 (+ drifting dry-brush clouds) | 3 (+ the folder's constellation) */
export type DomeBgMode = 'old' | DomeBgVariant;
export function createGlassDome(o: { /** ?sky=1: the layered sky backdrop (a big 3D planet above, optional Moon ground below) instead of the flat picture */ sky?: { pos?: 'top' | 'bottom'; ground: boolean; onPick: (id: string) => void; onLocked: () => void; startId?: string } | null; bg?: DomeBgMode; /** ?domestyle=1..5: one of the five premium themes (overrides bg) */ style?: DomeStyleId | null; /** ?bg=2: the second portrait backdrop of each planet */ variant?: number; /** the seated planet strip is on: the per-planet backdrops (the Moon's epic image, the others painted) */ planets?: boolean; reduced?: boolean; tone?: DomeTone; browser?: DomeContent | null; /** the host's look on every material (the Jupiter globe bend) */ decorate?: <M extends THREE.Material>(m: M) => M; pics: string[]; eye: V3; /** unit gaze (45 deg up) */ gaze: V3; tableTop: THREE.Vector3; light: boolean }): GlassDome {
  const R = DOME.r;
  const D = <M extends THREE.Material>(m: M): M => (o.decorate ? o.decorate(m) : m);
  const group = new THREE.Group();
  group.name = 'dome';
  const segU = o.light ? 10 : DOME.segU, segV = o.light ? 4 : DOME.segV;
  // panes: a hemisphere, flat shaded per pane, two pale blues
  const mode: DomeBgMode = o.bg ?? 'old';
  const themed = o.style != null || !!o.planets;
  const oldBg = !themed && mode === 'old';
  const skyBg: SkyBg | null = o.planets && o.style == null && o.sky ? createSkyBg({ pos: o.sky.pos, reduced: !!o.reduced, light: o.light, ground: o.sky.ground, onPick: o.sky.onPick, onLocked: o.sky.onLocked, startId: o.sky.startId }) : null;
  const bg: DomeBg | null = skyBg ?? (o.planets && o.style == null ? createDomePlanetBg({ decorate: o.decorate, eye: o.eye, gaze: o.gaze, light: o.light, reduced: !!o.reduced, variant: o.variant }) : themed ? createDomeTheme({ decorate: o.decorate, eye: o.eye, gaze: o.gaze, style: o.style!, light: o.light, reduced: !!o.reduced }) : oldBg ? null : createDomeBg({ decorate: o.decorate, eye: o.eye, gaze: o.gaze, variant: mode as DomeBgVariant, light: o.light, reduced: !!o.reduced }));
  if (bg) group.add(bg.group);
  const sph = new THREE.SphereGeometry(R, segU, segV, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed();
  const nTri = sph.attributes.position.count / 3;
  const col = new Float32Array(nTri * 9);
  const night = o.tone !== 'old';
  // night: two deep blue-lavender panes and a few flat lighter panes as the only highlights (no glow); old: the pale blues
  const c1 = new THREE.Color(night ? '#33377f' : '#d6f0ff'), c2 = new THREE.Color(night ? '#403f8f' : '#b9e2f7'), c3 = new THREE.Color('#6770c4');
  for (let i = 0; i < nTri; i++) { const c = night && (i * 7 + (i >> 3)) % 19 === 0 ? c3 : ((i >> 1) + Math.floor(i / (segU * 2))) % 2 ? c1 : c2; for (let k = 0; k < 3; k++) { col[i * 9 + k * 3] = c.r; col[i * 9 + k * 3 + 1] = c.g; col[i * 9 + k * 3 + 2] = c.b; } }
  sph.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const paneMat = D(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  const panes = new THREE.Mesh(sph, paneMat);
  panes.renderOrder = 5;
  if (oldBg) group.add(panes);
  // frame lines: the meridians and rings of the panes
  const lp: number[] = [];
  const P = (th: number, el: number): [number, number, number] => [R * 1.002 * Math.sin(th) * Math.cos(el), R * 1.002 * Math.sin(el), R * 1.002 * Math.cos(th) * Math.cos(el)];
  for (let j = 0; j < segU; j++) for (let k = 0; k < segV; k++) {
    const th = (j / segU) * Math.PI * 2, el0 = (k / segV) * (Math.PI / 2), el1 = ((k + 1) / segV) * (Math.PI / 2);
    lp.push(...P(th, el0), ...P(th, el1));
    if (k > 0) lp.push(...P(th, el0), ...P(th + (Math.PI * 2) / segU, el0));
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  const lineMat = D(new THREE.LineBasicMaterial({ color: PAL.white, transparent: true, opacity: 0, depthWrite: false }));
  const paneA = night ? 0.46 : 0.3, lineA = night ? 0.5 : 0.9, bandK = night ? 0.45 : 1;
  const lines = new THREE.LineSegments(lg, lineMat);
  lines.renderOrder = 6;
  if (oldBg) group.add(lines);

  // framed pictures hung diagonally above, on the inside of the glass, facing the eye
  // slot = [azimuth offset, elevation] as seen from the lying viewer's eye (45 deg up is straight ahead); the picture hangs where that ray meets the glass
  const slots: [number, number][] = [[-58, 47], [-35, 52], [-12, 55], [12, 55], [35, 52], [58, 47]];
  const eye = new THREE.Vector3(o.eye.x, o.eye.y, o.eye.z);
  const gaz = Math.atan2(o.gaze.x, o.gaze.z); // azimuth of the gaze
  const hit = (azDeg: number, elDeg: number, k = 0.985): THREE.Vector3 => {
    const a = gaz + azDeg * DEG, e = elDeg * DEG;
    const d = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    // |eye + t d| = R  (positive root)
    const b = eye.dot(d), c = eye.lengthSq() - R * R, t = -b + Math.sqrt(Math.max(0, b * b - c));
    return eye.clone().addScaledVector(d, t * k);
  };
  // the picture's up = the viewer's up (looking 45 deg up, world up with the gaze removed)
  const gz = new THREE.Vector3(Math.sin(gaz) * Math.cos(45 * DEG), Math.sin(45 * DEG), Math.cos(gaz) * Math.cos(45 * DEG));
  const vup = new THREE.Vector3(0, 1, 0).addScaledVector(gz, -gz.y).normalize();
  const picMats: THREE.MeshBasicMaterial[] = [];
  const picGeo = new THREE.PlaneGeometry(1, 1); // scaled per picture to the same angular size
  const frameP: number[] = [];
  const tmp = new THREE.Object3D();
  const picMeshes: THREE.Mesh[] = [];
  const pics = o.browser ? [] : o.pics;
  pics.slice(0, slots.length).forEach((_, i) => {
    const [thd, eld] = slots[i];
    const hp = hit(thd, eld);
    const mat = D(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    picMats.push(mat);
    const m = new THREE.Mesh(picGeo, mat);
    m.position.copy(hp);
    const pw = 2 * hp.distanceTo(eye) * Math.tan((PIC_DEG * DEG) / 2);
    m.scale.set(pw, pw, 1);
    m.up.copy(vup);
    m.lookAt(eye);
    m.renderOrder = 7;
    group.add(m);
    picMeshes.push(m);
    tmp.position.copy(m.position); tmp.quaternion.copy(m.quaternion); tmp.updateMatrix();
    const h = pw / 2 + pw * 0.06;
    const cs = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([a, b]) => new THREE.Vector3(a, b, 0.002).applyMatrix4(tmp.matrix));
    for (let k = 0; k < 4; k++) { const a = cs[k], b = cs[(k + 1) % 4]; frameP.push(a.x, a.y, a.z, b.x, b.y, b.z); }
  });
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(frameP, 3));
  const frameMat = D(new THREE.LineBasicMaterial({ color: PAL.white, transparent: true, opacity: 0, depthWrite: false }));
  const frames = new THREE.LineSegments(fg, frameMat);
  frames.renderOrder = 8;
  if (frameP.length) group.add(frames);
  if (o.browser) group.add(o.browser.group);

  // projector cone: four flat dry-brush bands from the Bluena up to the pictures
  const aim = hit(0, 52, 0.97);
  const from = o.tableTop.clone();
  from.y += 0.3; // the presented Bluena (components/moon3d/bluenaModel.ts) hovers over the table: the cone rises from its middle
  const axis = aim.clone().sub(from);
  const len = axis.length();
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize());
  const bandMats: THREE.MeshBasicMaterial[] = [];
  const bandTex: THREE.Texture[] = [];
  const bands: THREE.Mesh[] = [];
  const bandGeo = new THREE.CylinderGeometry(4.6, 0.06, len, 16, 1, true);
  for (let i = 0; i < 4; i++) {
    const t = brushBandTex(40 + i * 7);
    bandTex.push(t);
    const mat = D(new THREE.MeshBasicMaterial({ map: t, color: '#e6f6ff', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    bandMats.push(mat);
    const m = new THREE.Mesh(bandGeo, mat);
    m.position.copy(from).addScaledVector(axis, 0.5);
    m.quaternion.copy(quat);
    m.rotateY(i * 1.1);
    const s = 0.55 + i * 0.16;
    m.scale.set(s, 1, s);
    m.renderOrder = 4;
    group.add(m);
    bands.push(m);
  }
  // tiny flat white dabs drifting up the cone
  const N = o.light ? 10 : 24;
  const sp = new Float32Array(N * 3);
  const sgeo = new THREE.BufferGeometry();
  sgeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const dab = dabTex();
  const dabMat = D(new THREE.PointsMaterial({ map: dab, color: '#ffffff', size: 0.16, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, alphaTest: 0.2 }));
  const dabs = new THREE.Points(sgeo, dabMat);
  dabs.frustumCulled = false;
  dabs.renderOrder = 9;
  group.add(dabs);
  const seeds = Array.from({ length: N }, (_, i) => ({ a: i * 2.39996, r: 0.2 + ((i * 0.37) % 1) * 0.8, ph: (i * 0.173) % 1, sp: 0.07 + ((i * 0.61) % 1) * 0.06 }));
  const up = axis.clone().normalize();
  const side1 = new THREE.Vector3(1, 0, 0).cross(up).normalize(), side2 = up.clone().cross(side1).normalize();

  const loaded: THREE.Texture[] = [];
  const load = async (renderer?: THREE.WebGLRenderer) => {
    const tl = new THREE.TextureLoader();
    await Promise.all(pics.slice(0, slots.length).map((u, i) => tl.loadAsync(u).then((t) => {
      t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
      picMats[i].map = t; picMats[i].needsUpdate = true; loaded.push(t);
      renderer?.initTexture(t);
    }).catch(() => { /* a missing picture stays a blank frame */ })));
    await o.browser?.load(renderer);
    if (renderer) { renderer.initTexture(dab); bandTex.forEach((t) => renderer.initTexture(t)); }
  };
  group.visible = false;
  let prog = 0;
  const setProgress = (p: number) => {
    prog = Math.min(1, Math.max(0, p));
    group.visible = prog > 0.002;
    const e = prog * prog;
    group.scale.set(0.9 + 0.1 * prog, 0.04 + 0.96 * prog, 0.9 + 0.1 * prog);
    paneMat.opacity = paneA * prog;
    lineMat.opacity = lineA * prog;
    bg?.setProgress(prog);
    o.browser?.setProgress(prog);
    frameMat.opacity = 0.95 * e;
    picMats.forEach((m) => { m.opacity = 0.93 * e; });
    bandMats.forEach((m, i) => { m.opacity = (0.42 + i * 0.05) * e * bandK; });
    dabMat.opacity = (!themed && (oldBg || mode === 'glass') ? 0.95 : 0) * e; // the new inside has no star-like dabs: it must not look like the outside sky
  };
  setProgress(0);
  const tick = (t: number) => {
    if (prog <= 0.002) return;
    o.browser?.tick(t);
    bg?.tick(t);
    bands.forEach((b, i) => { b.rotation.y += 0.0015 * (i % 2 ? 1 : -1); });
    for (let i = 0; i < N; i++) {
      const s = seeds[i];
      const k = (s.ph + t * s.sp) % 1;
      const w = 4.6 * k * s.r * 0.9;
      const a = s.a + t * 0.2;
      sp[i * 3] = from.x + axis.x * k + (side1.x * Math.cos(a) + side2.x * Math.sin(a)) * w;
      sp[i * 3 + 1] = from.y + axis.y * k + (side1.y * Math.cos(a) + side2.y * Math.sin(a)) * w;
      sp[i * 3 + 2] = from.z + axis.z * k + (side1.z * Math.cos(a) + side2.z * Math.sin(a)) * w;
    }
    sgeo.attributes.position.needsUpdate = true;
  };
  const dispose = () => {
    [sph, lg, fg, picGeo, bandGeo, sgeo].forEach((g) => g.dispose());
    [paneMat, lineMat, frameMat, dabMat, ...picMats, ...bandMats].forEach((m) => m.dispose());
    [dab, ...bandTex, ...loaded].forEach((t) => t.dispose());
    o.browser?.dispose();
    bg?.dispose();
  };
  const stats = { pictures: picMeshes.length, tris: (oldBg ? nTri : bg!.stats.tris) + picMeshes.length * 2 + bands.length * 28 + (o.browser ? 64 : 0) };
  return { group, load, setProgress, tick, dispose, stats, setFolder: (n, seed) => bg?.setFolder(n, seed), setPlanet: (id) => bg?.setPlanet?.(id), setView: (w, h, pr) => (skyBg ? skyBg.setView(w, h, pr) : bg?.setView?.(w, h)), sky: skyBg };
}
