import { describe, expect, it } from 'vitest';
import { HOLD, createHold } from './hold';

describe('mic hold gesture', () => {
  it('a quick press is a tap, not a take', () => {
    const h = createHold();
    h.down(100, 100, 0);
    expect(h.tick(100)).toEqual([]);
    expect(h.up(120)).toEqual([{ type: 'tap' }]);
  });
  it('holding for 250 ms starts the take; releasing sends it', () => {
    const h = createHold();
    h.down(100, 100, 0);
    expect(h.tick(HOLD.holdMs)).toEqual([{ type: 'hold' }]);
    expect(h.up(900)).toEqual([{ type: 'release', cancelled: false }]);
  });
  it('moving before the threshold is a swipe: nothing starts, even if held on afterwards', () => {
    const h = createHold();
    h.down(100, 100, 0);
    expect(h.move(140, 100, 60)).toEqual([{ type: 'swipe' }]);
    expect(h.tick(600)).toEqual([]);
    expect(h.up(700)).toEqual([]);
  });
  it('sliding sideways while holding steps the sticker by 64 px, both ways', () => {
    const h = createHold();
    h.down(100, 100, 0);
    h.tick(300);
    expect(h.move(150, 100, 400)).toEqual([]);
    expect(h.move(170, 100, 420)).toEqual([{ type: 'step', delta: 1 }]);
    expect(h.move(300, 100, 440)).toEqual([{ type: 'step', delta: 2 }]);
    expect(h.move(20, 100, 460)).toEqual([{ type: 'step', delta: -4 }]);
  });
  it('sliding up arms the cancel zone, sliding back disarms it; releasing in it cancels', () => {
    const h = createHold();
    h.down(100, 300, 0);
    h.tick(300);
    expect(h.move(100, 200, 400)).toEqual([]);
    expect(h.move(100, 180, 420)).toEqual([{ type: 'zone', cancel: true }]);
    expect(h.move(100, 250, 440)).toEqual([{ type: 'zone', cancel: false }]);
    h.move(100, 150, 460);
    expect(h.up(500)).toEqual([{ type: 'release', cancelled: true }]);
  });
  it('an aborted pointer cancels a running take', () => {
    const h = createHold();
    h.down(0, 0, 0);
    h.tick(300);
    expect(h.abort()).toEqual([{ type: 'release', cancelled: true }]);
    expect(h.abort()).toEqual([]);
  });
});
