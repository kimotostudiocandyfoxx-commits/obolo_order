import { describe, expect, it } from 'vitest';
import { HALL_GEN_DEFAULT, hallIsGen } from './areas';

describe('the generated hall switch', () => {
  it('?hall=proc keeps the procedural hall, ?hall=gen forces the generated one, otherwise the default (generated)', () => {
    expect(hallIsGen('?hall=proc')).toBe(false);
    expect(hallIsGen('?core=1&hall=gen')).toBe(true);
    expect(hallIsGen('?core=1')).toBe(HALL_GEN_DEFAULT);
    expect(HALL_GEN_DEFAULT).toBe(true);
  });
});
