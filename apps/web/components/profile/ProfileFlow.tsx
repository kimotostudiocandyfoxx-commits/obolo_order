'use client';

import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { Carousel } from './Carousel';
import { ListsCtx, pickLists, useLists, type ListIds } from './lists';
import { FaceCrop, MaskArt, type Acc } from './Glasses';
import { MASKS, maskJa, type MaskId } from '@/lib/profile/masks';
import { GLASSES, glassesJa, type GlassesId } from '@/lib/profile/glasses';
import { BrushPlate } from '@/components/moonchat/BrushPlate';
import { MEMBER_COLORS, MEMBER_COLOR_IDS, type MemberColorId } from '@/lib/planet/memberColor';
import { ROBE_STYLES, type RobeStyle } from '@/lib/memberColor/robeRecolour';
import type { McSpec } from '@/lib/memberColor/previewFlag';
import { ANIMALS, animalJa, animalUrl, type AnimalId } from '@/lib/profile/animals';
import { FACE_PHOTO_ENABLED } from '@/lib/profile/flags';
import { stepsFor, canAdvance, checkName, avatarKinds, foreheadAllowed, graphemes, normalizeName, initialDraft, photoAllowed, reduce, tierNeedsGuardianBox, tierOf, toInput, NAME_MAX, type Draft } from '@/lib/profile/flow';
import { birthYears, tierFromBirth, type AgeTier } from '@/lib/profile/tier';
import type { Profile, ProfileAdapter } from '@/lib/profile/adapter';
import { Backdrop, Disc, Figure, MoonDots, PlateButton, TAP } from './ui';
import { FONT, PLANET_OF, TOKENS, colourJa, discUrl, type Look, type Tokens } from './theme';
import { rulesOf } from '@/lib/profile/tier';

/**
 * The profile creation screen (owner 2026-12-22): name > birth year-month > face (photo, or a mask / animal) > member colour > robe style > confirm.
 * Few decisions, one per screen, big targets (>= 44 px), brush plates like the Moon chat. Spec: design/spec/moon-core/PROFILE-FLOW.md.
 * State logic lives in lib/profile/flow.ts (pure, tested); the server side is lib/profile/adapter.ts (mock today).
 * A face photo is held only as an object URL in this component (memory); it is never uploaded or processed (lib/profile/flags.ts).
 */
export type ProfileFlowProps = {
  adapter: ProfileAdapter;
  look?: Look;
  /** the clock (tests and stills fix it) */
  now?: Date;
  /** start from a prepared draft (the lab stills) */
  initial?: Partial<Draft>;
  /** show the photo choice (the server's permissions.facePhoto; the lab turns it on to show the UI) */
  showPhoto?: boolean;
  /** the menus to offer (ids; default = everything drawn); the screens render whatever is listed */
  lists?: ListIds;
  /** show the small "test only" notes (lab) */
  labNotes?: boolean;
  onDone?: (p: Profile) => void;
};

const CSS = `
.pf-root{position:fixed;inset:0;display:flex;flex-direction:column;overflow:hidden;-webkit-text-size-adjust:100%}
.pf-col{position:relative;z-index:1;display:flex;flex-direction:column;flex:1;min-height:0;width:100%;max-width:560px;margin:0 auto;padding:max(10px,env(safe-area-inset-top)) 18px max(16px,env(safe-area-inset-bottom))}
.pf-head{display:grid;grid-template-columns:${TAP}px 1fr ${TAP}px;align-items:center;height:${TAP + 4}px;flex:none}
.pf-body{flex:1;min-height:0;display:flex;flex-direction:column;overflow-y:auto;overflow-x:hidden;padding:6px 2px 8px}
.pf-car::-webkit-scrollbar{display:none}
.pf-foot{flex:none;padding-top:8px}
.pf-split{display:flex;flex-direction:column;flex:1;min-height:0;align-items:center}
.pf-fig{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;width:100%}
.pf-fig>*{max-height:100%}
@media (min-width:768px){
  .pf-col{max-width:880px;padding-left:40px;padding-right:40px}
  .pf-split{flex-direction:row;gap:36px;align-items:center}
  .pf-split>.pf-fig{flex:1.1;height:100%}
  .pf-split>.pf-ctl{flex:1}
  .pf-title{font-size:34px!important}
}
@media (prefers-reduced-motion:no-preference){.pf-step{animation:pfin .22s ease-out}}
@keyframes pfin{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.pf-root input,.pf-root select{font-family:inherit}
`;

function useWide() {
  const [w, setW] = useState(false);
  useEffect(() => { const f = () => setW(window.innerWidth >= 768); f(); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  return w;
}
const mixHex = (a: string, b: string, k: number) => { const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
const lensOf = (c: MemberColorId | null) => (c ? mixHex('#2a2350', MEMBER_COLORS[c].hex, 0.22) : '#2a2350');

/** what the figure wears for a draft (a mask covers the face; a face wears glasses + ears) */
const accOf = (d: Draft): Acc | null => d.face?.kind === 'mask' ? { mask: d.face.id } : d.face?.kind === 'photo' ? { glasses: d.glasses, wear: d.glassesWear, ears: d.ears, lens: lensOf(d.colour) } : null;

const Title = ({ t, children, sub }: { t: Tokens; children: ReactNode; sub?: ReactNode }) => (
  <div style={{ textAlign: 'left', padding: '6px 4px 14px' }}>
    <h1 className="pf-title" style={{ margin: 0, fontFamily: FONT, fontWeight: 900, fontSize: 28, lineHeight: 1.25, color: t.ink, letterSpacing: '.02em' }}>{children}</h1>
    {sub && <p style={{ margin: '8px 0 0', fontFamily: FONT, fontWeight: 500, fontSize: 15, lineHeight: 1.5, color: t.sub }}>{sub}</p>}
  </div>
);
const Note = ({ t, children, color }: { t: Tokens; children: ReactNode; color?: string }) => <p style={{ margin: '10px 4px 0', fontFamily: FONT, fontWeight: 500, fontSize: 14, lineHeight: 1.5, color: color ?? t.sub }}>{children}</p>;

export function ProfileFlow({ adapter, look = 'night', now, initial, labNotes = false, showPhoto = false, lists, onDone }: ProfileFlowProps) {
  const t = TOKENS[look];
  const [d, dispatch] = useReducer(reduce, undefined, () => ({ ...initialDraft(), ...initial }));
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoErr, setPhotoErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<Profile | null>(null);
  const urlRef = useRef<string | null>(null);
  urlRef.current = photoUrl;
  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  const tier = tierOf(d, now);
  const canPhoto = showPhoto && photoAllowed(d, now);
  const dropPhoto = useCallback(() => { setPhotoUrl((u) => { if (u) URL.revokeObjectURL(u); return null; }); dispatch({ t: 'photoTaken', taken: false }); }, []);
  // a photo choice that lost its right (younger birth) frees the picture too
  useEffect(() => { if (!canPhoto && photoUrl) setPhotoUrl((u) => { if (u) URL.revokeObjectURL(u); return null; }); }, [canPhoto, photoUrl]);

  const onFile = (f: File | undefined | null) => {
    if (!f) return;
    if (!/^image\//.test(f.type) || f.size > 20 * 1024 * 1024) { setPhotoErr('がぞうを えらんでね'); return; }
    setPhotoErr(null);
    setPhotoUrl((u) => { if (u) URL.revokeObjectURL(u); return URL.createObjectURL(f); }); // memory only: no upload, no storage
    dispatch({ t: 'photoTaken', taken: true });
  };

  const spec: McSpec | null = d.colour ? { color: d.colour, style: d.robe } : null;
  const steps = stepsFor(d, now);
  const stepIdx = Math.max(0, steps.indexOf(d.step));
  const wide = useWide();
  const go = () => dispatch({ t: 'next', now });
  const back = () => dispatch({ t: 'back' });

  const submit = async () => {
    const input = toInput(d, now);
    if (!input || saving) return;
    setSaving(true); setErr(null);
    const r = await adapter.put(input);
    setSaving(false);
    if (!r.ok) { setErr(r.error.code === 'NETWORK' ? 'うまく とどかなかったよ。もういちど おしてね' : r.error.code === 'FEATURE_DISABLED' ? 'まだ つくれないよ。もうすこし まってね' : r.error.field === 'displayName' ? 'この なまえは つかえないよ。かえてみてね' : 'うまく できなかったよ。まえに もどって みてね'); return; }
    if (urlRef.current) { URL.revokeObjectURL(urlRef.current); setPhotoUrl(null); } // the picture is dropped now
    setDone(r.value);
    onDone?.(r.value);
  };

  const L = useMemo(() => pickLists(lists), [lists]);
  return (
    <ListsCtx.Provider value={L}>
    <div className="pf-root" data-profile-flow data-look={look} data-step={done ? 'done' : d.step} style={{ background: t.bg, color: t.ink, fontFamily: FONT }}>
      <style>{CSS}</style>
      <Backdrop t={t} />
      <div className="pf-col">
        <div className="pf-head">
          {!done && stepIdx > 0 ? (
            <button type="button" onClick={back} aria-label="もどる" data-back style={{ width: TAP, height: TAP, border: 0, background: 'none', padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden><path d="M16 4 7 13l9 9" fill="none" stroke={t.ink} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          ) : <span />}
          {!done ? <MoonDots t={t} step={stepIdx} total={steps.length} /> : <span />}
          <span />
        </div>

        <div className="pf-body" key={done ? 'done' : d.step}>
          <div className="pf-step" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
            {done ? <Done t={t} p={done} /> : d.step === 'name' ? <NameStep t={t} d={d} dispatch={dispatch} /> : d.step === 'birth' ? <BirthStep t={t} d={d} dispatch={dispatch} now={now} />
              : d.step === 'face' ? <FaceStep t={t} d={d} dispatch={dispatch} canPhoto={canPhoto} showPhoto={showPhoto} photoUrl={photoUrl} photoErr={photoErr} onFile={onFile} onDrop={dropPhoto} labNotes={labNotes} now={now} wide={wide} />
              : d.step === 'ears' ? <EarsStep t={t} d={d} dispatch={dispatch} wide={wide} />
              : d.step === 'colour' ? <ColourStep t={t} d={d} dispatch={dispatch} wide={wide} />
              : d.step === 'glasses' ? <GlassesStep t={t} d={d} dispatch={dispatch} now={now} wide={wide} />
              : <ConfirmStep t={t} d={d} spec={spec} tier={tier} photoUrl={photoUrl} err={err} />}
          </div>
        </div>

        <div className="pf-foot">
          {done ? (
            <PlateButton t={t} seed={91} onClick={() => onDone?.(done)} data-cta="start">つきへ いく</PlateButton>
          ) : d.step === 'confirm' ? (
            <PlateButton t={t} seed={90} disabled={saving || !canAdvance(d, now)} onClick={submit} data-cta="create">{saving ? 'ちょっと まってね' : 'これで はじめる'}</PlateButton>
          ) : (
            <PlateButton t={t} seed={80 + stepIdx} disabled={!canAdvance(d, now)} onClick={go} data-cta="next">つぎへ</PlateButton>
          )}
        </div>
      </div>
    </div>
    </ListsCtx.Provider>
  );
}

type SP = { t: Tokens; d: Draft; dispatch: (a: Parameters<typeof reduce>[1]) => void };

/* ---------- 1. name ---------- */
function NameStep({ t, d, dispatch }: SP) {
  const c = checkName(d.name);
  const len = graphemes(normalizeName(d.name));
  return (
    <>
      <Title t={t} sub="みんなに みえる なまえだよ">なまえを おしえてね</Title>
      <BrushPlate seed={3} fill={t.plate} line={t.plateLine} r={24} style={{ height: 66 }}>
        <input data-name aria-label="なまえ" value={d.name} onChange={(e) => dispatch({ t: 'name', v: e.target.value })} placeholder="なまえ" maxLength={NAME_MAX + 4} autoComplete="nickname" autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="next"
          style={{ width: '100%', height: 66, boxSizing: 'border-box', padding: '0 22px', border: 0, background: 'none', outline: 'none', fontSize: 24, fontWeight: 700, color: t.plateInk, textAlign: 'left' }} />
      </BrushPlate>
      <Note t={t} color={!c.ok && c.reason !== 'name_empty' ? t.ink : undefined}>{!c.ok && c.reason === 'name_too_long' ? `${NAME_MAX}もじまでだよ` : !c.ok && c.reason === 'name_reserved' ? 'この なまえは つかえないよ' : !c.ok && c.reason !== 'name_empty' ? 'つかえない もじが あるよ' : `${Math.min(len, 99)} / ${NAME_MAX}`}</Note>
    </>
  );
}

/* ---------- 2. birth year + month ---------- */
const TIER_LINE: Record<AgeTier, string> = { elementary: 'いまは つきで あそぼう', junior_high: 'つきと わくせいに いけるよ', high_school: 'ぜんぶの ばしょに いけるよ', adult: 'ぜんぶの ばしょに いけるよ' };
function BirthStep({ t, d, dispatch, now }: SP & { now?: Date }) {
  const years = useMemo(() => birthYears(now), [now]);
  const chk = tierFromBirth(d.birthYear, d.birthMonth, now);
  const sel = (seed: number, value: number | null, onChange: (n: number | null) => void, items: number[], unit: string, label: string, width: string) => (
    <BrushPlate seed={seed} fill={t.plate} line={t.plateLine} r={24} style={{ height: 66, width }}>
      <select aria-label={label} value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} data-birth={label}
        style={{ appearance: 'none', WebkitAppearance: 'none', width: '100%', height: 66, boxSizing: 'border-box', padding: '0 34px 0 20px', border: 0, background: 'none', outline: 'none', fontFamily: FONT, fontSize: 22, fontWeight: 700, color: value == null ? '#8a84a8' : t.plateInk, borderRadius: 24 }}>
        <option value="">{label}</option>
        {items.map((n) => <option key={n} value={n}>{n}{unit}</option>)}
      </select>
      <svg aria-hidden width="18" height="18" viewBox="0 0 18 18" style={{ position: 'absolute', right: 16, top: 24, pointerEvents: 'none' }}><path d="M3 6l6 6 6-6" fill="none" stroke={t.plateInk} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </BrushPlate>
  );
  const why = !chk.ok && d.birthYear != null && d.birthMonth != null ? (chk.reason === 'birth_future' ? 'まだ こない ひづけだよ' : chk.reason === 'birth_too_young' ? 'もうすこし おおきくなったら またね' : 'もういちど みてみてね') : null;
  return (
    <>
      <Title t={t} sub="としに あわせて あそべる ばしょが きまるよ">うまれた とし と つき</Title>
      <div style={{ display: 'flex', gap: 12 }}>
        {sel(5, d.birthYear, (n) => dispatch({ t: 'birth', year: n, month: d.birthMonth }), years, 'ねん', 'とし', '58%')}
        {sel(6, d.birthMonth, (n) => dispatch({ t: 'birth', year: d.birthYear, month: n }), Array.from({ length: 12 }, (_, i) => i + 1), 'がつ', 'つき', '42%')}
      </div>
      {chk.ok && <Note t={t} color={t.ink}><span data-tier={chk.tier}>{TIER_LINE[chk.tier]}</span></Note>}
      {why && <Note t={t} color={t.ink}>{why}</Note>}
      <Note t={t}>ひづけは きかないよ。としと つきだけ。</Note>
    </>
  );
}

/* ---------- 3. face ---------- */
const AnimalSlide = ({ t, id, active }: { t: Tokens; id: AnimalId; active: boolean }) => (
  <BrushPlate seed={30 + ANIMALS.findIndex((a) => a.id === id)} fill={t.plate} line={t.plateLine} r={999} style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%' }}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={animalUrl(id)} alt={animalJa(id)} draggable={false} data-animal={id} data-on={active ? '1' : '0'} style={{ width: '86%', height: '86%', objectFit: 'contain' }} />
  </BrushPlate>
);
/** the animal carousel (face step and planet-mask step) */
function AnimalCarousel({ t, value, onPick, wide, label }: { t: Tokens; value: AnimalId | null; onPick: (id: AnimalId) => void; wide: boolean; label: string }) {
  const L = useLists(); const ANIMALS = L.animals;
  const idx = Math.max(0, ANIMALS.findIndex((a) => a.id === value));
  useEffect(() => { if (!value) onPick(ANIMALS[0].id); }, [value, onPick]);
  const size = wide ? 300 : 232;
  return (
    <div style={{ margin: 'auto 0' }}>
      <Carousel label={label} ink={t.ink} count={ANIMALS.length} index={idx} onIndex={(i) => onPick(ANIMALS[i].id)} size={size} gap={wide ? 22 : 14} render={(i, a) => <AnimalSlide t={t} id={ANIMALS[i].id} active={a} />} />
      <p data-picked style={{ margin: '2px 0 0', textAlign: 'center', fontFamily: FONT, fontWeight: 900, fontSize: 22, color: t.ink }}>{animalJa(ANIMALS[idx].id)}</p>
    </div>
  );
}

function MaskCarousel({ t, value, onPick, wide }: { t: Tokens; value: MaskId | null; onPick: (id: MaskId) => void; wide: boolean }) {
  const L = useLists(); const MASKS = L.masks;
  const idx = Math.max(0, MASKS.findIndex((m) => m.id === value));
  useEffect(() => { if (!value) onPick(MASKS[0].id); }, [value, onPick]);
  const size = wide ? 300 : 232;
  return (
    <div style={{ margin: 'auto 0', width: '100%' }}>
      <Carousel label="おめん" ink={t.ink} count={MASKS.length} index={idx} onIndex={(i) => onPick(MASKS[i].id)} size={size} gap={wide ? 22 : 14}
        render={(i) => (
          <BrushPlate seed={120 + i} fill={t.plate} line={t.plateLine} r={999} style={{ width: '100%', height: '100%', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <MaskArt id={MASKS[i].id} size={size * 0.9} />
          </BrushPlate>
        )} />
      <p data-picked style={{ margin: '2px 0 0', textAlign: 'center', fontFamily: FONT, fontWeight: 900, fontSize: 22, color: t.ink }}>{maskJa(MASKS[idx].id)}</p>
    </div>
  );
}

const MODE_JA = { photo: 'しゃしん', animal: 'どうぶつ', mask: 'おめん' } as const;
function FaceStep({ t, d, dispatch, canPhoto, showPhoto, photoUrl, photoErr, onFile, onDrop, labNotes, now, wide }: SP & { canPhoto: boolean; showPhoto: boolean; photoUrl: string | null; photoErr: string | null; onFile: (f: File | null | undefined) => void; onDrop: () => void; labNotes: boolean; now?: Date; wide: boolean }) {
  const L = useLists(); const ANIMALS = L.animals; const MASKS = L.masks;
  const kinds = avatarKinds(d, showPhoto, now);
  const mode = d.face && kinds.includes(d.face.kind) ? d.face.kind : kinds[0];
  const cam = useRef<HTMLInputElement>(null), lib = useRef<HTMLInputElement>(null);
  const f = d.face?.kind === 'photo' ? d.face : null;
  const box = showPhoto && tierNeedsGuardianBox(d, now);
  const tier = tierOf(d, now);
  const pickA = useCallback((id: AnimalId) => dispatch({ t: 'animal', id }), [dispatch]);
  const pickM = useCallback((id: MaskId) => dispatch({ t: 'mask', id }), [dispatch]);
  const sub = canPhoto ? undefined : box ? 'チェックを いれると しゃしんも つかえるよ' : 'おおきくなったら しゃしんも つかえるよ';
  const setMode = (m: 'photo' | 'animal' | 'mask') => { if (m === 'photo') { dispatch({ t: 'photoMode' }); dispatch({ t: 'photoTaken', taken: !!photoUrl }); } else if (m === 'animal') dispatch({ t: 'animal', id: ANIMALS[0].id }); else dispatch({ t: 'mask', id: MASKS[0].id }); };
  return (
    <>
      <Title t={t} sub={sub}>{canPhoto ? 'かおを きめよう' : 'おめんを えらぼう'}</Title>
      {box && (
        <label data-guardian style={{ display: 'flex', gap: 12, alignItems: 'center', minHeight: TAP + 4, cursor: 'pointer', fontFamily: FONT, fontWeight: 700, fontSize: 16, lineHeight: 1.4, color: t.ink, padding: '0 4px 12px' }}>
          <input type="checkbox" checked={d.guardian} onChange={(e) => dispatch({ t: 'guardian', v: e.target.checked })} style={{ width: 30, height: 30, flex: 'none', accentColor: '#ffb35c' }} />
          <span>おうちの人に ゆるしを もらっています</span>
        </label>
      )}
      {kinds.length > 1 && (
        <div role="group" aria-label="かおの つくりかた" style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
          {kinds.map((m, i) => (
            <BrushPlate key={m} as="button" seed={20 + i} fill={mode === m ? t.ring : t.plate} line={t.plateLine} r={24} aria-pressed={mode === m} data-mode={m} onClick={() => setMode(m)}
              style={{ flex: 1, minHeight: 52, background: 'none', border: 0, fontFamily: FONT, fontWeight: 900, fontSize: 17, color: t.plateInk, cursor: 'pointer' }}>
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 52 }}>{MODE_JA[m]}</span>
            </BrushPlate>
          ))}
        </div>
      )}

      {mode === 'mask' ? (
        <MaskCarousel t={t} value={d.face?.kind === 'mask' ? d.face.id : null} onPick={pickM} wide={wide} />
      ) : mode === 'animal' ? (
        <AnimalCarousel t={t} value={d.face?.kind === 'animal' ? d.face.id : null} onPick={pickA} wide={wide} label="どうぶつ" />
      ) : (
        <div data-photo-panel style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
          <div style={{ position: 'relative', width: 176, height: 176, flex: 'none' }}>
            <BrushPlate seed={41} fill={photoUrl ? t.plate : 'rgba(255,246,222,.12)'} line={t.ink} dashed={photoUrl ? undefined : '10 9'} r={88} style={{ width: 176, height: 176, overflow: 'hidden' }}>
              {photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoUrl} alt="えらんだ しゃしん" data-photo-preview draggable={false} style={{ width: 176, height: 176, objectFit: 'cover', borderRadius: '50%', display: 'block' }} />
              ) : (
                <div style={{ width: 176, height: 176, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <svg width="60" height="60" viewBox="0 0 64 64" aria-hidden><circle cx="32" cy="24" r="11" fill="none" stroke={t.ink} strokeWidth="3.4" /><path d="M10 56c2-12 11-18 22-18s20 6 22 18" fill="none" stroke={t.ink} strokeWidth="3.4" strokeLinecap="round" /></svg>
                </div>
              )}
            </BrushPlate>
          </div>
          <div style={{ display: 'flex', gap: 12, width: '100%' }}>
            {photoUrl ? (
              <PlateButton t={t} seed={44} primary={false} style={{ flex: 1 }} onClick={onDrop} data-retake>とりなおす</PlateButton>
            ) : (
              <>
                <PlateButton t={t} seed={42} style={{ flex: 1 }} onClick={() => cam.current?.click()} data-camera>とる</PlateButton>
                <PlateButton t={t} seed={43} primary={false} style={{ flex: 1 }} onClick={() => lib.current?.click()} data-library>えらぶ</PlateButton>
              </>
            )}
          </div>
          <input ref={cam} type="file" accept="image/*" capture="user" hidden data-input-camera onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
          <input ref={lib} type="file" accept="image/*" hidden data-input-library onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
          {photoErr && <Note t={t} color={t.ink}>{photoErr}</Note>}
          {/* the consent copy is a PLACEHOLDER until the legal text exists (SIGN-OFF L1-L12) */}
          <label data-consent style={{ display: 'flex', gap: 12, alignItems: 'flex-start', width: '100%', minHeight: TAP, cursor: 'pointer', fontFamily: FONT, fontSize: 14, lineHeight: 1.55, color: t.sub }}>
            <input type="checkbox" checked={!!f?.consent} onChange={(e) => dispatch({ t: 'photoConsent', v: e.target.checked })} style={{ width: 28, height: 28, marginTop: 1, accentColor: '#ffb35c', flex: 'none' }} />
            <span>【ひながた】しゃしんの あつかいについての せつめいが ここに はいります。よんだら チェックしてね。</span>
          </label>
          {labNotes && !FACE_PHOTO_ENABLED && <p data-lab-note style={{ margin: 0, fontSize: 12, color: t.sub, alignSelf: 'flex-start' }}>[テスト] しゃしんは まだ おくらないし ほぞんも しません</p>}
        </div>
      )}
    </>
  );
}

/* ---------- 4. member colour + robe style, together, on the worn robe ---------- */
const ROBE_JA: Record<RobeStyle, string> = { whitish: 'しろっぽい', full: 'いろいっぱい' };
function ColourStep({ t, d, dispatch, wide }: SP & { wide: boolean }) {
  const idx = Math.max(0, MEMBER_COLOR_IDS.findIndex((c) => c === d.colour));
  const col = MEMBER_COLOR_IDS[idx];
  useEffect(() => { if (!d.colour) dispatch({ t: 'colour', id: MEMBER_COLOR_IDS[0] }); }, [d.colour, dispatch]);
  const figH = wide ? 'min(38vh, 400px)' : 'min(34vh, calc((min(100vw, 560px) - 64px) / 2 * 1.5))';
  const size = wide ? 124 : 88;
  return (
    <>
      <Title t={t} sub="いろと ローブを いっしょに えらぼう">メンバーカラー</Title>
      <div data-robes role="radiogroup" aria-label="ローブの すがた" style={{ display: 'flex', gap: 14, justifyContent: 'center', padding: '4px 4px 0' }}>
        {ROBE_STYLES.map((s, i) => {
          const on = d.robe === s;
          return (
            <div key={s} style={{ position: 'relative', flex: wide ? '0 1 300px' : 1, maxWidth: 300 }}>
              {on && <span aria-hidden style={{ position: 'absolute', inset: -5, borderRadius: 30, border: `4px solid ${t.ring}`, outline: `2px solid ${t.ringLine}`, pointerEvents: 'none' }} />}
              <BrushPlate as="button" seed={60 + i} fill={on ? 'rgba(255,246,222,.26)' : 'rgba(255,246,222,.12)'} line={on ? t.ink : t.sub} r={26} role="radio" aria-checked={on} aria-label={ROBE_JA[s]} data-robe={s} onClick={() => dispatch({ t: 'robe', v: s })}
                style={{ width: '100%', background: 'none', border: 0, padding: '10px 4px 8px', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', fontFamily: FONT, fontWeight: 900, fontSize: 16, color: t.ink }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, width: '100%' }}>
                  <Figure t={t} spec={d.colour ? { color: d.colour, style: s } : null} h={figH} acc={accOf(d)} />
                  <span>{ROBE_JA[s]}</span>
                </div>
              </BrushPlate>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 'auto', paddingTop: 10 }}>
        <p data-colour-name style={{ margin: '0 0 0', textAlign: 'center', fontFamily: FONT, fontWeight: 900, fontSize: 20, color: t.ink }}>{colourJa(col)} <span style={{ fontWeight: 500, fontSize: 13, color: t.sub }}>({PLANET_OF[col].ja})</span></p>
        <Carousel label="メンバーカラー" ink={t.ink} count={MEMBER_COLOR_IDS.length} index={idx} onIndex={(i) => dispatch({ t: 'colour', id: MEMBER_COLOR_IDS[i] })} size={size} gap={wide ? 20 : 12} 
          render={(i, a) => (
            <BrushPlate seed={50 + i} fill="transparent" line={t.plateLine} r={999} style={{ width: '100%', height: '100%', borderRadius: '50%' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={discUrl(MEMBER_COLOR_IDS[i])} alt="" draggable={false} data-colour={MEMBER_COLOR_IDS[i]} data-on={a ? '1' : '0'} style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
            </BrushPlate>
          )} />
      </div>
    </>
  );
}

/* ---------- 5. 結社のしるし (glasses) ---------- */
function GlassesStep({ t, d, dispatch, now, wide }: SP & { now?: Date; wide: boolean }) {
  const forehead = foreheadAllowed(d, now);
  const L = useLists();
  const items = useMemo<GlassesId[]>(() => L.glasses.map((g) => g.id), [L.glasses]);
  const idx = Math.max(0, items.findIndex((g) => g === d.glasses));
  useEffect(() => { if (!d.glasses) dispatch({ t: 'glasses', v: items[0] }); }, [d.glasses, items, dispatch]);
  const size = wide ? 300 : 232;
  const lens = lensOf(d.colour);
  return (
    <>
      <Title t={t} sub={forehead ? 'みんなが つける しるし。おでこに あげても いいよ' : 'みんなが つける けっしゃの しるし'}>結社のしるし</Title>
      <div style={{ margin: 'auto 0' }}>
      <Carousel label="結社のしるし" ink={t.ink} count={items.length} index={idx} onIndex={(i) => dispatch({ t: 'glasses', v: items[i] })} size={size} gap={wide ? 22 : 14}
        render={(i, a) => (
          <BrushPlate seed={100 + i} fill={t.plate} line={t.plateLine} r={999} style={{ width: '100%', height: '100%', borderRadius: '50%' }}>
            <FaceCrop size={size} acc={{ glasses: items[i], wear: d.glassesWear, lens }} style={{ background: 'none' }} />
            <span hidden data-glasses-item={items[i]} data-on={a ? '1' : '0'} />
          </BrushPlate>
        )} />
      <p data-picked style={{ margin: '2px 0 0', textAlign: 'center', fontFamily: FONT, fontWeight: 900, fontSize: 22, color: t.ink }}>{glassesJa(items[idx])}</p>
      {forehead && (
        <div role="group" aria-label="かけかた" style={{ display: 'flex', gap: 12, marginTop: 12 }}>
          {(['eyes', 'forehead'] as const).map((w, i) => (
            <BrushPlate key={w} as="button" seed={140 + i} fill={d.glassesWear === w ? t.ring : t.plate} line={t.plateLine} r={24} aria-pressed={d.glassesWear === w} data-wear={w} onClick={() => dispatch({ t: 'wear', v: w })}
              style={{ flex: 1, minHeight: 52, background: 'none', border: 0, fontFamily: FONT, fontWeight: 900, fontSize: 17, color: t.plateInk, cursor: 'pointer' }}>
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 52 }}>{w === 'eyes' ? 'めに かける' : 'おでこに あげる'}</span>
            </BrushPlate>
          ))}
        </div>
      )}
      </div>
    </>
  );
}

/* ---------- 5b. animal ears ---------- */
function EarsStep({ t, d, dispatch, wide }: SP & { wide: boolean }) {
  const ANIMALS = useLists().ears;
  const idx = Math.max(0, ANIMALS.findIndex((a) => a.id === d.ears));
  useEffect(() => { if (!d.ears) dispatch({ t: 'ears', id: ANIMALS[0].id }); }, [d.ears, dispatch]);
  const size = wide ? 300 : 232;
  const lens = lensOf(d.colour);
  return (
    <>
      <Title t={t} sub="どうぶつの みみを つけるよ">みみを えらぼう</Title>
      <div style={{ margin: 'auto 0' }}>
      <Carousel label="みみ" ink={t.ink} count={ANIMALS.length} index={idx} onIndex={(i) => dispatch({ t: 'ears', id: ANIMALS[i].id })} size={size} gap={wide ? 22 : 14}
        render={(i) => (
          <BrushPlate seed={160 + i} fill={t.plate} line={t.plateLine} r={999} style={{ width: '100%', height: '100%', borderRadius: '50%' }}>
            <FaceCrop size={size} tall acc={{ glasses: d.glasses, wear: d.glassesWear, ears: ANIMALS[i].id, lens }} style={{ background: 'none' }} />
            <span hidden data-ears-item={ANIMALS[i].id} />
          </BrushPlate>
        )} />
      <p data-picked style={{ margin: '2px 0 0', textAlign: 'center', fontFamily: FONT, fontWeight: 900, fontSize: 22, color: t.ink }}>{animalJa(ANIMALS[idx].id)}</p>
      </div>
    </>
  );
}

/* ---------- 6. confirm ---------- */
function ConfirmStep({ t, d, spec, tier, photoUrl, err }: { t: Tokens; d: Draft; spec: McSpec | null; tier: AgeTier | null; photoUrl: string | null; err: string | null }) {
  const face = d.face;
  const r = tier ? rulesOf(tier) : null;
    return (
    <>
      <Title t={t}>これで いい？</Title>
      <div className="pf-split">
        <div className="pf-fig"><Figure t={t} spec={spec} h="min(30vh, 290px)" acc={accOf(d)} /></div>
        <div className="pf-ctl" data-summary style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%', paddingTop: 12 }}>
          <BrushPlate seed={70} fill={t.plate} line={t.plateLine} r={24} style={{ minHeight: 76 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '10px 16px' }}>
              <div style={{ width: 52, height: 52, borderRadius: '50%', overflow: 'hidden', flex: 'none', background: '#f3e4c2', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {face?.kind === 'mask' ? (
                  <MaskArt id={face.id} size={50} />
                ) : face?.kind === 'animal' ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={animalUrl(face.id)} alt={animalJa(face.id)} style={{ width: '92%', height: '92%', objectFit: 'contain' }} />
                ) : photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photoUrl} alt="しゃしん" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : null}
              </div>
              <span data-summary-name style={{ fontFamily: FONT, fontWeight: 900, fontSize: 22, color: t.plateInk, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{checkName(d.name).ok ? (checkName(d.name) as { name: string }).name : ''}</span>
              {d.colour && (/* eslint-disable-next-line @next/next/no-img-element */ <img src={discUrl(d.colour, 64)} alt={colourJa(d.colour)} width={40} height={40} style={{ flex: 'none' }} />)}
            </div>
          </BrushPlate>
          {r && (
            <p data-tier-note style={{ margin: '2px 4px 0', fontFamily: FONT, fontWeight: 500, fontSize: 14, lineHeight: 1.6, color: t.sub }}>
              {!r.planets ? 'いまは つきで あそべるよ。' : ''}
              {r.purchaseNeedsGuardian ? 'かったり うったり するときは おうちの ひとの OKが いるよ。' : ''}
            </p>
          )}
          {face?.kind === 'photo' && <p style={{ margin: '0 4px', fontFamily: FONT, fontSize: 14, color: t.sub }}>しゃしんの かおは あとで つくるよ。それまでは おめんで すごそう。</p>}
          {err && <p role="alert" data-error style={{ margin: '0 4px', fontFamily: FONT, fontWeight: 700, fontSize: 15, color: t.ink }}>{err}</p>}
        </div>
      </div>
    </>
  );
}

/* ---------- done ---------- */
function Done({ t, p }: { t: Tokens; p: Profile }) {
  const gl = p.glassesId && (GLASSES as readonly { id: string }[]).some((x) => x.id === p.glassesId) ? (p.glassesId as GlassesId) : null;
  const acc: Acc | null = p.avatar?.kind === 'fullmask' ? { mask: p.avatar.id as MaskId } : p.avatar?.kind === 'face' ? { glasses: gl, wear: p.glassesWear ?? 'eyes', ears: (p.earsId as AnimalId | null) ?? null, lens: lensOf(p.memberColor) } : null;
  return (
    <div data-done style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <Title t={t}>{`ようこそ、${p.displayName}`}</Title>
      <div className="pf-fig"><Figure t={t} spec={p.memberColor && p.robeStyle ? { color: p.memberColor, style: p.robeStyle } : null} h="min(44vh, 400px)" acc={acc} /></div>
      <div style={{ paddingBottom: 28 }}><Note t={t}>{p.permissions.planets ? 'まずは つきから はじめよう' : 'まずは つきで あそぼう'}</Note></div>
    </div>
  );
}
