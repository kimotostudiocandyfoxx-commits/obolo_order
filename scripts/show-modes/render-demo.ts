/**
 * One mode's demo: its beat (the client's file for ラッパー) with cast kororins on the beat, each with its own voice.
 *   npx tsx scripts/show-modes/render-demo.ts <mode id> <out.mp3> [castKey ...]
 */
import { join } from 'node:path';
import { PRESET_LABEL } from '../../apps/web/lib/player/cypher/dsp';
import { modeOf } from '../../apps/web/lib/player/cypher/modes';
import { decode, mixCypher, SR, toMp3, wav } from './mix';

const [id = 'hiphop', out = 'cypher-demo.mp3', ...rest] = process.argv.slice(2);
const keys = rest.length ? rest : ['kimorin', 'mikie', 'bossg', 'sapon', 'monban'];
const mode = modeOf(id);
const takes = keys.map((k) => decode(join('apps/web/public/planets/cast', k, 'saturn.mp3'))[0]);
const t = performance.now();
const { L, R, turns, voices } = mixCypher(mode, takes, { seed: 11 });
const w = out.replace(/\.mp3$/, '.wav');
wav(w, [L, R]);
toMp3(w, out);
console.log(`${mode.label} ${mode.beat.bpm} BPM, ${(L.length / SR).toFixed(1)} s, rendered in ${((performance.now() - t) / 1000).toFixed(1)} s`);
for (const turn of turns)
  console.log(`  ${keys[turn.who].padEnd(8)} ${PRESET_LABEL[voices[turn.who]].padEnd(8)} ${turn.placed.length} phrase(s)  ${turn.start.toFixed(3)} → ${turn.end.toFixed(3)} s  (bar ${((turn.start - (mode.beat.downbeat ?? 0)) / (240 / mode.beat.bpm)).toFixed(2)})`);
