// Chat stage: the skeletal layer of the dances. The whole-body part of a dance (lib/chatstage/song.ts dancePose: hop, sway, spin on the root group) is unchanged; this adds what the skeleton can do
// on top: arm swing, arms up on the beat, a waving arm, ear / tail flicks. Pure function of (dance, time, beat length, side) so both phones show the same thing; bounded; the output is a per-bone
// additive euler (the rig's world axes: +y up, +z forward, +x the figure's LEFT; x = swing / raise forward about the shoulder, negative = forward-up) applied through Avatar.setBoneAdd.
// Limits: since the sleeve / armpit / flank skin pass (scripts/profileart/rig/weights.mjs armSkin: rigid sleeve core, surface-distance fade into the flank) the sleeve follows the arm up to ~1.3 rad forward (checked on all 7 free-arm animals with qa/cpurender.mjs + qa/posegen.sh, the sleeve metric in qa/sleevemetric.mjs); the arms swing +-0.36, raise to -0.85 (cheer) and the waving arm -1.2, with only a little outward z (<= 0.1) so the robe body stays calm. The sheep's arms are clasped in the mesh (legacy weighting): 15 %.
import type { BoneName, V3 } from '@/lib/animal3d-rig/skeleton';
import { SONG, type Dance } from './song';

export type BoneAdd = Partial<Record<BoneName, V3>>;
const TAU = Math.PI * 2;
const sm = (x: number) => x * x * (3 - 2 * x);
const ss = (a: number, b: number, x: number) => sm(Math.min(1, Math.max(0, (x - a) / (b - a))));
/** how much of the arm motion each species takes (the sheep's clasped arms tear the sleeves when raised) */
export const ARM_SCALE: Record<string, number> = { sheep: 0.15 };
/** animals whose GLB still has the OLD skin weights (no sleeve / armpit pass: skins.extras.sleeve is missing): they keep the old, lower arm limits (x 0.65 and the rig wave emote is a bounce) until their GLB is rebuilt with scripts/profileart/rig/build.mjs; boneDance.test.ts fails when a listed animal's GLB already has the new skin, so this list empties itself */
export const LEGACY_SLEEVE_SKIN: readonly string[] = ['cat', 'dog'];
/** the two base clips; every dance is one of them with its own scale: swing = arms against each other + twist + tail wag, cheer = both arms up on the beat + ears / tail flick, wave = one arm up and waving, alternating */
export const DANCE_CLIP: Record<Dance, 'swing' | 'cheer' | 'wave'> = { sway: 'swing', step: 'swing', bounce: 'cheer', wave: 'wave', spin: 'cheer', pop: 'cheer' };

export function danceBonesAt(kind: Dance, t: number, p: { beat: number }, level = 0, reduced = false, side = 1, animal = ''): BoneAdd {
  if (reduced || t < SONG.leadIn - 0.2) return {};
  const fade = sm(Math.min(1, Math.max(0, (t - (SONG.leadIn - 0.2)) / 0.4)));
  const b = Math.max(0, t - SONG.leadIn) / p.beat; const ph = b - Math.floor(b); const hop = Math.abs(Math.sin(Math.PI * ph)); const lv = 0.6 + 0.4 * level;
  const k = fade * (ARM_SCALE[animal] ?? 1) * (LEGACY_SLEEVE_SKIN.includes(animal) ? 0.65 : 1); const k0 = fade; const clip = DANCE_CLIP[kind];
  const s = Math.sin((TAU * b) / 2) * side; const o: BoneAdd = {};
  if (clip === 'swing') {
    const a = (kind === 'step' ? 0.36 : 0.3) * k; o.upperArmL = [a * s, 0, 0]; o.upperArmR = [-a * s, 0, 0]; o.foreArmL = [-0.2 * k * Math.max(0, -s), 0, 0]; o.foreArmR = [-0.2 * k * Math.max(0, s), 0, 0];
    o.chest = [0, 0.1 * s * k0, 0]; o.spine = [0, -0.05 * s * k0, 0]; o.tail1 = [0, 0.3 * s * k0, 0]; o.tail2 = [0, 0.25 * Math.sin((TAU * b) / 2 - 0.8) * side * k0, 0];
  } else if (clip === 'cheer') {
    const up = hop * lv * (kind === 'spin' ? 0.8 : 1);
    o.upperArmL = [-0.85 * up * k, 0, 0.07 * up * k]; o.upperArmR = [-0.85 * up * k, 0, -0.07 * up * k]; o.foreArmL = [-0.3 * up * k, 0, 0]; o.foreArmR = [-0.3 * up * k, 0, 0];
    o.spine = [-0.05 * hop * k0, 0, 0]; o.earL = [0, 0, 0.3 * hop * k0]; o.earR = [0, 0, -0.3 * hop * k0]; o.tail1 = [-0.15 * hop * k0, 0, 0];
  } else {
    const s4 = Math.sin((TAU * b) / 4) * side; const wl = ss(0.05, 0.4, s4), wr = ss(0.05, 0.4, -s4); const flap = Math.sin(TAU * b * 2);
    o.upperArmL = [-1.2 * wl * k, 0, 0.1 * wl * k]; o.foreArmL = [-0.35 * wl * k, 0.4 * wl * flap * k, 0]; o.upperArmR = [-1.2 * wr * k, 0, -0.1 * wr * k]; o.foreArmR = [-0.35 * wr * k, -0.4 * wr * flap * k, 0];
    o.chest = [0, 0.06 * s * k0, 0]; o.tail1 = [0, 0.25 * s * k0, 0]; o.earL = [0, 0, 0.12 * wl * k0]; o.earR = [0, 0, -0.12 * wr * k0];
  }
  return o;
}
