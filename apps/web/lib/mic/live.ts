/**
 * Words while you speak (client 2026-12-01: 「話したあと『文字にしています』と待たされる。他のアプリは話している間に文字が出る」).
 * No DOM imports: the rules of the near-live recorder and the recogniser's level, driven by fakes in live.test.ts.
 *
 * The recorder (lib/mic/hear.ts `record`, for the phones whose own recogniser is missing or refuses — iPhone Chrome, the
 * in-app browsers, Firefox, and an iPhone Safari with Siri / dictation off) is cut into SEGMENTS at the pauses: each
 * segment is a recording of its own (a new MediaRecorder on the same stream, so every piece is a whole file the server
 * can read). While a segment is open, the part of it heard so far is sent every ~2 s of new voice as a PARTIAL (the
 * words shown lighter); when the segment is cut, the whole segment is sent once more as its FINAL (the words written
 * into the field). On stop only the last segment — the few seconds since the last pause — is still to come, so the last
 * words arrive about a second after the tap. Same endpoint and model (POST /voice/dictate → Gemini): no new service.
 */

/* ───────────────────────── when to send, when to cut ───────────────────────── */

export const LIVE = {
  /** a partial goes out after this much new audio in the open segment */
  partialEveryMs: 2000,
  /** …and only when this much of it was voice since the last partial */
  partialVoiceMs: 300,
  /** partials of one take at most (the rest of the take is heard by its segments' finals only) */
  maxPartials: 30,
  /** a pause this long after a voice cuts the segment… */
  cutQuietMs: 650,
  /** …once the segment is this long (shorter pieces lose the sentence's sense and cost a request each) */
  minSegMs: 3500,
  /** a segment this long is cut at the next dip in the voice, even a short one */
  softMaxSegMs: 9000,
  /** the dip that is enough past softMaxSegMs (ms of quiet) */
  softQuietMs: 180,
  /** and this long is cut whatever is said (a partial's audio grows with the segment: the cost stays linear) */
  hardMaxSegMs: 14000,
} as const;
export type LiveRules = { -readonly [K in keyof typeof LIVE]: number };

/** whether the open segment is cut now */
export function shouldCut(s: { segMs: number; voicedInSeg: boolean; quietMs: number }, r: LiveRules = LIVE): boolean {
  if (!s.voicedInSeg) return false;
  if (s.segMs >= r.hardMaxSegMs) return true;
  if (s.segMs >= r.softMaxSegMs && s.quietMs >= r.softQuietMs) return true;
  return s.segMs >= r.minSegMs && s.quietMs >= r.cutQuietMs;
}

/** whether a partial of the open segment goes out now (one at a time: never a queue of them on a slow line) */
export function partialDue(
  s: { segMs: number; sentAtSegMs: number; voicedSinceMs: number; inFlight: boolean; sent: number; off: boolean },
  r: LiveRules = LIVE,
): boolean {
  if (s.off || s.inFlight || s.sent >= r.maxPartials) return false;
  if (s.voicedSinceMs < r.partialVoiceMs) return false;
  return s.segMs - s.sentAtSegMs >= r.partialEveryMs;
}

/* ───────────────────────── the words of the segments, in order ───────────────────────── */

/**
 * The segments of one take and their words. A segment's latest partial is shown (lighter) until its final comes; the
 * finals are handed on strictly in order (a later segment's final waits for an earlier one), so the field only ever
 * grows at the end. A partial that comes back after its final (or out of turn) is ignored.
 */
export class LiveWords {
  private segs: { id: number; partial: string; pSeq: number; final: string | null }[] = [];
  private next = 0;
  constructor(private readonly onFinal: (text: string) => void) {}

  /** a new segment begins (its id) */
  open(): number {
    const id = this.next++;
    this.segs.push({ id, partial: '', pSeq: -1, final: null });
    return id;
  }
  /** a partial's words (`seq` = how far into the segment it reached: an older answer never replaces a newer one) */
  partial(id: number, text: string, seq: number) {
    const s = this.segs.find((x) => x.id === id);
    if (!s || s.final !== null || seq < s.pSeq) return;
    s.pSeq = seq;
    s.partial = text;
  }
  /** the segment's final words ('' = nothing heard in it, or it could not be heard) */
  final(id: number, text: string) {
    const s = this.segs.find((x) => x.id === id);
    if (!s || s.final !== null) return;
    s.final = text;
    // hand on every final at the front, in order
    while (this.segs.length && this.segs[0].final !== null) {
      const t = this.segs.shift()!.final!;
      if (t) this.onFinal(t);
    }
  }
  /** what is shown lighter now: the words of every segment still waiting for its final */
  interim(): string {
    return this.segs.map((s) => (s.final !== null ? s.final : s.partial)).join('');
  }
  /** segments still waiting for their final */
  get pending(): number {
    return this.segs.length;
  }
}

/* ───────────────────────── what it costs ───────────────────────── */

/**
 * The audio sent for one stretch of speech and the requests (a model of the rules above): a stretch of `spokenSec`
 * cut into segments of `segSec`, each with a partial every `everySec` and its final. For the report and the test that
 * keeps the cost in check.
 */
export function liveLoad(spokenSec: number, segSec: number, everySec = LIVE.partialEveryMs / 1000): { audioSec: number; requests: number; partials: number } {
  let audio = 0;
  let requests = 0;
  let partials = 0;
  let left = spokenSec;
  while (left > 1e-9) {
    const seg = Math.min(segSec, left);
    for (let t = everySec; t < seg - 1e-9 && partials < LIVE.maxPartials; t += everySec) {
      audio += t;
      requests++;
      partials++;
    }
    audio += seg;
    requests++;
    left -= seg;
  }
  return { audioSec: audio, requests, partials };
}

/**
 * Gemini Flash-Lite (gemini-flash-lite-latest, packages/ai providers.ts): audio $0.30 / 1M tokens at 32 tokens a
 * second, text in $0.10 / 1M (the prompt, ~140 tokens a request), out $0.40 / 1M (~1.3 tokens a Japanese character,
 * ~6 characters a second spoken). Yen at ¥155 / $.
 */
export const STT_PRICE = { audioPerM: 0.3, textInPerM: 0.1, outPerM: 0.4, audioTokPerSec: 32, promptTok: 140, outTokPerSec: 8, yenPerUsd: 155 } as const;
export function sttYen(o: { audioSec: number; requests: number; outSec: number }, p = STT_PRICE): number {
  const usd = (o.audioSec * p.audioTokPerSec * p.audioPerM + o.requests * p.promptTok * p.textInPerM + o.outSec * p.outTokPerSec * p.outPerM) / 1e6;
  return usd * p.yenPerUsd;
}
/** yen per spoken minute: [the old one-shot take, the near-live one] (segments of `segSec`) */
export function yenPerMinute(segSec: number): { before: number; live: number } {
  const live = liveLoad(60, segSec);
  // a partial's words are about as long as the audio it covers
  const outSec = live.audioSec;
  return { before: sttYen({ audioSec: 60, requests: Math.ceil(60 / 20), outSec: 60 }), live: sttYen({ audioSec: live.audioSec, requests: live.requests, outSec }) };
}

/* ───────────────────────── the recogniser's level ───────────────────────── */

/**
 * The browser's recogniser gives no loudness (and on iPhone a second capture beside it leaves it deaf): the ring of
 * light follows what it does instead — a voice begins (speechstart), words come in (each result, by how many new
 * characters), it goes quiet (speechend) — and settles back by itself. 0..1, like lib/mic/meter.ts.
 */
export function speechPulse() {
  let lv = 0;
  let at = 0;
  let voice = false;
  const DECAY_MS = 520;
  const now = (t: number) => {
    const k = Math.exp(-Math.max(0, t - at) / DECAY_MS);
    lv *= k;
    at = t;
    return lv;
  };
  return {
    /** new words came in (`chars`: how many) */
    words(chars: number, t: number) {
      now(t);
      lv = Math.min(1, Math.max(lv, 0.42 + 0.09 * Math.min(6, Math.max(1, chars))));
    },
    voice(on: boolean, t: number) {
      now(t);
      voice = on;
      if (on) lv = Math.max(lv, 0.35);
    },
    /** the level now (a voice that is still on never falls below a soft floor) */
    level(t: number): number {
      const v = now(t);
      return voice ? Math.max(v, 0.22) : v;
    },
  };
}

/* ───────────────────────── the recogniser's results ───────────────────────── */

/**
 * One result event of the recogniser → the words that became final now, and the words not final yet. `committed` is how
 * many results of this run were already handed on: iOS Safari sends the whole list again with resultIndex 0 (and
 * sometimes a final again), Chrome sends from resultIndex — both are read the same way here, nothing twice.
 */
export function readResults(
  e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> },
  committed: number,
): { fin: string; mid: string; committed: number } {
  let fin = '';
  let mid = '';
  let c = committed;
  for (let i = Math.min(e.resultIndex, c); i < e.results.length; i++) {
    if (i < c) continue;
    const r = e.results[i];
    const t = r?.[0]?.transcript ?? '';
    if (r.isFinal && i === c) {
      fin += t;
      c = i + 1;
    } else mid += t;
  }
  return { fin, mid, committed: c };
}
