import { describe, expect, it } from 'vitest';
import {
  PAD_BODY, RIM_DWELL, nearPadRim, outsidePad, padColliderR, mockSummonSource, startIndex, PAD, PAD_BURST, PAD_YAW, padYaw, PORTRAIT_PAN, START_X, isPortraitView, aliveIndices, avoidPad, carousel, centreOf, dragBy, dragStart, goBy, goTo, holoSlot, maxHolo, mergeEntries, needMore, onPad, orderEntries, padVariantFrom, pickerFrom,
  CARD_GONE, LID_IDLE, cardAlpha, isShell, visibility, lidAmount, reduceSummon, release, settled, stepCarousel, summonOn, summonTimes, totalSummonS, type SummonEntry, type SummonPhase,
} from './summon';
import { DOME } from './params';
import { pushOutOf, type Solid } from '@/lib/meadow/world';

const E = (id: string, lastAt: number | null, kind: SummonEntry['kind'] = 'friend', unread = 0): SummonEntry => ({ id, kind, name: id, fig: 'e01', unread, lastAt });

describe('summon pad: entries', () => {
  it('the most recent chat first (the carousel starts on it), never-chatted last, Bati never listed', () => {
    const l = orderEntries([E('a', 10), E('never', null), E('b', 30), E('bati', 5, 'bati' as never), E('g', 20, 'group')]);
    expect(l.map((e) => e.id)).toEqual(['b', 'g', 'a', 'never']);
  });
  it('is stable for ties (by name) and works without Bati', () => {
    expect(orderEntries([E('b', 1), E('a', 1)]).map((e) => e.id)).toEqual(['a', 'b']);
    expect(orderEntries([E('x', 2), E('y', 9)]).map((e) => e.id)).toEqual(['y', 'x']);
  });
  it('merges streamed pages without duplicates, newer copy wins', () => {
    const m = mergeEntries([E('a', 5), E('b', 4)], [E('b', 9, 'friend', 2), E('c', 1)]);
    expect(m.map((e) => e.id)).toEqual(['b', 'a', 'c']);
    expect(m[0].unread).toBe(2);
  });
  it('asks for more near the end only when there is a next page', () => {
    expect(needMore(8, 12, true)).toBe(true);
    expect(needMore(2, 12, true)).toBe(false);
    expect(needMore(11, 12, false)).toBe(false);
  });
  it('flags', () => {
    expect(summonOn(null)).toBe(true); expect(summonOn('0')).toBe(false); expect(summonOn('1')).toBe(true);
    expect(padVariantFrom(null)).toBe(9); expect(padVariantFrom('2')).toBe(2); expect(padVariantFrom('3')).toBe(3); expect(padVariantFrom('x')).toBe(9); expect(padVariantFrom('9')).toBe(9); expect(padVariantFrom('10')).toBe(9); expect(padVariantFrom('1')).toBe(1);
    expect(pickerFrom(null)).toBe('holo'); expect(pickerFrom('faces')).toBe('faces');
  });
});

describe('summon pad: carousel', () => {
  it('a drag moves the row with the finger, release snaps to the nearest item', () => {
    let c = carousel(10, 3);
    c = dragStart(c); c = dragBy(c, -0.4); // finger moved left: the next item comes in
    expect(c.pos).toBeCloseTo(3.4);
    c = release(c, 0);
    expect(c.target).toBe(3);
    for (let i = 0; i < 40; i++) c = stepCarousel(c, 1 / 60);
    expect(c.pos).toBe(3); expect(settled(c)).toBe(true);
  });
  it('a fling carries on (a few items), but never past the ends', () => {
    let c = dragStart(carousel(10, 2));
    c = release(c, -6); // finger flung left fast
    expect(c.target).toBeGreaterThan(3);
    expect(release(dragStart(carousel(5, 4)), -20).target).toBe(4);
    expect(release(dragStart(carousel(5, 0)), 20).target).toBe(0);
  });
  it('snaps within about 250 ms', () => {
    let c = goTo(carousel(10, 0), 1), t = 0;
    while (!settled(c) && t < 2) { c = stepCarousel(c, 1 / 60); t += 1 / 60; }
    expect(t).toBeLessThan(0.45);
    expect(centreOf(c)).toBe(1);
  });
  it('arrow keys step one at a time and stack', () => {
    let c = carousel(6, 0);
    c = goBy(c, 1); c = goBy(c, 1); expect(c.target).toBe(2);
    c = goBy(c, -5); expect(c.target).toBe(0);
  });
  it('a pull past the end rubber-bands a little and comes back', () => {
    let c = dragStart(carousel(4, 3)); c = dragBy(c, -3);
    expect(c.pos).toBeLessThan(3.5);
    c = release(c, 0); for (let i = 0; i < 60; i++) c = stepCarousel(c, 1 / 60);
    expect(c.pos).toBe(3);
  });
  it('an empty or one-item row is safe', () => {
    expect(centreOf(carousel(0))).toBe(0);
    expect(release(dragStart(carousel(1)), -9).target).toBe(0);
  });
});

describe('summon pad: hologram slots', () => {
  it('the middle one is biggest and fully there, the sides smaller and fainter, far ones gone', () => {
    const m = holoSlot(0), s1 = holoSlot(1), s2 = holoSlot(2), far = holoSlot(3);
    expect(m.centre).toBe(1); expect(m.x).toBe(0); expect(m.scale).toBeGreaterThan(s1.scale);
    expect(s1.alpha).toBeLessThan(m.alpha); expect(s1.scale).toBeLessThan(0.6); expect(s2.alpha).toBeLessThan(s1.alpha);
    expect(far.alpha).toBe(0);
    expect(holoSlot(-1).x).toBeCloseTo(-s1.x); expect(holoSlot(-1).tilt).toBeCloseTo(-s1.tilt);
  });
  it('is continuous (a swipe never jumps)', () => {
    let p = holoSlot(-2.4);
    for (let o = -2.35; o <= 2.4; o += 0.05) { const q = holoSlot(o); expect(Math.abs(q.x - p.x)).toBeLessThan(0.25); expect(Math.abs(q.scale - p.scale)).toBeLessThan(0.08); p = q; }
  });
  it('at most 5 alive (3 in light mode), nearest first', () => {
    expect(aliveIndices(5, 12).length).toBe(5);
    expect(aliveIndices(5, 12)[0]).toBe(5);
    expect(aliveIndices(5, 12, maxHolo(true)).length).toBe(3);
    expect(aliveIndices(0, 12)).toEqual([0, 1, 2]);
    expect(aliveIndices(0, 0)).toEqual([]);
  });
});

describe('summon pad: state machine', () => {
  const run = (evs: Parameters<typeof reduceSummon>[1]['type'][], from: SummonPhase = 'closed') => evs.reduce((p, t) => reduceSummon(p, { type: t } as never), from);
  it('open -> solidify -> rising -> chat -> sinking -> closed', () => {
    expect(run(['open'])).toBe('open');
    expect(run(['open', 'confirm'])).toBe('solidify');
    expect(run(['open', 'confirm', 'solidified'])).toBe('rising');
    expect(run(['open', 'confirm', 'solidified', 'risen'])).toBe('chat');
    expect(run(['open', 'confirm', 'solidified', 'risen', 'leftChat'])).toBe('sinking');
    expect(run(['open', 'confirm', 'solidified', 'risen', 'leftChat', 'sunk'])).toBe('closed');
  });
  it('closing only from open; ignores events that do not fit', () => {
    expect(run(['open', 'close'])).toBe('closed');
    expect(run(['open', 'confirm', 'close'])).toBe('solidify');
    expect(run(['confirm'])).toBe('closed');
    expect(run(['solidified'], 'open')).toBe('open');
    expect(run(['open'], 'chat')).toBe('chat');
  });
  it('a chat that cannot start sends the friend back down', () => {
    expect(run(['leftChat'], 'rising')).toBe('sinking');
  });
  it('the whole summon takes about 1.4 s; light shorter; reduced effects instant', () => {
    expect(totalSummonS(summonTimes(false, false))).toBeCloseTo(1.4);
    expect(totalSummonS(summonTimes(true, false))).toBeLessThan(1);
    expect(totalSummonS(summonTimes(false, true))).toBe(0);
  });
});

describe('summon pad: place', () => {
  it('stands diagonally to the sofa\'s right: ~25-45 deg off its forward axis, outside the cloud ring, clear of the table, the sofa box and the seat approach', () => {
    const d = Math.hypot(PAD.x, PAD.z), ang = (Math.atan2(PAD.x, PAD.z) * 180) / Math.PI;
    expect(PAD.x).toBeGreaterThan(0); expect(ang).toBeGreaterThan(25); expect(ang).toBeLessThan(45);
    expect(d).toBeGreaterThan(2.3 + PAD.r + 0.2); // outside the cloud ring, with a gap
    expect(Math.hypot(PAD.x - 1.2, PAD.z - 1.05)).toBeGreaterThan(0.3 + PAD.r + 0.5); // the side table (sofa B)
    expect(PAD.x - PAD.r).toBeGreaterThan(1.55 - 0.4); expect(PAD.z - PAD.r).toBeGreaterThan(1.15); // not on the sofa's box
    expect(PAD.z - PAD.r).toBeGreaterThan(1.45); // not on the front seat approach (z 1.45)
    expect(PAD.z + PAD.r).toBeLessThan(5.17 - 0.8); // north of the player's start
    expect(PAD.x + PAD.r + PORTRAIT_PAN).toBeLessThan(4); // not far off to the side
    expect(onPad(PAD.x, PAD.z)).toBe(true); expect(onPad(PAD.x + 2, PAD.z)).toBe(false);
  });
  it('friend anchors are pushed off the pad', () => {
    const H = 2.9;
    const a = avoidPad(PAD.x * H + 0.2, PAD.z * H, 0.5, H);
    expect(Math.hypot(a.ax - PAD.x * H, a.az - PAD.z * H)).toBeGreaterThan(PAD.r * H + 0.5);
    expect(avoidPad(-40, 0, 1, H)).toEqual({ ax: -40, az: 0 });
  });
});

describe('summon pad: the shell sequence', () => {
  const run = (evs: string[], from: SummonPhase = 'closed' as SummonPhase, shell = true) => evs.reduce((p, t) => reduceSummon(p as SummonPhase, { type: t } as never, shell), from as SummonPhase);
  it('shell: confirm -> closing -> hold -> rising (opening + burst) -> chat; others skip the shut', () => {
    expect(run(['open', 'confirm'])).toBe('closing');
    expect(run(['open', 'confirm', 'lidShut'])).toBe('hold');
    expect(run(['open', 'confirm', 'lidShut', 'held'])).toBe('rising');
    expect(run(['open', 'confirm', 'lidShut', 'held', 'risen'])).toBe('chat');
    expect(run(['open', 'confirm'], 'closed', false)).toBe('solidify');
  });
  it('no double taps: confirm only works from open; the shut phases ignore everything else but leaving', () => {
    expect(run(['confirm'], 'closing')).toBe('closing'); expect(run(['close'], 'hold')).toBe('hold'); expect(run(['open'], 'hold')).toBe('hold');
    expect(run(['held'], 'closing')).toBe('closing'); expect(run(['lidShut'], 'open')).toBe('open');
    expect(run(['leftChat'], 'hold')).toBe('sinking'); expect(run(['leftChat', 'sunk'], 'chat')).toBe('closed');
  });
  it('timing: about 0.4 + 0.15 + 0.8; light: no shut, a short open; reduced: instant', () => {
    const t = summonTimes(false, false, true);
    expect(t.closing).toBeGreaterThanOrEqual(0.35); expect(t.closing).toBeLessThanOrEqual(0.45); expect(t.hold).toBeCloseTo(0.15);
    expect(totalSummonS(t)).toBeCloseTo(1.35);
    const l = summonTimes(true, false, true); expect(l.closing).toBe(0); expect(l.hold).toBe(0); expect(l.rise).toBeLessThan(0.5);
    expect(totalSummonS(summonTimes(false, true, true))).toBe(0);
    expect(summonTimes(false, false, false).closing).toBe(0);
  });
  it('the lid: idle a little open, wide open while picking, shuts through closing, stays shut in the hold, opens as the burst starts, closes again when the friend sinks', () => {
    expect(lidAmount('closed', 0, 0)).toBe(LID_IDLE);
    expect(lidAmount('open', 0, 1)).toBe(1); expect(lidAmount('open', 0, 0)).toBe(LID_IDLE);
    expect(lidAmount('closing', 0, 1)).toBe(1); expect(lidAmount('closing', 1, 1)).toBe(0); expect(lidAmount('hold', 0.5, 1)).toBe(0);
    expect(lidAmount('rising', 0, 1)).toBe(0); expect(lidAmount('rising', 0.3, 1)).toBeGreaterThan(0.2); expect(lidAmount('rising', 0.6, 1)).toBe(1); expect(lidAmount('chat', 0, 1)).toBe(1);
    expect(lidAmount('sinking', 0.2, 1)).toBe(1); expect(lidAmount('sinking', 1, 1)).toBe(0);
    let prev = 1; for (let i = 0; i <= 20; i++) { const v = lidAmount('closing', i / 20, 1); expect(v).toBeLessThanOrEqual(prev + 1e-9); prev = v; }
  });
  it('which pads are shells', () => { expect([1, 2, 3, 4, 5, 6, 7, 8, 9].filter((v) => isShell(v as never))).toEqual([5, 7, 8, 9]); expect(padVariantFrom('5b')).toBe(7); expect(padVariantFrom('5c')).toBe(8); expect(padVariantFrom('5a')).toBe(5); });
});

describe('summon pad: what may be seen in each phase', () => {
  const phases: SummonPhase[] = ['closed', 'open', 'solidify', 'closing', 'hold', 'rising', 'chat', 'sinking'];
  it('shell pads: cards only while the picker is up and through the first part of the shut; the real friend only from the opening on', () => {
    const t = Object.fromEntries(phases.map((p) => [p, visibility(p, true)]));
    expect(phases.filter((p) => t[p].cards)).toEqual(['open', 'closing']);
    expect(phases.filter((p) => t[p].friend)).toEqual(['rising', 'chat', 'sinking']);
    expect(t.hold).toEqual({ cards: false, friend: false }); expect(t.closing.friend).toBe(false);
  });
  it('other pads keep the solid card through the solidify', () => {
    expect(visibility('solidify', false).cards).toBe(true); expect(visibility('solidify', true).cards).toBe(false);
    expect(visibility('hold', false).cards).toBe(false);
  });
  it('the card alpha: 1 while open, gone by CARD_GONE of the shut (before the lid is over it), 0 in the hold and after, never a jump at the boundaries', () => {
    expect(cardAlpha('open', true, 0)).toBe(1); expect(cardAlpha('closing', true, 0)).toBe(1);
    expect(cardAlpha('closing', true, CARD_GONE)).toBe(0); expect(cardAlpha('closing', true, 1)).toBe(0);
    for (const p of ['hold', 'rising', 'chat', 'sinking', 'closed'] as SummonPhase[]) expect(cardAlpha(p, true, 0.5)).toBe(0);
    let prev = 1; for (let i = 0; i <= 40; i++) { const a = cardAlpha('closing', true, i / 40); expect(a).toBeLessThanOrEqual(prev + 1e-9); expect(prev - a).toBeLessThan(0.2); prev = a; }
  });
  it('an exhaustive walk of the shell sequence at 60 fps never shows a card or the friend where the table forbids it', () => {
    const t = summonTimes(false, false, true); let ph: SummonPhase = 'open', el = 0;
    ph = reduceSummon(ph, { type: 'confirm' }, true);
    const seen: string[] = [];
    for (let f = 0; f < 60 * 4; f++) {
      el += 1 / 60;
      const lim = ph === 'closing' ? t.closing : ph === 'hold' ? t.hold : ph === 'rising' ? t.rise : 99;
      if (el >= lim) { const nx = reduceSummon(ph, { type: ph === 'closing' ? 'lidShut' : ph === 'hold' ? 'held' : 'risen' } as never, true); if (nx !== ph) { ph = nx; el = 0; } }
      const prog = ph === 'closing' ? el / t.closing : 1;
      const v = visibility(ph, true), a = cardAlpha(ph, true, prog);
      if (!v.cards) expect(a).toBe(0);
      seen.push(`${ph}:${v.cards ? 'C' : '-'}${v.friend ? 'F' : '-'}`);
    }
    expect([...new Set(seen)]).toEqual(['closing:C-', 'hold:--', 'rising:-F', 'chat:-F']);
  });
});

describe('summon pad: the portrait first view', () => {
  it('a narrow screen pans right, a wide one does not; the hero starts a little right of the centre line', () => {
    expect(isPortraitView(390, 844)).toBe(true); expect(isPortraitView(1180, 820)).toBe(false); expect(isPortraitView(820, 1180)).toBe(true);
    expect(PORTRAIT_PAN).toBeGreaterThan(0); expect(START_X).toBeGreaterThanOrEqual(0); expect(START_X).toBeLessThan(1);
  });
});

describe('summon pad: shell yaw and the pad burst', () => {
  it('the shell is turned 20-30 degrees so its back angles toward the sofa (the pad\'s left); other pads are not turned', () => {
    const deg = (PAD_YAW * 180) / Math.PI;
    expect(deg).toBeGreaterThanOrEqual(20); expect(deg).toBeLessThanOrEqual(30);
    const bx = -Math.sin(PAD_YAW), bz = -Math.cos(PAD_YAW);
    expect(bx).toBeLessThan(0); expect(bz).toBeLessThan(0);
    for (const v of [5, 7, 8, 9] as const) expect(padYaw(v)).toBe(PAD_YAW);
    for (const v of [1, 2, 3, 4, 6] as const) expect(padYaw(v)).toBe(0);
  });
  it('the burst: five pastel colours, big at the opening, a calmer one later, lighter in light mode', () => {
    expect(PAD_BURST.palette.length).toBe(5);
    for (const c of PAD_BURST.palette) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    expect(PAD_BURST.open.count).toBeGreaterThan(PAD_BURST.calm.count); expect(PAD_BURST.openLight.count).toBeLessThan(PAD_BURST.open.count);
    expect(PAD_BURST.calmAt).toBeGreaterThan(0.2); expect(PAD_BURST.calmAt).toBeLessThan(0.7);
  });
});
describe('summon pad: the mock source lists friends and groups only', () => {
  it('drops the Bati thread, starts with the most recent friend', async () => {
    const now = Date.now();
    const th = (id: string, type: string, at: number, members: { userId: string; displayName: string }[] = [], name: string | null = null) => ({ id, type, name, members: members.map((m) => ({ ...m, memberColor: null, headVersion: null, gone: false, role: 'member' })), memberCount: members.length, lastMessage: { id: 'm' + id, seq: '1', senderId: null, kind: 'text', preview: '', createdAt: new Date(at).toISOString(), deleted: false }, sortAt: new Date(at).toISOString(), unread: 0, muted: false, rev: '1' });
    const api = {
      threads: async () => ({ items: [th('t0', 'bati', now - 10), th('t1', 'dm', now - 5000, [{ userId: 'f1', displayName: 'ミオ' }]), th('t2', 'dm', now - 9000, [{ userId: 'f2', displayName: 'ハル' }])], nextCursor: null, unreadTotal: 0, rev: '1' }),
      ring: async () => ({ items: [], nextCursor: null, unreadTotal: 0 }),
    };
    const r = await mockSummonSource(api as never, (id) => id).list({ limit: 12 });
    expect(r.items.map((e) => e.id)).toEqual(['f1', 'f2']);
    expect(r.items.some((e) => (e.kind as string) === 'bati')).toBe(false);
  });
  it('the carousel starts on the most recent FRIEND, even when a group is more recent', () => {
    expect(startIndex([E('g', 9, 'group'), E('f', 8), E('h', 7)])).toBe(1);
    expect(startIndex([E('f', 8)])).toBe(0); expect(startIndex([E('g', 9, 'group')])).toBe(0); expect(startIndex([])).toBe(0);
  });
});

describe('summon pad: a solid obstacle', () => {
  const HERO_H = 2.9, hr = 0.31;
  const col: Solid = { x: PAD.x * HERO_H, z: PAD.z * HERO_H, yaw: 0, half: 0, r: padColliderR(hr) * HERO_H };
  it('the collider covers the bowl (the clam\'s outer radius is 1.15 x the pad radius) plus the walker', () => {
    expect(PAD_BODY).toBeGreaterThanOrEqual(1.15); expect(padColliderR(hr)).toBeCloseTo(PAD.r * PAD_BODY + hr);
    expect(padColliderR(hr)).toBeGreaterThan(PAD.r * 1.15 + 0.2);
  });
  it('a hero driven straight at the pad centre from 8 directions for 5 s never gets inside, and slides along the rim', () => {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2; let x = col.x + Math.cos(a) * 9, z = col.z + Math.sin(a) * 9, minD = 99;
      for (let f = 0; f < 300; f++) {
        const dx = col.x - x, dz = col.z - z, d = Math.hypot(dx, dz) || 1, sp = 7.5 / 60;
        x += (dx / d) * sp; z += (dz / d) * sp + (k % 2 ? 0.01 : -0.01); // a hair of sideways drift so a dead-centre hit still slides
        const q = pushOutOf(col, x, z); if (q) { x = q.x; z = q.z; }
        minD = Math.min(minD, Math.hypot(x - col.x, z - col.z));
      }
      expect(minD).toBeGreaterThanOrEqual(col.r - 1e-6);
    }
  });
  it('a teleport or start inside the pad is pushed out to the rim on the next step (dead centre goes out the front)', () => {
    const q = pushOutOf(col, col.x + 0.2, col.z - 0.1)!; expect(Math.hypot(q.x - col.x, q.z - col.z)).toBeCloseTo(col.r);
    const c = pushOutOf(col, col.x, col.z)!; expect(c.z).toBeGreaterThan(col.z);
    expect(pushOutOf(col, col.x + col.r + 0.5, col.z)).toBeNull();
  });
  it('a point (a dash target, Bati\'s follow spot) inside the pad is clamped to the rim, one outside is untouched', () => {
    const r = padColliderR(hr);
    const q = outsidePad(PAD.x + 0.1, PAD.z + 0.1, r); expect(Math.hypot(q.x - PAD.x, q.z - PAD.z)).toBeCloseTo(r);
    expect(outsidePad(PAD.x + r + 1, PAD.z, r)).toEqual({ x: PAD.x + r + 1, z: PAD.z });
    expect(outsidePad(PAD.x, PAD.z, r).z).toBeGreaterThan(PAD.z);
  });
  it('the table and the sofa do not overlap the collider (nobody is trapped), and the hero\'s step-aside spot is outside it', () => {
    expect(Math.hypot(PAD.x - 1.2, PAD.z - 1.05)).toBeGreaterThan(padColliderR(hr) + 0.3 + 0.3);
    expect(Math.hypot(PAD.heroSpot.x, PAD.heroSpot.z)).toBeGreaterThan(padColliderR(hr));
  });
  it('the proximity trigger: close to the rim counts, far does not; the dwell is short', () => {
    const r = padColliderR(hr);
    expect(nearPadRim(PAD.x, PAD.z + r + 0.3, hr)).toBe(true); expect(nearPadRim(PAD.x, PAD.z + r + 1.5, hr)).toBe(false);
    expect(RIM_DWELL).toBeGreaterThanOrEqual(0.3); expect(RIM_DWELL).toBeLessThanOrEqual(0.6);
  });
});
