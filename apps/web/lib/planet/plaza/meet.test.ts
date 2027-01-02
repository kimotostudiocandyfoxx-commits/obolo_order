import { describe, expect, it } from 'vitest';
import { keepRuleOf } from './keepRule';
import { createPlazaCard } from './card';
import { createPress, steerTarget, tapHit } from './press';

type W = { id: string; price?: number };
const mk = (rule: 'auto' | 'tap') => { const kept: string[] = [], bought: string[] = []; const c = createPlazaCard<W>({ read: (w) => ({ id: w.id, title: '', cover: '', postedAt: 0, authorId: 'u', authorName: '', price: w.price }), rule, onKeep: (w) => kept.push(w.id), onBuy: (w) => bought.push(w.id) }); return { c, kept, bought }; };
describe('the keep rule', () => it('is automatic everywhere; only the lab can ask for the old one', () => { expect(keepRuleOf('')).toBe('auto'); expect(keepRuleOf('?keep=x')).toBe('auto'); expect(keepRuleOf('?keep=tap')).toBe('tap'); }));
describe('the card, as on Jupiter', () => {
  it('kept by itself after 3 s, once; the maker stays 2.2 s longer', () => { const { c, kept } = mk('auto'); c.open({ id: 'a' }); c.step(2900); expect(kept).toEqual([]); c.step(200); expect(kept).toEqual(['a']); expect(c.card()?.phase).toBe('keep'); c.step(700); expect(c.card()).toBeNull(); expect(c.maker()?.fading).toBe(false); c.step(2300); expect(c.maker()?.fading).toBe(true); c.step(500); expect(c.maker()).toBeNull(); });
  it('a swipe refuses it; a tap or the same thing again keeps at once; another thing keeps the first', () => { const { c, kept } = mk('auto'); c.open({ id: 'a' }); c.swipe(80, 0); c.step(9999); expect(kept).toEqual([]); c.open({ id: 'a' }); c.open({ id: 'a' }); expect(kept).toEqual(['a']); c.open({ id: 'b' }); c.open({ id: 'c' }); expect(kept).toEqual(['a', 'b']); c.leave(); expect(kept).toEqual(['a', 'b', 'c']); });
  it('with sound the 3 s start when the sound ends; a finger only stops the time', () => { const { c, kept } = mk('auto'); c.open({ id: 'a' }); c.step(2000); c.hold('sound', true); c.step(20000); expect(kept).toEqual([]); c.hold('sound', false); c.step(2900); expect(kept).toEqual([]); c.hold('finger', true); c.step(9000); c.hold('finger', false); expect(kept).toEqual([]); c.step(200); expect(kept).toEqual(['a']); });
  it('a game, film or book started from the card is kept when it is closed, unless swiped away', () => { const { c, kept } = mk('auto'); c.open({ id: 'g' }); c.hold('content', true); c.step(600000); expect(kept).toEqual([]); c.hold('content', false); expect(kept).toEqual(['g']); c.step(700); c.open({ id: 'h' }); c.hold('content', true); c.swipe(0, 90); c.hold('content', false); c.step(9999); expect(kept).toEqual(['g']); });
  it('for sale: never kept or bought by itself; the first tap unwraps, then it is a normal card', () => { const { c, kept, bought } = mk('auto'); c.open({ id: 's', price: 8 }); c.step(5100); expect([kept, bought, c.card()]).toEqual([[], [], null]); c.open({ id: 's', price: 8 }); c.leave(); expect(kept).toEqual([]); c.open({ id: 's', price: 8 }); c.tap(); expect(bought).toEqual(['s']); expect(kept).toEqual([]); c.tap(); expect(kept).toEqual(['s']); });
});
describe('the card, ?keep=tap', () => { it('doing nothing, leaving or another thing keeps nothing; a tap keeps', () => { const { c, kept } = mk('tap'); c.open({ id: 'a' }); c.step(6100); c.open({ id: 'b' }); c.leave(); c.open({ id: 'c' }); c.open({ id: 'd' }); expect(kept).toEqual([]); c.tap(); c.tap(); expect(kept).toEqual(['d']); }); });
describe('one finger', () => {
  const hero = { x: 200, y: 500 };
  it('a short tap never steers; a hold steers toward the finger and stops when it lifts', () => { const p = createPress(); p.down(1, 300, 500, 0); expect(p.steer(100, hero).hold).toBe(false); expect(p.up(1, 302, 501, 200)).toBe(true); p.down(1, 300, 500, 1000); const s = p.steer(1200, hero); expect(s.hold).toBe(true); expect(s.dx).toBeCloseTo(1); p.down(2, 0, 0, 1210); p.move(2, 9, 9); expect(p.steer(1220, hero).dx).toBeCloseTo(1); expect(p.up(1, 300, 500, 1500)).toBe(false); expect(p.steer(1600, hero).hold).toBe(false); });
  it('a travelled or cancelled touch is no tap', () => { const p = createPress(); p.down(1, 0, 0, 0); p.move(1, 40, 0); expect(p.up(1, 0, 0, 100)).toBe(false); p.down(1, 0, 0, 0); expect(p.up(1, 0, 0, 50, true)).toBe(false); });
  it('gives a point ahead for rides that go to a target', () => { expect(steerTarget({ x: 1, z: 2 }, { hold: true, dx: 1, dz: 0, amt: 1 })).toEqual({ x: 9, z: 2 }); expect(steerTarget({ x: 1, z: 2 }, { hold: false, dx: 1, dz: 0, amt: 1 })).toBeNull(); });
});
describe('tap order: seat > thing > door > sky', () => {
  const b = (id: string, z: number) => ({ id, x: 100, y: 100, w: 40, h: 40, z }), sky = { x: 100, y: 100, d: 60 };
  it('the first kind wins, but a thing in front of the seat takes the tap', () => { expect(tapHit({ seats: [b('s', 1)], things: [b('t', 2)], doors: [b('d', 0)], sky }, 100, 100)).toEqual({ kind: 'seat', id: 's' }); expect(tapHit({ seats: [b('s', 3)], things: [b('t', 2)] }, 100, 100)).toEqual({ kind: 'thing', id: 't' }); expect(tapHit({ doors: [b('d', 9)], sky }, 100, 100)).toEqual({ kind: 'door', id: 'd' }); expect(tapHit({ sky }, 100, 100)).toEqual({ kind: 'sky' }); expect(tapHit({ doors: [b('d', 9)] }, 200, 200)).toBeNull(); });
  it('a small door is still 52 x 60', () => expect(tapHit({ doors: [{ id: 'd', x: 0, y: 0, w: 8, h: 8, z: 0 }] }, 25, 29)).toEqual({ kind: 'door', id: 'd' }));
});
