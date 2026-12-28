// Chat stage: the わざ validator + automated gates. A script written by hand or generated from a text description is accepted ONLY when this returns no issue. The gates are
// structure (ids, bounds, counts), the 4 s cap, rest-to-rest (so scripts chain), ground contact, speed limits per channel (no teleport, no impossible spin), stays on stage, and loop rules.
import { BOUNDS, CHANNELS, EASES, LIMITS, MAX_RATE, MOUTH_STATES, REST, SFX_IDS, WAZA_MARKS, type Channel, type Key, type WazaScript } from './types';
import { channelsAt, lowestPoint, poseOf, sampleWaza } from './sample';

export type Issue = { gate: string; msg: string };
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
/** distance from rest: the spin channel wraps (whole turns are rest) */
const restDist = (c: Channel, v: number) => { if (c !== 'spin') return Math.abs(v - REST[c]); const r = ((v % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); return Math.min(r, 2 * Math.PI - r); };
const ID = /^[a-z][a-z0-9-]{1,31}$/;

export function validateWaza(raw: unknown): Issue[] {
  const out: Issue[] = []; const bad = (gate: string, msg: string) => out.push({ gate, msg });
  if (!raw || typeof raw !== 'object') return [{ gate: 'shape', msg: 'not an object' }];
  const s = raw as WazaScript;
  if (s.v !== 1) bad('version', 'v must be 1');
  if (typeof s.id !== 'string' || !ID.test(s.id)) bad('id', 'id must match a-z0-9- (2..32)');
  if (typeof s.ja !== 'string' || [...s.ja].length < 1 || [...s.ja].length > 8) bad('name', 'ja must be 1..8 characters');
  if (!isNum(s.dur) || s.dur < LIMITS.minDur || s.dur > LIMITS.maxDur) { bad('duration', `dur must be ${LIMITS.minDur}..${LIMITS.maxDur} s`); return out; }
  if (!s.tracks || typeof s.tracks !== 'object') { bad('shape', 'tracks missing'); return out; }
  let total = 0;
  for (const [name, keys] of Object.entries(s.tracks)) {
    if (!(CHANNELS as readonly string[]).includes(name)) { bad('channel', `unknown channel ${name}`); continue; }
    const c = name as Channel; const ks = keys as Key[];
    if (!Array.isArray(ks) || ks.length < 2) { bad('keys', `${c}: at least 2 keys`); continue; }
    if (ks.length > LIMITS.maxKeysPerChannel) bad('keys', `${c}: too many keys`); total += ks.length;
    let prev = -1;
    for (const k of ks) {
      if (!Array.isArray(k) || !isNum(k[0]) || !isNum(k[1])) { bad('keys', `${c}: a key must be [t, v, ease?]`); continue; }
      if (k[0] < 0 || k[0] > s.dur + 1e-6) bad('keys', `${c}: key time ${k[0]} outside 0..dur`);
      if (k[0] <= prev) bad('keys', `${c}: key times must increase`); prev = k[0];
      if (k[1] < BOUNDS[c][0] - 1e-6 || k[1] > BOUNDS[c][1] + 1e-6) bad('bounds', `${c}: value ${k[1]} outside ${BOUNDS[c]}`);
      if (k[2] !== undefined && !EASES.includes(k[2])) bad('keys', `${c}: unknown easing ${k[2]}`);
    }
    // the scripts chain: every channel starts and ends at rest
    if (restDist(c, ks[0][1]) > LIMITS.restTol) bad('rest', `${c} must start at rest (${REST[c]})`);
    if (restDist(c, ks[ks.length - 1][1]) > LIMITS.restTol) bad('rest', `${c} must end at rest (${REST[c]})`);
    if (ks[0][0] !== 0) bad('rest', `${c}: first key must be at t = 0`); if (ks[ks.length - 1][0] < s.dur - 1e-6) bad('rest', `${c}: last key must be at t = dur`);
  }
  if (total > LIMITS.maxKeys) bad('keys', 'too many keys in total');
  if (Object.keys(s.tracks).length === 0) bad('keys', 'no tracks');
  s.marks?.forEach((m, i) => { if (!WAZA_MARKS.includes(m.k)) bad('marks', `mark ${i}: unknown kind ${m.k}`); if (!isNum(m.at) || !isNum(m.dur) || m.at < 0 || m.dur <= 0 || m.at + m.dur > s.dur + 1e-6) bad('marks', `mark ${i}: outside 0..dur`); if (m.size !== undefined && (m.size < 0.5 || m.size > 2)) bad('marks', `mark ${i}: size 0.5..2`); });
  if ((s.marks?.length ?? 0) > LIMITS.maxMarks) bad('marks', 'too many marks');
  if ((s.sfx?.length ?? 0) > LIMITS.maxSfx) bad('sfx', 'too many sound cues');
  s.sfx?.forEach((c, i) => { if (!isNum(c[0]) || c[0] < 0 || c[0] > s.dur) bad('sfx', `cue ${i}: time outside 0..dur`); if (!SFX_IDS.includes(c[1])) bad('sfx', `cue ${i}: unknown id ${c[1]}`); if (c[2] !== undefined && (c[2] < 0 || c[2] > 1)) bad('sfx', `cue ${i}: vol 0..1`); });
  if ((s.mouth?.length ?? 0) > LIMITS.maxMouth) bad('mouth', 'too many mouth windows');
  s.mouth?.forEach((m, i) => { if (!isNum(m[0]) || !isNum(m[1]) || m[0] < 0 || m[1] <= m[0] || m[1] > s.dur + 1e-6) bad('mouth', `mouth ${i}: window outside 0..dur`); if (!MOUTH_STATES.includes(m[2])) bad('mouth', `mouth ${i}: unknown state`); });
  if (s.cam) {
    if (s.cam.follow !== undefined && (!isNum(s.cam.follow) || s.cam.follow < 0 || s.cam.follow > 1)) bad('camera', 'follow 0..1');
    for (const k of s.cam.zoom ?? []) if (k[1] < LIMITS.zoom[0] || k[1] > LIMITS.zoom[1]) bad('camera', `zoom ${k[1]} outside ${LIMITS.zoom}`);
    for (const k of s.cam.orbit ?? []) if (k[1] < LIMITS.orbit[0] || k[1] > LIMITS.orbit[1]) bad('camera', `orbit ${k[1]} outside ${LIMITS.orbit}`);
    if (s.cam.orbit && (Math.abs(s.cam.orbit[0][1]) > 0.01 || Math.abs(s.cam.orbit[s.cam.orbit.length - 1][1]) > 0.01)) bad('camera', 'orbit must start and end at 0');
    if (s.cam.zoom && (Math.abs(s.cam.zoom[0][1] - 1) > 0.01 || Math.abs(s.cam.zoom[s.cam.zoom.length - 1][1] - 1) > 0.01)) bad('camera', 'zoom must start and end at 1');
  }
  if (s.loop && (!Number.isInteger(s.loop.beats) || s.loop.beats < LIMITS.loopBeats[0] || s.loop.beats > LIMITS.loopBeats[1])) bad('loop', `loop.beats ${LIMITS.loopBeats}`);
  if (out.length) return out; // the sampled gates need a well-formed script

  // sampled gates (240 Hz)
  const dt = 1 / 240; let prev = channelsAt(s, 0); let maxX = 0;
  for (let t = dt; t <= s.dur + 1e-9; t += dt) {
    const c = channelsAt(s, t);
    for (const ch of CHANNELS) { const r = Math.abs(c[ch] - prev[ch]) / dt; if (r > MAX_RATE[ch] + 1e-6) { bad('speed', `${ch} changes ${r.toFixed(1)}/s at ${t.toFixed(2)} s (max ${MAX_RATE[ch]})`); break; } }
    const p = poseOf(c); const low = lowestPoint(p); if (low < -LIMITS.groundTol) { bad('ground', `the body goes ${low.toFixed(2)} under the ground at ${t.toFixed(2)} s`); break; }
    maxX = Math.max(maxX, Math.abs(c.x)); prev = c;
  }
  if (maxX > BOUNDS.x[1]) bad('stage', 'leaves the stage');
  const f0 = sampleWaza(s, 0).pose, f1 = sampleWaza(s, s.dur).pose; if (Math.abs(f0.y) + Math.abs(f1.y) + Math.abs(f0.x) + Math.abs(f1.x) > 2 * LIMITS.restTol) bad('rest', 'start / end are not at rest');
  return out;
}
