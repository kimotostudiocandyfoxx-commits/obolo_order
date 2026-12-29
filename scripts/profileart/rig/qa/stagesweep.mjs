// real-stage arm sweeps (qa/stageshots.mjs scenario): node qa/stagesweep.mjs <animal> <out.json> [meAnimal]  frames: forward 0..2.4, side 0..1.6, salute 0.6..2.4 (forearm bent), tpose, armup (owner screenshots)
import { writeFileSync } from 'node:fs'; const [an, out, me = 'rabbit'] = process.argv.slice(2); const P = { kind: an, color: 'sakura' }, M = { kind: me, color: 'sakura' }; const frames = []; let t = 0.5;
const add = (bones) => frames.push({ t: (t += 0.5), partner: { bones } });
for (const a of [0, 0.4, 0.8, 1.2, 1.6, 2.0, 2.4]) add({ upperArmL: [-a, 0, 0.06], upperArmR: [-a, 0, -0.06], foreArmL: [-Math.min(0.6, a * 0.3), 0, 0], foreArmR: [-Math.min(0.6, a * 0.3), 0, 0] });
for (const a of [0.4, 0.8, 1.2, 1.55]) add({ upperArmL: [0, 0, a], upperArmR: [0, 0, -a] });
for (const a of [1.2, 1.8, 2.3]) add({ upperArmL: [-a, 0, 0.2], foreArmL: [-Math.min(1.2, a * 0.5), 0, 0], upperArmR: [-a * 0.5, 0, -0.1] });
writeFileSync(out, JSON.stringify([{ name: an, partner: P, me: M, turn: 0, frames }]));
