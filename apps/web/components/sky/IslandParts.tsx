'use client';

import { useEffect, useRef, useState } from 'react';
import { keepFriend, type MeadowState } from '@/lib/meadow/world';
import type { MeadowTapAnchor } from '@/components/meadow/MeadowCanvas';
import { CROWNS } from '@/components/meadow/MeadowCanvas';
import { CATEGORY_BY_ID } from '@/lib/trip3d/categoryTrees';
import { pickerSlots, type RingTree } from '@/lib/sky/ring';
import type { Post } from '@/lib/sky/posts';
import { ACCENT, FONT, INK, PAPER, PAPER2, capture, sheet, stop, token, BOTTOM, TOP } from './ui';

/** a little round tree badge (crown colour + trunk) */
function TreeDot({ crown, size = 34, sleep = false }: { crown: string; size?: number; sleep?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 34 34" aria-hidden>
      <rect x="15" y="20" width="4" height="10" rx="2" fill="#c98b55" />
      <circle cx="17" cy="15" r="11" fill={crown} stroke={`${INK}66`} strokeWidth="1.5" />
      <circle cx="12" cy="12" r="4" fill="#ffffff44" />
      {sleep && <path d="M21 9h4l-4 4h4" fill="none" stroke={INK} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

export type PanelTree = { word: string; island: string; crown: string; posts: Post[]; sleep: boolean; centre: boolean; followed: boolean; inRing: boolean };
/** the tree panel (tap a tree on an island): 推す / 持ち帰る / 閉じる */
export function TreePanel({ t, onFollow, onTake, onClose }: { t: PanelTree; onFollow: () => void; onTake: () => void; onClose: () => void }) {
  return (
    <div onPointerDown={stop} data-tree-panel style={{ ...sheet, position: 'absolute', left: 12, right: 12, bottom: BOTTOM, zIndex: 20, padding: '14px 14px 12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <TreeDot crown={t.crown} size={44} sleep={t.sleep} />
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 800, fontSize: 18 }}>{t.word}の木</div>
          <div style={{ fontSize: 12, opacity: 0.75 }}>{t.centre ? `${t.island}の島のまんなかの木` : `${t.island}の島`}</div>
        </div>
        <button onClick={onClose} aria-label="閉じる" style={{ ...token, width: 34, height: 34, padding: 0, fontSize: 16 }}>×</button>
      </div>
      <div style={{ marginTop: 10, background: '#fffaf0', borderRadius: 14, border: `2px solid ${INK}1a`, padding: '8px 10px' }}>
        {t.sleep ? (
          <div style={{ fontSize: 13, lineHeight: 1.5 }}>まだ投稿がないよ。この木はおやすみ中。<br /><span style={{ opacity: 0.7, fontSize: 12 }}>推しておくと、投稿が来たときに庭へ蝶がやってくるよ</span></div>
        ) : (
          <>
            <div style={{ fontSize: 12, opacity: 0.8 }}>集まっている蝶 <b style={{ fontSize: 16 }}>{t.posts.length}</b> 匹</div>
            <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
              {t.posts.slice(0, 4).map((p) => (
                <div key={p.id} style={{ flex: '0 0 auto', width: 64, textAlign: 'center' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.src} alt="" style={{ width: 60, height: 60, objectFit: 'cover', borderRadius: 12, border: `2px solid ${INK}22` }} />
                  <div style={{ fontSize: 10, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
        <button onClick={onFollow} style={{ ...token, flex: 1, fontSize: 15, padding: '12px 0', background: t.followed ? PAPER : '#f2b63c', color: t.followed ? INK : '#fff' }}>{t.followed ? '推してる' : '推す'}</button>
        <button onClick={onTake} style={{ ...token, flex: 1.3, fontSize: 15, padding: '12px 0', background: t.inRing ? PAPER2 : '#7fb85a', color: t.inRing ? INK : '#fff' }}>{t.inRing ? 'もう庭にあるよ' : '持ち帰る'}</button>
      </div>
    </div>
  );
}

const crownOf = (t: RingTree) => CROWNS[(CATEGORY_BY_ID.get(t.categoryId) ?? 0) % CROWNS.length];
export const ringWord = (t: RingTree, name: (id: string) => string) => t.word ?? name(t.categoryId);
/** the swap picker: the 8 slots of the home ring as a mini ring round My Tree; pick the one to replace (empty slots: dashed +) */
export function SwapPicker({ ring, incoming, name, onPick, onCancel }: { ring: RingTree[]; incoming: { word: string; crown: string }; name: (id: string) => string; onPick: (i: number) => void; onCancel: () => void }) {
  const slots = pickerSlots(ring);
  const R = 108, C = 140;
  return (
    <div onPointerDown={stop} data-swap-picker style={{ position: 'absolute', inset: 0, zIndex: 25, background: 'rgba(80,64,110,0.25)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', fontFamily: FONT }}>
      <div style={{ ...sheet, width: 'calc(100% - 24px)', marginBottom: BOTTOM, padding: '14px 12px 14px', position: 'relative' }}>
        <div style={{ textAlign: 'center', fontWeight: 800, fontSize: 18 }}>入れかえ</div>
        <div style={{ textAlign: 'center', fontSize: 13, marginTop: 2 }}>庭は8本でいっぱい。<b>{incoming.word}の木</b>と入れかえる木をえらんでね</div>
        <div style={{ position: 'relative', width: C * 2, height: C * 2, margin: '6px auto 0' }}>
          <div style={{ position: 'absolute', left: C - R - 26, top: C - R - 26, width: (R + 26) * 2, height: (R + 26) * 2, borderRadius: 999, background: '#d9eeb8', border: `2px solid ${INK}22` }} />
          <div style={{ position: 'absolute', left: C - 26, top: C - 30, width: 52, textAlign: 'center', fontSize: 10, fontWeight: 700 }}>
            <TreeDot crown="#74c75a" size={46} />
            マイツリー
          </div>
          {slots.map((t, i) => {
            const a = ((-90 + 22.5 + i * 45) * Math.PI) / 180;
            const x = C + Math.cos(a) * R, y = C + Math.sin(a) * R;
            return (
              <button key={i} data-slot={i} onClick={() => onPick(i)} style={{ position: 'absolute', left: x - 34, top: y - 30, width: 68, height: 62, background: t ? PAPER : 'transparent', border: t ? `2px solid ${INK}33` : `2px dashed ${INK}88`, borderRadius: 16, display: 'grid', placeItems: 'center', padding: 2, color: INK, fontFamily: FONT }}>
                {t ? (
                  <>
                    <TreeDot crown={crownOf(t)} size={30} />
                    <span style={{ fontSize: 11, fontWeight: 800, lineHeight: 1, whiteSpace: 'nowrap', maxWidth: 62, overflow: 'hidden', textOverflow: 'ellipsis' }}>{ringWord(t, name)}</span>
                  </>
                ) : (
                  <span style={{ fontSize: 26, fontWeight: 700, opacity: 0.7 }}>+</span>
                )}
              </button>
            );
          })}
        </div>
        <div style={{ textAlign: 'center', fontSize: 12, opacity: 0.75, marginTop: 4 }}>入れかえた木は島にもどるよ。投稿もブルーナも消えないよ</div>
        <div style={{ textAlign: 'center', marginTop: 10 }}>
          <button onClick={onCancel} style={{ background: 'transparent', border: 'none', color: INK, fontSize: 15, fontWeight: 700, padding: '8px 22px', textDecoration: 'underline', textUnderlineOffset: 4, fontFamily: FONT }}>やめる</button>
        </div>
      </div>
    </div>
  );
}

/** the 5 s 'もどす' (undo) chip with a shrinking bar */
export function UndoChip({ text, at, ms, onUndo }: { text: string; at: number; ms: number; onUndo: () => void }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 100);
    return () => window.clearInterval(id);
  }, []);
  const left = Math.max(0, 1 - (Date.now() - at) / ms);
  return (
    <div onPointerDown={stop} data-undo style={{ ...sheet, position: 'absolute', top: `calc(${TOP} + 60px)`, left: '50%', transform: 'translateX(-50%)', zIndex: 22, padding: '8px 8px 8px 14px', display: 'flex', alignItems: 'center', gap: 10, whiteSpace: 'nowrap', overflow: 'hidden' }}>
      <span style={{ fontSize: 13, fontWeight: 700 }}>{text}</span>
      <button onClick={onUndo} style={{ ...token, background: ACCENT, color: '#fff', fontSize: 13 }}>もどす</button>
      <div style={{ position: 'absolute', left: 0, bottom: 0, height: 3, width: `${left * 100}%`, background: ACCENT }} />
    </div>
  );
}

/**
 * The tap card on an island (pattern A, client 2026-12-18: big round thumbnail only; tap the card = keep in Bluena, swipe = dismiss).
 * A minimal stand-in with the same props as the cut-in worker's MeadowTapCard ({st, hidden, onPending}) and the same events
 * ('meadow:friendTap' from the canvas, 'meadow:keepRequest' for a second tap on the friend), plus `postOf` so the island shows the
 * butterfly's real post. Swap for MeadowTapCard once it is on the branch.
 */
export function IslandTapCard({ st, hidden = false, onPending, postOf }: { st: MeadowState; hidden?: boolean; onPending?: (n: number) => void; postOf: (friendId: number) => Post | null }) {
  const [card, setCard] = useState<{ id: number; post: Post; t: number } | null>(null);
  const [gone, setGone] = useState<'keep' | 'swipe' | null>(null);
  const drag = useRef<{ x: number; y: number; dx: number } | null>(null);
  const [dx, setDx] = useState(0);
  const cb = useRef(onPending);
  cb.current = onPending;
  const keep = (id: number) => {
    if (!keepFriend(st, id)) return;
    setGone('keep');
    cb.current?.(0);
    window.setTimeout(() => (setCard(null), setGone(null)), 420);
  };
  const dismiss = () => {
    st.preview = null;
    st.dash = null;
    setGone('swipe');
    window.setTimeout(() => (setCard(null), setGone(null), setDx(0)), 320);
  };
  useEffect(() => {
    const h = (e: Event) => {
      const a = (e as CustomEvent<MeadowTapAnchor>).detail;
      if (a?.phase === 'end') return setCard((c) => (c && c.id === a.friendId && !st.friends.find((f) => f.id === a.friendId)?.taken ? null : c));
      if (!a || a.phase !== 'start') return;
      const p = postOf(a.friendId);
      if (p) (setGone(null), setDx(0), setCard({ id: a.friendId, post: p, t: Date.now() }));
    };
    const k = (e: Event) => {
      const id = (e as CustomEvent<{ id: number }>).detail?.id;
      if (id != null) keep(id);
    };
    window.addEventListener('meadow:friendTap', h);
    window.addEventListener('meadow:keepRequest', k);
    return () => (window.removeEventListener('meadow:friendTap', h), window.removeEventListener('meadow:keepRequest', k));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st]);
  if (!card || hidden) return null;
  const D = Math.min(250, window.innerWidth * 0.64);
  const tr = gone === 'keep' ? 'translate(-140px, -420px) scale(0.12)' : gone === 'swipe' ? `translateX(${dx >= 0 ? 480 : -480}px) rotate(${dx >= 0 ? 18 : -18}deg)` : `translateX(${dx}px) rotate(${dx * 0.04}deg)`;
  return (
    <div
      data-tap-card
      onPointerDown={(e) => (e.stopPropagation(), (drag.current = { x: e.clientX, y: e.clientY, dx: 0 }), capture(e))}
      onPointerMove={(e) => { const d = drag.current; if (d) (d.dx = e.clientX - d.x), setDx(d.dx); }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        if (!d) return;
        if (Math.abs(d.dx) > 60 || Math.abs(e.clientY - d.y) > 80) dismiss();
        else if (Math.abs(d.dx) < 10) keep(card.id);
        else setDx(0);
      }}
      style={{ position: 'absolute', left: '50%', top: '30%', width: D, marginLeft: -D / 2, zIndex: 15, textAlign: 'center', transform: tr, transition: drag.current ? 'none' : 'transform 0.35s cubic-bezier(.3,.7,.3,1), opacity 0.35s', opacity: gone ? 0 : 1, touchAction: 'none', fontFamily: FONT }}
    >
      <div style={{ width: D, height: D, borderRadius: '50%', overflow: 'hidden', border: `6px solid ${PAPER}`, boxShadow: `0 0 0 3px ${INK}33, 0 6px 0 #d9c49a`, background: PAPER2 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={card.post.src} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }} />
      </div>
      <div style={{ ...sheet, display: 'inline-block', marginTop: -18, position: 'relative', padding: '6px 14px', maxWidth: D + 40 }}>
        <div style={{ fontSize: 14, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{card.post.title}</div>
        <div style={{ fontSize: 11, opacity: 0.75 }}>{card.post.name}・タップでしまう／スワイプでとじる</div>
      </div>
    </div>
  );
}
