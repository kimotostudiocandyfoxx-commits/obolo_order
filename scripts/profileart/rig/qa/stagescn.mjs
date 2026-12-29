// scenarios for the real stage (qa/stageshots.mjs): node qa/stagescn.mjs <animal> <out.json> [meAnimal]
import { writeFileSync } from 'node:fs'; const [an, out, me = 'rabbit'] = process.argv.slice(2);
const arm = (x, z, fx = -0.3) => ({ upperArmL: [x, 0, z], upperArmR: [x, 0, -z], foreArmL: [fx, 0, 0], foreArmR: [fx, 0, 0] });
const P = { kind: an, color: 'sakura' }, M = { kind: me, color: 'sakura' };
const frames = [{ t: 0.5, partner: { bones: {}, extra: {} }, me: { bones: {}, extra: {} } },
  { t: 1.0, partner: { bones: arm(-0.85, 0.06) } }, { t: 1.5, partner: { bones: arm(-1.3, 0.08) } }, { t: 2.0, partner: { bones: arm(-2.2, 0.1, -0.2) } }, { t: 2.5, partner: { bones: arm(0, 1.2, 0) } },
  { t: 3.0, partner: { bones: { upperArmL: [-1.2, 0, 0.1], foreArmL: [-0.4, 0, 0] } } }, { t: 3.5, partner: { bones: { upperArmL: [0, 0, 2.4] } } },
  { t: 4.0, dance: { who: 0, kind: 'bounce', t: 1.0 } }, { t: 4.5, dance: { who: 0, kind: 'bounce', t: 1.3 } }, { t: 5.0, dance: { who: 0, kind: 'wave', t: 1.0 } }, { t: 5.5, dance: { who: 0, kind: 'wave', t: 1.4 } }];
writeFileSync(out, JSON.stringify([{ name: an, partner: P, me: M, turn: 0, frames }]));
