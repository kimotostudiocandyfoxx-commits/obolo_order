import type { GekiConfig } from './config';
import type { GekiMachine } from './machine';

/**
 * What the lab hands the plaza canvas for 激推しモード: the machine (the canvas steps it every frame), the config, and the one callback a collected
 * friend goes through (the lab records it in the Bluena inbox with the run id, `viaGekioshi`, and plays the pop). null / missing = the mode is off.
 */
export type GekiRuntime = {
  machine: GekiMachine;
  cfg: GekiConfig;
  reduced: boolean;
  /** a pulled friend reached the hero: its work is collected (step = the combo's pitch-ladder step, count = works so far this run) */
  onCollect: (f: { id: number; who: number }, step: number, count: number) => void;
};
