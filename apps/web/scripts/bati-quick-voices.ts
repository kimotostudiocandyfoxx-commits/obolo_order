/**
 * {bati}'s quick lines (client 2026-12-07; apps/web/lib/voice/batiQuickLines.ts): each line recorded ONCE in {bati}'s
 * fixed Fish voice, at {bati}'s speed (BATI_VOICE_SPEED, Fish's prosody.speed — the same request as the chat's
 * POST /voice/bati-says), the silence before and after cut so the reply's voice can follow without a gap. One set per
 * DISTINCT voice (both eggs share one voice today → one set, "moon").
 *
 *   apps/web/public/bati/quick/<voice>/<id>.mp3  +  apps/web/public/bati/quick/manifest.json
 *
 * A line whose text (or voice / speed) is unchanged is not made again. Cost: Fish bills UTF-8 bytes ($15 / 1M); the run
 * stops before it would pass MAX_YEN (default 40) and writes what it spent to design/bati-quick/costs.md.
 * Run by .github/workflows/bati-quick-voices.yml (needs FISH_API_KEY).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BATI_FIXED_VOICES, BATI_VOICE_SPEED, batiStoryVoice } from '../../../packages/shared/src/batiFixedVoice';
import { BATI_QUICK_LINES } from '../lib/voice/batiQuickLines';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const OUT = join(ROOT, 'apps/web/public/bati/quick');
const MANIFEST = join(OUT, 'manifest.json');
const COSTS = join(ROOT, 'design/bati-quick/costs.md');
const FISH = process.env.FISH_API_KEY;
const MODEL = process.env.FISH_MODEL || 's2.1-pro';
const MAX_YEN = Number(process.env.MAX_YEN || 40);
const USD_PER_MBYTE = 15;
const JPY = 160;

type Manifest = { voices: Record<string, { ref: string; speed: number; lines: Record<string, { text: string; ms: number; v: string }> }> };

const yenOf = (bytes: number) => (bytes * USD_PER_MBYTE * JPY) / 1e6;

async function tts(ref: string, text: string): Promise<Buffer> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch('https://api.fish.audio/v1/tts', {
      method: 'POST',
      headers: { authorization: `Bearer ${FISH}`, 'content-type': 'application/json', model: MODEL },
      body: JSON.stringify({ text, reference_id: ref, format: 'mp3', mp3_bitrate: 128, latency: 'normal', normalize: true, prosody: { speed: BATI_VOICE_SPEED, volume: 0 } }),
      signal: AbortSignal.timeout(120_000),
    });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (res.status === 429 || res.status >= 500) {
      await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
      continue;
    }
    throw new Error(`fish tts ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  throw new Error('fish kept failing');
}

/** the silence before and after cut (a 30 ms lead kept, so the first sound is not clipped), mono 64 kbit/s */
function trim(src: string, out: string) {
  const edge = 'silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.03';
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', src, '-af', `${edge},areverse,${edge},areverse`, '-ac', '1', '-b:a', '64k', out]);
}

const durationMs = (file: string) => Math.round(Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString().trim()) * 1000);

async function main() {
  if (!FISH) throw new Error('FISH_API_KEY is not set (Secret Manager: obolo-fish-api-key)');
  mkdirSync(OUT, { recursive: true });
  const man: Manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : { voices: {} };
  // one set per distinct voice (batiStoryVoice: "バティ:moon" for both eggs while they share a voice)
  const voices = new Map<string, string>();
  for (const egg of ['moon', 'sun'] as const) voices.set(batiStoryVoice(egg).split(':')[1], BATI_FIXED_VOICES[egg]);
  let bytes = 0;
  let made = 0;
  let stopped = '';
  for (const [key, ref] of voices) {
    const set = (man.voices[key] = man.voices[key]?.ref === ref && man.voices[key]?.speed === BATI_VOICE_SPEED ? man.voices[key] : { ref, speed: BATI_VOICE_SPEED, lines: {} });
    mkdirSync(join(OUT, key), { recursive: true });
    for (const l of BATI_QUICK_LINES) {
      const v = createHash('sha256').update(`${l.text}|${ref}|${BATI_VOICE_SPEED}|${MODEL}`).digest('hex').slice(0, 12);
      const file = join(OUT, key, `${l.id}.mp3`);
      if (set.lines[l.id]?.v === v && existsSync(file)) continue;
      const cost = Buffer.byteLength(l.text, 'utf8');
      if (yenOf(bytes + cost) > MAX_YEN) {
        stopped = `stopped before ${key}/${l.id}: ¥${yenOf(bytes).toFixed(3)} spent, cap ¥${MAX_YEN}`;
        break;
      }
      const raw = `${file}.src.mp3`;
      writeFileSync(raw, await tts(ref, l.text));
      bytes += cost;
      trim(raw, file);
      rmSync(raw);
      set.lines[l.id] = { text: l.text, ms: durationMs(file), v };
      made++;
      console.log(`${key}/${l.id} ${l.text} ${set.lines[l.id].ms} ms`);
    }
    // lines taken out of the list leave the manifest (their files stay until removed by hand)
    for (const id of Object.keys(set.lines)) if (!BATI_QUICK_LINES.some((l) => l.id === id)) delete set.lines[id];
    if (stopped) break;
  }
  writeFileSync(MANIFEST, `${JSON.stringify(man, null, 2)}\n`);
  mkdirSync(dirname(COSTS), { recursive: true });
  if (!existsSync(COSTS)) writeFileSync(COSTS, '# {bati} quick lines — real cost (Fish, $15 / 1M UTF-8 bytes, ¥160 / $)\n\n| date | lines made | bytes | ¥ | note |\n|---|---|---|---|---|\n');
  appendFileSync(COSTS, `| ${new Date().toISOString().slice(0, 10)} | ${made} | ${bytes} | ${yenOf(bytes).toFixed(3)} | ${stopped || 'ok'} |\n`);
  console.log(`made ${made}, ${bytes} bytes, ¥${yenOf(bytes).toFixed(3)}${stopped ? ` — ${stopped}` : ''}`);
  if (stopped) process.exitCode = 2;
}

void main();
