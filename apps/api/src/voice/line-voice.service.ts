import { meteredGemini, runwareGeminiSpeech, runwareKeyFromEnv } from '@obolo/ai';
import { Inject, Injectable, Logger, Optional, type OnModuleInit } from '@nestjs/common';
import { BATI_VOICE_SPEED, batiSpeakSpeed, fillNames, OBOLON_NAME_LINES, readNamesAloud, speakText, spokenChars, spokenName, storyVoiceFilter, storyVoicePrompt, ttsText, type LineVoiceNowBody, type LineVoiceNowView, type LineVoicesBody, type LineVoicesView, type NameLines, type StoryNames } from '@obolo/shared';
import { and, eq, inArray } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { AppConfig, CONFIG } from '../config';
import { Database } from '../db/db';
import { lineVoices, users } from '../db/schema';
import type { KvStore } from '../infra/kv';
import type { JobPayloads, JobQueue } from '../infra/queue';
import { KV, QUEUE } from '../infra/tokens';
import { MediaService } from '../media/media.service';
import { BatiVoiceService } from './bati-voice.service';
import { tightenPauses } from './audio';
import { textToSpeech } from './fish.client';

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
/**
 * lines one member may have voiced a day (a name changed a few times over a long journey is still far below). M-R357:
 * giving the name queues all of the member's {name} lines at once (42 in name-lines.json, 41 of them queued: not
 * {bati}'s, nor the line made at once) — the name given and changed twice the same day, the day's other lines and
 * {bati}'s chat answers (batiSays shares the limit) still stay well under it.
 */
export const DAILY = 300;
/** voices made at once on one server (the voice services refuse bursts) */
const AT_ONCE = 3;
/** the story's speaker name of {bati} */
const BATI = 'バティ';
/** M-R350: the line made at once right after the name (POST /voice/lines/now), not queued with the rest */
const NAME_NOW_LINE = '{name}、、、か。';
/** {bati}'s answers read aloud at once (M-R179): the quicker model of the same voices */
const BATI_SAYS_MODEL = 'gemini-2.5-flash-preview-tts';

/** raw audio (any format ffmpeg reads, or `inputArgs` for raw PCM) → the story's sound, as MP3 */
function finish(input: Buffer, inputArgs: string[], filter: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...inputArgs, '-i', 'pipe:0', '-af', filter, '-ac', '1', '-b:a', '64k', '-f', 'mp3', 'pipe:1']);
    const out: Buffer[] = [];
    let err = '';
    p.stdout.on('data', (d: Buffer) => out.push(d));
    p.stderr.on('data', (d: Buffer) => (err += d.toString()));
    p.on('error', reject);
    p.on('close', (code) => (code === 0 && out.length ? resolve(Buffer.concat(out)) : reject(new Error(err.slice(-300) || `ffmpeg ${code}`))));
    p.stdin.on('error', () => {});
    p.stdin.end(input);
  });
}

/** One loudness for every line (−18 LUFS, as the pre-made ones): measure, then a fixed gain and a limiter. */
async function level(mp3: Buffer): Promise<Buffer> {
  const measured = await new Promise<string>((resolve) => {
    const p = spawn('ffmpeg', ['-hide_banner', '-f', 'mp3', '-i', 'pipe:0', '-af', 'loudnorm=I=-18:TP=-1.5:print_format=json', '-f', 'null', '-']);
    let err = '';
    p.stderr.on('data', (d: Buffer) => (err += d.toString()));
    p.on('error', () => resolve(''));
    p.on('close', () => resolve(err));
    p.stdin.on('error', () => {});
    p.stdin.end(mp3);
  });
  const m = /"input_i"\s*:\s*"(-?[\d.]+)"/.exec(measured);
  const gain = m ? -18 - Number(m[1]) : NaN;
  if (!isFinite(gain) || Math.abs(gain) < 2) return mp3;
  return finish(mp3, ['-f', 'mp3'], `volume=${gain.toFixed(1)}dB,alimiter=limit=0.84:level=false`).catch(() => mp3);
}

/** seconds of one of our MP3s (constant 64 kbit/s; ffprobe cannot time an MP3 that comes through a pipe) */
const seconds = (mp3: Buffer) => (mp3.length * 8) / 64_000;

/**
 * Story lines with the member's names in them (client decision 2026-10-16), voiced in the background in
 * the same character voices and sound as the pre-made lines (@obolo/shared storyVoice). The player asks
 * for the lines of the day it plays; voiced ones come back, the rest are queued (one job per line) and
 * the player asks again a little later. A line whose voice is not ready yet is simply played silent.
 */
@Injectable()
export class LineVoiceService implements OnModuleInit {
  private readonly log = new Logger('LineVoice');
  private list: { at: number; data: NameLines | null } = { at: 0, data: null };
  private running = 0;
  private readonly waiting: (() => void)[] = [];

  constructor(
    @Inject(CONFIG) private readonly cfg: AppConfig,
    @Inject(KV) private readonly kv: KvStore,
    @Inject(QUEUE) private readonly queue: JobQueue,
    private readonly db: Database,
    private readonly media: MediaService,
    @Optional() private readonly batiVoice?: BatiVoiceService,
  ) {}

  onModuleInit() {
    this.queue.register('voice.line', (p) => this.make(p));
  }

  /** name-lines.json from the web app (kept 10 minutes; the last good copy if it cannot be fetched) */
  private async lines(): Promise<NameLines | null> {
    if (this.list.data && Date.now() - this.list.at < 600_000) return this.list.data;
    const url = this.cfg.NAME_LINES_URL ?? `${(this.cfg.WEB_ORIGIN ?? 'https://www.obolo.life').replace(/\/$/, '')}/story/voices/name-lines.json`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      if (res.ok) this.list = { at: Date.now(), data: (await res.json()) as NameLines };
    } catch (e) {
      this.log.warn(`name lines: ${String(e)}`);
    }
    return this.list.data;
  }

  /**
   * M-R350 (client 2026-11-29): the names as they are read aloud — the member's own name (and their inviter's) by its
   * reading when it has one. The app sends the written names; a name that is not the account's stays as sent.
   */
  protected async spokenNames(userId: string, names: StoryNames): Promise<StoryNames> {
    if (!names.name && !names.inviter) return names;
    try {
      const [u] = await this.db.write
        .select({ displayName: users.displayName, nameReading: users.nameReading, invitedBy: users.invitedByUserId, invitedByName: users.invitedByName })
        .from(users)
        .where(eq(users.id, userId));
      if (!u?.displayName) return names;
      const out = { ...names };
      if (names.name?.trim() === u.displayName && u.nameReading) out.name = spokenName(u.displayName, u.nameReading);
      if (names.inviter && u.invitedBy) {
        const [inv] = await this.db.write.select({ displayName: users.displayName, nameReading: users.nameReading }).from(users).where(eq(users.id, u.invitedBy));
        const written = names.inviter.trim();
        if (inv?.nameReading && (written === inv.displayName || written === u.invitedByName)) out.inviter = spokenName(written, inv.nameReading);
      }
      return out;
    } catch (e) {
      this.log.warn(`names: ${String(e)}`);
      return names;
    }
  }

  /** what one listed line is made from for this member (null: not listed, or a name it needs is not known) */
  private itemFor(nl: NameLines, key: string, names: StoryNames, batiRef: string | null, userId: string, origin: string): { key: string; hash: string; job: JobPayloads['voice.line'] } | null {
    const listed = nl.lines[key];
    const text = listed && fillNames(listed.text, names);
    if (!listed || !text) return null;
    const l = listed.who === BATI && batiRef ? { ...listed, spec: { model: batiRef } } : listed;
    // keyed by what is spoken: a reading fixed later (STORY_READINGS) voices the line again
    // v2: takes matched to the speaker's speed and loudness (story chat 2026-10-29) — the lines made before are made again
    const hash = createHash('sha256').update(JSON.stringify([l.who, l.act ?? '', speakText(text), l.spec, l.brief, nl.tempo, nl.model, 'v2'])).digest('hex').slice(0, 32);
    return { key, hash, job: { userId, hash, origin, who: l.who, act: l.act, text, spec: l.spec, brief: l.brief, model: nl.model, tempo: nl.tempo, pace: nl.pace?.[l.who] } };
  }

  /** one more voice today (the day's limit, DAILY, shared by every voice made here) */
  private dayCount(userId: string) {
    return this.kv.incr(`lv-day:${userId}:${Math.floor(Date.now() / 86_400_000)}`, 86_400);
  }

  async get(userId: string, body: LineVoicesBody, origin: string): Promise<LineVoicesView> {
    const nl = await this.lines();
    if (!nl || (!this.cfg.GEMINI_API_KEY && !this.cfg.FISH_API_KEY && !runwareKeyFromEnv())) return { voices: {}, pending: 0 };
    // M-R342: {bati}'s lines are read in the fixed Fish voice of the member's {bati}'s egg (not the story list's old
    // Gemini voice), at the story's tempo (1.3×, ffmpeg atempo: the pitch stays). Without the voice service: as listed.
    const wanted = [...new Set(body.keys)].map((k) => nl.lines[k]);
    const batiRef = this.cfg.FISH_API_KEY && this.batiVoice && wanted.some((l) => l?.who === BATI) ? await this.batiVoice.voiceOf(userId).catch(() => null) : null;
    const names = await this.spokenNames(userId, body.names);
    const items = [...new Set(body.keys)].flatMap((key) => this.itemFor(nl, key, names, batiRef, userId, origin) ?? []);
    if (!items.length) return { voices: {}, pending: 0 };
    const rows = await this.db.write
      .select({ hash: lineVoices.hash, url: lineVoices.url })
      .from(lineVoices)
      .where(and(eq(lineVoices.userId, userId), inArray(lineVoices.hash, [...new Set(items.map((i) => i.hash))])));
    const made = new Map(rows.map((r) => [r.hash, r.url]));
    const voices: Record<string, string> = {};
    const missing = new Map<string, JobPayloads['voice.line']>();
    for (const it of items) {
      const url = made.get(it.hash);
      if (url) voices[it.key] = url;
      else missing.set(it.hash, it.job);
    }
    await this.enqueueMissing(userId, missing);
    return { voices, pending: missing.size };
  }

  /** queue what is missing, once (a mark for 15 minutes; a failed line is tried again after that); the number queued */
  private async enqueueMissing(userId: string, missing: Map<string, JobPayloads['voice.line']>): Promise<number> {
    let n = 0;
    for (const [hash, job] of missing) {
      const mark = `lv:${userId}:${hash}`;
      if (await this.kv.get(mark)) continue;
      if ((await this.dayCount(userId)) > DAILY) break;
      await this.kv.set(mark, '1', 900);
      await this.queue.enqueue('voice.line', job, { dedupeKey: `lv-${userId.slice(0, 8)}-${hash}` }).catch((e) => this.log.warn(`queue: ${String(e)}`));
      n++;
    }
    return n;
  }

  /**
   * M-R357 (client 2026-11-29): right after the day-1 name is given (the invitation accepted, or the name set on Earth)
   * and whenever the name or its reading changes in the profile, ALL of the member's {name} lines of the journey (days
   * 1–11 and the scenes from the settings) are queued in the background — not only the day's — so they are ready when
   * their day comes. In story order (OBOLON's lines as listed in @obolo/shared OBOLON_NAME_LINES first); the names are
   * the account's (the name read by its reading; {neo} is the same name, {inviter} the one on the invitation). Left to
   * the day's own asks: {bati}'s (its voice is known only once it is born) and the line made at once after the name
   * (NAME_NOW_LINE). The number queued (0 when nothing is needed or the voices are off).
   */
  async queueAllNameLines(userId: string, origin: string): Promise<number> {
    const nl = await this.lines();
    if (!nl || (!this.cfg.GEMINI_API_KEY && !this.cfg.FISH_API_KEY && !runwareKeyFromEnv())) return 0;
    const [u] = await this.db.write.select({ displayName: users.displayName, invitedByName: users.invitedByName }).from(users).where(eq(users.id, userId));
    const name = u?.displayName?.trim();
    if (!name) return 0;
    const names = await this.spokenNames(userId, { name, neo: name, ...(u.invitedByName?.trim() ? { inviter: u.invitedByName.trim() } : {}) });
    const order = new Map(OBOLON_NAME_LINES.map((l, i) => [l.text, i]));
    const rank = (l: { who: string; text: string }) => (l.who === 'OBOLON' ? (order.get(l.text) ?? OBOLON_NAME_LINES.length) : OBOLON_NAME_LINES.length + 1);
    const listed = Object.entries(nl.lines)
      .filter(([, l]) => l.text.includes('{name}') && l.who !== BATI && l.text !== NAME_NOW_LINE)
      .sort(([, a], [, b]) => rank(a) - rank(b));
    const items = new Map<string, JobPayloads['voice.line']>();
    for (const [key] of listed) {
      const it = this.itemFor(nl, key, names, null, userId, origin);
      if (it && !items.has(it.hash)) items.set(it.hash, it.job);
    }
    if (!items.size) return 0;
    const rows = await this.db.write
      .select({ hash: lineVoices.hash })
      .from(lineVoices)
      .where(and(eq(lineVoices.userId, userId), inArray(lineVoices.hash, [...items.keys()])));
    for (const r of rows) items.delete(r.hash);
    const n = await this.enqueueMissing(userId, items);
    this.log.log(`name lines queued: ${n} of ${items.size} missing for ${userId}`);
    return n;
  }

  /**
   * One of {bati}'s answers read aloud now, in the story's {bati} voice (story chat M-R179: the Moon chat answers
   * in words and in {bati}'s voice). The faster TTS model (one sentence in about two seconds); the caller plays it
   * when it comes and goes on with the words alone if it does not. The answer was already checked by the buddy.
   */
  async batiSays(userId: string, text: string, origin: string): Promise<{ url: string } | null> {
    // client 2026-11-24 (the Moon chat speaks too): the same words are read once a day per person (a cached file)
    // R14: {bati}'s speaking speed (BATI_VOICE_SPEED) is part of the file — a new speed reads the words again
    // M-R342: and so is the voice (the active {bati}'s egg's: another {bati} in the chat reads the words again)
    // M-R350: the member's written name (kanji) is read by its reading — a 呼び方 that is not the name stays as written
    text = await this.readAloud(userId, text);
    const speed = batiSpeakSpeed(1, this.cfg.BATI_VOICE_SPEED ?? BATI_VOICE_SPEED);
    const ref = (await this.batiVoice?.voiceOf(userId).catch(() => null)) ?? '';
    const cacheKey = `bs:${userId}:${createHash('sha256').update(`${speakText(text)}|${speed}|${ref}`).digest('hex').slice(0, 32)}`;
    const cached = await this.kv.get(cacheKey).catch(() => null);
    if (cached) return { url: cached };
    // every voice counts toward the day's read-aloud limit (DAILY, shared with the story's line voices) — Fish too
    if ((await this.dayCount(userId)) > DAILY) return null;
    const keep = async (url: string) => {
      await this.kv.set(cacheKey, url, 86_400).catch(() => undefined);
      return { url };
    };
    // M-R342: {bati}'s fixed Fish voice (its egg's), at 1.3×; where the voice service is off or fails, the Gemini
    // voice for the egg × personality below
    const own = await this.batiVoice?.speak(userId, speakText(text), 'balanced').catch((e) => (this.log.warn(`bati voice: ${String(e)}`), null));
    if (own) return keep((await this.media.storeAudio(userId, 'audio/mpeg', own, origin)).url);
    const nl = await this.lines();
    const bati = nl && Object.values(nl.lines).find((l) => l.who === BATI);
    if (!nl || !bati || (!this.cfg.GEMINI_API_KEY && !runwareKeyFromEnv())) return null;
    // M-R250: the Gemini voice for this {bati}'s egg and personality
    const dv = await this.batiVoice?.defaultVoice(userId).catch(() => null);
    const spec = { ...bati.spec, model: undefined, ...(dv ? { voice: dv.gemini, pitch: dv.pitch } : {}) };
    // R14: quicker and punchier — asked of the voice, and the story's tempo × BATI_VOICE_SPEED (ffmpeg atempo: the pitch stays)
    const brief = `${bati.brief ?? ''} Lively, crisp and punchy delivery, no dragging pauses`.trim();
    const p: JobPayloads['voice.line'] = { userId, hash: '', origin, who: BATI, text, spec: { ...spec, brief: spec.brief ? `${spec.brief}. Lively, crisp and punchy delivery` : undefined }, brief, model: BATI_SAYS_MODEL, tempo: nl.tempo * speed };
    const mp3 = await tightenPauses(await this.slot(() => this.gemini(p, storyVoiceFilter(p.spec, p.tempo))), 64);
    const m = await this.media.storeAudio(userId, 'audio/mpeg', mp3, origin);
    return keep(m.url);
  }

  /**
   * M-R350 (client 2026-11-29): OBOLON says the name right after it is given. One listed line with the member's name
   * (the first {name} line after the story's name step) is voiced NOW, in the same voice and sound as the background
   * ones (storyVoiceFilter, then level()) but in one take and, for a Gemini voice, with the quicker model of the same
   * voices (BATI_SAYS_MODEL); a Fish voice is quick already. Kept under the same hash as the background voice, so the
   * background asks find it and never make it again. The player waits for it up to 5 s, then goes on without it — a
   * voice finished after that is kept all the same. The time taken is logged ("name line now") and returned.
   */
  async now(userId: string, body: LineVoiceNowBody, origin: string): Promise<LineVoiceNowView> {
    const t0 = Date.now();
    const done = (url: string | null, why: string): LineVoiceNowView => {
      const ms = Date.now() - t0;
      this.log.log(`name line now: ${ms} ms (${why}) for ${userId}`);
      return { url, ms };
    };
    const nl = await this.lines();
    if (!nl || (!this.cfg.GEMINI_API_KEY && !this.cfg.FISH_API_KEY && !runwareKeyFromEnv())) return done(null, 'no voice service');
    const listed = nl.lines[body.key];
    // M-R350 the member's name; client 2026-12-03: {bati}'s too (OBOLON says it right after it is given)
    if (!listed || !/\{(name|bati)\}/.test(listed.text)) return done(null, 'not a name line');
    const batiRef = this.cfg.FISH_API_KEY && this.batiVoice && listed.who === BATI ? await this.batiVoice.voiceOf(userId).catch(() => null) : null;
    const it = this.itemFor(nl, body.key, await this.spokenNames(userId, body.names), batiRef, userId, origin);
    if (!it) return done(null, 'names missing');
    const [had] = await this.db.write
      .select({ url: lineVoices.url })
      .from(lineVoices)
      .where(and(eq(lineVoices.userId, userId), eq(lineVoices.hash, it.hash)));
    if (had?.url) return done(had.url, 'made before');
    if ((await this.dayCount(userId)) > DAILY) return done(null, 'daily limit');
    // the background asks do not queue it meanwhile (a failure lets them try it again)
    const mark = `lv:${userId}:${it.hash}`;
    await this.kv.set(mark, '1', 900).catch(() => undefined);
    try {
      const p = it.job;
      const quick: JobPayloads['voice.line'] = p.spec.model ? p : { ...p, model: BATI_SAYS_MODEL };
      const filter = storyVoiceFilter(quick.spec, quick.tempo);
      const raw = quick.spec.model ? await this.fish(quick, filter) : await this.gemini(quick, filter, 2);
      const m = await this.media.storeAudio(userId, 'audio/mpeg', await tightenPauses(await level(raw), 64), origin);
      await this.db.write.insert(lineVoices).values({ userId, hash: it.hash, url: m.url }).onConflictDoNothing();
      return done(m.url, `${listed.who}, ${quick.spec.model ? 'fish' : quick.model}`);
    } catch (e) {
      await this.kv.del(mark).catch(() => undefined);
      this.log.warn(`name line now failed: ${String(e)}`);
      return done(null, 'failed');
    }
  }

  /** words to be read aloud with the member's name in them: the name by its reading (M-R350) */
  async readAloud(userId: string, text: string): Promise<string> {
    try {
      const [u] = await this.db.write.select({ displayName: users.displayName, nameReading: users.nameReading }).from(users).where(eq(users.id, userId));
      return u?.displayName && u.nameReading ? readNamesAloud(text, [{ name: u.displayName, reading: u.nameReading }]) : text;
    } catch {
      return text;
    }
  }

  private async slot<T>(fn: () => Promise<T>): Promise<T> {
    if (this.running >= AT_ONCE) await new Promise<void>((r) => this.waiting.push(r));
    this.running++;
    try {
      return await fn();
    } finally {
      this.running--;
      this.waiting.shift()?.();
    }
  }

  /** the job: voice one line, keep it, remember it */
  async make(p: JobPayloads['voice.line']): Promise<void> {
    const [had] = await this.db.write
      .select({ hash: lineVoices.hash })
      .from(lineVoices)
      .where(and(eq(lineVoices.userId, p.userId), eq(lineVoices.hash, p.hash)));
    if (had) return;
    const mp3 = await this.slot(() => this.voice(p));
    const m = await this.media.storeAudio(p.userId, 'audio/mpeg', mp3, p.origin);
    await this.db.write.insert(lineVoices).values({ userId: p.userId, hash: p.hash, url: m.url }).onConflictDoNothing();
    this.log.log(`${p.who} line voiced for ${p.userId}`);
  }

  /**
   * The line in its character's voice, at the speed of the pre-made lines around it: up to three takes, the one
   * nearest the speaker's pace (a take far too quick for its words was cut off), then the same loudness (−18 LUFS).
   */
  private async voice(p: JobPayloads['voice.line']): Promise<Buffer> {
    const filter = storyVoiceFilter(p.spec, p.tempo);
    const chars = spokenChars(p.text);
    const pace = p.pace ?? 5;
    const off = (sec: number) => (chars / sec > 13 ? 9 : Math.abs(Math.log(chars / sec / pace)));
    let best: { mp3: Buffer; off: number } | null = null;
    for (let take = 0; take < 3; take++) {
      // client 2026-11-30: no long silence inside the line (@obolo/shared voicePause.ts; our MP3s are 64 kbit/s) — cut
      // before it is timed, as the pre-made lines its pace is measured from are
      const mp3 = await tightenPauses(p.spec.model ? await this.fish(p, filter) : await this.gemini(p, filter), 64);
      const o = off(seconds(mp3));
      if (!best || o < best.off) best = { mp3, off: o };
      if (chars < 6 || best.off < 0.12) break;
    }
    return level(best!.mp3);
  }

  private async fish(p: JobPayloads['voice.line'], filter: string): Promise<Buffer> {
    if (!this.cfg.FISH_API_KEY) throw new Error('FISH_API_KEY is not set');
    const raw = await textToSpeech(this.cfg.FISH_API_KEY, this.cfg.FISH_MODEL, { text: ttsText(p.text), referenceId: p.spec.model!, pauses: 'keep' });
    return finish(raw, [], filter);
  }

  private async gemini(p: JobPayloads['voice.line'], filter: string, attempts = 4): Promise<Buffer> {
    const prompt = storyVoicePrompt(p.spec.brief ?? p.brief, p.act, p.text);
    // client 2026-12-08 (Google's prepaid credit ran out): Gemini TTS on Runware first, the same prebuilt voice
    const rw = runwareKeyFromEnv();
    if (rw) {
      for (let attempt = 0; attempt < Math.min(attempts, 2); attempt++) {
        const got = await runwareGeminiSpeech(rw, { text: ttsText(p.text), style: prompt.slice(0, Math.max(0, prompt.lastIndexOf('\n\n'))).slice(0, 1500), voice: p.spec.voice, model: p.model }).catch((e) => (this.log.warn(`runware tts: ${String(e).slice(0, 200)}`), null));
        if (got) return finish(got.data, [], filter);
      }
    }
    const key = this.cfg.GEMINI_API_KEY;
    if (!key) throw new Error('GEMINI_API_KEY is not set');
    for (let attempt = 0; attempt < attempts; attempt++) {
      const res = await fetch(`${GEMINI}/models/${p.model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: p.spec.voice } } } } }),
        signal: AbortSignal.timeout(120_000),
      });
      const j = meteredGemini(p.model, await res.json().catch(() => ({}))) as { candidates?: { content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] } }[]; error?: { message: string } };
      const part = j.candidates?.[0]?.content?.parts?.find((x) => x.inlineData?.data);
      if (!part) {
        // busy, or a short line it would not voice this time (finishReason OTHER): try again
        const other = JSON.stringify(j).includes('"OTHER"');
        if (res.status === 429 || res.status >= 500 || other) {
          await new Promise((r) => setTimeout(r, (other ? 1500 : 5000) * (attempt + 1)));
          continue;
        }
        throw new Error(`gemini tts ${res.status} ${j.error?.message ?? ''}`.trim());
      }
      const rate = part.inlineData!.mimeType?.match(/rate=(\d+)/)?.[1] ?? '24000';
      return finish(Buffer.from(part.inlineData!.data!, 'base64'), ['-f', 's16le', '-ar', rate, '-ac', '1'], filter);
    }
    throw new Error('the voice service kept failing');
  }
}
