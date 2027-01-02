// OLD vs NEW animal on the REAL Stage3d (three.js, recolour shader, skinned): writes a scenario json for qa/stageshots.mjs.   node qa/stagecmp.mjs <out.json> <animal> [poses|recolour]
//   poses: stand, T, salute 1.4 / 1.9 / 2.3 (colour sakura);  recolour: 8 colours x classic + 5 robes x 3 colours x looks, stand only.   run stageshots twice (old server 8972, new server 8971) and compose (qa/stagecmp-sheet.mjs)
import { writeFileSync } from 'node:fs'; const [out, an, mode = 'poses'] = process.argv.slice(2);
const COL = ['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'fuji', 'ruri'], ROBE = ['classic', 'whitish', 'ombre', 'deep', 'midnight'], LOOK = ['soft', 'normal', 'bold'];
const TZ = Math.PI / 2 - Math.atan2(0.035, 0.16); const sal = (a) => ({ upperArmL: [-a, 0, 0.2], foreArmL: [-Math.min(1.2, a * 0.5), 0, 0], upperArmR: [-a * 0.5, 0, -0.1] });
const sc = [];
if (mode === 'poses') { const poses = [['stand', {}], ['T', { upperArmL: [0, 0, TZ], upperArmR: [0, 0, -TZ] }], ['salute1.4', sal(1.4)], ['salute1.9', sal(1.9)], ['salute2.3', sal(2.3)]]; sc.push({ name: 'poses', partner: { kind: an, color: 'sakura', look: 'normal' }, me: { kind: 'rabbit', color: 'sakura' }, turn: 0, frames: poses.map(([n, b], i) => ({ t: 0.5 + i * 0.5, partner: { bones: b, extra: {} } })) }); }
else if (mode === 'mouth') { sc.push({ name: 'mouth', partner: { kind: an, color: 'sakura', look: 'normal' }, me: { kind: 'rabbit', color: 'sakura' }, turn: 0, frames: [0, 0.5, 1].map((lv, i) => ({ t: 0.5 + i * 0.6, partner: { bones: {}, extra: {}, level: lv } })) }); }
else { let t = 0; for (const [c, r, l] of [...COL.map((c) => [c, 'classic', 'normal']), ...ROBE.map((r) => ['sakura', r, 'soft']), ...LOOK.map((l) => ['ruri', 'classic', l])]) sc.push({ name: `${c}-${r}-${l}`, partner: { kind: an, color: c, look: l, robe: r }, me: { kind: 'rabbit', color: 'sakura' }, turn: 0, frames: [{ t: 0.5, partner: { bones: {}, extra: {} } }] }); }
writeFileSync(out, JSON.stringify(sc));
