'use client';

import { batiStoryVoice } from '@obolo/shared';
import { BATI_QUICK_LINES, type QuickIntent, type QuickLine } from './batiQuickLines';
import { loadClip, playClip, type Clip } from './webVoice';

export type { QuickIntent } from './batiQuickLines';

/**
 * {bati}'s quick voice (client 2026-12-07: "the words come at once but the voice comes late — a little stressful"):
 * the moment a reply shows, a short line recorded once in {bati}'s own fixed voice (batiQuickLines.ts, made by
 * scripts/bati-quick-voices.ts) is played — 「うん！」「なるほど〜」「それいいね！」… chosen to fit — and the reply's own
 * voice, made meanwhile, follows right after it. When the reply's voice is still not ready as the quick line ends, one
 * filler (「えっとね…」) bridges the wait. Everything plays through the app's one AudioContext (webVoice: the first-tap
 * unlock, the silent switch, barge-in), one clip at a time — never two voices at once.
 *
 * Used by every {bati} talk: the Moon chat (AtelierChat), the first talk on day 2 (BatiChat), and the planets' {bati}
 * button (sayQuick at the moment of asking, speakChain for the answer).
 */

type Manifest = { voices: Record<string, { lines: Record<string, { text: string; ms: number }> }> };

const BASE = '/bati/quick';
let manifestP: Promise<Manifest | null> | null = null;

/** the quick lines' manifest (null: not made yet — every caller then speaks the reply alone, as before) */
export function quickManifest(): Promise<Manifest | null> {
  if (!manifestP)
    manifestP = fetch(`${BASE}/manifest.json`)
      .then((r) => (r.ok ? (r.json() as Promise<Manifest>) : null))
      .catch(() => null)
      .then((m) => (m && m.voices ? m : (setTimeout(() => (manifestP = null), 60_000), null)));
  return manifestP;
}

/** the set of quick lines in this {bati}'s voice: one per distinct voice ("バティ:moon" → "moon") */
export function quickVoiceKey(egg?: 'moon' | 'sun' | null): string {
  return batiStoryVoice(egg === 'sun' ? 'sun' : 'moon').split(':')[1] ?? 'moon';
}

const urlOf = (key: string, id: string) => `${BASE}/${key}/${id}.mp3`;

/** fetch and decode this voice's quick lines ahead (so the first one plays the moment it is asked for) */
export async function preloadQuick(egg?: 'moon' | 'sun' | null): Promise<void> {
  const m = await quickManifest();
  const key = quickVoiceKey(egg);
  const set = m?.voices[key];
  if (!set) return;
  await Promise.all(Object.keys(set.lines).map((id) => loadClip(urlOf(key, id)).catch(() => null)));
}

const recent: string[] = [];
const INTERJECTION = /^[「『\s]*(うん|おっけ|オッケ|いいね|いいよ|わぁ|わあ|えっと|なるほど|やった|すご|ごめん|あのね|それはね|まかせ|りょうかい|ふむ|そっか|だいじょうぶ|やっほ|おかえり)/;

/** which kind of quick line fits: the intent given, else from the reply and what the member said */
export function quickIntentOf(o: { reply?: string; said?: string }): QuickIntent {
  const reply = o.reply ?? '';
  const said = o.said ?? '';
  if (/つら|辛|悲し|かなし|疲れ|つかれ|しんど|泣き|泣い|さみし|寂し|落ち込/.test(said)) return 'comfort';
  if (/ごめん|できない|できなかった|わからな|分からな|むずかし|難し|ムリ|無理/.test(reply.slice(0, 40))) return 'sorry';
  if (/すごい|すごーい|いいね|最高|さいこう|おめでと|やったね|すてき|素敵|天才/.test(reply.slice(0, 40))) return 'happy';
  if (/行きたい|いきたい|連れて|つれて|飛んで|とんで|ワープ/.test(said)) return 'go';
  if (/探して|さがして|聞きたい|聴きたい|ききたい|見たい|観たい|みたい|読みたい|よみたい|遊びたい|あそびたい|流して|集めて/.test(said)) return 'find';
  if (/[？?]|教えて|おしえて|なに|何|なんで|どうして|どうやって|って何|とは/.test(said)) return 'answer';
  if (/^(こんにちは|やっほ|おはよ|こんばん|ただいま)/.test(said.trim())) return 'greet';
  return said.length % 2 ? 'ack' : 'think';
}

/** a quick line of that kind, not one of the last few heard; a reply that starts with an interjection gets a calmer one */
export function pickQuick(o: { intent?: QuickIntent; reply?: string; said?: string }, lines: readonly QuickLine[] = BATI_QUICK_LINES, have?: (id: string) => boolean): QuickLine | null {
  let intent = o.intent ?? quickIntentOf(o);
  // 「うん！」 then a reply read as 「うん、…」 would say it twice: a softer kind instead
  if (!o.intent && INTERJECTION.test(o.reply ?? '') && intent !== 'comfort') intent = /^[「『\s]*(なるほど|ふむ|うん)/.test(o.reply ?? '') ? 'answer' : 'think';
  const ok = (l: QuickLine) => !have || have(l.id);
  const pool = lines.filter((l) => l.intent === intent && ok(l));
  const fresh = pool.filter((l) => !recent.includes(l.id));
  const from = fresh.length ? fresh : pool.length ? pool : lines.filter((l) => (l.intent === 'ack' || l.intent === 'think') && ok(l));
  if (!from.length) return null;
  const l = from[Math.floor(Math.random() * from.length)];
  recent.push(l.id);
  if (recent.length > 4) recent.shift();
  return l;
}

/**
 * Plays a quick line NOW (null when there is none to play: not made yet, not decoded within `waitMs`, Web Audio
 * locked). For the planets' {bati} button: sayQuick('ack') the moment the member has asked, sayQuick('go') as the warp
 * starts, and so on.
 */
export async function sayQuick(intent: QuickIntent | { reply?: string; said?: string }, egg?: 'moon' | 'sun' | null, waitMs = 250): Promise<Clip | null> {
  const m = await Promise.race([quickManifest(), new Promise<null>((r) => setTimeout(() => r(null), waitMs))]);
  const key = quickVoiceKey(egg);
  const set = m?.voices[key];
  if (!set) return null;
  const line = pickQuick(typeof intent === 'string' ? { intent } : intent, BATI_QUICK_LINES, (id) => !!set.lines[id]);
  if (!line) return null;
  const url = urlOf(key, line.id);
  const ready = await Promise.race([loadClip(url).then((b) => !!b), new Promise<boolean>((r) => setTimeout(() => r(false), waitMs))]);
  return ready ? playClip(url) : null;
}

export interface ChainOptions {
  egg?: 'moon' | 'sun' | null;
  /** what the quick line answers (or the kind to say) */
  intent?: QuickIntent;
  reply?: string;
  said?: string;
  /** the reply's voice, in parts (each a file to play, or null: skipped), in the order they are said */
  parts: Promise<string | null>[];
  /** false once this talk moved on (a new question, barge-in, the screen closed): nothing more is played */
  alive: () => boolean;
  /** every clip as it starts (for the speaker's lip flap and to stop it) */
  onClip?: (clip: Clip, what: 'quick' | 'filler' | 'reply') => void;
  /** no quick line (a talk that waits for its own voice, e.g. a voice already made ahead) */
  noQuick?: boolean;
  /** the longest wait for one part (then it is skipped) */
  partWaitMs?: number;
}

/**
 * The quick line, then the reply's voice right after it (seamless: each next file is fetched and decoded while the one
 * before plays). Resolves when everything has been said (or the talk moved on). Returns how long after the call the
 * first sound started (null: none) — logged by the callers to see the time to first sound.
 */
export async function speakChain(o: ChainOptions): Promise<{ firstSoundMs: number | null }> {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  let firstSoundMs: number | null = null;
  const started = (clip: Clip, what: 'quick' | 'filler' | 'reply') => {
    if (firstSoundMs === null) firstSoundMs = Math.round(now() - t0);
    o.onClip?.(clip, what);
  };
  // the reply's files are fetched and decoded from now on, all at once (the server makes the first sentence first)
  const bufs = o.parts.map((p) => p.then((url) => (url ? loadClip(url).then((b) => (b ? url : null)) : null)).catch(() => null));
  let fillerUsed = false;
  const quickSet = o.noQuick ? null : await Promise.race([quickManifest(), new Promise<null>((r) => setTimeout(() => r(null), 200))]);
  const key = quickVoiceKey(o.egg);
  const playQuick = async (intent: QuickIntent | undefined, what: 'quick' | 'filler'): Promise<boolean> => {
    const set = quickSet?.voices[key];
    if (!set || !o.alive()) return false;
    const line = pickQuick(intent ? { intent } : { reply: o.reply, said: o.said }, BATI_QUICK_LINES, (id) => !!set.lines[id]);
    if (!line) return false;
    const url = urlOf(key, line.id);
    const ok = await Promise.race([loadClip(url).then((b) => !!b), new Promise<boolean>((r) => setTimeout(() => r(false), 200))]);
    if (!ok || !o.alive()) return false;
    const clip = await playClip(url);
    if (!clip) return false;
    if (!o.alive()) return void clip.stop(), false;
    started(clip, what);
    await Promise.race([clip.done, new Promise((r) => setTimeout(r, 4000))]);
    return true;
  };
  const quick = await playQuick(o.intent, 'quick');
  for (const [i, b] of bufs.entries()) {
    if (!o.alive()) break;
    const settled = { v: false };
    void b.then(() => (settled.v = true));
    // the reply's first part is still coming as the quick line ends: one filler bridges the wait
    if (i === 0 && quick && !fillerUsed) {
      await Promise.race([b, new Promise((r) => setTimeout(r, 120))]);
      if (!settled.v && o.alive()) {
        fillerUsed = true;
        await playQuick('filler', 'filler');
      }
    }
    const url = await Promise.race([b, new Promise<null>((r) => setTimeout(() => r(null), o.partWaitMs ?? 15_000))]);
    if (!url || !o.alive()) continue;
    const clip = await playClip(url);
    if (!clip) continue;
    if (!o.alive()) {
      clip.stop();
      break;
    }
    started(clip, 'reply');
    await Promise.race([clip.done, new Promise((r) => setTimeout(r, 20_000))]);
  }
  return { firstSoundMs };
}

/**
 * The reply split for its voice: the first sentence alone (made and heard sooner), then the rest together — at most
 * `max` characters in all. A first sentence longer than 40 characters is cut at its first 「、」 after 12.
 */
export function voiceParts(text: string, max = 120): string[] {
  const t = text.replace(/\s+/g, ' ').trim().slice(0, max);
  if (!t) return [];
  const ss = (t.match(/[^。！？!?…\n]+[。！？!?…]*/g) ?? [t]).map((x) => x.trim()).filter(Boolean);
  let first = ss[0] ?? t;
  let rest = ss.slice(1).join('');
  if ([...first].length > 40) {
    const c = first.indexOf('、', 12);
    if (c > 0 && c < first.length - 4) {
      rest = first.slice(c + 1) + rest;
      first = first.slice(0, c + 1);
    }
  }
  return rest.trim() ? [first, rest.trim()] : [first];
}
