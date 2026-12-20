/** ?floor=1..5 | 4 | 4a..4f (the moon floor paint, default 4g = the plain quilt, alias quilt) and ?crater=a|b|c|none (decal sprites / painted ground map / code craters in the shader, default none). Pure (tested). */
export type FloorId = '1' | '2' | '3' | '4' | '4a' | '4b' | '4c' | '4d' | '4e' | '4f' | '4g' | '5';
export type CraterMode = 'a' | 'b' | 'c' | 'none';
export const FLOORS: readonly FloorId[] = ['1', '2', '3', '4', '4a', '4b', '4c', '4d', '4e', '4f', '4g', '5'];
/** the quilt family (owner direction 12/20: a soft quilted floor is calm under the night sky); default = the plain quilt */
export const QUILTS: readonly FloorId[] = ['4', '4a', '4b', '4c', '4d', '4e', '4f', '4g'];
export const FLOOR_DEFAULT: FloorId = '4g';
export const floorFrom = (q: string | null): FloorId => (q === 'quilt' ? '4g' : (FLOORS as readonly string[]).includes(q ?? '') ? (q as FloorId) : FLOOR_DEFAULT);
/** 4g = the plain quilt = 4d (stars and moons embroidered) with the marks removed; ?floor=quilt is an alias; ?floor=4d keeps the marked variant */
/** craters are OFF by default (owner 12/20: a literal crater floor feels scary under the night sky); the code and the painted art stay for later */
export const craterFrom = (q: string | null): CraterMode => (q === 'a' || q === 'b' || q === 'c' || q === 'none' ? q : 'none');
/** the playable plaza is the Jupiter island (~34 units = 11.7 avatar heights) */
export const PLATE_R = 15;
/** the polar ground mesh: rings (denser near the middle, so the globe bend stays smooth) and sectors; beyond ~RADIUS the bend has dropped it out of sight */
export function polarRings(light: boolean): { radius: number; rings: number; sectors: number; radii: number[] } {
  const rings = light ? 22 : 30, sectors = light ? 40 : 56, radius = 140;
  const radii = Array.from({ length: rings + 1 }, (_, i) => radius * Math.pow(i / rings, 1.7));
  return { radius, rings, sectors, radii };
}
/** the crater cells of the shader (code craters) and the decal placement share one rule: none inside the sofa / dome area */
export const CRATER_CLEAR_R = 7;
