import { describe, expect, it } from 'vitest';
import { ART_FACING, artFacing, facingAfter, needsFlip, wantFacing } from './facing';

const IDS = ['d03', 'd05', 'e01', 'e02', 'e03', 'e04', 'e05', 'e07', 'e09', 'e10', 'e11', 'e12', 'someone-new'];
describe('duo facing', () => {
  it('the left slot looks right, the right slot looks left', () => { expect(wantFacing('left')).toBe('right'); expect(wantFacing('right')).toBe('left'); });
  it('every character, on either side, ends up facing the other one', () => {
    for (const id of IDS) { expect(facingAfter(id, 'left')).toBe('right'); expect(facingAfter(id, 'right')).toBe('left'); }
  });
  it('left-facing art (the default) is mirrored on the left side only; right-facing art on the right side only', () => {
    expect(needsFlip('e03', 'left')).toBe(true); expect(needsFlip('e03', 'right')).toBe(false);
    expect(needsFlip('e01', 'right')).toBe(false); expect(needsFlip('e01', 'left')).toBe(true);
    expect(artFacing('e04')).toBe('right'); expect(needsFlip('e04', 'left')).toBe(false); expect(needsFlip('e04', 'right')).toBe(true);
  });
  it('an unknown character is treated as facing left (the measured common case); the table only lists exceptions', () => {
    expect(artFacing('someone-new')).toBe('left');
    expect(Object.keys(ART_FACING)).toEqual(['e04']);
  });
});
