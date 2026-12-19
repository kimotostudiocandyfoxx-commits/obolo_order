import { ensureWords, paintWord, wordFontSpec } from '@/components/frame/wordPaint';
import * as THREE from 'three';
import { bend, bendY } from './look';
import { fanFit } from '@/lib/sky/fanText';
import { planetTheme } from '@/lib/planet/current';

/**
 * The oshi trees' cheering fans as painted CUT-OUT SPRITES (client R115: the procedural arms / fans looked cheap next to the design sheets
 * r64-oshi-tree-uchiwa-u1..u6). Art: public/lab/meadow/uchiwa/u1..u6.webp (arm + fan, blank cream face) + uchiwa.json (fan ellipse / rect,
 * the arm's trunk anchor; normalised, y down). One canvas atlas (4 x 2 cells of 512) holds each tree's sprite with its category word
 * written into the fan face; one instanced draw of 8 camera-facing cards anchored on the trunks (yaw toward the camera, a gentle bob).
 * Variants go round the trees u1..u6, u1, u2; the repeats (and the green u5, which would vanish on the meadow) get their rim recoloured
 * (hue turned only on pixels near the rim's own hue, so the brown arms stay). Each tree's accent = its fan rim colour, measured from the
 * atlas, so the butterflies round a tree wear the colour of its fan.
 */
type Asset = { file: string; size: [number, number]; fan: { cx: number; cy: number; rx: number; ry: number; rotDeg: number; rect: [number, number, number, number] }; anchor: { x: number; y: number } };
const BASE = '/lab/meadow/uchiwa/';
/** per tree: the rim hue to turn to (deg), or null to keep the art's own colour */
const RECOLOUR_ALL: (number | null)[] = [null, null, null, null, 212, null, 268, 332];
/** client R119: only u1-u4 in the live rotation (u5 rosette and u6 sign were not good enough; ?uchiwa=all keeps all six); the 8 trees go
 *  u1 u2 u3 u4 u1 u2 u3 u4 round the ring (no neighbours alike), the repeats with their rim turned to a new hue */
const ALL6 = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('uchiwa') === 'all';
const ORDER = ALL6 ? [0, 1, 2, 3, 4, 5, 0, 1] : [0, 1, 2, 3, 0, 1, 2, 3];
const RECOLOUR: (number | null)[] = ALL6 ? RECOLOUR_ALL : [null, null, null, null, 268, 214, 18, 292];
/** where on the trunk's flank the arm leaves (x the trunk radius toward the fan's side): u3's long stem sits further in (client R119) */
const FLANK = [0.32, 0.3, 0.1, 0.3, 0.32, 0.32];
const CELL = 512;
const EDGE_RIM = typeof window === 'undefined' || new URLSearchParams(window.location.search).get('edge') !== 'old';
/** the screen's safe area for the fans (NDC): off the left / right edges, under the top HUD bar, and out of the top-right HUD column
 *  (minimap, home and map tokens: right ~22% of the width, top ~32% of the height on a phone) */
const SAFE = { x0: -0.94, x1: 0.9, y1: 0.72, hudX: 0.52, hudY: 0.36 };
/** the trunk's bark as it shows on screen (median of the lit and shaded trunk in the thumb-zone frames), linear */
const TRUNK = new THREE.Color('#cb8a38');

function rgb2hsl(r: number, g: number, b: number): [number, number, number] {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hsl2rgb(h: number, s: number, l: number): [number, number, number] {
  const c = new THREE.Color().setHSL(((h % 360) + 360) % 360 / 360, s, l, THREE.SRGBColorSpace);
  const o = { r: 0, g: 0, b: 0 };
  c.getRGB(o, THREE.SRGBColorSpace);
  return [o.r, o.g, o.b];
}
const hueDist = (a: number, b: number) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

/** the rim colour: saturated pixels on a ring just outside the fan face */
/** painted (and recoloured) sprite cells by art variant + hue, kept for the session (a few MB at most: 8 combinations x 1 MB) */
const CELL_CACHE = new Map<string, { d: ImageData; rim: ReturnType<typeof rimColour>; arms?: ReturnType<typeof armAt>[] }>();
function rimColour(px: Uint8ClampedArray, W: number, x0: number, y0: number, dw: number, dh: number, a: Asset) {
  const f = a.fan, cols: [number, number, number, number][] = [];
  for (let i = 0; i < 360; i += 2)
    for (const s of [1.1, 1.14, 1.18]) {
      const t = (i * Math.PI) / 180;
      const x = Math.round(x0 + (f.cx + f.rx * s * Math.cos(t)) * dw), y = Math.round(y0 + (f.cy + f.ry * s * Math.sin(t)) * dh);
      const k = (y * W + x) * 4;
      if (x < 0 || y < 0 || x >= W || px[k + 3] < 200) continue;
      const [h, sat, l] = rgb2hsl(px[k] / 255, px[k + 1] / 255, px[k + 2] / 255);
      if (sat > 0.3 && l > 0.3 && l < 0.85) cols.push([h, px[k], px[k + 1], px[k + 2]]);
    }
  if (!cols.length) return null;
  cols.sort((p, q) => p[0] - q[0]);
  const m = cols[cols.length >> 1];
  return { hue: m[0], hex: '#' + [m[1], m[2], m[3]].map((v) => v.toString(16).padStart(2, '0')).join('') };
}

/** the arm's cross-section near a point (cell pixels): the shorter opaque run (across / up) and the median bark colour on it */
function armAt(px: Uint8ClampedArray, x: number, y: number) {
  const at = (i: number, j: number) => (j * CELL + i) * 4;
  const xi = Math.round(Math.min(CELL - 1, Math.max(0, x))), yi = Math.round(Math.min(CELL - 1, Math.max(0, y)));
  const run = (dx: number, dy: number) => {
    let n = 0;
    for (let i = xi, j = yi; i >= 0 && j >= 0 && i < CELL && j < CELL && px[at(i, j) + 3] > 128; i += dx, j += dy) n++;
    return n;
  };
  const h = run(1, 0) + run(-1, 0), v = run(0, 1) + run(0, -1);
  const cols: [number, number, number][] = [];
  for (let k = -20; k <= 20; k++) {
    const i = xi + k;
    if (i < 0 || i >= CELL) continue;
    const q = at(i, yi);
    if (px[q + 3] < 200) continue;
    const [, sat, l] = rgb2hsl(px[q] / 255, px[q + 1] / 255, px[q + 2] / 255);
    if (l > 0.35 && l < 0.85 && sat > 0.15) cols.push([px[q], px[q + 1], px[q + 2]]);
  }
  cols.sort((p, q) => p[0] + p[1] + p[2] - (q[0] + q[1] + q[2]));
  const m = cols[cols.length >> 1] ?? [200, 150, 100];
  return { thick: Math.max(8, Math.min(h || 99, v || 99)), col: '#' + m.map((c) => c.toString(16).padStart(2, '0')).join('') };
}

export async function createUchiwaSprites(
  keep: <T extends { dispose(): void }>(x: T) => T,
  trees: { x: number; z: number; h: number; word: string; /** sky exploration: a bigger fan for an island's big tree (default 1) */ scale?: number; /** sky: the ground under the tree (default 0); a hidden slot draws nothing */ y?: number; hidden?: boolean }[],
  /** sky exploration: a different hold for every fan of this set: slim = how much the stretched forearm thins (meadow 0.22), reach =
   *  the sideways reach multiplier (meadow 1) */
  opts: { slim?: number; reach?: number; /** sky: the fan floats beside the crown on a short slim handle (no root attachment), bobbing */ float?: boolean; /** where the floating handle's end hangs, in tree heights: out to the side (default 0.45) and up (0.95) */ floatAt?: [number, number]; /** the arm's root out to the trunk's side (tree units at a 5.6 tree), overriding the art's flank: the oshi doors (oshiDoor.ts) keep the trunk's front clear */ rootFlank?: number } = {},
) {
  let assets: Record<string, Asset>;
  try {
    assets = (await (await fetch(BASE + 'uchiwa.json')).json()).assets;
  } catch {
    return null;
  }
  const ids = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6'];
  const imgs = await Promise.all(ids.map((id) => new Promise<HTMLImageElement | null>((ok) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => ok(null);
    im.src = BASE + assets[id].file;
  })));
  if (imgs.some((x) => !x)) return null;
  // the words: the chosen face (components/frame/wordPaint.ts, ?textfont=) with the exact glyphs loaded first (unicode-range slices), painted by paintWord (?textfx=)
  await ensureWords(trees.map((t) => t.word));
  const c = document.createElement('canvas');
  // up to 8 trees: 4 x 4 cells (tree i, mirrored MIR + i); more (an island's ring + its big tree): more rows, one atlas
  const MIR = Math.max(8, trees.length), ROWS = Math.ceil((2 * MIR) / 4);
  c.width = CELL * 4;
  c.height = CELL * ROWS;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const font = (n: number) => wordFontSpec(n);
  const accents: string[] = [];
  const anchors: { ax: number; ay: number; bx: number; by: number; thick: number; col: string; lum: number; mir: boolean; fcx: number; fcy: number; frx: number; fry: number }[] = [];
  trees.forEach((t, i) => {
    const v = ORDER[i % ORDER.length], im = imgs[v]!;
    let a = assets[ids[v]];
    // a margin round every sprite: the low mips would otherwise mix the neighbouring cell's colours into the arm's cut end (R118: violet arms)
    const k = (CELL * 0.86) / Math.max(im.width, im.height);
    const dw = im.width * k, dh = im.height * k;
    const ox = (i % 4) * CELL, oy = Math.floor(i / 4) * CELL;
    const x0 = ox + (CELL - dw) / 2, y0 = oy + CELL - dh - CELL * 0.06;
    // each tree has two cells: the art as drawn (cell i, fan to the right of the trunk) and mirrored (cell 8 + i, fan to the left); the card
    // picks the one whose fan points toward the middle of the screen (client R116: fans ran off the screen edge). The word is never mirrored.
    const a0 = a;
    const to = RECOLOUR[i];
    // the painted, recoloured cell is the same for the same art + hue on every scene mount: cached (audit #4: the per-pixel recolour
    // and its read-backs were ~0.3 s of main thread at every sky / island entry)
    const ck = `${v}:${to ?? '-'}:${im.width}x${im.height}`;
    const hit = CELL_CACHE.get(ck);
    let d: ImageData, rim: ReturnType<typeof rimColour>;
    if (hit) (g.putImageData(hit.d, ox, oy), (d = hit.d), (rim = hit.rim));
    else {
    // R131 (owner: the fan's ring and the branch that holds it look rough and grainy): a brown rim is grown OUTWARD round the whole silhouette (the art, arm
    // included), so the edge the GPU cuts is a thick, solid line instead of a thin one that breaks up when the 512 px cell is minified ~4x. ?edge=old skips it.
    if (EDGE_RIM) {
      const sil = document.createElement('canvas');
      sil.width = sil.height = CELL;
      const sg = sil.getContext('2d')!;
      sg.drawImage(im, x0 - ox, y0 - oy, dw, dh);
      sg.globalCompositeOperation = 'source-in';
      sg.fillStyle = '#5a3a20';
      sg.fillRect(0, 0, CELL, CELL);
      const R = CELL * 0.0125;
      for (let a = 0; a < 24; a++) g.drawImage(sil, ox + Math.cos((a / 24) * Math.PI * 2) * R, oy + Math.sin((a / 24) * Math.PI * 2) * R);
      for (let a = 0; a < 12; a++) g.drawImage(sil, ox + Math.cos((a / 12) * Math.PI * 2) * R * 0.5, oy + Math.sin((a / 12) * Math.PI * 2) * R * 0.5);
    }
    g.drawImage(im, x0, y0, dw, dh);
    d = g.getImageData(ox, oy, CELL, CELL);
    rim = rimColour(d.data, CELL, x0 - ox, y0 - oy, dw, dh, a);
    if (rim && to != null) {
      // turn the rim (and same-hued trims) to the new hue; the brown arm, the cream face and the outline stay
      // only the fan's rim ring (and, for the rosette u5, its same-hued ribbons below the fan) and never a bark-brown pixel: the arm stays
      // bark brown (R118: a recolour leaked into an arm)
      const p = d.data, F = a0.fan;
      const ecx = x0 - ox + F.cx * dw, ecy = y0 - oy + F.cy * dh, erx = F.rx * dw, ery = F.ry * dh;
      for (let q = 0; q < p.length; q += 4) {
        if (p[q + 3] < 8) continue;
        const [h, s, l] = rgb2hsl(p[q] / 255, p[q + 1] / 255, p[q + 2] / 255);
        if (s < 0.22 || hueDist(h, rim.hue) > 34) continue;
        if (h > 5 && h < 52 && l < 0.8 && !(rim.hue > 5 && rim.hue < 60)) continue; // bark brown stays (unless the rim itself is yellow)
        const px = (q >> 2) % CELL, py = Math.floor((q >> 2) / CELL);
        const ed = Math.hypot((px - ecx) / erx, (py - ecy) / ery);
        const ribbon = v === 4 && py > ecy && Math.abs(px - ecx) < erx * 1.3;
        if (!(ed > 0.85 && ed < 1.5) && !ribbon) continue;
        const [r2, g2, b2] = hsl2rgb(h - rim.hue + to, Math.min(1, s * 1.05), l);
        p[q] = r2 * 255;
        p[q + 1] = g2 * 255;
        p[q + 2] = b2 * 255;
      }
      g.putImageData(d, ox, oy);
      d = g.getImageData(ox, oy, CELL, CELL);
      rim = rimColour(d.data, CELL, x0 - ox, y0 - oy, dw, dh, a);
    }
    CELL_CACHE.set(ck, { d, rim });
    }
    accents.push(rim?.hex ?? '#ef6f8e');
    // the mirrored copy (after the recolour)
    const mo = MIR + i, mx = (mo % 4) * CELL, my = Math.floor(mo / 4) * CELL;
    g.save();
    g.translate(mx + CELL, my);
    g.scale(-1, 1);
    g.drawImage(c, ox, oy, CELL, CELL, 0, 0, CELL, CELL);
    g.restore();
    // the mirrored pixels are read only when this cell's arm samples are not cached yet
    let dM: ImageData | null = null;
    const arms = (CELL_CACHE.get(ck)!.arms ??= []);
    const pair: (typeof anchors)[number][] = [];
    for (const mir of [false, true]) {
    a = mir ? { ...a0, fan: { ...a0.fan, cx: 1 - a0.fan.cx, rotDeg: -a0.fan.rotDeg }, anchor: { x: 1 - a0.anchor.x, y: a0.anchor.y } } : a0;
    const cox = mir ? mx : ox, coy = mir ? my : oy;
    const x0c = mir ? mx + (CELL - dw) / 2 : x0, y0c = mir ? my + CELL - dh - CELL * 0.06 : y0;
    // the word, in the fan face (rotated with it), fitted to the face
    const f = a.fan;
    const cx = x0c + f.cx * dw, cy = y0c + f.cy * dh, rx = f.rx * dw, ry = f.ry * dh;
    g.save();
    g.translate(cx, cy);
    g.rotate((f.rotDeg * Math.PI) / 180);
    // one line whenever it reads (the font shrinks a little first: 'K-Pop' stays one line); a long word that would get too small goes on
    // two lines, split where the script changes (lib/sky/fanText fanFit)
    const fit = fanFit(t.word, (str, px) => ((g.font = font(px)), g.measureText(str).width), rx * (v === 1 ? 1.05 : v === 2 || v === 4 ? 1.2 : 1.45), ry);
    const lines = fit.lines;
    const fs = fit.fs;
    g.font = font(fs);
    const lh = fs * 1.02, ly = (k: number) => (k - (lines.length - 1) / 2) * lh + fs * 0.04;
    paintWord(g, lines, fs, ly, { seed: i + 1 });
    g.restore();
    // the arm at its cut end: thickness (cell fraction) and its bark colour, for the connector that grows from the trunk
    const axp = x0c - cox + a.anchor.x * dw, ayp = y0c - coy + a.anchor.y * dh;
    const arm = (arms[mir ? 1 : 0] ??= armAt((mir ? (dM ??= g.getImageData(mx, my, CELL, CELL)) : d).data, axp + (mir ? -1 : 1) * CELL * 0.03, ayp - CELL * 0.045));
    // the arm's own axis for the stretch: from a split point B (a third of the way from the cut end toward the fan's lower edge) to the cut
    // end A; everything past B (the forearm) is stretched along this axis so the painted arm itself reaches the trunk (client R118)
    const fbx = x0c - cox + f.cx * dw, fby = y0c - coy + (f.cy + f.ry) * dh;
    const sp = v === 1 ? 0.22 : 0.34; // the two-arm hug (u2): split lower, so the hands stay as drawn
    const bxp = axp + (fbx - axp) * sp, byp = ayp + (fby - ayp) * sp;
    const ac = new THREE.Color(arm.col); // linear
    pair.push({ ax: axp / CELL, ay: ayp / CELL, bx: bxp / CELL, by: byp / CELL, thick: arm.thick / CELL, col: arm.col, lum: ac.r * 0.299 + ac.g * 0.587 + ac.b * 0.114, mir, fcx: (x0c - cox + f.cx * dw) / CELL, fcy: (y0c - coy + f.cy * dh) / CELL, frx: (f.rx * dw) / CELL, fry: (f.ry * dh) / CELL });
    }
    anchors.push(pair[0], pair[1]);
  });
  const tex = keep(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  const n = trees.length;
  // the cards: a 12 x 12 grid so the arm can bend smoothly; per instance the split point B and the arm axis U (card-local, y up) and the
  // stretch (L = how far the cut end moves along U, AB = |AB|): every vertex past B moves along U by L * (its distance past B) / AB,
  // i.e. only the forearm stretches (the fan, the hand and the cut end's paint keep their shape; the arm keeps its width as the card is
  // placed so the stretch runs along the arm). The far end takes a little of the trunk's bark colour where it meets the trunk.
  const geo = keep(new THREE.PlaneGeometry(1, 1, 12, 12));
  const aCell = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
  const aArm = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
  const aLen = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); // stretch, |AB|, the arm's own mean luminance (for the grade)
  geo.setAttribute('aCell', aCell);
  geo.setAttribute('aArm', aArm);
  geo.setAttribute('aLen', aLen);
  const mat = keep(bend(new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide, alphaToCoverage: EDGE_RIM }), 'ufs'));
  {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      sh.uniforms.uSlim = { value: opts.slim ?? 0.22 };
      sh.vertexShader =
        'uniform float uSlim;\nattribute float aCell;\nattribute vec4 aArm;\nattribute vec3 aLen;\nvarying float vArmT;\nvarying float vArmLum;\n' +
        sh.vertexShader
          .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = (uv + vec2(mod(aCell, 4.0), ' + (ROWS - 1).toFixed(1) + ' - floor(aCell / 4.0))) * vec2(0.25, ' + (1 / ROWS).toFixed(5) + ');\n#endif')
          .replace(
            '#include <begin_vertex>',
            `vec3 transformed = vec3(position);
  float sAx = dot(transformed.xy - aArm.xy, aArm.zw);
  vArmT = sAx / aLen.y;
  vArmLum = aLen.z;
  if (sAx > 0.0) {
    // past the split: slide along the arm (the stretch) and slim a little across it, so the long arm does not swell into a club
    vec2 perp = vec2(-aArm.w, aArm.z);
    float across = dot(transformed.xy - aArm.xy, perp);
    float tA = min(sAx / aLen.y, 1.4);
    transformed.xy += aArm.zw * aLen.x * (sAx / aLen.y) - perp * across * uSlim * tA;
  }`,
          );
      // crisp words: sample with a sharper mip (bias -0.75; trilinear + anisotropy stay on), then the trunk-colour grade on the arm's far end
      sh.uniforms.uTrunk = { value: TRUNK };
      sh.uniforms.uCut = { value: opts.float ? 0.3 : 99 };
      sh.fragmentShader = 'uniform float uCut;\nuniform vec3 uTrunk;\nvarying float vArmT;\nvarying float vArmLum;\n' + sh.fragmentShader.replace(
        '#include <map_fragment>',
        `vec4 sampledDiffuseColor = texture2D( map, vMapUv, -0.35 );
  diffuseColor *= sampledDiffuseColor;
  // the stretched arm takes the trunk's own on-screen bark colour toward the trunk (a luminance-keeping grade, so the paint strokes and
  // the outline stay, only the hue / chroma become the trunk's), fading back to the art's colour toward the hand
  { float lumP = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
    vec3 graded = uTrunk * clamp(lumP / max(0.02, vArmLum), 0.25, 1.5);
    diffuseColor.rgb = mix(diffuseColor.rgb, graded, uCut > 50.0 ? 0.9 * smoothstep(0.0, 0.85, vArmT) : 0.0); }
  // float (sky): only a short slim handle below the hand; the rest of the painted forearm is not drawn
  diffuseColor.a *= 1.0 - smoothstep(uCut - 0.12, uCut, vArmT);`,
      );
      prev?.call(mat, sh, r);
    };
    const k0 = mat.customProgramCacheKey.bind(mat);
    mat.customProgramCacheKey = () => k0() + 'ufs4' + ROWS;
  }
  const cards = new THREE.InstancedMesh(geo, mat, n);
  cards.frustumCulled = false;
  const group = new THREE.Group();
  group.add(cards);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  /** card size (world units; the fan reads at ~1/8 of the screen); the card is slid PULL units along the line to the camera (same place on
   *  screen, in front of the leaves). The painted arm's cut end lands on the trunk just above the root flare (ROOT_Y); the stretch reaches REACH sideways (at most RISE_MAX up); formerly RISE = how much
   *  higher than that the arm's stretch lifts the rest of the sprite (along the arm's own axis) */
  const S = 4.55, PULL = 3.6, ROOT_Y = 0.8, REACH = 1.1, RISE_MAX = 1.45;
  const st = trees.map((t) => ({ yaw: 0, t, mir: t.x > 0, flipT: 1, kL: 1 }));
  const ndc = new THREE.Vector3();
  let time = 0;
  return {
    group,
    accents,
    /**
     * cam (optional): with it, each fan is kept inside the screen's SAFE AREA (SAFE: off the edges, clear of the HUD's top bar and the
     * top-right minimap / home / map tokens): of the placements {its side, the other side} x {full stretch, shorter stretches}, the first
     * whose fan lies inside wins (the current side first, so it rarely flips; a flip waits 0.6 s); the stretch eases toward the chosen one
     */
    update(camX: number, camZ: number, dt: number, camY = 20, cam?: THREE.Camera) {
      time += dt;
      st.forEach((s, i) => {
        const t = s.t;
        if (t.hidden) return void cards.setMatrixAt(i, m.makeScale(0, 0, 0));
        const ks = t.scale ?? 1;
        const want = Math.atan2(camX - t.x, camZ - t.z);
        let d = want - s.yaw;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        s.yaw += d * Math.min(1, dt * 4);
        const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), rx = Math.cos(s.yaw), rz = -Math.sin(s.yaw);
        // the fan points toward the screen's middle: mirrored when the tree stands right of the camera (with a dead band, so it rarely flips)
        const rel = (t.x - camX) * rx + (t.z - camZ) * rz;
        if (!cam) {
          if (rel > 2) s.mir = true;
          else if (rel < -2) s.mir = false;
        }
        s.flipT = (s.flipT ?? 0) + dt;
        const place = (mir: boolean, kL: number) => {
          const an = anchors[2 * i + (mir ? 1 : 0)];
          // card-local (x right, y up, centred): the cut end A, the split B, the arm axis U (B -> A)
          const Ax = an.ax - 0.5, Ay = 0.5 - an.ay, Bx = an.bx - 0.5, By = 0.5 - an.by;
          let ux = Ax - Bx, uy = Ay - By;
          const ab = Math.hypot(ux, uy) || 1e-3;
          (ux /= ab), (uy /= ab);
          // the trunk point (the trunk's flank on the fan's side, just above the root flare), slid toward the camera like the card
          const side = mir ? -1 : 1, fl = opts.rootFlank ?? FLANK[ORDER[i % ORDER.length]];
          // float (sky): the handle's end hangs in the air just outside the crown's side, at mid-crown height, bobbing gently
          const bobF = opts.float ? Math.sin(time * 1.3 + i * 1.7) * 0.03 * t.h : 0;
          const [fo, fu] = opts.floatAt ?? [0.45, 0.95];
          const tx = opts.float ? t.x + rx * side * t.h * fo : t.x + (fx * 0.3 + rx * side * fl) * ks;
          const ty = opts.float ? (t.y ?? 0) + t.h * fu + bobF : (t.y ?? 0) + ROOT_Y * ks;
          const tz = opts.float ? t.z + rz * side * t.h * fo : t.z + (fz * 0.3 + rz * side * fl) * ks;
          const vx = camX - tx, vy = camY - ty, vz = camZ - tz, vl = Math.hypot(vx, vy, vz) || 1;
          const k = (PULL * ks) / vl, sk = 1 - k, Sc = S * ks * sk;
          const Tx = tx + vx * k, Ty = ty + vy * k, Tz = tz + vz * k;
          // the stretch: a sideways reach (the fan beside the crown), capped so an upright arm (u2) does not tower; kL shortens it
          const Lw0 = Math.max(0.5 * ks * sk, Math.min((REACH * (opts.reach ?? 1) * ks * sk) / Math.max(0.2, Math.abs(ux)), (RISE_MAX * (opts.reach ?? 1) * ks * sk) / Math.max(0.25, -uy)));
          const Lw = opts.float ? 0.12 * ks * sk : Math.max(0.25 * ks * sk, Lw0 * kL);
          // the stretched cut end sits on the trunk point, so the unstretched one is Lw back up the axis; the card centre follows from it
          const Awx = Tx - rx * ux * Lw, Awy = Ty - uy * Lw, Awz = Tz - rz * ux * Lw;
          const cx = Awx - rx * Ax * Sc, cy = Awy - Ay * Sc, cz = Awz - rz * Ax * Sc;
          return { an, Bx, By, ux, uy, ab, Lw, Sc, cx, cy, cz };
        };
        // how far the fan pokes out of the safe area (0 = inside), in NDC
        const outOf = (P: ReturnType<typeof place>) => {
          if (!cam) return 0;
          const fxl = P.an.fcx - 0.5, fyl = 0.5 - P.an.fcy;
          let bad = 0;
          for (const [ox, oy] of [[-1, 0], [1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7]]) {
            const lx = (fxl + ox * P.an.frx * 1.08) * P.Sc, ly = (fyl + oy * P.an.fry * 1.08) * P.Sc;
            const wx = P.cx + rx * lx, wy = P.cy + ly, wz = P.cz + rz * lx;
            ndc.set(wx, wy + bendY(wx, wz), wz).project(cam);
            bad += Math.max(0, SAFE.x0 - ndc.x) + Math.max(0, ndc.x - SAFE.x1) + Math.max(0, ndc.y - SAFE.y1);
            // the top-right HUD column (minimap, home and map tokens)
            if (ndc.x > SAFE.hudX && ndc.y > SAFE.hudY) bad += Math.min(ndc.x - SAFE.hudX, ndc.y - SAFE.hudY);
          }
          return bad;
        };
        let mir = s.mir, kL = 1;
        if (cam) {
          const order: [boolean, number][] = [];
          for (const kk of [1, 0.75, 0.5, 0.3, 0.12]) order.push([s.mir, kk], [!s.mir, kk]);
          let best = order[0], bestBad = 1e9;
          for (const [m0, kk] of order) {
            if (m0 !== s.mir && s.flipT < 0.6) continue;
            const bad = outOf(place(m0, kk));
            if (bad < 1e-4) { best = [m0, kk]; bestBad = 0; break; }
            if (bad < bestBad - 0.02) (best = [m0, kk]), (bestBad = bad);
          }
          if (best[0] !== s.mir) (s.mir = best[0]), (s.flipT = 0), (s.kL = best[1]);
          s.kL = (s.kL ?? 1) + (best[1] - (s.kL ?? 1)) * Math.min(1, dt * 5);
          mir = s.mir;
          kL = s.kL;
        }
        const P = place(mir, kL);
        aCell.setX(i, mir ? MIR + i : i);
        p.set(P.cx, P.cy, P.cz);
        q.setFromEuler(e.set(0, s.yaw, 0, 'YXZ'));
        cards.setMatrixAt(i, m.compose(p, q, sc.set(P.Sc, P.Sc, 1)));
        aArm.setXYZW(i, P.Bx, P.By, P.ux, P.uy);
        aLen.setXYZ(i, P.Lw / P.Sc, P.ab, P.an.lum);
      });
      cards.instanceMatrix.needsUpdate = true;
      aCell.needsUpdate = aArm.needsUpdate = aLen.needsUpdate = true;
    },
    stats() {
      return { draws: 1, tris: n * ((geo.index?.count ?? 6) / 3) };
    },
  };
}
