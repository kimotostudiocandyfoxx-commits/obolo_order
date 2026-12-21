'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { renderPlan } from '@/lib/moonchat/adapter';
import { parseSky, skyBackground } from '@/lib/moonchat/sky';
import { FONT, TYPE_CSS, TypeLine } from '@/components/moonchat/TypeLine';
import { overLine } from '@/lib/bluena/bag';
import { GB, mockCollection, usageOf } from '@/lib/moon3d/collectionModel';
import { BluenaIcon } from '@/components/moonchat/BluenaButton';
import { VoiceSheet } from '@/components/moonchat/VoiceSheet';
import { BabbleDebug } from '@/components/moonchat/BabbleDebug';
import { browserBabbleVoice, installBabbleUnlock, readBabbleOn, saveBabbleOn, type BabbleVoice } from '@/lib/moonchat/babbleWire';
import { BATI_VOICE_ID, browserVoiceQueue, cleanForSpeech, readTune, readVoiceOn, saveTune, saveVoiceOn, type VoiceOverrides, type VoiceQueue } from '@/lib/moonchat/voice';
import { BigBubble } from '@/components/moonchat/BigBubble';
import { ThreadDrawer, ThreadRail } from '@/components/moonchat/ThreadRail';
import { groupByDay, mockThreads, railReducer, type RailState, type Thread, type ThreadItem } from '@/lib/bati/threads';
import { BATI_CHAT_SHADOW } from '@/lib/moon3d/chatFlow';
import { BrushPlate } from '@/components/moonchat/BrushPlate';
import { shelfHash } from '@/lib/bluena/shelfStyle';
import { alignTransform, measureOpaque } from '@/lib/bati/handover';
import { Composer } from '@/components/moonchat/Composer';
import { useAttach } from '@/components/moonchat/AttachTray';
import { revokeItem } from '@/lib/moonchat/attachBrowser';
import { toCards, type AttachItem } from '@/lib/moonchat/attach';
import { useSwipeLeave } from '@/components/moon3d/useSwipeLeave';
import { parseMicStyle } from '@/lib/moonchat/micMode';
import { NOTE_UNAVAILABLE, micGate, noteForFault, pickMic, takeOutcome } from '@/lib/bati/micSel';
import { Dictation, MAX_RESTARTS_IOS, speechStats, currentMicEnv, fakeRecognizer, recognizerCtor, type RecognizerCtor } from '@/lib/moonchat/speech';
import { BluenaSheet } from '@/components/moonchat/BluenaSheet';
import { CardPreview, Round, WorkCardView, cardTitle, useCardPreview } from '@/components/moonchat/WorkCardView';
import type { CardItem } from '@/lib/moonchat/workCard';
import {
  BATI_LOOK, CARD_REPLY, OPENING_LINE, LAYOUTS, LAYOUT_JA, SCRIPT, TOP_H, blobPath, cannedReply, cloudPath, composerHeight, spokenText, figureHeight, keyboardReserve, parseLayout, tailPath, textBase, fitGeometry, insideBase, INSIDE_LINE_HEIGHT, INSIDE_FONT, INSIDE_LETTER_SPACING, parseFit,
  type TalkLayout,
} from '@/lib/bati/talkLab';

const CREAM = '#fff6de';
const NIGHT = '#1d1633';
const UNDO_MS = 3000;
const REVEAL_SCALE = 0.55;
/** Bati starts answering this soon after your line (first words well under 1 s); 'なおす' still pulls the line AND her answer back */
const REPLY_MS = 350;
const BUBBLE = '#26306b';
const CLOUD = '#2f3b86';

type Item =
  | { id: number; kind: 'bati'; text: string; instant?: boolean }
  | { id: number; kind: 'me'; text: string; instant?: boolean; undo?: boolean; live?: boolean }
  | { id: number; kind: 'price'; mana: number; what: string; state: 'ask' | 'pressed' | 'ok' | 'no'; instant?: boolean }
  | { id: number; kind: 'result'; title: string; pic?: string; instant?: boolean; /** the version this result is in its creation thread (V1, V2...; one Bluena bundle per thread) */ ver?: number }
  | { id: number; kind: 'cards'; cards: CardItem[]; instant?: boolean };

const SAMPLE_CARDS: CardItem[] = [
  { id: 'a2', title: 'ゆめの海', kind: 'art', imageUrl: '/art/cover-ocean.jpg' },
  { id: 's0', title: 'ひかりのうた', kind: 'song', imageUrl: '/planets/cast/bossg/jacket-2.webp' },
  { id: 'a5', title: 'ひなた', kind: 'art', imageUrl: '/art/cover-dawn.jpg' },
];
const FINISHED: Item[] = [
  { id: 1, kind: 'bati', text: OPENING_LINE, instant: true },
  { id: 2, kind: 'me', text: 'ねこの えを つくって', instant: true },
  { id: 3, kind: 'bati', text: 'いいね。つきあかりの ねこを かくよ。', instant: true },
  { id: 4, kind: 'price', mana: 20, what: 'ねこの え', state: 'ok', instant: true },
  { id: 5, kind: 'bati', text: 'つくるね。まってて。', instant: true },
  { id: 6, kind: 'result', title: 'つきよのねこ', instant: true },
];

/** a flat painted thumbnail for the sample result (a moonlit cat): no picture file needed */
function CatPic({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ borderRadius: '50%', border: `3px solid ${CREAM}`, boxShadow: `0 0 0 2px ${NIGHT}`, boxSizing: 'border-box', flex: 'none' }} data-result-pic>
      <rect width="100" height="100" fill="#1f2a66" /><circle cx="68" cy="30" r="15" fill="#ffe9a8" /><circle cx="74" cy="26" r="13" fill="#1f2a66" />
      <path d="M0 78c20-8 40-4 100-10V100H0Z" fill="#141b47" />
      <path d="M28 80V58c0-8 5-13 12-13 3-6 3-10 2-14l6 6c4-1 8-1 12 0l6-6c-1 4-1 8 2 14 7 0 12 5 12 13v22Z" fill="#0d1030" transform="translate(-4 0) scale(.94 .94) translate(4 5)" />
      <circle cx="42" cy="55" r="2.4" fill="#ffd67a" /><circle cx="58" cy="55" r="2.4" fill="#ffd67a" />
    </svg>
  );
}

function useBox<T extends HTMLElement>(): [React.RefObject<T | null>, { w: number; h: number }] {
  const ref = useRef<T | null>(null);
  const [s, setS] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setS({ w: el.offsetWidth, h: el.offsetHeight }));
    ro.observe(el);
    setS({ w: el.offsetWidth, h: el.offsetHeight });
    return () => ro.disconnect();
  }, []);
  return [ref, s];
}

const Shape = BigBubble;

function Line({ text, base, tone = 'them', instant, calm, dim }: { text: string; base: number; tone?: 'them' | 'me'; instant?: boolean; calm?: boolean; dim?: boolean }) {
  // fast reveal (owner 12/21: crisp, no waiting): the voice pace is shortened to REVEAL_SCALE
  const plan = useMemo(() => { const p = renderPlan({ text, speaker: { id: tone === 'me' ? 'me' : 'bati' } }); return { ...p, seconds: p.seconds * REVEAL_SCALE }; }, [text, tone]);
  return <div style={{ opacity: dim ? 0.62 : 1, textWrap: 'balance', lineBreak: 'strict' }}><TypeLine plan={plan} base={base} tone={tone} instant={instant} calm={calm || tone === 'me'} /></div>;
}

function PriceCard({ it, base, onDecide }: { it: Extract<Item, { kind: 'price' }>; base: number; onDecide: (id: number, ok: boolean) => void }) {
  const b = Math.max(15, base * 0.56);
  return (
    <div data-price-card data-state={it.state} style={{ display: 'grid', gap: 10, justifyItems: 'start', fontFamily: FONT, color: CREAM }}>
      <div style={{ fontSize: base * 0.95, WebkitTextStroke: `${base * 0.2}px ${NIGHT}`, paintOrder: 'stroke fill' }}>{it.mana}マナ いい？</div>
      <div style={{ fontSize: b, WebkitTextStroke: `${Math.max(3, b * 0.14)}px ${NIGHT}`, paintOrder: 'stroke fill', }}>{it.what}</div>
      {it.state === 'ask' || it.state === 'pressed' ? (
        <div style={{ display: 'flex', gap: 10 }}>
          <button data-make onClick={() => onDecide(it.id, true)} style={{ minHeight: 52, minWidth: 116, borderRadius: 999, border: `2px solid ${NIGHT}`, background: it.state === 'pressed' ? '#ffd67a' : CREAM, color: NIGHT, fontFamily: FONT, fontSize: b + 2, cursor: 'pointer', transform: it.state === 'pressed' ? 'scale(.94)' : undefined, transition: 'transform 120ms' }}>さくせい</button>
          <button data-no onClick={() => onDecide(it.id, false)} style={{ minHeight: 52, minWidth: 96, borderRadius: 999, border: `2px solid ${CREAM}`, background: 'transparent', color: CREAM, fontFamily: FONT, fontSize: b + 2, cursor: 'pointer' }}>やめる</button>
        </div>
      ) : <div style={{ fontSize: b, WebkitTextStroke: `${Math.max(3, b * 0.14)}px ${NIGHT}`, paintOrder: 'stroke fill', }}>{it.state === 'ok' ? 'さくせい する' : 'やめた'}</div>}
    </div>
  );
}
/** the lab's re-make hook (set by BatiTalk each render): the latest version number and the canned 'もういっかい つくる' */
const RK = { ver: 1, start: 1, remake: () => {}, blocked: '' };
function ResultCard({ it, base, onOpen }: { it: Extract<Item, { kind: 'result' }>; base: number; onOpen: (c: CardItem) => void }) {
  const s = Math.round(Math.max(72, base * 3.2));
  return (
    <button data-result-card onClick={() => onOpen({ id: 'r', title: it.title, kind: 'art', imageUrl: it.pic })} style={{ display: 'flex', alignItems: 'center', gap: 14, border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontFamily: FONT, color: CREAM, textAlign: 'left' }}>
      <span style={{ position: 'relative', display: 'block', flex: 'none' }}>
        {it.pic ? <Round item={{ id: 'r', title: it.title, kind: 'art', imageUrl: it.pic }} size={s} mark={false} /> : <CatPic size={s} />}
        <span data-result-ver={it.ver ?? RK.start} style={{ position: 'absolute', left: -4, bottom: -2, minWidth: 34, height: 24, padding: '0 8px', boxSizing: 'border-box', borderRadius: 10, background: CREAM, color: '#5a4a7a', border: '2px solid #78624699', fontFamily: FONT, fontWeight: 800, fontSize: 14, display: 'grid', placeItems: 'center', transform: 'rotate(-4deg)' }}>V{it.ver ?? RK.start}</span>
      </span>
      <span style={{ display: 'grid', gap: 2 }}><b style={{ fontSize: Math.max(18, base * 0.8), WebkitTextStroke: `${base * 0.16}px ${NIGHT}`, paintOrder: 'stroke fill' }}>できたよ！</b><span style={{ fontSize: Math.max(13, base * 0.55), WebkitTextStroke: `${Math.max(3, base * 0.14)}px ${NIGHT}`, paintOrder: 'stroke fill', }}>{it.title}</span>{(it.ver ?? RK.start) === RK.ver && RK.blocked && <span data-blocked style={{ marginTop: 6, maxWidth: 260, fontSize: 13, lineHeight: 1.5, color: '#ffd67a', WebkitTextStroke: `3px ${NIGHT}`, paintOrder: 'stroke fill' }}>{RK.blocked}</span>}{(it.ver ?? RK.start) === RK.ver && !RK.blocked && <span role="button" data-remake onClick={(e) => { e.stopPropagation(); RK.remake(); }} style={{ marginTop: 6, justifySelf: 'start', minHeight: 44, padding: '0 16px', borderRadius: 999, border: `2px solid ${CREAM}`, background: '#1d1633ee', color: CREAM, fontFamily: FONT, fontSize: 15, display: 'inline-flex', alignItems: 'center', cursor: 'pointer', whiteSpace: 'nowrap' }}>もういっかい つくる</span>}</span>
    </button>
  );
}

/** compact one-line form of an item for the faded history above the bubble */
function Undo({ onClick }: { onClick: () => void }) {
  return <BrushPlate as="button" data-undo onClick={onClick} seed={shelfHash('undo')} fill="#1d1633" line={CREAM} style={{ flex: 'none', minHeight: 44, padding: '0 16px', border: 'none', background: 'none', color: CREAM, fontFamily: FONT, fontSize: 14, cursor: 'pointer' }}>なおす</BrushPlate>;
}

function Mini({ it, base, preview, onRetract }: { it: Item; base: number; preview: (c: CardItem) => void; onRetract: (id: number) => void }) {
  if (it.kind === 'me') return <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 8 }}>{it.undo && <Undo onClick={() => onRetract(it.id)} />}{it.text ? <Line text={it.text} base={base} tone="me" instant /> : <span data-live style={{ fontSize: base, color: CREAM, fontFamily: FONT, WebkitTextStroke: `3px ${NIGHT}`, paintOrder: 'stroke fill' }}>きいているよ…</span>}</div>;
  if (it.kind === 'bati') return <Line text={it.text} base={base} instant dim />;
  if (it.kind === 'price') return <div style={{ fontSize: base * 0.8, opacity: 0.8, color: CREAM, fontFamily: FONT, WebkitTextStroke: `3px ${NIGHT}`, paintOrder: 'stroke fill' }}>{it.mana}マナ・{it.state === 'ok' ? 'さくせい' : it.state === 'no' ? 'やめた' : 'いい？'}</div>;
  if (it.kind === 'result') return <div style={{ display: 'flex', alignItems: 'center', gap: 8, opacity: 0.8, color: CREAM, fontFamily: FONT, fontSize: base * 0.8 }}><CatPic size={base * 1.6} />{it.title}</div>;
  return <div style={{ textAlign: 'right', opacity: 0.9 }}><WorkCardView items={it.cards} side="me" base={base * 0.7} onOpen={preview} /></div>;
}

function History({ items, base, preview, onRetract, style }: { items: Item[]; base: number; preview: (c: CardItem) => void; onRetract: (id: number) => void; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = ref.current; if (el) el.scrollTop = el.scrollHeight; }, [items.length]);
  return (
    <div ref={ref} data-history style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4, padding: '14px 18px 6px', maskImage: 'linear-gradient(transparent 0, #000 28px)', WebkitMaskImage: 'linear-gradient(transparent 0, #000 28px)', scrollbarWidth: 'none', overscrollBehavior: 'contain', ...style }}>
      <div style={{ flex: 1 }} />
      {items.map((it) => <div key={it.id} style={{ flex: 'none' }}><Mini it={it} base={base * (it.kind === 'me' ? 0.8 : 0.62)} preview={preview} onRetract={onRetract} /></div>)}
    </div>
  );
}

/** layout 5: the messages INSIDE the one big bubble, each in a small hand-painted bubble (Bati's left, yours right); the newest stays in view */
function Inside({ items, base, onDecide, preview, onRetract, wipe }: { items: Item[]; base: number; onDecide: (id: number, ok: boolean) => void; preview: (c: CardItem) => void; onRetract: (id: number) => void; wipe: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = ref.current; if (el) el.scrollTop = el.scrollHeight; }, [items.length, items[items.length - 1]]);
  const small = (mine: boolean): CSSProperties => ({ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '94%', padding: `${base * 0.4}px ${base * 0.6}px`, boxSizing: 'border-box' });
  return (
    <div style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex' }}>
      <div ref={ref} data-inside-list key={wipe} style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: base * 0.4, padding: '6px 4px', scrollbarWidth: 'none', overscrollBehavior: 'contain', animation: wipe ? 'bt-swap .45s ease-out both' : undefined }}>
        <div style={{ flex: 1 }} />
        {items.map((it) => {
          const mine = it.kind === 'me' || it.kind === 'cards';
          return (
            <BrushPlate key={it.id} data-row={it.kind} seed={shelfHash(`m${it.id}`)} fill={it.kind === 'cards' ? 'transparent' : mine ? '#4a4796' : '#36408f'} line={it.kind === 'cards' ? 'transparent' : mine ? '#a9a6e6' : '#8f95d0'} style={it.kind === 'cards' ? { alignSelf: 'flex-end', maxWidth: '92%' } : small(mine)}>
              {it.kind === 'me' ? <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{it.undo && <Undo onClick={() => onRetract(it.id)} />}{it.text ? <Line text={it.text} base={base * 0.94} tone="me" instant /> : <span data-live style={{ fontSize: base * 0.8, color: CREAM, WebkitTextStroke: `3px ${NIGHT}`, paintOrder: 'stroke fill' }}>きいているよ…</span>}</div>
                : it.kind === 'bati' ? <Line text={it.text} base={base} instant={it.instant} />
                : it.kind === 'price' ? <PriceCard it={it} base={base} onDecide={onDecide} />
                : it.kind === 'result' ? <ResultCard it={it} base={base} onOpen={preview} />
                : <WorkCardView items={it.cards} side="me" base={base * 0.75} onOpen={preview} />}
            </BrushPlate>
          );
        })}
      </div>
      {wipe > 0 && <div key={`w${wipe}`} data-wipe style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: '45%', pointerEvents: 'none', background: `linear-gradient(90deg, transparent, ${CREAM} 22%, ${CREAM} 78%, transparent)`, opacity: 0.85, animation: 'bt-wipe .42s ease-in-out both', maskImage: 'linear-gradient(transparent, #000 8%, #000 92%, transparent)', WebkitMaskImage: 'linear-gradient(transparent, #000 8%, #000 92%, transparent)' }} />}
    </div>
  );
}

function Timeline({ items, base, onDecide, preview, onRetract, landscape, innerH }: { items: Item[]; base: number; onDecide: (id: number, ok: boolean) => void; preview: (c: CardItem) => void; onRetract: (id: number) => void; landscape: boolean; innerH: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = ref.current; if (el) el.scrollTop = el.scrollHeight; }, [items.length, innerH]);
  return (
    <div ref={ref} data-timeline style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '16px 20px 10px', display: 'flex', flexDirection: 'column', gap: base * 0.55, maskImage: 'linear-gradient(transparent 0, #000 36px)', WebkitMaskImage: 'linear-gradient(transparent 0, #000 36px)', scrollbarWidth: 'none', overscrollBehavior: 'contain' }}>
      <div style={{ flex: 1 }} />
      {items.map((it) => {
        const mine = it.kind === 'me' || it.kind === 'cards';
        return (
          <div key={it.id} data-row={it.kind} style={{ flex: 'none', alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: landscape ? '62%' : '88%' }}>
            {it.kind === 'me' ? <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 8 }}>{it.undo && <Undo onClick={() => onRetract(it.id)} />}{it.text ? <Line text={it.text} base={base * 0.88} tone="me" instant /> : <span data-live style={{ fontSize: base * 0.8, color: CREAM, WebkitTextStroke: `3px ${NIGHT}`, paintOrder: 'stroke fill' }}>きいているよ…</span>}</div>
              : it.kind === 'bati' ? <Line text={it.text} base={base} instant={it.instant} />
              : it.kind === 'price' ? <PriceCard it={it} base={base} onDecide={onDecide} />
              : it.kind === 'result' ? <ResultCard it={it} base={base} onOpen={preview} />
              : <WorkCardView items={it.cards} side="me" base={base * 0.75} onOpen={preview} />}
          </div>
        );
      })}
    </div>
  );
}

/**
 * OVERLAY MODE (owner 12/21): the Moon plaza mounts this very chat (layout 5) over the 3D scene when Bati is tapped: transparent over the sky like the friend chat, a back button, the
 * conversation starts with Bati's greeting. `align` = where the 3D Bati is on screen (centre x, head top y, boots y, px): the flat Bati starts exactly there (one frame swap) and glides into its place
 * in the big bubble.
 */
export type BatiOverlay = { onBack: () => void; align?: { cx: number; top: number; bottom: number }; /** the host is fading the chat out (leaving) */ leaving?: boolean };

export default function BatiTalk({ overlay }: { overlay?: BatiOverlay } = {}) {
  const sp = useSearchParams();
  const q = useMemo(() => { if (!overlay) return sp; const u = new URLSearchParams(sp.toString()); u.set('layout', '5'); u.set('play', '0'); u.set('chrome', '0'); return u; }, [sp, overlay]);
  const layout = parseLayout(q.get('layout'));
  const rootRef = useRef<HTMLDivElement>(null);
  /** overlay: a vertical swipe anywhere except the message list / thread rail / buttons / inputs goes back to the plaza; off while a take, a sheet, the keyboard, the drawer or a preview is up */
  const swipeOff = useRef(true);
  useSwipeLeave(rootRef, { enabled: () => !swipeOff.current, onLeave: () => overlay?.onBack(), reduced: () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches });
  const autoplay = q.get('play') !== '0';
  const kbFake = Number(q.get('kb') ?? 0) || 0;
  const show = q.get('show');
  const chrome = q.get('chrome') !== '0';

  // ---- the viewport (visualViewport: the on-screen keyboard)
  const [vp, setVp] = useState({ w: 1180, h: 820, top: 0, ih: 820 });
  const [focused, setFocused] = useState(false);
  const [fakeKb, setFakeKb] = useState(kbFake);
  useEffect(() => {
    const on = () => {
      const vv = window.visualViewport;
      setVp({ w: Math.round(vv?.width ?? window.innerWidth), h: Math.round(vv?.height ?? window.innerHeight), top: Math.round(vv?.offsetTop ?? 0), ih: window.innerHeight });
    };
    on();
    window.visualViewport?.addEventListener('resize', on);
    window.visualViewport?.addEventListener('scroll', on);
    window.addEventListener('resize', on);
    return () => { window.visualViewport?.removeEventListener('resize', on); window.visualViewport?.removeEventListener('scroll', on); window.removeEventListener('resize', on); };
  }, []);
  const reserve = keyboardReserve({ innerH: vp.ih, vv: { height: vp.h, offsetTop: vp.top }, focused, fake: fakeKb });
  const [typing, setTyping] = useState(kbFake > 0);
  const kb = typing || reserve > 0 || focused;
  const innerH = vp.h - reserve; // everything lives in this (the keyboard's part stays empty)
  const W = vp.w;

  // ---- Bati's voice: free on-device speech (lib/moonchat/voice.ts, the 'bati' preset: high and cute); ON by default with ?voice=1, else the toggle.
  // Only her chat sentences are spoken (never your lines, price / result cards, numbers). The pitch effect can be weak on some iOS voices.
  const vq = useRef<VoiceQueue | null>(null);
  const [voiceOn, setVoiceOn] = useState(false);
  const [voiceSheet, setVoiceSheet] = useState(false);
  const [tune, setTune] = useState<VoiceOverrides>({});
  useEffect(() => {
    const queue = browserVoiceQueue({ enabled: false });
    vq.current = queue;
    const on = readVoiceOn(q.get('voice'));
    const t = readTune();
    setTune(t); queue?.setOverrides(t);
    setVoiceOn(on); queue?.setEnabled(on);
    // Bati's babble (a cute syllable sound per character while her words appear; free, on device): ON by default, low volume; never with the real read-aloud
    const bon = readBabbleOn();
    setBabbleOn(bon);
    const bv = browserBabbleVoice({ enabled: bon, readAloud: on });
    bb.current = bv;
    const off = installBabbleUnlock();
    return () => { queue?.cancel(); vq.current = null; bv.dispose(); bb.current = null; off(); };
  }, [q]);
  const bb = useRef<BabbleVoice | null>(null);
  const [babbleOn, setBabbleOn] = useState(true);
  const toggleVoice = () => { const on = !voiceOn; setVoiceOn(on); saveVoiceOn(on); vq.current?.unlock(); vq.current?.setEnabled(on); bb.current?.setReadAloud(on); };
  const toggleBabble = () => { const on = !babbleOn; setBabbleOn(on); saveBabbleOn(on); bb.current?.setEnabled(on); if (on) bb.current?.unlock(); };
  // babble for Bati's chat sentences only (never price / result cards or numbers): as long as the line takes to appear (the same pace as <Line>)
  const babbleFor = useCallback((text: string) => { const t = spokenText({ kind: 'bati', text } as Item, cleanForSpeech); if (t) bb.current?.say(BATI_VOICE_ID, t, renderPlan({ text, speaker: { id: 'bati' } }).seconds * REVEAL_SCALE); }, []);
  const onTune = (t: VoiceOverrides) => { setTune(t); saveTune(t); vq.current?.setOverrides(t); };

  // ---- the conversation
  const [items, setItems] = useState<Item[]>(() => (autoplay ? [] : overlay ? [{ id: 1, kind: 'bati', text: OPENING_LINE }] : show === 'sent' ? [...FINISHED, { id: 7, kind: 'cards', cards: SAMPLE_CARDS, instant: true }, { id: 8, kind: 'bati', text: CARD_REPLY, instant: true }] : FINISHED));
  const [speaking, setSpeaking] = useState(false);
  const [run, setRun] = useState(0);
  const nextId = useRef(100);
  const timers = useRef<number[]>([]);
  const scripted = useRef(false);
  const replies = useRef(0);
  const later = useCallback((f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)); }, []);
  const speakFor = useCallback((text: string) => { setSpeaking(true); later(() => setSpeaking(false), Math.min(3200, 600 + text.length * 120)); }, [later]);
  type NewItem = Item extends infer T ? (T extends { id: number } ? Omit<T, 'id'> : never) : never;
  const add = useCallback((it: NewItem): number => { const id = nextId.current++; setItems((l) => [...l, { ...it, id } as Item]); if (it.kind === 'bati') { speakFor(it.text); const t = spokenText(it, cleanForSpeech); if (t) vq.current?.say(BATI_VOICE_ID, t); babbleFor(it.text); } return id; }, [speakFor, babbleFor]);
  const decide = useCallback((id: number, ok: boolean, fromScript = false) => {
    setItems((l) => l.map((x) => (x.id === id && x.kind === 'price' ? { ...x, state: ok ? 'ok' : 'no' } : x)));
    if (fromScript) return;
    if (ok) { later(() => add({ kind: 'bati', text: 'つくるね。まってて。' }), 300); later(() => add({ kind: 'result', title: 'つきよのねこ' }), 1700); }
    else later(() => add({ kind: 'bati', text: 'わかった。またね。' }), 300);
  }, [add, later]);

  useEffect(() => {
    timers.current.forEach((t) => clearTimeout(t));
    timers.current = [];
    vq.current?.cancel(); bb.current?.cancel();
    if (!autoplay) return;
    setItems([]);
    scripted.current = true;
    let priceId = -1;
    for (const s of SCRIPT) {
      later(() => {
        if (s.kind === 'bati') add({ kind: 'bati', text: s.text });
        else if (s.kind === 'me') add({ kind: 'me', text: s.text, instant: true });
        else if (s.kind === 'price') { priceId = add({ kind: 'price', mana: s.mana, what: s.what, state: 'ask' }); }
        else if (s.kind === 'ok') { setItems((l) => l.map((x) => (x.id === priceId && x.kind === 'price' ? { ...x, state: 'pressed' } : x))); later(() => decide(priceId, true, true), 260); }
        else add({ kind: 'result', title: s.title });
      }, s.at * 1000);
    }
    later(() => { scripted.current = false; }, 8000);
    return () => { timers.current.forEach((t) => clearTimeout(t)); timers.current = []; };
  }, [autoplay, run, add, decide, later]);

  const replyTimer = useRef<Map<number, number>>(new Map());
  const replyOf = useRef<Map<number, number>>(new Map());
  /** your line (typed or spoken); for 3 s it can be pulled back ('なおす'); Bati answers after that, as in the friend chat */
  const sendMe = (text: string) => {
    if (!text.trim()) return;
    const id = nextId.current++;
    setItems((l) => [...l, { id, kind: 'me', text, instant: true, undo: true }]);
    later(() => setItems((l) => l.map((x) => (x.id === id && x.kind === 'me' ? { ...x, undo: false } : x))), UNDO_MS);
    const rt = window.setTimeout(() => { replyTimer.current.delete(id); replyOf.current.set(id, add({ kind: 'bati', text: cannedReply(replies.current++) })); }, REPLY_MS);
    replyTimer.current.set(id, rt);
    timers.current.push(rt);
  };
  // the opening line (「やっほ♪なにしたい？」) babbles too, when the chat opens from the plaza (the tap that opened it already unlocked the audio).
  // This effect must stay AFTER the effect above that cancels the voices on a (re)start, or that one would cancel this line the moment it starts.
  useEffect(() => { if (overlay && !autoplay) babbleFor(OPENING_LINE); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const retract = (id: number) => {
    vq.current?.cancel(); bb.current?.cancel();
    const rt = replyTimer.current.get(id);
    if (rt) { clearTimeout(rt); replyTimer.current.delete(id); }
    setItems((l) => { const it = l.find((x) => x.id === id); if (it && it.kind === 'me') { setText(it.text); setTyping(true); } const ans = replyOf.current.get(id); replyOf.current.delete(id); return l.filter((x) => x.id !== id && x.id !== ans); });
  };
  // pictures / videos from the phone: the tray works, but 'おくる' is closed while ALLOW_PHOTO_INPUT_TO_BATI is false (legal item pending)
  const sentMedia = useRef<AttachItem[]>([]);
  useEffect(() => () => { sentMedia.current.forEach(revokeItem); }, []);
  const attach = useAttach(true, (its) => { sentMedia.current.push(...its); add({ kind: 'cards', cards: toCards(its), instant: true }); later(() => add({ kind: 'bati', text: CARD_REPLY }), REPLY_MS); });
  const sendCards = (cards: CardItem[]) => {
    add({ kind: 'cards', cards, instant: true });
    setSheet(false);
    later(() => add({ kind: 'bati', text: CARD_REPLY }), REPLY_MS);
  };

  // ---- the conversation list (layout 5): a slim rail / strip of round thumbnails, a wider drawer; switching swaps the bubble's content with a brush wipe
  const [now0] = useState(() => Date.now());
  const [rail, dispatch] = useReducer(railReducer, undefined, (): RailState => ({ current: 't0', drawer: show === 'drawer', wipe: 0, threads: [{ id: 't0', title: 'つきよのねこ', at: now0, thumb: null, unread: false, items: [] }, ...mockThreads(now0)] }));
  const store = useRef<Record<string, Item[]>>({});
  const groups = useMemo(() => groupByDay(rail.threads, now0), [rail.threads, now0]);
  const toItems = (th: Thread): Item[] => th.items.map((x: ThreadItem): Item => {
    const id = nextId.current++;
    return x.kind === 'result' ? { id, kind: 'result', title: x.title, pic: x.pic, instant: true } : x.kind === 'cards' ? { id, kind: 'cards', cards: x.cards, instant: true } : { id, kind: x.kind, text: x.text, instant: true };
  });
  const switchTo = (id: string) => {
    if (id === rail.current) { dispatch({ t: 'select', id }); return; }
    timers.current.forEach((t) => clearTimeout(t)); timers.current = []; replyTimer.current.clear(); vq.current?.cancel(); bb.current?.cancel();
    store.current[rail.current] = items;
    const th = rail.threads.find((x) => x.id === id);
    setItems(store.current[id] ?? (th ? toItems(th) : []));
    dispatch({ t: 'select', id });
  };
  const newThread = () => {
    timers.current.forEach((t) => clearTimeout(t)); timers.current = []; vq.current?.cancel(); bb.current?.cancel();
    store.current[rail.current] = items;
    const id = `n${nextId.current++}`;
    setItems([]);
    dispatch({ t: 'new', id, at: Date.now() });
    later(() => add({ kind: 'bati', text: 'なにを はなそうか？' }), 300);
  };

  // ---- the composer: the SAME component as the friend chat (mic first; hold to talk, slide up to cancel, keyboard button on the right,
  // Bluena button left of the mic); no sticker arc here (plain mode)
  const [text, setText] = useState('');
  const [sheet, setSheet] = useState(show === 'sheet' || show === 'sel');
  // versions: one creation thread = one Bluena bundle (V1, V2...); the canned re-make adds the next one and pulses the Bluena button
  const [ver, setVer] = useState(Math.max(1, Number(q.get('ver') ?? 1) || 1));
  const [pulse, setPulse] = useState(0);
  const remake = useCallback(() => {
    const nv = ver + 1; setVer(nv);
    add({ kind: 'bati', text: 'もういっかい つくるね。まってて。' });
    later(() => { add({ kind: 'result', title: 'つきよのねこ', ver: nv }); setPulse((n) => n + 1); }, 1500);
  }, [ver, add, later]);
  RK.blocked = q.get('quota') === 'over' ? overLine(usageOf(mockCollection(5), 2 * GB)) : ''; // over the bag: making is blocked with the same words as the shelf
  RK.ver = ver; RK.remake = remake; if (RK.start !== Math.max(1, Number(q.get('ver') ?? 1) || 1)) RK.start = Math.max(1, Number(q.get('ver') ?? 1) || 1);
  const [stub, setStub] = useState(false);
  const [talking, setTalking] = useState(false);
  const [liveText, setLiveText] = useState('');
  const [hint, setHint] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const prev = useCardPreview();
  const dict = useRef<Dictation | null>(null);
  // the REAL recogniser by default; the fake one only with an explicit ?mic=fake (lib/bati/micSel.ts)
  // chosen AFTER mount (the server has no recogniser: choosing at render would not hydrate); until then the mic is simply not ready
  const [mic, setMic] = useState<ReturnType<typeof pickMic>>({ kind: 'none', ctor: null });
  useEffect(() => { setMic(pickMic(q.get('mic'), recognizerCtor(), () => fakeRecognizer(q.get('say') ?? 'ねこの えを つくって', { charMs: 110 }), () => fakeRecognizer('', { fail: 'not-allowed' }))); }, [q]);
  const micCtor: RecognizerCtor | null = mic.ctor;
  const micEnv = useMemo(() => currentMicEnv(), []);
  const [note, setNote] = useState<{ text: string; alt?: string; keys: boolean; retry?: boolean } | null>(null);
  const [micState, setMicState] = useState<'idle' | 'listening'>('idle');
  const [micErr, setMicErr] = useState('-');
  const noteTimer = useRef<number | null>(null);
  const showNote = (text: string, keys: boolean, retry = false, alt?: string) => { setNote({ text, keys, retry, alt }); if (noteTimer.current) clearTimeout(noteTimer.current); noteTimer.current = window.setTimeout(() => setNote(null), 6000); };
  const micBlocked = micGate(mic.kind, micCtor, micEnv).blocked; // no 'dead' latch: every press tries afresh // lib/bati/micSel.ts: enabled by default wherever a recogniser works
  const submit = () => { const t = text.trim(); if (!t) return; setText(''); sendMe(t); };
  useEffect(() => { if (typing) { const t = window.setTimeout(() => inputRef.current?.focus(), 30); return () => clearTimeout(t); } }, [typing]);
  useEffect(() => {
    const on = () => setFocused(document.activeElement instanceof HTMLInputElement);
    document.addEventListener('focusin', on); document.addEventListener('focusout', on);
    return () => { document.removeEventListener('focusin', on); document.removeEventListener('focusout', on); };
  }, []);
  useEffect(() => () => { dict.current?.cancel(); }, []);
  const onTalkStart = () => {
    if (!micCtor) { showNote(NOTE_UNAVAILABLE, true); return; }
    setNote(null);
    setLiveText('');
    setMicState('listening');
    const d = new Dictation(micCtor, { maxRestarts: micEnv.os === 'ios' ? MAX_RESTARTS_IOS : undefined });
    dict.current = d;
    setTalking(true);
    d.start({
      onText: (t) => setLiveText(t),
      onFault: (f) => { setTalking(false); setLiveText(''); setMicState('idle'); setMicErr(String(f)); const n = noteForFault(String(f), micEnv); showNote(n.note, n.keyboard, n.retry, n.alt); },
      onEnd: (t) => { setTalking(false); setLiveText(''); setMicState('idle'); const o = takeOutcome(t); if (o.send) sendMe(o.send); else if (o.note) showNote(o.note, false); },
    });
  };
  /** 'もういちど ためす': ONE fresh start attempt from the tap (a user gesture); dropped after 0.7 s if nothing was refused, and the note stays gone */
  const retryMic = () => {
    setNote(null);
    if (!micCtor) return;
    const d = new Dictation(micCtor, { maxRestarts: 0 });
    dict.current = d;
    let faulted = false;
    d.start({ onText: () => {}, onFault: (f) => { faulted = true; setMicErr(String(f)); const n = noteForFault(String(f), micEnv); showNote(n.note, n.keyboard, n.retry, n.alt); }, onEnd: () => {} });
    later(() => { if (!faulted) d.cancel(); }, 700);
  };
  useEffect(() => {
    const on = () => { if (document.visibilityState === 'visible') setNote((n) => (n && n.retry ? null : n)); };
    document.addEventListener('visibilitychange', on); window.addEventListener('focus', on);
    return () => { document.removeEventListener('visibilitychange', on); window.removeEventListener('focus', on); };
  }, []);
  const onTalkEnd = (cancel: boolean) => {
    const d = dict.current;
    if (!d?.running) { setTalking(false); setMicState('idle'); return; }
    if (cancel) { d.cancel(); setTalking(false); setLiveText(''); setMicState('idle'); } else d.stop();
  };
  useEffect(() => { if (!autoplay) return; setHint(false); }, [autoplay]);

  // ---- layout numbers
  const base = textBase(W, kb);
  const compH = composerHeight(kb);
  const stageH = Math.max(120, innerH - TOP_H - compH);
  const figH = figureHeight(layout, stageH, W, kb);
  const figW = Math.round(figH * BATI_LOOK.ratio);
  const fit = parseFit(q.get('bubblefit'));
  const landscape = W > vp.h * 1.1 && W >= 700; // by the whole screen, not the part the keyboard leaves
  const portraitSky = innerH > W;
  const sky = skyBackground(parseSky(q.get('sky')), portraitSky);

  swipeOff.current = !overlay || !!overlay.leaving || talking || sheet || stub || voiceSheet || kb || rail.drawer || !!prev.it;
  const shown: Item[] = talking ? [...items, { id: -1, kind: 'me', text: liveText, instant: true, live: true }] : items;
  const lastBati = (() => { for (let i = items.length - 1; i >= 0; i--) { const k = items[i].kind; if (k === 'bati' || k === 'price' || k === 'result') return i; } return -1; })();
  const hist = lastBati < 0 ? shown : shown.filter((_, i) => i !== lastBati);
  const cur = lastBati >= 0 ? items[lastBati] : null;
  const bw = Math.min(W - 28, landscape ? 760 : 640);
  const content = (it: Item, b: number) => it.kind === 'price' ? <PriceCard it={it} base={b} onDecide={decide} /> : it.kind === 'result' ? <ResultCard it={it} base={b} onOpen={prev.open} /> : it.kind === 'bati' ? <Line key={it.id} text={it.text} base={b} instant={it.instant} /> : null;

  const figRef = useRef<HTMLImageElement>(null);
  // the hand-over from the 3D Bati: the flat Bati is first drawn exactly over it (same head top / boots / centre), then glides into its place in the big bubble
  const boxRef = useRef<HTMLDivElement>(null);
  const alignRef = useRef(overlay?.align);
  useEffect(() => {
    // the flat Bati is first drawn so its OPAQUE body sits exactly on the 3D Bati's projected rect (head top / boots / centre; the transparent wing margins of the
    // picture do not count), then glides (0.35 s) to its layout slot. Two frames after mount (the layout is final); hidden until then: a one-frame cut.
    let r2 = 0, t = 0, dead = false;
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(async () => {
      const a = alignRef.current, el = boxRef.current, img = figRef.current;
      alignRef.current = undefined;
      if (!a || !el || !img) { if (el) el.style.visibility = 'visible'; return; }
      const op = await measureOpaque(BATI_LOOK.src);
      if (dead) return;
      const r = img.getBoundingClientRect(), b = el.getBoundingClientRect();
      if (!r.width || !r.height) { el.style.visibility = 'visible'; return; }
      const origin = { x: b.left + b.width / 2, y: b.bottom };
      const tr = alignTransform(a, origin, { left: r.left, top: r.top, width: r.width, height: r.height }, op);
      el.style.transformOrigin = '50% 100%';
      el.style.transition = 'none';
      el.style.transform = `translate(${tr.dx}px, ${tr.dy}px) scale(${tr.k})`;
      el.style.visibility = 'visible';
      t = window.setTimeout(() => { el.style.transition = 'transform 350ms cubic-bezier(.2,.9,.25,1)'; el.style.transform = 'none'; }, 260);
    }); });
    return () => { dead = true; cancelAnimationFrame(r1); cancelAnimationFrame(r2); clearTimeout(t); };
  }, []);
  /** where the tail points: Bati's mouth, in client coordinates */
  const mouth = () => { const r = figRef.current?.getBoundingClientRect(); return r && r.width ? { x: r.left + r.width * BATI_LOOK.mouth.x, y: r.top + r.height * BATI_LOOK.mouth.y } : null; };
  const fig = (h: number, style?: CSSProperties) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={figRef} data-bati src={BATI_LOOK.src} alt="バティ" draggable={false} style={{ height: h, width: h * BATI_LOOK.ratio, display: 'block', transformOrigin: '50% 100%', animation: speaking ? 'bt-talk .42s ease-in-out infinite' : 'bt-idle 3.2s ease-in-out infinite', pointerEvents: 'none', ...style }} />
  );

  let stage: ReactNode = null;
  if (layout === 5) {
    const railW = 72, stripH = 64;
    const g = fitGeometry(fit, { w: W, stageH, compH, landscape, railW, stripH, figW, figH });
    const ib = insideBase(W, kb);
    const bubble = (
      <Shape kind={fit === 'inside' ? 'cloud' : 'blob'} fill={BUBBLE} seed={7} tip={undefined /* no tail in the Bati chat (owner 12/21); pass `mouth` to bring it back */} watch={() => figRef.current}
        style={{ position: 'absolute', left: g.bubble.left, top: g.bubble.top, right: g.bubble.right, bottom: g.bubble.bottom, display: 'flex', flexDirection: 'column' }}
        innerStyle={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', padding: `${g.pad.top}px ${g.pad.right}px ${g.pad.bottom}px ${g.pad.left}px` }}>
        <div data-inside style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          <Inside items={shown} base={ib} onDecide={decide} preview={prev.open} onRetract={retract} wipe={rail.wipe} />
        </div>
      </Shape>
    );
    const floor = <div style={{ position: 'absolute', bottom: 4, left: '50%', transform: 'translateX(-50%)', width: figW * 1.1, height: 12, borderRadius: '50%', background: '#0b0a24', opacity: 0.5 }} />;
    stage = (
      <div data-fit={fit} style={{ position: 'relative', height: '100%' }}>
        {bubble}
        <div data-bati-box ref={boxRef} style={{ visibility: overlay?.align ? 'hidden' : undefined, position: 'absolute', left: g.bati.left, bottom: g.bati.bottom, width: figW, zIndex: 2, paddingBottom: 6 }}>{BATI_CHAT_SHADOW && floor}{fig(figH)}</div>
        {landscape
          ? <ThreadRail groups={groups} current={rail.current} onSelect={switchTo} onNew={newThread} onDrawer={() => dispatch({ t: 'drawer', open: true })} orientation="v" size={52} style={{ position: 'absolute', left: 0, top: 0, height: stageH, width: railW, padding: '4px 0', zIndex: 3 }} />
          : <ThreadRail groups={groups} current={rail.current} onSelect={switchTo} onNew={newThread} onDrawer={() => dispatch({ t: 'drawer', open: true })} orientation="h" size={48} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: stripH, padding: '0 8px', zIndex: 3 }} />}
      </div>
    );
  } else if (layout === 1) {
    stage = (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <History items={hist} base={base} preview={prev.open} onRetract={retract} style={{ flex: 1, minHeight: 0 }} />
        <div style={{ flex: 'none', position: 'relative', width: bw, alignSelf: 'center' }}>
          <Shape kind="blob" fill={BUBBLE} seed={4} tip={mouth} watch={() => figRef.current} style={{ zIndex: 1, minHeight: kb ? 70 : 150, maxHeight: Math.max(120, stageH - figH - 90), overflow: 'visible' }}>
            <div style={{ padding: `${base * 0.7}px ${base * 0.95}px`, maxHeight: Math.max(100, stageH - figH - 110), overflowY: 'auto' }}>{cur && content(cur, base)}</div>
          </Shape>
        </div>
        <div style={{ flex: 'none', height: figH + 18, display: 'grid', placeItems: 'end center', position: 'relative', zIndex: 2 }}>{fig(figH, { marginTop: 18 })}</div>
      </div>
    );
  } else if (layout === 2) {
    stage = (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <History items={hist} base={base} preview={prev.open} onRetract={retract} style={{ flex: 1, minHeight: 0 }} />
        <div style={{ flex: 'none', height: figH, marginBottom: -figH * 0.2, position: 'relative', zIndex: 2, display: 'flex', justifyContent: landscape ? 'flex-start' : 'center', paddingLeft: landscape ? '18%' : 0 }}>{fig(figH, { alignSelf: 'flex-end', transform: 'rotate(-3deg)' })}</div>
        <div style={{ flex: '0 1 auto', minHeight: 0, width: Math.min(W - 20, landscape ? 880 : 700), alignSelf: 'center', display: 'flex', paddingBottom: 6 }}>
          <Shape kind="cloud" fill={BUBBLE} style={{ flex: 1, minHeight: Math.min(stageH * 0.34, 300), display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: `${figH * 0.26 + 10}px ${base * 1.2}px ${base * 0.7}px`, overflowY: 'auto', maxHeight: stageH - figH * 0.8 }}>{cur && content(cur, base)}</div>
          </Shape>
        </div>
      </div>
    );
  } else if (layout === 3) {
    stage = (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <Timeline items={shown} base={base} onDecide={decide} preview={prev.open} onRetract={retract} landscape={landscape} innerH={innerH} />
        <div style={{ flex: 'none', height: figH + 14, position: 'relative', display: 'grid', placeItems: 'end center' }}>
          {BATI_CHAT_SHADOW && <div style={{ position: 'absolute', bottom: 4, width: figW * 1.15, height: 12, borderRadius: '50%', background: '#0b0a24', opacity: 0.55 }} />}
          {fig(figH, { marginBottom: 6 })}
        </div>
      </div>
    );
  } else {
    const side = landscape;
    const puffs = (
      <svg width={64} height={70} viewBox="0 0 64 70" style={{ position: 'absolute', zIndex: 1, left: side ? figW * 0.62 : figW * 0.7, top: side ? -62 : -66, pointerEvents: 'none' }} aria-hidden>
        <circle cx="12" cy="58" r="6" fill={CLOUD} stroke={CREAM} strokeWidth="3.5" /><circle cx="26" cy="38" r="9" fill={CLOUD} stroke={CREAM} strokeWidth="3.5" /><circle cx="46" cy="16" r="12" fill={CLOUD} stroke={CREAM} strokeWidth="3.5" />
      </svg>
    );
    const cloud = (
      <div style={{ flex: 1, minHeight: 0, minWidth: 0, display: 'flex', position: 'relative', padding: '8px 10px 14px' }}>
        <Shape kind="cloud" fill={CLOUD} style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div style={{ padding: `${base * 0.9}px ${base * 1.3}px`, overflowY: 'auto', maxHeight: stageH - 60 }}>{cur && content(cur, base)}</div>
        </Shape>
        <button key={`orb${pulse}`} data-cloud-orb data-pulse={pulse} aria-label="ブルーナ" onClick={() => setSheet(true)} style={{ animation: pulse ? 'bluenaPulse 650ms ease-out 1' : undefined, position: 'absolute', right: 14, bottom: 2, width: 52, height: 52, borderRadius: '50%', border: 'none', background: 'none', padding: 0, cursor: 'pointer', zIndex: 3 }}><BluenaIcon size={52} /><style>{'@keyframes bluenaPulse{0%{transform:scale(1)}35%{transform:scale(1.18)}70%{transform:scale(.96)}100%{transform:scale(1)}}'}</style></button>
      </div>
    );
    stage = side ? (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <History items={hist} base={base} preview={prev.open} onRetract={retract} style={{ flex: '0 1 auto', maxHeight: '22%' }} />
        <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'flex-end' }}>
          <div style={{ flex: 'none', position: 'relative', width: figW + 70, paddingLeft: 30, paddingBottom: 6 }}>{puffs}{fig(figH)}</div>
          {cloud}
        </div>
      </div>
    ) : (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <History items={hist} base={base} preview={prev.open} onRetract={retract} style={{ flex: '0 1 auto', maxHeight: kb ? 50 : '17%' }} />
        {cloud}
        <div style={{ flex: 'none', position: 'relative', height: figH + 8, paddingLeft: 18 }}>{puffs}{fig(figH, { marginTop: 8 })}</div>
      </div>
    );
  }

  return (
    <div ref={rootRef} data-bati-talk data-layout={layout} data-kb={kb ? 1 : 0} data-reserve={reserve} style={{ position: 'fixed', left: 0, top: vp.top, width: '100%', height: vp.h, overflow: 'hidden', background: overlay ? 'transparent' : sky, backgroundSize: 'cover', backgroundPosition: 'center bottom', fontFamily: FONT, color: CREAM, touchAction: 'manipulation' }} onPointerDownCapture={() => { vq.current?.unlock(); bb.current?.unlock(); }}>
      <BabbleDebug />
      <style>{TYPE_CSS + `
@keyframes bt-idle{0%,100%{transform:scale(1,1)}50%{transform:scale(1.015,.985)}}
@keyframes bt-talk{0%,100%{transform:scale(1,1) translateY(0)}35%{transform:scale(1.035,.965) translateY(0)}70%{transform:scale(.98,1.03) translateY(-3px)}}
[data-inside] [data-typeline]{line-height:${INSIDE_LINE_HEIGHT}!important;font-family:${INSIDE_FONT}!important;letter-spacing:${INSIDE_LETTER_SPACING}!important}
[data-inside] [data-mc-char]{font-weight:700!important;-webkit-text-stroke:0.1em #1d1633!important}
@keyframes bt-swap{0%{opacity:0;transform:translateX(24px)}100%{opacity:1;transform:none}}
@keyframes bt-wipe{0%{transform:translateX(-110%)}100%{transform:translateX(260%)}}
@keyframes bt-ring{0%{transform:scale(.9);opacity:.9}100%{transform:scale(1.7);opacity:0}}
@media (prefers-reduced-motion: reduce){[data-bati]{animation:none!important}}`}</style>
      {fakeKb > 0 && <div data-fake-kb style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: fakeKb, background: '#c9ccd4', display: 'grid', placeItems: 'center', color: '#555', fontSize: 14, zIndex: 40 }}>キーボード（しらべ）</div>}
      <div data-inner style={{ position: 'absolute', left: 0, right: 0, top: 0, height: innerH, overflow: 'hidden' }}>
        {/* top bar */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: TOP_H, display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px' }}>
          {overlay && <button data-back aria-label="もどる" onClick={overlay.onBack} style={{ flex: 'none', width: 44, height: 44, borderRadius: '50%', border: 'none', background: CREAM, cursor: 'pointer', display: 'grid', placeItems: 'center' }}><svg width="18" height="18" viewBox="0 0 18 18"><path d="M11 3 L5 9 L11 15" fill="none" stroke={NIGHT} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg></button>}
          <b style={{ fontSize: 18, flex: 'none', whiteSpace: 'nowrap', WebkitTextStroke: `4px ${NIGHT}`, paintOrder: 'stroke fill' }}>バティ</b>
          {!chrome && <button data-babble-toggle={babbleOn ? 'on' : 'off'} aria-pressed={babbleOn} aria-label="おと" onClick={toggleBabble} style={{ marginLeft: 'auto', flex: 'none', minWidth: 44, height: 44, padding: '0 12px', borderRadius: 999, border: `2px solid ${CREAM}`, background: babbleOn ? CREAM : 'rgba(0,0,0,0.25)', color: babbleOn ? NIGHT : CREAM, fontFamily: FONT, fontSize: 13, cursor: 'pointer' }}>{babbleOn ? 'おと' : 'おと ×'}</button>}
          {chrome && (
            <div data-lab-chrome style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center', fontSize: 12, minWidth: 0, overflowX: 'auto', scrollbarWidth: 'none' }}>
              {LAYOUTS.map((l) => <a key={l} href={`?layout=${l}${q.get('play') === '0' ? '&play=0' : ''}`} data-switch={l} style={{ padding: '4px 9px', borderRadius: 999, border: `2px solid ${CREAM}`, background: l === layout ? CREAM : 'transparent', color: l === layout ? NIGHT : CREAM, textDecoration: 'none', whiteSpace: 'nowrap' }}>{W < 600 ? l : `${l} ${LAYOUT_JA[l]}`}</a>)}
              <button data-babble-toggle={babbleOn ? 'on' : 'off'} onClick={toggleBabble} style={{ padding: '4px 9px', borderRadius: 999, border: `2px solid ${CREAM}`, background: babbleOn ? CREAM : 'transparent', color: babbleOn ? NIGHT : CREAM, fontFamily: FONT, fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap', flex: 'none' }}>{babbleOn ? 'おと：あり' : 'おと：なし'}</button>
              <button data-voice-toggle={voiceOn ? 'on' : 'off'} onClick={toggleVoice} style={{ padding: '4px 9px', borderRadius: 999, border: `2px solid ${CREAM}`, background: voiceOn ? CREAM : 'transparent', color: voiceOn ? NIGHT : CREAM, fontFamily: FONT, fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap', flex: 'none' }}>{voiceOn ? 'こえ：あり' : 'こえ：なし'}</button>
              {q.get('voicelab') === '1' && <button data-voice-sheet-open onClick={() => setVoiceSheet((v) => !v)} style={{ padding: '4px 9px', borderRadius: 999, border: `2px solid ${CREAM}`, background: 'transparent', color: CREAM, fontFamily: FONT, fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap', flex: 'none' }}>こえの設定</button>}
              <button onClick={() => setRun((n) => n + 1)} style={{ padding: '4px 9px', borderRadius: 999, border: `2px solid ${CREAM}`, background: 'transparent', color: CREAM, fontFamily: FONT, fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap', flex: 'none' }}>もういちど</button>
              <button data-kbsim onClick={() => { const on = !fakeKb; setFakeKb(on ? Math.round(vp.h * 0.42) : 0); setTyping(on); }} style={{ padding: '4px 9px', borderRadius: 999, border: `2px solid ${CREAM}`, background: fakeKb ? CREAM : 'transparent', color: fakeKb ? NIGHT : CREAM, fontFamily: FONT, fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap', flex: 'none' }}>キーボード</button>
            </div>
          )}
        </div>
        {/* stage */}
        <div data-stage style={{ position: 'absolute', left: 0, right: 0, top: TOP_H, height: stageH }}>{stage}</div>
        <Composer layout="arc" w={W} h={innerH} pack={null} sel="neutral" setSel={() => {}} noStickers kb={typing} setKb={(v) => { setTyping(v); if (!v) { setFocused(false); setFakeKb(0); } }} text={text} setText={setText} inputRef={inputRef} onSendText={submit} onStripPick={() => {}} strip={{ chosen: null }} segments={[]} talking={talking} cancelling={false} onTalkStart={onTalkStart} onTalkEnd={onTalkEnd} micStyle={parseMicStyle(q.get('micmode') ?? (() => { try { return localStorage.getItem('obolo.moonchat.micmode'); } catch { return null; } })())} liveText={liveText} micBlocked={micBlocked} onBlocked={() => { if (micBlocked) showNote(NOTE_UNAVAILABLE, true); else { setHint(true); later(() => setHint(false), 3500); } }} kbHighlight={!!note?.keys} hint={hint} calm={false} onPicToggle={() => {}} onBluena={() => setSheet(true)} attach={attach} bluenaPulse={pulse} hidePic />
        {voiceSheet && <VoiceSheet ids={[BATI_VOICE_ID]} names={{ [BATI_VOICE_ID]: 'バティ' }} queue={vq.current} tune={tune} onTune={onTune} onClose={() => setVoiceSheet(false)} initial={BATI_VOICE_ID} />}
        {layout === 5 && <ThreadDrawer open={rail.drawer} groups={groups} current={rail.current} onSelect={switchTo} onNew={newThread} onClose={() => dispatch({ t: 'drawer', open: false })} />}
        {note && <div data-notice role="status" style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: compH + 8, width: 'max-content', maxWidth: Math.min(W - 24, 420), background: '#1d1633f2', border: `2px solid ${CREAM}77`, borderRadius: 16, padding: '8px 16px', fontFamily: FONT, fontSize: 15, zIndex: 12, textAlign: 'center' }}>{note.text}{note.alt && <><br /><span style={{ opacity: 0.85, fontSize: 13 }}>{note.alt}</span></>}{note.retry && <button data-notice-retry onClick={retryMic} style={{ marginLeft: 10, minHeight: 44, padding: '0 12px', borderRadius: 999, border: `2px solid ${CREAM}`, background: 'transparent', color: CREAM, fontFamily: FONT, fontSize: 13, cursor: 'pointer' }}>もういちど ためす</button>}</div>}
        {q.get('micdebug') === '1' && <div data-micdebug style={{ position: 'absolute', left: 6, top: TOP_H - 10, zIndex: 40, fontSize: 10, fontFamily: 'ui-monospace, monospace', background: '#000a', color: '#9f9', padding: '2px 6px', borderRadius: 6 }}>mic: {mic.kind}{micBlocked ? ' (blocked)' : ''} · {micState} · err: {micErr} · starts {speechStats.starts} takes {speechStats.takes} restarts {speechStats.restarts}</div>}
        <BluenaSheet open={sheet} w={W} onSend={sendCards} onClose={() => setSheet(false)} initialSel={show === 'sel' ? ['a2', 's0', 'a5'] : undefined} />
        {stub && (
          <div data-bluena-stub onClick={() => setStub(false)} style={{ position: 'absolute', inset: 0, zIndex: 30, background: '#0b0a24e6', display: 'grid', placeItems: 'center', textAlign: 'center', padding: 24 }}>
            <div style={{ display: 'grid', gap: 10, justifyItems: 'center' }}><BluenaIcon size={96} /><b style={{ fontSize: 22 }}>ブルーナ</b><span style={{ fontSize: 15, opacity: 0.85 }}>れきし と たな は、あとで ここに はいるよ。タップで もどる。</span></div>
          </div>
        )}
        <CardPreview item={prev.it} onClose={prev.close} />
      </div>
    </div>
  );

}
