import * as THREE from 'three';
import { STANDARD_DPR } from '@/lib/screen/screenClass';
import { setHandle } from '@/lib/debugHandle';
import { BEND, PAL, disposeToonRamp, blobTex, bushGeo, cloudTex, crownGeo, crownGeoLo, flowerTex, grassTex, groundGeo, leafy, pathGeo, pathTex, toon, toonRamp, trunkGeo, tuftTex } from '@/components/meadow/look';
import { createUchiwaSprites } from '@/components/meadow/uchiwaSprites';
import { CATEGORIES } from '@/lib/trip3d/categoryTrees';
import { bushSpots, distToPath, edgeAt, islandD, pathPoints, rng, type TreeSpot } from '@/lib/meadow/world';
import { makePetalTex } from '@/lib/trip3d/ambient';
import type { ShowFx } from '@/lib/showtime/flags';
import { frameRadiusFor } from '@/lib/showtime/layout';
import { currentCockpitGeometry, foregroundMaterials, worldSofa } from './sofaVariants';
import { FRAME_OUTER, createWingedFrame, type WingedFrame } from './wingedFrame';
import { SOFA_SPOT, seatFrame } from './meadowSofa';
import { seatGeometryFor, sofaGeometryFor } from './seat';
import { createReefBackdrop, createReefDressing } from './reefBackdrop';
import { createHomeTree } from './homeTree';
import { tintGround } from '@/components/planet/worldLook';
import { CLAM_SEAT_BOX, CLAM_SOFA_BOX, clamGlbOn, clamGroup, fitClam, loadClam } from './clamModel';
import { reefGround } from '@/components/planet/reef/reefWorld';
import { showtimeThemeOf } from '@/lib/showtime/theme';
import { divePose, type Pose } from '@/lib/showtime/dive';
import { currentPlanet } from '@/lib/planet/current';
import { createFriendKits, loadHead, type KitDraw } from '@/lib/trip3d/friendKits';
import { FLAGS, brushGrassTex, hullOf, loadPaintTex } from '@/components/meadow/extras';
import { covered, faceBox, placeRider, type Rect } from '@/lib/showtime/riderLayout';
/** the figure's height (base to the top of the head) against the ring's outer radius on screen (measured: kit S 1.7, rig R 1.65) */
const RIDER_H = 1.75;
/** the lab's member looks of the creators (the meadow friends' six), in the order of Showtime's authorMember */
const RIDER_MEMBERS = ['p1', 'p7', 's03p', 's06', 's13', 'hijab'];
/** the creator figure's scale in world units per figure unit (the frame's ring radius R = 1.3) */
const RIDER_S = 2.4;
import { riderForm } from '@/lib/planet/current';
import { discColour, planetDiscTex } from '@/components/planet/worldLook';

/**
 * The Showtime stage (design/spec/showtime.md "as built"): the home garden seen from the bean sofa, first person; the posts arrive as
 * ROUND pictures in the Jupiter winged round wooden frame (wingedFrame.ts, the one swap point), gliding in from the distance and settling
 * in front of the viewer, as large as the screen allows. Its own WebGL context while the meadow is closed (one context at a time).
 * Passes per frame:
 *   1 the garden (+ the sofa, drifting butterflies) at 1/4 resolution into a target, blurred (separable gaussian, 2 iterations): the
 *     background is out of focus for immersion (no bloom, no glow); while sitting down / standing up the sharp garden is drawn and the
 *     blur fades in as the camera settles
 *   2 the front layer, sharp: the winged frames and a few petals / tiny silver paint dabs
 *   3 the seated foreground: the sofa's puffy arms and the plaid throw at the lower corners (camera space)
 * Arrival paths (rotating): left, right, below (each a soft curve from far away, wings flapping then easing to a calm flutter, a small
 * settle, then an idle float); leaving: it flies off up and away to the other side, fading. Reduced motion: plain fades, no camera dip.
 */
export type ShowOut = 'normal' | 'keep' | 'skip-left' | 'skip-right' | 'skip-up';
export type StageStats = { calls: number; tris: number; fps: number; dpr: number; /** main-thread ms per frame (the loop's own work incl. issuing the draws; smoothed) */ cpuMs: number; /** the creator rider: quality tier and its load (ms from request to ready, triangles, draws, texture bytes) */ rider?: { tier: string; loadMs: number; tris: number; draws: number; texBytes: number; tFirst?: number; tR?: number; warm?: boolean } };
export type ScreenRect = { x: number; y: number; w: number; h: number };
/** a frame's screen pose for a DOM frame (the shared components/frame kit): ring centre (CSS px), ring OUTER diameter (px), roll (rad), alpha */
export type FramePose = { slot: number; visible: boolean; x: number; y: number; d: number; rot: number; alpha: number; image: string; title: string; meta: string; /** the creator rider's base on screen (CSS px; its name chip goes there), when shown */ rider?: { x: number; y: number } | null };
export type StageApi = {
  /** a sharp little portrait of a member on their Bati (q3 front), as an image URL (cached) */
  authorCard(member: string): Promise<string | null>;
  sit(ms?: number): Promise<void>;
  /** resolves once the stage has drawn its first real frame (My Tree / My Island in, at most ~2.5 s): the plaza may hand over */
  ready(): Promise<void>;
  /** finish the running moves at once (a tap during the cinematic entry / exit skips it) */
  hurry(): void;
  /** stop drawing at once (the heavy dispose, with its context loss, can then run a little later, off the cinematic) */
  pause(): void;
  /** while true (the stage drawn once, hidden under the plaza's push-in): draw nothing more, so the two scenes never render together */
  idle(on: boolean): void;
  stand(ms?: number): Promise<void>;
  /** `how` = how the current post leaves: 'keep' (flies into the pouch at `keepTo`, CSS px), 'skip-left|right|up' (thrown that way), else the gentle fly-off */
  show(image: string, fx: ShowFx, title?: string, meta?: string, how?: ShowOut, keepTo?: { x: number; y: number }): Promise<void>;
  clear(): Promise<void>;
  /** each slot's screen pose (for the DOM frame); empty when the frames are drawn in 3D */
  framePoses(): FramePose[];
  /** the DOM layer's keep-outs for a slot's rider (CSS px: the title plate, the for-sale 8 disc), from Showtime each frame */
  setKeepOut(slot: number, rects: Rect[], image?: string): void;
  /** every drawn rider's screen base, frame by frame (the last ~800): a rider is only ever drawn at its resolved spot */
  riderTrace(): { t: number; slot: number; n: number; img: string; x: number; y: number; life: number; leaving: boolean }[];
  /** the rider layout this frame (the screens matrix checks that no face is covered) */
  riderLayout(): { slot: number; face: Rect; covered: number }[];
  /** the resting picture's screen circle as a rect (CSS px) or null */
  frameRect(): ScreenRect | null;
  preload(image: string): void;
  /** prefetch a creator's rich rider (idle, low priority) when their post is next */
  preloadRider(member: string): void;
  stats(): StageStats;
  dispose(): void;
};

const QS = () => new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
const CROWNS = ['#f79fbd', '#f6b14a', '#79d6b4', '#b9a4f4', '#f7b57c', '#8cc4f4', '#f2d45a', '#f5907c', '#e0a2f2', '#6fcf9a', '#f39ab4', '#9fd456'];
/** the picture's radius in world units (the frame is placed at the distance that gives the wanted screen size) */
const R = 1.3;
const RING_OUT = R * FRAME_OUTER;
const easeOut = (u: number) => 1 - Math.pow(1 - u, 3);
const easeIn = (u: number) => u * u * u;
const sstep = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);

const FULL_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const BLUR_FS = `uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv;
void main(){
  vec4 c = texture2D(tex, vUv) * 0.227;
  c += texture2D(tex, vUv + dir * 1.385) * 0.316; c += texture2D(tex, vUv - dir * 1.385) * 0.316;
  c += texture2D(tex, vUv + dir * 3.231) * 0.070; c += texture2D(tex, vUv - dir * 3.231) * 0.070;
  gl_FragColor = c;
}`;

type Slot = {
  f: WingedFrame;
  g: THREE.Group;
  wings: THREE.Object3D[];
  tex: THREE.Texture | null;
  fx: ShowFx;
  image: string;
  title: string;
  meta: string;
  alpha: number;
  rot: number;
  /** wing flap: amplitude (rad) and speed (Hz); idle float on/off */
  flapA: number;
  flapHz: number;
  idle: number;
  phase: number;
  /** the creator rider's base (world) this frame, or null */
  rbase: THREE.Vector3 | null;
  /** the rider's screen offset from its preferred spot (px, eased), so its face stays clear of the plate / ring / 8 disc */
  roff: { x: number; y: number; s: number } | null;
  /**
   * the rider's resolved spot (owner 12/19: no flashing in odd places): resolved ONCE against the frame's REST pose when the frame has
   * landed (and the DOM keep-outs belong to this post), then the figure pops in right there and stays; a leaving post's rider pops out at
   * that same spot (it never travels with the frame or from anywhere else). rIn / rOut: when it popped in / started popping out (ms).
   */
  rAt: THREE.Vector3 | null;
  rIn: number | null;
  rOut: number | null;
  idleAt: number | null;
  /** which showing this is (a post can come round again later): the trace keys a rider by it */
  showN: number;
  /** rider timing (owner policy: never wait): when the post was given to the slot, when its first figure showed, when the rich one took over */
  shownAt: number;
  firstAt: number | null;
  rigAt: number | null;
  rigOwner: string | null;
  warm: boolean;
  leaving: boolean;
};
type Anim = { u: number; dur: number; step: (u: number) => void; done: () => void };

export function createStage(host: HTMLElement, o: { trees: TreeSpot[]; reduced: boolean; /** draw the frames as DOM (the shared kit) from framePoses(); false = the 3D placeholder */ domFrames?: boolean; /** fast sorting (client 2026-12-19): short arrivals and exits */ fast?: boolean; /** a seat at an oshi tree (components/showtime/seat.ts): where, the mini seat model, and its tree (left out: it stands behind the viewer) */ seat?: { x: number; z: number; yaw: number; treeUid: number }; /** the post's creator rides beside the frame as a live 3D figure (the meadow friends' near-LOD kit: Bati + member head), not a bake */ rider3d?: boolean; /** the cinematic entry (lib/showtime/dive.ts): the plaza's hand-off camera the stage starts at */ dive?: Pose; /** My Tree's growth stage in this plaza (the player's, or the visited host's) */ homeStage?: number }): StageApi {
  const q = QS();
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  // (R132 perf: reading each program's info log right after linking forces a synchronous compile, a long task per new material;
  // ?shadercheck=1 brings the checks back for debugging)
  renderer.debug.checkShaderErrors = q.get('shadercheck') === '1';
  const DPR_Q = Number(q.get('dpr')) || 0;
  let dpr = DPR_Q || Math.min(STANDARD_DPR, window.devicePixelRatio || 1);
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.autoClear = false;
  renderer.info.autoReset = false;
  host.appendChild(renderer.domElement);
  renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none';
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);
  let gone = false;
  const NO_BLUR = q.get('showblur') === '0';
  const RICH = q.get('showrich') !== '0';
  const ARMS = q.get('showarms') === '1';
  /** who sits in the foreground: fp = first person (the sofa's arms), back = your own head from behind, pair = your head (left) + Bati (right) */
  // client 2026-12-18: first person only; back / pair stay as a dev comparison behind ?dev=1
  const SEAT = ((v) => (q.get('dev') === '1' && (v === 'back' || v === 'pair') ? v : 'fp'))(q.get('showseat'));

  // the planet's Showtime look (PlanetConfig.showtime, lib/showtime/theme.ts): Jupiter's garden or Mercury's reef behind the posts
  const TH = showtimeThemeOf(currentPlanet());
  const REEF = TH.background === 'reef';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PAL.skyMid);
  scene.fog = new THREE.Fog(new THREE.Color(REEF ? '#e2e6f0' : '#ead9e6'), 40, 120);
  scene.add(new THREE.HemisphereLight(new THREE.Color('#e6dcff'), new THREE.Color(REEF ? '#a9e0d6' : '#b8d070'), 1.2));
  const sun = new THREE.DirectionalLight(new THREE.Color('#fff2cc'), 2.1);
  sun.position.set(-0.75, 1, 0.55);
  scene.add(sun);
  const cam = new THREE.PerspectiveCamera(62, 1, 0.1, 900);
  const SPOT = o.seat ?? SOFA_SPOT;
  const { eye, fwd } = seatFrame(SPOT);
  BEND.uBend.value = 0.011;
  BEND.uFocus.value.set(eye.x, eye.z);
  const bendAt = (x: number, z: number) => -BEND.uBend.value * ((x - eye.x) ** 2 + (z - eye.z) ** 2);

  // sky dome (gradient) and Jupiter low in the stage's sky
  const sky = new THREE.Mesh(
    keep(new THREE.SphereGeometry(400, 20, 10)),
    keep(new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { a: { value: new THREE.Color(PAL.skyTop) }, b: { value: new THREE.Color(PAL.skyMid) }, c: { value: new THREE.Color(PAL.skyLow) } },
      vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 a; uniform vec3 b; uniform vec3 c; varying vec3 vp; void main(){ float h = vp.y + 0.06; vec3 col = mix(c, b, smoothstep(0.0, 0.14, h)); col = mix(col, a, smoothstep(0.18, 0.42, h)); gl_FragColor = vec4(col, 1.0);\n#include <colorspace_fragment>\n}',
    })),
  );
  sky.renderOrder = -10;
  scene.add(sky);
  const jup = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), keep(new THREE.MeshBasicMaterial({ map: keep(planetDiscTex()), color: discColour(), transparent: true, fog: false, depthWrite: false })));
  jup.scale.setScalar(44);
  jup.renderOrder = -7;
  scene.add(jup);
  const jupDir = new THREE.Vector3().copy(fwd).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.32).setY(0.36).normalize().multiplyScalar(300);
  {
    const r = rng(5);
    const n = 16;
    const im = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 0.625)), keep(new THREE.MeshBasicMaterial({ map: keep(cloudTex()), transparent: true, depthWrite: false, fog: false })), n);
    const m = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(fwd.x, fwd.z) + (i / (n - 1) - 0.5) * 2.2 + (r() - 0.5) * 0.1;
      m.position.set(eye.x + Math.sin(a) * 240, -14 + r() * 10, eye.z + Math.cos(a) * 240);
      m.scale.setScalar(40 + r() * 30);
      m.lookAt(eye.x, 0, eye.z);
      m.updateMatrix();
      im.setMatrixAt(i, m.matrix);
    }
    im.renderOrder = -8;
    im.frustumCulled = false;
    scene.add(im);
  }

  // the island top, path, cliff
  // (the reef: the same ground recoloured as mint shallows, no grass tile)
  // the same ground material as the plaza (owner 12/19: the grass looked different when sitting): the planet's painted ground tile (set c,
  // the plaza's default; Mercury's sea tile on the reef) over the ground's vertex colours, the planet's ground tint; until it loads, the
  // brush grass. The reef recolours the same mesh as mint shallows (reefGround), as the plaza does.
  const groundMat = keep(toon({ vertexColors: true, map: keep(FLAGS.paint ? brushGrassTex() : grassTex()) }, REEF ? 'gr' : 'g'));
  tintGround(groundMat);
  const ground = new THREE.Mesh(keep(groundGeo()), groundMat);
  if (REEF) reefGround(ground.geometry);
  void loadPaintTex('c', 'ground').then((gr) => {
    if (!gr || gone) return;
    keep(gr.tex);
    gr.tex.repeat.set(0.5, 0.5);
    groundMat.map = gr.tex;
    groundMat.color.setRGB(gr.inv.x, gr.inv.y, gr.inv.z);
    tintGround(groundMat);
    groundMat.needsUpdate = true;
  });
  const path = new THREE.Mesh(keep(pathGeo(pathPoints(), 3.2)), keep(toon({ map: keep(pathTex()), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }, 'pa')));
  // (the layered cliff, ~12k triangles, is left out: from the seat only its far lip would show, and the garden is out of focus)
  for (const m of [ground, path]) (m.frustumCulled = false), scene.add(m);

  // trees (all but My Tree, behind the sofa): instanced trunks + crowns
  // the sofa: My Tree stands behind it (left out); a tree seat: its own tree is behind, the plaza's middle tree in front
  const behind = o.trees.filter((t) => (o.seat ? t.uid !== o.seat.treeUid : t.kind !== 'home'));
  // the reef draws its shell islands on the same spots instead of trees (and no uchiwa, bushes, flowers or tufts)
  const trees = REEF ? [] : behind.filter((t) => t.kind !== 'home');
  const reef = REEF ? createReefBackdrop(keep, behind, () => gone) : null;
  // My Tree, where it is in view (an oshi seat looks across the plaza at it): the real model at its growth stage, as the plaza draws it
  // (owner 12/19: it showed as a generic tree); the visited host's tree in their plaza (o.homeStage is that plaza's stage)
  const homeT = !REEF ? behind.find((t) => t.kind === 'home') : undefined;
  // the first frame waits for it (at most 2.5 s): the entry never shows the plaza without its My Tree, nor the tree popping in mid-move
  // (the reef: My Island and the islets come from the backdrop's own loads; the cinematic entry also waits for its shaders, below)
  let held = !!homeT || !!reef || !!o.dive;
  const assetsReady: Promise<unknown> = homeT || reef
    ? Promise.race([homeT ? createHomeTree(keep, homeT, o.homeStage ?? 7, () => gone).then((g) => g && !gone && scene.add(g)) : reef!.ready, new Promise((r) => setTimeout(r, 2500))])
    : Promise.resolve();
  if (reef) {
    reef.update(eye.x, eye.z);
    scene.add(reef.group);
    if (reef.foam) scene.add(reef.foam);
    scene.add(createReefDressing(keep, o.trees, eye, fwd));
  }
  // the garden is out of focus: the lighter crown LOD everywhere except a tree right next to the sofa
  const near = trees.filter((t) => Math.hypot(t.x - eye.x, t.z - eye.z) < 8), far = trees.filter((t) => !near.includes(t));
  const trunkIm = new THREE.InstancedMesh(keep(trunkGeo()), keep(toon({ color: new THREE.Color('#d39447') }, 't')), Math.max(1, trees.length));
  const crownMat = keep(leafy(toon({ color: 0xffffff, vertexColors: true }, 'cr'), 9, 'cr'));
  const crownNear = new THREE.InstancedMesh(keep(crownGeo(3)), crownMat, Math.max(1, near.length));
  const crownFar = new THREE.InstancedMesh(keep(crownGeoLo(3)), crownMat, Math.max(1, far.length));
  {
    const m = new THREE.Matrix4(), qq = new THREE.Quaternion(), c = new THREE.Color();
    trees.forEach((t, i) => trunkIm.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, 0, t.z), qq.setFromEuler(new THREE.Euler(0, (t.uid * 1.7) % 6.28, 0)), new THREE.Vector3(t.h * 1.25, t.h, t.h * 1.25))));
    const put = (im: THREE.InstancedMesh, list: TreeSpot[]) =>
      list.forEach((t, i) => {
        im.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, 0, t.z), qq.setFromEuler(new THREE.Euler(0, (t.uid * 1.7) % 6.28, 0)), new THREE.Vector3(t.h * 1.15, t.h, t.h * 1.15)));
        im.setColorAt(i, c.set(t.crown ?? (t.cat >= 0 ? CROWNS[t.cat % CROWNS.length] : PAL.crown)));
      });
    put(crownNear, near);
    put(crownFar, far);
    trunkIm.count = trees.length;
    crownNear.count = near.length;
    crownFar.count = far.length;
    for (const im of [trunkIm, crownNear, crownFar]) (im.frustumCulled = false), scene.add(im);
    // the plaza's ink outline on the trunks and crowns (the same hull widths), so the trees read as the plaza's trees
    if (FLAGS.outline && trees.length) for (const [im, w] of [[trunkIm, 0.014], [crownNear, 0.02], [crownFar, 0.02]] as const) if (im.count) scene.add(hullOf(im, w, 'st' + w + im.uuid.slice(0, 4), keep));
  }
  // the cinematic entry at an oshi seat starts with the seat's own tree in view (the plaza shows it): draw it too, as its own small group,
  // and dissolve it (dithered alpha) as the camera swings past it toward the seat (lib/showtime/dive.ts); the seated view never sees it
  const ownT = !REEF && o.dive && o.seat ? o.trees.find((t) => t.uid === o.seat!.treeUid) : undefined;
  const ownTree = new THREE.Group();
  if (ownT) {
    const m = new THREE.Matrix4(), qq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (ownT.uid * 1.7) % 6.28, 0));
    const tr = new THREE.Mesh(trunkGeo(), keep(toon({ color: new THREE.Color('#d39447'), alphaHash: true }, 'tdv')));
    tr.applyMatrix4(m.compose(new THREE.Vector3(ownT.x, 0, ownT.z), qq, new THREE.Vector3(ownT.h * 1.25, ownT.h, ownT.h * 1.25)));
    const cr = new THREE.Mesh(crownGeo(3), keep(leafy(toon({ color: new THREE.Color(ownT.crown ?? (ownT.cat >= 0 ? CROWNS[ownT.cat % CROWNS.length] : PAL.crown)), vertexColors: true, alphaHash: true }, 'crdv'), 9, 'crdv')));
    cr.applyMatrix4(m.compose(new THREE.Vector3(ownT.x, 0, ownT.z), qq, new THREE.Vector3(ownT.h * 1.15, ownT.h, ownT.h * 1.15)));
    for (const x of [tr, cr]) (keep(x.geometry), (x.frustumCulled = false), ownTree.add(x));
    scene.add(ownTree);
  }
  const ring = trees.filter((t) => t.kind === 'ring');
  let uSprites: Awaited<ReturnType<typeof createUchiwaSprites>> = null;
  if (!REEF && ring.length && q.get('showfans') !== '0')
    void createUchiwaSprites(keep, ring.map((t) => ({ x: t.x, z: t.z, h: t.h, word: t.word ?? CATEGORIES[t.cat]?.name ?? '' }))).then((u) => {
      if (!u || gone) return;
      uSprites = u;
      scene.add(u.group);
    });
  // bushes, flowers, tufts, blob shadows
  // only the bushes in front of the sofa (the rest are never seen from the seat; ~240 triangles each)
  const bushes = REEF ? [] : bushSpots(o.trees).filter((b) => { const dx = b.x - eye.x, dz = b.z - eye.z, d = Math.hypot(dx, dz); return d < 34 && (dx * fwd.x + dz * fwd.z) / d > 0.35; });
  const bushIm = new THREE.InstancedMesh(keep(bushGeo()), keep(leafy(toon({ color: new THREE.Color('#62c44e'), vertexColors: true }, 'bu'), 7, 'bu')), Math.max(1, bushes.length));
  {
    const m = new THREE.Matrix4(), qq = new THREE.Quaternion();
    bushes.forEach((b, i) => bushIm.setMatrixAt(i, m.compose(new THREE.Vector3(b.x, 0, b.z), qq.setFromEuler(new THREE.Euler(0, i, 0)), new THREE.Vector3(1.7 * b.s, 1.5 * b.s, 1.7 * b.s))));
    bushIm.count = bushes.length;
    bushIm.frustumCulled = false;
    scene.add(bushIm);
  }
  const scatter = (n: number, seed: number) => {
    const r = rng(seed);
    const out: { x: number; z: number; s: number }[] = [];
    const a0 = Math.atan2(fwd.x, fwd.z);
    for (let i = 0; out.length < n && i < n * 30; i++) {
      const a = a0 + (r() - 0.5) * 1.6, d = 5 + Math.pow(r(), 1.4) * 28;
      const x = eye.x + Math.sin(a) * d, z = eye.z + Math.cos(a) * d;
      if (islandD(x, z) > edgeAt(x, z) - 1.5 || distToPath(x, z) < 2 || o.trees.some((t) => Math.hypot(t.x - x, t.z - z) < (t.kind === 'home' ? 5 : 1.4))) continue;
      out.push({ x, z, s: 0.7 + r() * 0.6 });
    }
    return out;
  };
  const flowers = REEF ? [] : scatter(150, 77), tufts = REEF ? [] : scatter(70, 41);
  const flowerIm = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(0.55, 0.55)), keep(new THREE.MeshBasicMaterial({ map: keep(flowerTex()), alphaTest: 0.5, side: THREE.DoubleSide })), Math.max(1, flowers.length));
  const tuftIm = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)), keep(new THREE.MeshBasicMaterial({ map: keep(tuftTex()), alphaTest: 0.5, side: THREE.DoubleSide, color: new THREE.Color('#f4fbe8') })), Math.max(1, tufts.length));
  {
    const m = new THREE.Matrix4(), c = new THREE.Color();
    const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(fwd.x, fwd.z) + Math.PI);
    const qf = yaw.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, 0, 0)));
    const tints = ['#ffffff', '#ffffff', '#ffe27a', '#ffb3c8'];
    flowers.forEach((f, i) => (flowerIm.setMatrixAt(i, m.compose(new THREE.Vector3(f.x, 0.3 * f.s + bendAt(f.x, f.z), f.z), qf, new THREE.Vector3(f.s, f.s, f.s))), flowerIm.setColorAt(i, c.set(tints[i % 4]))));
    tufts.forEach((t, i) => tuftIm.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, bendAt(t.x, t.z), t.z), yaw, new THREE.Vector3(t.s * 1.1, t.s * 0.9, 1))));
    flowerIm.count = flowers.length;
    tuftIm.count = tufts.length;
    for (const im of [flowerIm, tuftIm]) (im.frustumCulled = false), scene.add(im);
  }
  const blobs = [...trees.map((t) => ({ x: t.x + 0.3, z: t.z + 0.3, r: t.h * 0.55 })), ...bushes.map((b) => ({ x: b.x, z: b.z, r: 1.4 * b.s })), { x: SPOT.x, z: SPOT.z, r: o.seat ? 1.9 : 3.4 }];
  const blobIm = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1)), keep(new THREE.MeshBasicMaterial({ map: keep(blobTex()), color: new THREE.Color(REEF ? '#2f7f86' : '#2d6a2a'), transparent: true, opacity: 0.42, depthWrite: false })), blobs.length);
  {
    const m = new THREE.Matrix4(), flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    blobs.forEach((b, i) => blobIm.setMatrixAt(i, m.compose(new THREE.Vector3(b.x, 0.06 + bendAt(b.x, b.z), b.z), flat, new THREE.Vector3(b.r * 2, b.r * 2, 1))));
    blobIm.renderOrder = 1;
    blobIm.frustumCulled = false;
    scene.add(blobIm);
  }

  // the sofa in the world (seen while sitting down / standing up)
  const sofa = worldSofa(keep, keep(o.seat ? seatGeometryFor(currentPlanet()) : sofaGeometryFor(currentPlanet())));
  sofa.position.set(SPOT.x, 0, SPOT.z);
  sofa.rotation.y = SPOT.yaw;
  scene.add(sofa);
  // Mercury: the modelled open clam (the sofa, or its smaller copy at a seat)
  if (TH.seat === 'shell' && clamGlbOn())
    void loadClam().then((c) => {
      if (!c || gone) return;
      for (const ch of sofa.children) ch.visible = false;
      sofa.add(clamGroup(keep, keep(fitClam(c.geo, o.seat ? CLAM_SEAT_BOX : CLAM_SOFA_BOX)), c.map, 'clamst'));
    });

  // a few butterflies drifting over the garden (one instanced draw; flapped in the vertex shader; they blur with the garden)
  const NB = 5;
  const bGeo = keep(new THREE.PlaneGeometry(1, 0.7, 2, 1));
  bGeo.setAttribute('aPh', new THREE.InstancedBufferAttribute(new Float32Array(NB).map((_, i) => i * 1.7), 1));
  const wingsTex = keep(new THREE.TextureLoader().load('/lab/planet-mini/wings.webp', (t) => (t.colorSpace = THREE.SRGBColorSpace)));
  wingsTex.colorSpace = THREE.SRGBColorSpace;
  const bMat = keep(new THREE.MeshBasicMaterial({ map: wingsTex, alphaTest: 0.4, side: THREE.DoubleSide }));
  const uTime = { value: 0 };
  bMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'uniform float uTime;\nattribute float aPh;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      'vec3 transformed = vec3(position); float fa = 0.25 + 0.95 * abs(sin(uTime * 8.0 + aPh)); transformed.z = abs(position.x) * sin(fa); transformed.x = position.x * cos(fa);',
    );
  };
  bMat.customProgramCacheKey = () => 'stwing';
  const bIm = new THREE.InstancedMesh(bGeo, bMat, NB);
  bIm.frustumCulled = false;
  // (Jupiter's garden butterflies; the reef has none)
  if (!REEF) scene.add(bIm);
  const tints = ['#f7c6d0', '#cfe4f6', '#fdeab0', '#e2d4f6', '#d4efde'];
  for (let i = 0; i < NB; i++) bIm.setColorAt(i, new THREE.Color(tints[i % tints.length]));
  const flyers = Array.from({ length: NB }, (_, i) => ({ a: i * 1.3, r: 4 + i * 2.2, h: 1.4 + (i % 3) * 0.9, w: 0.22 + i * 0.06, d: 9 + i * 3 }));

  // ---- the front layer: winged round frames + petals (sharp) ----
  const front = new THREE.Scene();
  front.add(new THREE.HemisphereLight(new THREE.Color('#f4ecff'), new THREE.Color('#d8e0b0'), 1.3));
  const fSun = new THREE.DirectionalLight(new THREE.Color('#fff2cc'), 1.6);
  fSun.position.set(-0.6, 1, 0.8);
  front.add(fSun);
  // the 3D creator riders (o.rider3d), a quality ladder (?riderq=s|m|r; default by screen: r on tablet / desktop, s on phone; steps down when slow):
  //   s  the meadow's near-LOD friend kit ('sit': member on their Bati, real head; instanced, ~2-4k tris)
  //   m  the full lab rig (createPlanetMini: the planet's Bati form + the member, real animation clip), no ink hulls
  //   r  the full lab rig with its ink hulls (the character viewer's model, outlined like the meadow)
  // Loaded lazily, only when a rider is shown; at most 2 rigs kept (the leaving and the arriving frame's creators).
  const RQ0 = q.get('riderq');
  let riderTier: 's' | 'm' | 'r' = RQ0 === 's' || RQ0 === 'm' || RQ0 === 'r' ? RQ0 : Math.min(window.innerWidth, window.innerHeight) >= 700 ? 'r' : 's';
  let riderStat: StageStats['rider'] = o.rider3d ? { tier: riderTier, loadMs: 0, tris: 0, draws: 0, texBytes: 0 } : undefined;
  let riders: ReturnType<typeof createFriendKits> | null = null;
  const initKits = async () => {
    if (riders || gone) return;
    const t0 = performance.now();
    const { MEMBERS } = await import('@/components/lab/planetmini/scene');
    const heads = await Promise.all(RIDER_MEMBERS.map((id) => { const d = MEMBERS.find((m) => m.id === id); return d?.head ? loadHead(d.head, d.yaw ?? -90) : Promise.resolve(null); }));
    if (gone) return;
    for (const h of heads) if (h) keep(h.geo);
    const blank = keep(new THREE.DataTexture(new Uint8Array([255, 255, 255, 0]), 1, 1));
    blank.needsUpdate = true;
    // the planet's light kit (PlanetConfig.rider.friendKit: Jupiter's winged Bati, Mercury's jelly)
    const k = createFriendKits({ form: TH.rider.friendKit, keep, max: 2, cardTex: blank, headCell: () => 0, gradientMap: toonRamp(), decorate: (m) => m, headScale: 0.5, headMode: 'full', fullHeads: 2, fullIn: 999, fullOut: 999 });
    k.setHeads(heads);
    front.add(k.group);
    riders = k;
    if (riderTier === 's' && riderStat) riderStat.loadMs = Math.round(performance.now() - t0);
  };
  type Rig = { root: THREE.Group; api: { tick?: (dt: number) => void; dispose: () => void }; member: string; h: number; tris: number; draws: number; texBytes: number };
  const rigs = new Map<string, Promise<Rig | null>>();
  const rigOf = (member: string): Promise<Rig | null> => {
    let p = rigs.get(member);
    if (!p) {
      const t0 = performance.now();
      p = import('@/components/lab/planetmini/scene').then(async ({ createPlanetMini }) => {
        const a = createPlanetMini(document.createElement('canvas'), { member, planet: riderForm(), clip: 'planet', view: 'q3', partner: true, ink: riderTier === 'r' && FLAGS.outline, nofan: true, speed: 1, embed: true });
        await a.ready;
        if (gone) return (a.dispose(), null);
        const root = a.root?.();
        if (!root) return (a.dispose(), null);
        // (tier m = the same full model without its ink hulls: about half the triangles; a mesh simplifier broke the painted Bati's UVs)
        root.updateMatrixWorld(true);
        const bb = new THREE.Box3().setFromObject(root);
        let tris = 0, draws = 0, texBytes = 0;
        const texSeen = new Set<THREE.Texture>();
        root.traverse((o3) => {
          const m = o3 as THREE.Mesh;
          if (!m.isMesh || !m.visible) return;
          draws++;
          tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
          for (const mat of ([] as THREE.Material[]).concat(m.material)) for (const v of Object.values(mat)) if ((v as THREE.Texture)?.isTexture && !texSeen.has(v as THREE.Texture)) {
            texSeen.add(v as THREE.Texture);
            const img = (v as THREE.Texture).image as { width?: number; height?: number } | undefined;
            texBytes += (img?.width ?? 0) * (img?.height ?? 0) * 4 * 1.33;
          }
        });
        const rig: Rig = { root, api: a, member, h: Math.max(0.01, bb.max.y - bb.min.y), tris, draws, texBytes };
        root.userData.y0 = bb.min.y;
        root.visible = false;
        front.add(root);
        if (riderStat) Object.assign(riderStat, { loadMs: Math.round(performance.now() - t0), tris, draws, texBytes: Math.round(texBytes) });
        // keep at most 2 rigs (the leaving and the arriving creator)
        if (rigs.size > 2) for (const [k2, pr] of rigs) if (k2 !== member && rigs.size > 2) { rigs.delete(k2); rigNow.delete(k2); void pr.then((r) => r && (front.remove(r.root), r.api.dispose())); }
        return rig;
      });
      rigs.set(member, p);
    }
    return p;
  };
  const rigNow = new Map<string, Rig>();
  const RIG_TIP = -(Number(q.get('rigtip')) || 0.38);
  // the cheap figure is always ready first (heads prefetched at once); the rich rig loads lazily per creator
  if (o.rider3d) void initKits();
  // the winged round frame: ONE swap point (wingedFrame.ts; the shared frame kit replaces it)
  const mkSlot = (): Slot => {
    const f = createWingedFrame(keep, R);
    f.group.visible = false;
    // DOM frames: the group still flies (its pose is read by framePoses) but is never drawn
    if (!o.domFrames) front.add(f.group);
    return { f, g: f.group, wings: f.wings, tex: null, fx: 'left', image: '', title: '', meta: '', rbase: null, roff: null, rAt: null, rIn: null, rOut: null, idleAt: null, showN: 0, shownAt: 0, firstAt: null, rigAt: null, rigOwner: null, warm: false, leaving: false, alpha: 1, rot: 0, flapA: 0.4, flapHz: 2, idle: 0, phase: 0 };
  };
  const slots = [mkSlot(), mkSlot()];
  let cur: Slot | null = null;
  const setAlpha = (s: Slot, a: number) => ((s.alpha = a), s.f.setAlpha(a));

  // petals and tiny silver paint dabs (front, one instanced draw, CPU particles)
  const NP = 56;
  const pIm = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(0.11, 0.11)), keep(new THREE.MeshBasicMaterial({ map: keep(makePetalTex()), transparent: true, alphaTest: 0.35, depthWrite: false, side: THREE.DoubleSide })), NP);
  pIm.frustumCulled = false;
  pIm.renderOrder = 3;
  front.add(pIm);
  const parts = Array.from({ length: NP }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 9, max: 1, spin: 0, rot: 0, s: 1 }));
  // the reef: sea-glass pastels instead of Jupiter's blossom pinks
  const PET = REEF ? ['#d6f1ea', '#ffffff', '#cfe6f6', '#f3d9e6'] : ['#f9d4de', '#ffffff', '#f3c4d6', '#e8dcf6'], SILVER = ['#ffffff', '#e6ecf5', '#d5dde9'];
  let pi = 0;
  const emit = (at: THREE.Vector3, n: number, kind: 'petal' | 'silver', spread = 0.8) => {
    if (o.reduced) return;
    for (let k = 0; k < n; k++) {
      const P = parts[pi];
      pIm.setColorAt(pi, new THREE.Color((kind === 'petal' ? PET : SILVER)[k % (kind === 'petal' ? 4 : 3)]));
      pi = (pi + 1) % NP;
      P.p.copy(at).add(new THREE.Vector3((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * 0.3));
      P.v.set((Math.random() - 0.5) * 0.5, 0.05 + Math.random() * 0.3, (Math.random() - 0.5) * 0.3);
      P.life = 0;
      P.max = kind === 'petal' ? 1.4 + Math.random() * 1 : 0.5 + Math.random() * 0.5;
      P.spin = (Math.random() - 0.5) * 5;
      P.s = kind === 'petal' ? 0.9 + Math.random() * 0.7 : 0.35 + Math.random() * 0.3;
    }
    if (pIm.instanceColor) pIm.instanceColor.needsUpdate = true;
  };

  // ---- the seated foreground ----
  const fg = new THREE.Scene();
  fg.add(new THREE.HemisphereLight(new THREE.Color('#f2e6ff'), new THREE.Color('#c8d890'), 1.25));
  const fgSun = new THREE.DirectionalLight(new THREE.Color('#fff2cc'), 1.8);
  fgSun.position.set(-0.6, 1, 0.3);
  fg.add(fgSun);
  const fgCam = new THREE.PerspectiveCamera(62, 1, 0.05, 20);
  const fgM = foregroundMaterials(keep);
  const mkCockpit = (geo: THREE.BufferGeometry) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geo, fgM.body));
    if (fgM.ink) g.add(new THREE.Mesh(geo, fgM.hull));
    g.userData.geo = geo;
    return g;
  };
  let cockpit = mkCockpit(currentCockpitGeometry(1));
  fg.add(cockpit);

  // ---- the blur chain (1/4 resolution, linear half-float targets) ----
  const rtOpts = { type: THREE.HalfFloatType, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
  const rtA = keep(new THREE.WebGLRenderTarget(4, 4, rtOpts));
  const rtB = keep(new THREE.WebGLRenderTarget(4, 4, { ...rtOpts, depthBuffer: false }));
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const tri = keep(new THREE.BufferGeometry());
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const blurMat = keep(new THREE.ShaderMaterial({ uniforms: { tex: { value: null }, dir: { value: new THREE.Vector2() } }, vertexShader: FULL_VS, fragmentShader: BLUR_FS, depthTest: false, depthWrite: false }));
  const compMat = keep(new THREE.ShaderMaterial({
    uniforms: { tex: { value: null }, uAlpha: { value: 1 }, uRich: { value: RICH ? 1 : 0 }, uAspect: { value: 1 } },
    vertexShader: FULL_VS,
    // the out-of-focus garden; RICH (default; ?showrich=0 = off): a soft warm painted vignette and a fine paper grain over it (no glow)
    fragmentShader: `uniform sampler2D tex; uniform float uAlpha; uniform float uRich; uniform float uAspect; varying vec2 vUv;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main(){
  vec3 c = texture2D(tex, vUv).rgb;
  c = mix(c, vec3(dot(c, vec3(0.3,0.55,0.15))), 0.08) * 1.02 + 0.015;
  if (uRich > 0.5) {
    vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0);
    float v = smoothstep(0.35, 0.95, length(q) * 1.15);
    c = mix(c, c * vec3(0.8, 0.72, 0.78) + vec3(0.04, 0.015, 0.03), v * 0.8);
    float g = h21(floor(gl_FragCoord.xy / 1.5)) - 0.5;
    c += g * 0.03;
  }
  gl_FragColor = vec4(c, uAlpha);
  #include <colorspace_fragment>
}`,
    transparent: true, depthTest: false, depthWrite: false,
  }));
  const quad = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(tri, blurMat);
  quad.frustumCulled = false;
  const pass = new THREE.Scene();
  pass.add(quad);
  const fullPass = (mat: THREE.Material, target: THREE.WebGLRenderTarget | null) => {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(pass, ortho);
  };

  // ---- the foreground viewers (?showseat=back|pair) and the author portraits (?showauthor=with): baked once into cards ----
  const viewers = new THREE.Group();
  viewers.visible = false;
  fg.add(viewers);
  const bakeScene = new THREE.Scene();
  bakeScene.add(new THREE.HemisphereLight(new THREE.Color('#e6e0ff'), new THREE.Color('#c8dca0'), 1.5));
  const bakeSun = new THREE.DirectionalLight(new THREE.Color('#fff1dc'), 1.7);
  bakeSun.position.set(-0.5, 1, 0.6);
  bakeScene.add(bakeSun);
  /** render `obj` framed by an orthographic box into a card; blur > 0 = out of focus (premultiplied alpha, so the soft edge stays clean) */
  const renderCard = (obj: THREE.Object3D, from: THREE.Vector3, at: THREE.Vector3, half: number, size: number, blur: number) => {
    const a = keep(new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType }));
    const oc = new THREE.OrthographicCamera(-half, half, half, -half, 0.05, 50);
    oc.position.copy(from);
    oc.lookAt(at);
    bakeScene.add(obj);
    const b0 = BEND.uBend.value;
    BEND.uBend.value = 0;
    renderer.setRenderTarget(a);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(bakeScene, oc);
    BEND.uBend.value = b0;
    bakeScene.remove(obj);
    if (blur > 0) {
      const b = keep(new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false }));
      for (let it = 0; it < blur; it++) {
        blurMat.uniforms.tex.value = a.texture;
        blurMat.uniforms.dir.value.set((1 + it) / size, 0);
        fullPass(blurMat, b);
        blurMat.uniforms.tex.value = b.texture;
        blurMat.uniforms.dir.value.set(0, (1 + it) / size);
        fullPass(blurMat, a);
      }
    }
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, 1);
    return a;
  };
  const cardMat = (tex: THREE.Texture) =>
    keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { map: { value: tex } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      // the card's sides and top fade out (a cropped bake never shows a hard edge); the bottom is cut by the screen
      fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main(){ vec4 c = texture2D(map, vUv); c *= smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x) * smoothstep(1.0, 0.8, vUv.y); gl_FragColor = c;\n#include <colorspace_fragment>\n}',
    }));
  const rigCache = new Map<string, Promise<THREE.Object3D | null>>();
  const loadRig = (member: string) => {
    let p = rigCache.get(member);
    if (!p) {
      p = import('@/components/lab/planetmini/scene').then(async ({ createPlanetMini }) => {
        const a = createPlanetMini(document.createElement('canvas'), { member, planet: riderForm(), clip: 'planet', view: 'behind', partner: true, ink: false, nofan: true, speed: 1, embed: true, t: 0.7 });
        await a.ready;
        if (gone) return (a.dispose(), null);
        a.tick?.(0.3);
        const root = a.root?.() ?? null;
        root?.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).side === THREE.BackSide) m.visible = false; });
        // the rig's painted wings load their texture a moment later: wait for it (a wing plane without its picture bakes as a pale rectangle)
        const unready = () => { let n = 0; root?.traverse((o) => { const m = o as THREE.Mesh; const mt = m.material as THREE.MeshLambertMaterial; if (m.isMesh && m.visible && mt?.transparent && mt.alphaTest > 0 && !mt.map) n++; }); return n; };
        for (let k = 0; k < 30 && unready(); k++) await new Promise((r) => setTimeout(r, 100));
        root?.traverse((o) => { const m = o as THREE.Mesh; const mt = m.material as THREE.MeshLambertMaterial; if (m.isMesh && mt?.transparent && mt.alphaTest > 0 && !mt.map) m.visible = false; });
        // left the stage while the rig was loading / waiting for its wings: give it back now (the stage's own dispose has already run)
        if (gone) return (a.dispose(), null);
        disposables.push({ dispose: () => a.dispose() });
        return root;
      });
      rigCache.set(member, p);
    }
    return p;
  };
  const underBone = (o: THREE.Object3D) => { for (let p = o.parent; p; p = p.parent) if ((p as THREE.Bone).isBone) return true; return false; };
  let viewerLayout: (() => void) | null = null;
  const selfMember = q.get('member') ?? 'p2';
  if (SEAT !== 'fp')
    void (async () => {
      const rig = await loadRig(selfMember);
      if (!rig || gone) return;
      rig.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(rig);
      const H = bb.max.y - bb.min.y, cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
      const planes: { m: THREE.Mesh; place: () => void }[] = [];
      if (SEAT === 'back') {
        // your own head and shoulders from just behind, big, out of focus, cropped by the bottom edge
        const top = bb.max.y;
        const at = new THREE.Vector3(cx, top - H * 0.24, cz);
        const t = renderCard(rig, at.clone().add(new THREE.Vector3(0, H * 0.1, -6)), at, H * 0.36, 192, 3);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), cardMat(t.texture));
        planes.push({ m, place: () => { const { ex, by } = fgEdges(); const w = Math.max(ex * 1.25, -by * 1.1); m.scale.set(w, w, 1); m.position.set(0, by + w * 0.28, -2.2); } });
      } else {
        // left: your head (the rider hidden but the head) from behind; right: Bati (the rider hidden) from behind-right
        const hidden: THREE.Object3D[] = [];
        rig.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.visible && !((m as THREE.SkinnedMesh).isSkinnedMesh || underBone(m))) (m.visible = false), hidden.push(m); });
        const atH = new THREE.Vector3(cx, bb.max.y - H * 0.2, cz);
        const tH = renderCard(rig, atH.clone().add(new THREE.Vector3(0.6, H * 0.08, -6)), atH, H * 0.32, 192, 3);
        hidden.forEach((o) => (o.visible = true));
        const shown: THREE.Object3D[] = [];
        // Bati alone: the rider and the big painted wing planes off (blurred, the wings smear into a pale sheet)
        rig.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.visible && ((m as THREE.SkinnedMesh).isSkinnedMesh || underBone(m) || (m.material as THREE.Material).transparent)) (m.visible = false), shown.push(m); });
        const atB = new THREE.Vector3(cx, bb.min.y + H * 0.3, cz);
        const tB = renderCard(rig, atB.clone().add(new THREE.Vector3(-3, H * 0.25, -5)), atB, H * 0.55, 192, 3);
        shown.forEach((o) => (o.visible = true));
        const mh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), cardMat(tH.texture));
        const mb = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), cardMat(tB.texture));
        planes.push({ m: mh, place: () => { const { ex, by } = fgEdges(); const w = Math.max(ex * 1.05, -by * 0.95); mh.scale.set(w, w, 1); mh.position.set(-ex * 0.55, by + w * 0.26, -2.2); mh.userData.base = mh.position.clone(); } });
        planes.push({ m: mb, place: () => { const { ex, by } = fgEdges(); const w = Math.max(ex * 1.2, -by * 1.05); mb.scale.set(w, w, 1); mb.position.set(ex * 0.6, by + w * 0.24, -2.25); mb.userData.base = mb.position.clone(); } });
      }
      for (const p of planes) viewers.add(p.m);
      viewerLayout = () => planes.forEach((p) => p.place());
      viewerLayout();
    })();
  const fgEdges = () => {
    const tanV = Math.tan(THREE.MathUtils.degToRad(fgCam.fov / 2));
    return { ex: tanV * fgCam.aspect * 2.2, by: -tanV * 2.2 };
  };
  const authorCache = new Map<string, Promise<string | null>>();
  const authorCard = (member: string) => {
    let p = authorCache.get(member);
    if (!p) {
      p = loadRig(member).then((rig0) => {
        if (!rig0 || gone) return null;
        const rig = rig0.clone(true);
        rig.updateMatrixWorld(true);
        const bb = new THREE.Box3().setFromObject(rig);
        const H = bb.max.y - bb.min.y, at = new THREE.Vector3((bb.min.x + bb.max.x) / 2, bb.min.y + H * 0.52, (bb.min.z + bb.max.z) / 2);
        // front three-quarter, sharp
        const size = 256;
        const rt = new THREE.WebGLRenderTarget(size, size);
        rt.texture.colorSpace = THREE.SRGBColorSpace;
        // frame the WHOLE rig with a margin (its wings reach far out sideways: a height-based box cut the right wing straight off)
        const ext = Math.max(H, bb.max.x - bb.min.x, bb.max.z - bb.min.z) * 0.62;
        at.set((bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2, (bb.min.z + bb.max.z) / 2);
        const oc = new THREE.OrthographicCamera(-ext, ext, ext, -ext, 0.05, 50);
        oc.position.copy(at).add(new THREE.Vector3(2.6, 1.6, 4.6));
        oc.lookAt(at);
        bakeScene.add(rig);
        const b0 = BEND.uBend.value;
        BEND.uBend.value = 0;
        renderer.setRenderTarget(rt);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        renderer.render(bakeScene, oc);
        BEND.uBend.value = b0;
        bakeScene.remove(rig);
        const px = new Uint8Array(size * size * 4);
        renderer.readRenderTargetPixels(rt, 0, 0, size, size, px);
        renderer.setRenderTarget(null);
        renderer.setClearColor(0x000000, 1);
        rt.dispose();
        const cv = document.createElement('canvas');
        cv.width = cv.height = size;
        const g = cv.getContext('2d')!;
        const img = g.createImageData(size, size);
        for (let y = 0; y < size; y++) img.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
        g.putImageData(img, 0, 0);
        return cv.toDataURL('image/png');
      });
      authorCache.set(member, p);
    }
    return p;
  };

  // ---- camera: seated pose, standing pose; the frame's rest pose ----
  const look = new THREE.Vector3().copy(eye).addScaledVector(fwd, 10).setY(eye.y - 0.5);
  let camK = 1;
  const standPos = new THREE.Vector3(SPOT.x, 0, SPOT.z).addScaledVector(fwd, o.seat ? -6 : -9).setY(o.seat ? 4.8 : 6.6);
  const standLook = new THREE.Vector3(SPOT.x, 0, SPOT.z).addScaledVector(fwd, 5).setY(1.0);
  const placeCam = () => {
    if (o.dive) {
      // the cinematic way in / out (lib/showtime/dive.ts): from the plaza's close hand-off camera, round the seat and down into the eye
      const pz = divePose(camK, o.dive, { x: SPOT.x, z: SPOT.z, fwd: [fwd.x, fwd.z] }, [eye.x, eye.y, eye.z], seatFov);
      cam.position.set(...pz.pos);
      cam.lookAt(pz.look[0], pz.look[1], pz.look[2]);
      if (Math.abs(cam.fov - pz.fov) > 1e-3) (cam.fov = pz.fov), cam.updateProjectionMatrix();
    } else {
      const k = camK < 0.5 ? 4 * camK ** 3 : 1 - Math.pow(-2 * camK + 2, 3) / 2;
      cam.position.lerpVectors(standPos, eye, k);
      cam.position.y -= Math.sin(k * Math.PI) * 0.35 * k;
      cam.lookAt(new THREE.Vector3().lerpVectors(standLook, look, k));
    }
    cam.updateMatrixWorld();
    // (gone just before the eye passes into its backrest, by distance: no dark band of its ink across the view, no early pop)
    if (ownT) {
      const f = sstep(3.4, 6.5, Math.hypot(cam.position.x - ownT.x, cam.position.z - ownT.z)) * (1 - sstep(0.35, 0.6, camK));
      ownTree.visible = f > 0.02;
      ownTree.children.forEach((c) => (((c as THREE.Mesh).material as THREE.Material).opacity = f));
    }
    {
      // the seat dissolves (dithered alpha, no sorting) as the eye sinks into it from above, instead of popping off at the edge of the view
      const near = Math.hypot(cam.position.x - SPOT.x, cam.position.z - SPOT.z) < (o.seat ? 1.9 : 2.8);
      const fade = near ? sstep(o.seat ? 2.25 : 2.4, o.seat ? 3.1 : 3.4, cam.position.y) : 1;
      sofa.visible = fade > 0.02;
      if (fade !== sofaFade) {
        sofaFade = fade;
        sofa.traverse((m) => {
          const mat = (m as THREE.Mesh).material as THREE.Material | undefined;
          if (!mat || Array.isArray(mat)) return;
          if (!mat.alphaHash) (mat.alphaHash = true), (mat.needsUpdate = true);
          mat.opacity = fade;
        });
      }
    }
    cockpit.position.y = -1.4 * (1 - sstep(0.78, 1, camK));
    // the seated foreground lumps are gone by default (owner 2026-12-19: blurred blobs at the corners); ?showarms=1 brings them back
    cockpit.visible = camK > 0.75 && SEAT === 'fp' && ARMS && TH.seat === 'cloud';
    viewers.visible = camK > 0.75 && SEAT !== 'fp';
    viewers.position.y = -1.6 * (1 - sstep(0.78, 1, camK));
  };
  const rest = { p: new THREE.Vector3(), q: new THREE.Quaternion(), R: new THREE.Vector3(), U: new THREE.Vector3(), A: new THREE.Vector3(), d: 8 };
  let W = 390, H = 844, seatFov = 62, sofaFade = 1;
  const computeRest = () => {
    const save = camK;
    camK = 1;
    placeCam();
    const fr = frameRadiusFor(W, H);
    // the distance where the ring's outer radius covers fr.r screen px (vertical fov)
    const tanV = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const d = (RING_OUT * H) / (2 * fr.r * tanV);
    const ndcY = 1 - (2 * fr.cy) / H;
    const ray = new THREE.Vector3(0, ndcY, 0.5).unproject(cam).sub(cam.position).normalize();
    const fwdC = new THREE.Vector3();
    cam.getWorldDirection(fwdC);
    rest.d = d;
    rest.p.copy(cam.position).addScaledVector(ray, d / Math.max(0.2, ray.dot(fwdC)));
    rest.q.copy(cam.quaternion);
    rest.R.set(1, 0, 0).applyQuaternion(cam.quaternion);
    rest.U.set(0, 1, 0).applyQuaternion(cam.quaternion);
    rest.A.copy(fwdC);
    camK = save;
    placeCam();
  };
  const poseSlot = (s: Slot, p: THREE.Vector3, rotZ: number, sc: number) => {
    s.rot = rotZ;
    s.g.position.copy(p);
    s.g.quaternion.copy(rest.q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rotZ));
    s.g.scale.setScalar(sc);
  };
  const resize = () => {
    W = host.clientWidth || window.innerWidth;
    H = host.clientHeight || window.innerHeight;
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    const a = W / H;
    seatFov = a > 1 ? 50 : 62;
    cam.fov = seatFov;
    cam.aspect = a;
    cam.updateProjectionMatrix();
    fgCam.fov = cam.fov;
    fgCam.aspect = a;
    fgCam.updateProjectionMatrix();
    fg.remove(cockpit);
    (cockpit.userData.geo as THREE.BufferGeometry).dispose();
    cockpit = mkCockpit(currentCockpitGeometry(a, cam.fov));
    fg.add(cockpit);
    const bw = Math.max(8, Math.round((W * dpr) / 4)), bh = Math.max(8, Math.round((H * dpr) / 4));
    rtA.setSize(bw, bh);
    rtB.setSize(bw, bh);
    computeRest();
    viewerLayout?.();
    compMat.uniforms.uAspect.value = a;
    if (cur && !anims.size) poseSlot(cur, rest.p, 0, 1);
  };

  // ---- animations (advance with the frame clock; finishAll() jumps to the end) ----
  const anims = new Set<Anim>();
  let showSeq = 0;
  const run = (dur: number, step: (u: number) => void) =>
    new Promise<void>((done) => {
      const a: Anim = { u: 0, dur: Math.max(0.01, dur), step, done };
      step(0);
      anims.add(a);
    });
  const finishAll = () => {
    for (const a of [...anims]) (a.step(1), anims.delete(a), a.done());
  };
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  const bez = (out: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, e: number) => out.copy(a).multiplyScalar((1 - e) * (1 - e)).addScaledVector(b, 2 * e * (1 - e)).addScaledVector(c, e * e);
  const startOf = (fx: ShowFx) => {
    const { R: r, U, A } = rest, d = rest.d;
    if (fx === 'left') return [rest.p.clone().addScaledVector(r, -d * 0.9).addScaledVector(U, d * 0.25).addScaledVector(A, d * 1.4), rest.p.clone().addScaledVector(r, -d * 0.35).addScaledVector(U, d * 0.22).addScaledVector(A, d * 0.35)];
    if (fx === 'right') return [rest.p.clone().addScaledVector(r, d * 0.9).addScaledVector(U, d * 0.3).addScaledVector(A, d * 1.4), rest.p.clone().addScaledVector(r, d * 0.35).addScaledVector(U, d * 0.24).addScaledVector(A, d * 0.35)];
    return [rest.p.clone().addScaledVector(U, -d * 0.6).addScaledVector(r, d * 0.12).addScaledVector(A, d * 1.2), rest.p.clone().addScaledVector(U, -d * 0.18).addScaledVector(r, -d * 0.12).addScaledVector(A, d * 0.3)];
  };

  function animIn(s: Slot, fx: ShowFx): Promise<void> {
    s.g.visible = true;
    s.fx = fx;
    s.idle = 0;
    if (o.reduced)
      return run(0.4, (u) => {
        poseSlot(s, rest.p, 0, 1);
        s.flapA = 0.15;
        s.flapHz = 0.8;
        setAlpha(s, u);
        if (u >= 1) s.idle = 1;
      });
    const [q0, q1] = startOf(fx);
    // fast sorting: a shorter path (from nearer) in well under a second
    const k = o.fast ? 0.55 : 1;
    const p0 = rest.p.clone().lerp(q0, k), p1 = rest.p.clone().lerp(q1, k);
    const side = fx === 'left' ? -1 : fx === 'right' ? 1 : 0;
    return run(o.fast ? 0.7 : 1.9, (u) => {
      const e = easeOut(Math.min(1, u / 0.86));
      bez(tmp, p0, p1, rest.p, e);
      // the small settle: a soft overshoot in scale, then calm
      const settle = 1 + 0.035 * Math.sin(sstep(0.78, 1, u) * Math.PI);
      poseSlot(s, tmp, side * 0.16 * (1 - e) + 0.05 * Math.sin(u * Math.PI * 2) * (1 - e), settle);
      // wings: strong flaps while gliding in, easing to a calm flutter
      s.flapA = 0.85 - 0.55 * e;
      s.flapHz = 5.5 - 3.6 * e;
      setAlpha(s, Math.min(1, u * 3.5));
      if (u < 0.8 && Math.random() < 0.35) emit(tmp.clone().addScaledVector(rest.R, (Math.random() < 0.5 ? -1 : 1) * RING_OUT * 1.1).addScaledVector(rest.U, RING_OUT * 0.3), 1, Math.random() < 0.5 ? 'petal' : 'silver', 0.3);
      if (u >= 1) s.idle = 1;
    });
  }
  function animOut(s: Slot, how: ShowOut = 'normal', keepTo?: { x: number; y: number }): Promise<void> {
    s.leaving = true;
    const p0 = s.g.position.clone();
    const end = () => {
      s.g.visible = false;
      setAlpha(s, 1);
      s.idle = 0;
    };
    s.idle = 0;
    if (o.reduced) return run(o.fast ? 0.2 : 0.35, (u) => (setAlpha(s, 1 - u), u >= 1 && end()));
    if (how === 'keep') {
      // into the pouch: toward the pouch's screen point (a little in front of the frame), shrinking, wings beating fast
      const r = renderer.domElement.getBoundingClientRect();
      const kx = keepTo ? ((keepTo.x - r.left) / r.width) * 2 - 1 : -0.85, ky = keepTo ? 1 - ((keepTo.y - r.top) / r.height) * 2 : 0.88;
      const dir = new THREE.Vector3(kx, ky, 0.5).unproject(cam).sub(cam.position).normalize();
      const p2 = cam.position.clone().addScaledVector(dir, rest.d * 0.7);
      return run(0.3, (u) => {
        const e = u * u;
        poseSlot(s, tmp.copy(p0).lerp(p2, e), 0.3 * e, 1 - 0.85 * e);
        s.flapHz = 7;
        s.flapA = 0.9;
        setAlpha(s, 1 - sstep(0.7, 1, u));
        if (u >= 1) end();
      });
    }
    if (how.startsWith('skip')) {
      // thrown the way the finger went, quick
      const v = how === 'skip-left' ? rest.R.clone().multiplyScalar(-1) : how === 'skip-right' ? rest.R.clone() : rest.U.clone();
      return run(0.28, (u) => {
        const e = u * u;
        poseSlot(s, tmp.copy(p0).addScaledVector(v, rest.d * 0.9 * e).addScaledVector(rest.A, rest.d * 0.2 * e), (how === 'skip-left' ? 0.3 : how === 'skip-right' ? -0.3 : 0) * e, 1 - 0.2 * e);
        setAlpha(s, 1 - sstep(0.5, 1, u));
        if (u >= 1) end();
      });
    }
    // off up and away to the side it did not come from (below: to the right)
    const side = s.fx === 'left' ? 1 : s.fx === 'right' ? -1 : 1;
    const d = rest.d;
    const p2 = p0.clone().addScaledVector(rest.R, side * d * 0.7).addScaledVector(rest.U, d * 0.45).addScaledVector(rest.A, d * 1.1);
    const p1 = p0.clone().addScaledVector(rest.U, d * 0.12).addScaledVector(rest.A, d * 0.1);
    return run(o.fast ? 0.5 : 1.0, (u) => {
      const e = easeIn(u);
      bez(tmp, p0, p1, p2, e);
      poseSlot(s, tmp, side * -0.12 * e, 1);
      s.flapA = 0.4 + 0.5 * sstep(0, 0.3, u);
      s.flapHz = 2 + 4 * sstep(0, 0.3, u);
      setAlpha(s, 1 - sstep(0.45, 1, u));
      if (u >= 1) end();
    });
  }

  // textures (a small cache; the next post preloads)
  const loader = new THREE.TextureLoader();
  const texCache = new Map<string, Promise<THREE.Texture | null>>();
  const loadTex = (url: string) => {
    let p = texCache.get(url);
    if (!p) {
      p = new Promise((ok) =>
        loader.load(url, (t) => ((t.colorSpace = THREE.SRGBColorSpace), (t.anisotropy = 4), ok(t)), undefined, () => ok(null)),
      );
      texCache.set(url, p);
      if (texCache.size > 8) {
        const [k, v] = texCache.entries().next().value as [string, Promise<THREE.Texture | null>];
        texCache.delete(k);
        void v.then((t) => t && !slots.some((s) => s.tex === t) && t.dispose());
      }
    }
    return p;
  };

  // ---- the frame loop ----
  let raf = 0, last = performance.now(), fps = 60, frames = 0, fpsT = 0, slowT = 0, t = 0;
  let calls = 0, tris = 0, cpuMs = 0, riderSlow = 0;
  const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), sc = new THREE.Vector3();
  let drewFirst = false;
  let firstFrameOk: () => void = () => undefined;
  const firstFrame = new Promise<void>((r) => (firstFrameOk = r));
  let stopped = false, idling = false;
  const loop = () => {
    if (stopped) return;
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    // (nothing drawn until My Tree is in: the page's own sky colour shows, then the scene with the real tree)
    if (held || (idling && drewFirst)) return void (last = now);
    try { frame(now); if (!drewFirst) (drewFirst = true), firstFrameOk(); } finally { cpuMs = cpuMs * 0.9 + (performance.now() - now) * 0.1; }
  };
  const frame = (now: number) => {
    // the globe bend is a shared uniform: the plaza (alive under the stage during the cinematic hand-off) sets its own each frame
    BEND.uBend.value = 0.011;
    BEND.uFocus.value.set(eye.x, eye.z);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;
    frames++;
    fpsT += dt;
    if (fpsT > 0.5) {
      fps = frames / fpsT;
      frames = 0;
      fpsT = 0;
      if (!DPR_Q && dpr > 1) {
        slowT = fps < 40 ? slowT + 0.5 : 0;
        if (slowT >= 2) (dpr = 1), resize();
      }
      // still slow at dpr 1 with a rich rider: step the rider down (r -> m -> s), the existing adaptive idea
      if (o.rider3d && !RQ0 && dpr <= 1 && riderTier !== 's') {
        riderSlow = fps < 34 ? riderSlow + 0.5 : 0;
        if (riderSlow >= 3) {
          riderSlow = 0;
          riderTier = riderTier === 'r' ? 'm' : 's';
          for (const [, r] of rigNow) (front.remove(r.root), r.api.dispose());
          rigNow.clear();
          rigs.clear();
          if (riderTier === 's') void initKits();
          if (riderStat) riderStat.tier = riderTier + ' (stepped down)';
        }
      }
    }
    for (const a of [...anims]) {
      a.u = Math.min(1, a.u + dt / a.dur);
      a.step(a.u);
      if (a.u >= 1) (anims.delete(a), a.done());
    }
    uTime.value = t;
    // the creators beside their frames (live 3D; they arrive, float and leave with the frame, turned a little toward it)
    if (o.rider3d) {
      layout.length = 0;
      const list: KitDraw[] = [];
      const shown = new Set<string>();
      for (const sl of slots) {
        sl.rbase = null;
        if (!sl.g.visible || !sl.meta) continue;
        let member = '';
        try { member = (JSON.parse(sl.meta) as { m?: string }).m ?? ''; } catch { /* no meta */ }
        const who = RIDER_MEMBERS.indexOf(member);
        if (who < 0) continue;
        const k = 1;
        const si = slots.indexOf(sl);
        const now = performance.now();
        if (sl.idle >= 1 && sl.idleAt == null) sl.idleAt = now;
        // resolve the spot once the frame has landed and the DOM keep-outs are this post's (or after 1.5 s at the latest), once seated
        const keepOk = keepImg[si] === sl.image;
        if (!sl.rAt && !sl.leaving && sl.idleAt != null && (keepOk || now - sl.idleAt > 1500) && camK >= 1) {
          const pl = resolveRider(si);
          sl.rAt = pl.at;
          sl.roff = { x: 0, y: 0, s: pl.scale };
          sl.rIn = now;
        } else if (sl.rAt && !sl.leaving && keepOk && sl.rIn != null && now - sl.rIn > 300) {
          // the plate / disc changed under a shown figure (an unwrap): re-resolve, and only move (with a fresh pop) if the face got covered
          const pl = resolveRider(si, sl.rAt);
          if (pl.moved) (sl.rAt = pl.at), (sl.roff = { x: 0, y: 0, s: pl.scale }), (sl.rIn = now);
        }
        if (!sl.rAt || sl.rIn == null) continue;
        // pop in (a quick soft overshoot), pop out at the same spot when the post leaves (a small puff of dabs, no travel)
        let life = 1;
        const ui = Math.min(1, (now - sl.rIn) / 180);
        life *= ui >= 1 ? 1 : 1 + 2.2 * Math.pow(ui - 1, 3) + 1.2 * Math.pow(ui - 1, 2);
        if (sl.leaving) {
          if (sl.rOut == null) {
            sl.rOut = now;
            emit(sl.rAt.clone().addScaledVector(rest.U, RING_OUT * 0.6), 7, 'silver', RING_OUT * 0.7);
            emit(sl.rAt.clone().addScaledVector(rest.U, RING_OUT * 0.5), 5, 'petal', RING_OUT * 0.8);
          }
          const uo = Math.min(1, (now - sl.rOut) / 140);
          if (uo >= 1) continue;
          life *= 1 - uo * uo;
        }
        tmp.copy(sl.rAt);
        const rs = sl.roff?.s ?? 1;
        {
          const b = spOf(sl.rAt), rpx = restRpx();
          const f = faceBox(b, RIDER_H * rpx * rs);
          layout.push({ slot: si, face: f, covered: !sl.leaving && keepOk ? covered(f, keepOutOf(si)) : 0 });
          trace.push({ t: Math.round(now), slot: si, n: sl.showN, img: sl.image.slice(-24), x: Math.round(b.x), y: Math.round(b.y), life: +life.toFixed(2), leaving: sl.leaving });
          if (trace.length > 800) trace.splice(0, trace.length - 800);
        }
        if (life > 0.3) sl.rbase = (sl.rbase ?? new THREE.Vector3()).copy(tmp);
        tmp.y += Math.sin(t * 2.1 + sl.phase * 0.1) * 0.03 * RING_OUT;
        // ONE fixed yaw for every tier (owner 12/19: the figure always faces the viewer in a calm front 3/4, turned ~25 deg toward its
        // frame; never the walk / player heading, no flips): toward the camera (-A) plus a little to screen right. Both the kit and the
        // planet-mini rig face +z at yaw 0 (the meadow hero uses PI - face for its back view), so the same `face` serves both.
        const dir = new THREE.Vector3().copy(rest.A).multiplyScalar(-1).addScaledVector(rest.R, 0.45);
        dir.y = 0;
        const face = Math.atan2(dir.x, dir.z);
        // (the layout's scale: smaller where a big frame leaves no free spot at full size)
        life *= rs;
        const sKit = () => {
          if (!riders) return;
          list.push({ x: tmp.x, y: tmp.y, z: tmp.z, face, s: RIDER_S * k * life, who, kit: 'sit', accent: '#f6c9d6', flap: 5 + sl.flapHz, ph: sl.phase, head: 'full', id: slots.indexOf(sl), d: 0 });
          if (sl.firstAt == null) (sl.firstAt = performance.now()), riderStat && (riderStat.tFirst = Math.round(sl.firstAt - sl.shownAt));
        };
        // owner policy: never wait. The cheap kit (S) shows at once with the frame; the rich rig (M / R) takes over when it is ready, with a
        // small painted puff, and only while the post is still arriving or resting (a leaving post keeps what it has; no late swap)
        const r = riderTier === 's' ? undefined : rigNow.get(member);
        if (riderTier !== 's' && !r) void rigOf(member).then((x) => x && rigNow.set(member, x));
        // one rig per creator: if the other frame already wears it this frame, this one keeps the kit
        // a leaving post goes back to the kit at once (it is flying away): at most ONE rich figure is drawn at any time
        // (a leaving post keeps the rig it already wears unless another frame shows that creator: no R -> S snap while it flies off)
        const useRig = !!r && !shown.has(member) && (!sl.leaving || sl.rigOwner === member);
        if (!useRig || !r) { sKit(); continue; }
        if (sl.rigAt == null) {
          sl.rigAt = performance.now();
          sl.rigOwner = member;
          if (riderStat) (riderStat.tR = Math.round(sl.rigAt - sl.shownAt)), (riderStat.warm = sl.warm);
          // the swap looks intentional: a small puff of petals and silver dabs where the figure stands (no glow)
          emit(tmp.clone().addScaledVector(rest.U, RING_OUT * 0.5), 6, 'petal', RING_OUT * 0.9);
          emit(tmp.clone().addScaledVector(rest.U, RING_OUT * 0.6), 6, 'silver', RING_OUT * 0.8);
        }
        shown.add(member);
        const pop = Math.min(1, (performance.now() - sl.rigAt) / 280);
        const sc = ((RING_OUT * 1.2) / r.h) * k * life * (0.82 + 0.18 * (1 - Math.pow(1 - pop, 3)) + 0.05 * Math.sin(pop * Math.PI));
        r.root.scale.setScalar(sc);
        // the rich rig is taller (Bati + rider): a little lower, so the rider's head stays clear of the frame's title plate
        r.root.position.set(tmp.x, tmp.y - (r.root.userData.y0 as number) * sc, tmp.z).addScaledVector(rest.U, -RING_OUT * 0.32 * k * rs);
        // the member lies on the Bati looking ahead: tip the figure back toward the viewer a little so the face reads, not the crown
        r.root.rotation.set(RIG_TIP, face, 0, 'YXZ');
        r.root.visible = true;
        r.api.tick?.(dt);
      }
      for (const [m, r] of rigNow) if (!shown.has(m)) r.root.visible = false;
      riders?.update(list, t, cam);
    }
    // the frames: wing flaps and the idle float
    for (const s of slots) {
      if (!s.g.visible) continue;
      s.phase += dt * s.flapHz * Math.PI * 2;
      const f = Math.sin(s.phase) * s.flapA;
      // clamped: a wing turned past ~60 deg shows as a thin white blade, so it never goes closer to edge-on than that
      s.wings.forEach((w) => (w.rotation.y = Math.max(-1.05, Math.min(1.05, -f - 0.15))));
      if (s.idle > 0 && s === cur) {
        // a gentle float: a slow bob and sway; the wings a soft flutter
        s.flapA += (0.28 - s.flapA) * Math.min(1, dt * 2);
        s.flapHz += (1.6 - s.flapHz) * Math.min(1, dt * 2);
        const bob = Math.sin(t * 1.1) * 0.035 * R;
        if (!o.reduced) poseSlot(s, tmp.copy(rest.p).addScaledVector(rest.U, bob).addScaledVector(rest.R, Math.sin(t * 0.6) * 0.02 * R), Math.sin(t * 0.7) * 0.012, 1);
        if (!o.reduced && Math.random() < dt * 0.5) emit(tmp.copy(rest.p).addScaledVector(rest.R, (Math.random() - 0.5) * RING_OUT * 2.2).addScaledVector(rest.U, RING_OUT * (0.6 + Math.random() * 0.4)), 1, 'silver', 0.2);
      }
    }
    // the foreground viewers sway a little (pair: as if breathing together)
    viewers.children.forEach((m, k) => { const b = m.userData.base as THREE.Vector3 | undefined; if (b) m.position.set(b.x + Math.sin(t * 0.5 + k * 2) * 0.03, b.y + Math.sin(t * 0.8 + k) * 0.02, b.z); });
    // RICH: a few petals drift down across the view now and then (the garden is alive; cheap: the same particle pool)
    if (RICH && camK >= 1 && Math.random() < dt * 0.9) emit(tmp.copy(rest.p).addScaledVector(rest.R, (Math.random() - 0.5) * rest.d * 1.1).addScaledVector(rest.U, rest.d * (0.35 + Math.random() * 0.2)).addScaledVector(rest.A, -rest.d * 0.2 + Math.random() * rest.d * 0.6), 1, 'petal', 0.3);
    // garden butterflies
    flyers.forEach((f, k) => {
      const a = f.a + t * f.w;
      const cx = eye.x + fwd.x * f.d, cz = eye.z + fwd.z * f.d;
      const x = cx + Math.cos(a) * f.r, z = cz + Math.sin(a) * f.r * 0.5;
      qq.setFromEuler(new THREE.Euler(-0.9, -a, 0));
      bIm.setMatrixAt(k, m4.compose(tmp.set(x, f.h + Math.sin(t * 1.3 + k) * 0.4 + bendAt(x, z), z), qq, sc.setScalar(0.8)));
    });
    bIm.instanceMatrix.needsUpdate = true;
    // particles
    for (let i = 0; i < NP; i++) {
      const P = parts[i];
      if (P.life >= P.max) {
        pIm.setMatrixAt(i, m4.compose(tmp.set(0, -99, 0), qq, sc.setScalar(0)));
        continue;
      }
      P.life += dt;
      P.v.y -= dt * 0.12;
      P.p.addScaledVector(P.v, dt);
      P.rot += P.spin * dt;
      const k = Math.min(1, P.life / 0.15) * (1 - sstep(P.max * 0.6, P.max, P.life));
      qq.copy(cam.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), P.rot));
      pIm.setMatrixAt(i, m4.compose(P.p, qq, sc.setScalar(P.s * k)));
    }
    pIm.instanceMatrix.needsUpdate = true;
    sky.position.copy(cam.position);
    jup.position.copy(cam.position).add(jupDir);
    jup.lookAt(cam.position);
    uSprites?.update(cam.position.x, cam.position.z, dt, cam.position.y, cam);
    reef?.tick(dt);

    renderer.info.reset();
    renderer.setRenderTarget(null);
    renderer.clear();
    const blurK = NO_BLUR ? 0 : sstep(0.55, 1, camK);
    if (blurK < 1) renderer.render(scene, cam);
    if (blurK > 0) {
      // the garden at 1/4 resolution, blurred twice each way, laid over the screen
      renderer.setRenderTarget(rtA);
      renderer.clear();
      renderer.render(scene, cam);
      const px = 1 / rtA.width, py = 1 / rtA.height;
      for (let it = 0; it < 2; it++) {
        blurMat.uniforms.tex.value = rtA.texture;
        blurMat.uniforms.dir.value.set(px * (1 + it), 0);
        fullPass(blurMat, rtB);
        blurMat.uniforms.tex.value = rtB.texture;
        blurMat.uniforms.dir.value.set(0, py * (1 + it));
        fullPass(blurMat, rtA);
      }
      compMat.uniforms.tex.value = rtA.texture;
      compMat.uniforms.uAlpha.value = blurK;
      fullPass(compMat, null);
    }
    renderer.setRenderTarget(null);
    renderer.clearDepth();
    renderer.render(front, cam);
    if (cockpit.visible || viewers.visible) {
      renderer.clearDepth();
      renderer.render(fg, fgCam);
    }
    calls = renderer.info.render.calls;
    tris = renderer.info.render.triangles;
  };
  window.addEventListener('resize', resize);

  const keepOut: Rect[][] = [[], []];
  /** the post (image) the DOM keep-outs were measured for, per slot: a rider waits for its own post's plate / disc */
  const keepImg: string[] = ['', ''];
  /** every drawn rider's screen base per frame (lab / screens: a rider must only ever be drawn at its resolved spot) */
  const trace: { t: number; slot: number; n: number; img: string; x: number; y: number; life: number; leaving: boolean }[] = [];
  const spOf = (v: THREE.Vector3) => { const q = v.clone().project(cam); return { x: ((q.x + 1) / 2) * W, y: ((1 - q.y) / 2) * H }; };
  const restRpx = () => { const c = spOf(rest.p), e = spOf(tmp2.copy(rest.p).addScaledVector(rest.R, RING_OUT)); return Math.max(1, Math.hypot(e.x - c.x, e.y - c.y)); };
  const keepOutOf = (si: number) => ({ rects: keepOut[si] ?? [], circles: (() => { const c = spOf(rest.p); return [{ x: c.x, y: c.y, r: restRpx() * 1.02 }]; })() });
  /**
   * the rider's spot for a slot, against the frame's REST pose (where it lands) and the DOM keep-outs (lib/showtime/riderLayout.ts): the
   * preferred spot below the frame's lower left, else the nearest clear one, else smaller. With `cur`: keep it unless its face is covered.
   */
  const resolveRider = (si: number, curAt?: THREE.Vector3): { at: THREE.Vector3; scale: number; moved: boolean } => {
    const base = rest.p.clone().addScaledVector(rest.R, -RING_OUT * 0.62).addScaledVector(rest.U, -RING_OUT * 2.45).addScaledVector(rest.A, -0.02 * rest.d);
    const rpx = restRpx(), fh = RIDER_H * rpx, ko = keepOutOf(si);
    if (curAt) {
      const sc = slots[si].roff?.s ?? 1;
      // a sliver (the plate settling a few px once its font is in) is not worth a move: only a real cover (> 4 % of the face) moves it
      const fb = faceBox(spOf(curAt), fh * sc);
      if (covered(fb, ko) <= 0.04 * fb.w * fb.h) return { at: curAt, scale: sc, moved: false };
    }
    const b = spOf(base);
    const pl = placeRider(b, fh, ko, { w: W, h: H });
    const wpp = RING_OUT / rpx;
    return { at: base.addScaledVector(rest.R, (pl.at.x - b.x) * wpp).addScaledVector(rest.U, -(pl.at.y - b.y) * wpp), scale: pl.scale, moved: true };
  };
  const layout: { slot: number; face: Rect; covered: number }[] = [];
  const proj = (p: THREE.Vector3) => {
    const v = p.clone().project(cam);
    const r = renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  };
  // R132 perf (stutters at the hand-off): before the first frame, compile every program of the scene and of the front layer off the main
  // thread where the browser can (KHR_parallel_shader_compile via compileAsync), at most 1.8 s; the swing then draws without compiling
  const homeReady: Promise<unknown> = (held
    ? assetsReady.then(() =>
        o.dive
          ? Promise.race([
              (async () => {
                if (renderer.extensions.has('KHR_parallel_shader_compile')) {
                  await renderer.compileAsync(scene, cam);
                  await renderer.compileAsync(front, cam);
                } else {
                  // no parallel compile (it would all run in one long task): one top-level piece per frame instead
                  for (const [root, sc] of [[scene, scene], [front, front]] as const)
                    for (const ch of [...root.children]) {
                      if (gone) return;
                      renderer.compile(ch, cam, sc);
                      await new Promise((r) => requestAnimationFrame(r));
                    }
                }
              })().catch(() => undefined),
              new Promise((r) => setTimeout(r, 1800)),
            ])
          : undefined,
      )
    : Promise.resolve()
  ).finally(() => (held = false));
  const api: StageApi = {
    ready: () => firstFrame,
    hurry: () => finishAll(),
    idle(on: boolean) {
      idling = on;
    },
    pause() {
      stopped = true;
      cancelAnimationFrame(raf);
    },
    async sit(ms = 1500) {
      await homeReady;
      if (o.reduced) return void ((camK = 1), placeCam());
      return run(ms / 1000, (u) => ((camK = u), placeCam()));
    },
    stand(ms = 1100) {
      finishAll();
      if (cur) void animOut(cur);
      cur = null;
      if (o.reduced) return Promise.resolve();
      return run(ms / 1000, (u) => ((camK = 1 - u), placeCam()));
    },
    async show(image, fx, title, meta, how, keepTo) {
      // the current post leaves AT ONCE (fast sorting: no wait for the next picture), the next arrives when its picture is ready
      const token = ++showSeq;
      finishAll();
      const leaving = cur;
      if (leaving) (cur = null), void animOut(leaving, how ?? 'normal', keepTo);
      const tex = await loadTex(image);
      if (gone || token !== showSeq) return;
      // the slot that is not flying out (both free: the first)
      const next = leaving === slots[0] || (!leaving && slots[0].g.visible) ? slots[1] : slots[0];
      next.tex = tex;
      next.f.setImage(tex);
      next.image = image;
      next.title = title ?? '';
      next.meta = meta ?? '';
      next.shownAt = performance.now();
      next.firstAt = next.rigAt = null;
      next.rAt = null;
      next.rIn = next.rOut = next.idleAt = null;
      next.showN = token;
      next.roff = null;
      next.rigOwner = null;
      next.leaving = false;
      try { const mm = (JSON.parse(meta ?? '{}') as { m?: string }).m ?? ''; next.warm = rigNow.has(mm); if (o.rider3d && riderTier !== 's' && mm) void rigOf(mm).then((x) => x && rigNow.set(mm, x)); } catch { /* no meta */ }
      next.f.setTitle(title ?? '');
      cur = next;
      if (gone || cur !== next) return;
      await animIn(next, fx);
    },
    async clear() {
      finishAll();
      const leaving = cur;
      cur = null;
      if (leaving) await animOut(leaving);
    },
    setKeepOut(slot: number, rects: Rect[], image?: string) {
      keepOut[slot] = rects;
      keepImg[slot] = image ?? '';
    },
    riderTrace: () => trace.slice(),
    riderLayout: () => layout.map((l) => ({ ...l, face: { ...l.face } })),
    framePoses() {
      if (!o.domFrames) return [];
      return slots.map((s, i) => {
        if (!s.g.visible) return { slot: i, visible: false, x: 0, y: 0, d: 0, rot: 0, alpha: 0, image: s.image, title: s.title, meta: s.meta };
        const c = proj(s.g.position);
        const e = proj(tmp.copy(s.g.position).addScaledVector(rest.R, RING_OUT * s.g.scale.x));
        return { slot: i, visible: true, x: c.x, y: c.y, d: 2 * Math.hypot(e.x - c.x, e.y - c.y), rot: s.rot, alpha: s.alpha, image: s.image, title: s.title, meta: s.meta, rider: s.rbase ? proj(s.rbase) : null };
      });
    },
    frameRect() {
      if (!cur || !cur.g.visible) return null;
      const a = proj(tmp.copy(rest.p).addScaledVector(rest.R, -RING_OUT).addScaledVector(rest.U, RING_OUT));
      const b = proj(tmp.copy(rest.p).addScaledVector(rest.R, RING_OUT).addScaledVector(rest.U, -RING_OUT));
      return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
    },
    preloadRider(member) {
      if (!o.rider3d || riderTier === 's' || !RIDER_MEMBERS.includes(member)) return;
      const go = () => void rigOf(member).then((x) => x && rigNow.set(member, x));
      const w = window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void };
      if (w.requestIdleCallback) w.requestIdleCallback(go, { timeout: 1500 });
      else window.setTimeout(go, 200);
    },
    preload(image) {
      void loadTex(image);
    },
    stats: () => ({ calls, tris, fps, dpr, cpuMs, rider: riderStat }),
    authorCard: (member: string) => authorCard(member),
    dispose() {
      gone = true;
      finishAll();
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      for (const p of texCache.values()) void p.then((x) => x?.dispose());
      (cockpit.userData.geo as THREE.BufferGeometry).dispose();
      reef?.dispose();
      for (const d of disposables) d.dispose();
      dropHandle();
      disposeToonRamp();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
  const dropHandle = setHandle('__showStage', { api, scene, cam, renderer, stats: () => api.stats(), riderLayout: () => api.riderLayout(), riderTrace: () => api.riderTrace() });
  // start standing behind the sofa (the sit-down plays when asked)
  camK = 0;
  resize();
  camK = 0;
  placeCam();
  loop();
  return api;
}
