import { HttpException, HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { applyMixEdit, type ChatTurn, type LlmProvider, moderateText, parseSingDirection, parseSongEdit, phraseText, singDirectionSystem, songEditSystem } from '@obolo/ai';
import { featKimorinTitle, lyricBlockKeys, lyricBlockLabels, lyricsPrompt, lyricsSheet, normalSongTask, phrasesAtTempo, premiumSongTask, repaintSongTask, SONG_DEFAULT_TEMPO, songGenSeconds, songSeconds, type MusicProvider, type RunwareAudioTask, type FullSongBody, type SingBody, type SingDirection, type SongEditBody, type SongEditCommand, type SongEditResult, type SongLyrics, type SongMix, type SongPhrase, type SongView, type SongVoiceVersion, type VoiceSlot } from '@obolo/shared';
import { and, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { apiError } from '../common/errors';
import { AppConfig, CONFIG } from '../config';
import { Database } from '../db/db';
import { followSong } from '../planets/song-follow';
import { moonWorks, songs, users } from '../db/schema';
import { LLM } from '../infra/tokens';
import { MediaService } from '../media/media.service';
import { VoiceService } from '../voice/voice.service';
import { guideWav, mixStems, preparePhrase, renderSong } from './mix';
import { generateInstrumental, generateSong, splitSong, voiceSong, type MadeSong } from './music.client';
import { canUseMedia } from '../voice/media-consent';
import { audioSeconds, runwareAudio, type RunwareSong } from './runware-music';
import { stretchSong } from './tweak';
import type { TweakDesign } from './song-tweak.service';
import { SongTitleVoiceService } from './song-title-voice.service';

/** What is stored in songs.design_json. */
interface StoredDesign {
  genre: string;
  mood: string;
  bpm: number;
  keyRoot: number;
  scale: 'major' | 'minor';
  progression: number[];
  seconds: number;
  instrumentalPrompt: string;
  /** the design melody split per line (for the optional Fish guide, P-VOICE-5) */
  lineMelody: { midi: number | null; beats: number }[][];
  /**
   * 'acestep' = sung by the music studio as one take (2026-10-09); absent = Fish line by line; R17 'runware' = sung on
   * Runware (one mix): `vocalsUrl` / `guideUrl` come once our GPU split it (SongService.split), the line times with them;
   * 半月編 H4 'elevenlabs' = the 中級 song made on ElevenLabs Music (one mix, 20 s at BPM 135)
   */
  engine?: 'acestep' | 'runware' | 'elevenlabs';
  /** R17: sung by the secret spell's engine */
  premium?: boolean;
  /** R17 runware: the song as Runware made it (MP3; what the split and a repaint start from) */
  sourceUrl?: string;
  /** R17 runware: Runware's own cost of the song (USD) and the task */
  cost?: { usd: number | null; model: string; taskUUID: string };
  /** R17 runware: whether the line times are real (the split's alignment) or spread over the song */
  timed?: boolean;
  /** acestep: the vocal stem (HTDemucs; in the member's voice when Seed-VC could) — the instrumental stem is songs.instrumental_url */
  vocalsUrl?: string;
  /** acestep: the studio's own vocal before the voice change (for swapping voices later) */
  guideUrl?: string;
  /** acestep: whether the vocal is in the member's voice */
  voiced?: boolean;
  /** R13: the lyrics with metatags it was sung from (the yes covered them) */
  lyrics?: SongLyrics;
  /** planets 2-1: the spell said yes to (its genre / mood / theme words become the song's hidden planet tags) */
  spell?: FullSongBody['spell'];
}

/** R13: the sung lines of lyrics with metatags, each with the engine's section, its block's label and key */
export function lyricLinesOf(l: SongLyrics): { section: SongPhrase['section']; text: string; label: string; block: string }[] {
  const labels = lyricBlockLabels(l);
  const keys = lyricBlockKeys(l);
  const engine = (s: string): SongPhrase['section'] => (s === 'chorus' || s === 'final-chorus' ? 'chorus' : s === 'bridge' ? 'bridge' : 'verse');
  return l.blocks.flatMap((b, i) => b.lines.map((text) => ({ section: engine(b.section), text, label: labels[i], block: keys[i] })));
}

/** How the singer should sing, by genre (studio lab r05: rap lines were skipped / mumbled with pop words). */
export function vocalWords(genre: string, instrumentalPrompt = '') {
  const g = `${genre} ${instrumentalPrompt}`.toLowerCase();
  if (/hip ?hop|rap|trap/.test(g)) return 'japanese rap vocal, rhythmic flow, clear diction, every word pronounced';
  if (/kids|children|nursery/.test(g)) return 'bright cheerful japanese vocal, simple sing-along melody, clear diction';
  if (/ballad/.test(g)) return 'emotional japanese vocal, smooth legato, clear lead singer';
  if (/rock|punk|metal/.test(g)) return 'powerful japanese rock vocal, clear lead singer';
  return 'catchy japanese pop vocal, clear lead singer, expressive singing';
}

/** What the music studio is asked for: the design's sound, with a lead vocal (not "no vocals"). */
function songPrompt(instrumentalPrompt: string, genre = '') {
  const base = instrumentalPrompt
    .replace(/\s*,?\s*(no vocals?|instrumental( only)?|without vocals?)\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `${base}, ${vocalWords(genre, base)}`.slice(0, 500);
}

/** Lyric lines (in order) with when they are sung: the studio's own times, else spread over the song. */
function timedPhrases(lines: { section: SongPhrase['section']; text: string; label?: string; block?: string }[], made: Pick<MadeSong, 'lines' | 'seconds'>, bpm: number, url: string): SongPhrase[] {
  const spb = 60 / bpm;
  const times = made.lines;
  const start0 = times[0]?.start ?? made.seconds * 0.1;
  return lines.map((l, i) => {
    let start: number;
    let end: number;
    if (i < times.length) ({ start, end } = times[i]);
    else {
      // lines without a time (the alignment found fewer): share out what is left after the last one
      const from = times.length ? times[times.length - 1].end : start0;
      const each = Math.max(1, (made.seconds - from) / Math.max(1, lines.length - times.length));
      start = from + (i - times.length) * each;
      end = start + each * 0.9;
    }
    const next = i + 1 < times.length ? times[i + 1].start : end + 0.3;
    return {
      index: i,
      section: l.section,
      text: l.text,
      ...(l.label ? { label: l.label, block: l.block } : {}),
      slot: 'self' as const,
      url,
      seconds: Math.round(Math.max(0.3, end - start) * 100) / 100,
      startBeat: Math.round((start / spb) * 1000) / 1000,
      beats: Math.round(((Math.max(end, next) - start) / spb) * 1000) / 1000,
    };
  });
}

const PLAIN_DIRECTION: SingDirection = { style: [], sections: [], speed: 1, volume: 0, breathEvery: 0 };

type SongRow = typeof songs.$inferSelect;

const DEFAULT_MIX: Omit<SongMix, 'gaps'> = { tempo: 1, vocalDb: 0, bgmDb: 0, delayBeats: 0 };
const why = (e: unknown) =>
  String(e instanceof Error ? e.message : e)
    .replace(/\s+/g, ' ')
    .slice(0, 160);

/** Run async jobs a few at a time (Fish calls for the lines of one song). */
async function pool<T, R>(items: T[], n: number, fn: (t: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

/**
 * Mercury songs with vocals (client spec 2026-10-07): sing each lyric line in the member's voice
 * (one Fish call per line), mix over the instrumental, and keep every part so chat edits re-use
 * what they can. Only a lyric / voice change calls Fish again (for those lines), only a genre
 * change calls the GPU again; tempo, volume and timing are re-mixes.
 */
@Injectable()
export class SongService {
  private readonly log = new Logger('Song');
  constructor(
    @Inject(LLM) private readonly llm: LlmProvider,
    @Inject(CONFIG) private readonly cfg: AppConfig,
    private readonly db: Database,
    private readonly media: MediaService,
    private readonly voice: VoiceService,
    /** client 2026-11-25: the title read in the maker's own voice (when they have one), queued once a song is made */
    @Optional() private readonly titleVoice?: SongTitleVoiceService,
  ) {}

  /** a song just made: its title read in the maker's voice, in the background (never fails the song) */
  private async made(userId: string, row: SongRow, origin: string): Promise<SongView> {
    await this.titleVoice?.later(userId, row.id, origin).catch(() => false);
    return this.view(row);
  }

  // --- create -----------------------------------------------------------------------------------

  async create(userId: string, body: SingBody, origin: string): Promise<SongView> {
    const lyrics = body.sections.flatMap((s) => s.lines.map((l) => l.text)).join('\n');
    if ((await moderateText(lyrics)).flagged) throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'CONTENT_FLAGGED', 'This cannot be sung');
    await this.voice.voiceId(userId, body.slot); // registered? (fails fast before any paid call)
    const instrumental = await this.media.audioByUrl(userId, body.instrumentalUrl);
    if (!instrumental) throw apiError(HttpStatus.NOT_FOUND, 'INSTRUMENTAL_NOT_FOUND', 'Make the instrumental first');

    const song = { title: body.title, genre: body.genre, mood: body.mood, bpm: body.bpm, keyRoot: body.keyRoot, scale: body.scale, sections: body.sections };
    let raw = '';
    try {
      raw = await this.llm.chat({ system: singDirectionSystem(song), history: [{ role: 'user', text: '歌い方を決めて' }], json: true, temperature: 0.6, maxOutputTokens: 400 });
    } catch (e) {
      this.log.warn(`sing direction failed, using the default: ${String(e)}`);
    }
    const direction = parseSingDirection(raw, song);

    // the lines with where they sit in the design, and the design melody split per line
    let beat = 0;
    let note = 0;
    const lineMelody: StoredDesign['lineMelody'] = [];
    const lines = body.sections.flatMap((s) =>
      s.lines.map((l) => {
        const startBeat = beat;
        beat += l.beats;
        const notes: StoredDesign['lineMelody'][number] = [];
        let b = 0;
        while (note < body.melody.length && b < l.beats - 1e-6) {
          notes.push(body.melody[note]);
          b += body.melody[note++].beats;
        }
        lineMelody.push(notes);
        return { section: s.name, text: l.text, startBeat, beats: l.beats };
      }),
    );
    const design: StoredDesign = {
      genre: body.genre,
      mood: body.mood,
      bpm: body.bpm,
      keyRoot: body.keyRoot,
      scale: body.scale,
      progression: body.progression,
      seconds: body.seconds,
      instrumentalPrompt: body.instrumentalPrompt,
      lineMelody,
    };
    const phrases = await pool(lines, 4, (l, i) =>
      this.singLine(userId, origin, design, direction, { index: i, section: l.section, text: l.text, slot: body.slot, startBeat: l.startBeat, beats: l.beats }),
    );
    const mix: SongMix = { ...DEFAULT_MIX, gaps: phrases.map(() => 0) };
    const out = await this.render(userId, origin, instrumental, design.bpm, phrases, mix);
    const [row] = await this.db.write
      .insert(songs)
      .values({
        userId,
        title: body.title,
        designJson: design as unknown as Record<string, unknown>,
        instrumentalUrl: body.instrumentalUrl,
        phrasesJson: phrases as unknown as Record<string, unknown>[],
        mixJson: mix as unknown as Record<string, unknown>,
        directionJson: direction as unknown as Record<string, unknown>,
        mixUrl: out.url,
        seconds: out.seconds,
      })
      .returning();
    this.log.log(`song ${row.id} ${userId} "${body.title}" ${phrases.length} lines ${out.seconds}s ${JSON.stringify(direction)}`);
    return this.made(userId, row, origin);
  }

  /**
   * The whole song sung by the music studio (client decision 2026-10-09): ACE-Step makes the song
   * with the lyrics, HTDemucs splits vocals / instrumental (both kept for re-mixes), the studio's
   * lyric alignment gives each line its time (MV lyrics, edits).
   */
  /**
   * R17 (client 2026-11-25): which engine sings — the secret spell: MiniMax Music 2.6 on Runware (no fallback: its mana
   * comes back and {bati} offers the normal spell); a normal song: ACE-Step 1.5 XL SFT on Runware (MUSIC_PROVIDER
   * 'runware', the default, with MUSIC_RUNWARE_KEY), our own GPU when MUSIC_PROVIDER is 'gpu', when there is no key, or
   * when Runware fails and the GPU is there.
   */
  async createFull(userId: string, body: FullSongBody, origin: string): Promise<SongView> {
    const lyrics = body.sections.flatMap((s) => s.lines.map((l) => l.text)).join('\n');
    if ((await moderateText(lyrics)).flagged) throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'CONTENT_FLAGGED', 'This cannot be sung');
    const premium = !!body.premium;
    if (premium && !this.cfg.MUSIC_RUNWARE_KEY) throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'MUSIC_OFF', 'The music studio is not connected yet');
    if (premium || this.provider() === 'runware') {
      try {
        return await this.createRunware(userId, body, origin, premium);
      } catch (e) {
        if (premium || !this.cfg.MUSIC_URL) throw e;
        this.log.warn(`runware song failed, our GPU sings it: ${why(e)}`);
      }
    }
    return this.createGpu(userId, body, origin);
  }

  /** R17: where a normal song is sung (Runware unless set to the GPU or without its key) */
  provider(): MusicProvider {
    return this.cfg.MUSIC_PROVIDER !== 'gpu' && this.cfg.MUSIC_RUNWARE_KEY ? 'runware' : 'gpu';
  }

  /** R17: one Runware task (a method, so the tests stand in for it) */
  protected runware(task: RunwareAudioTask): Promise<RunwareSong> {
    return runwareAudio(this.cfg.MUSIC_RUNWARE_KEY!, task);
  }
  protected audioSeconds(data: Buffer): Promise<number> {
    return audioSeconds(data);
  }
  /** R17: the take made `tempo` faster, the pitch kept (a method, so the tests stand in for it) */
  protected stretch(data: Buffer, tempo: number): Promise<{ data: Buffer; seconds: number }> {
    return stretchSong(data, tempo);
  }
  /** R17: the tempo a song is delivered at (SONG_DEFAULT_TEMPO, 1.2 — the app's signature; 1 = as sung) */
  songTempo(): number {
    const t = this.cfg.SONG_DEFAULT_TEMPO ?? SONG_DEFAULT_TEMPO;
    return Number.isFinite(t) && t >= 1 ? t : 1;
  }

  /**
   * R17: the take as delivered — `tempo` faster with the pitch kept, stored next to the take (which stays the original);
   * the lyric times ÷ tempo. A stretch that fails delivers the take as it is (tempo 1), never no song.
   */
  private async deliver(userId: string, origin: string, take: { url: string; data: Buffer; seconds: number; phrases: SongPhrase[] }, tempo: number): Promise<{ mixUrl: string; seconds: number; phrases: SongPhrase[]; tempo: number }> {
    if (Math.abs(tempo - 1) < 0.001) return { mixUrl: take.url, seconds: take.seconds, phrases: take.phrases, tempo: 1 };
    try {
      const fast = await this.stretch(take.data, tempo);
      const m = await this.media.storeAudio(userId, 'audio/mp4', fast.data, origin);
      const phrases = phrasesAtTempo(take.phrases, tempo).map((p) => (p.url === take.url ? { ...p, url: m.url } : p));
      return { mixUrl: m.url, seconds: fast.seconds || Math.round((take.seconds / tempo) * 10) / 10, phrases, tempo };
    } catch (e) {
      this.log.warn(`song tempo ${tempo}× failed, delivered as sung: ${why(e)}`);
      return { mixUrl: take.url, seconds: take.seconds, phrases: take.phrases, tempo: 1 };
    }
  }

  /** R17: the song sung on Runware — one mix (MP3); its stems and line times come later from our GPU, when needed */
  private async createRunware(userId: string, body: FullSongBody, origin: string, premium: boolean): Promise<SongView> {
    const lyrics: SongLyrics = body.lyrics ?? { blocks: body.sections.map((s) => ({ section: s.name, hints: [], lines: s.lines.map((l) => l.text).slice(0, 8) })) };
    const style = songPrompt(body.instrumentalPrompt, body.genre);
    // R17: the length delivered (a minute unless the lyrics or the member say more), sung `tempo` longer, then made faster
    // M-R497: an exact BPM (the story's Mercury song, 135) is delivered as sung, so its BPM stays what was asked
    const tempo = body.exactBpm ? 1 : this.songTempo();
    const seconds = songGenSeconds(songSeconds({ tags: body.spell, lyrics, bpm: body.bpm }), tempo);
    const task = premium
      ? premiumSongTask({ taskUUID: randomUUID(), prompt: style, lyrics })
      : normalSongTask({ taskUUID: randomUUID(), prompt: lyricsPrompt(style, lyrics), lyrics, seconds, language: 'ja', bpm: body.bpm, keyRoot: body.keyRoot, scale: body.scale });
    const got = await this.runware(task);
    const secs = (await this.audioSeconds(got.data)) || seconds;
    const mixM = await this.media.storeAudio(userId, 'audio/mpeg', got.data, origin);
    const lines = body.lyrics ? lyricLinesOf(body.lyrics) : body.sections.flatMap((s) => s.lines.map((l) => ({ section: s.name, text: l.text })));
    const phrases = timedPhrases(lines, { lines: [], seconds: secs }, body.bpm, mixM.url);
    const out = await this.deliver(userId, origin, { url: mixM.url, data: got.data, seconds: secs, phrases }, tempo);
    const design: StoredDesign & TweakDesign = {
      genre: body.genre,
      mood: body.mood,
      bpm: body.bpm,
      keyRoot: body.keyRoot,
      scale: body.scale,
      progression: body.progression,
      seconds: secs,
      instrumentalPrompt: task.positivePrompt,
      lineMelody: [],
      engine: 'runware',
      ...(premium ? { premium: true } : {}),
      sourceUrl: mixM.url,
      voiced: false,
      cost: { usd: got.costUsd, model: got.model, taskUUID: got.taskUUID },
      ...(body.lyrics ? { lyrics: body.lyrics } : {}),
      ...(body.spell ? { spell: body.spell } : {}),
      // R17: the take as sung is the original every free change is made from (at `tempo`); `first` is what was delivered
      ...(out.tempo !== 1 ? { tempo: out.tempo, original: { mixUrl: mixM.url, seconds: secs, phrases }, first: { mixUrl: out.mixUrl, seconds: out.seconds, phrases: out.phrases } } : {}),
    };
    const mix: SongMix = { ...DEFAULT_MIX, gaps: out.phrases.map(() => 0) };
    const [row] = await this.db.write
      .insert(songs)
      .values({
        userId,
        title: body.title,
        designJson: design as unknown as Record<string, unknown>,
        // not split yet: the mix stands in for the instrumental until our GPU splits it (design.vocalsUrl then)
        instrumentalUrl: mixM.url,
        phrasesJson: out.phrases as unknown as Record<string, unknown>[],
        mixJson: mix as unknown as Record<string, unknown>,
        directionJson: PLAIN_DIRECTION as unknown as Record<string, unknown>,
        mixUrl: out.mixUrl,
        seconds: out.seconds,
        ...(body.from === 'atelier' ? { savedAt: new Date() } : {}),
      })
      .returning();
    this.log.log(`song ${row.id} ${userId} "${body.title}" sung on Runware (${got.model}${premium ? ', secret spell' : ''}) ${secs}s, delivered ${out.tempo}× ${out.seconds}s in ${Math.round(got.ms / 1000)}s, cost ${got.costUsd ?? '?'} USD`);
    return this.made(userId, row, origin);
  }

  /**
   * 半月編 H4 (HALF-S004): a song made elsewhere — the 中級 song on ElevenLabs Music (20 s at BPM 135) — kept as one of the
   * member's songs and saved to Bluena at once (the movie, the radio and the game of the 半月編 use it). Its lines spread
   * over the take (no split yet).
   */
  async createMade(userId: string, o: { title: string; data: Buffer; bpm: number; genre: string; mood: string; lyrics: SongLyrics; styles: string[]; costUsd: number | null; model: string }, origin: string): Promise<SongView> {
    const secs = (await this.audioSeconds(o.data)) || 20;
    const mixM = await this.media.storeAudio(userId, 'audio/mpeg', o.data, origin);
    const phrases = timedPhrases(lyricLinesOf(o.lyrics), { lines: [], seconds: secs }, o.bpm, mixM.url);
    const design: StoredDesign = {
      genre: o.genre,
      mood: o.mood,
      bpm: o.bpm,
      keyRoot: 0,
      scale: 'major',
      progression: [],
      seconds: secs,
      instrumentalPrompt: o.styles.join(', '),
      lineMelody: [],
      engine: 'elevenlabs',
      sourceUrl: mixM.url,
      voiced: false,
      cost: { usd: o.costUsd, model: o.model, taskUUID: randomUUID() },
      lyrics: o.lyrics,
    };
    const mix: SongMix = { ...DEFAULT_MIX, gaps: phrases.map(() => 0) };
    const [row] = await this.db.write
      .insert(songs)
      .values({
        userId,
        title: o.title,
        designJson: design as unknown as Record<string, unknown>,
        instrumentalUrl: mixM.url,
        phrasesJson: phrases as unknown as Record<string, unknown>[],
        mixJson: mix as unknown as Record<string, unknown>,
        directionJson: PLAIN_DIRECTION as unknown as Record<string, unknown>,
        mixUrl: mixM.url,
        seconds: secs,
        savedAt: new Date(),
      })
      .returning();
    this.log.log(`song ${row.id} ${userId} "${o.title}" made on ${o.model} ${secs}s (半月編)`);
    return this.made(userId, row, origin);
  }

  /** the song sung by our own GPU (ACE-Step + HTDemucs + Seed-VC in one go): MUSIC_PROVIDER 'gpu', or the fallback */
  private async createGpu(userId: string, body: FullSongBody, origin: string): Promise<SongView> {
    if (!this.cfg.MUSIC_URL) throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'MUSIC_OFF', 'The music studio is not connected yet');
    // R13: the lyric tags' words join the caption (ACE-Step: caption and lyric tags agree)
    const prompt = lyricsPrompt(songPrompt(body.instrumentalPrompt, body.genre), body.lyrics);
    const made = await generateSong(this.cfg.MUSIC_URL, { ...body, prompt, voice: await this.voiceSample(userId) });
    const [mixM, vocM, instM, guideM] = await Promise.all([
      this.media.storeAudio(userId, 'audio/mp4', made.mix, origin),
      this.media.storeAudio(userId, 'audio/mp4', made.vocals, origin),
      this.media.storeAudio(userId, 'audio/mp4', made.instrumental, origin),
      this.media.storeAudio(userId, 'audio/mp4', made.guide, origin),
    ]);
    const lines = body.lyrics ? lyricLinesOf(body.lyrics) : body.sections.flatMap((s) => s.lines.map((l) => ({ section: s.name, text: l.text })));
    const phrases = timedPhrases(lines, made, body.bpm, vocM.url);
    const design: StoredDesign = {
      genre: body.genre,
      mood: body.mood,
      bpm: body.bpm,
      keyRoot: body.keyRoot,
      scale: body.scale,
      progression: body.progression,
      seconds: body.seconds,
      instrumentalPrompt: prompt,
      lineMelody: [],
      engine: 'acestep',
      vocalsUrl: vocM.url,
      guideUrl: guideM.url,
      voiced: made.voiced,
      ...(body.lyrics ? { lyrics: body.lyrics } : {}),
      ...(body.spell ? { spell: body.spell } : {}),
    };
    const mix: SongMix = { ...DEFAULT_MIX, gaps: phrases.map(() => 0) };
    const [row] = await this.db.write
      .insert(songs)
      .values({
        userId,
        title: body.title,
        designJson: design as unknown as Record<string, unknown>,
        instrumentalUrl: instM.url,
        phrasesJson: phrases as unknown as Record<string, unknown>[],
        mixJson: mix as unknown as Record<string, unknown>,
        directionJson: PLAIN_DIRECTION as unknown as Record<string, unknown>,
        mixUrl: mixM.url,
        seconds: made.seconds,
        // R16: a song asked for in the Moon atelier is in Bluena once it is made, even before the app finishes its card
        ...(body.from === 'atelier' ? { savedAt: new Date() } : {}),
      })
      .returning();
    this.log.log(
      `song ${row.id} ${userId} "${body.title}" sung by the studio (${made.voiced ? 'member voice' : 'studio voice'}: ${made.voiceNote}), ${phrases.length} lines (${made.lines.length} timed) ${made.seconds}s`,
    );
    return this.made(userId, row, origin);
  }

  /**
   * R17: a song sung on Runware split on our GPU — the vocal and the instrumental (HTDemucs), the lyric lines timed, and
   * with `voice` sung in the member's own voice (Seed-VC). Run by the song-split job, only when a change first needs it
   * (karaoke, the voice louder, a part cut / again, another voice); the stems are kept (no second split).
   */
  async split(userId: string, id: string, origin: string, o: { voice?: boolean } = {}): Promise<SongView> {
    const row = await this.owned(userId, id);
    const d = row.designJson as unknown as StoredDesign & TweakDesign;
    if (d.vocalsUrl && (!o.voice || d.voiced)) return this.view(row);
    if (!this.cfg.MUSIC_URL) throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'MUSIC_OFF', 'The music studio is not connected yet');
    const src = await this.media.audioByUrl(userId, d.sourceUrl ?? d.original?.mixUrl ?? row.mixUrl);
    if (!src) throw apiError(HttpStatus.NOT_FOUND, 'INSTRUMENTAL_NOT_FOUND', 'The song is missing');
    const was = (d.original?.phrases ?? (row.phrasesJson as unknown as SongPhrase[])).map((p) => ({ section: p.section, text: p.text, label: p.label, block: p.block }));
    const lines = d.lyrics ? lyricLinesOf(d.lyrics) : was;
    const voice = o.voice ? await this.voiceSample(userId) : null;
    const made = await splitSong(this.cfg.MUSIC_URL, { audio: src, lyrics: lines.map((l) => ({ section: l.section, text: l.text })), ...(d.lyrics ? { sheet: lyricsSheet(d.lyrics) } : {}), voice });
    const [vocM, instM, guideM, mixM] = await Promise.all([
      this.media.storeAudio(userId, 'audio/mp4', made.vocals, origin),
      this.media.storeAudio(userId, 'audio/mp4', made.instrumental, origin),
      this.media.storeAudio(userId, 'audio/mp4', made.guide, origin),
      made.voiced ? this.media.storeAudio(userId, 'audio/mp4', made.mix, origin) : Promise.resolve(null),
    ]);
    const seconds = made.seconds || d.original?.seconds || row.seconds || d.seconds;
    const phrases = timedPhrases(lines, { lines: made.lines, seconds }, d.bpm, vocM.url);
    // the free changes are made from the original: now with its stems and real line times (in the member's voice: a new mix)
    const original = { mixUrl: mixM?.url ?? d.original?.mixUrl ?? row.mixUrl, seconds, phrases };
    // R17: the split is of the take as sung (1.0×); what the member hears is at the song's tempo — its line times ÷ tempo,
    // and a new mix in their own voice made faster too
    const tempo = d.tempo ?? 1;
    let shown: { mixUrl: string; seconds: number; phrases: SongPhrase[] } = original;
    if (tempo !== 1) {
      const sung = mixM ? await this.deliver(userId, origin, { url: mixM.url, data: made.mix, seconds, phrases }, tempo) : null;
      shown = sung ?? { mixUrl: d.first?.mixUrl ?? row.mixUrl ?? original.mixUrl, seconds: d.first?.seconds ?? row.seconds ?? Math.round((seconds / tempo) * 10) / 10, phrases: phrasesAtTempo(phrases, tempo) };
    }
    const design = { ...d, vocalsUrl: vocM.url, guideUrl: guideM.url, voiced: made.voiced, timed: made.lines.length > 0, original, ...(tempo !== 1 ? { first: shown } : {}), ...(o.voice ? { voiceTried: true } : {}) };
    const untouched = !d.tweaks?.length;
    const [nr] = await this.db.write
      .update(songs)
      .set({
        designJson: design as unknown as Record<string, unknown>,
        instrumentalUrl: instM.url,
        ...(untouched ? { phrasesJson: shown.phrases as unknown as Record<string, unknown>[], mixUrl: shown.mixUrl, seconds: shown.seconds } : {}),
        updatedAt: new Date(),
      })
      .where(eq(songs.id, row.id))
      .returning();
    await followSong(this.db, nr);
    this.log.log(`song ${row.id} split on our GPU: ${made.lines.length}/${lines.length} lines timed, voice ${made.voiced ? 'member' : 'studio'} (${made.voiceNote})`);
    return this.view(nr);
  }

  /**
   * R18 (君の声にする魔法): what the voice spell needs for this song — 'ready' (and whether it must be split first: no
   * stems yet), 'has' (already in the member's voice: only a switch), 'noConsent' (canUseMedia: the age / consent rules),
   * 'noVoice' (no registered recording), 'off' (no studio, or a song that is not one take).
   */
  async voiceState(userId: string, id: string): Promise<{ status: 'ready'; split: boolean } | { status: 'has'; using: SongVoiceVersion } | { status: 'noVoice' | 'noConsent' | 'off' }> {
    const row = await this.owned(userId, id);
    const d = row.designJson as unknown as StoredDesign & TweakDesign;
    const u = await this.member(userId);
    if (!canUseMedia(u)) return { status: 'noConsent' };
    if (!u?.voiceSelfUrl) return { status: 'noVoice' };
    if (d.own) return { status: 'has', using: d.sung ?? 'original' };
    if (d.engine === 'acestep' && d.voiced) return { status: 'has', using: 'own' };
    if (!this.cfg.MUSIC_URL || (d.engine !== 'runware' && d.engine !== 'acestep') || (d.engine === 'acestep' && !d.vocalsUrl)) return { status: 'off' };
    return { status: 'ready', split: !d.vocalsUrl };
  }

  /**
   * R18: the paid voice spell's work (the song-voice job) — split on our GPU when it never was (the stems are kept for
   * the free changes too), then only the studio's vocal converted to the member's voice (POST /voice) and mixed. Both
   * versions stay: the original and `own`. A song with no changes yet is heard in the member's voice at once; one with
   * changes is switched by POST …/voice/use (the changes made again from the new stems).
   */
  async voiceSwap(userId: string, id: string, origin: string): Promise<SongView> {
    const st = await this.voiceState(userId, id);
    if (st.status === 'has') return this.get(userId, id);
    if (st.status !== 'ready') throw apiError(HttpStatus.CONFLICT, 'VOICE_UNAVAILABLE', 'The voice spell cannot be cast on this song');
    if (st.split) await this.split(userId, id, origin);
    const row = await this.owned(userId, id);
    const d = row.designJson as unknown as StoredDesign & TweakDesign;
    const studio = d.guideUrl ?? d.vocalsUrl;
    const ref = await this.voiceSample(userId);
    const [vocals, instrumental] = await Promise.all([studio ? this.media.audioByUrl(userId, studio) : null, row.instrumentalUrl ? this.media.audioByUrl(userId, row.instrumentalUrl) : null]);
    if (!vocals || !instrumental) throw apiError(HttpStatus.NOT_FOUND, 'INSTRUMENTAL_NOT_FOUND', 'A part of the song is missing');
    if (!ref) throw apiError(HttpStatus.CONFLICT, 'VOICE_UNAVAILABLE', 'No voice recording');
    const made = await this.gpuVoice({ vocals, instrumental, voice: ref });
    const [vocM, mixM] = await Promise.all([this.media.storeAudio(userId, 'audio/mp4', made.vocals, origin), this.media.storeAudio(userId, 'audio/mp4', made.mix, origin)]);
    const seconds = made.seconds || d.original?.seconds || row.seconds || d.seconds;
    // R17: the conversion is of the take as sung (1.0×): what the member hears is made `tempo` faster after it
    const phrases = d.original?.phrases ?? (row.phrasesJson as unknown as SongPhrase[]);
    const tempo = d.tempo ?? 1;
    const fast = tempo !== 1 ? await this.deliver(userId, origin, { url: mixM.url, data: made.mix, seconds, phrases }, tempo) : null;
    const first = fast && fast.tempo !== 1 ? { mixUrl: fast.mixUrl, seconds: fast.seconds, phrases: fast.phrases } : undefined;
    const shown = first ?? { mixUrl: mixM.url, seconds, phrases };
    const untouched = !d.tweaks?.length;
    const design: StoredDesign & TweakDesign = { ...d, own: { vocalsUrl: vocM.url, mixUrl: mixM.url, seconds, at: new Date().toISOString(), ...(first ? { first } : {}) }, ...(untouched ? { sung: 'own' as const } : {}) };
    const [nr] = await this.db.write
      .update(songs)
      .set({ designJson: design as unknown as Record<string, unknown>, ...(untouched ? { mixUrl: shown.mixUrl, seconds: shown.seconds, phrasesJson: shown.phrases as unknown as Record<string, unknown>[] } : {}), updatedAt: new Date() })
      .where(eq(songs.id, row.id))
      .returning();
    await followSong(this.db, nr);
    this.log.log(`song ${row.id} ${userId}: sung in the member's voice (${made.voiceNote})${st.split ? ', split first' : ''}`);
    return this.view(nr);
  }

  /**
   * M-R407 (client 2026-12-04, D06-S006): the day-5 song sung again by KIMORIN⭐︎ — 〔歌ってもらう〕. The song-feat job's
   * work: split on our GPU when it never was, then the studio's vocal converted to KIMORIN⭐︎'s voice (Seed-VC, his
   * reference recording: kimorinVoice) and mixed with the same instrumental. It is a song of its own (the original stays
   * as it is): the same lyrics and line times, the title 「… feat. KIMORIN⭐︎」, in Bluena at once, and its Moon work with
   * the original's jacket (the same picture). Asked twice: the one made already. TODO(mana): not charged (undecided).
   */
  async featKimorin(userId: string, id: string, origin: string): Promise<SongView> {
    const had = await this.featOf(userId, id);
    if (had) return this.view(had);
    let row = await this.owned(userId, id);
    let d = row.designJson as unknown as StoredDesign & TweakDesign;
    if (!this.cfg.MUSIC_URL || (d.engine !== 'runware' && d.engine !== 'acestep')) throw apiError(HttpStatus.CONFLICT, 'FEAT_UNAVAILABLE', 'This song cannot be sung by KIMORIN');
    if (!d.vocalsUrl) {
      await this.split(userId, id, origin);
      row = await this.owned(userId, id);
      d = row.designJson as unknown as StoredDesign & TweakDesign;
    }
    const studio = d.guideUrl ?? d.vocalsUrl;
    const [vocals, instrumental, ref] = await Promise.all([studio ? this.media.audioByUrl(userId, studio) : null, row.instrumentalUrl ? this.media.audioByUrl(userId, row.instrumentalUrl) : null, this.kimorinVoice()]);
    if (!vocals || !instrumental) throw apiError(HttpStatus.NOT_FOUND, 'INSTRUMENTAL_NOT_FOUND', 'A part of the song is missing');
    if (!ref) throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'FEAT_UNAVAILABLE', "KIMORIN's voice could not be read");
    const made = await this.gpuVoice({ vocals, instrumental, voice: ref });
    const [vocM, mixM] = await Promise.all([this.media.storeAudio(userId, 'audio/mp4', made.vocals, origin), this.media.storeAudio(userId, 'audio/mp4', made.mix, origin)]);
    const seconds = made.seconds || d.original?.seconds || row.seconds || d.seconds;
    const phrases = d.original?.phrases ?? (row.phrasesJson as unknown as SongPhrase[]);
    const tempo = d.tempo ?? 1;
    const fast = tempo !== 1 ? await this.deliver(userId, origin, { url: mixM.url, data: made.mix, seconds, phrases }, tempo) : null;
    const shown = fast ? { mixUrl: fast.mixUrl, seconds: fast.seconds, phrases: fast.phrases } : { mixUrl: mixM.url, seconds, phrases };
    // a song of its own: the original's stems for the free changes, KIMORIN's vocal as its vocal; no member's-voice version
    const { own: _own, sung: _sung, tweaks: _tweaks, ...base } = d;
    const design = { ...base, vocalsUrl: vocM.url, voiced: false, original: { mixUrl: mixM.url, seconds, phrases }, ...(fast ? { first: shown } : {}), featOf: row.id, feat: 'kimorin' };
    const [nr] = await this.db.write
      .insert(songs)
      .values({
        userId,
        title: featKimorinTitle(row.title),
        designJson: design as unknown as Record<string, unknown>,
        instrumentalUrl: row.instrumentalUrl,
        phrasesJson: shown.phrases as unknown as Record<string, unknown>[],
        mixJson: row.mixJson,
        directionJson: row.directionJson,
        mixUrl: shown.mixUrl,
        seconds: shown.seconds,
        savedAt: new Date(),
      })
      .returning();
    await this.featWork(userId, row.id, nr).catch((e) => this.log.warn(`song ${nr.id}: no Moon work for the feat version (${String(e)})`));
    this.log.log(`song ${row.id} ${userId}: feat. KIMORIN version ${nr.id} (${made.voiceNote})`);
    return this.view(nr);
  }

  /** M-R407: the KIMORIN⭐︎ version already made of a song (its row), if any */
  protected async featOf(userId: string, id: string): Promise<SongRow | null> {
    const [r] = await this.db.read
      .select()
      .from(songs)
      .where(and(eq(songs.userId, userId), sql`${songs.designJson}->>'featOf' = ${id}`))
      .limit(1);
    return r ?? null;
  }

  /**
   * M-R407: KIMORIN⭐︎'s voice for Seed-VC — one of his story lines (KIMORIN_VOICE_URL; default the web app's file of
   * 「私ですか？私は、なんでもすぐに発明してしまう、天才発明家、KIMORINです。」, about 6 seconds)
   */
  protected async kimorinVoice(): Promise<Buffer | null> {
    const web = (this.cfg.WEB_ORIGIN ?? 'https://www.obolo.life').replace(/\/$/, '');
    const url = this.cfg.KIMORIN_VOICE_URL ?? `${web}/story/voices/lines/1c3oenlenme0t.mp3`;
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) }).catch(() => null);
    return res?.ok ? Buffer.from(await res.arrayBuffer()) : null;
  }

  /**
   * M-R407: the feat version in Bluena with the same jacket — a Moon work like the original's (its picture, its
   * materials), its one try pointing at the new song
   */
  protected async featWork(userId: string, fromId: string, song: SongRow): Promise<void> {
    const rows = await this.db.read
      .select()
      .from(moonWorks)
      .where(and(eq(moonWorks.userId, userId), eq(moonWorks.kind, 'song'), isNull(moonWorks.deletedAt)))
      .orderBy(desc(moonWorks.createdAt))
      .limit(200);
    const tries = (r: (typeof rows)[number]) => (r.versionsJson ?? []) as unknown as Record<string, unknown>[];
    const refId = (v: Record<string, unknown>) => (v.ref as { id?: string } | null | undefined)?.id;
    const src = rows.find((r) => tries(r).some((v) => refId(v) === fromId));
    if (!src) return;
    const was = tries(src).find((v) => refId(v) === fromId) ?? {};
    const { target: _target, ...rest } = was;
    const version = { ...rest, ref: { kind: 'song', id: song.id }, title: song.title, audio: song.mixUrl, at: new Date().toISOString() };
    await this.db.write.insert(moonWorks).values({ userId, kind: 'song', versionsJson: [version] as never, active: 0, originJson: src.originJson ?? null, materialsJson: src.materialsJson ?? [] });
  }

  /** the member's row (the voice and the consent rules) */
  protected async member(userId: string) {
    const [u] = await this.db.read.select().from(users).where(eq(users.id, userId));
    return u;
  }
  /** R18: our GPU's conversion (POST /voice; its seconds recorded as music:voice) */
  protected gpuVoice(body: Parameters<typeof voiceSong>[1]) {
    return voiceSong(this.cfg.MUSIC_URL!, body);
  }

  /** The member's own voice recording (Seed-VC reference), if they registered after 2026-10-09. */
  protected async voiceSample(userId: string): Promise<Buffer | null> {
    const [u] = await this.db.read.select({ url: users.voiceSelfUrl }).from(users).where(eq(users.id, userId));
    return u?.url ? await this.media.audioByUrl(userId, u.url) : null;
  }

  /** One lyric line → Fish (its own call) → trimmed MP3 on Bunny. */
  private async singLine(userId: string, origin: string, design: StoredDesign, direction: SingDirection, p: Omit<SongPhrase, 'url' | 'seconds'>): Promise<SongPhrase> {
    const ref = await this.voice.voiceId(userId, p.slot);
    const melody = design.lineMelody[p.index] ?? [];
    const references = this.cfg.FISH_SING_GUIDE && melody.some((n) => n.midi !== null) ? [{ audio: guideWav(melody, design.bpm), text: p.text }] : undefined;
    const mp3 = await this.voice.sing(ref, {
      text: phraseText(design, direction, p.section, p.text),
      prosody: { speed: direction.speed, volume: direction.volume },
      references,
    });
    let prepared: { data: Buffer; seconds: number };
    try {
      prepared = await preparePhrase(mp3);
    } catch (e) {
      this.log.warn(`phrase prepare failed: ${String(e)}`);
      throw apiError(HttpStatus.BAD_GATEWAY, 'MIX_FAILED', `A sung line could not be read: ${why(e)}`);
    }
    const m = await this.media.storeAudio(userId, 'audio/mpeg', prepared.data, origin);
    return { ...p, url: m.url, seconds: prepared.seconds };
  }

  private async render(userId: string, origin: string, instrumental: Buffer, bpm: number, phrases: SongPhrase[], mix: SongMix) {
    const parts = await Promise.all(
      phrases.map(async (p) => {
        const data = await this.media.audioByUrl(userId, p.url);
        if (!data) throw apiError(HttpStatus.NOT_FOUND, 'PHRASE_NOT_FOUND', `Sung line ${p.index} is missing`);
        return { data, seconds: p.seconds, startBeat: p.startBeat, beats: p.beats };
      }),
    );
    let out: { data: Buffer; seconds: number };
    try {
      out = await renderSong({ instrumental, phrases: parts, bpm, mix });
    } catch (e) {
      this.log.warn(`render failed: ${String(e)}`);
      throw apiError(HttpStatus.BAD_GATEWAY, 'MIX_FAILED', `The song could not be mixed: ${why(e)}`);
    }
    const m = await this.media.storeAudio(userId, 'audio/mp4', out.data, origin);
    return { url: m.url, seconds: out.seconds };
  }

  // --- edit -------------------------------------------------------------------------------------

  protected async owned(userId: string, id: string): Promise<SongRow> {
    const [row] = await this.db.write
      .select()
      .from(songs)
      .where(and(eq(songs.id, id), eq(songs.userId, userId), isNull(songs.deletedAt)));
    if (!row) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Song not found');
    return row;
  }

  async get(userId: string, id: string): Promise<SongView> {
    return this.view(await this.owned(userId, id));
  }

  /**
   * A chat message about the song → Gemini picks one action (or `command` is a retry of one
   * already picked) → only the needed part is regenerated → re-mix.
   */
  async edit(userId: string, id: string, body: SongEditBody, origin: string): Promise<SongEditResult> {
    const row = await this.owned(userId, id);
    const design = row.designJson as unknown as StoredDesign;
    let phrases = row.phrasesJson as unknown as SongPhrase[];
    let mix = row.mixJson as unknown as SongMix;
    const partner = { name: body.partner, isBati: body.isBati };

    let reply = '';
    let command: SongEditCommand | undefined = body.command;
    if (!command) {
      if ((await moderateText(body.message!)).flagged) throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'CONTENT_FLAGGED', 'This cannot be used');
      const ctx = {
        title: row.title,
        genre: design.genre,
        bpm: design.bpm,
        keyRoot: design.keyRoot,
        scale: design.scale,
        instrumentalPrompt: design.instrumentalPrompt,
        phrases,
        mix,
        // M-R342: {bati} sings in its egg's fixed voice — there whenever the voice service is (VoiceService.voiceId)
        hasBatiVoice: this.voice.connected,
      };
      const history: ChatTurn[] = [...body.history.map((t) => ({ role: t.role === 'partner' ? ('assistant' as const) : ('user' as const), text: t.text })), { role: 'user', text: body.message! }];
      let raw: string;
      try {
        raw = await this.llm.chat({ system: songEditSystem(partner, ctx), history, json: true, temperature: 0.4, maxOutputTokens: 600 });
      } catch (e) {
        this.log.warn(`edit decision failed: ${String(e)}`);
        throw apiError(HttpStatus.BAD_GATEWAY, 'MAKE_FAILED', `The partner could not answer: ${why(e)}`);
      }
      const parsed = parseSongEdit(raw, ctx, partner);
      reply = parsed.reply;
      if (!parsed.command) return { reply, action: 'CHAT', song: this.view(row) };
      command = parsed.command;
    }

    if (design.engine === 'acestep' || design.engine === 'runware') return this.editFull(userId, origin, row, design, phrases, mix, command, reply, partner);

    let instrumentalUrl = row.instrumentalUrl;
    switch (command.action) {
      case 'VOLUME_TEMPO_EDIT':
      case 'TIMING_EDIT':
        mix = applyMixEdit(mix, command, phrases.length);
        break;
      case 'LYRICS_EDIT': {
        const text = command.edits.map((e) => e.text).join('\n');
        if ((await moderateText(text, this.llm)).flagged) throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'CONTENT_FLAGGED', 'This cannot be sung');
        const changes = new Map(command.edits.filter((e) => e.index < phrases.length).map((e) => [e.index, e.text]));
        phrases = await this.resing(userId, origin, design, row, phrases, changes, (p) => ({ ...p, text: changes.get(p.index)! }));
        break;
      }
      case 'VOICE_REPLACE': {
        const slot: VoiceSlot = command.slot;
        await this.voice.voiceId(userId, slot);
        const targets = new Map(command.indexes.filter((i) => i < phrases.length).map((i) => [i, slot]));
        phrases = await this.resing(userId, origin, design, row, phrases, targets, (p) => ({ ...p, slot }));
        break;
      }
      case 'GENRE_EDIT': {
        if (!this.cfg.MUSIC_URL) throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'MUSIC_OFF', 'The music studio is not connected yet');
        const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        // key and tempo stay: the stored vocal lines are re-used as they are
        const prompt = `${command.prompt.replace(/\s*,?\s*no vocals\s*/gi, '')}, ${design.bpm} bpm, ${names[design.keyRoot]} ${design.scale}, no vocals`.slice(0, 500);
        try {
          const made = await generateInstrumental(this.cfg.MUSIC_URL, {
            title: row.title,
            prompt,
            seconds: design.seconds,
            bpm: design.bpm,
            keyRoot: design.keyRoot,
            scale: design.scale,
            progression: design.progression,
            melody: design.lineMelody.flat().slice(0, 600),
          });
          instrumentalUrl = (await this.media.storeAudio(userId, 'audio/mp4', made.data, origin)).url;
          design.instrumentalPrompt = prompt;
        } catch (e) {
          if (e instanceof HttpException && (e.getResponse() as { error?: { code?: string } })?.error?.code === 'MUSIC_WARMING') {
            return {
              reply: reply || (partner.isBati ? '音楽スタジオを起こしてるところ…準備できたら自動で作り直すね！' : 'スタジオを起こしてるケン…準備できたら自動で作り直すぞ！'),
              action: command.action,
              song: this.view(row),
              pending: 'MUSIC_WARMING',
              command,
            };
          }
          throw e;
        }
        break;
      }
    }

    const instrumental = await this.media.audioByUrl(userId, instrumentalUrl);
    if (!instrumental) throw apiError(HttpStatus.NOT_FOUND, 'INSTRUMENTAL_NOT_FOUND', 'The instrumental is missing');
    const out = await this.render(userId, origin, instrumental, design.bpm, phrases, mix);
    const [nr] = await this.db.write
      .update(songs)
      .set({
        designJson: design as unknown as Record<string, unknown>,
        instrumentalUrl,
        phrasesJson: phrases as unknown as Record<string, unknown>[],
        mixJson: mix as unknown as Record<string, unknown>,
        mixUrl: out.url,
        seconds: out.seconds,
        updatedAt: new Date(),
      })
      .where(eq(songs.id, row.id))
      .returning();
    await followSong(this.db, nr);
    // the previous mix and the vocal lines / instrumental no longer used are deleted (storage) —
    // unless that version was saved: it is on the member's island and still plays from there
    if (!row.savedAt) {
      const keep = new Set([...phrases.map((p) => p.url), instrumentalUrl]);
      const old = [row.mixUrl, ...(row.phrasesJson as unknown as SongPhrase[]).map((p) => p.url), row.instrumentalUrl].filter((u) => !keep.has(u));
      for (const u of old) void this.media.removeByUrl(userId, u).catch(() => undefined);
    }
    this.log.log(`song ${row.id} edit ${JSON.stringify(command)}`);
    return { reply: reply || (partner.isBati ? 'できたよ！聴いてみて。' : 'できたケン！聴いてみろ。'), action: command.action, song: this.view(nr) };
  }

  /**
   * An edit on a song sung by the music studio: volume / tempo / timing are re-mixes of the two
   * stems; a lyric or genre change makes the whole song again (it is one take); voices: later (RVC).
   */
  private async editFull(
    userId: string,
    origin: string,
    row: SongRow,
    design: StoredDesign,
    phrases: SongPhrase[],
    mix: SongMix,
    command: SongEditCommand,
    reply: string,
    partner: { name: string; isBati: boolean },
  ): Promise<SongEditResult> {
    const say = (bati: string, ken: string) => (partner.isBati ? bati : ken);
    // R17: a song from Runware is one mix — a re-mix of its parts, or the member's own voice, needs our GPU's split first
    const voiceSwap = command.action === 'VOICE_REPLACE' && command.slot === 'self';
    if (design.engine === 'runware' && this.cfg.MUSIC_URL && (voiceSwap || ((command.action === 'VOLUME_TEMPO_EDIT' || command.action === 'TIMING_EDIT') && !design.vocalsUrl))) {
      try {
        const v = await this.split(userId, row.id, origin, { voice: voiceSwap });
        if (voiceSwap) return { reply: reply || say('できたよ！聴いてみて。', 'できたケン！聴いてみろ。'), action: command.action, song: v };
        row = await this.owned(userId, row.id);
        design = row.designJson as unknown as StoredDesign;
        phrases = row.phrasesJson as unknown as SongPhrase[];
      } catch (e) {
        if (e instanceof HttpException && (e.getResponse() as { error?: { code?: string } })?.error?.code === 'MUSIC_WARMING') {
          return { reply: reply || say('音楽スタジオを起こしてるところ…準備できたら自動で作り直すね！', 'スタジオを起こしてるケン…準備できたら自動で作り直すぞ！'), action: command.action, song: this.view(row), pending: 'MUSIC_WARMING', command };
        }
        throw e;
      }
    }
    let instrumentalUrl = row.instrumentalUrl;
    let vocalsUrl: string | undefined = design.vocalsUrl;
    let mixUrl: string;
    let seconds: number;
    if (command.action === 'VOICE_REPLACE') {
      return { reply: say('声を変えるのは、いま準備中なんだ。もう少し待ってね！', '声を変えるのは、いま準備中だケン。もう少し待ってろ！'), action: 'CHAT', song: this.view(row) };
    }
    if (command.action === 'VOLUME_TEMPO_EDIT' || command.action === 'TIMING_EDIT') {
      mix = applyMixEdit(mix, command, phrases.length);
      if (!vocalsUrl) throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'MUSIC_OFF', 'The music studio is not connected yet');
      const [inst, voc] = await Promise.all([this.media.audioByUrl(userId, instrumentalUrl), this.media.audioByUrl(userId, vocalsUrl)]);
      if (!inst || !voc) throw apiError(HttpStatus.NOT_FOUND, 'INSTRUMENTAL_NOT_FOUND', 'A part of the song is missing');
      let out: { data: Buffer; seconds: number };
      try {
        // R17: the stems are the take as sung — the song's own tempo folded into the mix's
        out = await mixStems({ instrumental: inst, vocals: voc, bpm: design.bpm, mix: { ...mix, tempo: mix.tempo * ((design as StoredDesign & TweakDesign).tempo ?? 1) } });
      } catch (e) {
        this.log.warn(`stem mix failed: ${String(e)}`);
        throw apiError(HttpStatus.BAD_GATEWAY, 'MIX_FAILED', `The song could not be mixed: ${why(e)}`);
      }
      mixUrl = (await this.media.storeAudio(userId, 'audio/mp4', out.data, origin)).url;
      seconds = out.seconds;
    } else {
      // LYRICS_EDIT / GENRE_EDIT: the whole song again; SONG_EXTEND: the song kept, new parts sung after it
      if (!this.cfg.MUSIC_URL && this.provider() !== 'runware') throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'MUSIC_OFF', 'The music studio is not connected yet');
      let lines = phrases.map((p) => ({ section: p.section, text: p.text }));
      let length = design.seconds;
      if (command.action === 'SONG_EXTEND') {
        // studio lab r03 (2026-10-09): singing the longer song again with all the lines (8.5–9 / 10)
        // beat continuing the kept song with a repaint (4.5–5: the new lines were not sung) → again
        const added = command.sections.flatMap((sec) => sec.lines.map((text) => ({ section: sec.name, text })));
        if (lines.length + added.length > 48) return { reply: say('もうこれ以上は長くできないみたい…！', 'もうこれ以上は長くできないケン…！'), action: 'CHAT', song: this.view(row) };
        if ((await moderateText(added.map((l) => l.text).join('\n'), this.llm)).flagged) throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'CONTENT_FLAGGED', 'This cannot be sung');
        // two bars a new line on top of the song as it is
        length = Math.min(180, Math.round((design.seconds + added.length * 2 * 4 * (60 / design.bpm)) * 10) / 10);
        lines = [...lines, ...added];
        design.seconds = length;
      } else if (command.action === 'LYRICS_EDIT') {
        const text = command.edits.map((e) => e.text).join('\n');
        if ((await moderateText(text, this.llm)).flagged) throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'CONTENT_FLAGGED', 'This cannot be sung');
        const changes = new Map(command.edits.map((e) => [e.index, e.text]));
        lines = lines.map((l, i) => ({ ...l, text: changes.get(i) ?? l.text }));
      } else {
        design.instrumentalPrompt = songPrompt(command.prompt, design.genre);
      }
      const sections: FullSongBody['sections'] = [];
      for (const l of lines) {
        const last = sections[sections.length - 1];
        if (last && last.name === l.section && last.lines.length < 8) last.lines.push({ text: l.text, beats: 8 });
        else sections.push({ name: l.section, lines: [{ text: l.text, beats: 8 }] });
      }
      if (this.provider() === 'runware') {
        // R17: sung again on Runware (a longer song: the song kept and continued — ACE-Step audio to audio — when it can)
        const again = await this.resingRunware(userId, origin, row, design, lines, length, command.action === 'SONG_EXTEND');
        mixUrl = again.mixUrl;
        seconds = again.seconds;
        // the take stands in for the instrumental until our GPU splits it
        instrumentalUrl = again.takeUrl;
        vocalsUrl = undefined;
        phrases = again.phrases;
        mix = { ...DEFAULT_MIX, gaps: phrases.map(() => 0) };
      } else {
      let made: MadeSong;
      try {
        made = await generateSong(this.cfg.MUSIC_URL!, {
          title: row.title,
          genre: design.genre,
          mood: design.mood,
          bpm: design.bpm,
          keyRoot: design.keyRoot,
          scale: design.scale,
          sections: sections.slice(0, 8),
          instrumentalPrompt: design.instrumentalPrompt,
          progression: design.progression,
          seconds: Math.max(10, Math.min(180, length)),
          prompt: design.instrumentalPrompt,
          voice: await this.voiceSample(userId),
        });
      } catch (e) {
        if (e instanceof HttpException && (e.getResponse() as { error?: { code?: string } })?.error?.code === 'MUSIC_WARMING') {
          return {
            reply: reply || say('音楽スタジオを起こしてるところ…準備できたら自動で作り直すね！', 'スタジオを起こしてるケン…準備できたら自動で作り直すぞ！'),
            action: command.action,
            song: this.view(row),
            pending: 'MUSIC_WARMING',
            command,
          };
        }
        throw e;
      }
      const [mixM, vocM, instM, guideM] = await Promise.all([
        this.media.storeAudio(userId, 'audio/mp4', made.mix, origin),
        this.media.storeAudio(userId, 'audio/mp4', made.vocals, origin),
        this.media.storeAudio(userId, 'audio/mp4', made.instrumental, origin),
        this.media.storeAudio(userId, 'audio/mp4', made.guide, origin),
      ]);
      if (design.guideUrl && !row.savedAt) void this.media.removeByUrl(userId, design.guideUrl).catch(() => undefined);
      design.guideUrl = guideM.url;
      design.voiced = made.voiced;
      mixUrl = mixM.url;
      vocalsUrl = vocM.url;
      instrumentalUrl = instM.url;
      seconds = made.seconds;
      phrases = timedPhrases(lines, made, design.bpm, vocalsUrl);
      mix = { ...DEFAULT_MIX, gaps: phrases.map(() => 0) };
      design.engine = 'acestep';
      // (our GPU's take is delivered as sung)
      Object.assign(design, { tempo: undefined, first: undefined });
      }
    }
    const oldVocals = design.vocalsUrl;
    design.vocalsUrl = vocalsUrl;
    const [nr] = await this.db.write
      .update(songs)
      .set({
        designJson: design as unknown as Record<string, unknown>,
        instrumentalUrl,
        phrasesJson: phrases as unknown as Record<string, unknown>[],
        mixJson: mix as unknown as Record<string, unknown>,
        mixUrl,
        seconds,
        updatedAt: new Date(),
      })
      .where(eq(songs.id, row.id))
      .returning();
    await followSong(this.db, nr);
    if (!row.savedAt) {
      const keep = new Set([mixUrl, vocalsUrl, instrumentalUrl]);
      for (const u of [row.mixUrl, oldVocals, row.instrumentalUrl]) if (u && !keep.has(u)) void this.media.removeByUrl(userId, u).catch(() => undefined);
    }
    this.log.log(`song ${row.id} edit (studio) ${JSON.stringify(command)}`);
    return { reply: reply || say('できたよ！聴いてみて。', 'できたケン！聴いてみろ。'), action: command.action, song: this.view(nr) };
  }

  /**
   * R17: a song from the chat edits sung again on Runware: a longer one (SONG_EXTEND) continues the song as it is (ACE-Step
   * audio to audio: the kept part, the new lines repainted after it), else — or when that fails — the whole song again.
   * The result is one mix again (the stems come from our GPU when a change needs them).
   */
  private async resingRunware(userId: string, origin: string, row: SongRow, design: StoredDesign, lines: { section: SongPhrase['section']; text: string }[], length: number, extend: boolean) {
    const lyrics: SongLyrics = { blocks: [] };
    for (const l of lines) {
      const last = lyrics.blocks[lyrics.blocks.length - 1];
      if (last && last.section === l.section && last.lines.length < 8) last.lines.push(l.text);
      else lyrics.blocks.push({ section: l.section, hints: [], lines: [l.text] });
    }
    // R17: `length` is of the take as sung; the song delivered at the tempo is that ÷ tempo (at least), sung × tempo again
    const td = design as StoredDesign & TweakDesign;
    const tempo = this.songTempo();
    const was = td.tempo ?? 1;
    const seconds = songGenSeconds(songSeconds({ lyrics, atLeast: length / was, bpm: design.bpm }), tempo);
    const base = { prompt: design.instrumentalPrompt, lyrics, seconds, language: 'ja', bpm: design.bpm, keyRoot: design.keyRoot, scale: design.scale };
    let got: RunwareSong | null = null;
    if (extend) {
      const src = await this.media.audioByUrl(userId, design.sourceUrl ?? row.mixUrl);
      const kept = was !== 1 ? (td.original?.seconds ?? (row.seconds ?? design.seconds) * was) : (row.seconds ?? design.seconds);
      // (the take is continued at its own tempo: only when the song keeps it)
      if (src && kept + 5 < seconds && Math.abs(was - tempo) < 0.001) {
        const audio = 'data:audio/mpeg;base64,' + src.toString('base64');
        got = await this.runware(repaintSongTask({ ...base, taskUUID: randomUUID(), audio, start: Math.max(0, kept - 1), end: seconds })).catch((e) => {
          this.log.warn(`runware extend failed, the whole song again: ${why(e)}`);
          return null;
        });
      }
    }
    got ??= await this.runware(normalSongTask({ ...base, taskUUID: randomUUID() }));
    const secs = (await this.audioSeconds(got.data)) || seconds;
    const m = await this.media.storeAudio(userId, 'audio/mpeg', got.data, origin);
    design.engine = 'runware';
    design.sourceUrl = m.url;
    design.guideUrl = undefined;
    design.voiced = false;
    design.timed = false;
    design.cost = { usd: got.costUsd, model: got.model, taskUUID: got.taskUUID };
    design.seconds = secs;
    const phrases = timedPhrases(lines, { lines: [], seconds: secs }, design.bpm, m.url);
    const out = await this.deliver(userId, origin, { url: m.url, data: got.data, seconds: secs, phrases }, tempo);
    // a new take: the free changes start again from it (the old versions were of the song before)
    td.tempo = out.tempo !== 1 ? out.tempo : undefined;
    td.original = out.tempo !== 1 ? { mixUrl: m.url, seconds: secs, phrases } : undefined;
    td.first = out.tempo !== 1 ? { mixUrl: out.mixUrl, seconds: out.seconds, phrases: out.phrases } : undefined;
    td.tweaks = undefined;
    this.log.log(`song ${row.id} sung again on Runware ${secs}s, delivered ${out.tempo}× ${out.seconds}s, cost ${got.costUsd ?? '?'} USD`);
    return { mixUrl: out.mixUrl, takeUrl: m.url, seconds: out.seconds, phrases: out.phrases };
  }

  /** Sing some lines again (lyrics or voice changed); the others are kept as they are. */
  private async resing(
    userId: string,
    origin: string,
    design: StoredDesign,
    row: SongRow,
    phrases: SongPhrase[],
    targets: Map<number, unknown>,
    change: (p: SongPhrase) => SongPhrase,
  ): Promise<SongPhrase[]> {
    const direction = row.directionJson as unknown as SingDirection;
    const redo = phrases.filter((p) => targets.has(p.index));
    const fresh = await pool(redo, 4, (p) => {
      const c = change(p);
      return this.singLine(userId, origin, design, direction, { index: c.index, section: c.section, text: c.text, slot: c.slot, startBeat: c.startBeat, beats: c.beats });
    });
    const byIndex = new Map(fresh.map((p) => [p.index, p]));
    return phrases.map((p) => byIndex.get(p.index) ?? p);
  }

  // --- save -------------------------------------------------------------------------------------

  /** 保存する: the member keeps this version (it is buried in their island on the client). */
  /** Your saved songs (島の土 on Mercury), newest first; `posted` = already sent out as a ship. */
  async saved(userId: string): Promise<(SongView & { posted: boolean })[]> {
    const rows = await this.db.read
      .select({
        s: songs,
        posted: sql<boolean>`EXISTS (SELECT 1 FROM planet_posts pp WHERE pp.source_id = "songs"."id" AND pp.planet = 'mercury' AND pp.deleted_at IS NULL)`,
        // the latest finished MV of the song (Venus VJ plays it with the song)
        mvUrl: sql<string | null>`(SELECT mp.video_url FROM mv_projects mp WHERE mp.song_id = "songs"."id" AND mp.status = 'done' AND mp.video_url IS NOT NULL ORDER BY mp.updated_at DESC LIMIT 1)`,
      })
      .from(songs)
      .where(and(eq(songs.userId, userId), isNull(songs.deletedAt), isNotNull(songs.savedAt)))
      .orderBy(desc(songs.savedAt))
      .limit(100);
    return rows.map(({ s, posted, mvUrl }) => ({ ...this.view(s), posted: !!posted, mvUrl: mvUrl ?? null }));
  }

  async save(userId: string, id: string): Promise<SongView> {
    await this.owned(userId, id);
    const [row] = await this.db.write.update(songs).set({ savedAt: new Date(), updatedAt: new Date() }).where(eq(songs.id, id)).returning();
    return this.view(row);
  }

  private view(row: SongRow): SongView {
    const d = row.designJson as unknown as StoredDesign;
    return {
      id: row.id,
      title: row.title,
      url: row.mixUrl,
      instrumentalUrl: row.instrumentalUrl,
      instrumentalPrompt: d.instrumentalPrompt,
      bpm: d.bpm,
      phrases: row.phrasesJson as unknown as SongPhrase[],
      mix: row.mixJson as unknown as SongMix,
      direction: row.directionJson as unknown as SingDirection,
      seconds: row.seconds,
      savedAt: row.savedAt ? row.savedAt.toISOString() : null,
      // R18: both voices kept (the original and 君の声): the card's switch
      ...((d as StoredDesign & TweakDesign).own ? { voice: { using: (d as StoredDesign & TweakDesign).sung ?? 'original', versions: ['original', 'own'] as SongVoiceVersion[] } } : {}),
    };
  }
}
