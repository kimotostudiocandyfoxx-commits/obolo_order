import { BANK_STYLE, type BankReading, type BankVoiceSpec } from '@obolo/shared';
import { type Mora, type Vowel, toMorae, vowelOf } from './kana';

/**
 * 声のバンク v2 (client 2026-12-14): a typed message read aloud on THIS phone in one of our stock voices, at ¥0.
 * The bank (design/style-ac/voice/tools/stockbank.py) holds, cut from the voice's own sentences:
 *   vcv   '<prev vowel or #>|<mora>' — from the previous vowel's middle to this mora's vowel middle
 *   tails '<vowel>' — a vowel's middle to its end;  plain '<mora>';  words '<kana>' — ~150 whole chat words
 * The line is laid as: whole words where they match (longest first), otherwise VCV units chosen by the previous vowel,
 * joined only inside steady vowels (consonant transitions are real recordings), consonant onsets never crossfaded.
 * Pitch: each unit normalised to the voice's pitch, a gentle fall per phrase, a rise for ？. The listening test
 * (design/style-ac/voice/intel, speech-to-text scores) picked this as 「V6」: whole words + VCV joins + clear onsets.
 * Shaping the pitch by OpenJTalk's accent (「V3」/「V5」) scored WORSE (the units already carry natural pitch; moving
 * them by accent made jumps), so the reading's accent is kept but not applied (ACCENT_SHAPING).
 */
export const ACCENT_SHAPING = false;
export type U = [s: number, d: number, rate: number, lastVm?: number];
export type BankIndex2 = {
  v: 2;
  id: string;
  label: string;
  sr: number;
  key: number;
  f0: number;
  audio: string;
  vcv: Record<string, U[]>;
  tails: Record<string, U[]>;
  plain: Record<string, U[]>;
  words: Record<string, U[]>;
};
export type Seg = {
  /** where in the bank */
  s: number;
  d: number;
  rate: number;
  /** when it starts on the line (s) */
  at: number;
  /** crossfade in (s; a join inside a vowel) — 0: the onset is kept (a 3 ms fade) */
  xf: number;
  /** a short fade at its end (before a pause / an onset) */
  end: boolean;
  /** for the mouth */
  vowel: Vowel | 'rest';
  mora: string;
};
export type Plan2 = { segs: Seg[]; total: number; morae: number };

const VOWEL_KANA: Record<Vowel, string> = { a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お', n: 'ん' };
const ST = (s: number) => Math.pow(2, s / 12);
type Tok = Mora;

/** a mora token's text (っ and ー as written, for word matching) */
const tokText = (t: Tok, prevV: Vowel | null): string => (t.k === 'm' ? t.m : t.k === 'stop' ? 'っ' : t.k === 'long' ? 'ー' : (prevV ?? ''));

export function plan2(bank: Pick<BankIndex2, 'vcv' | 'tails' | 'plain' | 'words'>, reading: BankReading, spec: Pick<BankVoiceSpec, 'pitch' | 'speed'>): Plan2 {
  const toks = toMorae(reading.kana);
  const nm = toks.filter((t) => t.k !== 'pause').length;
  const accent = ACCENT_SHAPING && reading.accent && reading.accent.length === nm ? reading.accent : null;
  // round 2: the bank is made at BANK_STYLE (key, tempo); the member's own pitch / speed away from it is made here
  // (pitch by playback rate — the toon way, small steps; speed by the pauses and the joins)
  const speed = Math.min(1.3, Math.max(0.75, (spec.speed || BANK_STYLE.tempo) / BANK_STYLE.tempo));
  const pitchOff = (spec.pitch ?? BANK_STYLE.key) - BANK_STYLE.key;
  type Raw = { u: U; jin: 'vowel' | 'onset'; jout: 'vowel' | 'end'; mi: number; pause: number; end: 'statement' | 'question' | 'exclaim' | null; vowel: Vowel | 'rest'; mora: string; cut?: number };
  const raw: Raw[] = [];
  let prevV: Vowel | null = null;
  let mi = 0;
  const pushTail = (atMi: number) => {
    const last = raw[raw.length - 1];
    if (!last || last.jout !== 'vowel') return;
    const t = bank.tails[prevV ?? 'a']?.[0];
    if (t) raw.push({ u: t, jin: 'vowel', jout: 'end', mi: Math.max(0, atMi), pause: 0, end: null, vowel: 'rest', mora: '' });
    else last.jout = 'end';
  };
  for (let i = 0; i < toks.length; ) {
    const t = toks[i];
    if (t.k === 'pause') {
      pushTail(mi - 1);
      const last = raw[raw.length - 1];
      if (last) {
        last.pause += t.ms / 1000 / speed;
        last.end = t.end ?? null;
        // a question / an exclamation lifts the last spoken mora too, not only the vowel held after it
        if (t.end === 'question' || t.end === 'exclaim') {
          const k = raw.length - (last.mora ? 1 : 2);
          if (k >= 0 && raw[k].mora) raw[k].end = t.end;
        }
      }
      prevV = null;
      i++;
      continue;
    }
    if (t.k === 'stop') {
      pushTail(mi - 1);
      const last = raw[raw.length - 1];
      if (last) last.pause += 0.055 / speed;
      prevV = null;
      mi++;
      i++;
      continue;
    }
    // whole words: the longest match (2+ morae; one mora only right before a pause)
    if (t.k === 'm') {
      let hit: { L: number; w: string } | null = null;
      for (let L = Math.min(8, toks.length - i); L >= 1 && !hit; L--) {
        const part = toks.slice(i, i + L);
        if (part.some((p) => p.k === 'pause')) continue;
        const w = part.map((p) => tokText(p, null)).join('');
        if (!bank.words[w]) continue;
        const nxt = toks[i + L];
        if (L >= 2 || !nxt || nxt.k === 'pause') hit = { L, w };
      }
      if (hit) {
        pushTail(mi - 1);
        const u = bank.words[hit.w][0];
        const nxt = toks[i + hit.L];
        const whole = !nxt || nxt.k === 'pause' || nxt.k === 'stop';
        const lastTok = toks[i + hit.L - 1];
        const v: Vowel = lastTok.k === 'm' ? lastTok.vowel : (prevV ?? 'a');
        raw.push({ u, jin: 'onset', jout: whole ? 'end' : 'vowel', mi, pause: 0, end: null, vowel: (toks[i] as { vowel: Vowel }).vowel ?? 'a', mora: hit.w, cut: whole ? undefined : u[3] });
        prevV = v;
        mi += hit.L;
        i += hit.L;
        continue;
      }
    }
    const m: string = t.k === 'm' ? t.m : VOWEL_KANA[prevV ?? 'a'];
    const v: Vowel = t.k === 'm' ? t.vowel : (prevV ?? 'a');
    const key = `${prevV ?? '#'}|${m}`;
    let u: U | undefined = bank.vcv[key]?.[0];
    if (!u && prevV) {
      const any = Object.keys(bank.vcv).find((k) => k.endsWith(`|${m}`) && !k.startsWith('#'));
      u = any ? bank.vcv[any][0] : undefined;
    }
    if (u) {
      raw.push({ u, jin: prevV ? 'vowel' : 'onset', jout: 'vowel', mi, pause: 0, end: null, vowel: v, mora: m });
    } else {
      const p = bank.plain[m]?.[0] ?? bank.plain[m[0]]?.[0] ?? bank.plain[VOWEL_KANA[v]]?.[0];
      if (p) {
        pushTail(mi - 1);
        const step = Math.min(0.15, Math.max(0.085, (p[1] / 1.12) * 0.86)) / speed + 0.022;
        raw.push({ u: p, jin: 'onset', jout: 'end', mi, pause: 0, end: null, vowel: v, mora: m, cut: Math.min(p[1], step) });
      }
    }
    prevV = v;
    mi++;
    i++;
  }
  pushTail(mi - 1);
  // the timeline
  const segs: Seg[] = [];
  let pos = 0.03;
  const XF = 0.03 * (speed > 1 ? 1 + (speed - 1) * 1.5 : 1);
  raw.forEach((r, k) => {
    let semis = 0.6 - 1.6 * (nm > 1 ? r.mi / (nm - 1) : 0);
    if (accent && r.mi < accent.length) semis += 2.2 * accent[r.mi] - 0.8;
    if (r.end === 'question') semis += 3.5;
    if (r.end === 'exclaim') semis += 1.2;
    const rate = r.u[2] * ST(semis + pitchOff);
    const d = r.cut ?? r.u[1];
    const xf = r.jin === 'vowel' && k > 0 ? XF : 0;
    pos -= xf;
    segs.push({ s: r.u[0], d, rate, at: pos, xf, end: r.jout === 'end', vowel: r.vowel, mora: r.mora });
    pos += d / rate + r.pause;
  });
  return { segs, total: pos + 0.25, morae: nm };
}

/** the mouth: which vowel when (for the member-look viseme module) */
export function mouthOf(p: Plan2): { t: number; d: number; vowel: Vowel | 'rest' }[] {
  return p.segs.map((s) => ({ t: s.at + s.xf, d: s.d / s.rate - s.xf, vowel: s.vowel }));
}

export type Bank2 = BankIndex2 & { buffer: AudioBuffer };
const cache = new Map<string, Promise<Bank2>>();
/** a stock voice's bank (cached for the page; the files themselves are cached by the browser / CDN) */
export function loadBank2(ctx: BaseAudioContext, voice: string, base = '/voice/banks'): Promise<Bank2> {
  const k = `${base}/${voice}`;
  let p = cache.get(k);
  if (!p) {
    p = (async () => {
      const idx = (await (await fetch(`${base}/${voice}.json`)).json()) as BankIndex2;
      const buf = await (await fetch(`${base}/${idx.audio}`)).arrayBuffer();
      return { ...idx, buffer: await ctx.decodeAudioData(buf) };
    })();
    p.catch(() => cache.delete(k));
    cache.set(k, p);
  }
  return p;
}

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const room = (ctx: BaseAudioContext) => {
  const len = Math.floor(ctx.sampleRate * 0.45);
  const b = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = b.getChannelData(0);
  const r = rng(7);
  for (let i = 0; i < len; i++) d[i] = (r() * 2 - 1) * Math.pow(1 - i / len, 3);
  return b;
};

/** schedule the line; `character` −1 rounder … +1 brighter. Returns when it ends. */
export function render2(ctx: BaseAudioContext, bank: Bank2, p: Plan2, character = 0, dest: AudioNode = ctx.destination, when = 0): number {
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 90;
  const bright = ctx.createBiquadFilter();
  bright.type = 'peaking';
  bright.frequency.value = 2800;
  bright.Q.value = 1;
  bright.gain.value = 0.8 + 2.5 * character;
  const warm = ctx.createBiquadFilter();
  warm.type = 'lowshelf';
  warm.frequency.value = 320;
  warm.gain.value = -2 * character;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -20;
  comp.ratio.value = 2;
  comp.attack.value = 0.003;
  const out = ctx.createGain();
  out.gain.value = 0.85;
  const verb = ctx.createConvolver();
  verb.buffer = room(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0.03;
  const bus = ctx.createGain();
  bus.connect(hp).connect(warm).connect(bright).connect(comp).connect(out).connect(dest);
  comp.connect(verb).connect(wet).connect(out);
  p.segs.forEach((s, i) => {
    const xfOut = p.segs[i + 1]?.xf ?? 0;
    const src = ctx.createBufferSource();
    src.buffer = bank.buffer;
    src.playbackRate.value = s.rate;
    const g = ctx.createGain();
    const t0 = when + s.at;
    const len = s.d / s.rate;
    const fin = s.xf > 0 ? s.xf : 0.003;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(1, t0 + fin);
    // out: into the next unit inside the vowel (its crossfade), or a short fade before a pause / an onset
    const fout = xfOut > 0 ? xfOut : s.end ? 0.006 : 0.004;
    g.gain.setValueAtTime(1, Math.max(t0 + fin, t0 + len - fout));
    g.gain.linearRampToValueAtTime(0, t0 + len);
    src.connect(g).connect(bus);
    src.start(t0, s.s, s.d + 0.002);
    src.stop(t0 + len + 0.04);
  });
  return when + p.total;
}

/** the line to a buffer (tests, the lab, listening files) */
export async function renderOffline2(bank: Bank2, reading: BankReading, spec: BankVoiceSpec): Promise<{ buffer: AudioBuffer; plan: Plan2 }> {
  const p = plan2(bank, reading, spec);
  const ctx = new OfflineAudioContext(1, Math.ceil((p.total + 0.6) * bank.sr), bank.sr);
  render2(ctx, bank, p, spec.character);
  return { buffer: await ctx.startRendering(), plan: p };
}

export { vowelOf };
