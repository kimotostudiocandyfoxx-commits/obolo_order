/**
 * ONE speed for every rocket scene (owner 2026-12-29: 「ロケットの発射や着陸は少しゆっくり。こまめに挟む演出なので 1.2〜1.3倍速に」): the Moon arrival / boarding / launch, the Jupiter landing / departure, the temple's boarding / arrival / launch, the brush
 * cover that goes with them. The timelines themselves (lib/moon3d/rocketLaunch.ts, arrival.ts, landing.ts, lib/temple/launch.ts, arrival.ts, the door tween) keep their designed seconds; the DRIVERS advance them `ROCKET_SPEED` times faster
 * (`dt * ROCKET_SPEED`), so every pause, ease tail, door and cover is 1 / 1.25 as long, with the same curves. Walking is NOT sped (the walkers move at the world's own speed, the clips follow the ground), so only the waits round the walk shrink.
 * Tuning: change this one number. 1 = the old pace.
 */
export const ROCKET_SPEED = 1.25;
/** a duration in ms (brush cover animations driven by real time) at the rocket pace */
export const atRocketPace = (ms: number): number => ms / ROCKET_SPEED;
