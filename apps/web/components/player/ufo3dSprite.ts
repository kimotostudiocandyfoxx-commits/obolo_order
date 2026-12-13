import type { LoopGrade } from '@/lib/player/marsFilm';
import { celMaterial, loadUfoModel, setCelGrade, type CelUniforms } from './ufo3dCel';

/**
 * 火星の映画モードのUFOを3Dに (client 2026-12-13: 「その方向で一回火星の映画モードに UFO を入れてほしい」): the traffic
 * UFOs drawn from the 3D model. One small WebGL canvas (never on the page) renders ONE UFO at a time in the pose asked
 * for; the chase's 2D canvas draws that picture right away where the flat picture went, so the depth order with the
 * billboards, the fades and the depth of field all stay the chase's own. One renderer for every disc; the canvas is a
 * fixed small size (no reallocations), its pixel count capped.
 *
 * three.js is imported only when this is made (film mode on); a failure rejects, and the caller keeps the pictures.
 */
export interface UfoSprite {
  /** width / height of the picture `draw` returns */
  readonly aspect: number;
  /** the UFO in this pose, light and tint, on the shared canvas — draw it before the next `draw` */
  draw(o: { yaw: number; pitch: number; bank: number; grade: LoopGrade; tint: string | null; far: number }): HTMLCanvasElement;
  dispose(): void;
}

export const UFO_SPRITE_W = 320;
export const UFO_SPRITE_H = 200;

export async function loadUfoSprite(src: string): Promise<UfoSprite> {
  const THREE = await import('three');
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(UFO_SPRITE_W, UFO_SPRITE_H, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    // a narrow lens close in: the model (1 unit wide) fills ~80 % of the picture's width at rest, room for a bank
    const cam = new THREE.PerspectiveCamera(24, UFO_SPRITE_W / UFO_SPRITE_H, 0.05, 20);
    const viewH = 1.25 / (UFO_SPRITE_W / UFO_SPRITE_H);
    cam.position.set(0, 0, viewH / (2 * Math.tan((24 * Math.PI) / 360)));
    cam.lookAt(0, 0, 0);
    const { rig, meshes } = await loadUfoModel(THREE, src);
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
    // the first draw compiles the shader: done now, not in the chase's first frame
    renderer.compile(scene, cam);
    const tintCol = new THREE.Color();
    return {
      aspect: UFO_SPRITE_W / UFO_SPRITE_H,
      draw({ yaw, pitch, bank, grade, tint, far }) {
        for (const m of mats) {
          setCelGrade(m, grade);
          m.uniforms.uFar.value = far;
          if (tint) {
            m.uniforms.uTint.value.copy(tintCol.set(tint));
            m.uniforms.uTintK.value = 0.3;
          } else m.uniforms.uTintK.value = 0;
        }
        // bank on the UFO's own axis, then its turn, then the look down from the camera (always toward the screen's top)
        rig.rotation.set(pitch, yaw, bank, 'XYZ');
        renderer.render(scene, cam);
        return canvas;
      },
      dispose() {
        for (const m of mats) m.dispose();
        for (const t of tex) t.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
      },
    };
  } catch (e) {
    renderer.dispose();
    throw e;
  }
}
