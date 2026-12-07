import { meterFish } from '@obolo/ai';
import { HttpStatus, Logger } from '@nestjs/common';
import { isSung, pauseText } from '@obolo/shared';
import { apiError } from '../common/errors';
import { tightenPauses } from './audio';
import { packMsg } from './msgpack';

/**
 * Fish Audio REST API (commercial use OK via the paid API, client decision 2026-10-07).
 * Shapes follow the official SDK (fishaudio/fish-audio-python):
 *  - POST /model (multipart: title, visibility, train_mode=fast, texts, voices) → voice model {_id}
 *  - POST /v1/tts (header `model`, body text / reference_id / format …) → audio bytes
 */
const BASE = 'https://api.fish.audio';
const log = new Logger('Fish');

async function fail(res: Response, what: string): Promise<never> {
  const body = (await res.text().catch(() => '')).slice(0, 200);
  log.warn(`${what} ${res.status}: ${body}`);
  if (res.status === 401 || res.status === 403) throw apiError(HttpStatus.BAD_GATEWAY, 'VOICE_AUTH', 'The voice service rejected the API key');
  if (res.status === 402) throw apiError(HttpStatus.BAD_GATEWAY, 'VOICE_CREDIT', 'The voice service has no credit left');
  throw apiError(HttpStatus.BAD_GATEWAY, 'VOICE_FAILED', `${what} failed (${res.status}): ${body}`);
}

/** Make a private voice model from one recording and its transcript. */
export async function createVoiceModel(key: string, o: { title: string; audio: Buffer; filename: string; mime: string; text?: string }): Promise<string> {
  const form = new FormData();
  form.append('title', o.title);
  form.append('visibility', 'private');
  form.append('type', 'tts');
  form.append('train_mode', 'fast');
  // the transcript helps the cloning; without one Fish works from the audio alone
  if (o.text) form.append('texts', o.text);
  form.append('voices', new Blob([new Uint8Array(o.audio)], { type: o.mime }), o.filename);
  const res = await fetch(`${BASE}/model`, { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(120_000) });
  if (!res.ok) await fail(res, 'create voice');
  const json = (await res.json()) as { _id?: string; id?: string };
  const id = json._id ?? json.id;
  if (!id) throw apiError(HttpStatus.BAD_GATEWAY, 'VOICE_FAILED', 'The voice service returned no model id');
  return id;
}

export async function deleteVoiceModel(key: string, id: string): Promise<void> {
  const res = await fetch(`${BASE}/model/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(30_000) }).catch(() => null);
  if (res && !res.ok && res.status !== 404) log.warn(`delete voice ${id}: ${res.status}`);
}

export interface TtsOptions {
  text: string;
  referenceId: string;
  /** speed 0.5–2.0 (multiplier), volume in dB */
  prosody?: { speed: number; volume: number };
  /** extra audio prompts (bytes + transcript). Sent as msgpack, like the official SDK. */
  references?: { audio: Buffer; text: string }[];
  temperature?: number;
  /**
   * client 2026-11-30 (@obolo/shared voicePause.ts): the long silences of the take are cut (ffmpeg) unless 'keep' — a
   * caller whose own ffmpeg chain cuts them already (the story's line voices: storyVoiceFilter). A sung text
   * ([singing]) is never cut, nor are its words changed.
   */
  pauses?: 'cut' | 'keep';
  /**
   * client 2026-12-07: 'balanced' for {bati}'s chat answers — measured (tts-latency.yml, {bati}'s voice at 1.3×): a
   * whole sentence ~1.5 s instead of ~1.8 s, first sound ~0.2 s instead of ~1.6 s. Default 'normal' (the story's lines).
   */
  latency?: 'normal' | 'balanced';
}

/**
 * Read (or, with a leading [singing] tag, sing) a text in a voice model. Returns MP3 bytes (128 kbit/s, constant).
 * Client 2026-11-30: a spoken text is sent with its written pauses (「、、、」「……」) as one 「、」 at most, and the long
 * silences of what comes back are cut — every voice read through here (the chat's {bati}, KIMORIN, the cute voice …).
 */
export async function textToSpeech(key: string, model: string, o: TtsOptions): Promise<Buffer> {
  const sung = isSung(o.text);
  const raw = await fishTts(key, model, sung ? o : { ...o, text: pauseText(o.text) });
  return sung || o.pauses === 'keep' ? raw : tightenPauses(raw, 128);
}

async function fishTts(key: string, model: string, o: TtsOptions): Promise<Buffer> {
  const payload = {
    text: o.text,
    reference_id: o.referenceId,
    format: 'mp3',
    mp3_bitrate: 128,
    latency: o.latency ?? 'normal',
    normalize: true,
    // a whole song is longer than one reading: let it run past the default 1024 tokens
    ...(o.text.length > 200 ? { chunk_length: 300, max_new_tokens: 4096 } : {}),
    ...(o.prosody ? { prosody: o.prosody } : {}),
    ...(o.temperature !== undefined ? { temperature: o.temperature } : {}),
  };
  const refs = o.references?.length ? o.references : null;
  const res = await fetch(`${BASE}/v1/tts`, {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': refs ? 'application/msgpack' : 'application/json', model },
    body: refs ? new Uint8Array(packMsg({ ...payload, references: refs.map((r) => ({ audio: new Uint8Array(r.audio), text: r.text })) })) : JSON.stringify(payload),
    signal: AbortSignal.timeout(240_000),
  });
  if (!res.ok) await fail(res, 'tts');
  meterFish(model, o.text);
  return Buffer.from(await res.arrayBuffer());
}
