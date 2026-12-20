import * as THREE from 'three';

/**
 * "Lifted from below" / the run dust, as an ARTIST'S BRUSH (owner 12/20: the old pale translucent streaks looked cheap). Everything is OPAQUE and flat: short dry-brush strokes with
 * bristle gaps and small painted dabs (commas, flecks, bristle specks, blots) in cream and pale lavender with a few warm accents (peach, terracotta), each with a thin darker
 * lavender edge so it reads on the pale quilt floor. Nothing is translucent: a mark is drawn solid (alpha-tested, hard bristle edges) and is never faded with alpha; it GROWS out of the floor,
 * slides up / away and SHRINKS to nothing. No glow, no bloom, no blur, no haze.
 *
 * ONE small shared atlas (256 x 256: dry-brush strokes on the left, eight brush marks on the right), TWO instanced meshes for everyone (strokes, dabs), the animation in the vertex
 * shader (the CPU writes only each emitter's position / scale / strength per frame into typed arrays). Counts are small and capped; light mode halves them, drops the trail and freezes the clock.
 * The hero adds (running only): a few strokes under the boots that grow with speed, a TRAIL of dabs left on the path (they shrink away over trailLife) and a settle burst when it stops.
 */
export const LIFT = { strokeCap: 48, dabCap: 96, near: { strokes: 5, dabs: 7 }, far: { strokes: 3, dabs: 3 }, hero: { strokes: 5, dabs: 6, dabsMoving: 4 }, trailMax: 28, burst: 8, trailLife: 0.7, trailEvery: 0.07 } as const;

/** which brush mark (atlas cells 0..7: comma, fleck, specks, wisp, stipple, mirrored comma, dry blot, double flick) */
const KINDS = [0, 0, 1, 1, 2, 3, 3, 4, 5, 5, 6, 7];
const hash = (a: number, b: number) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/**
 * The atlas, painted at load with seeded brush stamps (no icons anywhere): 256 x 256. Left column (128 wide): two dry-brush stroke variants (top: dense with a few gaps,
 * bottom: sparse, broken, wider bristles). Right column: eight 64 px brush marks (2 x 4): 0 comma / teardrop, 1 tapered dry-brush fleck, 2 bristle specks, 3 thin curved wisp,
 * 4 stippled streak, 5 teardrop (mirrored), 6 broken dry blot, 7 double flick. White with a few pale lavender-silver strokes; each carries a faint darker silver-lavender rim
 * so it still reads on the pale quilt; a paper / bristle grain is multiplied into the alpha at the end.
 */
function paintAtlas(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  let seed = 11;
  const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const rr = (a: number, b: number) => a + (b - a) * r();
  const RIM = '126,116,172';
  // opaque palette: cream, pale lavender, and a few warm accents (peach, terracotta)
  const pick = () => { const q = r(); return q < 0.5 ? '250,240,216' : q < 0.78 ? '214,206,244' : q < 0.9 ? '244,198,152' : '226,150,122'; };
  /** one mark, painted twice: a faint wider rim, then the bright body (fn gets the colour, a size grow in px, an alpha factor) */
  const twice = (fn: (col: string, grow: number, am: number) => void) => { fn(RIM, 1.3, 1); fn(pick(), 0, 1); };
  const blot = (x: number, y: number, rad: number, col: string, a: number) => { g.fillStyle = `rgba(${col},${a})`; g.beginPath(); g.ellipse(x, y, Math.max(0.4, rad * rr(0.8, 1.2)), Math.max(0.4, rad * rr(0.8, 1.2)), r() * 6.28, 0, 6.283); g.fill(); };
  const bez = (p0: number[], p1: number[], p2: number[], t: number) => [(1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]];
  const comma = (ox: number, oy: number, flip: number, scale = 1) => {
    const p0 = [ox + (flip ? rr(40, 46) : rr(18, 24)), oy + rr(40, 48)], p2 = [ox + (flip ? rr(14, 22) : rr(42, 50)), oy + rr(12, 20)], p1 = [ox + 32 + rr(-14, 14), oy + rr(36, 50)];
    twice((col, grow, am) => {
      for (let i = 0; i <= 30; i++) { const t = i / 30, [x, y] = bez(p0, p1, p2, t); blot(x + rr(-0.8, 0.8), y + rr(-0.8, 0.8), (Math.pow(1 - t, 0.75) * rr(6, 8.5) + 0.5) * scale + grow, col, rr(0.55, 0.95) * am); }
    });
  };
  const fleck = (ox: number, oy: number) => {
    const ang = rr(-0.9, -0.4), cx = ox + 32, cy = oy + 32, len = rr(26, 38), dx = Math.cos(ang), dy = Math.sin(ang);
    twice((col, grow, am) => {
      for (let i = 0; i < 6; i++) {
        const off = (i - 2.5) * rr(2.6, 4), l = len * rr(0.55, 1), sx = cx - dx * len / 2 - dy * off, sy = cy - dy * len / 2 + dx * off;
        const gr = g.createLinearGradient(sx, sy, sx + dx * l, sy + dy * l);
        gr.addColorStop(0, `rgba(${col},0)`); gr.addColorStop(0.2, `rgba(${col},${0.85 * am})`); gr.addColorStop(1, `rgba(${col},0)`);
        g.strokeStyle = gr; g.lineWidth = rr(1.2, 2.6) + grow; g.lineCap = 'round'; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + dx * l, sy + dy * l); g.stroke();
      }
    });
  };
  const specks = (ox: number, oy: number) => {
    twice((col, grow, am) => { const save = seed; for (let i = 0; i < 14; i++) { const a = r() * 6.28, d = Math.pow(r(), 0.7) * 24; blot(ox + 32 + Math.cos(a) * d, oy + 32 + Math.sin(a) * d * 0.8, rr(0.9, 3) + grow * 0.6, col, rr(0.55, 1) * am); } seed = save; });
  };
  const wisp = (ox: number, oy: number) => {
    const p0 = [ox + rr(8, 14), oy + rr(40, 52)], p1 = [ox + rr(26, 38), oy + rr(-4, 14)], p2 = [ox + rr(50, 58), oy + rr(26, 44)];
    twice((col, grow, am) => { for (let i = 0; i <= 40; i++) { const t = i / 40, [x, y] = bez(p0, p1, p2, t); blot(x, y, Math.sin(Math.PI * t) * 2.2 + 0.5 + grow * 0.5, col, rr(0.6, 0.95) * am); } });
  };
  const stipple = (ox: number, oy: number) => {
    const ang = rr(-1.0, -0.3), dx = Math.cos(ang), dy = Math.sin(ang);
    twice((col, grow, am) => { for (let i = 0; i < 10; i++) { const t = i / 9; blot(ox + 32 + dx * (t - 0.5) * 44 + rr(-1.5, 1.5), oy + 32 + dy * (t - 0.5) * 44 + rr(-1.5, 1.5), 3.4 * (1 - t * 0.75) * rr(0.7, 1.1) + grow * 0.6, col, rr(0.6, 1) * am); } });
  };
  const dryBlot = (ox: number, oy: number) => {
    twice((col, grow, am) => { for (let i = 0; i < 44; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 18; blot(ox + 32 + Math.cos(a) * d * 1.3, oy + 32 + Math.sin(a) * d * 0.8, rr(2, 5) + grow, col, rr(0.3, 0.85) * am); } });
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 12; i++) blot(ox + rr(14, 50), oy + rr(18, 46), rr(1, 2.6), '0,0,0', 0.8);
    g.globalCompositeOperation = 'source-over';
  };
  // left: two dry-brush swipes (bottom of the stroke at the bottom of its 128 px cell): a few BROAD bristle bands, each drawn as a darker outline then a solid body, with dry gaps
  const stroke = (oy: number, bands: number, spread: number, gap: number, wMin: number, wMax: number) => {
    const W = 128, H = 128;
    g.lineCap = 'round';
    const specs: { x0: number; x1: number; top: number; w: number; c: string; dash: number[]; bend: number }[] = [];
    for (let i = 0; i < bands; i++) {
      if (r() < gap) continue;
      const x = W / 2 + ((i + 0.5) / bands - 0.5) * spread + rr(-4, 4), len = H * rr(0.5, 0.96);
      specs.push({ x0: W / 2 + (x - W / 2) * 0.55, x1: x + rr(-5, 5), top: oy + H - len, w: rr(wMin, wMax), c: pick(), dash: r() < 0.55 ? [rr(16, 40), rr(3, 8)] : [], bend: rr(-8, 8) });
    }
    for (const pass of [0, 1]) for (const q of specs) {
      g.setLineDash(q.dash);
      g.strokeStyle = pass === 0 ? `rgb(${RIM})` : `rgb(${q.c})`; g.lineWidth = q.w + (pass === 0 ? 4.5 : 0);
      g.beginPath(); g.moveTo(q.x0, oy + H - 3); g.quadraticCurveTo((q.x0 + q.x1) / 2 + q.bend, oy + H - (H - (q.top - oy)) * 0.5, q.x1, q.top + q.w * 0.5); g.stroke();
    }
    g.setLineDash([]);
  };
  stroke(0, 6, 104, 0.05, 9, 15);
  stroke(128, 4, 108, 0.12, 11, 18);
  comma(128, 0, 0); fleck(192, 0); specks(128, 64); wisp(192, 64); stipple(128, 128); comma(192, 128, 1, 0.9); dryBlot(128, 192); { comma(192, 192, 0, 0.7); comma(196, 196, 1, 0.6); }
  // a bristle grain in the alpha, then a HARD threshold: every pixel is fully opaque or fully empty (nothing translucent is ever drawn)
  const img = g.getImageData(0, 0, 256, 256), d = img.data;
  for (let i = 3; i < d.length; i += 4) d[i] = d[i] * (0.8 + 0.3 * r() * (r() < 0.12 ? 0.3 : 1)) > 96 ? 255 : 0;
  g.putImageData(img, 0, 0);
  return cv;
}

const VERT_COMMON = `
attribute vec4 aBase;
attribute vec4 aSeed;
attribute vec2 aLife;
uniform float uTime;
uniform float uStatic;
varying vec2 vUv;
varying float vA;
`;
const STROKE_VERT = VERT_COMMON + `
void main() {
  // flat strokes turned toward the camera about the vertical axis; each rises out of the floor under the boots on a slow loop (aSeed: phase, speed, fan, strength)
  vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
  float s = aBase.w;
  float cyc = fract(uTime * aSeed.y + aSeed.x);
  float k = sin(3.14159 * cyc);
  float h = (0.22 + 0.3 * fract(aSeed.x * 7.3)) * s * (0.6 + 0.7 * aSeed.w);
  float w = (0.22 + 0.26 * fract(aSeed.x * 17.3)) * s;
  float vr = floor(fract(aSeed.x * 5.3) * 2.0);
  float a = aSeed.z;
  float sc = clamp(k * aSeed.w * 1.7, 0.0, 1.0); // grows out of the floor and shrinks away: size, never alpha
  vec2 p = vec2(position.x * w, position.y * h) * sc;
  p = vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a));
  float lat = (fract(aSeed.x * 13.7) - 0.5) * 0.3 * s;
  vec3 base = aBase.xyz + right * lat + vec3(0.0, -0.1 * s + cyc * 0.05 * s, 0.0);
  vec3 wp = base + right * p.x + vec3(0.0, p.y, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  vUv = vec2(0.5 * (position.x + 0.5), 0.5 * (1.0 - vr) + 0.5 * position.y);
  vA = (sc > 0.08 && s > 0.0001) ? 1.0 : 0.0;
}
`;
const DAB_VERT = VERT_COMMON + `
void main() {
  float s = aBase.w;
  vec3 wp;
  float alpha, size;
  // irregular shimmer: two slow sines of different, per-mark rates multiplied (marks appear, thin out and flare at uneven times; no regular pulse)
  float fl = (0.5 + 0.5 * sin(uTime * (3.5 + 5.0 * fract(aSeed.x * 7.1)) + aSeed.x * 50.0)) * (0.55 + 0.45 * sin(uTime * (1.3 + 2.0 * fract(aSeed.x * 3.3)) + aSeed.x * 9.0));
  float tw = 0.5 + 0.5 * fl;
  if (aLife.y < 0.5) {
    // ambient: each mark circles up from under the boots round the figure and fades (aSeed: phase, speed, size, kind)
    float cyc = fract(uTime * aSeed.y + aSeed.x);
    float ang = aSeed.x * 6.2832 + cyc * 1.4;
    float rad = (0.1 + 0.16 * fract(aSeed.x * 3.7)) * s;
    wp = aBase.xyz + vec3(cos(ang) * rad, -0.08 * s + cyc * 0.75 * s, sin(ang) * rad);
    alpha = sin(3.14159 * cyc) * (0.35 + 0.65 * fl);
    size = aSeed.z * s * (0.6 + 0.6 * tw);
  } else {
    // one-shot (the hero's trail and settle burst): born at aLife.x where it was dropped, rises a little, fades over 0.8 s
    float age = uTime - aLife.x;
    float k = clamp(age / 0.8, 0.0, 1.0);
    wp = aBase.xyz + vec3((fract(aSeed.x * 5.1) - 0.5) * 0.05 * s * k, k * 0.14 * s * (0.5 + aSeed.y), (fract(aSeed.x * 9.3) - 0.5) * 0.05 * s * k);
    alpha = (1.0 - k) * (1.0 - k) * step(0.0, age) * (0.45 + 0.55 * fl);
    size = aSeed.z * s * (0.65 + 0.5 * tw) * (1.0 - 0.4 * k);
  }
  // every mark has its own rotation and aspect (nothing repeats), turning a little as it drifts
  float rot = aSeed.x * 37.0 + sin(uTime * 0.8 + aSeed.x * 20.0) * 0.35;
  float asp = 0.65 + 0.8 * fract(aSeed.x * 11.7);
  size *= clamp(alpha * 2.2, 0.0, 1.0); // shrink instead of fade
  vec2 q = position.xy * vec2(asp, 1.0) * size;
  q = vec2(q.x * cos(rot) - q.y * sin(rot), q.x * sin(rot) + q.y * cos(rot));
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  mv.xy += q;
  gl_Position = projectionMatrix * mv;
  float kind = floor(aSeed.w + 0.5);
  float col = mod(kind, 2.0), row = floor(kind / 2.0);
  vUv = vec2(0.5 + 0.25 * col + 0.25 * (position.x + 0.5), 1.0 - 0.25 * (row + 1.0) + 0.25 * (position.y + 0.5));
  vA = (alpha > 0.05 && s > 0.0001) ? 1.0 : 0.0;
}
`;
const FRAG = `
uniform sampler2D uMap;
varying vec2 vUv;
varying float vA;
void main() {
  vec4 t = texture2D(uMap, vUv);
  if (t.a < 0.5 || vA < 0.5) discard; // opaque, hard-edged marks only
  gl_FragColor = linearToOutputTexel(vec4(t.rgb, 1.0));
}
`;

export type Lift = {
  meshes: THREE.Mesh[];
  /** start a frame: the clock (s) and the frame time */
  begin: (t: number, dt: number) => void;
  /** a floating friend: boots' baseline (world, bend included), figure scale s, strength 0..1 (rising in / fading), near = one of the nearest few */
  friend: (id: number, x: number, y: number, z: number, s: number, strength: number, near: boolean) => void;
  /** the gliding hero: same, plus its speed 0..1 (strokes grow, a trail is left); on = false while it is hidden / lying */
  hero: (x: number, y: number, z: number, s: number, speed01: number, on: boolean, always?: boolean) => void;
  end: () => void;
  counts: () => { strokes: number; dabs: number; trail: number };
  tris: () => number;
  dispose: () => void;
};

export function createLift(o: { light: boolean }): Lift {
  const tex = new THREE.CanvasTexture(paintAtlas());
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  const uTime = { value: 0 }, uStatic = { value: o.light ? 0 : 1 };
  const mk = (vs: string) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: FRAG, uniforms: { uMap: { value: tex }, uTime, uStatic }, transparent: false, depthWrite: true, depthTest: true });
  const quad = (y0: number) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, y0, 0, 0.5, y0, 0, 0.5, y0 + 1, 0, -0.5, y0 + 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    return g;
  };
  const build = (cap: number, geo: THREE.BufferGeometry, mat: THREE.ShaderMaterial) => {
    const base = new Float32Array(cap * 4), seed = new Float32Array(cap * 4), life = new Float32Array(cap * 2);
    const g = geo.clone();
    const mesh = new THREE.InstancedMesh(g, mat, cap);
    g.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 4));
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    g.setAttribute('aLife', new THREE.InstancedBufferAttribute(life, 2));
    mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 4;
    return { mesh, base, seed, life, g };
  };
  const sGeo = quad(0), dGeo = quad(-0.5);
  const sMat = mk(STROKE_VERT), dMat = mk(DAB_VERT);
  const S = build(LIFT.strokeCap, sGeo, sMat), D = build(LIFT.dabCap, dGeo, dMat);
  let nS = 0, nD = 0, now = 0, frameDt = 0.016;
  const per = o.light ? 0.5 : 1;
  const put = (B: typeof S, i: number, x: number, y: number, z: number, s: number, a: number, b: number, c: number, d: number, l0 = 0, l1 = 0) => {
    B.base[i * 4] = x; B.base[i * 4 + 1] = y; B.base[i * 4 + 2] = z; B.base[i * 4 + 3] = s;
    B.seed[i * 4] = a; B.seed[i * 4 + 1] = b; B.seed[i * 4 + 2] = c; B.seed[i * 4 + 3] = d;
    B.life[i * 2] = l0; B.life[i * 2 + 1] = l1;
  };
  const strokes = (id: number, x: number, y: number, z: number, s: number, n: number, strength: number) => {
    for (let i = 0; i < n && nS < LIFT.strokeCap; i++) {
      put(S, nS++, x, y, z, s, hash(id, i + 11), 0.28 + 0.16 * hash(id, i + 31), (i / Math.max(1, n - 1) - 0.5) * 0.4 + (hash(id, i + 51) - 0.5) * 0.12, strength);
    }
  };
  const dabs = (id: number, x: number, y: number, z: number, s: number, n: number) => {
    for (let i = 0; i < n && nD < LIFT.dabCap; i++) {
      put(D, nD++, x, y, z, s, hash(id, i + 71), 0.16 + 0.2 * hash(id, i + 91), 0.12 + 0.12 * hash(id, i + 111), KINDS[Math.floor(hash(id, i + 131) * 12)]);
    }
  };
  // the hero's trail: a ring of dropped dabs (world positions), written to the instances each frame while they live
  const T = { x: new Float32Array(LIFT.trailMax), y: new Float32Array(LIFT.trailMax), z: new Float32Array(LIFT.trailMax), s: new Float32Array(LIFT.trailMax), born: new Float32Array(LIFT.trailMax).fill(-99), seed: new Float32Array(LIFT.trailMax), kind: new Float32Array(LIFT.trailMax) };
  let ti = 0, sinceDrop = 0, wasMoving = false, wasRun = false, seq = 1, nTrail = 0;
  const drop = (x: number, y: number, z: number, s: number, spread: number) => {
    const k = ti++ % LIFT.trailMax;
    T.x[k] = x + (hash(seq, 1) - 0.5) * spread * s; T.y[k] = y + (hash(seq, 3) - 0.1) * 0.1 * s; T.z[k] = z + (hash(seq, 2) - 0.5) * spread * s;
    T.s[k] = s; T.born[k] = now; T.seed[k] = hash(seq, 4); T.kind[k] = KINDS[Math.floor(hash(seq, 5) * 12)]; seq++;
  };
  return {
    meshes: [S.mesh, D.mesh],
    begin(t, dt) { uTime.value = o.light ? 1.37 : t; now = t; frameDt = dt; nS = 0; nD = 0; nTrail = 0; },
    friend(id, x, y, z, s, strength, near) {
      if (strength <= 0.01) return;
      const c = near ? LIFT.near : LIFT.far;
      strokes(id, x, y, z, s, Math.max(1, Math.round(c.strokes * per)), 0.7 * strength);
      dabs(id, x, y, z, s * strength, Math.max(1, Math.round(c.dabs * per)));
    },
    hero(x, y, z, s, speed01, on, always = true) {
      if (!on) { wasMoving = false; wasRun = false; return; }
      if (!always) {
        // a walking hero: brush dust only while RUNNING (a few strokes under the feet, a short trail), brief marks on the start and on the stop
        if (speed01 > 0.05) {
          strokes(9002, x, y, z, s, Math.max(1, Math.round(3 * per)), 0.3 + 0.5 * speed01);
          dabs(9002, x, y, z, s, Math.round((3 + 4 * speed01) * per));
          if (!o.light) {
            sinceDrop += frameDt;
            if (speed01 > 0.3 && sinceDrop >= 0.06) { sinceDrop = 0; drop(x, y + 0.04 * s, z, s, 0.2); }
            if (!wasRun && speed01 > 0.3) for (let i = 0; i < 5; i++) drop(x, y + 0.02 * s, z, s, 0.4);
          }
          if (speed01 > 0.3) wasRun = true;
        } else {
          if (wasRun && !o.light) for (let i = 0; i < 8; i++) drop(x, y + 0.02 * s, z, s, 0.45);
          wasRun = false;
        }
        return;
      }
      strokes(9001, x, y, z, s, Math.round(LIFT.hero.strokes * per), 0.45 + 0.55 * speed01);
      dabs(9001, x, y, z, s, Math.round((LIFT.hero.dabs + LIFT.hero.dabsMoving * speed01) * per));
      if (!o.light) {
        sinceDrop += frameDt;
        if (speed01 > 0.12 && sinceDrop >= LIFT.trailEvery) { sinceDrop = 0; drop(x, y + 0.05 * s, z, s, 0.18); if (speed01 > 0.6) drop(x, y + 0.1 * s, z, s, 0.22); }
        if (wasMoving && speed01 < 0.1) for (let i = 0; i < LIFT.burst; i++) drop(x, y + 0.02 * s, z, s, 0.5);
        wasMoving = speed01 >= 0.1;
      }
    },
    end() {
      for (let k = 0; k < LIFT.trailMax && nD < LIFT.dabCap; k++) {
        const age = now - T.born[k];
        if (age < 0 || age > LIFT.trailLife) continue;
        put(D, nD++, T.x[k], T.y[k], T.z[k], T.s[k], T.seed[k], 0.4 + T.seed[k] * 0.6, 0.12 + 0.12 * T.seed[k], T.kind[k], T.born[k], 1);
        nTrail++;
      }
      S.mesh.count = nS; D.mesh.count = nD;
      for (const B of [S, D]) for (const n of ['aBase', 'aSeed', 'aLife']) (B.g.attributes[n] as THREE.InstancedBufferAttribute).needsUpdate = true;
    },
    counts: () => ({ strokes: nS, dabs: nD, trail: nTrail }),
    tris: () => (nS + nD) * 2,
    dispose() { for (const m of [S.mesh, D.mesh]) m.removeFromParent(); sGeo.dispose(); dGeo.dispose(); S.g.dispose(); D.g.dispose(); sMat.dispose(); dMat.dispose(); tex.dispose(); },
  };
}
