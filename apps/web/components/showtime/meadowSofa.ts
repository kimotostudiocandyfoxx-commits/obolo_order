import * as THREE from 'three';
import { blobTex, bend } from '@/components/meadow/look';
import { SOFA, loadSofaGlb } from './sofaModel';
import { sofaVariantOf, worldSofa } from './sofaVariants';
import { SOFA_BOX, pieceHit, seatThemeOf, sofaGeometryFor } from './seat';
import { CLAM_SOFA_BOX, clamGlbOn, clamGroup, fitClam, loadClam } from './clamModel';
import { currentPlanet } from '@/lib/planet/current';
import { showFlags } from '@/lib/showtime/flags';

/**
 * The Showtime sofa standing right next to My Tree in the home meadow (lab ?world=meadow; ?showtime=off hides it).
 * Right by My Tree's root on its east flank (client 2026-12-18): square to the line from the trunk, its BACK to the tree and its seat facing
 * out into the meadow (the seated view looks away from the tree), clear of the round door (south face), the path and the start route.
 * Draws: the painted sofa + its ink hull, and its soft blob shadow.
 */
/** where round the trunk (rad from +x toward +z; the door is at PI/2) and how far from its centre */
export const SOFA_AT = { a: THREE.MathUtils.degToRad(18), r: 5.4 };
export const SOFA_SPOT = {
  x: Math.cos(SOFA_AT.a) * SOFA_AT.r,
  z: Math.sin(SOFA_AT.a) * SOFA_AT.r,
  // the sofa's front (+z local) points straight away from the trunk
  yaw: Math.atan2(Math.cos(SOFA_AT.a), Math.sin(SOFA_AT.a)),
};
/** the sofa as a solid the player walks round (owner 12/19: walking into it never sits; only a tap does). Footprint x +-2.35, z +-1.1 */
export const SOFA_SOLID = { x: SOFA_SPOT.x, z: SOFA_SPOT.z, yaw: SOFA_SPOT.yaw, half: 1.25, r: 1.4 };
/** the seated eye and the forward direction in world space */
export function seatFrame(spot: { x: number; z: number; yaw: number } = SOFA_SPOT) {
  const fwd = new THREE.Vector3(Math.sin(spot.yaw), 0, Math.cos(spot.yaw));
  const eye = SOFA.eye.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spot.yaw).add(new THREE.Vector3(spot.x, 0, spot.z));
  return { eye, fwd };
}

export function showtimeOn(): boolean {
  return typeof window !== 'undefined' && showFlags(window.location.search).enabled;
}

export function createMeadowSofa(keep: <T extends { dispose(): void }>(x: T) => T) {
  const group = new THREE.Group();
  // the sofa (?sofa=a|b|c) with the meadow's ink outline
  const shell = seatThemeOf(currentPlanet()).design === 'shell';
  const mesh = worldSofa(keep, keep(sofaGeometryFor(currentPlanet())));
  group.add(mesh);
  // Mercury: the modelled open clam replaces the procedural one once its file is in (?clamglb=0 keeps the procedural one)
  if (shell && clamGlbOn())
    void loadClam().then((c) => {
      if (!c) return;
      mesh.visible = false;
      group.add(clamGroup(keep, keep(fitClam(c.geo, CLAM_SOFA_BOX)), c.map, 'clamsofa'));
    });
  const blob = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), keep(bend(new THREE.MeshBasicMaterial({ map: keep(blobTex()), color: new THREE.Color(shell ? '#2f7f86' : '#2d6a2a'), transparent: true, opacity: 0.4, depthWrite: false }), 'sofabl')));
  blob.rotation.x = -Math.PI / 2;
  // the round pouf: a round shadow; the earlier candidates: an oval one
  if (!shell && sofaVariantOf(window.location.search) === 'pouf') blob.scale.set(6.6, 6.6, 1);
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
    hit(proj: (x: number, y: number, z: number) => { x: number; y: number; z?: number }, x: number, y: number) {
      return this.hitAt(proj, x, y) != null;
    },
    /** a tap on the sofa's own body (its projected box): its depth (NDC z, nearest corner), or null */
    hitAt(proj: (x: number, y: number, z: number) => { x: number; y: number; z?: number }, x: number, y: number): number | null {
      return pieceHit(proj, SOFA_SPOT, SOFA_BOX, x, y);
    },
  };
}
