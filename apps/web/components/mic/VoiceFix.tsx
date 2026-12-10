'use client';

import {
  applyVoiceFixes,
  diffPieces,
  fixRules,
  freeCandidates,
  inScript,
  joinPieces,
  parseFixCommand,
  wordAt,
  VOICE_FIX_WORD_MAX,
  type FixNames,
  type FixPiece,
} from '@obolo/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, getApi } from '@/lib/api';
import type { Sel } from '@/lib/mic/edit';
import { usePartner } from '@/lib/partner';
import { loadFixDict, type FixDict } from '@/lib/voice/fixDict';
import { learnPair, syncFixPairs, useFixPairs } from '@/lib/voice/fixPairs';
import type { VoiceEdit } from './VoiceText';

/**
 * Client 2026-12-10 (「マイク入力をしてたら必ず変換ミス」; shared/voiceFix.ts): the mic's mendings in the one composer.
 *
 *  - what was heard is put right at once, free (the app's words, the member's ダチ / group / {bati} names, and every word
 *    the member mended once);
 *  - a tapped word shows numbered candidates (learned → the in-app dictionary → ひらがな / カタカナ); a tap, or saying
 *    「2番」, takes one; 〔キーボードで打つ〕 opens the field with the word selected, so the phone's own candidates come
 *    up (free); 〔もっと候補〕 asks the AI for more (a small cost, only then);
 *  - 〔AIでなおす〕 mends the whole sentence (only when pressed): the changes are marked, each can be put back by a tap;
 *  - said to the mic: 「AじゃなくてB」, 「Aはカタカナ」.
 * The AI never runs by itself.
 */

/** PROVISIONAL wording (the story chat confirms) */
export const FIX_WORDS = {
  keyboard: 'キーボードで打つ',
  more: 'もっと候補',
  asking: 'さがし中…',
  aiFix: 'まほうでなおす',
  aiFixing: 'なおし中…',
  noMore: 'ほかの候補は、見つからなかったよ',
  review: '光ってる所をタップすると、もとにもどるよ',
  ok: 'これでOK',
  undoAll: 'ぜんぶもどす',
  pickHint: '番号をタップ、または「2番」と言ってね',
  failed: 'うまくいかなかったみたい。もう一度、ためしてね',
} as const;

let namesCache: Promise<FixNames> | null = null;
/** the member's ダチ and group names, read once a page (the talk's own lists; nothing new on the server) */
function fixNames(): Promise<FixNames> {
  if (!namesCache) {
    const api = getApi();
    namesCache = Promise.all([api.dachiThreads().catch(() => []), api.dachiGroups().catch(() => [])]).then(([t, g]) => [...t.map((x) => ({ name: x.name })), ...g.map((x) => ({ name: x.name }))].filter((n) => !!n.name));
  }
  return namesCache;
}

const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('ja', { granularity: 'word' }) : null;
const segment = segmenter ? (s: string) => [...segmenter.segment(s)].map((x) => ({ index: x.index, segment: x.segment, isWordLike: x.isWordLike })) : undefined;

export type FixWord = Sel & { text: string };
export type FixReview = { before: string; pieces: FixPiece[]; back: Set<number> };

/** the mendings of one composer's words */
export function useVoiceFix(caption: string, onCaption: (v: string) => void, edit: VoiceEdit) {
  const pairs = useFixPairs();
  const partner = usePartner();
  const [names, setNames] = useState<FixNames>([]);
  useEffect(() => {
    void syncFixPairs();
    let on = true;
    void fixNames().then((n) => on && setNames(n));
    return () => void (on = false);
  }, []);
  const rules = useMemo(() => fixRules(pairs, names, partner.placeholder ? null : partner.name), [pairs, names, partner.name, partner.placeholder]);

  // the word the member tapped (the bar follows the caret / stretch while it is open)
  const [open, setOpen] = useState(false);
  const word = useMemo<FixWord | null>(() => {
    if (!open || !edit.sel || !caption) return null;
    const w = wordAt(caption, edit.sel, segment);
    return w && w.b > w.a ? { ...w, text: caption.slice(w.a, w.b) } : null;
  }, [open, edit.sel, caption]);
  const [dict, setDict] = useState<FixDict | null>(null);
  useEffect(() => {
    if (open && !dict) void loadFixDict().then(setDict);
  }, [open, dict]);
  // the heard spelling of a word the free fixes changed, offered back first (the fix was wrong)
  const heardOf = useRef(new Map<string, string>());
  const [more, setMore] = useState<{ for: string; list: string[] } | null>(null);
  const [busy, setBusy] = useState<'word' | 'sentence' | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [review, setReview] = useState<FixReview | null>(null);

  const candidates = useMemo(() => {
    if (!word) return [];
    const back = heardOf.current.get(word.text);
    const free = freeCandidates(word.text, { pairs, readingsOf: dict?.readingsOf, wordsOf: dict?.wordsOf, max: 8 });
    const extra = more?.for === word.text ? more.list : [];
    return [...new Set([...(back ? [back] : []), ...free, ...extra])].filter((c) => c !== word.text).slice(0, 12);
  }, [word, pairs, dict, more]);
  const live = useRef({ caption, word, candidates, rules, dict });
  live.current = { caption, word, candidates, rules, dict };

  /** the free fixes on freshly heard words (the composer's first words) */
  const mendHeard = useCallback((text: string) => {
    const r = applyVoiceFixes(text, live.current.rules);
    for (const c of r.changes) heardOf.current.set(c.to, c.from);
    return r.text;
  }, []);

  const replace = useCallback(
    (w: Sel & { text: string }, to: string, learn = true) => {
      const t = live.current.caption;
      const next = t.slice(0, w.a) + to + t.slice(w.b);
      if (learn) learnPair(w.text, to);
      onCaption(next);
      edit.setSel({ a: w.a + to.length, b: w.a + to.length });
      setOpen(false);
      setMore(null);
      setNote(null);
    },
    [onCaption, edit],
  );
  const pick = useCallback((i: number) => {
    const { word: w, candidates: c } = live.current;
    if (w && c[i]) replace(w, c[i]);
  }, [replace]);

  /** 〔もっと候補〕: one AI call for this word */
  const askMore = useCallback(async () => {
    const w = live.current.word;
    if (!w || busy) return;
    setBusy('word');
    setNote(null);
    try {
      const r = await getApi().voiceFixAi({ mode: 'word', text: live.current.caption.slice(0, 300), word: w.text });
      if (r.mode === 'word') {
        setMore({ for: w.text, list: r.candidates });
        if (!r.candidates.length) setNote(FIX_WORDS.noMore);
      }
    } catch (e) {
      setNote(e instanceof ApiError && e.code === 'VOICE_FIX_CAP' ? e.message : FIX_WORDS.failed);
    } finally {
      setBusy(null);
    }
  }, [busy]);

  /** 〔AIでなおす〕: one AI call for the sentence; the changes are shown marked */
  const askSentence = useCallback(async () => {
    const before = live.current.caption.trim();
    if (!before || busy) return;
    setBusy('sentence');
    setNote(null);
    setOpen(false);
    try {
      const r = await getApi().voiceFixAi({ mode: 'sentence', text: before.slice(0, 300) });
      if (r.mode !== 'sentence') return;
      const pieces = diffPieces(before, r.text);
      if (!pieces.some((p) => 'was' in p)) return setNote('なおす所は、なかったよ');
      setReview({ before, pieces, back: new Set() });
      onCaption(joinPieces(pieces));
    } catch (e) {
      setNote(e instanceof ApiError && e.code === 'VOICE_FIX_CAP' ? e.message : FIX_WORDS.failed);
    } finally {
      setBusy(null);
    }
  }, [busy, onCaption]);

  const togglePiece = useCallback(
    (i: number) => {
      if (!review) return;
      const back = new Set(review.back);
      if (back.has(i)) back.delete(i);
      else back.add(i);
      onCaption(joinPieces(review.pieces, back));
      setReview({ ...review, back });
    },
    [review, onCaption],
  );
  /** the review closed: the kept changes of a word's size are learned */
  const endReview = useCallback(
    (keep: boolean) => {
      const r = review;
      if (!r) return;
      if (keep) r.pieces.forEach((p, i) => 'was' in p && !r.back.has(i) && p.was && p.now && p.was.length <= VOICE_FIX_WORD_MAX && p.now.length <= VOICE_FIX_WORD_MAX && learnPair(p.was, p.now));
      const t = keep ? joinPieces(r.pieces, r.back) : r.before;
      onCaption(t);
      edit.setSel({ a: t.length, b: t.length });
      setReview(null);
    },
    [review, onCaption, edit],
  );

  /**
   * the mic said something after the first words (useDictation's mend): 「2番」 takes candidate 2 of the open word,
   * 「AじゃなくてB」 / 「Aはカタカナ」 mend the sentence; anything else is new words, put right for free.
   */
  const mendSaid = useCallback(
    (heard: string, was: { text: string; sel: Sel | null; before: string; after: string }) => {
      const cmd = parseFixCommand(heard);
      const { word: w, candidates: c, dict: d } = live.current;
      if (cmd?.kind === 'pick' && w && c[cmd.n - 1] && was.text.slice(w.a, w.b) === w.text) {
        const to = c[cmd.n - 1];
        learnPair(w.text, to);
        setOpen(false);
        setMore(null);
        return { text: was.text.slice(0, w.a) + to + was.text.slice(w.b), sel: { a: w.a + to.length, b: w.a + to.length } };
      }
      if (cmd?.kind === 'replace' || cmd?.kind === 'script') {
        const from = cmd.kind === 'replace' ? cmd.from : cmd.word;
        const at = was.text.lastIndexOf(from);
        if (at >= 0) {
          const to = cmd.kind === 'replace' ? cmd.to : inScript(from, cmd.script, d?.readingsOf);
          learnPair(from, to);
          setOpen(false);
          return { text: was.text.slice(0, at) + to + was.text.slice(at + from.length), sel: { a: at + to.length, b: at + to.length } };
        }
      }
      // new words: the free fixes on them only (the rest was already as the member left it)
      const fixed = applyVoiceFixes(heard, live.current.rules);
      if (!fixed.changes.length) return null;
      for (const ch of fixed.changes) heardOf.current.set(ch.to, ch.from);
      const at = was.before.length + fixed.text.length;
      return { text: was.before + fixed.text + was.after, sel: { a: at, b: at } };
    },
    [],
  );

  return { word, open, setOpen, candidates, dictReady: !!dict, busy, note, setNote, review, pick, askMore, askSentence, togglePiece, endReview, mendHeard, mendSaid, replace, learn: learnPair };
}

export type VoiceFixer = ReturnType<typeof useVoiceFix>;

const CHIP = 'flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[15px] font-bold transition active:scale-95';
const NUM = 'grid h-5 w-5 place-items-center rounded-full bg-[#f1d58f] text-[11px] font-black text-[#2b1b06]';

/** the tapped word's numbered candidates, the keyboard and 〔もっと候補〕 */
export function FixBar({ fx, onKeyboard }: { fx: VoiceFixer; onKeyboard: (w: Sel) => void }) {
  const w = fx.word;
  if (!w) return null;
  return (
    <div className="mt-3 border-t border-[rgba(232,205,140,.2)] pt-3" data-testid="fix-bar">
      <p className="mb-2 text-[11.5px] tracking-[0.06em] text-[#d9dcf7]/80">
        <span className="mr-1 rounded bg-[rgba(241,213,143,.18)] px-1.5 py-0.5 font-bold text-[#ffeacb]">{w.text}</span>
        {fx.candidates.length ? FIX_WORDS.pickHint : fx.dictReady ? '' : '…'}
      </p>
      <div className="-mx-1 flex flex-wrap gap-2 px-1">
        {fx.candidates.map((c, i) => (
          <button key={c} type="button" onClick={() => fx.pick(i)} className={`${CHIP} border-[rgba(255,236,190,.35)] bg-[rgba(255,244,214,.1)] text-[#fbf6e9]`} data-testid={`fix-cand-${i + 1}`}>
            <span className={NUM}>{i + 1}</span>
            {c}
          </button>
        ))}
        <button type="button" onClick={() => onKeyboard(w)} className={`${CHIP} border-[rgba(207,211,247,.35)] text-[13px] text-[#cfd3f7]`} data-testid="fix-keyboard">
          <span aria-hidden>⌨</span>
          {FIX_WORDS.keyboard}
        </button>
        <button type="button" onClick={() => void fx.askMore()} disabled={!!fx.busy} className={`${CHIP} border-[rgba(190,160,255,.45)] text-[13px] text-[#e3d6ff] disabled:opacity-50`} data-testid="fix-more">
          <span aria-hidden>✦</span>
          {fx.busy === 'word' ? FIX_WORDS.asking : FIX_WORDS.more}
        </button>
      </div>
    </div>
  );
}

/** after 〔AIでなおす〕: the sentence with its changes lit; a tap on one puts it back (and again takes it) */
export function FixReviewView({ fx }: { fx: VoiceFixer }) {
  const r = fx.review;
  if (!r) return null;
  return (
    <div data-testid="fix-review">
      <p className="text-[19px] font-bold leading-relaxed text-[#fbf6e9] [text-shadow:0_1px_8px_rgba(0,0,0,.5)]">
        {r.pieces.map((p, i) =>
          'same' in p ? (
            <span key={i}>{p.same}</span>
          ) : (
            <button key={i} type="button" onClick={() => fx.togglePiece(i)} data-testid={`fix-piece-${i}`} className={`mx-[1px] rounded px-0.5 transition ${r.back.has(i) ? 'bg-white/10 text-[#cfd3f7] line-through decoration-[#f1d58f]/60' : 'bg-[rgba(241,213,143,.28)] text-[#fff4d6] shadow-[0_0_10px_rgba(241,213,143,.45)]'}`}>
              {r.back.has(i) ? p.was || '∅' : p.now || '∅'}
            </button>
          ),
        )}
      </p>
      <p className="mt-2 text-[11.5px] text-[#d9dcf7]/80">{FIX_WORDS.review}</p>
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={() => fx.endReview(true)} className={`${CHIP} border-[rgba(255,236,190,.6)] bg-[rgba(241,213,143,.2)] text-[13px] text-[#fff4d6]`} data-testid="fix-ok">
          {FIX_WORDS.ok}
        </button>
        <button type="button" onClick={() => fx.endReview(false)} className={`${CHIP} border-[rgba(207,211,247,.35)] text-[13px] text-[#cfd3f7]`} data-testid="fix-undo-all">
          {FIX_WORDS.undoAll}
        </button>
      </div>
    </div>
  );
}

/** the small 〔AIでなおす〕 under the words */
export function AiFixButton({ fx, disabled }: { fx: VoiceFixer; disabled?: boolean }) {
  return (
    <button type="button" onClick={() => void fx.askSentence()} disabled={disabled || !!fx.busy} data-testid="fix-ai" className="flex h-7 items-center gap-1 rounded-full border border-[rgba(190,160,255,.4)] px-2.5 text-[11.5px] font-bold text-[#e3d6ff] transition active:scale-95 disabled:opacity-45">
      <span aria-hidden>✦</span>
      {fx.busy === 'sentence' ? FIX_WORDS.aiFixing : FIX_WORDS.aiFix}
    </button>
  );
}
