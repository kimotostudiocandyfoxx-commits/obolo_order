/**
 * Renders a few mini voice lines with the app's own renderer (lib/voice/miniVoice.ts — the same samples a phone plays)
 * into WAV files, to compare with the chosen samples (scripts/voice-style-samples). Dev tool only.
 *   npx tsx apps/web/scripts/mini-voice-render.ts OUT_DIR
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { planMiniVoice, type MiniVoiceSpec, type TalkBeat } from '@obolo/shared';
import { MINI_RATE, renderMiniVoice } from '../lib/voice/miniVoice';

const out = process.argv[2] ?? 'mini-voice-app';
mkdirSync(out, { recursive: true });

const LINES: { id: string; text: string; beats: TalkBeat[] }[] = [
  { id: 'l1', text: 'なるほどね、じゃあ明日いこう！', beats: [{ face: 'smile', motion: 'hop' }] },
  { id: 'l2', text: 'え、ほんとに？すごいじゃん', beats: [{ face: 'surprised' }, { face: 'smile' }] },
  { id: 'l3', text: '今日はちょっとつかれた…おやすみ', beats: [{ face: 'sad' }, { face: 'normal' }] },
  { id: 'l4', text: 'それな笑 !!最高!!', beats: [{ face: 'smile' }, { face: 'smile', in: 'slam' }] },
];
const VOICES: [string, MiniVoiceSpec][] = [
  ['neko_mid', { animal: 'neko', pitch: 'mid', seed: 101 }],
  ['neko_low', { animal: 'neko', pitch: 'low', seed: 101 }],
  ['kuma_low', { animal: 'kuma', pitch: 'low', seed: 202 }],
  ['usagi_high', { animal: 'usagi', pitch: 'high', seed: 303 }],
  ['risu_high', { animal: 'risu', pitch: 'high', seed: 404 }],
  ['ookami_low', { animal: 'ookami', pitch: 'low', seed: 505 }],
];

function wav(samples: Float32Array, sr: number): Buffer {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + samples.length * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24);
  b.writeUInt32LE(sr * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return b;
}

for (const [name, spec] of VOICES)
  for (const l of LINES) {
    const plan = planMiniVoice(l.text, spec, l.beats, 'strong');
    writeFileSync(join(out, `${name}_${l.id}.wav`), wav(renderMiniVoice(plan, MINI_RATE, spec.seed), MINI_RATE));
  }
// ひかえめ for one, to hear the difference
const calm = planMiniVoice(LINES[0].text, VOICES[0][1], LINES[0].beats, 'calm');
writeFileSync(join(out, `neko_mid_l1_calm.wav`), wav(renderMiniVoice(calm, MINI_RATE, 101), MINI_RATE));
console.log('rendered', VOICES.length * LINES.length + 1, 'lines to', out);
