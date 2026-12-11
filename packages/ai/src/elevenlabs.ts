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
  /**
   * 半月編 H3 (eleven_v3): keep the bracket audio tags (`[happy]`, `[whispers]`) — v3 performs them; Flash would read them
   * out, so they are stripped unless this is set
   */
  keepTags?: boolean;
}

/** reads `text` in `voiceId` → MP3 bytes; throws ElevenError (status) on any refusal */
export async function elevenTts(key: string, o: ElevenTtsOptions, f: typeof fetch = fetch): Promise<Buffer> {
  const model = o.model ?? ELEVEN_FLASH_MODEL;
  const text = o.keepTags ? o.text.trim() : bareText(o.text);
  if (!text) throw new ElevenError(400, 'nothing to read');
  const res = await f(`${ELEVEN_BASE}/v1/text-to-speech/${encodeURIComponent(o.voiceId)}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
    // eleven_v3 takes only stability 0 / 0.5 / 1 (Creative / Natural / Robust): Natural, the tags carry the feeling
    body: JSON.stringify({ text, model_id: model, ...(o.languageCode ? { language_code: o.languageCode } : {}), voice_settings: model === ELEVEN_V3_MODEL ? { stability: 0.5, similarity_boost: 0.8 } : elevenSettingsFor(o.tag) }),
    signal: AbortSignal.timeout(o.timeoutMs ?? 20_000),
  });
  if (!res.ok) {
    const body = (await res.text().catch(() => '')).slice(0, 200);
    throw new ElevenError(res.status, `ElevenLabs TTS ${res.status}: ${body}`);
  }
  const mp3 = Buffer.from(await res.arrayBuffer());
  if (model === ELEVEN_V3_MODEL) reportCost({ provider: 'elevenlabs', model, usd: [...text].length * ELEVEN_USD_PER_CREDIT, units: { chars: [...text].length }, exact: false });
  else meterEleven(model, text);
  return mp3;
}

/** 半月編 H3: the expressive model that performs audio tags ([happy] [sad] [angry] [laughs] [whispers]) */
export const ELEVEN_V3_MODEL = 'eleven_v3';
/** what one ElevenLabs credit costs on the paid plan (an estimate for the meter: v3 is 1 credit a character) */
export const ELEVEN_USD_PER_CREDIT = 0.00022;
/** ElevenLabs Music's cost, USD a minute (an estimate for the meter until the invoice says otherwise) */
export const ELEVEN_MUSIC_USD_PER_MIN = 0.8;

/**
 * 半月編 H3 (client 2026-12-11: no voice is left on the ElevenLabs account): a voice made from the member's seed for one
 * reading, then deleted. Instant Voice Cloning (POST /v1/voices/add, multipart). Returns its voice id.
 */
export async function elevenAddVoice(key: string, o: { name: string; files: { data: Buffer; mime: string }[]; timeoutMs?: number }, f: typeof fetch = fetch): Promise<string> {
  const form = new FormData();
  form.append('name', o.name);
  form.append('remove_background_noise', 'false');
  o.files.forEach((x, i) => form.append('files', new Blob([new Uint8Array(x.data)], { type: x.mime }), `seed-${i + 1}.mp3`));
  const res = await f(`${ELEVEN_BASE}/v1/voices/add`, { method: 'POST', headers: { 'xi-api-key': key }, body: form, signal: AbortSignal.timeout(o.timeoutMs ?? 60_000) });
  if (!res.ok) throw new ElevenError(res.status, `ElevenLabs voice add ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`);
  const j = (await res.json()) as { voice_id?: string };
  if (!j.voice_id) throw new ElevenError(502, 'ElevenLabs voice add: no voice id');
  return j.voice_id;
}

/** deletes one voice; true when it is gone (a 404 counts: nothing left) */
export async function elevenDeleteVoice(key: string, voiceId: string, f: typeof fetch = fetch): Promise<boolean> {
  const res = await f(`${ELEVEN_BASE}/v1/voices/${encodeURIComponent(voiceId)}`, { method: 'DELETE', headers: { 'xi-api-key': key }, signal: AbortSignal.timeout(20_000) });
  return res.ok || res.status === 404;
}

/** the account's own voices whose name contains `search` (the cleanup of temporary voices left behind) */
export async function elevenListVoices(key: string, search: string, f: typeof fetch = fetch): Promise<{ voiceId: string; name: string }[]> {
  const res = await f(`${ELEVEN_BASE}/v2/voices?search=${encodeURIComponent(search)}&page_size=100&voice_type=personal`, { headers: { 'xi-api-key': key }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new ElevenError(res.status, `ElevenLabs voices ${res.status}`);
  const j = (await res.json()) as { voices?: { voice_id?: string; name?: string }[] };
  return (j.voices ?? []).filter((v) => v.voice_id && v.name).map((v) => ({ voiceId: v.voice_id!, name: v.name! }));
}

export interface ElevenMusicSection {
  name: string;
  styles: string[];
  avoid?: string[];
  ms: number;
  lines: string[];
}
/**
 * 半月編 H4 (HALF-S004): a song on ElevenLabs Music (music_v1) from a composition plan — the global styles (genre, tempo,
 * instruments, mood, BPM) and the sections with their sung lines. Returns MP3 bytes.
 */
export async function elevenMusic(key: string, o: { styles: string[]; avoid?: string[]; sections: ElevenMusicSection[]; timeoutMs?: number }, f: typeof fetch = fetch): Promise<Buffer> {
  const plan = {
    positive_global_styles: o.styles,
    negative_global_styles: o.avoid ?? [],
    sections: o.sections.map((s) => ({ section_name: s.name, positive_local_styles: s.styles, negative_local_styles: s.avoid ?? [], duration_ms: s.ms, lines: s.lines })),
  };
  const res = await f(`${ELEVEN_BASE}/v1/music?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({ composition_plan: plan, model_id: 'music_v1' }),
    signal: AbortSignal.timeout(o.timeoutMs ?? 180_000),
  });
  if (!res.ok) throw new ElevenError(res.status, `ElevenLabs music ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`);
  const mp3 = Buffer.from(await res.arrayBuffer());
  const ms = o.sections.reduce((n, s) => n + s.ms, 0);
  reportCost({ provider: 'elevenlabs', model: 'music_v1', usd: (ms / 60_000) * ELEVEN_MUSIC_USD_PER_MIN, units: { seconds: Math.round(ms / 100) / 10 }, exact: false });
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
