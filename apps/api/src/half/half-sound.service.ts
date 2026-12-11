import { HttpStatus, Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { ELEVEN_MUSIC_USD_PER_MIN, ELEVEN_V3_MODEL, elevenAddVoice, elevenDeleteVoice, elevenListVoices, elevenMusic, elevenTts, YOUTUBE_LINK, type LlmProvider } from '@obolo/ai';
import {
  HALF_COMPASS_OMAKASE,
  HALF_COMPASS_PROMPT,
  HALF_SEED_CARDS,
  HALF_SEED_COLORS,
  HALF_SONG_BPM,
  HALF_SONG_MS,
  HALF_SOUND_MANA,
  halfSongHalfTime,
  halfSongStyle,
  halfSpeakText,
  readHalfCompass,
  type HalfCompass,
  type HalfCompassBody,
  type HalfSeedBody,
  type HalfSeedColor,
  type HalfSeedsView,
  type HalfSongBody,
  type HalfSpeakBody,
  type HalfSpeakView,
  type HalfTrial,
  type MakeKind,
  type SongLyrics,
  type SongView,
} from '@obolo/shared';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { apiError } from '../common/errors';
import { AppConfig, CONFIG } from '../config';
import { Database } from '../db/db';
import { songs, users } from '../db/schema';
import type { KvStore } from '../infra/kv';
import { BUDDY_LLM, KV, LYRICS_LLM } from '../infra/tokens';
import { MediaService } from '../media/media.service';
import { SongService } from '../compose/song.service';
import { toMp3 } from '../voice/audio';
import { canCloneVoice } from '../voice/media-consent';
import { LedgerService } from '../wallet/ledger.service';
import { HalfMakeService } from './half-make.service';

/** onboarding_json.half_seeds: the three seeds' read cards (JSON: {red: [{card, id}], …}) — the files are the member's own (R2) */
export const HALF_SEEDS_KEY = 'half_seeds';
type SeedCard = { card: number; id: string; url?: string };
type SeedCards = Partial<Record<HalfSeedColor, SeedCard[]>>;
export function readHalfSeeds(raw: string | undefined): SeedCards {
  if (!raw) return {};
  try {
    const j = JSON.parse(raw) as Record<string, unknown>;
    const out: SeedCards = {};
    for (const c of HALF_SEED_COLORS) {
      const v = j[c];
      if (Array.isArray(v)) out[c] = v.filter((x): x is SeedCard => !!x && typeof (x as { id?: unknown }).id === 'string' && typeof (x as { card?: unknown }).card === 'number');
    }
    return out;
  } catch {
    return {};
  }
}
export const seedsView = (s: SeedCards): HalfSeedsView => ({ red: s.red?.length ?? 0, blue: s.blue?.length ?? 0, yellow: s.yellow?.length ?? 0 });

/**
 * the temporary voice's name: the member's whole id (account deletion finds it, voice/elevenlabs.ts) and when it was made
 * (the cleanup removes one left behind after TMP_VOICE_MAX_AGE_MS)
 */
export const tmpVoiceName = (userId: string, at = Date.now()) => `obolo-${userId}-tmp-${at.toString(36)}`;
const TMP_NAME = /^obolo-[0-9a-f-]{36}-tmp-([0-9a-z]+)$/;
export function tmpVoiceAge(name: string, now = Date.now()): number | null {
  const m = TMP_NAME.exec(name);
  if (!m) return null;
  const at = parseInt(m[1], 36);
  return Number.isFinite(at) ? now - at : null;
}
export const TMP_VOICE_MAX_AGE_MS = 10 * 60_000;
export const TMP_VOICE_SWEEP_EVERY_MS = 15 * 60_000;
/** one temporary voice at a time on the account (its voice slots are few): the lock's key and how long a holder may keep it */
const CLONE_LOCK = 'half:clone-lock';
const CLONE_LOCK_SEC = 90;

/** {bati2}'s lyrics for the 中級 song: a short verse and a chorus with the place in it (JSON) */
export const HALF_LYRICS_SYSTEM = [
  'あなたは{bati2}（青年くらい、一人称は「僕」）。{name}と一緒に作る、20秒の短い歌の歌詞を書く。',
  '入力：場所（{place}）と、曲の雰囲気の言葉。',
  '・Aメロ2行、サビ2行。1行は12文字くらいまで。ひらがな多めの、やさしい日本語。',
  '・サビに〈場所〉の言葉を、そのまま必ず入れる。',
  '・ほかの曲の歌詞・曲名・人の名前は書かない。',
  'JSON だけ：{"title": "曲名（10文字まで）", "verse": ["…", "…"], "chorus": ["…", "…"]}',
].join('\n');
export function readHalfLyrics(raw: string, place: string): { title: string; verse: string[]; chorus: string[] } | null {
  const m = /\{[\s\S]*\}/.exec(raw ?? '');
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as { title?: unknown; verse?: unknown; chorus?: unknown };
    const lines = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map((x) => x.trim().slice(0, 24)).filter(Boolean).slice(0, 2) : []);
    const verse = lines(j.verse);
    let chorus = lines(j.chorus);
    if (verse.length < 1 || chorus.length < 1) return null;
    if (!chorus.some((l) => l.includes(place.slice(0, 12)))) chorus = [`${place.slice(0, 12)}へ`, ...chorus].slice(0, 2);
    const title = typeof j.title === 'string' && j.title.trim() ? j.title.trim().slice(0, 10) : `${place.slice(0, 8)}の歌`;
    return { title, verse, chorus };
  } catch {
    return null;
  }
}
export const halfLyricsFallback = (place: string) => ({ title: `${place.slice(0, 8)}の歌`, verse: ['ふたりで ひらく ちず', 'まだ しらない そら'], chorus: [`${place.slice(0, 12)}へ`, 'いっしょに いこう'] });

/** a song from Bluena → its four (words only: the song's own design, never its sound) */
function compassOfSong(d: { genre?: string; mood?: string; bpm?: number; instrumentalPrompt?: string }): HalfCompass {
  const bpm = d.bpm ?? 120;
  const tempo = bpm >= 125 ? '速め' : bpm < 95 ? 'ゆっくり' : 'ふつう';
  const p = (d.instrumentalPrompt ?? '').toLowerCase();
  const instrument = /piano|ピアノ/.test(p) ? 'ピアノ' : /guitar|ギター/.test(p) ? 'ギター' : /synth|シンセ/.test(p) ? 'シンセ' : 'バンド';
  return { genre: (d.genre || 'ポップス').slice(0, 16), tempo, instrument, mood: (d.mood || 'あかるい').slice(0, 16) };
}

/**
 * 半月編 H3 / H4 (story P06, M-R494 / M-R495 / M-R502): the 中級 voice (HALF-S002) and song (HALF-S004), and the
 * compass. Client decisions 2026-12-11: ElevenLabs on a paid plan (IVC, eleven_v3, Music); no voice is left on the
 * ElevenLabs account — a seed's voice is made for one reading and deleted at once (one at a time; a sweep removes any
 * left behind); consent: under 13 never, 13〜14 with the guardian's, 15 and over their own (canCloneVoice). The makings
 * use mana as usual (HALF_SOUND_MANA), once each (the tutorial's once-keys), given back when they fail.
 */
@Injectable()
export class HalfSoundService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('HalfSound');
  private sweepTimer: ReturnType<typeof setInterval> | null = null;
  /** this instance's queue for the temporary voice (the KV lock holds it across instances) */
  private chain: Promise<unknown> = Promise.resolve();

  constructor(
    @Inject(CONFIG) private readonly cfg: AppConfig,
    private readonly db: Database,
    private readonly media: MediaService,
    private readonly ledger: LedgerService,
    private readonly songs: SongService,
    private readonly make: HalfMakeService,
    @Inject(KV) private readonly kv: KvStore,
    @Optional() @Inject(BUDDY_LLM) private readonly looker?: LlmProvider,
    @Optional() @Inject(LYRICS_LLM) private readonly lyricsLlm?: LlmProvider,
  ) {}

  onModuleInit() {
    if (!this.cfg.ELEVENLABS_API_KEY || process.env.NODE_ENV === 'test') return;
    this.sweepTimer = setInterval(() => void this.sweep(), TMP_VOICE_SWEEP_EVERY_MS);
    this.sweepTimer.unref?.();
  }
  onModuleDestroy() {
    if (this.sweepTimer) clearInterval(this.sweepTimer);
  }

  /** the temporary voices left behind (a reading that died between make and delete): removed after 10 minutes */
  async sweep(now = Date.now()): Promise<number> {
    const key = this.cfg.ELEVENLABS_API_KEY;
    if (!key) return 0;
    try {
      let n = 0;
      for (const v of await elevenListVoices(key, '-tmp-')) {
        const age = tmpVoiceAge(v.name, now);
        if (age != null && age > TMP_VOICE_MAX_AGE_MS && (await elevenDeleteVoice(key, v.voiceId))) n++;
      }
      if (n) this.log.warn(`swept ${n} temporary voice(s) left on ElevenLabs`);
      return n;
    } catch (e) {
      this.log.warn(`temporary voice sweep failed: ${String(e).slice(0, 160)}`);
      return 0;
    }
  }

  private async user(userId: string) {
    const [u] = await this.db.write.select().from(users).where(and(eq(users.id, userId), isNull(users.deletedAt)));
    if (!u) throw apiError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'User not found');
    return u;
  }

  // --- HALF-S002: the seeds ---------------------------------------------------------------------------------------

  async seeds(userId: string): Promise<HalfSeedsView> {
    const u = await this.user(userId);
    return seedsView(readHalfSeeds(u.onboardingJson?.[HALF_SEEDS_KEY]));
  }

  /** one read card of a seed, kept as MP3 (the member's own; a card read again replaces it) */
  async seed(userId: string, body: HalfSeedBody, origin: string): Promise<{ color: HalfSeedColor; card: number; seeds: HalfSeedsView }> {
    if (body.card > HALF_SEED_CARDS[body.color].length) throw apiError(HttpStatus.BAD_REQUEST, 'BAD_CARD', 'No such card');
    const raw = Buffer.from(body.audio.data, 'base64');
    if (raw.length < 3_000) throw apiError(HttpStatus.BAD_REQUEST, 'VOICE_TOO_SHORT', 'The recording is too short');
    const u = await this.user(userId);
    if (!canCloneVoice(u)) throw apiError(HttpStatus.FORBIDDEN, 'CONSENT_REQUIRED', 'The voice cannot be used for this account');
    let mp3: Buffer;
    try {
      mp3 = await toMp3(raw);
    } catch (e) {
      this.log.warn(`half seed convert failed: ${String(e)}`);
      throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'BAD_AUDIO', 'Could not read this recording');
    }
    const kept = await this.media.storeAudio(userId, 'audio/mpeg', mp3, origin);
    let old: string | undefined;
    let seeds: SeedCards = {};
    await this.db.write.transaction(async (tx) => {
      const [row] = await tx.select({ j: users.onboardingJson }).from(users).where(eq(users.id, userId)).for('update');
      seeds = readHalfSeeds(row?.j?.[HALF_SEEDS_KEY]);
      const list = (seeds[body.color] ?? []).filter((c) => {
        if (c.card === body.card) old = c.url;
        return c.card !== body.card;
      });
      seeds[body.color] = [...list, { card: body.card, id: kept.id, url: kept.url }].sort((a, b) => a.card - b.card);
      await tx
        .update(users)
        .set({ onboardingJson: sql`jsonb_set(coalesce(${users.onboardingJson}, '{}'::jsonb), ARRAY[${HALF_SEEDS_KEY}]::text[], to_jsonb(${JSON.stringify(seeds)}::text), true)`, updatedAt: new Date() })
        .where(eq(users.id, userId));
    });
    const was = old as string | undefined;
    if (was) void this.media.removeByUrl(userId, was).catch(() => undefined);
    return { color: body.color, card: body.card, seeds: seedsView(seeds) };
  }

  /** the once-key and the mana; one release gives both back */
  private async begin(userId: string, trial: HalfTrial, kind: MakeKind, price: number, refId?: string): Promise<() => Promise<void>> {
    const release = await this.make.claim(userId, trial);
    try {
      const fee = await this.ledger.charge(this.db, userId, kind, refId, { required: false, price });
      return async () => {
        await fee.refund().catch((e) => this.log.error(`half ${trial} refund failed for ${userId}: ${String(e)}`));
        await release();
      };
    } catch (e) {
      await release();
      throw e;
    }
  }

  /** the account's one temporary voice at a time: this instance's queue, then the KV lock (across instances) */
  private exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(async () => {
      let got = false;
      for (let k = 0; k < 40 && !got; k++) {
        got = (await this.kv.incr(CLONE_LOCK, CLONE_LOCK_SEC)) === 1;
        if (!got) await new Promise((r) => setTimeout(r, 1500));
      }
      if (!got) throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'VOICE_BUSY', 'The voice room is busy');
      try {
        return await fn();
      } finally {
        await this.kv.del(CLONE_LOCK).catch(() => undefined);
      }
    });
    this.chain = run.catch(() => undefined);
    return run;
  }

  /**
   * HALF-S002: the line said, read by the kororin in the chosen seed's voice with the chosen feeling (eleven_v3). The
   * seed's voice is made on ElevenLabs for this reading only and deleted right after (also when the reading fails).
   */
  async speak(userId: string, body: HalfSpeakBody, origin: string): Promise<HalfSpeakView> {
    const key = this.cfg.ELEVENLABS_API_KEY;
    if (!key) throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'VOICE_OFF', 'The voice service is not connected');
    const u = await this.user(userId);
    if (!canCloneVoice(u)) throw apiError(HttpStatus.FORBIDDEN, 'CONSENT_REQUIRED', 'The voice cannot be used for this account');
    const cards = readHalfSeeds(u.onboardingJson?.[HALF_SEEDS_KEY])[body.color] ?? [];
    if (!cards.length) throw apiError(HttpStatus.CONFLICT, 'NO_SEED', 'This seed has no recording yet');
    const release = await this.begin(userId, 'voice', 'cuteVoice', HALF_SOUND_MANA.voice);
    try {
      const files: { data: Buffer; mime: string }[] = [];
      for (const c of cards) {
        const a = await this.media.imageData(userId, c.id, 'audio').catch(() => null);
        if (a) files.push({ data: a.data, mime: a.mime || 'audio/mpeg' });
      }
      if (!files.length) throw apiError(HttpStatus.CONFLICT, 'NO_SEED', 'This seed has no recording yet');
      const mp3 = await this.exclusive(async () => {
        const voiceId = await elevenAddVoice(key, { name: tmpVoiceName(userId), files });
        try {
          return await elevenTts(key, { text: halfSpeakText(body.text, body.feeling), voiceId, model: ELEVEN_V3_MODEL, languageCode: 'ja', keepTags: true, timeoutMs: 40_000 });
        } finally {
          const gone = await elevenDeleteVoice(key, voiceId).catch(() => false);
          if (!gone) this.log.warn(`temporary voice ${voiceId} not deleted at once (the sweep will)`);
        }
      });
      const m = await this.media.storeAudio(userId, 'audio/mpeg', mp3, origin);
      return { url: m.url, text: body.text, feeling: body.feeling, color: body.color };
    } catch (e) {
      this.log.warn(`half voice failed for ${userId}: ${String(e).slice(0, 200)}`);
      await release();
      throw e instanceof Error && 'getStatus' in e ? e : apiError(HttpStatus.BAD_GATEWAY, 'VOICE_FAILED', 'Could not read it');
    }
  }

  // --- HALF-S004: the compass and the song ---------------------------------------------------------------------------

  /**
   * The compass: a loved song's four (genre, tempo feel, instruments, mood) — from a YouTube link watched by Gemini (via
   * Runware), a song of the member's in Bluena (its own words), or おまかせ. The link is not kept; nothing else is read.
   */
  async compass(userId: string, body: HalfCompassBody): Promise<HalfCompass> {
    if (body.omakase) return HALF_COMPASS_OMAKASE[Math.floor(Math.random() * HALF_COMPASS_OMAKASE.length)];
    if (body.songId) {
      const [s] = await this.db.read.select({ d: songs.designJson }).from(songs).where(and(eq(songs.id, body.songId), eq(songs.userId, userId), isNull(songs.deletedAt)));
      if (!s) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Song not found');
      return compassOfSong((s.d ?? {}) as { genre?: string; mood?: string; bpm?: number; instrumentalPrompt?: string });
    }
    const url = YOUTUBE_LINK.exec(body.link ?? '')?.[0];
    if (!url || !this.looker?.perceive) throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'COMPASS_UNREADABLE', 'This link cannot be read');
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const raw = await Promise.race([this.looker.perceive({ url }, HALF_COMPASS_PROMPT), new Promise<never>((_, no) => (timer = setTimeout(() => no(new Error('timeout')), 30_000)))]);
      const c = readHalfCompass(raw);
      if (!c) throw new Error('not read');
      return c;
    } catch {
      throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'COMPASS_UNREADABLE', 'This link cannot be read');
    } finally {
      clearTimeout(timer);
    }
  }

  /** {bati2}'s lyrics (the chorus carries the place); a plain fallback when the writer is away */
  private async lyrics(place: string, cards: string[]) {
    if (this.lyricsLlm) {
      const raw = await this.lyricsLlm
        .chat({ system: HALF_LYRICS_SYSTEM, history: [{ role: 'user', text: JSON.stringify({ place, mood: cards }) }], json: true, temperature: 0.8, maxOutputTokens: 400 })
        .catch(() => '');
      const l = readHalfLyrics(raw, place);
      if (l) return l;
    }
    return halfLyricsFallback(place);
  }

  /**
   * HALF-S004: the 中級 song — ElevenLabs Music, 20 s at BPM 135 (the radio joins it to the first trip's song), from the
   * compass's words only and {bati2}'s lyrics. Kept as the member's song (Bluena); once; HALF_SOUND_MANA.song.
   */
  async song(userId: string, body: HalfSongBody, origin: string): Promise<SongView> {
    const key = this.cfg.ELEVENLABS_API_KEY;
    if (!key) throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'MUSIC_OFF', 'The music service is not connected');
    const release = await this.begin(userId, 'song', 'song', HALF_SOUND_MANA.song);
    try {
      const l = await this.lyrics(body.place, body.cards);
      const styles = halfSongStyle(body.cards);
      const half = halfSongHalfTime(body.cards);
      const verseMs = 8_000;
      const data = await elevenMusic(key, {
        styles: half ? [...styles, 'half-time feel'] : styles,
        avoid: ['spoken word', 'long intro'],
        sections: [
          { name: 'Verse', styles: ['soft start'], ms: verseMs, lines: l.verse },
          { name: 'Chorus', styles: ['catchy', 'full band'], ms: HALF_SONG_MS - verseMs, lines: l.chorus },
        ],
      });
      const lyrics: SongLyrics = { title: l.title, blocks: [{ section: 'verse', hints: [], lines: l.verse }, { section: 'chorus', hints: [], lines: l.chorus }] };
      return await this.songs.createMade(
        userId,
        { title: l.title, data, bpm: HALF_SONG_BPM, genre: body.cards[0] ?? 'ポップス', mood: body.cards[3] ?? body.cards[body.cards.length - 1] ?? '', lyrics, styles, costUsd: (HALF_SONG_MS / 60_000) * ELEVEN_MUSIC_USD_PER_MIN, model: 'elevenlabs:music_v1' },
        origin,
      );
    } catch (e) {
      this.log.warn(`half song failed for ${userId}: ${String(e).slice(0, 300)}`);
      await release();
      throw e instanceof Error && 'getStatus' in e ? e : apiError(HttpStatus.BAD_GATEWAY, 'MUSIC_FAILED', 'Could not make the song');
    }
  }
}
