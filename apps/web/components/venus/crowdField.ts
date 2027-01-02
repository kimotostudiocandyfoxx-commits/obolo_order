import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { groundHeight } from '@/lib/venus/bowl';
import { bendY } from '@/components/meadow/look';
import { walkerPos, type Walker } from '@/lib/venus/crowd';
import { RIDER_H } from '@/lib/venus/config';

/** The friends / oshi riding round the halls: ONE instanced draw of cloud decks + ONE of small plush riders tinted by the author's colour (a stand-in until the animal crowd path; the meadow's baked animal cards come later). */
export type CrowdField = { group: THREE.Group; set(w: readonly Walker[]): void; update(t: number, visible: boolean): void; count(): number; dispose(): void };
export function createCrowdField(max: number): CrowdField {
  const group = new THREE.Group(); group.name = 'crowd';
  const deckGeo = new THREE.SphereGeometry(1, 10, 6); deckGeo.scale(1.1, 0.28, 1.5); const deck = new THREE.InstancedMesh(deckGeo, new THREE.MeshLambertMaterial({ color: '#fff3e6' }), max); deck.frustumCulled = false; deck.count = 0; group.add(deck);
  const parts: THREE.BufferGeometry[] = []; const add = (g: THREE.BufferGeometry, x: number, y: number, z: number) => { const q = g.toNonIndexed(); q.deleteAttribute('uv'); q.deleteAttribute('normal'); q.translate(x, y, z); parts.push(q); g.dispose(); };
  add(new THREE.CapsuleGeometry(0.42, 0.6, 3, 8), 0, 1.15, 0); add(new THREE.SphereGeometry(0.46, 10, 8), 0, 2.0, 0); add(new THREE.ConeGeometry(0.16, 0.38, 5), -0.28, 2.5, 0); add(new THREE.ConeGeometry(0.16, 0.38, 5), 0.28, 2.5, 0);
  const riderGeo = mergeGeometries(parts, false)!; riderGeo.computeVertexNormals(); riderGeo.scale(RIDER_H / 2.6, RIDER_H / 2.6, RIDER_H / 2.6);
  const rider = new THREE.InstancedMesh(riderGeo, new THREE.MeshLambertMaterial({ color: '#ffffff' }), max); rider.frustumCulled = false; rider.count = 0; group.add(rider);
  let walkers: readonly Walker[] = []; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), e = new THREE.Euler(), col = new THREE.Color();
  return {
    group,
    set(w) { walkers = w.slice(0, max); walkers.forEach((x, i) => { col.set(x.colour); rider.setColorAt(i, col); }); deck.count = rider.count = walkers.length; if (rider.instanceColor) rider.instanceColor.needsUpdate = true; },
    update(t, visible) {
      group.visible = visible && walkers.length > 0; if (!group.visible) return;
      walkers.forEach((w, i) => { const pos = walkerPos(w, t); const y = groundHeight(pos.x, pos.z) + bendY(pos.x, pos.z); e.set(0, pos.heading, 0); q.setFromEuler(e); p.set(pos.x, y + 0.12 * RIDER_H, pos.z); s.setScalar(RIDER_H * 0.5); m.compose(p, q, s); deck.setMatrixAt(i, m); p.y = y + 0.28 * RIDER_H; s.setScalar(1); m.compose(p, q, s); rider.setMatrixAt(i, m); });
      deck.instanceMatrix.needsUpdate = rider.instanceMatrix.needsUpdate = true;
    },
    count: () => walkers.length,
    dispose() { deckGeo.dispose(); (deck.material as THREE.Material).dispose(); riderGeo.dispose(); (rider.material as THREE.Material).dispose(); },
  };
}
