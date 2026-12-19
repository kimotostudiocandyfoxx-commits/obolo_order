'use client';

import { TextFxSheet } from '@/components/frame/TextFxSheet';
import { EightCheck } from '@/components/frame/EightCheck';
import { UiSheet } from '@/components/frame/UiSheet';
import { KanjiCheck } from '@/components/frame/KanjiCheck';
import { CardFxSheet } from '@/components/frame/CardFxSheet';
import { useEffect, useRef, useState } from 'react';
import { SceneWipe, WIPE_PALETTES } from '@/components/transition/SceneWipe';
import { FRAME_CSS, THEMES, WingedContainer } from '@/components/frame';
import { CardFxStage, FX_NOTES, FX_TIMES } from '@/components/meadow/cutin/CardFxGallery';
import { CARD_STYLES, CARD_STYLE_NAME, OLD_STYLES, type AnyStyle } from '@/lib/meadow/cardStyle';
import { CARD_FRAMES, CARD_NOTES, CardStage, type CardFrame, type CardVariant } from '@/components/meadow/cutin/CardMode';
import { COLOUR_ROWS, ColourStage, LAYOUT_KINDS, LAYOUT_LABEL, LayoutStage, POSITIONS, VariantStage } from '@/components/meadow/cutin/CutinGallery';
import { VARIANTS } from '@/components/meadow/cutin/variants';
import type { LayoutKind } from '@/lib/meadow/cutinLayout';

/** ?mode=wipe: plays the shared scene wipe once over a sample scene (scene A swaps to B at the cover; B is 'ready' after ?hold= ms, default 400); ?pal=lilac */
function WipeDemo({ q }: { q: URLSearchParams }) {
  const [run, setRun] = useState(0);
  const [scene, setScene] = useState(0);
  const t0 = useRef(0);
  const hold = Number(q.get('hold')) || 400;
  useEffect(() => { const t = window.setTimeout(() => (t0.current = performance.now(), setRun(1)), 800); return () => window.clearTimeout(t); }, []);
  const grads = ['linear-gradient(#9fd0f5,#e9f3fb 55%,#8fcf6a)', 'linear-gradient(#f6c98a,#f9e3c0 50%,#b37a46)'];
  return (
    <main style={{ position: 'fixed', inset: 0, background: grads[scene], overflow: 'hidden' }} data-testid="wipe-demo" data-scene={scene}>
      <div style={{ position: 'absolute', left: '50%', top: '40%', transform: 'translate(-50%,-50%)', fontSize: 64, fontWeight: 900, color: '#6b4a2e' }}>{scene ? 'B' : 'A'}</div>
      <SceneWipe run={run} palette={q.get('pal') === 'lilac' ? WIPE_PALETTES.lilac : WIPE_PALETTES.gold} onCovered={() => { setScene(1); t0.current = performance.now(); }} ready={() => performance.now() - t0.current > hold} />
    </main>
  );
}

/** ?mode=sale: normal vs for-sale (a | b | c), tap a frame = the mock unwrap; ?v=a|b|c shows one big and ?auto=1 unwraps it after 600 ms (for the sequence shots) */
function SaleDemo({ q }: { q: URLSearchParams }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const one = q.get('v') as 'a' | 'b' | 'c' | null;
  useEffect(() => {
    if (q.get('auto') !== '1') return;
    const t = window.setTimeout(() => setOpen({ [one ?? 'b']: true }), 600);
    return () => window.clearTimeout(t);
  }, [q, one]);
  const src = '/planets/cast/ebi/art.webp';
  const cell = (id: 'n' | 'a' | 'b' | 'c', d: number) => (
    <div key={id} onClick={() => setOpen((o) => ({ ...o, [id]: !o[id] }))} style={{ cursor: 'pointer' }}>
      <WingedContainer d={d} src={src} title="ラーメンの星" sale={id === 'n' ? false : id} unwrap={!!open[id]} speed={0.8} bob={false} />
    </div>
  );
  return (
    <main style={{ width: q.get('w') ? Number(q.get('w')) : 390, minHeight: 600, background: 'linear-gradient(#e9d3a8,#c98f58)', padding: 12 }} data-testid="sale-demo">
      <style>{FRAME_CSS}</style>
      {one ? cell(one, Number(q.get('d')) || 220) : <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>{cell('n', 110)}{cell('a', 110)}{cell('b', 110)}{cell('c', 110)}</div>}
    </main>
  );
}

/** /lab/cutin-gallery: lab only, not linked from the app. See components/meadow/cutin/CutinGallery.tsx for the params. */
export default function Page() {
  const [q, setQ] = useState<URLSearchParams | null>(null);
  useEffect(() => setQ(new URLSearchParams(window.location.search)), []);
  if (!q) return <main style={{ minHeight: '100svh', background: '#222' }} />;
  const once = q.get('once') === '1';
  const v = q.get('mode') === 'card' ? undefined : VARIANTS.find((x) => x.id === q.get('v'));
  const l = q.get('l') as LayoutKind | null;
  const sheet = q.get('sheet');
  if (q.get('mode') === 'cardfx') {
    const sq = q.get('s') ?? '';
    const sn: AnyStyle = (OLD_STYLES as readonly string[]).includes(sq) ? (sq as AnyStyle) : (CARD_STYLES as readonly number[]).includes(Number(sq)) ? (Number(sq) as AnyStyle) : 1;
    const tt = q.get('t');
    return <Shell><CardFxStage s={sn} t={tt != null ? Number(tt) : undefined} controls={tt == null} /></Shell>;
  }
  if (q.get('mode') === 'sale') return <SaleDemo q={q} />;
  if (q.get('mode') === 'textfx') return <TextFxSheet />;
  if (q.get('mode') === 'eight') return <EightCheck />;
  if (q.get('mode') === 'ui') return <UiSheet />;
  if (q.get('mode') === 'kanji') return <KanjiCheck />;
  if (q.get('mode') === 'cardfx2') return <CardFxSheet />;
  if (q.get('mode') === 'wipe') return <WipeDemo q={q} />;
  if (q.get('mode') === 'frame') {
    const shp = q.get('shape') === 'square' ? 'square' : 'round';
    return (
      <main style={{ width: 390, minHeight: 844, background: 'linear-gradient(#e9d3a8,#c98f58)', padding: 12 }} data-testid="frame-demo">
        <style>{FRAME_CSS}</style>
        <WingedContainer d={200} src="/planets/cast/ebi/art.webp" title="ラーメンの おいしい おみせ" shape={shp} />
        <div style={{ display: 'flex', gap: 4, marginTop: 8, alignItems: 'flex-end' }}>
          <WingedContainer d={44} src="/planets/cast/croco/art.webp" small shape={shp} />
          <WingedContainer d={64} src="/planets/cast/kaiser/art.webp" small delay={0.3} shape={shp} locked />
          <WingedContainer d={90} src="/planets/cast/freezy/art.webp" title="星のうみ" delay={0.6} shape={shp} locked />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, marginTop: 8 }}>
          {Object.values(THEMES).map((t, i) => (
            <div key={t.id} style={{ transform: 'scale(.58)', transformOrigin: '0 0', height: 100 }}>
              <WingedContainer d={96} src={`/planets/cast/${['hatg', 'monban', 'sapon', 'shari', 'bossg', 'kimorin', 'longg'][i]}/art.webp`} title={t.label.split(' ')[0].slice(0, 6)} theme={t} shape={shp} delay={i * 0.1} />
            </div>
          ))}
        </div>
      </main>
    );
  }
  const cv = q.get('v') as CardVariant | null;
  if (q.get('mode') === 'card') return <Shell><CardStage v={cv && 'ABCD'.includes(cv) ? cv : 'B'} f={(CARD_FRAMES as string[]).includes(q.get('f') ?? '') ? (q.get('f') as CardFrame) : undefined} /></Shell>;
  const cc = COLOUR_ROWS.find((r) => r.id === q.get('cc'));
  if (cc) return <Shell><ColourStage colour={cc.id} pos={q.get('p') ?? 'centre'} /></Shell>;
  if (v) return <Shell><VariantStage v={v} friend={POSITIONS.centre} once={once} /></Shell>;
  if (l && LAYOUT_KINDS.includes(l)) return <Shell><LayoutStage kind={l} pos={q.get('p') ?? 'centre'} dabs={q.get('dabs') !== '0'} once={once} /></Shell>;
  if (sheet === 'variants')
    return (
      <Sheet title="既存カットイン 16パターン (390x844 メドウ画面のモック / 友達の顔 4.3頭身)">
        {VARIANTS.map((x) => (
          <Cell key={x.id} img={`/lab/cutin-gallery/v-${x.id}.png`} head={`${x.id}  ${x.name}`} lines={[`${x.seconds}  /  ${x.sound}`, x.ja]} />
        ))}
      </Sheet>
    );
  if (sheet === 'cardfx')
    return (
      <main style={{ background: '#16181f', color: '#eee', padding: 16, font: '13px/1.5 sans-serif', width: 1330 }} data-testid="sheet">
        <h1 style={{ fontSize: 18, margin: '0 0 12px' }}>カードの出し方 6パターン: 筆 + 魔法陣 (120 / 350 / 650 / 950 / 1500 ms)</h1>
        {CARD_STYLES.map((n) => (
          <div key={n} style={{ display: 'grid', gridTemplateColumns: '240px repeat(5, 200px)', gap: 8, marginBottom: 12, alignItems: 'start' }}>
            <div><b style={{ fontSize: 15 }}>{n} {CARD_STYLE_NAME[n]}</b><div style={{ opacity: 0.85, marginTop: 6 }}>{FX_NOTES[n].motion}</div><div style={{ opacity: 0.7, marginTop: 4 }}>枠: {FX_NOTES[n].frame}</div><div style={{ opacity: 0.7, marginTop: 4 }}>音: {FX_NOTES[n].sound}</div></div>
            {FX_TIMES.map((t) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={t} src={`/lab/cutin-gallery/fx-${n}-${t}.png`} alt={`${n}-${t}`} style={{ width: 200, height: 246, borderRadius: 8, display: 'block', objectFit: 'cover', objectPosition: 'top' }} />
            ))}
          </div>
        ))}
      </main>
    );
  if (sheet === 'cards')
    return (
      <main style={{ background: '#16181f', color: '#eee', padding: 16, font: '13px/1.5 sans-serif', width: 1250 }} data-testid="sheet">
        <h1 style={{ fontSize: 18, margin: '0 0 12px' }}>タップしたときの見せ方 4案 (pop / settle / keep or dismiss / もどす)</h1>
        {CARD_NOTES.map((n) => (
          <div key={n.id} style={{ display: 'grid', gridTemplateColumns: '230px repeat(4, 240px)', gap: 8, marginBottom: 14, alignItems: 'start' }}>
            <div><b style={{ fontSize: 15 }}>{n.name}</b><div style={{ opacity: 0.85, marginTop: 6 }}>+ {n.pros}</div><div style={{ opacity: 0.85, marginTop: 6 }}>- {n.cons}</div></div>
            {(['pop', 'settle', 'keep', 'dismiss'] as const).map((fr) => (
              <figure key={fr} style={{ margin: 0 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/lab/cutin-gallery/card-${n.id}-${fr}.png`} alt={fr} style={{ width: 240, height: 520, objectFit: 'cover', borderRadius: 8, display: 'block' }} />
                <figcaption style={{ fontSize: 11, opacity: 0.7 }}>{fr}</figcaption>
              </figure>
            ))}
          </div>
        ))}
      </main>
    );
  if (sheet === 'colours')
    return (
      <Sheet title="カットイン背景の色 (同じ筆の重ね塗り・9パターン)" cols={5}>
        {COLOUR_ROWS.map((r) => (
          <Cell key={r.id} img={`/lab/cutin-gallery/c-${r.id}.png`} head={`${r.no}  ${r.id}  ${r.label}`} lines={[r.hex]} />
        ))}
      </Sheet>
    );
  if (sheet === 'layouts')
    return (
      <Sheet title="丸サムネ レイアウト L1-L3 (友達の位置: 中央 / 左はし / 上) と 筆きらきら あり・なし" cols={6}>
        {LAYOUT_KINDS.flatMap((k) =>
          Object.keys(POSITIONS).map((p) => <Cell key={k + p} img={`/lab/cutin-gallery/l-${k}-${p}.png`} head={`${LAYOUT_LABEL[k]!.id} ${LAYOUT_LABEL[k]!.name} / ${p}`} lines={p === 'centre' ? [LAYOUT_LABEL[k]!.ja] : []} />),
        )}
        <Cell img="/lab/cutin-gallery/l-follow-centre-nodabs.png" head="L1 / centre / きらきらなし" lines={['比較用: 小さな白・銀の筆のかけらを外した版']} />
      </Sheet>
    );
  return (
    <main style={{ minHeight: '100svh', background: '#16181f', color: '#eee', padding: 16, font: '14px/1.6 sans-serif' }}>
      <h1 style={{ fontSize: 18 }}>cut-in gallery (lab)</h1>
      <p style={{ maxWidth: 640 }}>おすすめ1: A-D アニメ帯 (小さく半透明に近い細い帯・約1.7秒・顔のバストアップ+タイトル・上に置ける・親指ゾーンを塞がない、色はムード/まほう=D がブルーナ世界に合う)。おすすめ2: N 筆のスラッシュ(筆UIそのもの・光らない・ただし中央を横切るので上に寄せて細くする改造が必要)。</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/lab/cutin-gallery/sheet-variants.png" alt="variants" style={{ maxWidth: '100%' }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/lab/cutin-gallery/sheet-layouts.png" alt="layouts" style={{ maxWidth: '100%' }} />
      <p><a style={{ color: '#9cf' }} href="?sheet=variants">?sheet=variants</a> / <a style={{ color: '#9cf' }} href="?sheet=layouts">?sheet=layouts</a></p>
      <ul>{VARIANTS.map((x) => <li key={x.id}><a style={{ color: '#9cf' }} href={`?v=${x.id}`}>{x.id} {x.name}</a> - {x.ja} ({x.src})</li>)}</ul>
      <ul>{LAYOUT_KINDS.map((k) => <li key={k}><a style={{ color: '#9cf' }} href={`?l=${k}`}>{LAYOUT_LABEL[k]!.id} {LAYOUT_LABEL[k]!.name}</a></li>)}</ul>
    </main>
  );
}
const Shell = ({ children }: { children: React.ReactNode }) => <main style={{ background: '#000', width: 390, height: 844 }}>{children}</main>;
const Sheet = ({ title, children, cols = 4 }: { title: string; children: React.ReactNode; cols?: number }) => (
  <main style={{ background: '#16181f', color: '#eee', padding: 16, font: '13px/1.5 sans-serif', width: cols * 300 + 16 }} data-testid="sheet">
    <h1 style={{ fontSize: 18, margin: '0 0 12px' }}>{title}</h1>
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 288px)`, gap: 12 }}>{children}</div>
  </main>
);
const Cell = ({ img, head, lines }: { img: string; head: string; lines: string[] }) => (
  <figure style={{ margin: 0 }}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={img} alt={head} style={{ width: 288, height: 624, objectFit: 'cover', objectPosition: 'top', borderRadius: 8, display: 'block' }} />
    <figcaption><b>{head}</b>{lines.map((l, i) => <div key={i} style={{ opacity: 0.8, fontSize: 11 }}>{l}</div>)}</figcaption>
  </figure>
);
