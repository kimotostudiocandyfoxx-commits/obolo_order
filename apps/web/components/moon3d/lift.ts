import * as THREE from 'three';

/**
 * "Lifted from below": the floating friends and the gliding hero show that they hover with flat white / silver BRUSH STROKES rising under the feet and tiny brush
 * DABS (small flat diamonds, dots and crosses) that drift up and fade with a little twinkle. No glow, no bloom, no blur: the sparkle is many small flat marks of
 * different sizes and timings, each with a thin darker silver-lavender rim so it still reads on the pale quilt floor.
 *
 * ONE small shared atlas (256 x 128: a dry-brush stroke on the left, four dab shapes on the right), TWO instanced meshes for everyone (strokes, dabs), no per-friend
 * materials, the animation in the vertex shader (the CPU writes only each emitter's position / scale / strength per frame into typed arrays, nothing is allocated).
 * Counts are capped: STROKE_CAP strokes and DAB_CAP dabs in all, a near friend gets 6 strokes + 10 dabs, a far one 3 + 4 (none beyond the draw radius: the plaza
 * only calls for friends that are drawn); light mode halves them and freezes the clock (static marks). 2 draw calls, (STROKE_CAP + DAB_CAP) * 2 triangles at most.
 * The hero adds: strokes that grow with speed, ambient dabs, a TRAIL of dabs left on the path (fade over trailLife) and a settle burst when it stops.
 */
export const LIFT = { strokeCap: 64, dabCap: 168, near: { strokes: 6, dabs: 10 }, far: { strokes: 3, dabs: 4 }, hero: { strokes: 6, dabs: 8, dabsMoving: 6 }, trailMax: 48, burst: 14, trailLife: 0.8, trailEvery: 0.045 } as const;

/** dab shape by chance: sparkle 3, dot 3, diamond 3, cross 1 of 10 */
const KINDS = [0, 0, 0, 1, 1, 1, 2, 2, 2, 3];
const hash = (a: number, b: number) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

function paintAtlas(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 128;
  const g = cv.getContext('2d')!;
  let seed = 7;
  const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // left: a dry-brush stroke, bottom at the canvas bottom. A darker silver-lavender underlay (the rim that keeps it visible on the pale floor), then bristle streaks
  const W = 128, H = 128;
  g.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const x = W / 2 + (r() - 0.5) * 96, len = H * (0.55 + r() * 0.42);
    g.strokeStyle = `rgba(128,120,182,${0.16 + r() * 0.12})`;
    g.lineWidth = 3 + r() * 2;
    g.beginPath(); g.moveTo(W / 2 + (x - W / 2) * 0.55, H - 2); g.lineTo(x, H - len); g.stroke();
  }
  for (let i = 0; i < 40; i++) {
    const x = W / 2 + (r() - 0.5) * 92, len = H * (0.5 + r() * 0.5);
    const grad = g.createLinearGradient(0, H, 0, H - len);
    const c = r() < 0.3 ? '226,230,248' : '255,255,255';
    grad.addColorStop(0, `rgba(${c},0)`);
    grad.addColorStop(0.18, `rgba(${c},${0.8 + r() * 0.2})`);
    grad.addColorStop(0.8, `rgba(${c},${0.65 + r() * 0.3})`);
    grad.addColorStop(1, `rgba(${c},0)`);
    g.strokeStyle = grad;
    g.lineWidth = 2 + r() * 3.4;
    g.beginPath(); g.moveTo(W / 2 + (x - W / 2) * 0.55, H - 2); g.quadraticCurveTo((x + W / 2) / 2 + (r() - 0.5) * 6, H - len * 0.5, x + (r() - 0.5) * 5, H - len); g.stroke();
  }
  // right: four dabs in 64 px cells: 0 tall four-point sparkle, 1 round dot, 2 small diamond, 3 cross
  const shape = (k: number, cx: number, cy: number, R: number, fill: string) => {
    g.beginPath();
    if (k === 0) { g.moveTo(cx, cy - R); g.lineTo(cx + R * 0.22, cy - R * 0.22); g.lineTo(cx + R * 0.6, cy); g.lineTo(cx + R * 0.22, cy + R * 0.22); g.lineTo(cx, cy + R); g.lineTo(cx - R * 0.22, cy + R * 0.22); g.lineTo(cx - R * 0.6, cy); g.lineTo(cx - R * 0.22, cy - R * 0.22); g.closePath(); }
    else if (k === 1) g.arc(cx, cy, R * 0.5, 0, Math.PI * 2);
    else if (k === 2) { g.moveTo(cx, cy - R * 0.75); g.lineTo(cx + R * 0.5, cy); g.lineTo(cx, cy + R * 0.75); g.lineTo(cx - R * 0.5, cy); g.closePath(); }
    else { const a = R * 0.14; g.moveTo(cx - a, cy - R); g.lineTo(cx + a, cy - R); g.lineTo(cx + a, cy - a); g.lineTo(cx + R, cy - a); g.lineTo(cx + R, cy + a); g.lineTo(cx + a, cy + a); g.lineTo(cx + a, cy + R); g.lineTo(cx - a, cy + R); g.lineTo(cx - a, cy + a); g.lineTo(cx - R, cy + a); g.lineTo(cx - R, cy - a); g.lineTo(cx - a, cy - a); g.closePath(); }
    g.lineJoin = 'round'; g.strokeStyle = 'rgba(112,104,165,0.6)'; g.lineWidth = 5; g.stroke();
    g.fillStyle = fill; g.fill();
  };
  for (let k = 0; k < 4; k++) shape(k, 128 + (k % 2) * 64 + 32, Math.floor(k / 2) * 64 + 32, 24, k === 2 ? 'rgba(222,226,246,1)' : 'rgba(255,255,255,1)');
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
  float h = (0.26 + 0.2 * fract(aSeed.x * 7.3)) * s * (0.55 + 0.7 * aSeed.w);
  float w = 0.2 * s;
  float a = aSeed.z;
  vec2 p = vec2(position.x * w, position.y * h);
  p = vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a));
  float lat = (fract(aSeed.x * 13.7) - 0.5) * 0.3 * s;
  vec3 base = aBase.xyz + right * lat + vec3(0.0, -0.1 * s + cyc * 0.05 * s, 0.0);
  vec3 wp = base + right * p.x + vec3(0.0, p.y, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  vUv = vec2(0.5 * (position.x + 0.5), position.y);
  vA = k * aSeed.w * step(0.0001, s) * 0.95;
}
`;
const DAB_VERT = VERT_COMMON + `
void main() {
  float s = aBase.w;
  vec3 wp;
  float alpha, size, tw;
  if (aLife.y < 0.5) {
    // ambient: circles up from under the boots round the figure, twinkling by scale (aSeed: phase, speed, size, kind)
    float cyc = fract(uTime * aSeed.y + aSeed.x);
    float ang = aSeed.x * 6.2832 + cyc * 1.4;
    float rad = (0.1 + 0.16 * fract(aSeed.x * 3.7)) * s;
    tw = 0.65 + 0.35 * sin(uTime * 7.0 * uStatic + aSeed.x * 40.0);
    wp = aBase.xyz + vec3(cos(ang) * rad, -0.08 * s + cyc * 0.75 * s, sin(ang) * rad);
    alpha = sin(3.14159 * cyc) * (0.7 + 0.3 * tw);
    size = aSeed.z * s * tw;
  } else {
    // one-shot (the hero's trail and settle burst): born at aLife.x where it was dropped, rises a little, fades over 0.8 s
    float age = uTime - aLife.x;
    float k = clamp(age / 0.8, 0.0, 1.0);
    tw = 0.7 + 0.3 * sin(uTime * 9.0 * uStatic + aSeed.x * 40.0);
    wp = aBase.xyz + vec3((fract(aSeed.x * 5.1) - 0.5) * 0.05 * s * k, k * 0.14 * s * (0.5 + aSeed.y), (fract(aSeed.x * 9.3) - 0.5) * 0.05 * s * k);
    alpha = (1.0 - k) * (1.0 - k) * step(0.0, age);
    size = aSeed.z * s * tw * (1.0 - 0.4 * k);
  }
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  mv.xy += position.xy * size;
  gl_Position = projectionMatrix * mv;
  float kind = floor(aSeed.w + 0.5);
  float col = mod(kind, 2.0), row = floor(kind / 2.0);
  vUv = vec2(0.5 + 0.25 * col + 0.25 * (position.x + 0.5), 1.0 - 0.5 * (row + 1.0) + 0.5 * (position.y + 0.5));
  vA = alpha * step(0.0001, s);
}
`;
const FRAG = `
uniform sampler2D uMap;
varying vec2 vUv;
varying float vA;
void main() {
  vec4 t = texture2D(uMap, vUv);
  float a = t.a * vA;
  if (a < 0.01) discard;
  gl_FragColor = vec4(t.rgb, a);
}
`;

export type Lift = {
  meshes: THREE.Mesh[];
  /** start a frame: the clock (s) and the frame time */
  begin: (t: number, dt: number) => void;
  /** a floating friend: boots' baseline (world, bend included), figure scale s, strength 0..1 (rising in / fading), near = one of the nearest few */
  friend: (id: number, x: number, y: number, z: number, s: number, strength: number, near: boolean) => void;
  /** the gliding hero: same, plus its speed 0..1 (strokes grow, a trail is left); on = false while it is hidden / lying */
  hero: (x: number, y: number, z: number, s: number, speed01: number, on: boolean) => void;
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
  const mk = (vs: string) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: FRAG, uniforms: { uMap: { value: tex }, uTime, uStatic }, transparent: true, depthWrite: false, depthTest: true });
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
      put(D, nD++, x, y, z, s, hash(id, i + 71), 0.16 + 0.2 * hash(id, i + 91), 0.09 + 0.09 * hash(id, i + 111), KINDS[Math.floor(hash(id, i + 131) * 10)]);
    }
  };
  // the hero's trail: a ring of dropped dabs (world positions), written to the instances each frame while they live
  const T = { x: new Float32Array(LIFT.trailMax), y: new Float32Array(LIFT.trailMax), z: new Float32Array(LIFT.trailMax), s: new Float32Array(LIFT.trailMax), born: new Float32Array(LIFT.trailMax).fill(-99), seed: new Float32Array(LIFT.trailMax), kind: new Float32Array(LIFT.trailMax) };
  let ti = 0, sinceDrop = 0, wasMoving = false, seq = 1, nTrail = 0;
  const drop = (x: number, y: number, z: number, s: number, spread: number) => {
    const k = ti++ % LIFT.trailMax;
    T.x[k] = x + (hash(seq, 1) - 0.5) * spread * s; T.y[k] = y + (hash(seq, 3) - 0.1) * 0.1 * s; T.z[k] = z + (hash(seq, 2) - 0.5) * spread * s;
    T.s[k] = s; T.born[k] = now; T.seed[k] = hash(seq, 4); T.kind[k] = KINDS[Math.floor(hash(seq, 5) * 10)]; seq++;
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
    hero(x, y, z, s, speed01, on) {
      if (!on) { wasMoving = false; return; }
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
        put(D, nD++, T.x[k], T.y[k], T.z[k], T.s[k], T.seed[k], 0.4 + T.seed[k] * 0.6, 0.09 + 0.09 * T.seed[k], T.kind[k], T.born[k], 1);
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
