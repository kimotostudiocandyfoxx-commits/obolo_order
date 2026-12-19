import * as THREE from 'three';

/**
 * Mercury's movement effect (the planet config's world.wake = 'sea'; Jupiter keeps its brush trail): painted foam on the water behind
 * whoever moves. The player's jelly Bati leaves a V-wake (two foam arcs opening out behind it), soft ripple rings and, at speed, a few
 * bubble and droplet dabs; moving friends leave a lighter ring now and then. Everything fades and spreads with age, more and bigger at
 * speed. Pastel mint / cream paint, no glow. One instanced draw (a fixed pool of flat quads, one 2 x 2 painted atlas, per-instance
 * alpha), no per-frame allocations; depth-tested (islands and people hide it), drawn after the water. Reduced motion: a third as much.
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
  // 0: a foam arc (one side of the V): a tapered curved stroke built of overlapping dabs, cream core, mint edge
  cell(0, () => {
    for (let i = 0; i <= 26; i++) {
      const t = i / 26, x = 30 + t * 196, y = 150 - Math.sin(t * Math.PI * 0.9) * 50, w = 6 + 20 * Math.sin(Math.PI * Math.min(1, t * 1.2));
      dab(x, y, w * 1.25, w * 0.75, -0.4 + t * 0.6, '#c8f0e2', 0.55);
      dab(x, y - 2, w * 0.8, w * 0.45, -0.4 + t * 0.6, '#fffaf0', 0.8);
    }
  });
  // 1: a ripple ring of short broken strokes
  cell(1, () => {
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2, r = 92 + (i % 3) * 4;
      dab(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 16, 5, a + Math.PI / 2, i % 2 ? '#fffaf0' : '#d6f5ea', 0.85);
    }
  });
  // 2: bubbles (small rings with a white dot)
  cell(2, () => {
    const B: [number, number, number][] = [[90, 110, 26], [160, 90, 18], [140, 160, 14], [70, 170, 10], [190, 150, 9]];
    for (const [x, y, r] of B) {
      g.globalAlpha = 0.85;
      g.strokeStyle = '#f4fffb';
      g.lineWidth = Math.max(3, r * 0.22);
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.stroke();
      dab(x - r * 0.35, y - r * 0.35, r * 0.22, r * 0.16, -0.6, '#ffffff', 0.95);
    }
  });
  // 3: droplet dabs (a splash of small paint drops)
  cell(3, () => {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + (i % 3) * 0.2, r = 40 + (i % 4) * 18;
      dab(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 10 - (i % 3) * 2, 6, a, i % 2 ? '#ffffff' : '#c8f0e2', 0.9);
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export type SeaWake = {
  mesh: THREE.InstancedMesh;
  /** the player (position and velocity, world units / s) and the friends (positions; their motion is measured here) */
  update(dt: number, hero: { x: number; z: number; vx: number; vz: number }, friends: readonly { x: number; z: number; taken?: boolean }[]): void;
  dispose(): void;
};
type Keep = <T extends { dispose(): void }>(x: T) => T;

export function createSeaWake(keep: Keep, bend: <M extends THREE.Material>(m: M, key?: string) => M, maxSpeed: number): SeaWake {
  const calm = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const geo = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const aA = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  const aCell = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  geo.setAttribute('aA', aA);
  geo.setAttribute('aCell', aCell);
  const mat = keep(bend(new THREE.MeshBasicMaterial({ map: keep(atlas()), transparent: true, depthWrite: false }), 'seawake'));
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
        // the V: two foam arcs behind the Bati, opening outward, every ~0.08-0.14 s
        if ((tV -= dt * rate) <= 0) {
          tV = 0.14 - 0.06 * k;
          const bx = hero.x - ux * 0.9, bz = hero.z - uz * 0.9;
          for (const sgn of SIDES) {
            const side = yaw + Math.PI + sgn * 0.55;
            emit(bx + Math.sin(side) * 0.35, bz + Math.cos(side) * 0.35, yaw + (sgn < 0 ? 0 : Math.PI) + sgn * 0.5, 1.4 + 1.2 * k, 1.4, 1.0 + 0.6 * k, 0.95, 0, Math.sin(side) * 0.6 * (0.5 + k), Math.cos(side) * 0.6 * (0.5 + k));
          }
        }
        if ((tR -= dt * rate) <= 0) {
          tR = 0.45 - 0.2 * k;
          emit(hero.x - ux * 0.5, hero.z - uz * 0.5, rnd() * 6.28, 1.1, 2.4 + k, 1.3, 0.8, 1);
        }
        if (k > 0.55 && !calm && (tB -= dt) <= 0) {
          tB = 0.18;
          emit(hero.x - ux * 1.3 + (rnd() - 0.5) * 0.6, hero.z - uz * 1.3 + (rnd() - 0.5) * 0.6, rnd() * 6.28, 0.6 + 0.3 * rnd(), 0.5, 0.7, 0.85, rnd() < 0.5 ? 2 : 3);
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
          emit(f.x, f.z, rnd() * 6.28, 0.6, 1.8, 1.0, 0.4, 1);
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
