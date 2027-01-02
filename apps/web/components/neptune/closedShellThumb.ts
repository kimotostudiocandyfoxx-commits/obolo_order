import * as THREE from 'three';
import { loadClosedShell } from './closedShell';
import { shellPaletteOf } from '@/lib/neptune/work';

/**
 * A small picture of the closed game shell (top three-quarter view (from above the lid, standing upright), transparent background), tinted, for the places that show shells as DOM: the fan at an oshi building and the shelves inside the buildings. Rendered once per tint with ONE small
 * WebGL context (the same model and texture as the floating shells), cached as a data URL. Resolves null without WebGL or without the model (the caller keeps its painted chip).
 */
let gl: THREE.WebGLRenderer | null = null; const cache = new Map<string, Promise<string | null>>();
export function closedShellThumb(tint = '#ffffff', px = 160): Promise<string | null> {
  const key = `${tint}:${px}`; const hit = cache.get(key); if (hit) return hit;
  const p = (async () => {
    const cs = await loadClosedShell(2200); if (!cs || typeof document === 'undefined') return null;
    try {
      gl ??= new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' }); gl.setPixelRatio(1); gl.setSize(px, px, false); gl.setClearColor(0x000000, 0);
      const scene = new THREE.Scene(); const m = new THREE.Mesh(cs.geometry, new THREE.MeshBasicMaterial({ map: cs.map, side: THREE.DoubleSide, color: new THREE.Color(tint).lerp(new THREE.Color('#ffffff'), 0.3) })); scene.add(m);
      const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20); cam.position.set(0, Math.sin(1.2) * 2.45 + 0.15, Math.cos(1.2) * 2.45); cam.lookAt(0, 0.12, 0); /* the best side: from above the lid, hinge up, pearl down */ gl.render(scene, cam); const url = gl.domElement.toDataURL('image/png'); m.material.dispose(); return url;
    } catch { return null; }
  })();
  cache.set(key, p); return p;
}
/** the soft tint of a genre's shell (its hex mixed toward white), as a css colour */
export function shellTintOf(hex: string, mix = 0.5): string { const c = new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), mix); return `#${c.getHexString()}`; }

/** the tint of a game's shell: warm pearl for the member's own, the genre's soft colour otherwise (the same as the floating shells) */
export const tintOfGame = (g: { mine?: boolean; genre: string }, _hexOf?: (genre: string) => string | undefined): string => (g.mine ? '#fff1d2' : shellPaletteOf(g.genre));
