// Saturn static props: the gramophone house (my-record-house.glb) and the mic cottage (fav-cottage.glb). One mesh, one material, base on y = 0, door on +z, 1 unit = one rider figure height. Anchors: <name>.anchors.json.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { propMaterial } from './propMaterial';
import { SATURN_BASE } from './trike';

export type PropName = 'my-record-house' | 'fav-cottage' | 'candy-hill' | 'candy-hill-tall' | 'candy-tree' | 'candy-hall' | 'saturn-gate' | 'saturn-wings' | 'house-kit' | 'saturn-gramo' | `fav-cottage-${'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h'}`;
type V3 = [number, number, number];
export type PropAnchors = { version: 1; unit: string; front: '+z'; size: V3; door: { pos: V3; width: number; height: number }; horn?: { mouth: V3; radius: number }; stepOff?: V3; budget: { tris: number; draws: number } } & Record<string, unknown>;
export type Prop = { root: THREE.Group; mesh: THREE.Mesh; anchors: PropAnchors; dispose(): void };

export async function loadProp(name: PropName, base: string = SATURN_BASE): Promise<Prop> {
  const [gltf, anchors] = await Promise.all([new GLTFLoader().loadAsync(`${base}/${name}.glb`), fetch(`${base}/${name}.anchors.json`).then((r) => r.json() as Promise<PropAnchors>)]);
  let mesh!: THREE.Mesh; gltf.scene.traverse((x) => { if ((x as THREE.Mesh).isMesh && !mesh) mesh = x as THREE.Mesh; });
  const old = mesh.material as THREE.Material; mesh.material = propMaterial(old); const root = new THREE.Group(); root.name = name; root.add(gltf.scene);
  return { root, mesh, anchors, dispose() { mesh.geometry.dispose(); (mesh.material as THREE.MeshLambertMaterial).map?.dispose(); (mesh.material as THREE.Material).dispose(); } };
}
