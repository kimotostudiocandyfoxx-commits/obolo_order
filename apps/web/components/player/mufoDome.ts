import type { LoopGrade } from '@/lib/player/marsFilm';
import { celMaterial, loadUfoModel, setCelGrade, type CelUniforms } from './ufo3dCel';

/**
 * ムーフォー (c) (client 2026-12-13): a real 3D movie-UFO (Hunyuan 3D, the painted saucer with an open cockpit) with a
 * round glass dome made here in code, and the member's OWN 2D chibi sitting inside behind the glass as a billboard —
 * members change every time, so their face and hair always come from their existing mini art; the glass (a fresnel
 * edge, a highlight that sweeps across, a faint tint and a soft inner reflection) sits over the flat chibi so 2D vs 3D
 * does not read. One small WebGL canvas renders one ムーフォー at a time in the pose asked for (like ufo3dSprite): the
 * trip draws the picture where the flat icon went. The chibi textures are cached per URL.
 */
export interface MufoDome {
  readonly aspect: number;
  draw(o: { chibi: string | null; yaw: number; pitch: number; bank: number; grade: LoopGrade; tint: string | null; far: number; t: number; /** the glass dome (default on); off = an open cockpit, the chibi sitting up out of it */ glass?: boolean }): HTMLCanvasElement;
  /** the chibi's picture has loaded (a draw before that shows an empty seat) */
  ready(chibi: string): boolean;
  dispose(): void;
}

export const MUFO_DOME_W = 360;
export const MUFO_DOME_H = 300;

/** where the cockpit is on the model (fractions of its bounding box; the painted body's open seat sits there) */
const COCKPIT = { y: 0.42, z: 0.02, r: 0.3 };

export async function loadMufoDome(src: string): Promise<MufoDome> {
  const THREE = await import('three');
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(MUFO_DOME_W, MUFO_DOME_H, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(26, MUFO_DOME_W / MUFO_DOME_H, 0.05, 20);
    cam.position.set(0, 0.16, 2.2);
    cam.lookAt(0, 0.12, 0);
    const { rig, meshes, aspect } = await loadUfoModel(THREE, src);
    scene.add(rig);
    const base: LoopGrade = { shade: '#8c6a58', shadeK: 0.18, rim: '#fff0d6', glow: '#ffc98e', streak: '255,234,204' };
    const mats: (import('three').ShaderMaterial & { uniforms: CelUniforms })[] = [];
    const tex: import('three').Texture[] = [];
    for (const m of meshes) {
      const old = m.material as import('three').MeshStandardMaterial;
      if (old.map) tex.push(old.map);
      const mat = celMaterial(THREE, old, base);
      m.material = mat;
      old.dispose();
      mats.push(mat);
    }
    // the cockpit's place on the rig (the model is 1 unit wide, centred)
    const top = (aspect / 2) * COCKPIT.y + 0.02;
    const R = COCKPIT.r;
    // the chibi: a billboard inside the dome, its feet in the seat; always faces the camera (the dome turns, it does not)
    const loader = new THREE.TextureLoader();
    const chibiTex = new Map<string, import('three').Texture>();
    const chibiMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: true, alphaTest: 0.04 });
    chibiMat.toneMapped = false;
    const chibi = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), chibiMat);
    // about two dome-radii tall, its feet sunk in the seat: head and shoulders fill the dome
    const CH = R * 2.6;
    chibi.scale.set(CH, CH, 1);
    chibi.position.set(0, top + R * 0.6, COCKPIT.z);
    rig.add(chibi);
    // the glass: a hemisphere over the seat — fresnel edge, a sweeping highlight, a faint tint, an inner reflection
    const glassMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uT: { value: 0 }, uRim: { value: new THREE.Color('#fff0d6') }, uTint: { value: new THREE.Color('#bfe9ff') } },
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uT; uniform vec3 uRim; uniform vec3 uTint;
        varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main() {
          float f = pow(1.0 - max(dot(normalize(vN), normalize(vV)), 0.0), 2.2);
          // a painted highlight band sweeping over the glass every few seconds, and a fixed window reflection
          float s = vP.x * 2.2 + vP.y * 1.4 - (fract(uT * 0.22) * 5.0 - 2.5);
          float sweep = smoothstep(0.18, 0.0, abs(s)) * 0.75;
          float win = smoothstep(0.08, 0.0, abs(vP.x + vP.y * 0.6 + 0.12)) * smoothstep(0.0, 0.3, vP.y) * 0.35;
          vec3 c = uTint * 0.12 + uRim * (f * 1.1 + sweep + win);
          float a = 0.03 + f * 0.75 + sweep * 0.55 + win;
          gl_FragColor = vec4(c, clamp(a, 0.0, 0.9));
          #include <colorspace_fragment>
        }`,
    });
    const glass = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2), glassMat);
    glass.position.set(0, top, COCKPIT.z);
    glass.renderOrder = 2;
    rig.add(glass);
    renderer.compile(scene, cam);
    const tintCol = new THREE.Color();
    const want = (url: string) => {
      let t = chibiTex.get(url);
      if (!t) {
        t = loader.load(url);
        t.colorSpace = THREE.SRGBColorSpace;
        chibiTex.set(url, t);
      }
      return t;
    };
    return {
      aspect: MUFO_DOME_W / MUFO_DOME_H,
      draw({ chibi: url, yaw, pitch, bank, grade, tint, far, t, glass: withGlass = true }) {
        for (const m of mats) {
          setCelGrade(m, grade);
          m.uniforms.uFar.value = far;
          if (tint) {
            m.uniforms.uTint.value.copy(tintCol.set(tint));
            m.uniforms.uTintK.value = 0.34;
          } else m.uniforms.uTintK.value = 0;
        }
        glass.visible = withGlass;
        glassMat.uniforms.uT.value = t;
        glassMat.uniforms.uRim.value.set(grade.rim);
        chibi.visible = !!url;
        if (url) {
          const t = want(url);
          if (chibiMat.map !== t) {
            chibiMat.map = t;
            chibiMat.needsUpdate = true;
          }
          const img = t.image as { width?: number; height?: number } | undefined;
          if (img?.width && img.height) chibi.scale.set((CH * img.width) / img.height, CH, 1);
        }
        rig.rotation.set(pitch, yaw, bank, 'XYZ');
        // the chibi faces the camera whatever the dome does (a counter-turn on its own axis)
        chibi.rotation.set(-pitch, -yaw, -bank, 'ZYX');
        renderer.render(scene, cam);
        return canvas;
      },
      ready(url) {
        const img = want(url).image as { width?: number; complete?: boolean } | undefined;
        return !!img?.width && img.complete !== false;
      },
      dispose() {
        for (const m of mats) m.dispose();
        for (const t of tex) t.dispose();
        for (const t of chibiTex.values()) t.dispose();
        glassMat.dispose();
        chibiMat.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
      },
    };
  } catch (e) {
    renderer.dispose();
    throw e;
  }
}
