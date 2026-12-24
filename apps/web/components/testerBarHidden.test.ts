import { describe, expect, it } from 'vitest';
import { testerBarHiddenOn } from './TesterBar';

describe('the tester pill stays off the new world member screens', () => {
  it('hides on login / profile flow, plaza, friends, chat, profile sheet, account', () => {
    for (const p of ['/login', '/enter', '/friends', '/chat', '/me', '/temple', '/account', '/login/x', '/recover-core', '/reset']) expect(testerBarHiddenOn(p), p).toBe(true);
  });
  it('keeps the old journey screens and unknown paths as they were', () => {
    for (const p of ['/', '/home', '/settings', '/mars', '/lab/login', null]) expect(testerBarHiddenOn(p as string | null), String(p)).toBe(false);
  });
});
