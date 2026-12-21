import { describe, expect, it } from 'vitest';
import { MIC, createMicMode, parseMicStyle } from './micMode';

const rig = (style: 'hold' | 'tap' | 'both' = 'both') => {
  let t = 1000;
  const m = createMicMode(style, () => t);
  return { m, at: (ms: number) => { t += ms; }, tick: () => m.tick() };
};

describe('mic mode', () => {
  it('tap -> latched -> tap sends', () => {
    const { m, at } = rig();
    m.down(10, 10); at(80);
    expect(m.up()).toEqual([{ type: 'start', style: 'tap' }]);
    expect(m.latched).toBe(true);
    at(1500); m.down(10, 10); at(60);
    expect(m.up()).toEqual([{ type: 'stop', send: true, reason: 'tap' }]);
    expect(m.phase).toBe('idle');
  });
  it('hold -> release sends (the take starts at tapMs)', () => {
    const { m, at, tick } = rig();
    m.down(10, 10); at(MIC.tapMs + 5);
    expect(tick()).toEqual([{ type: 'start', style: 'hold' }]);
    at(900);
    expect(m.up()).toEqual([{ type: 'stop', send: true, reason: 'release' }]);
  });
  it('hold + slide up cancels; sliding back disarms', () => {
    const { m, at, tick } = rig();
    m.down(100, 300); at(300); tick();
    expect(m.move(100, 150)).toEqual([{ type: 'zone', cancel: true }]);
    expect(m.move(100, 260)).toEqual([{ type: 'zone', cancel: false }]);
    m.move(100, 120);
    expect(m.up()).toEqual([{ type: 'stop', send: false, reason: 'slide' }]);
  });
  it('quick double tap: the second tap does not send an empty take', () => {
    const { m, at } = rig();
    m.down(0, 0); at(50); m.up();
    at(120); m.down(0, 0); at(50);
    expect(m.up()).toEqual([]);
    expect(m.latched).toBe(true);
  });
  it('sticker slide: steps in hold mode, neutral in latched mode', () => {
    const a = rig(); a.m.down(100, 100); a.at(300); a.tick();
    expect(a.m.move(170, 100)).toEqual([{ type: 'step', delta: 1 }]);
    const b = rig(); b.m.down(100, 100); b.at(50); b.m.up(); b.at(900);
    b.m.down(100, 100);
    expect(b.m.move(300, 100)).toEqual([]);
    expect(b.m.up()).toEqual([]); // a drag off the mic is not a stop
    expect(b.m.latched).toBe(true);
  });
  it('moving before the threshold is a swipe: nothing starts', () => {
    const { m, at, tick } = rig();
    m.down(100, 100); at(40);
    expect(m.move(130, 100)).toEqual([]);
    at(600);
    expect(tick()).toEqual([]);
    expect(m.up()).toEqual([]);
    expect(m.phase).toBe('idle');
  });
  it('pointercancel: hold is discarded, a latched take stays', () => {
    const a = rig(); a.m.down(0, 0); a.at(300); a.tick();
    expect(a.m.pointerCancel()).toEqual([{ type: 'stop', send: false, reason: 'pointercancel' }]);
    const b = rig(); b.m.down(0, 0); b.at(50); b.m.up(); b.at(900); b.m.down(0, 0);
    expect(b.m.pointerCancel()).toEqual([]);
    expect(b.m.latched).toBe(true);
  });
  it('backgrounding discards any take; denied / ended returns to idle', () => {
    const a = rig(); a.m.down(0, 0); a.at(50); a.m.up();
    expect(a.m.background()).toEqual([{ type: 'stop', send: false, reason: 'background' }]);
    expect(a.m.phase).toBe('idle');
    const b = rig(); b.m.down(0, 0); b.at(50); b.m.up();
    b.m.ended();
    expect(b.m.phase).toBe('idle');
    expect(b.m.cancelTake()).toEqual([]);
  });
  it('cancel button discards a latched take', () => {
    const { m, at } = rig(); m.down(0, 0); at(50); m.up();
    expect(m.cancelTake()).toEqual([{ type: 'stop', send: false, reason: 'cancel' }]);
  });
  it('silence stops + sends; words keep it alive; max length caps', () => {
    const { m, at, tick } = rig(); m.down(0, 0); at(50); m.up();
    at(4000); m.heard(); at(4000);
    expect(tick()).toEqual([]);
    at(2100);
    expect(tick()).toEqual([{ type: 'stop', send: true, reason: 'silence' }]);
    const c = rig(); c.m.down(0, 0); c.at(50); c.m.up();
    for (let i = 0; i < 10; i++) { c.at(5500); c.m.heard(); expect(c.tick()).toEqual([]); }
    c.at(5500); c.m.heard();
    expect(c.tick()).toEqual([{ type: 'stop', send: true, reason: 'max' }]);
  });
  it('hold-only: a short press is a hint; tap-only: a long still press still latches, no hold', () => {
    const a = rig('hold'); a.m.down(0, 0); a.at(80);
    expect(a.m.up()).toEqual([{ type: 'hint' }]);
    const b = rig('tap'); b.m.down(0, 0); b.at(700);
    expect(b.tick()).toEqual([]);
    expect(b.m.up()).toEqual([{ type: 'start', style: 'tap' }]);
  });
  it('parses the setting, default both', () => {
    expect(parseMicStyle(null)).toBe('both');
    expect(parseMicStyle('tap')).toBe('tap');
    expect(parseMicStyle('x')).toBe('both');
  });
});
