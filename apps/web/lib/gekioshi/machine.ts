import type { GekiConfig } from './config';

/**
 * The 激推しモード state machine (pure, no DOM / three.js; machine.test.ts):
 *   idle -> bracing (the press held past strainMs) -> transformed (held to holdMs) -> ending (time / works cap: the un-transform puff)
 *   -> sorting (Showtime sorts exactly this run's works) -> idle.
 * A release before holdMs cancels (bracing / the strain winds back down). The machine only counts; the canvas draws it and the lab owns the sorting.
 */
export type GekiPhase = 'idle' | 'bracing' | 'transformed' | 'ending' | 'sorting';
export type GekiEndReason = 'time' | 'works';
export type GekiMachine = ReturnType<typeof createGekiMachine>;

export function createGekiMachine(cfg: GekiConfig, o: { reduced?: boolean; makeRunId?: () => string; onPhase?: (next: GekiPhase, prev: GekiPhase) => void } = {}) {
  let n = 0;
  const makeRunId = o.makeRunId ?? (() => `geki-${Date.now().toString(36)}-${++n}`);
  const s = {
    phase: 'idle' as GekiPhase,
    pressing: false,
    /** seconds the press has been held */
    held: 0,
    /** 0..1 strain (ふんばり) amount, winds back down after a cancel */
    brace: 0,
    /** 0..1 how transformed the look is (rises over morphSec after the transform, falls over endSec while ending) */
    morph: 0,
    /** seconds since the transform / in the current ending / sorting */
    elapsed: 0,
    endT: 0,
    count: 0,
    combo: 0,
    comboT: 0,
    runId: '',
    reason: null as GekiEndReason | null,
  };
  const go = (p: GekiPhase) => {
    if (s.phase === p) return;
    const prev = s.phase;
    s.phase = p;
    o.onPhase?.(p, prev);
  };
  /** reduced motion: no shake, and the morph / puff are quick fades (the hold itself stays, it guards against accidents) */
  const morphSec = o.reduced ? 0.25 : cfg.morphSec;
  const endSec = o.reduced ? 0.4 : cfg.endSec;
  return {
    state: s,
    cfg,
    /** a press on the hero (or the key) began; ignored while a run is going */
    press() {
      if (s.phase !== 'idle' && s.phase !== 'bracing') return false;
      s.pressing = true;
      s.held = 0;
      return true;
    },
    /** the press ended: before holdMs it cancels (the strain winds back) */
    release() {
      if (!s.pressing) return;
      s.pressing = false;
      if (s.phase === 'bracing') go('idle');
      s.held = 0;
    },
    /** progress 0..1 of the hold toward the transform (0 below the strain start) */
    holdProgress: () => (s.pressing ? Math.min(1, s.held / (cfg.holdMs / 1000)) : 0),
    step(dt: number) {
      const sec = cfg.holdMs / 1000, strain = cfg.strainMs / 1000;
      if (s.pressing && (s.phase === 'idle' || s.phase === 'bracing')) {
        s.held += dt;
        if (s.held >= strain && s.phase === 'idle') go('bracing');
        // the strain builds from strainMs to holdMs (reduced: it only fades in, the draw side adds no shake)
        s.brace = s.held < strain ? 0 : Math.min(1, (s.held - strain) / Math.max(0.01, sec - strain));
        if (s.held >= sec) {
          s.pressing = false;
          s.runId = makeRunId();
          s.elapsed = 0;
          s.count = 0;
          s.combo = 0;
          s.comboT = 0;
          s.reason = null;
          s.morph = 0;
          go('transformed');
        }
      } else if (!s.pressing && s.brace > 0 && s.phase === 'idle') s.brace = Math.max(0, s.brace - dt * 3.2);
      if (s.phase === 'transformed') {
        s.elapsed += dt;
        s.morph = Math.min(1, s.morph + dt / morphSec);
        s.brace = Math.max(0, s.brace - dt * 4);
        if (s.comboT > 0) (s.comboT -= dt) <= 0 && (s.combo = 0);
        if (s.elapsed >= cfg.maxSec) this.end('time');
      } else if (s.phase === 'ending') {
        s.endT += dt;
        s.morph = Math.max(0, 1 - s.endT / endSec);
        if (s.endT >= endSec) {
          s.morph = 0;
          go(s.count > 0 ? 'sorting' : 'idle');
        }
      }
    },
    /** one work collected (a pulled friend arrived): false when the mode is not running or the cap is reached. Returns the combo step (the pitch ladder) */
    collect(): { ok: boolean; step: number; count: number } {
      if (s.phase !== 'transformed' || s.count >= cfg.maxWorks) return { ok: false, step: 0, count: s.count };
      s.count++;
      s.combo = s.comboT > 0 ? s.combo + 1 : 1;
      s.comboT = cfg.comboSec;
      const step = s.combo - 1;
      if (s.count >= cfg.maxWorks) this.end('works');
      return { ok: true, step, count: s.count };
    },
    /** the time or works cap: the un-transform begins */
    end(reason: GekiEndReason) {
      if (s.phase !== 'transformed') return;
      s.reason = reason;
      s.endT = 0;
      go('ending');
    },
    /** may the hero pull friends in now? (the cap stops it the moment it is reached) */
    collecting: () => s.phase === 'transformed' && s.count < cfg.maxWorks,
    /** the sorting is over (or the player left it early): back to idle, the next press may start a new run */
    sortingDone() {
      if (s.phase === 'sorting') go('idle');
    },
    /** leaving the scene mid-run (the player went inside, warped): the run just ends where it is (its collected works are kept for sorting) */
    abort() {
      s.pressing = false;
      s.held = 0;
      s.brace = 0;
      if (s.phase === 'transformed') this.end('time');
      else if (s.phase === 'bracing') go('idle');
    },
    /** is a run (transformed or ending) holding the plaza's input / taps? */
    active: () => s.phase === 'transformed' || s.phase === 'ending',
  };
}
