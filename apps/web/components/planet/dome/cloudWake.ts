import * as THREE from 'three';

/**
 * Venus's movement effect (the planet config's world.wake = 'cloud'; the same pool and draw as Mercury's foam wake): cream cloud puffs
 * left on the terrace behind whoever moves. The player's cloud Bati drops soft puffs that swell and fade, a thin wisp streak now and
 * then, and at speed a few tiny flat white brush sparkles; moving friends leave a lighter puff now and then. Matte apricot / cream paint,
 * no glow. One instanced draw (a fixed pool of flat quads, one 2 x 2 painted atlas, per-instance alpha), no per-frame allocations;
 * depth-tested (the cottages and people hide it). Reduced motion: a third as much.
 */
const N = 72;
const SIDES = [-1, 1] as const;
type P = { x: number; z: number; rot: number; s: number; grow: number; life: number; age: number; a: number; cell: number; vx: number; vz: number };

function atlas(): THREE.CanvasTexture {
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S * 2;
  const g = c.getContext('2d')!;
  const cell = (k: number, f: () => void) => { g.save(); g.translate((k % 2) * S, Math.floor(k / 2) * S); f(); g.restore(); };
  const dab = (x: number, y: number, rx: number, ry: number, rot: number, col: string, a: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.globalAlpha = a;
    g.fillStyle = col;
    g.beginPath();
    g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  // 0: a cloud puff: a cluster of overlapping round dabs, apricot underside, cream crown
  cell(0, () => {
    for (const [x, y, r] of [[128, 150, 56], [88, 158, 40], [170, 158, 42], [112, 118, 38], [150, 120, 34]] as [number, number, number][]) {
      dab(x, y + 6, r, r * 0.8, 0, '#f6cdb4', 0.7);
      dab(x, y - 4, r * 0.86, r * 0.66, 0, '#fff6ec', 0.95);
    }
  });
  // 1: a soft ring puff (a flat swirl of broken dabs round a gap)
  cell(1, () => {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, r = 84 + (i % 3) * 5;
      dab(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 24, 15, a + Math.PI / 2, i % 2 ? '#fff6ec' : '#f9dcc8', 0.8);
    }
  });
  // 2: a wisp streak: a tapered curved stroke of dabs
  cell(2, () => {
    for (let i = 0; i <= 22; i++) {
      const t = i / 22, x = 24 + t * 208, y = 140 - Math.sin(t * Math.PI * 0.9) * 40, w = 5 + 18 * Math.sin(Math.PI * Math.min(1, t * 1.15));
      dab(x, y, w * 1.3, w * 0.7, -0.35 + t * 0.55, '#f9dcc8', 0.6);
      dab(x, y - 2, w * 0.85, w * 0.42, -0.35 + t * 0.55, '#fffaf2', 0.85);
    }
  });
  // 3: tiny flat white brush sparkles (four-point stars, no glow)
  cell(3, () => {
    for (const [x, y, r] of [[90, 100, 24], [170, 80, 16], [150, 170, 20], [70, 170, 11], [196, 140, 11]] as [number, number, number][]) {
      g.globalAlpha = 0.95;
      g.fillStyle = '#ffffff';
      g.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2, rr = k % 2 ? r * 0.22 : r;
        g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      g.closePath();
      g.fill();
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export type CloudWake = {
  mesh: THREE.InstancedMesh;
  /** the player (position and velocity, world units / s) and the friends (positions; their motion is measured here) */
  update(dt: number, hero: { x: number; z: number; vx: number; vz: number }, friends: readonly { x: number; z: number; taken?: boolean }[]): void;
  dispose(): void;
};
type Keep = <T extends { dispose(): void }>(x: T) => T;

export function createCloudWake(keep: Keep, bend: <M extends THREE.Material>(m: M, key?: string) => M, maxSpeed: number): CloudWake {
  const calm = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const geo = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const aA = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  const aCell = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  geo.setAttribute('aA', aA);
  geo.setAttribute('aCell', aCell);
  const mat = keep(bend(new THREE.MeshBasicMaterial({ map: keep(atlas()), transparent: true, depthWrite: false }), 'cloudwake'));
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    sh.vertexShader = 'attribute float aA;\nattribute float aCell;\nvarying float vA;\n' + sh.vertexShader.replace(
      '#include <uv_vertex>',
      '#include <uv_vertex>\nvA = aA;\n#ifdef USE_MAP\nvMapUv = (uv + vec2(mod(aCell, 2.0), 1.0 - floor(aCell / 2.0))) * 0.5;\n#endif',
    );
    sh.fragmentShader = 'varying float vA;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vA;');
    prev?.call(mat, sh, r);
  };
  const k0 = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => k0() + 'wake';
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.count = 0;
  const pool: P[] = Array.from({ length: N }, () => ({ x: 0, z: 0, rot: 0, s: 1, grow: 1, life: 1, age: 1, a: 0, cell: 0, vx: 0, vz: 0 }));
  let next = 0, tV = 0, tR = 0, tB = 0, seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const emit = (x: number, z: number, rot: number, s: number, grow: number, life: number, a: number, cell: number, vx = 0, vz = 0) => {
    const p = pool[next];
    next = (next + 1) % N;
    p.x = x; p.z = z; p.rot = rot; p.s = s; p.grow = grow; p.life = life; p.age = 0; p.a = a; p.cell = cell; p.vx = vx; p.vz = vz;
  };
  // friends' last positions and ring timers (no allocation per frame)
  const FMAX = 64;
  const fx = new Float32Array(FMAX), fz = new Float32Array(FMAX), ft = new Float32Array(FMAX);
  let fInit = false;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), sc = new THREE.Vector3();
  const rate = calm ? 0.33 : 1;
  return {
    mesh,
    update(dt, hero, friends) {
      const sp = Math.hypot(hero.vx, hero.vz), k = Math.min(1, sp / Math.max(0.1, maxSpeed));
      if (sp > 0.25) {
        const ux = hero.vx / sp, uz = hero.vz / sp, yaw = Math.atan2(ux, uz);
        // soft puffs dropped behind the Bati, swelling as they fade, every ~0.1-0.16 s
        if ((tV -= dt * rate) <= 0) {
          tV = 0.16 - 0.06 * k;
          const bx = hero.x - ux * 0.9, bz = hero.z - uz * 0.9;
          for (const sgn of SIDES) {
            const side = yaw + Math.PI + sgn * 0.5;
            emit(bx + Math.sin(side) * 0.3, bz + Math.cos(side) * 0.3, rnd() * 6.28, 0.9 + 0.5 * k, 1.1, 1.1 + 0.5 * k, 0.9, 0, Math.sin(side) * 0.3, Math.cos(side) * 0.3);
          }
        }
        // a wisp streak now and then, lying along the way it came
        if ((tR -= dt * rate) <= 0) {
          tR = 0.5 - 0.2 * k;
          emit(hero.x - ux * 1.1, hero.z - uz * 1.1, yaw + Math.PI * 0.5, 1.5 + k, 0.8, 1.2, 0.7, 2);
        }
        if (k > 0.55 && !calm && (tB -= dt) <= 0) {
          tB = 0.18;
          emit(hero.x - ux * 1.3 + (rnd() - 0.5) * 0.6, hero.z - uz * 1.3 + (rnd() - 0.5) * 0.6, rnd() * 6.28, 0.35 + 0.2 * rnd(), 0.4, 0.6, 0.9, 3);
        }
      }
      // friends: a light ring when they move (a fifth as often as the player)
      const nf = Math.min(FMAX, friends.length);
      for (let i = 0; i < nf; i++) {
        const f = friends[i];
        if (!fInit) (fx[i] = f.x), (fz[i] = f.z);
        const d = Math.hypot(f.x - fx[i], f.z - fz[i]);
        fx[i] = f.x;
        fz[i] = f.z;
        if (f.taken || dt <= 0) continue;
        const v = d / dt;
        if (v > 0.6 && (ft[i] -= dt * rate) <= 0) {
          ft[i] = 0.9 + (i % 5) * 0.1;
          emit(f.x, f.z, rnd() * 6.28, 0.55, 1.2, 1.0, 0.4, 0);
        }
      }
      fInit = true;
      // age, move, write (the live ones only)
      let n = 0;
      for (let i = 0; i < N; i++) {
        const p = pool[i];
        if (p.age >= p.life) continue;
        p.age += dt;
        if (p.age >= p.life) continue;
        const t = p.age / p.life;
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.vx *= 0.96;
        p.vz *= 0.96;
        const s = p.s * (1 + p.grow * t);
        pos.set(p.x, 0.05, p.z);
        q.setFromAxisAngle(up, p.rot);
        mesh.setMatrixAt(n, m4.compose(pos, q, sc.set(s, 1, s)));
        aA.setX(n, p.a * (1 - t) * (1 - t) * Math.min(1, p.age * 8));
        aCell.setX(n, p.cell);
        n++;
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      aA.needsUpdate = true;
      aCell.needsUpdate = true;
    },
    dispose() {},
  };
}
