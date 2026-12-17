/**
 * Tree looks for the simple Jupiter (?trees=stroke|card|petal|dab|hybrid; default card since R109; mix = the categories alternate through all five looks):
 * stroke = the 3D brush-stroke crowns, card = painted illustration cards, and three watercolour lab variants after the user's samples:
 * petal (A) = many petal / flower sprites with wet edges on thin dark branches, dab (B) = round dabs + splatter on a thin dark trunk
 * with the branches showing through, hybrid (C) = B's skeleton + A's petals + wet colour-zone washes behind.
 */
export type TreeLook = 'stroke' | 'card' | 'petal' | 'dab' | 'hybrid' | 'splat' | 'g3d';
/** the order of looks round the categories in ?trees=mix (My Tree is a card) */
export const MIX_ORDER: TreeLook[] = ['card', 'stroke', 'splat', 'petal', 'dab', 'hybrid'];
export const treeLook = (): TreeLook | 'mix' => {
  try {
    const v = new URLSearchParams(window.location.search).get('trees');
    return v === 'stroke' || v === 'petal' || v === 'dab' || v === 'hybrid' || v === 'splat' || v === 'g3d' || v === 'mix' ? v : 'card';
  } catch {
    return 'card';
  }
};
export type WcLayer = { n: number; size: number; cells: [number, number]; near: number };
export type WcStyle = { main: { n: number; size: number; cells: [number, number] }; layers: WcLayer[]; core: false | 'wash'; trunk: number; limb: number };
export const WC: Record<'petal' | 'dab' | 'hybrid', WcStyle> = {
  petal: { main: { n: 340, size: 0.07, cells: [0, 2] }, layers: [{ n: 500, size: 0.045, cells: [0, 2], near: 70 }, { n: 800, size: 0.03, cells: [0, 2], near: 40 }], core: false, trunk: 0.7, limb: 0.7 },
  dab: { main: { n: 200, size: 0.1, cells: [2, 2] }, layers: [{ n: 300, size: 0.06, cells: [2, 2], near: 60 }], core: false, trunk: 0.5, limb: 0.6 },
  hybrid: { main: { n: 180, size: 0.12, cells: [3, 1] }, layers: [{ n: 420, size: 0.05, cells: [0, 2], near: 75 }, { n: 700, size: 0.03, cells: [0, 2], near: 42 }], core: 'wash', trunk: 0.55, limb: 0.6 },
};

const sm = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
/** g3d: how much of a tree is its 3D mesh (1) rather than its far card (0), by distance; My Tree switches much farther out */
export const g3dNear = (dist: number, home: boolean) => 1 - (home ? sm(90, 96, dist) : sm(40, 45, dist));
export const G3D_URLS = ['/lab/planet-mini/tree-felt-3d.glb', '/lab/planet-mini/tree-nihonga-3d.glb', '/lab/planet-mini/tree-mytree-g3d.glb'];
