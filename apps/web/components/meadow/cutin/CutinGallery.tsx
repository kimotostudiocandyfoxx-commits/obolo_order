'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ChatFxLayer, playSfx, type FxShot } from '@/components/dachi/ChatFx';
import { BrushUi, InkCutIn, InkGoldCutIn } from '@/components/brushui';
import { playSe } from '@/lib/brushui/sound';
import { bandRect, layoutCutin, LAYOUT_KINDS, thumbZone, type LayoutKind, type Rect } from '@/lib/meadow/cutinLayout';
import { BANDS, VARIANTS, type CutinVariant } from './variants';
import { BrushDabs, THUMB_CSS, ThumbRing } from './ThumbRing';
import { BAND_CSS, CutinBand, CutinTitle } from './CutinBand';
import { CUTIN_D, wideBandRect, friendBox } from '@/lib/meadow/cutinLayout';
import { PALETTES, tonesOf, type CutColour } from '@/lib/meadow/cutinPalette';
import { currentPlanet } from '@/lib/planet/current';
export { BrushDabs, ThumbRing };

/**
 * /lab/cutin-gallery — every existing cut-in pattern on a 390x844 mock of the meadow screen, plus three layouts (L1-L3)
 * for the round work thumbnail. Lab only; nothing here is wired into the meadow yet.
 *   ?v=A..P            one pattern full size        ?l=follow|badge|away&p=centre|left|top&dabs=0|1   one layout
 *   ?once=1            play once and hold the first frame (screenshots)     ?sheet=variants|layouts   contact sheet
 */
const TITLE = 'ラーメンの おいしい おみせ';
const W = 390;
const H = 844;
const FRIEND_H = 130;
const FRIEND_W = Math.round((FRIEND_H * 439) / 900);

export const POSITIONS: Record<string, { x: number; feet: number }> = { centre: { x: 195, feet: 520 }, left: { x: 40, feet: 520 }, top: { x: 195, feet: 290 } };

const FX_CSS = `
.cg-band [data-testid=chat-fx]{height:473px!important}
@keyframes cg-fade{to{opacity:0}}
`;

function Hud() {
  return (
    <>
      <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: 60, background: 'linear-gradient(#0000001f,#0000)' }} />
      <div style={{ position: 'absolute', left: 12, top: 14, padding: '6px 12px', borderRadius: 18, background: '#fff9', font: '700 12px sans-serif', color: '#4a3a2a' }}>あつめた 3</div>
      <div style={{ position: 'absolute', right: 12, top: 12, width: 36, height: 36, borderRadius: 18, background: '#fff9' }} />
    </>
  );
}

/** a mock of the meadow screen: sky, ground, the hero (Bati's owner) in the thumb zone, the HUD, one tapped friend */
export function MockMeadow({ friend, guides, children }: { friend: { x: number; feet: number }; guides?: boolean; children?: React.ReactNode }) {
  return (
    <div style={{ position: 'relative', width: W, height: H, overflow: 'hidden', background: 'linear-gradient(#a9d6f5 0%, #dff0e2 45%, #9ccf86 46%, #6fb464 100%)', transform: 'translateZ(0)', fontFamily: 'sans-serif' }} data-testid="cutin-mock">
      <style>{FX_CSS + THUMB_CSS}</style>
      {[[70, 380, 34], [330, 330, 30], [300, 600, 40], [60, 640, 36]].map(([x, y, s], i) => (
        <span key={i} style={{ position: 'absolute', left: x - s, top: y - s * 2.4, width: s * 2, height: s * 2.4, borderRadius: '50%', background: '#4f9b57' }} />
      ))}
      {/* the friend: the 4.3-head standing figure, its round magic circle behind (mock) */}
      <span style={{ position: 'absolute', left: friend.x - 22, top: friend.feet - FRIEND_H * 0.62 - 22, width: 44, height: 44, borderRadius: '50%', border: '3px solid #b48cff', opacity: 0.8 }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/talk/friend/stand.webp" alt="" style={{ position: 'absolute', left: friend.x - FRIEND_W / 2, top: friend.feet - FRIEND_H, height: FRIEND_H, width: FRIEND_W }} />
      {/* the hero in the thumb zone */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/talk/user/stand.webp" alt="" style={{ position: 'absolute', left: 195 - 26, top: 690, height: 130, width: 51 }} />
      <Hud />
      {guides && <div style={{ position: 'absolute', left: 0, top: thumbZone({ w: W, h: H }).y, width: W, height: H - thumbZone({ w: W, h: H }).y, background: '#ff00001a', borderTop: '1px dashed #f00' }} />}
      {children}
    </div>
  );
}

const nextKey = (() => {
  let n = 0;
  return () => `g${++n}-${Date.now()}`;
})();

function shotOf(v: CutinVariant): FxShot | null {
  const who = { name: 'ミオ', face: null, stand: '/talk/friend/stand.webp' };
  if (v.kind === 'anime') {
    const band = v.sub === 'show' ? undefined : BANDS[(v.sub === 'special' ? 'joy' : v.sub) as keyof typeof BANDS];
    return { kind: 'cut', style: 'anime', key: nextKey(), who, words: TITLE, colour: band?.c ?? '#e0a040', band };
  }
  if (v.kind === 'comic') return { kind: 'cut', style: 'comic', comic: v.sub as never, key: nextKey(), who, words: TITLE, colour: '#ffb547' };
  if (v.kind === 'styled') return { kind: 'cut', style: 'anime', key: nextKey(), who, words: 'ラーメンの おいしい おみせ', colour: '#ffb547' };
  return null;
}

/** one pattern playing in the mock; a tap replays it WITH its sound (a tap is the user gesture the audio needs) */
export function VariantStage({ v, friend, once, extra }: { v: CutinVariant; friend: { x: number; feet: number }; once?: boolean; extra?: React.ReactNode }) {
  const [shot, setShot] = useState<FxShot | null>(null);
  const [run, setRun] = useState(0);
  const [talk, setTalk] = useState(false);
  const timers = useRef<number[]>([]);
  const play = useCallback(() => {
    setShot(shotOf(v));
    setRun((r) => r + 1);
    if (v.kind === 'anime') playSfx('chime');
    else if (v.kind === 'comic') playSfx('boing');
    else playSe('cutin');
  }, [v]);
  useEffect(() => {
    play();
    if (once) return;
    const t = window.setInterval(play, 3800);
    return () => window.clearInterval(t);
  }, [play, once]);
  // the mouth: the talk frame alternates with the closed one while the title is typed (~1.3 s)
  useEffect(() => {
    const k = timers.current;
    let n = 0;
    const t = window.setInterval(() => {
      n++;
      setTalk(n % 2 === 1 && n < 9);
    }, 150);
    k.push(t);
    return () => window.clearInterval(t);
  }, [run]);
  const face = talk ? '/talk/friend/stand-talk.webp' : '/talk/friend/stand.webp';
  const styled = v.kind === 'styled' ? { style: v.sub as 'divine' | 'manga', pose: `/talk/style/sample/${v.sub}/p1-l3.webp`, hue: 35 } : null;
  const ink = v.kind === 'ink' || v.kind === 'inkgold';
  const dy = v.kind === 'comic' ? 25 : 0;
  return (
    <MockMeadow friend={friend}>
      <div className={styled ? '' : 'cg-band'} style={{ position: 'absolute', inset: 0, transform: `translateY(${dy}px)` }}>
        {!ink && <ChatFxLayer shot={shot} styled={styled} face={v.kind === 'anime' ? face : null} special={v.sub === 'special'} onDone={() => (once ? undefined : setShot(null))} />}
      </div>
      <BrushUi planet={currentPlanet().ui}>
        {v.kind === 'ink' && <InkCutIn run={run} title={TITLE} sub="ミオの作品" image="/talk/friend/stand.webp" ms={once ? 600000 : 2200} />}
        {v.kind === 'inkgold' && <InkGoldCutIn run={run} title={TITLE} sub="ミオの作品" image="/talk/friend/stand.webp" ms={once ? 600000 : 2400} />}
      </BrushUi>
      {extra}
    </MockMeadow>
  );
}

/** L1-L3: the round thumbnail on the band's top edge, by layout, for a friend at a given spot; the band is variant A */
export function LayoutStage({ kind, pos, dabs, once }: { kind: LayoutKind; pos: string; dabs: boolean; once?: boolean }) {
  const friend = POSITIONS[pos] ?? POSITIONS.centre;
  const frect: Rect = { x: friend.x - FRIEND_W / 2, y: friend.feet - FRIEND_H, w: FRIEND_W, h: FRIEND_H };
  const band = bandRect({ w: W, h: H });
  const l = layoutCutin(kind, { screen: { w: W, h: H }, friend: frect, hud: [{ x: 0, y: 0, w: W, h: 60 }], band });
  const { x0, y0, cx, cy, x1, y1 } = l.trail;
  const A = VARIANTS[0];
  const ring = l.thumb.d + 14;
  return (
    <VariantStage
      v={A}
      friend={friend}
      once={once}
      extra={
        <>
          <svg width={W} height={H} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} aria-hidden>
            <path d={`M${x0} ${y0} Q${cx} ${cy} ${x1} ${y1}`} fill="none" stroke="#fff6e6" strokeWidth="5" strokeLinecap="round" strokeDasharray="1 11" opacity=".9" style={{ animation: 'cg-fade .3s 1.5s both' }} />
          </svg>
          <ThumbRing cx={l.thumb.cx} cy={l.thumb.cy} d={l.thumb.d} />
          {dabs && <BrushDabs cx={l.thumb.cx} cy={l.thumb.cy} r={ring / 2 + 2} seed={pos.length * 7 + kind.length} />}
          {dabs && <BrushDabs cx={(x0 + x1) / 2} cy={(y0 + y1) / 2} r={26} n={10} seed={3} />}
        </>
      }
    />
  );
}

export const LAYOUT_LABEL: Partial<Record<LayoutKind, { id: string; name: string; ja: string }>> = {
  follow: { id: 'L1', name: 'ともだちの真上', ja: 'タップした友達の真上(帯の上ふち)に丸サムネ。魔法陣から飛び出した感じが一番出る。帯の顔のアップの上には乗らず、友達が上のほうにいるときは左右にずれる。' },
  badge: { id: 'L2', name: '帯の左(顔の右)バッジ', ja: '常に帯の顔のすぐ右に丸サムネ(友達の位置に関係なく固定)。見る場所が毎回同じで覚えやすい。顔の上には乗らない。' },
  right: { id: 'CHOSEN', name: '採用: 中央よりちょっと右・直径160', ja: '採用レイアウト。' },
  away: { id: 'L3', name: '友達と反対側', ja: '友達と逆側(顔を避けた帯の上ふち)に丸サムネ。友達にもヒーローにも重なりにくいが、魔法陣から少し遠い。' },
};
export { LAYOUT_KINDS };

/** the revised cut-in (gold sweep + centred thumbnail + title on the ink line) on the mock, in one colour set; the friend sits at `pos` */
export function ColourStage({ colour, pos = 'centre', title = TITLE, accent = '#7ed6df' }: { colour: CutColour; pos?: string; title?: string; accent?: string }) {
  const friend = POSITIONS[pos] ?? POSITIONS.centre;
  const frect: Rect = { x: friend.x - FRIEND_W / 2, y: friend.feet - FRIEND_H, w: FRIEND_W, h: FRIEND_H };
  const band = wideBandRect({ w: W, h: H }, 60, CUTIN_D);
  const l = layoutCutin('centre', { screen: { w: W, h: H }, friend: frect, hud: [{ x: 0, y: 0, w: W, h: 60 }], band, d: CUTIN_D });
  void friendBox;
  return (
    <MockMeadow friend={friend}>
      <style>{BAND_CSS}</style>
      <CutinBand band={band} name="ミオ" talk={false} out={false} seed={3} tones={tonesOf(colour, accent)} />
      <ThumbRing cx={l.thumb.cx} cy={l.thumb.cy} d={l.thumb.d} />
      <CutinTitle cx={l.thumb.cx} top={l.thumb.cy + l.thumb.d / 2 - 28} title={title} shown={99} out={false} seed={3} />
      <BrushDabs cx={l.thumb.cx} cy={l.thumb.cy} r={l.thumb.d / 2 + 9} n={30} seed={21} />
    </MockMeadow>
  );
}
export const COLOUR_ROWS: { id: CutColour; no: number; label: string; hex: string }[] = [
  ...(Object.keys(PALETTES) as (keyof typeof PALETTES)[]).map((k, i) => ({ id: k as CutColour, no: i + 1, label: PALETTES[k].label, hex: PALETTES[k].tones.slice(0, 4).join(' ') })),
  { id: 'accent', no: 9, label: 'ともだちの木の色にあわせる (金とまぜる)', hex: tonesOf('accent', '#7ed6df').slice(0, 4).join(' ') },
];
