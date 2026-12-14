// Brush UI sound effects (client 2026-12-14: 全惑星を本番レベルに — UI・操作感・効果音). Makes 3 takes of each short UI
// effect on ElevenLabs sound generation into out/, with out/results.json (seconds, credits). Never prints a key.
// The takes are listened to, one is picked per effect, loudness-matched and committed to apps/web/public/sfx/brushui/.
import { mkdirSync, writeFileSync } from 'node:fs';

const EL = 'https://api.elevenlabs.io';
const KEY = process.env.ELEVENLABS_API_KEY;
const OUT = 'out';
mkdirSync(OUT, { recursive: true });
const results = [];

async function el(path, { method = 'POST', json, raw = false } = {}) {
  const res = await fetch(`${EL}${path}`, {
    method,
    headers: { 'xi-api-key': KEY, ...(json ? { 'content-type': 'application/json' } : {}) },
    body: json ? JSON.stringify(json) : undefined,
    signal: AbortSignal.timeout(180_000),
  });
  if (!res.ok) throw new Error(`${method} ${path} ${res.status}: ${(await res.text().catch(() => '')).slice(0, 240)}`);
  if (raw) return Buffer.from(await res.arrayBuffer());
  return res.json();
}

// short, soft, never harsh: a painted world of ink and brush (no glow / laser / sci-fi beeps)
const STYLE = 'clean close-up foley, soft and warm, no music, no voice, no reverb tail longer than the sound, quiet room';
const SE = [
  ['tap', 'a single soft brush dab on thick watercolour paper with a tiny wooden click, very short', 0.5],
  ['confirm', 'a quick calligraphy brush stroke swish on paper followed by one soft high bell tone, gentle and positive', 0.9],
  ['cancel', 'a short soft paper slide going down in pitch, muted, gentle, not negative', 0.6],
  ['swipe', 'a fast airy brush sweep across paper, light whoosh, very short', 0.5],
  ['appear', 'a drop of ink blooming in water with a faint glassy shimmer, soft and magical', 1.0],
  ['reward', 'a short rising kalimba arpeggio of four notes with a soft brushed shimmer, happy and warm', 1.4],
  ['cutin', 'one bold calligraphy brush slash on paper with a deep soft taiko thump, dramatic but short', 0.9],
  ['transition', 'a large sheet of paper being painted over with a wide brush, smooth airy whoosh rising then falling', 1.2],
  ['toast', 'a small paper card flicked onto a wooden table, soft tick', 0.4],
  ['error', 'two soft muted wooden knocks, gentle, not alarming', 0.5],
];
const TAKES = Number(process.env.TAKES ?? 3);

const sub0 = await el('/v1/user/subscription', { method: 'GET' }).catch(() => null);
for (const [id, text, sec] of SE)
  for (let t = 1; t <= TAKES; t++) {
    const file = `${id}-${t}.mp3`;
    const t0 = Date.now();
    try {
      const buf = await el('/v1/sound-generation', { json: { text: `${text}. ${STYLE}`, duration_seconds: Math.max(0.5, sec), prompt_influence: 0.6 }, raw: true });
      writeFileSync(`${OUT}/${file}`, buf);
      results.push({ file, ok: true, seconds: +((Date.now() - t0) / 1000).toFixed(1) });
      console.log(`OK   ${file}`);
    } catch (e) {
      results.push({ file, ok: false, error: String(e?.message ?? e).slice(0, 300) });
      console.log(`FAIL ${file}: ${String(e?.message ?? e).slice(0, 200)}`);
    }
  }
const sub1 = await el('/v1/user/subscription', { method: 'GET' }).catch(() => null);
const credits = sub0?.character_count != null && sub1?.character_count != null ? sub1.character_count - sub0.character_count : null;
writeFileSync(`${OUT}/results.json`, JSON.stringify({ credits_used: credits, tier: sub1?.tier ?? null, character_limit: sub1?.character_limit ?? null, results }, null, 2));
console.log(`credits used: ${credits} · tier ${sub1?.tier} · ok ${results.filter((r) => r.ok).length}/${results.length}`);
