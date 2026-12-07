/**
 * Renders Saturn サイファーモード samples into a folder: every voice preset alone on one take, the server option
 * (ffmpeg rubberband) for comparison, and one cypher per mode (beat + cast voices on the beat).
 *   npx tsx scripts/show-modes/render-samples.ts <outDir> [castKey ...]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyPreset, autotune, pitchShift, PRESET_LABEL, SCALES, type VoicePreset } from '../../apps/web/lib/player/cypher/dsp';
import { synthBeat } from '../../apps/web/lib/player/cypher/beats';
import { CYPHER_MODES, rootHz } from '../../apps/web/lib/player/cypher/modes';
import { decode, mixCypher, SR, toMp3, wav } from './mix';

const out = process.argv[2] ?? 'cypher-out';
const keys = process.argv.slice(3).length ? process.argv.slice(3) : ['kimorin', 'mikie', 'sapon', 'bossg'];
mkdirSync(out, { recursive: true });
const cast = (k: string) => join('apps/web/public/planets/cast', k, 'saturn.mp3');
const takes = keys.map((k) => decode(cast(k))[0]);
const log: string[] = [];

// 1. every preset alone on the first take
const v0 = takes[0];
wav(join(out, 'fx-00-dry.wav'), [v0]);
const presets: VoicePreset[] = ['rapper', 'deep', 'anon', 'phone', 'grit', 'slap', 'robot', 'emo', 'hype', 'chill'];
for (const p of presets) {
  const t = performance.now();
  const s = applyPreset(v0, SR, p, { rootHz: rootHz('D'), scale: SCALES.minor });
  log.push(`${p} (${PRESET_LABEL[p]}): ${(performance.now() - t).toFixed(0)} ms for a ${(v0.length / SR).toFixed(1)} s take`);
  wav(join(out, `fx-${p}.wav`), s);
  toMp3(join(out, `fx-${p}.wav`));
}
// 2. the phone (PSOLA) against the server (rubberband) for the plain pitch moves
wav(join(out, 'cmp-psola-minus3.wav'), [pitchShift(v0, SR, -3)]);
wav(join(out, 'cmp-psola-autotune-plus3.wav'), [autotune(v0, SR, { rootHz: rootHz('F#'), scale: SCALES.minor, semitones: 3, retune: 0.95 })]);
const tr = performance.now();
wav(join(out, 'cmp-rubberband-minus3.wav'), decode(cast(keys[0]), { filters: 'rubberband=pitch=0.8409:formant=preserved' }));
log.push(`rubberband -3 (server option): ${(performance.now() - tr).toFixed(0)} ms incl. decode`);
wav(join(out, 'cmp-rubberband-plus3.wav'), decode(cast(keys[0]), { filters: 'rubberband=pitch=1.1892:formant=preserved' }));

// 3. a cypher per mode
for (const m of CYPHER_MODES) {
  const { L, R, turns, voices } = mixCypher(m, takes, { seed: 3 });
  const p = join(out, `cypher-${m.id}.wav`);
  wav(p, [L, R]);
  toMp3(p);
  if (!m.beat.src) wav(join(out, `beat-${m.id}.wav`), synthBeat(m, SR));
  log.push(`${m.id}: ${turns.map((t) => `${keys[t.who]}[${voices[t.who]}] ${t.placed.length}ph @${t.start.toFixed(2)}s`).join(', ')}`);
}
writeFileSync(join(out, 'timings.txt'), log.join('\n') + '\n');
console.log(log.join('\n'));
