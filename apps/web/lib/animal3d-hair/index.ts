// Animal hair / wigs (slot "kazari"): stylised felt-like procedural hair shells fitted to the animal3d heads. See design/spec/moon-core/ANIMAL-HAIR-3D.md
import * as THREE from 'three';
import { FIT } from './fit';
import { STYLES } from './styles';
import { mergeParts } from './geom';
import { createHairMaterial } from './material';
import { HAIR_COLOURS } from './palette';
export { FIT, STYLES, HAIR_COLOURS };
export const HAIR_STYLES = STYLES;
export type BuildOpts = { dpr?: number; groove?: number; holes?: boolean };
/** one Mesh (1 draw call) for one hair style on one animal; add it to the animal's root group (model space) */
export function buildHair(animal: string, styleId: string, colour: string, o: BuildOpts = {}): THREE.Mesh {
  const fit = FIT[animal]; const st = STYLES.find((s) => s.id === styleId); if (!fit || !st) throw new Error(`animal hair: ${animal}/${styleId}`);
  const geo = mergeParts(st.build(fit)); const mat = createHairMaterial(fit, { dpr: o.dpr ?? (typeof window === 'undefined' ? 2 : Math.min(window.devicePixelRatio || 1, 3)), clumps: st.clumps, holes: o.holes });
  mat.setColour(HAIR_COLOURS[colour] ?? HAIR_COLOURS.chestnut); if (o.groove !== undefined) mat.uniforms.uGroove.value = o.groove;
  const m = new THREE.Mesh(geo, mat); m.name = `hair-${styleId}`; m.frustumCulled = false; return m;
}
