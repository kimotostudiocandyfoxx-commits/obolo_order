/**
 * One mode's demo: its beat (the client's file for ラッパー) with cast kororins on the beat, each with its own voice.
 *   npx tsx scripts/show-modes/render-demo.ts <mode id> <out.mp3> [castKey ...]
 */
import { join } from 'node:path';
import { PRESET_LABEL } from '../../apps/web/lib/player/cypher/dsp';
import { modeOf } from '../../apps/web/lib/player/cypher/modes';
import { decode, master, mixCypher, SR, wavFloat } from './mix';

const args = process.argv.slice(2);
// --show: cypher 3 (the drop, the beat cut before the last person, recorded cheers on turns 2 and 3, applause)
const show = args.includes('--show');
const [id = 'hiphop', out = 'cypher-demo.mp3', ...rest] = args.filter((a) => a !== '--show');
const keys = rest.length ? rest : ['kimorin', 'mikie', 'bossg', 'sapon', 'monban'];
const mode = modeOf(id);
const takes = keys.map((k) => decode(join('apps/web/public/planets/cast', k, 'saturn.mp3'))[0]);
const t = performance.now();
const first = mixCypher(mode, takes, { seed: 11 });
const cheersAt = show ? first.turns.slice(1, 3).map((x) => (x.start + x.end) / 2) : [];
const { L, R, turns, voices } = show ? mixCypher(mode, takes, { seed: 11, show: { cheersAt } }) : first;
if (show) {
  const cut = (turns as typeof turns & { cut?: { from: number; to: number } }).cut;
  console.log(`drop at ${(mode.beat.downbeat ?? 0).toFixed(3)} s; cheers at ${cheersAt.map((c) => c.toFixed(2)).join(', ')} s; beat cut ${cut ? `${cut.from.toFixed(2)} → ${cut.to.toFixed(2)} s` : 'none'}`);
}
const w = out.replace(/\.mp3$/, '.wav');
wavFloat(w, [L, R]);
const m = master(w, out);
console.log(`master: mix at ${m.from.toFixed(1)} LUFS, ${m.gainDb >= 0 ? '+' : ''}${m.gainDb.toFixed(1)} dB to -14 LUFS, -1 dBTP limiter, 320 kbps`);
console.log(`${mode.label} ${mode.beat.bpm} BPM, ${(L.length / SR).toFixed(1)} s, rendered in ${((performance.now() - t) / 1000).toFixed(1)} s`);
for (const turn of turns)
  console.log(`  ${keys[turn.who].padEnd(8)} ${PRESET_LABEL[voices[turn.who]].padEnd(8)} ${turn.placed.length} phrase(s)  ${turn.start.toFixed(3)} → ${turn.end.toFixed(3)} s  (bar ${((turn.start - (mode.beat.downbeat ?? 0)) / (240 / mode.beat.bpm)).toFixed(2)})`);
