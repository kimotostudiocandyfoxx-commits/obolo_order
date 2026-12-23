import { describe, expect, it } from 'vitest';
import { NEW_WORLD, ROUTES } from './newWorld';

describe('new world routes and switch', () => {
  it('the switch is OFF unless the build sets NEXT_PUBLIC_NEW_WORLD=1', () => { expect(NEW_WORLD).toBe(process.env.NEXT_PUBLIC_NEW_WORLD === '1'); });
  it('the members\' addresses carry no "lab" and are plain paths the login page accepts as ?next=', () => {
    for (const p of Object.values(ROUTES)) { expect(p).not.toMatch(/lab/); expect(p).toMatch(/^\/[A-Za-z0-9/_-]*$/); }
  });
});
