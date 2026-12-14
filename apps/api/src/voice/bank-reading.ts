import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { BANK_MAX_MORAE, type BankReading } from '@obolo/shared';

/**
 * 声のバンク (client 2026-12-14): the reading a spoken ダチ message carries, made once at the send so no phone needs a
 * dictionary. OpenJTalk (assets/voice-bank/reading.py in the image's Python, one long-lived process) gives the kana and the
 * per-mora pitch accent; without it (dev, a failure, slower than READ_TIMEOUT_MS) kuromoji in this process gives the kana
 * alone. Emoji and symbols are left out; what cannot be read is left out of the voice (the words still show).
 */
export const READING_SCRIPT = resolve(__dirname, '../../assets/voice-bank/reading.py');
const READ_TIMEOUT_MS = 1500;

/** the words the voice may read: no emoji, pictographs, control characters or URLs; one line */
export function speakable(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}‍️]/gu, '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 400);
}

const SMALL = 'ャュョァィゥェォヮゃゅょぁぃぅぇぉゎ';
/** morae in a katakana/hiragana reading (っ, ー, ん count; small kana join the one before; other characters do not) */
export function moraCount(kana: string): number {
  let n = 0;
  for (const c of kana) {
    if (SMALL.includes(c)) continue;
    if (/[ぁ-ゔァ-ヴー]/u.test(c)) n++;
  }
  return n;
}

/** a reading cut to BANK_MAX_MORAE morae (the accent with it) */
export function capReading(r: BankReading): BankReading {
  let n = 0;
  let out = '';
  for (const c of r.kana) {
    const counts = /[ぁ-ゔァ-ヴー]/u.test(c) && !SMALL.includes(c);
    if (counts && n >= BANK_MAX_MORAE) break;
    if (counts) n++;
    out += c;
  }
  const accent = r.accent && r.accent.length === moraCount(r.kana) ? r.accent.slice(0, n) : undefined;
  return { kana: out, ...(accent ? { accent } : {}) };
}

/** keeps only what the voice can say: kana, ー and the punctuation that shapes the melody */
export const cleanKana = (k: string): string => k.replace(/[^ぁ-ゔァ-ヴー、。！？!?,.\s]/gu, '').replace(/\s+/g, ' ').trim();

type Tokenizer = { tokenize: (t: string) => { surface_form: string; reading?: string }[] };

export class BankReader {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private broken = false;
  private seq = 0;
  private waiting = new Map<number, (v: { kana: string; accent?: number[] } | null) => void>();
  private buf = '';
  private kuro: Promise<Tokenizer | null> | null = null;

  constructor(private readonly python = process.env.VOICE_TUNE_PYTHON || 'python3', private readonly script = READING_SCRIPT) {}

  async read(text: string): Promise<BankReading | null> {
    const t = speakable(text);
    if (!t) return null;
    const oj = await this.openJTalk(t);
    if (oj?.kana) {
      const kana = cleanKana(oj.kana);
      const accent = oj.accent && oj.accent.length === moraCount(kana) ? (oj.accent.map((a) => (a ? 1 : 0)) as (0 | 1)[]) : undefined;
      if (moraCount(kana)) return capReading({ kana, ...(accent ? { accent } : {}) });
    }
    const k = await this.kuromoji(t);
    return k && moraCount(k) ? capReading({ kana: k }) : null;
  }

  private openJTalk(text: string): Promise<{ kana: string; accent?: number[] } | null> {
    if (this.broken) return Promise.resolve(null);
    if (!this.proc) {
      try {
        const p = spawn(this.python, ['-u', this.script], { stdio: ['pipe', 'pipe', 'pipe'] });
        p.on('error', () => this.fail());
        p.on('exit', () => this.fail());
        p.stderr.on('data', () => undefined);
        p.stdout.setEncoding('utf8');
        p.stdout.on('data', (d: string) => this.onData(d));
        this.proc = p;
      } catch {
        this.fail();
        return Promise.resolve(null);
      }
    }
    const id = ++this.seq;
    return new Promise((res) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        res(null);
      }, READ_TIMEOUT_MS);
      this.waiting.set(id, (v) => {
        clearTimeout(timer);
        res(v);
      });
      this.proc?.stdin.write(JSON.stringify({ id, text }) + '\n');
    });
  }

  private onData(d: string) {
    this.buf += d;
    let i: number;
    while ((i = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, i);
      this.buf = this.buf.slice(i + 1);
      try {
        const j = JSON.parse(line) as { id?: number; kana?: string; accent?: number[] };
        const w = typeof j.id === 'number' ? this.waiting.get(j.id) : undefined;
        if (w) {
          this.waiting.delete(j.id!);
          w(j.kana ? { kana: j.kana, accent: j.accent } : null);
        }
      } catch {
        /* a broken line: its caller times out */
      }
    }
  }

  private fail() {
    // no Python / no pyopenjtalk here: kuromoji from now on (never retried in this process)
    this.broken = true;
    this.proc = null;
    for (const w of this.waiting.values()) w(null);
    this.waiting.clear();
  }

  private kuromoji(text: string): Promise<string | null> {
    if (!this.kuro) {
      this.kuro = new Promise((res) => {
        try {
          const req = createRequire(__filename);
          const kuromoji = req('kuromoji') as { builder: (o: { dicPath: string }) => { build: (cb: (e: unknown, t: Tokenizer) => void) => void } };
          const dicPath = req.resolve('kuromoji').replace(/(src|build)[\\/]kuromoji\.js$/, 'dict/');
          kuromoji.builder({ dicPath }).build((e, t) => res(e ? null : t));
        } catch {
          res(null);
        }
      });
    }
    return this.kuro.then((tk) => {
      if (!tk) return null;
      const out = tk
        .tokenize(text)
        .map((t) => {
          if (t.reading && t.reading !== '*') return t.reading;
          if (/^[ぁ-ゔァ-ヴー、。！？!?,.\s]+$/u.test(t.surface_form)) return t.surface_form;
          return '';
        })
        .join('');
      return cleanKana(out);
    });
  }

  close() {
    this.proc?.kill();
    this.proc = null;
  }
}
