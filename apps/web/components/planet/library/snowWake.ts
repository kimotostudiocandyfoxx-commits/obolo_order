import * as THREE from 'three';
import type { SeaWake } from '@/components/planet/reef/seaWake';

/**
 * Pluto's movement effect (world.wake = 'snow'): soft snow puffs kicked up behind whoever moves, and small footprint-like dents that
 * fade. Flat white / pale lilac dabs on the ground (no glow), one instanced draw (a fixed pool of flat quads, one painted atlas,
 * per-instance alpha). Same shape as Mercury's sea wake (the host swaps one for the other). Reduced motion: a third as much.
 */
const N = 56;
type P = { x: number; z: number; rot: number; s: number; grow: number; life: number; age: number; a: number; cell: number; vx: number; vz: number };

function atlas(): THREE.CanvasTexture {
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S * 2;
  const g = c.getContext('2d')!;
  const cell = (k: number, f: () => void) => { g.save(); g.translate((k % 2) * S, Math.floor(k / 2) * S); f(); g.restore(); };
  const dab = (x: number, y: number, rx: number, ry: number, col: string, a: number) => {
    g.globalAlpha = a;
    g.fillStyle = col;
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
  };
  // 0: a puff (overlapping round dabs, white core over a lilac shade)
  cell(0, () => {
    const B: [number, number, number][] = [[128, 140, 52], [88, 150, 38], [170, 148, 40], [118, 108, 34], [150, 112, 30]];
    for (const [x, y, r] of B) dab(x, y + 6, r, r * 0.85, '#d9cdf0', 0.8);
    for (const [x, y, r] of B) dab(x - 3, y - 4, r * 0.85, r * 0.72, '#ffffff', 0.95);
  });
  // 1: a footprint-like dent (a sole and a heel)
  cell(1, () => {
    dab(128, 104, 34, 52, '#cfc2ea', 0.8);
    dab(128, 176, 24, 26, '#cfc2ea', 0.8);
    dab(126, 100, 28, 44, '#f2edfb', 0.9);
    dab(126, 172, 19, 20, '#f2edfb', 0.9);
  });
  // 2: small flakes thrown up
  cell(2, () => {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + (i % 3) * 0.3, r = 30 + (i % 5) * 16;
      dab(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 9 - (i % 3) * 2, 9 - (i % 3) * 2, '#ffffff', 0.95);
    }
  });
  // 3: a streak of snow dust
  cell(3, () => {
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      dab(30 + t * 196, 128 + Math.sin(t * 6) * 10, 14 + 18 * Math.sin(Math.PI * t), 8 + 10 * Math.sin(Math.PI * t), i % 2 ? '#ffffff' : '#e6ddf6', 0.6);
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

type Keep = <T extends { dispose(): void }>(x: T) => T;

export function createSnowWake(keep: Keep, bend: <M extends THREE.Material>(m: M, key?: string) => M, maxSpeed: number): SeaWake {
  const calm = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const geo = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const aA = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  const aCell = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  geo.setAttribute('aA', aA);
  geo.setAttribute('aCell', aCell);
  const mat = keep(bend(new THREE.MeshBasicMaterial({ map: keep(atlas()), transparent: true, depthWrite: false }), 'snowwake'));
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
  mat.customProgramCacheKey = () => k0() + 'snowwake';
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.count = 0;
  const pool: P[] = Array.from({ length: N }, () => ({ x: 0, z: 0, rot: 0, s: 1, grow: 1, life: 1, age: 1, a: 0, cell: 0, vx: 0, vz: 0 }));
  let next = 0, tP = 0, tF = 0, tS = 0, foot = 1, seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const emit = (x: number, z: number, rot: number, s: number, grow: number, life: number, a: number, cell: number, vx = 0, vz = 0) => {
    const p = pool[next];
    next = (next + 1) % N;
    p.x = x; p.z = z; p.rot = rot; p.s = s; p.grow = grow; p.life = life; p.age = 0; p.a = a; p.cell = cell; p.vx = vx; p.vz = vz;
  };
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
        if ((tP -= dt * rate) <= 0) {
          tP = 0.2 - 0.09 * k;
          emit(hero.x - ux * 0.9 + (rnd() - 0.5) * 0.5, hero.z - uz * 0.9 + (rnd() - 0.5) * 0.5, rnd() * 6.28, 1.0 + 0.7 * k, 1.1, 0.9 + 0.4 * k, 0.85, 0, -ux * 0.4, -uz * 0.4);
        }
        if ((tF -= dt * rate) <= 0) {
          tF = 0.3 - 0.1 * k;
          foot = -foot;
          emit(hero.x - ux * 0.5 + Math.cos(yaw) * 0.32 * foot, hero.z - uz * 0.5 - Math.sin(yaw) * 0.32 * foot, yaw, 0.8, 0.15, 1.6, 0.8, 1);
        }
        if (k > 0.5 && !calm && (tS -= dt) <= 0) {
          tS = 0.16;
          emit(hero.x - ux * 1.2 + (rnd() - 0.5) * 0.7, hero.z - uz * 1.2 + (rnd() - 0.5) * 0.7, rnd() * 6.28, 0.7, 0.7, 0.8, 0.9, rnd() < 0.5 ? 2 : 3, -ux * 0.8, -uz * 0.8);
        }
      }
      const nf = Math.min(FMAX, friends.length);
      for (let i = 0; i < nf; i++) {
        const f = friends[i];
        if (!fInit) (fx[i] = f.x), (fz[i] = f.z);
        const d = Math.hypot(f.x - fx[i], f.z - fz[i]);
        fx[i] = f.x;
        fz[i] = f.z;
        if (f.taken || dt <= 0) continue;
        if (d / dt > 0.6 && (ft[i] -= dt * rate) <= 0) {
          ft[i] = 0.9 + (i % 5) * 0.1;
          emit(f.x, f.z, rnd() * 6.28, 0.55, 0.9, 0.9, 0.4, 0);
        }
      }
      fInit = true;
      let n = 0;
      for (let i = 0; i < N; i++) {
        const p = pool[i];
        if (p.age >= p.life) continue;
        p.age += dt;
        if (p.age >= p.life) continue;
        const t = p.age / p.life;
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.vx *= 0.95;
        p.vz *= 0.95;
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
