import * as THREE from 'three';
import { rng } from '@/lib/meadow/world';
import { bend, bendY, canvasTex, fadeable } from './look';
import { makeKuwahara } from '@/lib/trip3d/paint';

/**
 * Lab A/B extras for the meadow (all OFF by default; client 2026-12-17: polish by subtraction, measure every addition on the iPad):
 *  ?brush=1        cheap 2D brush effects (one instanced draw of brush dabs: tap ripple, dash trail, ink splash on keep) + a paper grain (CSS)
 *  ?paint=tex      painterly feel through textures / material tweaks only (brushy ground, clumpy crowns, brushed cliff bands); no post pass
 *  ?outline=1      soft brown inverted-hull ink on trees, bushes, My Tree and the hero
 *  ?post=kuwahara  the old heavy painterly screen filter (to measure its cost)
 */
const Q = () => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams());
/** the default meadow look (client R112): ink outline + brush effects + brushy textures, no grain, no post pass; ?look=base = the R111 baseline */
export const LOOK_BRUSH = Q().get('look') !== 'base';
export const FLAGS = {
  brush: Q().get('brush') === '1' || LOOK_BRUSH,
  paint: Q().get('paint') === 'tex' || LOOK_BRUSH,
  outline: Q().get('outline') === '1' || LOOK_BRUSH,
  kuwahara: Q().get('post') === 'kuwahara',
};

// ---------------------------------------------------------------------------------------------------------------------------------
// brush dabs: one instanced mesh of camera-facing or ground-flat dabs, a fixed pool (64), CPU-updated (no texture uploads)
// ---------------------------------------------------------------------------------------------------------------------------------
export function brushDabTex() {
  return canvasTex(128, 128, (g) => {
    const r = rng(9);
    g.translate(64, 64);
    // a dry-brush dab: overlapping soft bristle strokes, ragged edge
    for (let i = 0; i < 26; i++) {
      const a = (r() - 0.5) * 0.5, w = 30 + r() * 22, y = (r() - 0.5) * 34;
      g.save();
      g.rotate(a);
      g.globalAlpha = 0.35 + r() * 0.45;
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse((r() - 0.5) * 10, y, w, 3 + r() * 5, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  });
}
type Dab = { x: number; y: number; z: number; vx: number; vy: number; vz: number; s: number; rot: number; life: number; age: number; flat: boolean; col: THREE.Color; g: number };
export function createBrushFx(scene: THREE.Scene, keep: <T extends { dispose(): void }>(x: T) => T) {
  const N = 64;
  const mat = keep(bend(new THREE.MeshBasicMaterial({ map: keep(brushDabTex()), transparent: true, depthWrite: false, opacity: 0.85 }), 'dab'));
  const mesh = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1)), mat, N);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.count = 0;
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
  scene.add(mesh);
  const dabs: Dab[] = [];
  const r = rng(5);
  const spawn = (d: Partial<Dab> & { x: number; z: number }) => {
    if (dabs.length >= N) dabs.shift();
    dabs.push({ y: 0.08, vx: 0, vy: 0, vz: 0, s: 0.8, rot: r() * 6.28, life: 0.6, age: 0, flat: true, col: new THREE.Color('#ffffff'), g: 4, ...d });
  };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  let trailT = 0;
  return {
    mesh,
    /** a tap: a ring of light dabs opening out at the fliers' height (y), not on the grass */
    ripple(x: number, z: number, y = 0.08) {
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2;
        spawn({ x, y, z, vx: Math.cos(a) * 2.2, vz: Math.sin(a) * 2.2, s: 0.55, life: 0.55, g: 0, col: new THREE.Color('#fffbe8') });
      }
    },
    /** keeping a work in Bluena: an ink splash of pastel dabs bursting up */
    splash(x: number, y: number, z: number) {
      const cols = ['#f7a9c0', '#c9b6f2', '#fff1c2', '#a9d8f0'];
      for (let k = 0; k < 14; k++) {
        const a = r() * Math.PI * 2, v = 1.5 + r() * 2.5;
        spawn({ x, y, z, vx: Math.cos(a) * v, vy: 1 + r() * 2.5, vz: Math.sin(a) * v, s: 0.5 + r() * 0.5, life: 0.7 + r() * 0.3, flat: false, col: new THREE.Color(cols[k % 4]) });
      }
    },
    /** trail: where the Bati is now (its body height, already behind it along the motion), camera-facing dabs that sink only a little */
    update(dt: number, cam: THREE.Camera, trail: { x: number; y: number; z: number } | null) {
      if (trail && (trailT -= dt) <= 0) {
        trailT = 0.04;
        spawn({ x: trail.x + (r() - 0.5) * 0.5, y: trail.y + (r() - 0.5) * 0.35, z: trail.z + (r() - 0.5) * 0.5, s: 0.6 + r() * 0.35, life: 0.45, flat: false, g: 0.4, col: new THREE.Color('#fde3ee') });
      }
      for (let i = dabs.length - 1; i >= 0; i--) {
        const d = dabs[i];
        d.age += dt;
        if (d.age >= d.life) dabs.splice(i, 1);
      }
      let n = 0;
      for (const d of dabs) {
        const k = d.age / d.life;
        d.x += d.vx * dt;
        d.z += d.vz * dt;
        d.y += d.vy * dt;
        d.vy -= d.g * dt;
        d.vx *= 0.94;
        d.vz *= 0.94;
        const s = d.s * (0.6 + k * 0.8) * (1 - k * k);
        p.set(d.x, Math.max(0.06, d.y), d.z);
        if (d.flat) q.setFromEuler(e.set(-Math.PI / 2, 0, d.rot));
        else q.copy(cam.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), d.rot));
        mesh.setMatrixAt(n, m.compose(p, q, sc.set(s * 1.6, s, 1)));
        mesh.setColorAt(n, d.col);
        n++;
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
void bendY;

/** a tiny paper-grain tile as a data URL (CSS overlay, multiplied) */
export function paperGrainUrl() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = rng(77);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 2600; i++) {
    const v = 200 + Math.floor(r() * 55);
    g.fillStyle = `rgb(${v},${v - 4},${v - 12})`;
    g.fillRect(r() * 128, r() * 128, 1 + r() * 1.5, 1);
  }
  for (let i = 0; i < 40; i++) {
    g.strokeStyle = 'rgba(170,150,120,0.18)';
    g.beginPath();
    const x = r() * 128, y = r() * 128;
    g.moveTo(x, y);
    g.lineTo(x + (r() - 0.5) * 30, y + (r() - 0.5) * 6);
    g.stroke();
  }
  return c.toDataURL('image/png');
}

// ---------------------------------------------------------------------------------------------------------------------------------
// ?paint=tex: texture / material-only painterly tweaks
// ---------------------------------------------------------------------------------------------------------------------------------
/** brushy grass pattern (near white, multiplied by the patch colour): long soft strokes in close greens instead of the triangles */
export function brushGrassTex() {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 256);
    const r = rng(12);
    for (let i = 0; i < 140; i++) {
      const x = r() * 256, y = r() * 256, l = 10 + r() * 22, a = -0.4 + (r() - 0.5) * 0.6, w = 2 + r() * 3;
      const k = r();
      const col = k < 0.45 ? 'rgba(244,255,170,0.5)' : k < 0.8 ? 'rgba(196,230,176,0.42)' : 'rgba(180,222,200,0.36)';
      for (const ox of [-256, 0, 256])
        for (const oy of [-256, 0, 256]) {
          g.save();
          g.translate(x + ox, y + oy);
          g.rotate(a);
          g.strokeStyle = col;
          g.lineWidth = w;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(-l / 2, 0);
          g.quadraticCurveTo(0, -w * 1.5, l / 2, 0);
          g.stroke();
          g.restore();
        }
    }
  }, true, true);
}
/** brushed horizontal bands on the cliff (world height + angle noise), in the fragment only */
export function brushCliff(m: THREE.Material) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, rr) => {
    prev?.call(m, sh, rr);
    sh.vertexShader = 'varying vec3 vCl;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCl = position;');
    sh.fragmentShader = 'varying vec3 vCl;\n' + sh.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  { float a = atan(vCl.z, vCl.x);
    float s = sin(vCl.y * 7.0 + sin(a * 23.0) * 1.3 + sin(a * 61.0) * 0.4);
    float s2 = sin(a * 140.0 + vCl.y * 2.0);
    diffuseColor.rgb *= 1.0 + 0.07 * s + 0.035 * s2; }`,
    );
  };
  const k0 = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => k0() + 'brushcl';
}

// ---------------------------------------------------------------------------------------------------------------------------------
// ?outline=1: inverted hulls sharing the instanced meshes' geometry and instance matrices
// ---------------------------------------------------------------------------------------------------------------------------------
/** ?ink=shodo: the calligraphy-brush ink (width swells and tapers along the silhouette, a few dry-brush breaks where it is thin). Same draws and
 *  triangles as the default even outline, ~+10 % frame time in software rendering, so it stays opt-in until measured on the iPad */
export const INK_SHODO = Q().get('ink') === 'shodo';
export function hullMaterial(width: number, key: string) {
  const m = bend(new THREE.MeshBasicMaterial({ color: new THREE.Color(INK_SHODO ? '#3f2a1c' : '#5a3e2b'), side: THREE.BackSide }), 'hull' + key + (INK_SHODO ? 's' : ''));
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, rr) => {
    if (INK_SHODO) {
      // a slow band pattern over the surface = long strokes: thick in the belly, tapering to thin tips, a few long tails
      sh.vertexShader = 'varying float vSw;\nvarying vec3 vInkP;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  float band = 0.5 + 0.5 * sin(dot(position, vec3(3.1, 7.3, 2.3)) * 1.7 + 2.0 * sin(position.y * 5.0 + position.x * 2.0));
  float sw = pow(band, 1.8);
  vSw = sw;
  vInkP = position;
  transformed += normalize(normal) * ${width.toFixed(4)} * (0.25 + 1.6 * sw);`,
      );
      sh.fragmentShader = 'varying float vSw;\nvarying vec3 vInkP;\n' + sh.fragmentShader.replace(
        'void main() {',
        `void main() {
  // dry brush: thin parts break into a few streaks (restrained: only where the stroke is thin)
  float streak = sin(vInkP.y * 70.0 + sin(vInkP.x * 11.0) * 4.0) * sin(vInkP.x * 47.0 + vInkP.z * 39.0);
  if (vSw < 0.22 && streak > 0.55) discard;`,
      );
    } else {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += normalize(normal) * ${width.toFixed(4)} * (0.85 + 0.15 * sin(position.x * 11.0 + position.y * 5.0) * sin(position.z * 9.0 - position.y * 7.0));`);
    }
    prev?.call(m, sh, rr);
  };
  return m;
}
/** a hull twin of an instanced mesh: same geometry, same instance matrices (the attribute object is shared), its count follows */
export function hullOf(im: THREE.InstancedMesh, width: number, key: string, keep: <T extends { dispose(): void }>(x: T) => T) {
  // the hull dissolves with its source: per-instance aFade when the geometry has one, else a uniform the caller copies (userData.fade)
  const inst = !!im.geometry.attributes.aFade;
  const h = new THREE.InstancedMesh(im.geometry, keep(fadeable(hullMaterial(width, key), inst, 'hull' + key)), im.instanceMatrix.count);
  h.instanceMatrix = im.instanceMatrix;
  h.frustumCulled = false;
  h.count = im.count;
  return h;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// ?post=kuwahara: the old painterly screen pass (render target + full-screen quad)
// ---------------------------------------------------------------------------------------------------------------------------------
export function createKuwaharaPass(renderer: THREE.WebGLRenderer) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: true });
  const mat = makeKuwahara();
  // the scene is drawn into the target already encoded for the screen (as in the old trip), so no second colour-space step here
  mat.uniforms.uPaper.value = 1;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const qs = new THREE.Scene();
  qs.add(quad);
  const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new THREE.Vector2();
  return {
    render(scene: THREE.Scene, cam: THREE.Camera) {
      renderer.getDrawingBufferSize(size);
      if (rt.width !== size.x || rt.height !== size.y) rt.setSize(size.x, size.y);
      mat.uniforms.tx.value = rt.texture;
      mat.uniforms.px.value.set(1 / size.x, 1 / size.y);
      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
      renderer.setRenderTarget(null);
      renderer.render(qs, qc);
    },
    dispose() {
      rt.dispose();
      mat.dispose();
      quad.geometry.dispose();
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// ?tex=a|b|c|d|e: hand-painted texture sets (generated tiles, public/lab/trip-jupiter/meadow-tex/<set>-<ground|leaf|bark|cliff>.webp).
// Each tile is used as colour-preserving DETAIL: multiplied in and divided by its own mean colour, so our palette (vertex / crown
// colours) stays and only the painted strokes come through. Ground by its uv; crowns, bushes, trunks and the cliff (no uv) by a cheap
// 3-axis (triplanar) object-space lookup. Loaded once, mipmapped, no per-frame cost, no screen overlay.
// ---------------------------------------------------------------------------------------------------------------------------------
export const TEX_SET = (() => { const t = Q().get('tex'); return t && /^[a-e]$/.test(t) ? t : null; })();
export type PaintTex = { tex: THREE.Texture; inv: THREE.Vector3 };
export function loadPaintTex(set: string, part: 'ground' | 'leaf' | 'bark' | 'cliff'): Promise<PaintTex | null> {
  return new Promise((ok) => {
    new THREE.TextureLoader().load(
      `/lab/trip-jupiter/meadow-tex/${set}-${part}.webp`,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping; // made seamless offline (half-offset cross-blend, scripts in the playbook §25)
        tex.anisotropy = 4;
        // its mean colour (linear), measured once on a tiny canvas
        const c = document.createElement('canvas');
        c.width = c.height = 16;
        const g = c.getContext('2d')!;
        g.drawImage(tex.image as CanvasImageSource, 0, 0, 16, 16);
        const d = g.getImageData(0, 0, 16, 16).data;
        const m = [0, 0, 0];
        for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) m[k] += new THREE.Color().setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace).toArray()[k];
        const n = d.length / 4;
        ok({ tex, inv: new THREE.Vector3(n / Math.max(1e-3, m[0]), n / Math.max(1e-3, m[1]), n / Math.max(1e-3, m[2])) });
      },
      undefined,
      () => ok(null),
    );
  });
}
/** multiply a painted tile into a material as colour-preserving detail, triplanar in object space (scale = tiles per object unit) */
export function paintDetail(m: THREE.Material, p: PaintTex, scale: number, key: string, strength = 1) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, rr) => {
    prev?.call(m, sh, rr);
    sh.uniforms.uPaint = { value: p.tex };
    sh.uniforms.uPaintInv = { value: p.inv };
    sh.vertexShader = 'varying vec3 vPtP;\nvarying vec3 vPtN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPtP = position;\nvPtN = normal;');
    sh.fragmentShader = 'uniform sampler2D uPaint;\nuniform vec3 uPaintInv;\nvarying vec3 vPtP;\nvarying vec3 vPtN;\n' + sh.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  { vec3 w = abs(normalize(vPtN)); w = pow(w, vec3(4.0)); w /= (w.x + w.y + w.z);
    vec3 q = vPtP * ${scale.toFixed(3)};
    vec3 t = texture2D(uPaint, q.zy).rgb * w.x + texture2D(uPaint, q.xz).rgb * w.y + texture2D(uPaint, q.xy).rgb * w.z;
    diffuseColor.rgb *= mix(vec3(1.0), t * uPaintInv, ${strength.toFixed(2)}); }`,
    );
  };
  const k0 = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => k0() + 'paint' + key;
  m.needsUpdate = true;
}
