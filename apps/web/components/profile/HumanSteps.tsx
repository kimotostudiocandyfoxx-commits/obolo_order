'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { BrushPlate } from '@/components/moonchat/BrushPlate';
import { MEMBER_COLORS, MEMBER_COLOR_IDS, type MemberColorId } from '@/lib/planet/memberColor';
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { ANIMAL_JA, DEFAULT_LOOK, dpThumbUrl } from '@/lib/profile/defaultFigure';
import { LOOK_IDS, LOOK_JA, type LookId } from '@/lib/profile/looksOverlay';
import type { Crop } from '@/lib/profile/human/compose';
import { HP_FACE, prefetchHuman, useHumanCrop, useHumanFigureUrl } from '@/lib/profile/human/client';
import { CLOTH_HEX, HAIR_HEX, HUMAN_BEARD_IDS, HUMAN_CONTOURS, HUMAN_CONTOUR_JA, HUMAN_COVER_IDS, HUMAN_HAIR_IDS, HUMAN_MARKS_MAX, HUMAN_MARK_IDS, HUMAN_SKINS, hpToken, renderOf, skinHex, type HumanRender, type HumanSpec } from '@/lib/profile/human/spec';
import { FONT, colourJa, type Tokens } from './theme';
import { TAP } from './ui';
import { DpTitle, ring } from './DefaultProfileSteps';

/**
 * The steps of the HUMAN maker (PROFILE-FLOW.md "Human maker"): avatar type > skin > contour > hair > hair colour > beard > head covering > skin marks > animal ears > robe colour > look > confirm.
 * Same layout as Phase D: the big live preview of the person on top, the choices under it (the choices scroll, the preview stays), one button. Option cells are small pictures of THE PERSON BEING MADE
 * (the face window of the same compose with that one option changed), so every cell shows the member's own skin, ears and robe. Plain, few words, no emoji, no glow.
 */
export const HP_CSS = `
.hp-wrap{display:flex;flex-direction:column;flex:1;min-height:0}
.hp-step{display:flex;flex-direction:column;flex:1;min-height:0}
.hp-stage{flex:none;display:flex;justify-content:center;align-items:center;height:min(33vh,300px);position:relative}
.hp-ctl{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;padding:8px 2px 14px;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}
.hp-ctl::-webkit-scrollbar{display:none}
@media (min-width:768px){.hp-step{flex-direction:row;gap:36px;align-items:stretch}.hp-stage{flex:1.1 1 0;min-width:0;height:auto!important;min-height:0}.hp-stage>div{height:100%;max-height:100%}.hp-ctl{flex:1 1 0;min-width:0;align-self:center;max-height:100%}}
`;

export const hpRenderOf = (human: HumanSpec, colour: MemberColorId | null, look: LookId | undefined): HumanRender => renderOf(human, colour ?? 'sakura', look ?? DEFAULT_LOOK);

/** the big person: the last finished picture stays while the new one is composed (no flash), nothing is drawn before the first */
export function HpPreview({ render, label, tall = false }: { render: HumanRender | null; label?: string; tall?: boolean }) {
  const url = useHumanFigureUrl(render ? hpToken(render) : null, { preview: true });
  const [last, setLast] = useState<string | null>(null);
  useEffect(() => { if (url) setLast(url); }, [url]);
  const src = url ?? last;
  return (
    <div className="hp-stage" data-hp-preview={render ? hpToken(render) : ''} data-ready={url ? '1' : '0'} style={tall ? { height: 'min(52vh, 440px)' } : undefined}>
      <div style={{ position: 'relative', height: '100%', aspectRatio: '2 / 3', maxWidth: '100%' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src && <img src={src} alt={label ?? ''} draggable={false} data-hp-img style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', opacity: url ? 1 : 0.92, transition: 'opacity .18s' }} />}
      </div>
    </div>
  );
}

const THUMB = { w: 192, h: 168 };
/** a face-window picture of a render (the option cell's content); blank until composed */
export function HpFace({ render, round = false, crop = HP_FACE }: { render: HumanRender; round?: boolean; crop?: Crop }) {
  const url = useHumanCrop(render, crop, THUMB);
  return (
    <span aria-hidden style={{ display: 'block', width: '100%', aspectRatio: `${crop.w} / ${crop.h}`, borderRadius: round ? '50%' : 14, overflow: 'hidden', position: 'relative' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt="" draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', animation: 'pfin .2s ease-out' }} />}
    </span>
  );
}

/** one choice cell with a face picture (and an optional small caption) */
function Cell({ t, seed, on, label, onClick, render, caption, multi, crop }: { t: Tokens; seed: number; on: boolean; label: string; onClick: () => void; render: HumanRender; caption?: string; multi?: boolean; crop?: Crop }) {
  return (
    <button type="button" role={multi ? 'checkbox' : 'radio'} aria-checked={on} aria-label={label} data-opt={label} data-on={on ? '1' : '0'} onClick={onClick}
      style={{ position: 'relative', width: '100%', minWidth: TAP, minHeight: TAP, padding: 0, border: 0, background: 'none', cursor: 'pointer', WebkitTapHighlightColor: 'transparent', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      <span style={{ position: 'relative', display: 'block', width: '100%' }}>
        {on && <span aria-hidden style={{ position: 'absolute', inset: -4, borderRadius: 20, border: `4px solid ${t.ring}`, outline: `2px solid ${t.ringLine}`, pointerEvents: 'none', zIndex: 2 }} />}
        <BrushPlate seed={seed} fill={t.plate} line={t.plateLine} r={16} style={{ width: '100%', display: 'block' }}><HpFace render={render} crop={crop} /></BrushPlate>
      </span>
      {caption && <span style={{ fontFamily: FONT, fontWeight: 900, fontSize: 15, color: t.ink, letterSpacing: '.02em' }}>{caption}</span>}
    </button>
  );
}
const Grid = ({ cols, children, gap = 12, testid }: { cols: number; children: ReactNode; gap?: number; testid: string }) => (
  <div role="group" data-hp-grid={testid} style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap, width: '100%', maxWidth: 520, margin: '0 auto', padding: '6px 4px 10px', boxSizing: 'border-box' }}>{children}</div>
);

/** a row of plain colour discs (skin tones, hair colours, cloth colours); the selected one has the ring */
export function Swatches({ t, items, onPick, cols, label, testid }: { t: Tokens; items: { key: string; hex: string; label: string; on: boolean }[]; onPick: (key: string) => void; cols: number; label: string; testid: string }) {
  return (
    <div role="radiogroup" aria-label={label} data-hp-grid={testid} style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 10, justifyItems: 'center', width: '100%', maxWidth: 520, margin: '0 auto', padding: '10px 6px', boxSizing: 'border-box' }}>
      {items.map((it) => (
        <button key={it.key} type="button" role="radio" aria-checked={it.on} aria-label={it.label} data-swatch={it.key} data-on={it.on ? '1' : '0'} onClick={() => onPick(it.key)}
          style={{ position: 'relative', width: '100%', maxWidth: 52, aspectRatio: '1 / 1', minWidth: TAP - 6, padding: 0, border: 0, background: 'none', cursor: 'pointer', WebkitTapHighlightColor: 'transparent' }}>
          {it.on && <span aria-hidden style={ring(t, '50%', -4)} />}
          <span aria-hidden style={{ display: 'block', width: '100%', height: '100%', borderRadius: '50%', background: it.hex, border: `3px solid ${t.plateLine}`, boxSizing: 'border-box' }} />
        </button>
      ))}
    </div>
  );
}

/** title row: the title, and (first human step only) the one small 「おまかせ」 button */
function Head({ t, title, onRandom }: { t: Tokens; title: string; onRandom?: () => void }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
      <DpTitle t={t}>{title}</DpTitle>
      {onRandom && (
        <button type="button" data-hp-random onClick={onRandom} style={{ flex: 'none', minHeight: TAP, minWidth: TAP, padding: '0 14px', border: 0, background: 'none', cursor: 'pointer', WebkitTapHighlightColor: 'transparent' }}>
          <BrushPlate seed={55} fill={t.plate} line={t.plateLine} r={20} style={{ display: 'block' }}><span style={{ display: 'block', padding: '9px 14px', fontFamily: FONT, fontWeight: 900, fontSize: 16, color: t.plateInk }}>おまかせ</span></BrushPlate>
        </button>
      )}
    </div>
  );
}
type Common = { t: Tokens; human: HumanSpec; colour: MemberColorId | null; look: LookId | undefined };
const rOf = (c: Common, h: Partial<HumanSpec> = {}, look?: LookId) => hpRenderOf({ ...c.human, ...h }, c.colour, look ?? c.look);
/** the title, then the preview and the scrolling choices (a wide screen puts the preview beside them) */
const Body = ({ c, title, onRandom, children }: { c: Common; title: string; onRandom?: () => void; children: ReactNode }) => (
  <div className="hp-wrap" data-hp-step>
    <Head t={c.t} title={title} onRandom={onRandom} />
    <div className="hp-step">
      <HpPreview render={rOf(c)} label={title} />
      <div className="hp-ctl" data-hp-ctl>{children}</div>
    </div>
  </div>
);

// ---- 0. the avatar type ---------------------------------------------------------------------------------------------------------------
export function DpTypeStep({ t, kind, animal, human, colour, look, onPick }: { t: Tokens; kind: 'animal' | 'human' | null; animal: (typeof PROFILE_ANIMAL_IDS)[number] | null; human: HumanSpec | null; colour: MemberColorId | null; look: LookId | undefined; onPick: (k: 'animal' | 'human') => void }) {
  const a = animal ?? 'dog';
  const spec = human ?? ({ v: 1, skin: 3, contour: 'round', hair: { id: 'hair-short', c: 1 }, facial: null, cover: null, marks: [], ears: 'dog' } as HumanSpec);
  const r = hpRenderOf(spec, colour ?? 'sakura', look);
  const url = useHumanFigureUrl(hpToken(r));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }} data-type-step>
      <DpTitle t={t}>どちらに する？</DpTitle>
      <div role="radiogroup" aria-label="すがた" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14, width: '100%', maxWidth: 520, margin: 'auto auto', padding: '4px 2px 18px', alignItems: 'stretch' }}>
        {([['animal', 'どうぶつ', dpThumbUrl(a)], ['human', 'にんげん', url]] as const).map(([k, label, src], i) => {
          const on = kind === k;
          return (
            <button key={k} type="button" role="radio" aria-checked={on} aria-label={label} data-type={k} data-on={on ? '1' : '0'} onClick={() => onPick(k)}
              style={{ position: 'relative', padding: 0, border: 0, background: 'none', cursor: 'pointer', WebkitTapHighlightColor: 'transparent', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, minHeight: TAP }}>
              <span style={{ position: 'relative', display: 'block', width: '100%' }}>
                {on && <span aria-hidden style={{ position: 'absolute', inset: -4, borderRadius: 26, border: `4px solid ${t.ring}`, outline: `2px solid ${t.ringLine}`, pointerEvents: 'none', zIndex: 2 }} />}
                <BrushPlate seed={60 + i} fill={t.plate} line={t.plateLine} r={24} style={{ width: '100%', display: 'block' }}>
                  <span style={{ display: 'block', width: '100%', aspectRatio: '3 / 4', position: 'relative', overflow: 'hidden', borderRadius: 22 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {src && <img src={src} alt="" draggable={false} style={{ position: 'absolute', left: '-6%', top: '2%', width: '112%', height: '112%', objectFit: 'contain' }} />}
                  </span>
                </BrushPlate>
              </span>
              <span style={{ fontFamily: FONT, fontWeight: 900, fontSize: 22, color: t.ink, letterSpacing: '.02em' }}>{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---- 1. skin ----------------------------------------------------------------------------------------------------------------------------
export function HpSkinStep({ c, onPatch, onRandom }: { c: Common; onPatch: (p: Partial<HumanSpec>) => void; onRandom: () => void }) {
  return (
    <Body c={c} title="はだの いろ" onRandom={onRandom}>
      <Swatches t={c.t} cols={6} label="はだの いろ" testid="skin" items={Array.from({ length: HUMAN_SKINS }, (_, i) => ({ key: String(i), hex: skinHex(i), label: `はだ ${i + 1}`, on: c.human.skin === i }))} onPick={(k) => onPatch({ skin: Number(k) })} />
    </Body>
  );
}
// ---- 2. contour ---------------------------------------------------------------------------------------------------------------------------
export function HpContourStep({ c, onPatch }: { c: Common; onPatch: (p: Partial<HumanSpec>) => void }) {
  useEffect(() => { for (const k of HUMAN_CONTOURS) prefetchHuman(rOf(c, { contour: k })); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once: the three heads warm up
  return (
    <Body c={c} title="かおの かたち">
      <Grid cols={3} gap={14} testid="contour">
        {HUMAN_CONTOURS.map((k, i) => <Cell key={k} t={c.t} seed={100 + i} on={c.human.contour === k} label={HUMAN_CONTOUR_JA[k]} caption={HUMAN_CONTOUR_JA[k]} render={rOf(c, { contour: k })} onClick={() => onPatch({ contour: k })} />)}
      </Grid>
    </Body>
  );
}
// ---- 3. hair ------------------------------------------------------------------------------------------------------------------------------
export const HAIR_JA: Record<string, string> = { 'hair-bob': 'ボブ', 'hair-boxbraids': 'ボックスブレイズ', 'hair-braids': 'みつあみ', 'hair-bun': 'おだんご', 'hair-buzz': 'ぼうず', 'hair-cornrows': 'コーンロウ', 'hair-curls': 'アフロ', 'hair-elder': 'うすい かみ', 'hair-fade': 'フェード', 'hair-locs': 'ドレッド', 'hair-long': 'ロング', 'hair-pixie': 'ピクシー', 'hair-ponytail': 'ポニーテール', 'hair-puffs': 'アフロパフ', 'hair-short': 'ショート', 'hair-spacebuns': 'ツインおだんご', 'hair-twintails': 'ツインテール', 'hair-twists': 'ツイスト', 'hair-undercut': 'ツーブロック', 'hair-wavy': 'ウェーブ' };
export function HpHairStep({ c, onPatch }: { c: Common; onPatch: (p: Partial<HumanSpec>) => void }) {
  const cur = c.human.hair; const col = cur?.c ?? 1;
  return (
    <Body c={c} title="かみがた">
      <Grid cols={4} gap={10} testid="hair">
        <Cell t={c.t} seed={110} on={!cur} label="なし" render={rOf(c, { hair: null, cover: null })} onClick={() => onPatch({ hair: null })} />
        {HUMAN_HAIR_IDS.map((id, i) => <Cell key={id} t={c.t} seed={111 + i} on={cur?.id === id} label={HAIR_JA[id]} render={rOf(c, { hair: { id, c: col }, cover: null })} onClick={() => onPatch({ hair: { id, c: col } })} />)}
      </Grid>
    </Body>
  );
}
export function HpHairColourStep({ c, onPatch }: { c: Common; onPatch: (p: Partial<HumanSpec>) => void }) {
  return (
    <Body c={c} title="かみの いろ">
      <Swatches t={c.t} cols={7} label="かみの いろ" testid="haircolour" items={HAIR_HEX.map((hex, i) => ({ key: String(i), hex, label: `かみ ${i + 1}`, on: c.human.hair?.c === i }))} onPick={(k) => c.human.hair && onPatch({ hair: { id: c.human.hair.id, c: Number(k) } })} />
    </Body>
  );
}
// ---- 4. beard -------------------------------------------------------------------------------------------------------------------------------
export const BEARD_JA: Record<string, string> = { 'beard-chinstrap': 'あごひも', 'beard-full': 'ふつうの ひげ', 'beard-goatee': 'やぎひげ', 'beard-handlebar': 'カイゼル', 'beard-long': 'ながい ひげ', 'beard-moustache': 'くちひげ', 'beard-mutton': 'もみあげ', 'beard-stubble': 'みじかい ひげ' };
export function HpBeardStep({ c, onPatch }: { c: Common; onPatch: (p: Partial<HumanSpec>) => void }) {
  const cur = c.human.facial;
  return (
    <Body c={c} title="ひげ">
      <Grid cols={3} gap={12} testid="beard">
        <Cell t={c.t} seed={140} on={!cur} label="なし" render={rOf(c, { facial: null })} onClick={() => onPatch({ facial: null })} />
        {HUMAN_BEARD_IDS.map((id, i) => <Cell key={id} t={c.t} seed={141 + i} on={cur?.id === id} label={BEARD_JA[id]} render={rOf(c, { facial: { id, c: 'same' } })} onClick={() => onPatch({ facial: { id, c: 'same' } })} />)}
      </Grid>
    </Body>
  );
}
// ---- 5. head covering ---------------------------------------------------------------------------------------------------------------------
export const COVER_JA: Record<string, string> = { 'cover-bandana': 'バンダナ', 'cover-beanie': 'ニットぼう', 'cover-beret': 'ベレーぼう', 'cover-cap': 'キャップ', 'cover-headband': 'ヘアバンド', 'cover-skullcap': 'キッパー', hijab: 'ヒジャブ', turban: 'ターバン' };
export function HpCoverStep({ c, onPatch }: { c: Common; onPatch: (p: Partial<HumanSpec>) => void }) {
  const cur = c.human.cover; const col = cur?.c ?? 'robe';
  return (
    <Body c={c} title="かぶりもの">
      <Grid cols={3} gap={12} testid="cover">
        <Cell t={c.t} seed={160} on={!cur} label="なし" render={rOf(c, { cover: null })} onClick={() => onPatch({ cover: null })} />
        {HUMAN_COVER_IDS.map((id, i) => <Cell key={id} t={c.t} seed={161 + i} on={cur?.id === id} label={COVER_JA[id]} render={rOf(c, { cover: { id, c: col } })} onClick={() => onPatch({ cover: { id, c: col } })} />)}
      </Grid>
      {cur && (
        <Swatches t={c.t} cols={7} label="ぬのの いろ" testid="covercolour" items={[{ key: 'robe', hex: MEMBER_COLORS[c.colour ?? 'sakura'].hex, label: 'ローブと おなじ', on: cur.c === 'robe' }, ...CLOTH_HEX.map((hex, i) => ({ key: String(i), hex, label: `ぬの ${i + 1}`, on: cur.c === i }))]} onPick={(k) => onPatch({ cover: { id: cur.id, c: k === 'robe' ? 'robe' : Number(k) } })} />
      )}
    </Body>
  );
}
// ---- 6. skin marks (several) ----------------------------------------------------------------------------------------------------------------
/** the marks are small: their cells zoom in on the cheeks and nose */
const MARK_CROP: Crop = { x: 276, y: 290, w: 472, h: 413 };
export const MARK_JA: Record<string, string> = { 'mark-agelines': 'しわ', 'mark-birthmark': 'あざ', 'mark-freckles': 'そばかす', 'mark-moles': 'ほくろ', 'mark-vitiligo': 'しろまだら' };
export function HpMarksStep({ c, onPatch }: { c: Common; onPatch: (p: Partial<HumanSpec>) => void }) {
  const cur = c.human.marks;
  const toggle = (id: (typeof HUMAN_MARK_IDS)[number]) => onPatch({ marks: cur.includes(id) ? cur.filter((m) => m !== id) : cur.length >= HUMAN_MARKS_MAX ? cur : [...cur, id] });
  return (
    <Body c={c} title="はだの もよう">
      <Grid cols={3} gap={12} testid="marks">
        <Cell t={c.t} seed={180} on={cur.length === 0} label="なし" render={rOf(c, { marks: [] })} crop={MARK_CROP} onClick={() => onPatch({ marks: [] })} />
        {HUMAN_MARK_IDS.map((id, i) => <Cell key={id} t={c.t} seed={181 + i} multi crop={MARK_CROP} on={cur.includes(id)} label={MARK_JA[id]} caption={MARK_JA[id]} render={rOf(c, { marks: [id] })} onClick={() => toggle(id)} />)}
      </Grid>
    </Body>
  );
}
// ---- 7. animal ears (required) --------------------------------------------------------------------------------------------------------------
export function HpEarsStep({ c, onEars }: { c: Common; onEars: (id: HumanSpec['ears']) => void }) {
  return (
    <Body c={c} title="どうぶつの みみ">
      <Grid cols={4} gap={10} testid="ears">
        {PROFILE_ANIMAL_IDS.map((a, i) => <Cell key={a} t={c.t} seed={200 + i} on={c.human.ears === a} label={ANIMAL_JA[a]} render={rOf(c, { ears: a })} onClick={() => onEars(a)} />)}
      </Grid>
    </Body>
  );
}
// ---- 8. robe colour ----------------------------------------------------------------------------------------------------------------------------
export function HpRobeStep({ c, onColour }: { c: Common; onColour: (id: MemberColorId) => void }) {
  const cur = c.colour ?? 'sakura';
  return (
    <Body c={c} title="いろを えらぼう">
      <p data-dp-caption style={{ margin: '2px 0 0', textAlign: 'center', fontFamily: FONT, fontWeight: 700, fontSize: 16, color: c.t.sub, minHeight: 24 }}>{colourJa(cur)}</p>
      <div role="radiogroup" aria-label="いろ" data-colours style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12, justifyItems: 'center', width: '100%', maxWidth: 520, margin: '0 auto', padding: '8px 4px 10px' }}>
        {MEMBER_COLOR_IDS.map((id) => {
          const on = id === cur;
          return (
            <button key={id} type="button" role="radio" aria-checked={on} aria-label={colourJa(id)} data-colour={id} data-on={on ? '1' : '0'} onClick={() => onColour(id)}
              style={{ position: 'relative', width: '100%', maxWidth: 62, aspectRatio: '1 / 1', minWidth: TAP, padding: 0, border: 0, background: 'none', cursor: 'pointer', WebkitTapHighlightColor: 'transparent' }}>
              {on && <span aria-hidden style={ring(c.t)} />}
              <span aria-hidden style={{ display: 'block', width: '100%', height: '100%', borderRadius: '50%', background: MEMBER_COLORS[id].hex, border: `3px solid ${c.t.plateLine}`, boxSizing: 'border-box' }} />
            </button>
          );
        })}
      </div>
    </Body>
  );
}
// ---- 9. look -----------------------------------------------------------------------------------------------------------------------------------
export function HpLookStep({ c, onLook }: { c: Common; onLook: (l: LookId) => void }) {
  const cur = c.look ?? DEFAULT_LOOK;
  return (
    <Body c={c} title="かおを えらぼう">
      <Grid cols={3} gap={12} testid="looks">
        {LOOK_IDS.map((l, i) => <Cell key={l} t={c.t} seed={220 + i} on={cur === l} label={LOOK_JA[l]} caption={LOOK_JA[l]} render={rOf(c, {}, l)} onClick={() => onLook(l)} />)}
      </Grid>
    </Body>
  );
}

// ---- confirm + done -------------------------------------------------------------------------------------------------------------------------------
export function HpConfirm({ t, name, render, err }: { t: Tokens; name: string; render: HumanRender; err: string | null }) {
  const c: Common = { t, human: render, colour: render.robe, look: render.look };
  return (
    <div className="hp-wrap" data-hp-step data-hp-confirm>
      <DpTitle t={t}>これで いい？</DpTitle>
      <div className="hp-step">
      <HpPreview render={rOf(c)} label={name} />
      <div className="hp-ctl" data-summary style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <BrushPlate seed={70} fill={t.plate} line={t.plateLine} r={24} style={{ minHeight: 72 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '10px 16px' }}>
            <span style={{ width: 56, flex: 'none' }}><HpFace render={render} round /></span>
            <span data-summary-name style={{ fontFamily: FONT, fontWeight: 900, fontSize: 22, color: t.plateInk, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
            <span aria-label={colourJa(render.robe)} style={{ width: 34, height: 34, borderRadius: '50%', background: MEMBER_COLORS[render.robe].hex, border: `3px solid ${t.plateLine}`, boxSizing: 'border-box', flex: 'none' }} />
          </div>
        </BrushPlate>
        <p data-summary-detail style={{ margin: '0 6px', fontFamily: FONT, fontWeight: 700, fontSize: 16, color: t.sub }}>にんげん ・ {ANIMAL_JA[render.ears]} ・ {colourJa(render.robe)} ・ {LOOK_JA[render.look]}</p>
        {err && <p role="alert" data-error style={{ margin: '0 4px', fontFamily: FONT, fontWeight: 700, fontSize: 15, color: t.ink }}>{err}</p>}
      </div>
      </div>
    </div>
  );
}
export function HpDone({ t, name, render }: { t: Tokens; name: string; render: HumanRender }) {
  const c: Common = { t, human: render, colour: render.robe, look: render.look };
  return (
    <div data-done style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <DpTitle t={t}>{`ようこそ、${name}`}</DpTitle>
      <HpPreview render={rOf(c)} label={name} tall />
    </div>
  );
}