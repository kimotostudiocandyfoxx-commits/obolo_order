import * as THREE from 'three';
import { blobTex, bend } from '@/components/meadow/look';
import { SOFA, loadSofaGlb } from './sofaModel';
import { currentSofaGeometry, sofaVariantOf, worldSofa } from './sofaVariants';
import { showFlags } from '@/lib/showtime/flags';

/**
 * The Showtime sofa standing right next to My Tree in the home meadow (lab ?world=meadow; ?showtime=off hides it).
 * Beside the tree's south-east flank, facing out over the plaza (the seated view looks at the garden like a stage).
 * Two draws: the painted sofa (one merged geometry) and its soft blob shadow.
 */
export const SOFA_SPOT = { x: 7.4, z: 5.2, yaw: 0.42 };
/** flying onto the sofa (within this of its centre) sits down */
export const SOFA_SIT_R = 1.7;
/** the seated eye and the forward direction in world space */
export function seatFrame() {
  const fwd = new THREE.Vector3(Math.sin(SOFA_SPOT.yaw), 0, Math.cos(SOFA_SPOT.yaw));
  const eye = SOFA.eye.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), SOFA_SPOT.yaw).add(new THREE.Vector3(SOFA_SPOT.x, 0, SOFA_SPOT.z));
  return { eye, fwd };
}

export function showtimeOn(): boolean {
  return typeof window !== 'undefined' && showFlags(window.location.search).enabled;
}

export function createMeadowSofa(keep: <T extends { dispose(): void }>(x: T) => T) {
  const group = new THREE.Group();
  // the sofa (?sofa=a|b|c) with the meadow's ink outline
  const mesh = worldSofa(keep, keep(currentSofaGeometry()));
  group.add(mesh);
  const blob = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), keep(bend(new THREE.MeshBasicMaterial({ map: keep(blobTex()), color: new THREE.Color('#2d6a2a'), transparent: true, opacity: 0.4, depthWrite: false }), 'sofabl')));
  blob.rotation.x = -Math.PI / 2;
  // the round pouf: a round shadow; the earlier candidates: an oval one
  if (sofaVariantOf(window.location.search) === 'pouf') blob.scale.set(6.6, 6.6, 1);
  else blob.scale.set(SOFA.width * 1.75, SOFA.depth * 1.9, 1);
  blob.position.set(0.25, 0.05, 0);
  blob.renderOrder = 1;
  group.add(blob);
  group.position.set(SOFA_SPOT.x, 0, SOFA_SPOT.z);
  group.rotation.y = SOFA_SPOT.yaw;
  const glb = showFlags(window.location.search).sofaGlb;
  if (glb)
    void loadSofaGlb(glb).then((o) => {
      if (!o) return;
      mesh.visible = false;
      group.add(o);
    });
  return {
    group,
    /** a screen tap on the sofa? (proj: world -> CSS px) */
    hit(proj: (x: number, y: number, z: number) => { x: number; y: number }, x: number, y: number) {
      const c = proj(SOFA_SPOT.x, 1.2, SOFA_SPOT.z), top = proj(SOFA_SPOT.x, SOFA.height, SOFA_SPOT.z), bot = proj(SOFA_SPOT.x, 0, SOFA_SPOT.z);
      const h = Math.abs(bot.y - top.y);
      return Math.abs(x - c.x) < Math.max(34, h * 0.95) && y > top.y - 12 && y < bot.y + 14;
    },
  };
}
