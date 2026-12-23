/** Core CI has no three.js. The placement drift test reads lib/moon3d/itemPlacement.ts, whose import chain reaches modules that import three at the top but use it only when drawing; never called in tests. */
export const mergeGeometries = () => null;
export class GLTFLoader {}
export const Color = class {};
export default {};
export const MeshoptDecoder = {};
