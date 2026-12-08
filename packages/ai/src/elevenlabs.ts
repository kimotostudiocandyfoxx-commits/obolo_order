import { meterEleven, reportCost } from './meter';

/**
 * ElevenLabs text-to-speech (client 2026-12-08): kororins speak on Flash — ordinary ダチ messages are the member's own
 * voice, cleaned on the phone, and cost nothing; a kororin is the "special" voice and costs mana.
 *
 * POST https://api.elevenlabs.io/v1/text-to-speech/{voice_id}?output_format=mp3_44100_128, header `xi-api-key`.
 * The account is on the free plan for now: only the ready-made library voices can be used (Voice Design and cloning
 * need a paid plan) — KORORIN_ELEVEN_VOICES below; `designKororinVoice` is the hook for later.
 */
export const ELEVEN_BASE = 'https://api.elevenlabs.io';
export const ELEVEN_FLASH_MODEL = 'eleven_flash_v2_5';

export class ElevenError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Ready-made ElevenLabs library voices a kororin may speak in (bright, young-sounding first). Ids are the public
 * library's; KORORIN_ELEVEN_VOICES (comma list of ids) in the API config replaces the list.
 */
export const KORORIN_ELEVEN_VOICES: readonly { id: string; name: string }[] = [
  { id: 'cgSgspJ2msm6clMCkdW9', name: 'Jessica' },
  { id: 'pFZP5JQG7iQjIQuC4Bku', name: 'Lily' },
  { id: 'FGY2WhTYpPnrIDTdsKH5', name: 'Laura' },
  { id: 'Xb7hH8MSUJpSbSDYk0k2', name: 'Alice' },
  { id: 'SAz9YHcvj6GT2YYXdXww', name: 'River' },
  { id: 'TX3LPaxmHKxFdv7VOQHJ', name: 'Liam' },
  { id: 'bIHbv24MWmeRgasZH58o', name: 'Will' },
];

/** one voice per member, stable (the same member's kororins always sound alike) */
export function pickKororinVoice(seed: string, voices: readonly string[] = KORORIN_ELEVEN_VOICES.map((v) => v.id)): string {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return voices[(h >>> 0) % voices.length];
}

/** a reading style's tag (元気に → [excited] …) → ElevenLabs voice settings (Flash ignores tags; the settings carry it) */
export function elevenSettingsFor(tag?: string): { stability: number; similarity_boost: number; style: number; speed: number } {
  const t = (tag ?? '').toLowerCase();
  if (t.includes('excit') || t.includes('happy') || t.includes('shout')) return { stability: 0.3, similarity_boost: 0.75, style: 0.6, speed: 1.08 };
  if (t.includes('whisper') || t.includes('soft')) return { stability: 0.6, similarity_boost: 0.75, style: 0.2, speed: 0.95 };
  if (t.includes('sad') || t.includes('calm')) return { stability: 0.65, similarity_boost: 0.75, style: 0.15, speed: 0.95 };
  return { stability: 0.45, similarity_boost: 0.75, style: 0.35, speed: 1 };
}

/** strips the bracket tags (`[excited]`) Fish understands — Flash would read them out */
export const bareText = (text: string) => text.replace(/\[[^\]]{1,24}\]\s*/g, '').trim();

export interface ElevenTtsOptions {
  text: string;
  voiceId: string;
  model?: string;
  /** ISO 639-1 (ja, en …): Flash v2.5 takes it to keep the reading in that language */
  languageCode?: string;
  /** the reading style's tag (→ voice settings) */
  tag?: string;
  timeoutMs?: number;
}

/** reads `text` in `voiceId` → MP3 bytes; throws ElevenError (status) on any refusal */
export async function elevenTts(key: string, o: ElevenTtsOptions, f: typeof fetch = fetch): Promise<Buffer> {
  const model = o.model ?? ELEVEN_FLASH_MODEL;
  const text = bareText(o.text);
  if (!text) throw new ElevenError(400, 'nothing to read');
  const res = await f(`${ELEVEN_BASE}/v1/text-to-speech/${encodeURIComponent(o.voiceId)}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: model, ...(o.languageCode ? { language_code: o.languageCode } : {}), voice_settings: elevenSettingsFor(o.tag) }),
    signal: AbortSignal.timeout(o.timeoutMs ?? 20_000),
  });
  if (!res.ok) {
    const body = (await res.text().catch(() => '')).slice(0, 200);
    throw new ElevenError(res.status, `ElevenLabs TTS ${res.status}: ${body}`);
  }
  const mp3 = Buffer.from(await res.arrayBuffer());
  meterEleven(model, text);
  return mp3;
}

/** Scribe's list price, USD per hour of audio (an estimate for the meter) */
export const ELEVEN_STT_USD_PER_HOUR = 0.4;

/**
 * Speech → words on ElevenLabs Scribe (client 2026-12-08: the mic-first talk). Gemini's audio input has no Runware
 * route (the Google key ran dry), so the server's dictation and the ダチ voice captions read here first.
 * POST /v1/speech-to-text (multipart: model_id, file, tag_audio_events=false). `languageCode` omitted = auto.
 */
export async function elevenStt(key: string, o: { audio: Buffer; mime: string; languageCode?: string; model?: string; timeoutMs?: number }, f: typeof fetch = fetch): Promise<string> {
  const model = o.model ?? 'scribe_v1';
  const form = new FormData();
  form.append('model_id', model);
  form.append('tag_audio_events', 'false');
  if (o.languageCode) form.append('language_code', o.languageCode);
  const ext = o.mime.includes('mp4') || o.mime.includes('m4a') || o.mime.includes('aac') ? 'm4a' : o.mime.includes('webm') ? 'webm' : o.mime.includes('ogg') ? 'ogg' : o.mime.includes('wav') ? 'wav' : 'mp3';
  form.append('file', new Blob([new Uint8Array(o.audio)], { type: o.mime }), `take.${ext}`);
  const res = await f(`${ELEVEN_BASE}/v1/speech-to-text`, { method: 'POST', headers: { 'xi-api-key': key }, body: form, signal: AbortSignal.timeout(o.timeoutMs ?? 30_000) });
  if (!res.ok) {
    const body = (await res.text().catch(() => '')).slice(0, 200);
    throw new ElevenError(res.status, `ElevenLabs STT ${res.status}: ${body}`);
  }
  const j = (await res.json()) as { text?: string; words?: { end?: number }[] };
  const seconds = j.words?.length ? (j.words[j.words.length - 1].end ?? 0) : 0;
  if (seconds > 0) reportScribe(model, seconds);
  return (j.text ?? '').trim();
}

/** Scribe v2 Realtime (client 2026-12-09: the words appear while a ダチ voice message is spoken) */
export const ELEVEN_LIVE_MODEL = 'scribe_v2_realtime';
/** its list price, USD per hour of audio (elevenlabs.io/pricing/api, 2026-11: $0.22) — the meter's estimate */
export const ELEVEN_LIVE_USD_PER_HOUR = 0.22;
/** the browser's websocket (the token goes in `token`; shared live-words parameters in apps/web lib/mic/scribeLive.ts) */
export const ELEVEN_LIVE_WS = 'wss://api.elevenlabs.io/v1/speech-to-text/realtime';

/**
 * A single-use token for one realtime Scribe session, opened by the browser itself (the key never leaves the server).
 * POST /v1/single-use-token/realtime_scribe → { token } — consumed on use, expires after 15 minutes.
 */
export async function elevenLiveToken(key: string, f: typeof fetch = fetch, timeoutMs = 8_000): Promise<string> {
  const res = await f(`${ELEVEN_BASE}/v1/single-use-token/realtime_scribe`, { method: 'POST', headers: { 'xi-api-key': key }, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) {
    const body = (await res.text().catch(() => '')).slice(0, 200);
    throw new ElevenError(res.status, `ElevenLabs live token ${res.status}: ${body}`);
  }
  const j = (await res.json()) as { token?: string };
  if (!j.token) throw new ElevenError(502, 'ElevenLabs live token: no token in the answer');
  return j.token;
}

function reportScribe(model: string, seconds: number) {
  reportCost({ provider: 'elevenlabs', model, usd: (seconds / 3600) * ELEVEN_STT_USD_PER_HOUR, units: { seconds: Math.round(seconds * 10) / 10 }, exact: false });
}

/**
 * Hook for the paid plan: a kororin voice designed from a description (POST /v1/text-to-voice/design, then saved).
 * The free plan refuses it (403), so callers keep the ready-made voices until this is wired.
 */
export async function designKororinVoice(): Promise<never> {
  throw new ElevenError(501, 'Voice Design needs a paid ElevenLabs plan (not wired yet)');
}
