'use client';

import { useEffect, useState } from 'react';
import { playSe } from '@/lib/brushui/sound';
import { CARD_BEATS, CARD_STYLES, CARD_STYLE_NAME, TITLE_DELAY, type CardStyle } from '@/lib/meadow/cardStyle';
import { BAND_CSS, CutinTitle } from './CutinBand';
import { CardReveal, FX_CSS } from './CardReveal';
import { MockMeadow } from './CutinGallery';
import { GILD_CSS } from './GildedThumb';
import { THUMB_CSS } from './ThumbRing';

/**
 * /lab/cutin-gallery?mode=cardfx — the six card reveal styles on the meadow mock. Tap a style button (or the card area) to replay it with its
 * sounds. `?s=3&t=380` freezes style 3 at 380 ms (for the comparison sheet).
 */
const THUMB = '/planets/cast/ebi/art.webp';
const D = 250;
const CX = 195;
const CY = 250;
const FRIEND = { x: 70, feet: 470 };
const FONT = "'Zen Maru Gothic','Hiragino Maru Gothic ProN',sans-serif";

export function CardFxStage({ s, t, controls = true }: { s: CardStyle; t?: number; controls?: boolean }) {
  const [style, setStyle] = useState<CardStyle>(s);
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (t == null) return;
    // frozen frame: pause everything inside the mock at t ms
    const k = window.setTimeout(() => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; }), 60);
    return () => window.clearTimeout(k);
  }, [t, style, run]);
  const play = (n: CardStyle) => {
    setStyle(n);
    setRun((r) => r + 1);
    for (const [ms, id] of CARD_BEATS[n]) window.setTimeout(() => playSe(id), ms);
  };
  return (
    <div style={{ position: 'relative' }}>
      <MockMeadow friend={FRIEND}>
        <style>{THUMB_CSS + GILD_CSS + FX_CSS + BAND_CSS}</style>
        <div key={`${style}-${run}`} style={{ position: 'absolute', inset: 0 }} onClick={() => controls && play(style)} data-testid="cardfx-card">
          <CardReveal fx={style} cx={CX} cy={CY} d={D} src={THUMB} accent="#7ed6df" from={{ x: FRIEND.x, y: FRIEND.feet - 70 }} seed={5} />
          <CutinTitle cx={CX} top={CY + D / 2 - 36} title="ラーメンの おいしい おみせ" shown={99} out={false} seed={4} unroll delay={TITLE_DELAY[style]} />
          <div style={{ position: 'absolute', left: CX - 46, top: CY - D / 2 - 22, width: 92, textAlign: 'center', padding: '3px 0', borderRadius: 12, background: '#fff6e6', color: '#4a3a2a', font: `800 15px ${FONT}`, border: '2px solid #b77f24' }}>ミオ</div>
        </div>
        {controls && (
          <div style={{ position: 'absolute', left: 8, right: 8, bottom: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {CARD_STYLES.map((n) => (
              <button key={n} onClick={() => play(n)} style={{ flex: '1 1 30%', padding: '8px 4px', borderRadius: 12, border: '2px solid #6b4a2e55', background: n === style ? '#f4a98a' : '#fff6de', color: n === style ? '#fff' : '#6b4a2e', font: `800 13px ${FONT}` }}>{n} {CARD_STYLE_NAME[n]}</button>
            ))}
          </div>
        )}
      </MockMeadow>
    </div>
  );
}

export const FX_TIMES = [80, 220, 380, 600, 1100];
export const FX_NOTES: Record<CardStyle, { motion: string; frame: string; sound: string }> = {
  1: { motion: '金のポン: 友達から飛んで来てオーバーシュート。リングが描かれ、絵が円で開き、白い筆が横切る', frame: '金の重ね筆リング + 縄目 + 木の色の内輪 + 花びら', sound: 'whoosh → きらん → ぽん' },
  2: { motion: '墨しぶき: 大きな墨の染みが広がり、そこから絵が現れる。墨が飛び散る', frame: '墨の太い輪 + 金の細線 + 金のかけら', sound: '筆 → ぱちっ → きらん' },
  3: { motion: '巻物ひらき: 中心から左右へ絵が開き、巻物の軸が外へ。花びらが舞う', frame: '和紙色の輪 + 金の点', sound: 'whoosh → 筆 → ぽろん' },
  4: { motion: 'マンガ爆発: ドンと大きく入って潰れて戻る。墨のギザギザ爆発と集中線、「ポン!」', frame: '太い墨ふち + 黄の内側', sound: 'ぽん → ぽろん' },
  5: { motion: 'きらきらうず: 銀・金のかけらが渦を巻いて輪になり、中心から絵がふわっと咲く', frame: '細い金の輪 (かけらでできる)', sound: 'きらん → 筆 → ぽん' },
  6: { motion: 'はんこ: 上から押されて「ドン」。波紋と赤い「推」の印が押される', frame: '濃い茶の輪 + 朱の細線', sound: 'whoosh → ドン → ぽ' },
};
