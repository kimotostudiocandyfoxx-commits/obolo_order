/**
 * TEST ONLY — never loaded in production (deploy-api.yml / the Dockerfile do not use it).
 * The playthrough (playthrough.mjs) starts the API with `node --import ./scripts/e2e/clock.mjs dist/main.js`: the API's
 * clock then runs ahead by the offset in E2E_CLOCK_FILE (milliseconds), read again whenever the file changes (not a signal:
 * the API's shutdown hooks stop on SIGUSR2) —
 * so the real 24-hour and 88-minute waits can be "waited out" in seconds without changing any rule of the app.
 */
import { readFileSync, watchFile } from 'node:fs';

const file = process.env.E2E_CLOCK_FILE;
if (!file) throw new Error('clock.mjs: E2E_CLOCK_FILE is not set (test only)');
let offset = 0;
const read = () => {
  try {
    offset = Number(readFileSync(file, 'utf8').trim()) || 0;
  } catch {
    offset = 0;
  }
};
read();
watchFile(file, { interval: 50 }, read).unref();

const Real = Date;
class ShiftedDate extends Real {
  constructor(...a) {
    if (a.length === 0) super(Real.now() + offset);
    else super(...a);
  }
  static now() {
    return Real.now() + offset;
  }
}
globalThis.Date = ShiftedDate;
