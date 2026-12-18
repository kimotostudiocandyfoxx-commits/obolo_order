'use client';

import { useEffect, useState } from 'react';
import { playSe } from '@/lib/brushui/sound';
import { CARD_BEATS, CARD_STYLES, CARD_STYLE_NAME, OLD_STYLES, TITLE_DELAY, type AnyStyle, type CardStyle } from '@/lib/meadow/cardStyle';
import { MAGIC_CSS, MagicReveal } from './MagicReveal';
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

export function CardFxStage({ s, t, controls = true }: { s: AnyStyle; t?: number; controls?: boolean }) {
  const [style, setStyle] = useState<AnyStyle>(s);
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (t == null) return;
    // frozen frame: pause everything inside the mock at t ms
    const k = window.setTimeout(() => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; }), 60);
    return () => window.clearTimeout(k);
  }, [t, style, run]);
  const play = (n: AnyStyle) => {
    setStyle(n);
    setRun((r) => r + 1);
    for (const [ms, id] of CARD_BEATS[n]) window.setTimeout(() => playSe(id), ms);
  };
  return (
    <div style={{ position: 'relative' }}>
      <MockMeadow friend={FRIEND}>
        <style>{THUMB_CSS + GILD_CSS + FX_CSS + MAGIC_CSS + BAND_CSS}</style>
        <div key={`${style}-${run}`} style={{ position: 'absolute', inset: 0 }} onClick={() => controls && play(style)} data-testid="cardfx-card">
          {typeof style === 'number' ? <MagicReveal fx={style} cx={CX} cy={CY} d={D} src={THUMB} accent="#7ed6df" from={{ x: FRIEND.x, y: FRIEND.feet - 70 }} seed={5} /> : <CardReveal fx={Number(style.slice(3)) as CardStyle} cx={CX} cy={CY} d={D} src={THUMB} accent="#7ed6df" from={{ x: FRIEND.x, y: FRIEND.feet - 70 }} seed={5} />}
          <CutinTitle cx={CX} top={CY + D / 2 - 36} title="ラーメンの おいしい おみせ" shown={99} out={false} seed={4} unroll brush delay={TITLE_DELAY[style]} />
          <div style={{ position: 'absolute', left: CX - 46, top: CY - D / 2 - 22, width: 92, textAlign: 'center', padding: '3px 0', borderRadius: 12, background: '#fff6e6', color: '#4a3a2a', font: `800 15px ${FONT}`, border: '2px solid #b77f24' }}>ミオ</div>
        </div>
        {controls && (
          <div style={{ position: 'absolute', left: 8, right: 8, bottom: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {CARD_STYLES.map((n) => (
              <button key={n} onClick={() => play(n)} style={{ flex: '1 1 30%', padding: '8px 4px', borderRadius: 12, border: '2px solid #6b4a2e55', background: n === style ? '#f4a98a' : '#fff6de', color: n === style ? '#fff' : '#6b4a2e', font: `800 13px ${FONT}` }}>{n} {CARD_STYLE_NAME[n]}</button>
            ))}
            {OLD_STYLES.map((n) => (
              <button key={n} onClick={() => play(n)} style={{ flex: '1 1 14%', padding: '4px 2px', borderRadius: 10, border: '1px solid #6b4a2e44', background: n === style ? '#f4a98a' : '#ffffffaa', color: '#6b4a2e', font: `700 10px ${FONT}` }}>{n}</button>
            ))}
          </div>
        )}
      </MockMeadow>
    </div>
  );
}

export const FX_TIMES = [120, 350, 650, 950, 1500];
export const FX_NOTES: Record<CardStyle, { motion: string; frame: string; sound: string }> = {
  1: { motion: '錬成陣: 友達の背中の円が光って、空中に大きな円を投影。ルーンの輪と六芒星が筆で描かれ、輪が違う速さで回り、中心に絵が召喚される', frame: '金の重ね輪 + 墨の点線の輪 + ルーン26字 + 六芒星', sound: '筆 → きらん → ぽん' },
  2: { motion: '星座の輪: 星の点が筆の線で順につながって星図に。中心に絵がふわっと現れる', frame: '細い金の輪 + 星13個 + 点線 + 内側の7つの星', sound: 'きらん → ぽろん → 筆' },
  3: { motion: '蓮の花ひらき: 花びらの輪が奥から手前へ外に向かって開き、中心に絵が現れる', frame: '2層の花びら (金×クリーム) + 木の色の芯 + 金の輪', sound: 'whoosh → きらん → ぽろん' },
  4: { motion: 'お札のまわり: 4枚のお札が円をまわり、ゆっくりになって枠の四隅にパチッと留まる', frame: '金の輪 + 回る点線 + 紙のお札 (朱の印)', sound: 'whoosh → ぱち → ぽん' },
  5: { motion: '日月のダイヤル: 太陽(金)と月(銀)の弧が左右から描かれ、日食の円盤がずれて絵が現れる', frame: '金と銀の二つの弧 + 放射の目盛り + 太陽と三日月', sound: '筆 → きらん → ぽん' },
  6: { motion: '円相のはんこ: 墨の円を一気に一筆。内側にルーンが一つずつ押され、絵が開く', frame: '太い墨の円相 + 金の細線 + 朱と墨のルーン10字', sound: '筆 → ぱち → きらん' },
};
