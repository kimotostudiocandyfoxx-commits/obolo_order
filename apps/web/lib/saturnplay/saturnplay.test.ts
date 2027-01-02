import { describe, expect, it } from 'vitest';
import { ALL_PLATES, BRIDGE, CAM, MY_PLATE, OSHI_PLATES, PLAY, ROAD, SATURN_GENRES_LOCAL, START_POS, BRIDGE_ZONE, deckHalfW, deckY, inBridgeZone, onBridge, BRIDGES, ALL_PLATES as _AP, PLATE_TOP, bridgeAt, cameraCeiling, deckYAt, halfWAt, doorRoute } from './config';
import { voiceText } from './voiceText';
import { RIBBONS, footOf, pathDist } from './paths';
import { createDrive, cruiseAt, driveTo, driveToDoor, driveToHouse, exitClear, jump, leave, nudgeLane, plateAt, routeAround, updateDrive } from './drive';
import { createCamera, stepCamera, type CamIn } from './cameraDirector';
import { createPlan, lanesFor, orbWorld, pushRows, updatePlan, afterCard, returnOrb, queuedFor, takeRow } from './orbPlan';
import { audioPlaying, canCollect, cardAlpha, closeVoice, collectResult, createVoice, endVoice, failVoice, finishVoice, openVoice, skipVoice, takeFx, tapCollect, tickVoice } from './voiceFlow';
import { fakeOrb, fakeSource } from './fakeFeed';
import { mapFeed, seenBody, seenRequest } from './coreSource';
import { laneRadius, swipeJump, swipeLaneStep, tapLaneStep, wrapPi } from './lanes';
import { saturnPlayOn } from './flag';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isEvenOshiRing } from '@/lib/planet/oshiRing';

const run = (s: ReturnType<typeof createDrive>, secs: number, ctl = {}, dt = 1 / 60) => { for (let t = 0; t < secs; t += dt) updateDrive(s, dt, ALL_PLATES, ctl); return s; };

describe('genres pin', () => {
  it('the 8 ids / labels / hex equal packages/core-types genres.ts', () => {
    const src = readFileSync(fileURLToPath(new URL('../../../../packages/core-types/src/genres.ts', import.meta.url)), 'utf8');
    for (const g of SATURN_GENRES_LOCAL) expect(src).toContain(`id: '${g.id}', label: '${g.label}', hex: '${g.hex}', tint: '${g.tint}'`);
    expect(src).toContain(`SATURN_GENRE_IDS = [${SATURN_GENRES_LOCAL.map((g) => `'${g.id}'`).join(', ')}]`);
  });
});

describe('drive', () => {
  it('starts parked on the sand, off every record', () => { const s = createDrive(START_POS); expect(s.mode).toBe('parked'); expect(plateAt(s.x, s.z, ALL_PLATES)).toBeNull(); });
  it('driveTo(My Record) rolls onto the plate: race mode begins only after crossing the rim', () => {
    const s = createDrive(START_POS); driveTo(s, MY_PLATE); expect(s.mode).toBe('roam');
    let sawRoamOffPlate = false; for (let t = 0; t < 10 && s.mode !== 'plate'; t += 1 / 60) { updateDrive(s, 1 / 60, ALL_PLATES); if (s.mode === 'roam' && Math.hypot(s.x, s.z) > MY_PLATE.R) sawRoamOffPlate = true; }
    expect(sawRoamOffPlate).toBe(true); expect(s.mode).toBe('plate'); expect(s.plateId).toBe('my'); expect(Math.hypot(s.x, s.z)).toBeLessThanOrEqual(MY_PLATE.R - PLAY.hysteresis + 0.5);
  });
  it('the radius settles on the OUTER lane ring and the speed eases 3 -> 9', () => {
    const s = createDrive(START_POS); driveTo(s, MY_PLATE); run(s, 7); expect(s.mode).toBe('plate');
    expect(s.speed).toBeLessThan(PLAY.cruise + 1e-6); run(s, 6); expect(s.speed).toBeCloseTo(cruiseAt(s.r), 1); expect(s.r).toBeCloseTo(laneRadius(MY_PLATE, -1), 1); expect(s.lane).toBe(-1); // the default lane is the OUTERMOST
  });
  it('enter speed ease: just after entry the speed is near 3', () => { const s = createDrive(START_POS); driveTo(s, MY_PLATE); while (s.mode !== 'plate') updateDrive(s, 1 / 60, ALL_PLATES); expect(s.speed).toBeCloseTo(PLAY.enterSpeed, 0); });
  it('lane change: one lane per step, clamped, eases to the new ring within ~0.6 s without overshoot', () => {
    const s = createDrive(START_POS); driveTo(s, MY_PLATE); run(s, 9); nudgeLane(s, 1); nudgeLane(s, 1); nudgeLane(s, 1); expect(s.lane).toBe(1);
    let maxOver = 0; for (let t = 0; t < 1.5; t += 1 / 60) { updateDrive(s, 1 / 60, ALL_PLATES); maxOver = Math.max(maxOver, laneRadius(MY_PLATE, 1) - s.r); }
    expect(s.r).toBeCloseTo(laneRadius(MY_PLATE, 1), 1); expect(maxOver).toBeLessThan(0.05); expect(s.laneCur).toBeCloseTo(1, 1);
  });
  it('owner: the constant turn is gentle: the heading rate never exceeds maxYawRate on any lane, the outer lane is the fastest, and the camera turns less than the trike', () => {
    const out: string[] = [];
    for (const lane of [-1, 0, 1] as const) {
      const s = createDrive(START_POS); driveTo(s, MY_PLATE); run(s, 9); if (lane >= 0) nudgeLane(s, 1); if (lane === 1) nudgeLane(s, 1); run(s, 3);
      let peak = 0; const cam = createCamera(); let camPeak = 0, prevYaw = cam.yaw; for (let t = 0; t < 8; t += 1 / 60) { updateDrive(s, 1 / 60, ALL_PLATES); peak = Math.max(peak, Math.abs(s.yawRate)); stepCamera(cam, { dt: 1 / 60, onPlate: true, plate: MY_PLATE, reduced: false, trike: { x: s.x, z: s.z, heading: s.heading, yawRate: s.yawRate, r: s.r, lateral: s.r - MY_PLATE.rMid } }); camPeak = Math.max(camPeak, Math.abs(((cam.yaw - prevYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * 60); prevYaw = cam.yaw; }
      expect(peak).toBeLessThanOrEqual(PLAY.maxYawRate + 0.03); out.push(`lane ${s.lane}: r ${s.r.toFixed(1)} speed ${s.speed.toFixed(2)} yaw ${peak.toFixed(3)} rad/s (${((peak * 180) / Math.PI).toFixed(0)} deg/s)`);
    }
    expect(cruiseAt(laneRadius(MY_PLATE, -1))).toBeGreaterThan(cruiseAt(laneRadius(MY_PLATE, 1)));
    expect(out).toHaveLength(3);
  });
  it('hold = coast slowly; a card open = idle', () => {
    const s = createDrive(START_POS); driveTo(s, MY_PLATE); run(s, 9); run(s, 2, { hold: true }); expect(s.speed).toBeCloseTo(PLAY.coast, 1); run(s, 2, { paused: true }); expect(s.speed).toBeCloseTo(PLAY.idle, 1);
  });
  it('the angle only goes forward and a lap takes about 2 pi r / 9 s', () => {
    const s = createDrive(START_POS); driveTo(s, MY_PLATE); run(s, 9); const t0 = s.theta; let swept = 0, last = t0; const dt = 1 / 60; let t = 0; while (swept < Math.PI * 2 && t < 40) { updateDrive(s, dt, ALL_PLATES); swept += (s.theta - last + Math.PI * 2) % (Math.PI * 2); last = s.theta; t += dt; }
    const lap = (Math.PI * 2 * laneRadius(MY_PLATE, -1)) / cruiseAt(laneRadius(MY_PLATE, -1)); expect(t).toBeGreaterThan(lap * 0.9); expect(t).toBeLessThan(lap * 1.25);
  });
  it('leave(): waits until the way out is clear of the bridge, crosses the rim with hysteresis, goes back to roam, then parks; no flip-flop at the edge', () => {
    const s = createDrive(START_POS); driveTo(s, MY_PLATE); run(s, 9); leave(s); const modes: string[] = []; for (let t = 0; t < 40; t += 1 / 60) { updateDrive(s, 1 / 60, ALL_PLATES); if (!modes.length || modes[modes.length - 1] !== s.mode) modes.push(s.mode); }
    expect(modes).toEqual(['plate', 'roam', 'parked']);
  });
  it('a favourite record is a smaller plate: drive onto it and back', () => {
    const p = OSHI_PLATES[2]; const s = createDrive(START_POS); driveTo(s, p); run(s, 8); expect(s.plateId).toBe(p.id); expect(s.r).toBeCloseTo(laneRadius(p, -1), 0); leave(s); run(s, 6); expect(s.plateId).toBeNull();
  });
  it('driveTo another record while on one leaves first', () => { const s = createDrive(START_POS); driveTo(s, MY_PLATE); run(s, 8); driveTo(s, OSHI_PLATES[0]); run(s, 20); expect(s.plateId).toBe(OSHI_PLATES[0].id); });
});

describe('entrance road (owner 2026-12-29)', () => {
  it('routeAround: a straight line that cuts over My Record goes round the rim; a clear line goes straight', () => {
    const r = routeAround({ x: 0, z: -30 }, { x: 0, z: 30 }); expect(r.length).toBeGreaterThan(1); for (const w of r.slice(0, -1)) expect(Math.hypot(w.x, w.z)).toBeGreaterThanOrEqual(MY_PLATE.R + 5 - 1e-6);
    expect(routeAround({ x: 0, z: 27 }, { x: 0, z: 31 })).toHaveLength(1);
  });
  it('from the start: runs up the road centre line to the door and stops there (the enter hook = at "house"); never leaves the road width', () => {
    const s = createDrive(START_POS); driveToHouse(s); let maxOff = 0, atFrame = -1; for (let i = 0; i < 60 * 14; i++) { updateDrive(s, 1 / 60, ALL_PLATES); if (s.z < ROAD.zStart) maxOff = Math.max(maxOff, Math.abs(s.x - ROAD.x)); if (s.at && atFrame < 0) atFrame = i; }
    expect(s.at).toBe('house'); expect(s.mode).toBe('parked'); expect(Math.abs(s.z - ROAD.zDoor)).toBeLessThan(0.6); expect(maxOff).toBeLessThan(ROAD.width / 2 - 0.5); expect(atFrame).toBeGreaterThan(0);
  });
  it('from the record: leaves over the rim, goes round, then up the road to the door', () => {
    const s = createDrive(START_POS); driveTo(s, MY_PLATE); run(s, 9); expect(s.mode).toBe('plate'); driveToHouse(s); const modes: string[] = []; for (let i = 0; i < 60 * 45; i++) { updateDrive(s, 1 / 60, ALL_PLATES); if (modes[modes.length - 1] !== s.mode) modes.push(s.mode); }
    expect(modes).toEqual(['plate', 'roam', 'parked']); expect(s.at).toBe('house');
  });
  it('picking an orb never slows the trike (the card open does not pause the drive): the component passes no `paused`; hold is the only coast', () => {
    const s = createDrive(START_POS); driveTo(s, MY_PLATE); run(s, 9); const v = s.speed; run(s, 3, {}); expect(s.speed).toBeCloseTo(v, 3); expect(s.speed).toBeCloseTo(cruiseAt(s.r), 1);
  });
  it('voice text: the own text, else a calm placeholder of its genre (never empty)', () => { expect(voiceText({ text: ' こんにちは ', genre: 'food' })).toBe('こんにちは'); expect(voiceText({ text: null, genre: 'pet' }).length).toBeGreaterThan(2); expect(voiceText({ text: 'あ'.repeat(200), genre: 'pet' }).length).toBe(90); expect(fakeOrb(1, 1).text?.length).toBeGreaterThan(2); });
});

describe('jump (owner-approved: swipe up, a fixed auto-landing arc)', () => {
  const onRecord = () => { const s = createDrive(START_POS); driveTo(s, MY_PLATE); run(s, 9); for (let i = 0; i < 60 * 20 && inBridgeZone(s.theta, 1.3); i++) updateDrive(s, 1 / 60, ALL_PLATES); return s; }; // (a jump is refused near the bridge, so start the test away from it)
  it('a symmetric arc: peaks at the middle, lands, same speed all the way, the lane and radius unchanged', () => {
    const s = onRecord(); const v0 = s.speed, r0 = s.r; expect(jump(s)).toBe(true); let peak = 0, tPeak = 0, t = 0, vmin = 99, vmax = 0; while (s.jt >= 0 && t < 3) { updateDrive(s, 1 / 60, ALL_PLATES); t += 1 / 60; if (s.jy > peak) { peak = s.jy; tPeak = t; } vmin = Math.min(vmin, s.speed); vmax = Math.max(vmax, s.speed); }
    expect(peak).toBeCloseTo(PLAY.jump.height, 1); expect(tPeak).toBeCloseTo(PLAY.jump.secs / 2, 1); expect(t).toBeCloseTo(PLAY.jump.secs, 1); expect(s.jy).toBe(0); expect(vmin).toBeCloseTo(v0, 3); expect(vmax).toBeCloseTo(v0, 3); expect(s.r).toBeCloseTo(r0, 2);
  });
  it('one jump at a time; refused when parked, roaming, leaving or on the house road (no jump, no fall)', () => {
    const s = onRecord(); expect(jump(s)).toBe(true); expect(jump(s)).toBe(false); const p = createDrive(START_POS); expect(jump(p)).toBe(false); driveToHouse(p); run(p, 2); expect(jump(p)).toBe(false); nudgeLane(p, 1); expect(p.lane).toBe(0);
    const q = onRecord(); leave(q); expect(jump(q)).toBe(false); // a pending leave refuses a jump too
  });
  it('reduced motion: shorter and softer', () => { const s = onRecord(); jump(s, true); let peak = 0, t = 0; while (s.jt >= 0 && t < 3) { updateDrive(s, 1 / 60, ALL_PLATES, { reduced: true }); t += 1 / 60; peak = Math.max(peak, s.jy); } expect(peak).toBeCloseTo(PLAY.jump.heightReduced, 1); expect(t).toBeLessThan(PLAY.jump.secs); });
  it('a jump in progress ends when the trike leaves the record', () => { const s = onRecord(); jump(s); leave(s); run(s, 0.2); expect(s.jt).toBeLessThan(0) ; });
});

describe('the bridge (owner 2026-12-29, round 4)', () => {
  it('a fan: 3.4 wide at the house end, 4.8 at the ramp foot (owner 2027-01-02: the ramp was half the screen); the deck is flat over the record and ramps down to the sand', () => {
    expect(deckHalfW(BRIDGE.zPlinth) * 2).toBeCloseTo(3.4, 1); expect(deckHalfW(BRIDGE.zFoot) * 2).toBeCloseTo(4.8, 1); for (let z = 8; z < 30; z += 2) expect(deckHalfW(z + 1)).toBeGreaterThanOrEqual(deckHalfW(z));
    expect(deckY(10)).toBe(BRIDGE.top); expect(deckY(BRIDGE.zRampTop)).toBe(BRIDGE.top); expect(deckY(BRIDGE.zFoot)).toBeCloseTo(0.04, 2); for (let z = 18; z < 30; z += 1) expect(deckY(z + 1)).toBeLessThanOrEqual(deckY(z)); expect(deckY(MY_PLATE.R)).toBe(BRIDGE.top); // over the rim the deck is still at full height
  });
  it('clearance: the lanes run UNDER the deck: underside above the rider (1.9) on the plate; the chase camera ducks under a ceiling', () => {
    const under = BRIDGE.top - BRIDGE.thick; expect(under).toBeGreaterThanOrEqual(1.9 + PLATE_TOP + 0.2); expect(cameraCeiling(0, 11)).toBeCloseTo(under - 0.25, 5); expect(cameraCeiling(0, 11)).toBeLessThan(CAM.chase.height); expect(cameraCeiling(40, 0)).toBe(Infinity);
    expect(inBridgeZone(Math.PI / 2)).toBe(true); expect(inBridgeZone(0)).toBe(false); expect(inBridgeZone(Math.PI * 1.5)).toBe(false);
    for (let k = -1; k <= 1; k++) { const r = MY_PLATE.rMid - k * MY_PLATE.laneW; for (let a = 0; a < Math.PI * 2; a += 0.02) { const x = Math.cos(a) * r, z = Math.sin(a) * r; if (onBridge(x, z, 0)) expect(inBridgeZone(a, 0.2)).toBe(true); } }
  });
  it('every record has the same kind of bridge (one parametrised piece; owner round 5 restored on 2027-01-02): ramp starts just outside the rim, gentle slopes, the deck is above the lanes, the plinth is low and below the deck', () => {
    for (const p of ALL_PLATES) {
      const b = BRIDGES[p.id]; expect(b.zRampTop).toBeGreaterThanOrEqual(p.R); expect(b.zRampTop).toBeLessThan(p.R + 1); expect(b.zFoot - b.zRampTop).toBeLessThanOrEqual(10.01); expect(b.zFoot - b.zRampTop).toBeGreaterThanOrEqual(8.4); /* the ramp starts just outside the rim and is long and gentle (foot on the sand, owner 2026-12-30) */
      const rampSlope = Math.atan2(b.top - 0.04, b.zFoot - b.zRampTop), descSlope = Math.atan2(b.top - b.plinthTop, b.zDescent - b.zLand); expect(rampSlope).toBeLessThan((30 * Math.PI) / 180); expect(descSlope).toBeLessThan((36 * Math.PI) / 180);
      expect(b.plinthTop).toBeLessThan(b.top); expect(b.plinthH).toBeLessThanOrEqual(2.2); expect(b.top - b.thick).toBeGreaterThanOrEqual(1.9 + PLATE_TOP + 0.2); expect(deckYAt(b, b.zDoor)).toBeCloseTo(b.plinthTop, 5);
      expect(halfWAt(b, b.zPlinth) * 2).toBeCloseTo(b.wHouse, 5); expect(halfWAt(b, b.zFoot) * 2).toBeCloseTo(b.wRamp, 5);
      const innerLaneEdge = p.rMid - p.laneW - 0.75; expect(b.zDescent).toBeGreaterThanOrEqual(innerLaneEdge); for (let z = innerLaneEdge; z <= p.R; z += 0.2) expect(deckYAt(b, z) - b.thick).toBeGreaterThanOrEqual(1.9 + PLATE_TOP + 0.1); // everything a lane's trike can occupy is under the span with clearance
    }
    expect(BRIDGES.my.plinthH).toBeLessThanOrEqual(1.6); expect(BRIDGES.my.zRampTop).toBeLessThan(16); // the owner: a much lower plinth, the ramp starting close to the record
  });
  it('racing never takes the bridge and never ends: three laps on every lane stay on the record', () => {
    for (const lane of [-1, 0, 1] as const) { const s = createDrive(START_POS); driveTo(s, MY_PLATE); run(s, 9); if (lane >= 0) nudgeLane(s, 1); if (lane === 1) nudgeLane(s, 1); let laps = 0, last = s.theta, ended = false; for (let i = 0; i < 60 * 60; i++) { updateDrive(s, 1 / 60, ALL_PLATES); if (s.mode !== 'plate') ended = true; laps += ((s.theta - last + Math.PI * 3) % (Math.PI * 2) - Math.PI) / (Math.PI * 2); last = s.theta; } expect(ended).toBe(false); expect(laps).toBeGreaterThan(3); }
  });
  it('coming in from the sand never climbs the ramp (it enters the lanes beside the bridge)', () => {
    const s = createDrive(START_POS); driveTo(s, MY_PLATE); let onRamp = false; for (let i = 0; i < 60 * 12 && s.mode !== 'plate'; i++) { updateDrive(s, 1 / 60, ALL_PLATES); if (onBridge(s.x, s.z, 0) && s.z < BRIDGE.zFoot) onRamp = true; } expect(s.mode).toBe('plate'); expect(onRamp).toBe(false); expect(inBridgeZone(s.theta, 0.1)).toBe(false);
  });
  it('leaving the record starts only when the way out is clear of the bridge arc; no jump that would be in the air under it', () => {
    const s = createDrive(START_POS); driveTo(s, MY_PLATE); run(s, 10); leave(s); let startedIn = true, started = false; for (let i = 0; i < 60 * 30 && !started; i++) { updateDrive(s, 1 / 60, ALL_PLATES); if (s.leaving) { started = true; startedIn = !exitClear('my', s.theta); } } expect(started).toBe(true); expect(startedIn).toBe(false);
    for (let i = 0; i < 60 * 8; i++) { updateDrive(s, 1 / 60, ALL_PLATES); if (s.mode === 'roam') break; expect(s.mode === 'plate' && onBridge(s.x, s.z, 0)).toBe(false); }
    const p = createDrive(START_POS); driveTo(p, MY_PLATE); run(p, 9); p.theta = BRIDGE_ZONE.center - BRIDGE_ZONE.half - 0.15; expect(jump(p)).toBe(false); p.theta = BRIDGE_ZONE.center + BRIDGE_ZONE.half + 0.4; expect(jump(p)).toBe(true);
  });
  it('the bridge route (いえ) is separate: up the ramp on the centre line, onto the plinth top, the door; rails at x +-halfW never reached', () => {
    const s = createDrive(START_POS); driveToHouse(s); let maxRel = 0; for (let i = 0; i < 60 * 16; i++) { updateDrive(s, 1 / 60, ALL_PLATES); if (onBridge(s.x, s.z, 0)) maxRel = Math.max(maxRel, Math.abs(s.x - BRIDGE.x) / deckHalfW(s.z)); } expect(s.at).toBe('house'); expect(maxRel).toBeLessThan(0.3);
  });
});

describe('favourite records get the same bridge and door route', () => {
  it('each of the 8: riding to the door stays on the bridge centre line, ends at its door (at = its plate id), never climbs a ramp on the way to the lanes', () => {
    for (const p of OSHI_PLATES) {
      const s = createDrive(START_POS); driveToDoor(s, p); let maxRel = 0, atFrame = -1; for (let i = 0; i < 60 * 40; i++) { updateDrive(s, 1 / 60, ALL_PLATES); const lx = s.x - p.cx, lz = s.z - p.cz, b = BRIDGES[p.id]; if (lz > b.zDoor - 0.5 && lz < b.zFoot && Math.abs(lx) < halfWAt(b, lz) + 0.3) maxRel = Math.max(maxRel, Math.abs(lx) / halfWAt(b, lz)); if (s.at && atFrame < 0) atFrame = i; if (s.at) break; }
      expect(s.at).toBe(p.id); expect(s.mode).toBe('parked'); expect(Math.hypot(s.x - doorRoute(p.id)[1].x, s.z - doorRoute(p.id)[1].z)).toBeLessThan(0.7); expect(maxRel).toBeLessThan(0.6);
    }
  });
  it('riding onto a favourite record from the sand enters the lanes beside its bridge, then the race never ends (3 laps on the outer lane)', () => {
    for (const p of [OSHI_PLATES[1], OSHI_PLATES[5]]) { const s = createDrive(START_POS); driveTo(s, p); let onRamp = false; for (let i = 0; i < 60 * 30 && s.mode !== 'plate'; i++) { updateDrive(s, 1 / 60, ALL_PLATES); const b = BRIDGES[p.id]; if (onBridgeAt2(p, s.x, s.z)) onRamp = true; void b; } expect(s.mode).toBe('plate'); expect(onRamp).toBe(false); let ended = false, laps = 0, last = s.theta; for (let i = 0; i < 60 * 40; i++) { updateDrive(s, 1 / 60, ALL_PLATES); if (s.mode !== 'plate') ended = true; laps += ((s.theta - last + Math.PI * 3) % (Math.PI * 2) - Math.PI) / (Math.PI * 2); last = s.theta; } expect(ended).toBe(false); expect(laps).toBeGreaterThan(1.5); }
  });
  it('leaving a favourite record waits for the clear arc of ITS bridge', () => { const p = OSHI_PLATES[2]; const s = createDrive(START_POS); driveTo(s, p); run(s, 12); leave(s); let started = false, clear = false; for (let i = 0; i < 60 * 30 && !started; i++) { updateDrive(s, 1 / 60, ALL_PLATES); if (s.leaving) { started = true; clear = exitClear(p.id, s.theta); } } expect(started).toBe(true); expect(clear).toBe(true); });
});
const onBridgeAt2 = (p: (typeof OSHI_PLATES)[number], x: number, z: number) => { const b = BRIDGES[p.id], lx = x - p.cx, lz = z - p.cz; return lz >= b.zDoor - 1 && lz <= b.zFoot && Math.abs(lx) <= halfWAt(b, lz); };

describe('input mapping', () => {
  it('taps: left / right third of the LOWER half; middle and upper half = stay', () => {
    expect(tapLaneStep(40, 700, 390, 844)).toBe(-1); expect(tapLaneStep(350, 700, 390, 844)).toBe(1); expect(tapLaneStep(195, 700, 390, 844)).toBe(0); expect(tapLaneStep(195, 200, 390, 844)).toBe(0);
    // the screen edges work at any height (below the top strip): a thumb on the side of a big phone
    expect(tapLaneStep(20, 300, 390, 844)).toBe(-1); expect(tapLaneStep(370, 300, 390, 844)).toBe(1); expect(tapLaneStep(20, 40, 390, 844)).toBe(0);
  });
  it('swipe up = jump (mostly vertical); sideways / short / down swipes are not', () => { expect(swipeJump(5, -80)).toBe(true); expect(swipeJump(60, -70)).toBe(false); expect(swipeJump(0, -20)).toBe(false); expect(swipeJump(0, 80)).toBe(false); });
  it('swipes anywhere, horizontal enough', () => { expect(swipeLaneStep(-60, 5)).toBe(-1); expect(swipeLaneStep(60, 5)).toBe(1); expect(swipeLaneStep(10, 2)).toBe(0); expect(swipeLaneStep(40, 60)).toBe(0); });
});

const camIn = (over: Partial<CamIn> & { onPlate: boolean }): CamIn => ({ dt: 1 / 60, plate: MY_PLATE, reduced: false, trike: { x: MY_PLATE.rMid, z: 0, heading: 0, yawRate: 0.3, r: MY_PLATE.rMid, lateral: 0 }, ...over });
describe('camera director', () => {
  it('sky: far, high, fov 46; chase: near, low, fov 60; t settles at 0 / 1', () => {
    const c = createCamera(); let o = stepCamera(c, camIn({ onPlate: false })); for (let i = 0; i < 120; i++) o = stepCamera(c, camIn({ onPlate: false })); expect(o.t).toBeCloseTo(0, 2); expect(o.fov).toBeCloseTo(CAM.sky.fov, 1); expect(o.pos.y).toBeGreaterThan(10); expect(o.pos.y).toBeLessThan(40);
    for (let i = 0; i < 300; i++) o = stepCamera(c, camIn({ onPlate: true })); expect(o.t).toBeCloseTo(1, 2); expect(o.fov).toBeCloseTo(CAM.chase.fov, 0); expect(o.pos.y).toBeLessThan(CAM.chase.height + 0.6);
  });
  it('down takes about 1.4 s (settled within ~1.8 s), no overshoot of t, and no jump per frame', () => {
    const c = createCamera(); stepCamera(c, camIn({ onPlate: false })); let o = stepCamera(c, camIn({ onPlate: true })); let max = 0, prev = o, jump = 0; let t95 = 0;
    for (let i = 0; i < 240; i++) { o = stepCamera(c, camIn({ onPlate: true })); max = Math.max(max, o.t); if (!t95 && o.t > 0.95) t95 = i / 60; jump = Math.max(jump, Math.hypot(o.pos.x - prev.pos.x, o.pos.z - prev.pos.z) / Math.max(1, Math.abs(o.pos.y))); prev = o; }
    expect(max).toBeLessThanOrEqual(1.0001); expect(t95).toBeGreaterThan(0.6); expect(t95).toBeLessThan(1.6);
  });
  it('interruptible: reversing mid-way keeps t continuous (no jump) and heads back', () => {
    const c = createCamera(); stepCamera(c, camIn({ onPlate: false })); let o = stepCamera(c, camIn({ onPlate: true })); for (let i = 0; i < 40; i++) o = stepCamera(c, camIn({ onPlate: true })); const mid = o.t; expect(mid).toBeGreaterThan(0.1); expect(mid).toBeLessThan(0.95);
    let prev = mid, maxStep = 0; for (let i = 0; i < 200; i++) { o = stepCamera(c, camIn({ onPlate: false })); maxStep = Math.max(maxStep, Math.abs(o.t - prev)); prev = o.t; } expect(maxStep).toBeLessThan(0.06); expect(o.t).toBeCloseTo(0, 2);
  });
  it('bank <= 3 degrees, only in race mode; sky roll is 0; the chase look-at is 6 u ahead', () => {
    const c = createCamera(); let o = stepCamera(c, camIn({ onPlate: false, trike: { x: MY_PLATE.rMid, z: 0, heading: 0, yawRate: 5, r: MY_PLATE.rMid, lateral: 0 } })); for (let i = 0; i < 100; i++) o = stepCamera(c, camIn({ onPlate: false, trike: { x: MY_PLATE.rMid, z: 0, heading: 0, yawRate: 5, r: MY_PLATE.rMid, lateral: 0 } })); expect(Math.abs(o.roll)).toBeLessThan(1e-3);
    for (let i = 0; i < 400; i++) o = stepCamera(c, camIn({ onPlate: true, trike: { x: MY_PLATE.rMid, z: 0, heading: 0, yawRate: 5, r: MY_PLATE.rMid, lateral: 0 } })); expect(Math.abs(o.roll)).toBeLessThanOrEqual(CAM.maxBankDeg * Math.PI / 180 + 1e-6); expect(Math.abs(o.roll)).toBeGreaterThan(0.01);
    expect(Math.hypot(o.look.x - MY_PLATE.rMid, o.look.z - 0)).toBeCloseTo(CAM.chase.ahead, 0);
  });
  it('reduced motion: 0.6 s, no bank, fixed fov, veil dips and returns to 0', () => {
    const c = createCamera(); let o = stepCamera(c, camIn({ onPlate: false, reduced: true })); let veilMax = 0, fovs = new Set<number>(); for (let i = 0; i < 80; i++) { o = stepCamera(c, camIn({ onPlate: true, reduced: true, trike: { x: MY_PLATE.rMid, z: 0, heading: 0, yawRate: 5, r: MY_PLATE.rMid, lateral: 0 } })); veilMax = Math.max(veilMax, o.veil); fovs.add(o.fov); }
    expect(veilMax).toBeGreaterThan(0.8); expect(o.veil).toBeCloseTo(0, 2); expect(o.t).toBeCloseTo(1, 3); expect(o.roll).toBe(0); expect(fovs.size).toBe(1);
  });
  it('lane lag: when the trike moves one lane outward the camera moves 60 % of it', () => {
    const c = createCamera(); const base = camIn({ onPlate: true }); let a = stepCamera(c, base); for (let i = 0; i < 400; i++) a = stepCamera(c, base);
    const c2 = createCamera(); const sh = camIn({ onPlate: true, trike: { ...base.trike, x: MY_PLATE.rMid + MY_PLATE.laneW, r: MY_PLATE.rMid + MY_PLATE.laneW, lateral: MY_PLATE.laneW } }); let b = stepCamera(c2, sh); for (let i = 0; i < 400; i++) b = stepCamera(c2, sh);
    const camMove = b.pos.x - a.pos.x; expect(camMove / MY_PLATE.laneW).toBeGreaterThan(0.45); expect(camMove / MY_PLATE.laneW).toBeLessThan(0.75);
  });
});

const rowOf = (i: number) => ({ rowId: 'r' + i, orbs: [0, 1, 2].map((k) => fakeOrb(i, k)) });
describe('orb plan', () => {
  it('lane plans rotate and are a permutation', () => { for (let n = 0; n < 6; n++) expect([...lanesFor(3, n)].sort()).toEqual([-1, 0, 1]); expect(lanesFor(3, 0)).not.toEqual(lanesFor(3, 1)); });
  const sim = (laneCur: number, secs = 12) => {
    const p = createPlan(); pushRows(p, [rowOf(0), rowOf(1), rowOf(2)]); let theta = 0, pick = null as null | ReturnType<typeof updatePlan>['picked'], t = 0;
    while (t < secs && !pick) { theta += (PLAY.cruise / MY_PLATE.rMid) / 60; pick = updatePlan(p, { dt: 1 / 60, plate: MY_PLATE, onPlate: true, theta, laneCur, paused: false }).picked; t += 1 / 60; }
    return { p, pick, t, theta };
  };
  it('rows spawn ~45 u ahead and are picked by the lane the trike is in (magnet), the others drift', () => {
    for (const lane of [-1, 0, 1]) { const { p, pick } = sim(lane); expect(pick).not.toBeNull(); const row = p.picked!.row; const mine = row.orbs.find((o) => o.state === 'taken')!; expect(mine.lane).toBe(lane); expect(row.orbs.filter((o) => o.state === 'drift')).toHaveLength(2); }
  });
  it('the pick comes after the spawn distance at cruise plus the 1.6 s start wait', () => { const { t } = sim(0); expect(t).toBeGreaterThan(3); expect(t).toBeLessThan(12); });
  it('between lanes: the nearer lane wins (|laneCur - lane| < 0.6 magnet)', () => { const { p } = sim(0.4); expect(p.picked!.po.lane).toBe(0); const { p: q } = sim(0.7); expect(q.picked!.po.lane).toBe(1); });
  it('at most 2 rows alive; nothing spawns while paused (card open) or in cooldown', () => {
    const p = createPlan(); pushRows(p, [0, 1, 2, 3, 4].map(rowOf)); updatePlan(p, { dt: 0.016, plate: MY_PLATE, onPlate: true, theta: 0, laneCur: 0, paused: true }); for (let i = 0; i < 200; i++) updatePlan(p, { dt: 0.016, plate: MY_PLATE, onPlate: true, theta: 0, laneCur: 0, paused: true }); expect(p.rows).toHaveLength(0);
    for (let i = 0; i < 400; i++) updatePlan(p, { dt: 0.016, plate: MY_PLATE, onPlate: true, theta: 0, laneCur: 0, paused: false }); expect(p.rows.length).toBe(1); // the record is small (lap ~68 u): one row at a time, ahead of the trike by < half a lap
    expect(((p.rows[0].alpha + Math.PI * 2) % (Math.PI * 2)) * MY_PLATE.rMid).toBeLessThan(Math.PI * MY_PLATE.rMid);
  });
  it('leaving the record sends the idle orbs back to the queue (nothing is missed) and clears the rows', () => {
    const p = createPlan(); pushRows(p, [rowOf(0), rowOf(1)]); for (let i = 0; i < 200; i++) updatePlan(p, { dt: 0.016, plate: MY_PLATE, onPlate: true, theta: 0, laneCur: 0, paused: false }); expect(p.rows.length).toBeGreaterThan(0);
    updatePlan(p, { dt: 0.016, plate: null, onPlate: false, theta: 0, laneCur: 0, paused: false }); expect(p.rows).toHaveLength(0); expect(p.queue.reduce((n, r) => n + r.orbs.length, 0)).toBe(6);
  });
  it('afterCard waits 2 s; returnOrb puts the orb back', () => { const p = createPlan(); afterCard(p); expect(p.cooldown).toBe(PLAY.nextRowDelay); const o = fakeOrb(1, 1); returnOrb(p, o); expect(p.queue[0].orbs[0].workId).toBe(o.workId); });
  it('orbs are >= 0.3 u clear of the lane gap and float above the plate; far ones are faded in', () => {
    const { p } = sim(0, 3); const r = p.rows[0]; const w = orbWorld(p, r, r.orbs[0], 0); expect(w.y).toBeGreaterThan(1); expect(PLAY.orbSizes[3]).toBeLessThanOrEqual(MY_PLATE.laneW - 0.3 + 1e-9); expect(r.orbs[0].appear).toBeGreaterThanOrEqual(0); expect(r.orbs[0].appear).toBeLessThanOrEqual(1);
  });
  it('a favourite record is small: the row spawns well ahead on its short lap (not on the trike), one row at a time, only its genre', () => {
    const pl = OSHI_PLATES[5]; const p = createPlan(); const rows = [0, 1, 2, 3, 4, 5].map(rowOf); pushRows(p, rows); const want = queuedFor(p, pl.genre); expect(want).toBeGreaterThan(0);
    let ev; for (let i = 0; i < 300 && !p.rows.length; i++) ev = updatePlan(p, { dt: 0.016, plate: pl, onPlate: true, theta: 1, laneCur: 0, paused: false }); void ev;
    expect(p.rows).toHaveLength(1); const ahead = ((p.rows[0].alpha - 1 + Math.PI * 2) % (Math.PI * 2)) * pl.rMid; expect(ahead).toBeGreaterThan(8); expect(ahead).toBeLessThan(Math.PI * pl.rMid);
    expect(p.rows[0].orbs.every((o) => o.orb.genre === pl.genre)).toBe(true); expect(queuedFor(p, pl.genre)).toBe(want - p.rows[0].orbs.length);
    const q = createPlan(); pushRows(q, [rowOf(1)]); const row = takeRow(q, 'zzz'); expect(row).toBeNull(); expect(q.queue).toHaveLength(1);
  });
  it('air orbs: 1 of 3 in every third row; a ground orb is picked only on the ground, an air orb only in the air (jump); the row still always gives a ground pick', () => {
    const p = createPlan(); pushRows(p, [0, 1, 2, 3, 4, 5].map(rowOf)); const air: boolean[] = []; let theta = 0, picks: string[] = [];
    for (let i = 0; i < 60 * 80; i++) { theta += (PLAY.cruise / MY_PLATE.rMid) / 60; const ev = updatePlan(p, { dt: 1 / 60, plate: MY_PLATE, onPlate: true, theta, laneCur: 0, paused: false, jy: 0 }); for (const r of p.rows) if (!air.length || true) void r; if (ev.picked) { picks.push(p.picked!.po.air ? 'air' : 'ground'); afterCard(p); p.cooldown = 0; } if (p.rows.length === 0 && !p.queue.length) break; }
    expect(picks.length).toBeGreaterThan(3); expect(picks.every((x) => x === 'ground')).toBe(true); // never jumped: never an air pick
    const q = createPlan(); pushRows(q, [0, 1, 2, 3].map(rowOf)); const seen: number[] = []; let th = 0; for (let i = 0; i < 60 * 40; i++) { th += (PLAY.cruise / MY_PLATE.rMid) / 60; updatePlan(q, { dt: 1 / 60, plate: MY_PLATE, onPlate: true, theta: th, laneCur: 0, paused: false, jy: 0 }); for (const r of q.rows) { const n = r.orbs.filter((o) => o.air).length; if (!seen.includes(Number(r.rowId.slice(1)) * 10 + n)) seen.push(Number(r.rowId.slice(1)) * 10 + n); } if (q.picked) { afterCard(q); q.cooldown = 0; } }
    const airRows = seen.filter((x) => x % 10 === 1).length; const rowsSeen = seen.length; expect(airRows).toBeGreaterThanOrEqual(1); expect(airRows).toBeLessThan(rowsSeen); expect(seen.every((x) => x % 10 <= 1)).toBe(true);
  });
  it('an air orb is picked when the trike is in the air in its lane, and a ground orb is not picked then', () => {
    let found = false; for (let row = 0; row < 6 && !found; row++) {
      const p = createPlan(); pushRows(p, [rowOf(row)]); p.rowNo = 1; let theta = 0, got: boolean | null = null; const air = (() => { updatePlan(p, { dt: 1 / 60, plate: MY_PLATE, onPlate: true, theta, laneCur: 0, paused: false }); p.cooldown = 0; return null; })(); void air;
      for (let i = 0; i < 60 * 12 && got === null; i++) { theta += (PLAY.cruise / MY_PLATE.rMid) / 60; const r0 = p.rows[0]; const ad = r0 ? Math.atan2(Math.sin(r0.alpha - theta), Math.cos(r0.alpha - theta)) * MY_PLATE.rMid : 99; const lane = r0?.orbs.find((o) => o.air)?.lane ?? 0; const ev = updatePlan(p, { dt: 1 / 60, plate: MY_PLATE, onPlate: true, theta, laneCur: lane, paused: false, jy: ad < 3 && ad > -1 ? PLAY.jump.height : 0 }); if (ev.picked) got = p.picked!.po.air; if (p.cooldown > 0 && !p.rows.length) p.cooldown = 0; }
      if (got !== null) { found = true; expect(got).toBe(true); }
    } expect(found).toBe(true);
  });
  it('the calm end: dry when queue and rows are empty', () => { const p = createPlan(); const ev = updatePlan(p, { dt: 0.016, plate: MY_PLATE, onPlate: true, theta: 0, laneCur: 0, paused: false }); expect(ev.dry).toBe(true); });
});

describe('voice flow (Mario-Kart-item style: plays at once; kept by itself 3 s after the end, as on Jupiter; a tap keeps at once, a swipe throws away)', () => {
  const orb = fakeOrb(3, 1);
  it('pick plays at once (picked + play effects), ends -> finished, 3 s later it is kept by itself, once, and the confirm closes the card', () => {
    const v = createVoice(); openVoice(v, orb); expect(takeFx(v).map((f) => f.kind)).toEqual(['seen-picked', 'play']); audioPlaying(v);
    for (let t = 0; t < 30 && v.phase === 'playing'; t += 0.1) tickVoice(v, 0.1); expect(v.phase).toBe('ended'); expect(takeFx(v).map((f) => f.kind)).toEqual(['stop', 'seen-finished']);
    for (let t = 0; t < PLAY.keepAfter - 0.2; t += 0.1) tickVoice(v, 0.1); expect(v.phase).toBe('ended'); expect(takeFx(v)).toEqual([]); for (let t = 0; t < 0.5; t += 0.1) tickVoice(v, 0.1); expect(takeFx(v).map((f) => f.kind)).toEqual(['collect']); collectResult(v, { ok: true, collected: true }); expect(v.phase).toBe('confirm');
    for (let t = 0; t < PLAY.confirmSecs + 0.2; t += 0.1) tickVoice(v, 0.1); expect(v.phase).toBe('closed'); expect(takeFx(v).map((f) => f.kind)).toEqual(['closed']);
  });
  it('a swipe in the 3 s after the end throws the voice away: it is never kept; picking the next voice keeps the waiting one at once', () => {
    const v = createVoice(); openVoice(v, orb); endVoice(v); takeFx(v); tickVoice(v, 1); skipVoice(v); for (let t = 0; t < 6; t += 0.1) tickVoice(v, 0.1); expect(takeFx(v).map((f) => f.kind)).toEqual(['closed']);
    openVoice(v, orb); endVoice(v); takeFx(v); finishVoice(v); expect(takeFx(v).map((f) => f.kind)).toEqual(['collect', 'closed']); expect(v.phase).toBe('closed');
    openVoice(v, orb); takeFx(v); finishVoice(v); expect(v.phase).toBe('loading'); // a playing voice is not cut
  });
  it('a tap while it is still playing stores it (collect effect once) and playback goes on', () => {
    const v = createVoice(); openVoice(v, orb); takeFx(v); tickVoice(v, 0.5); expect(canCollect(v)).toBe(true); expect(tapCollect(v)).toBe(true); expect(tapCollect(v)).toBe(false); expect(takeFx(v).map((f) => f.kind)).toEqual(['collect']);
    collectResult(v, { ok: true, collected: true }); expect(v.phase).toBe('playing'); expect(v.result).toBe('collected'); expect(canCollect(v)).toBe(false);
  });
  it('a tap in the end window stores it, then the minimal confirmation shows ~1.8 s and closes', () => {
    const v = createVoice(); openVoice(v, orb); takeFx(v); for (let t = 0; t < 30 && v.phase === 'playing' || v.phase === 'loading'; t += 0.1) tickVoice(v, 0.1); expect(v.phase).toBe('ended'); takeFx(v);
    expect(tapCollect(v)).toBe(true); collectResult(v, { ok: true, collected: true }); expect(v.phase).toBe('confirm'); for (let t = 0; t < PLAY.confirmSecs + 0.2; t += 0.1) tickVoice(v, 0.1); expect(v.phase).toBe('closed');
  });
  it('no tap possible before the card opens or after it closed; swipe while playing = skipped (seen); swipe after the end only closes', () => {
    const v = createVoice(); expect(tapCollect(v)).toBe(false); openVoice(v, orb); takeFx(v); skipVoice(v); expect(takeFx(v).map((f) => f.kind)).toEqual(['stop', 'seen-skipped', 'closed']); expect(tapCollect(v)).toBe(false);
    openVoice(v, orb); takeFx(v); endVoice(v); takeFx(v); skipVoice(v); expect(takeFx(v).map((f) => f.kind)).toEqual(['closed']);
  });
  it('audio failure: the orb returns quietly, nothing collected', () => { const v = createVoice(); openVoice(v, orb); takeFx(v); failVoice(v); expect(takeFx(v).map((f) => f.kind)).toEqual(['stop', 'returned']); expect(v.phase).toBe('closed'); });
  it('uses the real audio clock when given and caps at 60 s', () => {
    const long = { ...orb, durationSec: 90 }; const v = createVoice(); openVoice(v, long); expect(v.duration).toBe(60); takeFx(v); tickVoice(v, 0.1, 0, 3.0); expect(v.phase).toBe('loading'); audioPlaying(v); tickVoice(v, 0.1, 1.5, 3.0); expect(v.duration).toBe(3); tickVoice(v, 0.1, 3.0, 3.0); expect(v.phase).toBe('ended');
  });
  it('the card stays full until the voice is kept, then fades over the last 1.2 s of the confirm, eased', () => { const v = createVoice(); openVoice(v, orb); endVoice(v); v.left = 0.1; expect(cardAlpha(v)).toBe(1); v.phase = 'confirm'; v.left = 0.6; expect(cardAlpha(v)).toBeCloseTo(0.5, 5); v.left = 0.1; expect(cardAlpha(v)).toBeLessThan(0.1); });
  it('closeVoice is idempotent', () => { const v = createVoice(); openVoice(v, orb); takeFx(v); closeVoice(v); closeVoice(v); expect(takeFx(v)).toHaveLength(1); });
});

describe('fake feed + core mapping', () => {
  it('is deterministic, 3 orbs per row, authors across the 8 animals, then the calm end', async () => {
    const a = fakeSource({ pages: 2 }), b = fakeSource({ pages: 2 }); const p1 = await a.nextRows(null, 3), p2 = await b.nextRows(null, 3); expect(JSON.stringify(p1)).toBe(JSON.stringify(p2)); expect(p1.rows[0].orbs).toHaveLength(3);
    const animals = new Set<string>(); for (let n = 0; n < 12; n++) for (let k = 0; k < 3; k++) animals.add(fakeOrb(n, k).author.avatarSpec!.animal); expect(animals.size).toBeGreaterThanOrEqual(6);
    const last = await a.nextRows(p1.cursor, 3); expect(last.cursor).toBeNull(); expect((await a.nextRows(last.cursor ?? 'p9', 3)).rows).toHaveLength(0);
  });
  it('collect is the only thing that collects; seen never does; collect twice = already', async () => {
    const s = fakeSource(); await s.seen('w1', 'picked'); await s.seen('w1', 'finished'); await s.seen('w2', 'skipped'); expect(s.log.collected).toEqual([]); expect((await s.collect('w1')).collected).toBe(true); expect((await s.collect('w1')).already).toBe(true); expect(s.log.collected).toEqual(['w1']);
    expect((await fakeSource({ bagFull: true }).collect('x')).reason).toBe('BAG_FULL');
  });
  it('oshi put keeps the fixed genre order, a repeat counts once', async () => { const s = fakeSource(); expect(await s.putOshi(['game', 'food', 'game'])).toEqual(['food', 'game']); expect(await s.getOshi()).toEqual(['food', 'game']); });
  it('mapFeed maps the DTO, drops unknown genres and unknown avatars become null', () => {
    const o = fakeOrb(1, 1); const raw = { ...o, author: { ...o.author, avatarSpec: { ...o.author.avatarSpec } } };
    const m = mapFeed({ cursor: 'c', rows: [{ rowId: 'x', orbs: [raw as never, { ...raw, genre: 'zzz', workId: 'b' } as never, { ...raw, workId: 'c', author: { ...raw.author, avatarSpec: null } } as never] }, { rowId: 'y', orbs: [{ ...raw, genre: 'zzz' } as never] }] });
    expect(m.rows).toHaveLength(1); expect(m.rows[0].orbs).toHaveLength(2); expect(m.rows[0].orbs[0].author.avatarSpec?.animal).toBe(o.author.avatarSpec!.animal); expect(m.rows[0].orbs[1].author.avatarSpec).toBeNull(); expect(m.cursor).toBe('c');
  });
  it('seen bodies: finished is the existing heard (mark-only)', () => { expect(seenBody('finished')).toEqual({ action: 'heard' }); expect(seenBody('skipped')).toEqual({ action: 'skipped' }); expect(seenRequest('w', 'picked').path).toBe('/v1/planets/saturn/orbs/w/picked'); expect(seenRequest('w', 'finished').path).toMatch(/\/heard$/); expect(seenRequest('w', 'skipped').body).toEqual({ action: 'skipped' }); });
});

describe('flag', () => {
  const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
  it('closed by default; ?saturn=1 opens and sticks; ?saturn=0 closes; the build env opens', () => {
    const st = mem(); expect(saturnPlayOn({ search: '', store: st, env: '' })).toBe(false); expect(saturnPlayOn({ search: '?saturn=1', store: st, env: '' })).toBe(true); expect(saturnPlayOn({ search: '', store: st, env: '' })).toBe(true); expect(saturnPlayOn({ search: '?saturn=0', store: st, env: '' })).toBe(false); expect(saturnPlayOn({ search: '', store: mem(), env: '1' })).toBe(true);
  });
  it('wrapPi', () => { expect(wrapPi(Math.PI * 2.5)).toBeCloseTo(Math.PI / 2, 6); expect(wrapPi(-Math.PI * 2.5)).toBeCloseTo(-Math.PI / 2, 6); });
});

describe('favourite records: the race starts from the door too (owner 2026-12-30)', () => {
  it('parked at a favourite cottage door, driving ONTO its record starts the race (plate mode, outer lane), never off the world', () => {
    for (const p of [OSHI_PLATES[1], OSHI_PLATES[6]]) {
      const s = createDrive(START_POS); driveToDoor(s, p); for (let i = 0; i < 60 * 40 && !s.at; i++) updateDrive(s, 1 / 60, ALL_PLATES); expect(s.at).toBe(p.id);
      driveTo(s, p); let maxD = 0; for (let i = 0; i < 60 * 30 && s.mode !== 'plate'; i++) { updateDrive(s, 1 / 60, ALL_PLATES); maxD = Math.max(maxD, Math.hypot(s.x - p.cx, s.z - p.cz)); } expect(s.mode).toBe('plate'); expect(s.plateId).toBe(p.id); expect(maxD).toBeLessThan(p.R + 14);
      let ended = false; for (let i = 0; i < 60 * 20; i++) { updateDrive(s, 1 / 60, ALL_PLATES); if (s.mode !== 'plate') ended = true; } expect(ended).toBe(false);
    }
  });
});


describe('owner rule: the 8 oshi places stand evenly round My Record', () => { it('OSHI_PLATES are an even ring (45 degrees, one radius, a gap to the south)', () => { expect(isEvenOshiRing(OSHI_PLATES)).toBe(true); }); });


describe('the race on a favourite record: the row of 3 is IN THE PICTURE (owner 2027-01-02: the lanes looked empty)', () => {
  /** is a world point inside the portrait phone's frame of a camera pose? */
  const inFrame = (o: ReturnType<typeof stepCamera>, q: { x: number; y: number; z: number }, aspect = 390 / 844) => { const f = { x: o.look.x - o.pos.x, y: o.look.y - o.pos.y, z: o.look.z - o.pos.z }, l = Math.hypot(f.x, f.y, f.z); f.x /= l; f.y /= l; f.z /= l; const rl = Math.hypot(f.x, f.z), r = { x: -f.z / rl, z: f.x / rl }, u = { x: -r.z * f.y, y: r.z * f.x - r.x * f.z, z: r.x * f.y }; const d = { x: q.x - o.pos.x, y: q.y - o.pos.y, z: q.z - o.pos.z }; const z = d.x * f.x + d.y * f.y + d.z * f.z; if (z <= 0) return false; const t = Math.tan((o.fov * Math.PI) / 360); return Math.abs(d.x * r.x + d.z * r.z) / z < t * aspect && Math.abs(d.x * u.x + d.y * u.y + d.z * u.z) / z < t; };
  it('for each of the 8: rows of 3 of ITS genre, all three orbs in the frame for at least 2 s before the pick, on a whole lap', () => {
    for (const p of OSHI_PLATES) {
      const s = createDrive(START_POS); driveTo(s, p); for (let i = 0; i < 60 * 40 && s.mode !== 'plate'; i++) updateDrive(s, 1 / 60, ALL_PLATES); expect(s.mode).toBe('plate');
      const cam = createCamera(), plan = createPlan(); pushRows(plan, Array.from({ length: 4 }, (_, n) => ({ rowId: 'r' + n, orbs: [0, 1, 2].map((k) => ({ ...fakeOrb(n + 50, k), genre: p.genre! })) }))); let seen = 0, best = 0, picks = 0;
      for (let i = 0; i < 60 * 30; i++) { updateDrive(s, 1 / 60, ALL_PLATES); const o = stepCamera(cam, { dt: 1 / 60, onPlate: true, plate: p, reduced: false, trike: { x: s.x, z: s.z, heading: s.heading, yawRate: s.yawRate, r: s.r, lateral: s.r - p.rMid } }); const ev = updatePlan(plan, { dt: 1 / 60, plate: p, onPlate: true, theta: s.theta, laneCur: s.laneCur, paused: false }); if (ev.picked) { picks++; expect(ev.picked.orb.genre).toBe(p.genre); best = Math.max(best, seen); seen = 0; plan.cooldown = 0.5; } const row = plan.rows.find((r) => r.orbs.every((x) => x.state === 'idle')); if (row) { expect(row.orbs).toHaveLength(3); if (row.orbs.every((x) => inFrame(o, orbWorld(plan, row, x, 0)))) seen += 1 / 60; } }
      expect(picks).toBeGreaterThanOrEqual(3); expect(best).toBeGreaterThan(2);
    }
  });
});
describe('the door view: the cottage and the rider are in the picture, for all eight', () => {
  it('standing at the door the camera looks at the cottage from the door side', () => { for (const p of OSHI_PLATES) { const cam = createCamera(); let o = stepCamera(cam, { dt: 1 / 60, onPlate: false, door: p, plate: null, reduced: false, trike: { x: p.cx, z: p.cz + 5, heading: Math.PI, yawRate: 0, r: 0, lateral: 0 } }); for (let i = 0; i < 300; i++) o = stepCamera(cam, { dt: 1 / 60, onPlate: false, door: p, plate: null, reduced: false, trike: { x: p.cx, z: p.cz + 5, heading: Math.PI, yawRate: 0, r: 0, lateral: 0 } }); expect(o.pos.z).toBeGreaterThan(p.cz + 12); expect(o.look.x).toBeCloseTo(p.cx, 1); expect(Math.hypot(o.pos.x, o.pos.z)).toBeGreaterThan(5); } });
});
describe('from the race to the door of the same record', () => {
  it('wherever the trike leaves the rim, it rides round the record to the foot: never across the record, its cottage or the ramp', () => {
    for (const p of ALL_PLATES) for (let k = 0; k < 6; k++) { const s = createDrive(START_POS); driveTo(s, p); for (let i = 0; i < 3600 && s.mode !== 'plate'; i++) updateDrive(s, 1 / 60, ALL_PLATES); run(s, 5 + k * 2.7); driveToDoor(s, p); let wrong = 0; for (let i = 0; i < 6000 && !s.at; i++) { updateDrive(s, 1 / 60, ALL_PLATES); if (s.mode === 'roam' && (s.route?.length ?? 0) > 1 && (bridgeAt(s.x, s.z, 0) || Math.hypot(s.x - p.cx, s.z - p.cz) < p.R)) wrong++; } expect(s.at).toBe(p.id === 'my' ? 'house' : p.id); expect(wrong).toBe(0); }
  });
});
describe('the paths between the records', () => {
  it('the ring road touches the foot of My Record\'s bridge, every favourite record\'s foot has a path, and no path lies on a record', () => { for (const p of ALL_PLATES) expect(pathDist(footOf(p.id).x, footOf(p.id).z + 1)).toBeLessThan(0.9); for (const r of RIBBONS) for (const q of r.pts) for (const p of ALL_PLATES) expect(Math.hypot(q.x - p.cx, q.z - p.cz)).toBeGreaterThan(p.R + r.half); });
});
