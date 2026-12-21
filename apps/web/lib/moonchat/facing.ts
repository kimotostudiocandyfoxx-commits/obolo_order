/**
 * Which way each character's ART faces (measured from the sprites: where the chest gem sits against the torso centre: left of it = the body is turned toward the viewer's LEFT).
 * In the duo chat the left figure must face RIGHT and the right figure LEFT, toward each other: a figure whose art faces the wrong way is mirrored (scaleX -1).
 * Only e04 faces right; every other character (incl. e01 and e03) faces left. A new character: add it here when its art faces right.
 */
export type Facing = 'left' | 'right';
export const ART_FACING: Readonly<Record<string, Facing>> = { e04: 'right' };
export const artFacing = (id: string): Facing => ART_FACING[id] ?? 'left';
/** the way a figure must face on a side: the left slot looks right, the right slot looks left */
export const wantFacing = (side: 'left' | 'right'): Facing => (side === 'left' ? 'right' : 'left');
/** mirror the art? (only when its own facing is not the wanted one) */
export const needsFlip = (id: string, side: 'left' | 'right'): boolean => artFacing(id) !== wantFacing(side);
/** the facing a figure ends up with after the flip */
export const facingAfter = (id: string, side: 'left' | 'right'): Facing => (needsFlip(id, side) ? (artFacing(id) === 'left' ? 'right' : 'left') : artFacing(id));
