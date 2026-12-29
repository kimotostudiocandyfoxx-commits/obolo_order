import * as THREE from 'three';
import { awakeGeometry } from '@/components/moon3d/furnitureModel';
import type { FurnLayout } from '@/lib/moon3d/furnitureLayout';
import { furnLayoutSource, type FurnLayoutSource } from '@/lib/moon3d/furnitureLayoutSource';
import { entranceFurniture, planetScale } from '@/lib/moon3d/planetFurniture';
import type { FurnitureTheme } from '@/lib/moon3d/furniture';

/**
 * The member's Moon furniture standing at the entrance of a planet's "My ~" (lib/moon3d/planetFurniture.ts decides what and where). ONE small mesh (one draw, about 300-700 triangles, vertex colours,
 * the plaza's own toon material through `material`), decoration only. It reads the member's layout when mounted and again whenever the layout source says it may have changed (a design swapped on the
 * Moon, another tab, the page coming back to the front); only the design is shown (the Moon's turn is not synced: the piece keeps its own orientation toward the entrance).
 * Mount it once per plaza scene: `mountPlanetFurniture({ scene, planet, material })`; `dispose()` on teardown. Nothing is drawn for a planet that is not open yet or has no slot.
 */
export type PlanetFurnitureOpts = { scene: THREE.Scene; planet: string; /** the plaza's own material for vertex-coloured parts (the meadow's `toon({ vertexColors: true })`, with the globe bend) */ material: () => THREE.Material; source?: FurnLayoutSource; layout?: FurnLayout; released?: (p: never) => boolean };
export type PlanetFurniture = { group: THREE.Group; /** the design shown now (null = nothing) */ theme: () => FurnitureTheme | null; tris: () => number; refresh: () => void; dispose: () => void };

export function mountPlanetFurniture(o: PlanetFurnitureOpts): PlanetFurniture {
  const group = new THREE.Group();
  group.name = `moon-furniture-${o.planet}`;
  o.scene.add(group);
  const src = o.source ?? furnLayoutSource();
  let mat: THREE.Material | null = null, mesh: THREE.Mesh | null = null, shown: FurnitureTheme | null = null, tris = 0, gone = false;
  const clear = () => { if (mesh) { group.remove(mesh); mesh.geometry.dispose(); mesh = null; } shown = null; tris = 0; };
  const draw = (layout: FurnLayout) => {
    const e = entranceFurniture(o.planet, layout, o.released as never);
    if (!e) { clear(); return; }
    if (e.theme === shown && mesh) return; // the same design: nothing to rebuild
    clear();
    const g = awakeGeometry(e.theme);
    g.scale(planetScale(), planetScale(), planetScale()); // modelled at 1x like on the Moon, drawn at FURN_SCALE x the planet hero
    mat ??= o.material();
    mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false; mesh.name = 'furniture'; mesh.renderOrder = 1;
    mesh.position.set(e.slot.x, 0, e.slot.z); mesh.rotation.y = e.slot.yaw;
    group.add(mesh);
    shown = e.theme; tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
  };
  const refresh = () => { if (!gone) draw(o.layout ?? src.read()); };
  refresh();
  const off = o.layout ? () => undefined : src.subscribe(refresh);
  return {
    group, theme: () => shown, tris: () => tris, refresh,
    dispose() { gone = true; off(); clear(); mat?.dispose(); o.scene.remove(group); },
  };
}
