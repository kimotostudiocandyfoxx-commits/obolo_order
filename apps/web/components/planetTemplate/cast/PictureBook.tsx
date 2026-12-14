'use client';

import { useEffect, useRef, useState } from 'react';
import { narrate, setNarrationRate, stopNarration } from '@/lib/planetTemplate/castAudio';
import { BOOK_MS, BOOK_SPEEDS, bookTapSide, bookTurn, storeBookSpeed, storedBookSpeed } from '@/lib/planetTemplate/castBook';
import { castAsset, type CastWorks } from '@/lib/planetTemplate/castWorks';
import { soundScope } from '@/lib/planetTemplate/sfx';
import c from './Cast.module.css';
import { BrushUi, InkChips, InkIconButton } from '@/components/brushui';
import { phraseWrap } from '@/lib/player/plutoShow';

/** a brush-drawn page-turn mark */
function PageGlyph({ back = false }: { back?: boolean }) {
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ transform: back ? 'scaleX(-1)' : undefined }}>
      <path d="M9.2 5.4c2.6 2.2 4.9 4.4 6.6 6.8-1.9 2.3-4.1 4.4-6.8 6.4" />
    </svg>
  );
}

/** stage 2 polish (冥王星): lines wrap only between phrases (「はつめ｜いかです」 was seen) */
const KEEP = { wordBreak: 'keep-all', overflowWrap: 'break-word' } as const;

/** one square page: the picture, its number, the title on the first, the words on the band at the bottom */
function Face({ cast, i }: { cast: CastWorks; i: number }) {
  return (
    <div className={c.sq} style={{ backgroundImage: `url(${castAsset(cast.key, `book-${i + 1}.webp`)})` }} data-testid="book-page" data-page={i + 1}>
      <span className={c.pno}>
        {i + 1} / {cast.pages.length}
      </span>
      {i === 0 && <h4 style={KEEP}>{phraseWrap(cast.book)}</h4>}
      <p className={c.cap} style={KEEP}>
        {phraseWrap(cast.pages[i] ?? '')}
      </p>
    </div>
  );
}

/**
 * Pluto: the cast's picture book (handoff planets-08 §3 / §6, the prototype's sapBook). The maker reads the title and
 * then each page in their own voice; a page read turns to the next by itself, 〔‹〕〔›〕 and the page's edges turn it by
 * hand (the right edge forward), the three speed buttons change how fast it is read (not how high; remembered), and
 * after the last page — read to the end, or 〔›〕 pressed on it — the book closes and flies away (`onFinish`).
 * `touch` false (▶): nothing is pressed; it reads itself to the last page, closes and flies away (`onFinish`: the next work).
 */
export function PictureBook({ cast, touch = true, onFinish, away }: { cast: CastWorks; touch?: boolean; onFinish?: () => void; away: (on: boolean) => void }) {
  const n = cast.pages.length;
  const [page, setPage] = useState(0);
  const [under, setUnder] = useState(0);
  const [leaf, setLeaf] = useState<{ dir: 'fwd' | 'back'; page: number } | null>(null);
  const [speed, setSpeed] = useState(1);
  const [closing, setClosing] = useState(false);
  const st = useRef({ p: 0, busy: false, done: false, sp: 1, auto: null as ReturnType<typeof setTimeout> | null, timers: [] as ReturnType<typeof setTimeout>[] });
  const snd = useRef(soundScope());
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;
  const awayRef = useRef(away);
  awayRef.current = away;
  const api = useRef<{ turn: (d: -1 | 1) => void; setSpeed: (r: number) => void }>({ turn: () => undefined, setSpeed: () => undefined });

  useEffect(() => {
    const s = st.current;
    const sc = snd.current;
    s.p = 0;
    s.busy = false;
    s.done = false;
    const later = (f: () => void, ms: number) => {
      const id = setTimeout(f, ms);
      s.timers.push(id);
      return id;
    };
    const clearAuto = () => {
      if (s.auto) clearTimeout(s.auto);
      s.auto = null;
    };
    const voice = (file: string) => castAsset(cast.key, file);
    const read = () => {
      clearAuto();
      const p = s.p;
      narrate(voice(`page${p + 1}.mp3`), {
        rate: s.sp,
        then: () => {
          s.auto = later(() => (p < n - 1 ? turn(1) : finish()), p < n - 1 ? BOOK_MS.next : BOOK_MS.last);
        },
      });
    };
    function finish() {
      if (s.done) return;
      s.done = true;
      clearAuto();
      stopNarration();
      sc.sfx('page');
      setClosing(true);
      later(() => {
        sc.sfx('bookFly');
        awayRef.current(true);
      }, BOOK_MS.close);
      later(() => finishRef.current?.(), BOOK_MS.close + BOOK_MS.fly);
    }
    function turn(d: -1 | 1) {
      if (s.busy || s.done) return;
      const to = bookTurn(s.p, d, n);
      if (to === null) return;
      if (to === 'finish') return finish();
      s.busy = true;
      clearAuto();
      stopNarration();
      sc.sfx('page');
      // forward: the old page lifts off the new one; back: the page before comes down over this one
      if (d > 0) {
        setLeaf({ dir: 'fwd', page: s.p });
        setUnder(to);
      } else setLeaf({ dir: 'back', page: to });
      s.p = to;
      setPage(to);
      later(() => {
        setUnder(to);
        setLeaf(null);
        s.busy = false;
        read();
      }, BOOK_MS.turn);
    }
    api.current = {
      turn,
      setSpeed: (r) => {
        sc.sfx('tick');
        s.sp = r;
        setSpeed(r);
        storeBookSpeed(r);
        setNarrationRate(r);
      },
    };
    s.sp = storedBookSpeed();
    setSpeed(s.sp);
    // the title first (the tap itself started it, when there was one), then the first page
    narrate(voice('bookv.mp3'), { rate: s.sp, then: () => void later(read, BOOK_MS.afterTitle) });
    return () => {
      clearAuto();
      s.timers.forEach(clearTimeout);
      s.timers = [];
      s.done = true;
      stopNarration();
      sc.stop();
    };
  }, [cast, n]);

  const last = page >= n - 1;
  return (
    <div data-testid="picture-book" data-page={page + 1} data-pages={n} data-closing={closing ? '1' : '0'} onClick={touch ? (e) => e.stopPropagation() : undefined}>
      <div
        className={`${c.bk} ${closing ? c.closing : ''}`}
        onClick={
          touch
            ? (e) => {
                const r = e.currentTarget.getBoundingClientRect();
                const side = bookTapSide(e.clientX - r.left, r.width);
                if (side) api.current.turn(side);
              }
            : undefined
        }
      >
        <div className={c.cover} />
        <div className={c.under}>
          <Face cast={cast} i={under} />
        </div>
        {leaf && (
          <div className={`${c.leaf} ${leaf.dir === 'fwd' ? c.fwd : c.back}`}>
            <Face cast={cast} i={leaf.page} />
            <i className={c.shade} />
          </div>
        )}
      </div>
      {touch && (
        // stage 2 polish (冥王星): the brush kit's page turns and speed chips (no glass circles, no white pills)
        <BrushUi planet="pluto">
          {/* as wide as it needs, centred on the book (iPad's small book cut 「はやい」 off) */}
          <div className="flex flex-nowrap items-center justify-center gap-x-2 gap-y-1" style={{ marginTop: 'calc(10px * var(--bu, 1))', width: 'max-content', maxWidth: 'min(96vw, 520px)', marginInline: 'auto', position: 'relative', left: '50%', transform: 'translateX(-50%)' }} data-testid="book-nav">
            <InkIconButton label="まえのページ" onClick={() => api.current.turn(-1)} disabled={page === 0} style={{ opacity: page === 0 ? 0.35 : 1 }} data-testid="book-prev">
              <PageGlyph back />
            </InkIconButton>
            <InkChips label="読む速さ" chips={BOOK_SPEEDS.map((b) => ({ id: String(b.rate), label: b.label }))} value={String(speed)} onChange={(v) => api.current.setSpeed(Number(v))} wrap={false} />
            <InkIconButton label={last ? '本をとじる' : 'つぎのページ'} onClick={() => api.current.turn(1)} data-testid="book-next">
              <PageGlyph />
            </InkIconButton>
          </div>
        </BrushUi>
      )}
    </div>
  );
}
