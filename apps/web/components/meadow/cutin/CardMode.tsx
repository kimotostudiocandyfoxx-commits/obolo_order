'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { BAND_CSS, BAND_FACE_TALK, CutinBand, CutinTitle } from './CutinBand';
import { MockMeadow, POSITIONS } from './CutinGallery';
import { BrushDabs, THUMB_CSS, ThumbRing } from './ThumbRing';
import { CUTIN_D, wideBandRect } from '@/lib/meadow/cutinLayout';
import { tonesOf } from '@/lib/meadow/cutinPalette';

/**
 * Alternative tap feedback for the meadow, mocked for the lab (/lab/cutin-gallery?mode=card&v=A|B|C|D[&f=pop|settle|keep|dismiss|undo]):
 *  A big round card only; B card + small face chip with a one-line speech bubble; C the gold cut-in only the first time, then card A;
 *  D the current cut-in with the old small preview card. Gestures: tap the card = keep (flies into the Bluena counter, +1, a 2 s もどす chip),
 *  swipe = dismiss without keeping, tap another friend = swap. With `f` the frame is frozen (for the sheet); without it the mock is live.
 */
export type CardVariant = 'A' | 'B' | 'C' | 'D';
export type CardFrame = 'pop' | 'settle' | 'keep' | 'dismiss' | 'undo';
export const CARD_FRAMES: CardFrame[] = ['pop', 'settle', 'keep', 'dismiss', 'undo'];

const D = 250;
const CX = 195;
const CY = 440;
const COUNTER = { x: 44, y: 32 };
const THUMBS = ['/planets/cast/ebi/art.webp', '/planets/cast/hatg/art.webp'];
const TITLES = ['ラーメンの おいしい おみせ', 'ひかりの階段'];
const NAMES = ['ミオ', 'ソラ'];
const FRIENDS = [{ x: 90, feet: 340 }, { x: 305, feet: 380 }];
const FONT = "'Zen Maru Gothic','Hiragino Maru Gothic ProN','Hiragino Kaku Gothic ProN',sans-serif";

function FaceChip({ x, y }: { x: number; y: number }) {
  return (
    <div style={{ position: 'absolute', left: x - 30, top: y - 30, width: 60, height: 60, borderRadius: '50%', overflow: 'hidden', border: '3px solid #fff6e6', background: '#e8c468', boxShadow: '0 2px 0 #b98a3a' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={BAND_FACE_TALK} alt="" style={{ position: 'absolute', maxWidth: 'none', width: 161, height: 330, left: 30 - 80, top: -63 }} />
    </div>
  );
}

export function CardStage({ v, f, once }: { v: CardVariant; f?: CardFrame; once?: boolean }) {
  const frozen = !!f;
  const [state, setState] = useState<CardFrame | 'idle'>(f ?? 'pop');
  const [who, setWho] = useState(0);
  const [count, setCount] = useState(3);
  const [seen, setSeen] = useState<Record<number, boolean>>({});
  const [run, setRun] = useState(0);
  const timers = useRef<number[]>([]);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const clear = () => timers.current.forEach(clearTimeout);
  const open = useCallback((i: number) => {
    clear();
    setWho(i);
    setRun((r) => r + 1);
    setState('pop');
    timers.current = [window.setTimeout(() => setState('settle'), 60)];
  }, []);
  useEffect(() => {
    if (frozen) return;
    open(0);
    return clear;
  }, [frozen, open]);
  useEffect(() => () => clear(), []);
  const first = !seen[who];
  // C: the gold cut-in plays only the first time this friend is opened
  const withBand = (v === 'D' && state === 'pop') || (v === 'C' && (frozen ? f === 'pop' : first && state === 'pop'));
  const keep = () => {
    if (state !== 'settle') return;
    setState('keep');
    setCount((c) => c + 1);
    setSeen((s) => ({ ...s, [who]: true }));
    clear();
    timers.current = [window.setTimeout(() => setState('undo'), 700), window.setTimeout(() => setState('idle'), 2700)];
  };
  const dismiss = () => {
    if (state !== 'settle') return;
    setState('dismiss');
    setSeen((s) => ({ ...s, [who]: true }));
    clear();
    timers.current = [window.setTimeout(() => setState('idle'), 600)];
  };
  const cardCount = frozen && (f === 'keep' || f === 'undo') ? 4 : count;
  // card transform per state: pop (small, between the friend and the centre), settle (full), keep (into the counter), dismiss (slips down, tilted)
  const fr = FRIENDS[who];
  const tf: Record<string, string> = {
    pop: `translate(${fr.x - CX}px, ${fr.feet - 90 - CY}px) scale(.3)`,
    settle: 'none',
    keep: `translate(${COUNTER.x - CX}px, ${COUNTER.y - CY}px) scale(.12)`,
    dismiss: 'translate(30px, 420px) rotate(14deg) scale(.9)',
  };
  const shown = v === 'D' ? state === 'pop' : state === 'pop' || state === 'settle' || state === 'keep' || state === 'dismiss';
  const op = state === 'pop' ? 0.85 : state === 'keep' ? 0.9 : state === 'dismiss' ? 0.25 : 1;
  const tr = frozen ? 'none' : 'transform .5s cubic-bezier(.2,1.1,.3,1), opacity .5s';
  const band = wideBandRect({ w: 390, h: 844 }, 60, CUTIN_D);
  const title = TITLES[who];
  const tones = tonesOf('gold');
  const bw = withBand;
  return (
    <MockMeadow friend={FRIENDS[0]}>
      <style>{THUMB_CSS + BAND_CSS}</style>
      {/* the second friend, tappable in the live mock (swap) */}
      <div style={{ position: 'absolute', left: FRIENDS[1].x - 32, top: FRIENDS[1].feet - 130, width: 64, height: 130, cursor: 'pointer' }} onClick={() => !frozen && open(1)} data-testid="mock-friend-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/talk/friend/stand.webp" alt="" style={{ height: 130, width: 63, opacity: 0.95 }} />
      </div>
      {/* the Bluena counter (top left) */}
      <div style={{ position: 'absolute', left: 12, top: 14, padding: '6px 12px', borderRadius: 18, background: '#fff', font: '700 12px sans-serif', color: '#4a3a2a', border: state === 'keep' ? '2px solid #e8c468' : '2px solid transparent' }} data-testid="mock-counter">あつめた {cardCount}</div>
      {bw && <CutinBand band={band} name={NAMES[who]} talk={false} out={false} seed={3} tones={tones} />}
      {shown && (
        <div
          style={{ position: 'absolute', inset: 0, transform: tf[state], transformOrigin: `${CX}px ${CY}px`, opacity: op, transition: tr, touchAction: 'none' }}
          onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY }; }}
          onPointerMove={(e) => { const d0 = drag.current; if (d0 && Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 40) { drag.current = null; dismiss(); } }}
          onPointerUp={() => { if (drag.current) keep(); drag.current = null; }}
          data-testid="mock-card"
        >
          <ThumbRing key={run} cx={CX} cy={bw ? band.y + CUTIN_D * 0.19 : CY} d={bw ? CUTIN_D : D} src={THUMBS[who]} />
          {!bw && <BrushDabs cx={CX} cy={CY} r={D / 2 + 12} n={36} seed={9 + who} />}
          {bw && <BrushDabs cx={CX} cy={band.y + CUTIN_D * 0.19} r={CUTIN_D / 2 + 9} n={30} seed={5} />}
          {!bw && v !== 'B' && <CutinTitle cx={CX} top={CY + D / 2 - 36} title={title} shown={99} out={false} seed={4} />}
          {bw && <CutinTitle cx={CX} top={band.y + CUTIN_D * 0.19 + CUTIN_D / 2 - 28} title={title} shown={99} out={false} seed={4} />}
          {!bw && v !== 'B' && <div style={{ position: 'absolute', left: CX - 42, top: CY - D / 2 - 6, width: 84, textAlign: 'center', padding: '3px 0', borderRadius: 12, background: '#fff6e6', color: '#4a3a2a', font: `800 13px ${FONT}`, border: '2px solid #d9a94b' }}>{NAMES[who]}</div>}
          {v === 'B' && !bw && (
            <>
              <FaceChip x={CX - D / 2 + 6} y={CY - D / 2 + 14} />
              <div style={{ position: 'absolute', left: CX - D / 2 + 42, top: CY - D / 2 - 34, maxWidth: 230, padding: '7px 12px', borderRadius: 16, background: '#fff6e6', color: '#3a2410', border: '2px solid #d9a94b', font: `800 15px ${FONT}`, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</div>
            </>
          )}
        </div>
      )}
      {/* D: after the cut-in the old small preview card sits at the top */}
      {v === 'D' && (state === 'settle' || state === 'keep' || state === 'dismiss') && (
        <div style={{ position: 'absolute', left: 12, right: 70, top: 78, background: '#fff6de', color: '#6b4a2e', borderRadius: 18, border: '2px solid #6b4a2e33', padding: 10, display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={THUMBS[0]} alt="" style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 12 }} />
          <div style={{ flex: 1 }}>もう一度タップでブルーナにしまう</div>
          <span style={{ background: '#f4a98a', color: '#fff', borderRadius: 999, padding: '6px 12px', fontWeight: 700 }}>しまう</span>
        </div>
      )}
      {state === 'dismiss' && <div style={{ position: 'absolute', left: 0, right: 0, top: 640, textAlign: 'center', color: '#fff', font: `800 13px ${FONT}`, textShadow: '0 1px 2px #0006' }}>スワイプでもどる (しまわない)</div>}
      {state === 'keep' && (
        <svg width={390} height={844} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} aria-hidden>
          <path d={`M${CX} ${CY} Q${CX - 120} ${CY - 200} ${COUNTER.x} ${COUNTER.y}`} fill="none" stroke="#fff6e6" strokeWidth="6" strokeLinecap="round" strokeDasharray="1 12" />
        </svg>
      )}
      {state === 'keep' && <BrushDabs cx={COUNTER.x + 20} cy={COUNTER.y} r={26} n={14} seed={2} />}
      {state === 'undo' && (
        <div style={{ position: 'absolute', left: 195 - 62, top: 560, width: 124, height: 44, borderRadius: 22, background: '#fff6de', border: '2px solid #6b4a2e44', boxShadow: '0 2px 0 #d9c49a', display: 'grid', placeItems: 'center', color: '#6b4a2e', font: `800 15px ${FONT}` }} data-testid="mock-undo" onClick={() => !frozen && (setCount((c) => c - 1), open(who))}>
          もどす
          <span style={{ position: 'absolute', left: 8, right: 8, bottom: 4, height: 3, borderRadius: 2, background: '#d9a94b', transformOrigin: 'left', animation: frozen ? 'none' : 'cm-undo 2s linear both' }} />
        </div>
      )}
      <style>{'@keyframes cm-undo{from{transform:scaleX(1)}to{transform:scaleX(0)}}'}</style>
      {once && null}
    </MockMeadow>
  );
}

export const CARD_NOTES: { id: CardVariant; name: string; pros: string; cons: string }[] = [
  { id: 'A', name: 'A 大きいカードだけ', pros: '一番シンプル・作品が主役・親指で届く・軽い', cons: '誰の作品かが名前チップだけで弱い・演出の気持ちよさは控えめ' },
  { id: 'B', name: 'B カード + 顔チップ + ふきだし', pros: 'カードのシンプルさのまま、友達の顔としゃべってる感じが残る・バストアップ不要で軽い', cons: 'ふきだしは1行(長いタイトルは...)・顔チップ用に4.3頭身の顔の切り出しが必要(今は共通の顔)' },
  { id: 'C', name: 'C はじめてだけカットイン→あとはカード', pros: '初回は派手で気持ちいい、2回目以降はテンポよく邪魔にならない', cons: '「見たことある」を覚えておく仕組みが必要・実装が一番多い' },
  { id: 'D', name: 'D 今のカットイン + 小さいカード(現状)', pros: '演出は一番リッチ', cons: '画面上部を大きく使う・カードが2段になって情報が重複・親指から遠い' },
];
