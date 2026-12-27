'use client';

import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { Carousel } from './Carousel';
import { photoStateOf, requestRobeFigure, shrinkPhoto, newIdempotencyKey, type FigureApi, type FigureStatus } from '@/lib/profile/figureClient';
import { Stage2D } from './Stage2D';
import type { PhotoState, StageComponent, StageProps, StageStep } from '@/lib/profile/stage';
import { GEN_IDLE, genKey, genReduce, mockGenerator, type PhotoGenerator } from '@/lib/profile/gen';
import { PhotoConsentCard, type PhotoConsentState } from './PhotoConsent';
import { AvatarPriceCard, ManaShort, useAvatarPrice } from './AvatarPriceCard';
import { isShort, type AvatarPrice } from '@/lib/core/mana';
import { ListsCtx, pickLists, useLists, type ListIds } from './lists';
import { EarsIcon, GlassesIcon, MaskArt, type Acc } from './Glasses';
import { MASKS, maskJa, type MaskId } from '@/lib/profile/masks';
import { earArt, type EarId } from '@/lib/profile/ears';
import { GLASSES, glassesJa, type GlassesId } from '@/lib/profile/glasses';
import { BrushPlate } from '@/components/moonchat/BrushPlate';
import { DpAnimalStep, DpColourStep, DpConfirm, DpDone, DpLookStep, dpSpecOfDraft } from './DefaultProfileSteps';
import { DpTypeStep, HP_CSS, HpBeardStep, HpConfirm, HpContourStep, HpCoverStep, HpDone, HpEarsStep, HpHairColourStep, HpHairStep, HpLookStep, HpMarksStep, HpRobeStep, HpSkinStep, hpRenderOf } from './HumanSteps';
import { prefetchHuman } from '@/lib/profile/human/client';
import { defaultHumanSpec } from '@/lib/profile/human/spec';
import { DEFAULT_LOOK } from '@/lib/profile/defaultFigure';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { MEMBER_COLORS, MEMBER_COLOR_IDS, type MemberColorId } from '@/lib/planet/memberColor';
import { ROBE_STYLES, type RobeStyle } from '@/lib/memberColor/robeRecolour';
import type { McSpec } from '@/lib/memberColor/previewFlag';
import { ANIMALS, animalJa, animalUrl, isAnimalId, type AnimalId } from '@/lib/profile/animals';
import { FACE_PHOTO_ENABLED, PAID_PHOTO_ENTRY_VISIBLE } from '@/lib/profile/flags';
import { stepsFor, canGoBack, canAdvance, checkName, avatarKinds, foreheadAllowed, graphemes, normalizeName, initialDefaultDraft, photoAllowed, photoEntryAllowed, reduce, tierNeedsGuardianBox, tierOf, toInput, NAME_MAX, type Draft } from '@/lib/profile/flow';
import { birthYears, tierFromBirth, type AgeTier } from '@/lib/profile/tier';
import type { Profile, ProfileAdapter } from '@/lib/profile/adapter';
import { ALREADY_MADE, POLL_MS, WAIT_TEXT, decidePoll, failKindOf, figureAllowsConfirm, figurePhaseOf, keyForAttempt, showsFailure, usesFigure, type ResumeInfo } from '@/lib/profile/figureFlow';
import { Backdrop, Disc, Figure, GeneratedFigureCtx, MoonDots, PlateButton, TAP } from './ui';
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
  /** the human maker is available (default true; the login page passes false for a core that does not list `humanParts`: the animal flow exactly as before) */
  showHuman?: boolean;
  /** show the paid photo path's entry plate (default: hidden, see lib/profile/flags.ts PAID_PHOTO_ENTRY_VISIBLE) */
  photoEntry?: boolean;
  /** the menus to offer (ids; default = everything drawn); the screens render whatever is listed */
  lists?: ListIds;
  /** the visual STAGE (top area); default = the 2D one. Swap in another with the same props (lib/profile/stage.ts) */
  Stage?: StageComponent;
  /** the photo -> figure generation (Stage 2C wait). Default: the MOCK (3 s, nothing leaves the page); core's real generator is passed here */
  generator?: PhotoGenerator;
  /** the animal step's look (lab flag): big (default) | holo | mirrors */
  animalStage?: 'mirrors' | 'holo' | 'big';
  /** show the small "test only" notes (lab) */
  labNotes?: boolean;
  /** the profile was saved (the done screen is showing) */
  onSaved?: (p: Profile) => void;
  /** the member pressed 「つきへ いく」 on the done screen */
  onDone?: (p: Profile) => void;
  /** the figure generation job (stage 2B; the core's face-photo route). Absent = no generation (the mock): the stand-in chibi + overlay as before. */
  figureApi?: FigureApi;
  /** a reload / new tab while the figure is made: start on the waiting (or failure) screen from the core's job state instead of the beginning. `birthStored`: the birth is in the core (it never returns it), so the draft carries a placeholder that is never sent. */
  resume?: ResumeInfo & { birthStored?: boolean };
};

const NO_JOB: FigureStatus = { state: 'idle', jobId: null, figureUrl: null, figureThumbUrl: null, figureVersion: null, errorCode: null, remainingToday: 0 };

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
@media (prefers-reduced-motion:reduce){[data-mirror-slot]{animation:none!important}}
@media (prefers-reduced-motion:no-preference){.pf-step.pf-still{animation:none}}
@keyframes pfbob{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
@keyframes pfin{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.pf-root input,.pf-root select{font-family:inherit}
${HP_CSS}`;

function useWide() {
  const [w, setW] = useState(false);
  useEffect(() => { const f = () => setW(window.innerWidth >= 768); f(); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  return w;
}
const mixHex = (a: string, b: string, k: number) => { const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
const lensOf = (c: MemberColorId | null) => (c ? mixHex('#2a2350', MEMBER_COLORS[c].hex, 0.22) : '#2a2350');

/** what the figure wears for a draft (a mask covers the face; a face wears glasses + ears) */
const accOf = (d: Draft): Acc | null => d.face?.kind === 'mask' ? { mask: d.face.id } : d.face?.kind === 'photo' ? { glasses: d.glasses, mask: d.maskId, wear: d.glassesWear, ears: d.ears, lens: lensOf(d.colour) } : null;

const Title = ({ t, children, sub }: { t: Tokens; children: ReactNode; sub?: ReactNode }) => (
  <div style={{ textAlign: 'left', padding: '6px 4px 14px' }}>
    <h1 className="pf-title" style={{ margin: 0, fontFamily: FONT, fontWeight: 900, fontSize: 28, lineHeight: 1.25, color: t.ink, letterSpacing: '.02em' }}>{children}</h1>
    {sub && <p style={{ margin: '8px 0 0', fontFamily: FONT, fontWeight: 500, fontSize: 15, lineHeight: 1.5, color: t.sub }}>{sub}</p>}
  </div>
);
const Note = ({ t, children, color }: { t: Tokens; children: ReactNode; color?: string }) => <p style={{ margin: '10px 4px 0', fontFamily: FONT, fontWeight: 500, fontSize: 14, lineHeight: 1.5, color: color ?? t.sub }}>{children}</p>;

export function ProfileFlow({ adapter: adapterProp, look = 'night', now, initial, labNotes = false, showPhoto = false, showHuman = true, photoEntry = PAID_PHOTO_ENTRY_VISIBLE, lists, Stage = Stage2D as StageComponent, animalStage = 'mirrors', generator, onSaved, onDone, figureApi: figureApiProp, resume }: ProfileFlowProps) {
  const t = TOKENS[look];
  const figureApi = figureApiProp;
  const [d, dispatch] = useReducer(reduce, undefined, (): Draft => {
    // the DEFAULT profile (animal x colour x look) is where everyone starts; a resumed photo job continues the paid photo profile
    const b: Draft = { ...initialDefaultDraft(), ...(showHuman ? {} : { noHuman: true }), ...initial, ...(resume ? { mode: 'photo' as const } : {}), ...resume?.draft };
    if (resume?.birthStored && b.birthYear == null) { b.birthYear = (now ?? new Date()).getFullYear() - 30; b.birthMonth = 1; } // placeholder (adult); the PUT leaves `birth` out
    return b;
  });
  // the core already holds the birth (resume): it must not be sent again (it never returns it), so the PUT leaves it out
  const adapter = useMemo<ProfileAdapter>(() => (resume?.birthStored ? { get: () => adapterProp.get(), put: (body) => adapterProp.put({ ...body, birth: undefined } as unknown as typeof body) } : adapterProp), [adapterProp, resume?.birthStored]);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoErr, setPhotoErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<Profile | null>(null);
  const urlRef = useRef<string | null>(null);
  urlRef.current = photoUrl;
  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  const tier = tierOf(d, now);
  const price = useAvatarPrice(d.step); // stage 6A: the avatar's maximum + the balance (null = billing closed / core off)
  const canPhoto = showPhoto && photoAllowed(d, now);
  const dropPhoto = useCallback(() => { setPhotoUrl((u) => { if (u) URL.revokeObjectURL(u); return null; }); dispatch({ t: 'photoTaken', taken: false }); }, []);
  // a photo choice that lost its right (younger birth) frees the picture too
  useEffect(() => { if (!canPhoto && photoUrl) setPhotoUrl((u) => { if (u) URL.revokeObjectURL(u); return null; }); }, [canPhoto, photoUrl]);

  // ---- the generation wait: starts when the animal is confirmed (the ears are baked into the picture), runs while colour is picked, drives photo.state for the stage
  const [gen, genDispatch] = useReducer(genReduce, GEN_IDLE);
  const fallbackGen = useMemo(() => mockGenerator('fast'), []);
  const genFn = generator ?? fallbackGen;
  const genIn = useRef({ photoUrl, ears: d.ears });
  genIn.current = { photoUrl, ears: d.ears };
  useEffect(() => { genDispatch({ t: 'reset' }); }, [photoUrl]); // a new / dropped picture: the old wait is void
  useEffect(() => {
    if (gen.state !== 'generating' || !genIn.current.photoUrl) return;
    const ac = new AbortController();
    genFn({ photoUrl: genIn.current.photoUrl, ears: genIn.current.ears }, ac.signal).then((r) => { if (!ac.signal.aborted) genDispatch(r.ok ? { t: 'ok', figureUrl: r.figureUrl } : { t: 'fail', code: r.code }); }, () => { if (!ac.signal.aborted) genDispatch({ t: 'fail' }); });
    return () => ac.abort();
  }, [gen.state, gen.attempt, genFn]);
  const needGen = !!photoUrl;
  const [shutterTick, setShutterTick] = useState(0);
  // --- figure generation (stage 2B): the photo stays in memory (fileRef), is sent once when the animal is chosen, and is dropped once the figure is ready or the flow ends ---
  // the photo consent card (owner-supplied, before the camera): both boxes + the button open the mirror; going back before the face step asks again
  const [consent, setConsent] = useState<PhotoConsentState>({ adult: false, own: false });
  const [consentOk, setConsentOk] = useState(false);
  const consentRef = useRef(false);
  consentRef.current = consentOk;
  const shortAtFace = d.step === 'face' && !consentOk && tier === 'adult' && canPhoto && isShort(price); // not enough mana for the maximum: the short screen replaces the consent card and the footer button
  useEffect(() => { if (d.step === 'name' || d.step === 'birth') { setConsent({ adult: false, own: false }); setConsentOk(false); } }, [d.step]);
  useEffect(() => { if (!(consent.adult && consent.own)) setConsentOk(false); }, [consent]);
  const fileRef = useRef<Blob | null>(null);
  const startedRef = useRef(!!resume);
  const idemRef = useRef<string | null>(null);
  const answeredRef = useRef(true); // did the last start request get an answer (false = the network dropped: its key may be reused)
  const startingRef = useRef(false);
  const pollTok = useRef(0);
  const [job, setJob] = useState<FigureStatus | null>(resume?.job ?? null);
  const [madeNote, setMadeNote] = useState(false); // stage 6A: 409 avatar_already_made: the avatar the member already has is used
  const [jobAt, setJobAt] = useState<number | null>(() => (resume ? Date.now() : null)); // when the current wait began (the waiting picture's clock)
  // the one place that says whether the figure is in the way: no photo avatar = never; otherwise only a READY job lets the colour step be left / the confirm button work
  const usesFig = figureApi ? usesFigure(d) : usesFigure(d) && !!photoUrl;
  const phase = figurePhaseOf({ usesFigure: usesFig, state: figureApi ? (job ? job.state : null) : gen.state });
  const failing = showsFailure(phase, d.step);
  const failCode = figureApi ? (job?.errorCode ?? (phase === 'idle' ? 'photo' : null)) : gen.errorCode;
  const aliveRef = useRef(true);
  useEffect(() => { aliveRef.current = true; return () => { aliveRef.current = false; fileRef.current = null; }; }, []); // (set true again on mount: React StrictMode runs mount > cleanup > mount in dev and the poll loop would see `false` forever)
  /** polls the core's job until it leaves `generating` (ready / failed), gives up on a dead connection or past the deadline; a newer poll cancels an older one */
  const poll = useCallback(async (from: number) => {
    if (!figureApi) return;
    const tok = ++pollTok.current;
    let errors = 0;
    for (;;) {
      await new Promise((r) => setTimeout(r, POLL_MS));
      if (!aliveRef.current || tok !== pollTok.current) return;
      const res = await figureApi.status();
      if (!aliveRef.current || tok !== pollTok.current) return;
      const dec = decidePoll({ res, errors, elapsedMs: Date.now() - from });
      if (dec.kind === 'wait') { errors = dec.errors; continue; }
      if (dec.kind === 'fail') { setJob((j) => ({ ...(j ?? NO_JOB), state: 'failed', errorCode: dec.code })); return; }
      setJob(dec.job);
      if (dec.job.state !== 'generating') { if (dec.job.state === 'ready') fileRef.current = null; return; }
    }
  }, [figureApi]);
  useEffect(() => { if (resume?.job.state === 'generating') void poll(Date.now()); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on mount (resume after a reload)
  const startFigure = useCallback(async (dd: Draft) => {
    const blob = fileRef.current;
    if (!figureApi || !blob || startingRef.current) return;
    startingRef.current = true;
    try {
      startedRef.current = true;
      const from = Date.now();
      pollTok.current++; // an older wait is void
      setJobAt(from);
      setJob({ ...NO_JOB, state: 'generating' });
      // the server reads the animal and the face consent from the SAVED profile: save it now (the colour is provisional until the colour step)
      const input = toInput({ ...dd, colour: dd.colour ?? MEMBER_COLOR_IDS[0] }, now, consentRef.current || !!resume);
      if (!input) { setJob((j) => (j ? { ...j, state: 'failed', errorCode: 'profile' } : j)); return; }
      const saved = await adapter.put(input);
      if (!saved.ok) { setJob((j) => (j ? { ...j, state: 'failed', errorCode: 'profile' } : j)); return; }
      // every attempt after an ANSWER gets a fresh Idempotency-Key (the core answers a repeated key with the old, possibly failed, job and starts nothing)
      idemRef.current = keyForAttempt(idemRef.current, answeredRef.current, newIdempotencyKey);
      const r = await figureApi.start(await shrinkPhoto(blob), { idempotencyKey: idemRef.current });
      answeredRef.current = r.ok || r.error.status !== 0;
      if (!r.ok) {
        if (r.error.reason === 'job_running') { void poll(from); return; } // the core is still making the earlier one: wait for it instead of failing
        if (failKindOf(r.error.reason ?? r.error.code) === 'short') { // 402: the core checks the balance before it looks at the key, so a repeated start of a job that is already running (and holds the mana) is answered 402 too: ask the job first
          const st = await figureApi.status();
          if (st.ok && st.value.state === 'generating') { setJob(st.value); void poll(from); return; }
          if (st.ok && st.value.state === 'ready') { fileRef.current = null; setJob(st.value); return; }
        }
        if (r.error.reason === ALREADY_MADE) { // stage 6A: the member already has an avatar (no remake): take the one that exists and go on
          const st = await figureApi.status();
          if (st.ok && st.value.state === 'ready') { fileRef.current = null; setJob(st.value); setMadeNote(true); return; }
        }
        setJob((j) => (j ? { ...j, state: 'failed', errorCode: r.error.reason ?? r.error.code } : j));
        return;
      }
      setJob(r.value);
      if (r.value.state === 'generating') void poll(from); else if (r.value.state === 'ready') fileRef.current = null;
    } finally { startingRef.current = false; }
  }, [figureApi, adapter, now, poll, resume]);

  const onFile = (f: File | undefined | null) => {
    if (!f) return;
    fileRef.current = null;
    if (!/^image\//.test(f.type) || f.size > 20 * 1024 * 1024) { setPhotoErr('がぞうを えらんでね'); return; }
    setPhotoErr(null);
    if (figureApi) { fileRef.current = f; startedRef.current = false; idemRef.current = null; answeredRef.current = true; pollTok.current++; setJob(null); setJobAt(null); }
    setPhotoUrl((u) => { if (u) URL.revokeObjectURL(u); return URL.createObjectURL(f); }); // memory only; with a figureApi it is sent once to the core's generation job, never stored
    dispatch({ t: 'photoTaken', taken: true });
  };

  const spec: McSpec | null = d.colour ? { color: d.colour, style: d.robe } : null;
  const steps = stepsFor(d, now);
  const stepIdx = Math.max(0, steps.indexOf(d.step));
  const wide = useWide();
  const camRef = useRef<HTMLInputElement>(null);
  const stageEl = (step: StageStep) => (
    <Stage step={step} animal={d.ears} colour={d.colour} robe={d.robe} glasses={d.glasses} colours={MEMBER_COLOR_IDS}
      photo={{ state: (failing && (step === 'colour' || step === 'confirm') ? 'failed' : figureApi ? photoStateOf(job, !!photoUrl) : (step === 'colour' || step === 'confirm') ? gen.state : photoUrl ? 'captured' : 'idle') as PhotoState, url: photoUrl, startedAt: figureApi ? jobAt : gen.startedAt }} failKind={failKindOf(failCode) === 'photo' ? 'photo' : 'other'} figureUrl={job?.state === 'ready' ? job.figureUrl : null} onShutter={() => camRef.current?.click()} onCapture={onFile} onRetake={dropPhoto} shutterTick={shutterTick}
      onRotate={(delta) => dispatch({ t: 'colour', id: MEMBER_COLOR_IDS[((Math.max(0, MEMBER_COLOR_IDS.findIndex((c) => c === d.colour)) + delta) % MEMBER_COLOR_IDS.length + MEMBER_COLOR_IDS.length) % MEMBER_COLOR_IDS.length] })}
      animals={L.ears.map((e) => e.id)} onPickAnimal={(id) => dispatch({ t: 'ears', id })} onRetry={retry} animalStage={animalStage} {...({ wide } as object)} />
  );
  // the failure screen's ONE button. A new job with a fresh key when the picture is still in memory; after a reload the picture is gone, so it starts over at the photo
  const retry = () => {
    if (!figureApi) { genDispatch({ t: 'retry', now: Date.now() }); return; }
    if (fileRef.current) { void startFigure(d); return; }
    pollTok.current++; startedRef.current = false; idemRef.current = null; answeredRef.current = true;
    setJob(null); setJobAt(null); dropPhoto(); setConsent({ adult: false, own: false }); setConsentOk(false);
    dispatch({ t: 'toFace' });
  };
  // stage 6A: not enough mana (402 on the photo route): nothing was made or charged; back to the photo step (the picture is dropped, the consent is asked again)
  const leaveShort = () => {
    fileRef.current = null; pollTok.current++; startedRef.current = false; idemRef.current = null; answeredRef.current = true;
    setJob(null); setJobAt(null); dropPhoto(); setConsent({ adult: false, own: false }); setConsentOk(false);
    dispatch({ t: 'toFace' });
  };
  // leaving the animal (ears) step with a photo in hand starts the generation (the ears are painted in, so the animal must be chosen first)
  const go = () => {
    if (d.step === 'ears' && canAdvance(d, now)) {
      if (figureApi) { if (fileRef.current && !startedRef.current) void startFigure(d); }
      else if (photoUrl) genDispatch({ t: 'start', now: Date.now(), key: genKey(photoUrl, d.ears) as string });
    }
    dispatch({ t: 'next', now, figureOk: figureAllowsConfirm(phase) });
  };
  // after the generation starts the photo and the animal are baked in: no way back to them (colour / robe stay free; the only redo is the failure retry)
  const started = figureApi ? job !== null : gen.state !== 'idle';
  const back = () => dispatch({ t: 'back', locked: started });
  const backOk = canGoBack(d, started, now) && !failing;

  const submit = async () => {
    const input = toInput(d, now, consentRef.current || !!resume); // a resumed flow: the consent was given (and recorded by the core) before the reload
    if (!input || saving) return;
    setSaving(true); setErr(null);
    const r = await adapter.put(input);
    setSaving(false);
    if (!r.ok) { setErr(r.error.code === 'NETWORK' ? 'うまく とどかなかったよ。もういちど おしてね' : r.error.code === 'FEATURE_DISABLED' ? 'まだ つくれないよ。もうすこし まってね' : r.error.code === 'UNAUTHENTICATED' ? 'ログインが きれたよ。もういちど はいってね' : r.error.reason === 'birth_locked' ? 'うまれた ひは かえられないよ' : r.error.field === 'displayName' ? 'この なまえは つかえないよ。かえてみてね' : 'うまく できなかったよ。まえに もどって みてね'); return; }
    if (urlRef.current) { URL.revokeObjectURL(urlRef.current); setPhotoUrl(null); } // the picture is dropped now
    if (figureApi && input.avatar.kind === 'face' && input.memberColor && input.robeStyle) void requestRobeFigure(input.memberColor, input.robeStyle); // the one-time robe repaint, in the background: nothing waits for it
    setDone(r.value);
    onSaved?.(r.value);
  };

  const L = useMemo(() => pickLists(lists), [lists]);
  const dpSpec = dpSpecOfDraft(d);
  const hpRender = d.mode === 'human' && d.human ? hpRenderOf(d.human, d.colour, d.look) : null;
  const hc = { t, human: d.human as NonNullable<Draft['human']>, colour: d.colour, look: d.look };
  const hpPatch = useCallback((patch: Partial<NonNullable<Draft['human']>>) => dispatch({ t: 'hp', patch }), []);
  const randomN = useRef(0);
  const hpRandom = useCallback(() => { dispatch({ t: 'hpRandom', n: randomN.current++, seed: Math.floor(Math.random() * 1e9) }); }, []);
  // the first picture of a human is the slow one (the art is fetched and prepared): start it as soon as the type is in sight
  useEffect(() => { if (showHuman && !done && (d.step === 'birth' || d.step === 'dpType')) prefetchHuman(hpRender ?? hpRenderOf(defaultHumanSpec(d.colour ?? 'sakura'), d.colour ?? 'sakura', d.look)); }, [d.step]); // eslint-disable-line react-hooks/exhaustive-deps
  const pickDpAnimal = useCallback((id: ProfileAnimalId) => dispatch({ t: 'dpAnimal', id }), []);
  return (
    <ListsCtx.Provider value={L}>
    <GeneratedFigureCtx.Provider value={job?.state === 'ready' ? job.figureUrl : null}>
    <div className="pf-root" data-profile-flow data-look={look} data-step={done ? 'done' : d.step} data-mode={d.mode ?? 'legacy'} data-figure-phase={phase} style={{ background: t.bg, color: t.ink, fontFamily: FONT }}>
      <style>{CSS}</style>
      <Backdrop t={t} />
      <div className="pf-col">
        <div className="pf-head">
          {!done && stepIdx > 0 && backOk ? (
            <button type="button" onClick={back} aria-label="もどる" data-back style={{ width: TAP, height: TAP, border: 0, background: 'none', padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden><path d="M16 4 7 13l9 9" fill="none" stroke={t.ink} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          ) : <span />}
          {!done ? <MoonDots t={t} step={stepIdx} total={steps.length} /> : <span />}
          <span />
        </div>

        <div className="pf-body" key={done ? 'done' : d.step}>
          {madeNote && d.step === 'colour' && !failing && <p data-avatar-made style={{ margin: '0 4px 8px', fontFamily: FONT, fontWeight: 700, fontSize: 15, color: t.sub }}>アバターは もう できているよ。つぎへ すすもう</p>}
          <div className={`pf-step${d.step === 'ears' || (d.step === 'face' && !done) ? ' pf-still' : ''}`} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
            {done ? (d.mode === 'human' && hpRender ? <HpDone t={t} name={done.displayName} render={hpRender} /> : d.mode === 'default' && dpSpec ? <DpDone t={t} name={done.displayName} spec={dpSpec} wide={wide} /> : <Done t={t} p={done} stageEl={stageEl} />) : failing && failKindOf(failCode) === 'short' ? <ShortNow t={t} onBack={leaveShort} /> : failing ? <div data-fail data-fail-kind={failKindOf(failCode)} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>{stageEl('colour')}</div> : d.step === 'name' ? <NameStep t={t} d={d} dispatch={dispatch} /> : d.step === 'birth' ? <BirthStep t={t} d={d} dispatch={dispatch} now={now} />
              : d.step === 'dpType' ? <DpTypeStep t={t} kind={d.kind ?? null} animal={d.animal ?? null} human={d.human ?? null} colour={d.colour} look={d.look} onPick={(k) => dispatch({ t: 'dpType', v: k })} />
              : d.mode === 'human' && d.human && d.step === 'hpSkin' ? <HpSkinStep c={hc} onPatch={hpPatch} onRandom={hpRandom} />
              : d.mode === 'human' && d.human && d.step === 'hpContour' ? <HpContourStep c={hc} onPatch={hpPatch} />
              : d.mode === 'human' && d.human && d.step === 'hpHair' ? <HpHairStep c={hc} onPatch={hpPatch} />
              : d.mode === 'human' && d.human && d.step === 'hpHairColour' ? <HpHairColourStep c={hc} onPatch={hpPatch} />
              : d.mode === 'human' && d.human && d.step === 'hpBeard' ? <HpBeardStep c={hc} onPatch={hpPatch} />
              : d.mode === 'human' && d.human && d.step === 'hpCover' ? <HpCoverStep c={hc} onPatch={hpPatch} />
              : d.mode === 'human' && d.human && d.step === 'hpMarks' ? <HpMarksStep c={hc} onPatch={hpPatch} />
              : d.mode === 'human' && d.human && d.step === 'hpEars' ? <HpEarsStep c={hc} onEars={(id) => dispatch({ t: 'hpEars', id })} />
              : d.mode === 'human' && d.human && d.step === 'hpRobe' ? <HpRobeStep c={hc} onColour={(id) => dispatch({ t: 'colour', id })} />
              : d.mode === 'human' && d.human && d.step === 'hpLook' ? <HpLookStep c={hc} onLook={(l) => dispatch({ t: 'look', v: l })} />
              : d.mode === 'human' && d.step === 'confirm' && hpRender ? <HpConfirm t={t} name={(checkName(d.name) as { name: string }).name ?? d.name} render={hpRender} err={err} />
              : d.step === 'dpAnimal' ? <DpAnimalStep t={t} animal={d.animal ?? null} colour={d.colour} look={d.look ?? DEFAULT_LOOK} onPick={pickDpAnimal} wide={wide} photoEntry={photoEntry && showPhoto && photoEntryAllowed(d, now) ? { onClick: () => dispatch({ t: 'usePhoto' }) } : null} />
              : d.step === 'dpColour' && d.animal ? <DpColourStep t={t} animal={d.animal} colour={d.colour} look={d.look ?? DEFAULT_LOOK} onPick={(c) => dispatch({ t: 'colour', id: c })} wide={wide} />
              : d.step === 'dpLook' && d.animal && d.colour ? <DpLookStep t={t} animal={d.animal} colour={d.colour} look={d.look ?? DEFAULT_LOOK} onPick={(l) => dispatch({ t: 'look', v: l })} wide={wide} />
              : d.mode === 'default' && d.step === 'confirm' && dpSpec ? <DpConfirm t={t} name={(checkName(d.name) as { name: string }).name ?? d.name} spec={dpSpec} err={err} wide={wide} />
              : d.step === 'face' ? <FaceStep price={price} consent={consent} setConsent={setConsent} consentOk={consentOk} setConsentOk={setConsentOk} t={t} d={d} dispatch={dispatch} canPhoto={canPhoto} showPhoto={showPhoto} photoUrl={photoUrl} photoErr={photoErr} onFile={onFile} onDrop={dropPhoto} labNotes={labNotes} now={now} wide={wide} stageEl={stageEl} camRef={camRef} onShoot={() => setShutterTick((n) => n + 1)} />
              : d.step === 'ears' ? <EarsStep t={t} d={d} dispatch={dispatch} wide={wide} stageEl={stageEl} animalStage={animalStage} />
              : d.step === 'colour' ? <ColourStep t={t} d={d} dispatch={dispatch} wide={wide} stageEl={stageEl} />
              : d.step === 'glasses' ? <GlassesStep t={t} d={d} dispatch={dispatch} now={now} wide={wide} />
              : <ConfirmStep t={t} d={d} spec={spec} tier={tier} photoUrl={photoUrl} err={err} stageEl={stageEl} />}
          </div>
        </div>

        <div className="pf-foot">
          {done ? (
            <PlateButton t={t} seed={91} onClick={() => onDone?.(done)} data-cta="start">つきへ いく</PlateButton>
          ) : failing || shortAtFace ? null : d.step === 'confirm' ? (
            <PlateButton t={t} seed={90} disabled={saving || !canAdvance(d, now) || !figureAllowsConfirm(phase)} onClick={submit} data-cta="create">{saving ? 'ちょっと まってね' : 'これで はじめる'}</PlateButton>
          ) : d.step === 'colour' && !figureAllowsConfirm(phase) ? (
            <PlateButton t={t} seed={80 + stepIdx} disabled data-cta="wait" aria-live="polite">{WAIT_TEXT}</PlateButton>
          ) : (
            <PlateButton t={t} seed={80 + stepIdx} disabled={!canAdvance(d, now)} onClick={go} data-cta="next">つぎへ</PlateButton>
          )}
        </div>
      </div>
    </div>
    </GeneratedFigureCtx.Provider>
    </ListsCtx.Provider>
  );
}

type SP = { t: Tokens; d: Draft; dispatch: (a: Parameters<typeof reduce>[1]) => void };

/* ---------- 1. name ---------- */
function NameStep({ t, d, dispatch }: SP) {
  const c = checkName(d.name);
  return (
    <>
      <Title t={t}>なまえを おしえてね</Title>
      <BrushPlate seed={3} fill={t.plate} line={t.plateLine} r={24} style={{ height: 66 }}>
        <input data-name aria-label="なまえ" value={d.name} onChange={(e) => dispatch({ t: 'name', v: e.target.value })} placeholder="なまえ" maxLength={NAME_MAX + 4} autoComplete="nickname" autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="next"
          style={{ width: '100%', height: 66, boxSizing: 'border-box', padding: '0 22px', border: 0, background: 'none', outline: 'none', fontSize: 24, fontWeight: 700, color: t.plateInk, textAlign: 'left' }} />
      </BrushPlate>
      <Note t={t} color={!c.ok && c.reason !== 'name_empty' ? t.ink : undefined}>{!c.ok && c.reason === 'name_too_long' ? `${NAME_MAX}もじまで` : !c.ok && c.reason !== 'name_empty' ? 'この なまえは つかえないよ' : '\u00a0'}</Note>
    </>
  );
}

/* ---------- 2. birth year + month ---------- */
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
      <Title t={t}>うまれた とし と つき</Title>
      <div style={{ display: 'flex', gap: 12 }}>
        {sel(5, d.birthYear, (n) => dispatch({ t: 'birth', year: n, month: d.birthMonth }), years, 'ねん', 'とし', '58%')}
        {sel(6, d.birthMonth, (n) => dispatch({ t: 'birth', year: d.birthYear, month: n }), Array.from({ length: 12 }, (_, i) => i + 1), 'がつ', 'つき', '42%')}
      </div>
      {why && <Note t={t} color={t.ink}>{why}</Note>}
    </>
  );
}

/* ---------- 3. face ---------- */
const RingDot = ({ t, on }: { t: Tokens; on: boolean }) => on ? <span aria-hidden style={{ position: 'absolute', inset: -4, borderRadius: '50%', border: `3px solid ${t.ring}`, outline: `2px solid ${t.ringLine}`, pointerEvents: 'none' }} /> : null;
/** a small round plate for a row item (the centre one is scaled up by the carousel) */
const Chip = ({ t, seed, on, children }: { t: Tokens; seed: number; on: boolean; children: ReactNode }) => (
  <div style={{ position: 'relative', width: '100%', height: '100%' }}>
    <RingDot t={t} on={on} />
    <BrushPlate seed={seed} fill={t.plate} line={t.plateLine} r={999} style={{ width: '100%', height: '100%', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{children}</BrushPlate>
  </div>
);
const ROW = 50; // item size of a dense row (the centre grows to ~1.3x)
const rowGap = (wide: boolean) => (wide ? 14 : 7);
const rowSize = (wide: boolean) => (wide ? 84 : ROW);
const stageH = (wide: boolean) => (wide ? 'min(46vh, 480px)' : 'min(43vh, 380px)');
/** a row under a stage: the figure / art above, a dense swipe row below */
const Row = ({ children }: { children: ReactNode }) => <div style={{ marginTop: 'auto', paddingTop: 6, width: '100%' }}>{children}</div>;
const defaultSpec = (d: Draft): McSpec => ({ color: d.colour ?? 'mint', style: d.robe });

function AnimalPicker({ t, value, onPick, wide }: { t: Tokens; value: AnimalId | null; onPick: (id: AnimalId) => void; wide: boolean }) {
  const L = useLists(); const ANIMALS = L.animals;
  const idx = Math.max(0, ANIMALS.findIndex((a) => a.id === value));
  useEffect(() => { if (!value) onPick(ANIMALS[0].id); }, [value, onPick, ANIMALS]);
  return (
    <>
      <div className="pf-fig">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={animalUrl(ANIMALS[idx].id)} alt={animalJa(ANIMALS[idx].id)} draggable={false} data-animal-big={ANIMALS[idx].id} style={{ height: stageH(wide), maxWidth: '88%', objectFit: 'contain' }} /></div>
      <Row><Carousel label="どうぶつ" ink={t.ink} count={ANIMALS.length} index={idx} onIndex={(i) => onPick(ANIMALS[i].id)} size={rowSize(wide)} gap={rowGap(wide)}
        render={(i, a) => <Chip t={t} seed={30 + i} on={a}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={animalUrl(ANIMALS[i].id)} alt={ANIMALS[i].ja} draggable={false} data-animal={ANIMALS[i].id} style={{ width: '84%', height: '84%', objectFit: 'contain' }} /></Chip>} /></Row>
    </>
  );
}
function MaskPicker({ t, d, value, onPick, wide }: { t: Tokens; d: Draft; value: MaskId | null; onPick: (id: MaskId) => void; wide: boolean }) {
  const L = useLists(); const MASKS = L.masks;
  const idx = Math.max(0, MASKS.findIndex((m) => m.id === value));
  useEffect(() => { if (!value) onPick(MASKS[0].id); }, [value, onPick, MASKS]);
  return (
    <>
      <div className="pf-fig"><Figure t={t} spec={defaultSpec(d)} h={stageH(wide)} acc={{ mask: MASKS[idx].id }} /></div>
      <Row><Carousel label="おめん" ink={t.ink} count={MASKS.length} index={idx} onIndex={(i) => onPick(MASKS[i].id)} size={rowSize(wide)} gap={rowGap(wide)}
        render={(i, a) => <Chip t={t} seed={120 + i} on={a}><MaskArt id={MASKS[i].id} size={rowSize(wide) * 0.9} /></Chip>} /></Row>
    </>
  );
}

const MODE_JA = { photo: 'しゃしん', animal: 'どうぶつ', mask: 'おめん' } as const;
/** the controls under the mirror stage: a small shutter mark (the mirror itself is also tappable) + the hidden camera input */
function ShutterControls({ t, camRef, onFile, onShoot }: { onShoot?: () => void; t: Tokens; camRef: React.RefObject<HTMLInputElement | null>; onFile: (f: File | null | undefined) => void }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '4px 0 12px' }}>
      <button type="button" onClick={() => (onShoot ? onShoot() : camRef.current?.click())} aria-label="さつえい" data-camera style={{ width: 64, height: 64, borderRadius: '50%', border: `4px solid ${t.ink}`, background: 'none', padding: 6, cursor: 'pointer' }}>
        <span style={{ display: 'block', width: '100%', height: '100%', borderRadius: '50%', background: t.ring, border: `3px solid ${t.plateLine}` }} />
      </button>
      <input ref={camRef} type="file" accept="image/*" capture="user" hidden data-input-camera onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
    </div>
  );
}

function FaceStep({ price, onShoot, consent, setConsent, consentOk, setConsentOk, t, d, dispatch, canPhoto, showPhoto, photoUrl, photoErr, onFile, onDrop, labNotes, now, wide, stageEl, camRef }: SP & { price: AvatarPrice | null; onShoot: () => void; consent: PhotoConsentState; setConsent: (v: PhotoConsentState) => void; consentOk: boolean; setConsentOk: (v: boolean) => void; stageEl: (s: StageStep) => React.ReactNode; camRef: React.RefObject<HTMLInputElement | null>; canPhoto: boolean; showPhoto: boolean; photoUrl: string | null; photoErr: string | null; onFile: (f: File | null | undefined) => void; onDrop: () => void; labNotes: boolean; now?: Date; wide: boolean }) {
  const kinds = avatarKinds(d, showPhoto, now);
  const mode = d.face && kinds.includes(d.face.kind) ? d.face.kind : kinds[0];
  const cam = useRef<HTMLInputElement>(null), lib = useRef<HTMLInputElement>(null);
  const f = d.face?.kind === 'photo' ? d.face : null;
  const box = showPhoto && tierNeedsGuardianBox(d, now);
  const adult = tierOf(d, now) === 'adult';
  const pickA = useCallback((id: AnimalId) => dispatch({ t: 'animal', id }), [dispatch]);
  const pickM = useCallback((id: MaskId) => dispatch({ t: 'mask', id }), [dispatch]);
  const L = useLists();
  // the screen opens on the photo choice when it is offered: make the draft say so (otherwise a picture taken now would be ignored)
  useEffect(() => { if (mode === 'photo' && d.face?.kind !== 'photo') { dispatch({ t: 'photoMode' }); dispatch({ t: 'photoTaken', taken: !!photoUrl }); } }, [mode, d.face?.kind, dispatch, photoUrl]);
  const setMode = (m: 'photo' | 'animal' | 'mask') => { if (m === 'photo') { dispatch({ t: 'photoMode' }); dispatch({ t: 'photoTaken', taken: !!photoUrl }); } else if (m === 'animal') dispatch({ t: 'animal', id: L.animals[0].id }); else dispatch({ t: 'mask', id: L.masks[0].id }); };
  return (
    <>
      {!(adult && mode === 'photo') && <Title t={t}>{canPhoto ? 'かおを きめよう' : 'おめんを えらぼう'}</Title>}
      {box && (
        <label data-guardian style={{ display: 'flex', gap: 12, alignItems: 'center', minHeight: TAP + 4, cursor: 'pointer', fontFamily: FONT, fontWeight: 700, fontSize: 16, lineHeight: 1.4, color: t.ink, padding: '0 4px 12px' }}>
          <input type="checkbox" checked={d.guardian} onChange={(e) => dispatch({ t: 'guardian', v: e.target.checked })} style={{ width: 30, height: 30, flex: 'none', accentColor: '#ffb35c' }} />
          <span>おうちの人に ゆるしを もらっています</span>
        </label>
      )}
      {kinds.length > 1 && (
        <div role="group" aria-label="かお" style={{ display: 'flex', gap: 10, marginBottom: 8 }}>
          {kinds.map((m, i) => (
            <BrushPlate key={m} as="button" seed={20 + i} fill={mode === m ? t.ring : t.plate} line={t.plateLine} r={22} aria-pressed={mode === m} data-mode={m} onClick={() => setMode(m)}
              style={{ flex: 1, minHeight: 48, background: 'none', border: 0, fontFamily: FONT, fontWeight: 900, fontSize: 16, color: t.plateInk, cursor: 'pointer' }}>
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 48 }}>{MODE_JA[m]}</span>
            </BrushPlate>
          ))}
        </div>
      )}

      {adult && mode === 'photo' && !consentOk && isShort(price) ? (
        <ManaShort t={t} price={price} onBack={() => dispatch({ t: 'back', locked: false })} />
      ) : adult && mode === 'photo' && !consentOk ? (
        <><AvatarPriceCard t={t} price={price} /><PhotoConsentCard t={t} value={consent} onChange={setConsent} onConfirm={() => setConsentOk(true)} /></>
      ) : adult && mode === 'photo' ? (
        <><div aria-hidden style={{ visibility: 'hidden' }}><Title t={t}>なりたい動物</Title></div>{stageEl('photo')}<ShutterControls t={t} camRef={camRef} onFile={onFile} onShoot={onShoot} /></>
      ) : mode === 'mask' ? (
        <MaskPicker t={t} d={d} value={d.face?.kind === 'mask' ? d.face.id : null} onPick={pickM} wide={wide} />
      ) : mode === 'animal' ? (
        <AnimalPicker t={t} value={d.face?.kind === 'animal' ? d.face.id : null} onPick={pickA} wide={wide} />
      ) : (
        <div data-photo-panel style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, flex: 1, justifyContent: 'center' }}>
          <div style={{ position: 'relative', width: 190, height: 190, flex: 'none' }}>
            <BrushPlate seed={41} fill={photoUrl ? t.plate : 'rgba(255,246,222,.12)'} line={t.ink} dashed={photoUrl ? undefined : '10 9'} r={95} style={{ width: 190, height: 190, overflow: 'hidden' }}>
              {photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoUrl} alt="しゃしん" data-photo-preview draggable={false} style={{ width: 190, height: 190, objectFit: 'cover', borderRadius: '50%', display: 'block' }} />
              ) : (
                <div style={{ width: 190, height: 190, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <svg width="62" height="62" viewBox="0 0 64 64" aria-hidden><circle cx="32" cy="24" r="11" fill="none" stroke={t.ink} strokeWidth="3.4" /><path d="M10 56c2-12 11-18 22-18s20 6 22 18" fill="none" stroke={t.ink} strokeWidth="3.4" strokeLinecap="round" /></svg>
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
            <span>【ひながた】しゃしんの あつかいについての せつめいが ここに はいります。</span>
          </label>
          {labNotes && !FACE_PHOTO_ENABLED && <p data-lab-note style={{ margin: 0, fontSize: 12, color: t.sub, alignSelf: 'flex-start' }}>[テスト] しゃしんは まだ おくらないし ほぞんも しません</p>}
        </div>
      )}
    </>
  );
}

/* ---------- 4. 結社の色: ONE figure big in front, the next colours' figures behind it; swipe = they rotate ("kuru"); the robe style is a small two-way switch ---------- */
const ROBE_JA: Record<RobeStyle, string> = { whitish: 'しろっぽい', full: 'いろいっぱい' };
const N_COL = MEMBER_COLOR_IDS.length;
function ColourStep({ t, d, dispatch, wide, stageEl }: SP & { wide: boolean; stageEl: (s: StageStep) => React.ReactNode }) {
  const idx = Math.max(0, MEMBER_COLOR_IDS.findIndex((c) => c === d.colour));
  useEffect(() => { if (!d.colour) dispatch({ t: 'colour', id: MEMBER_COLOR_IDS[0] }); }, [d.colour, dispatch]);
  return (
    <>
      <Title t={t}>結社の色</Title>
      {stageEl('colour')}
      <div style={{ display: 'flex', gap: 14, justifyContent: 'center', alignItems: 'center', padding: '8px 0 2px' }}>
        <div data-robes role="radiogroup" aria-label="ローブ" style={{ display: 'flex', gap: 12 }}>
          {ROBE_STYLES.map((s, i) => {
            const on = d.robe === s;
            return (
              <div key={s} style={{ position: 'relative' }}>
                {on && <span aria-hidden style={{ position: 'absolute', inset: -4, borderRadius: 20, border: `3px solid ${t.ring}`, outline: `2px solid ${t.ringLine}`, pointerEvents: 'none' }} />}
                <BrushPlate as="button" seed={60 + i} fill="rgba(255,246,222,.16)" line={on ? t.ink : t.sub} r={16} role="radio" aria-checked={on} aria-label={ROBE_JA[s]} data-robe={s} onClick={() => dispatch({ t: 'robe', v: s })}
                  style={{ width: 56, height: 72, background: 'none', border: 0, padding: 0, cursor: 'pointer', overflow: 'hidden', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
                  <Figure t={t} spec={d.colour ? { color: d.colour, style: s } : null} h={92} shadow={false} style={{ marginBottom: -20 }} />
                </BrushPlate>
              </div>
            );
          })}
        </div>
      </div>
      {/* the planet discs: the centre one big, neighbours smaller on both sides, snap swipe; kept in sync with the rotating figures (swipe either one) */}
      <Row>
        <Carousel big label="結社の色" ink={t.ink} count={MEMBER_COLOR_IDS.length} index={idx} onIndex={(i) => dispatch({ t: 'colour', id: MEMBER_COLOR_IDS[i] })} size={wide ? 124 : 92} gap={wide ? -30 : -22}
          render={(i, a) => (
            <div data-colour-item={MEMBER_COLOR_IDS[i]} data-on={a ? '1' : '0'} style={{ position: 'relative', width: '100%', height: '100%' }}><RingDot t={t} on={a} />
              <BrushPlate seed={50 + i} fill="transparent" line={t.plateLine} r={999} style={{ width: '100%', height: '100%', borderRadius: '50%' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={discUrl(MEMBER_COLOR_IDS[i], 128)} alt={colourJa(MEMBER_COLOR_IDS[i])} draggable={false} data-colour={MEMBER_COLOR_IDS[i]} style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
              </BrushPlate></div>
          )} />
      </Row>
    </>
  );
}

/* ---------- 5. 結社のしるし: ONE face-covering item (glasses incl. oversized, or a mask / half mask) on the large figure, a dense swipe row below ---------- */
type Shirushi = { kind: 'glasses'; id: GlassesId } | { kind: 'mask'; id: MaskId };
function GlassesStep({ t, d, dispatch, now, wide }: SP & { now?: Date; wide: boolean }) {
  const forehead = foreheadAllowed(d, now);
  const L = useLists();
  const items = useMemo<Shirushi[]>(() => [...L.glasses.map((g) => ({ kind: 'glasses' as const, id: g.id })), ...L.shirushiMasks.map((m) => ({ kind: 'mask' as const, id: m.id }))], [L.glasses, L.shirushiMasks]);
  const cur: Shirushi | null = d.maskId ? { kind: 'mask', id: d.maskId } : d.glasses ? { kind: 'glasses', id: d.glasses } : null;
  const idx = Math.max(0, items.findIndex((x) => cur && x.kind === cur.kind && x.id === cur.id));
  const pick = useCallback((x: Shirushi) => dispatch(x.kind === 'glasses' ? { t: 'glasses', v: x.id } : { t: 'shirushiMask', id: x.id }), [dispatch]);
  useEffect(() => { if (!cur) pick(items[0]); }, [cur, items, pick]);
  const lens = lensOf(d.colour);
  const sel = items[idx];
  return (
    <>
      <Title t={t}>結社のしるし</Title>
      <div className="pf-fig"><Figure t={t} spec={defaultSpec(d)} h={stageH(wide)} acc={{ glasses: sel.kind === 'glasses' ? sel.id : null, mask: sel.kind === 'mask' ? sel.id : null, wear: d.glassesWear, ears: d.ears, lens }} /></div>
      {forehead && sel.kind === 'glasses' && (
        <div role="group" aria-label="かけかた" style={{ display: 'flex', gap: 10, margin: '4px 0 6px' }}>
          {(['eyes', 'forehead'] as const).map((w, i) => (
            <BrushPlate key={w} as="button" seed={140 + i} fill={d.glassesWear === w ? t.ring : t.plate} line={t.plateLine} r={22} aria-pressed={d.glassesWear === w} data-wear={w} onClick={() => dispatch({ t: 'wear', v: w })}
              style={{ flex: 1, minHeight: 48, background: 'none', border: 0, fontFamily: FONT, fontWeight: 900, fontSize: 16, color: t.plateInk, cursor: 'pointer' }}>
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 48 }}>{w === 'eyes' ? 'め' : 'おでこ'}</span>
            </BrushPlate>
          ))}
        </div>
      )}
      <Row><Carousel label="結社のしるし" ink={t.ink} count={items.length} index={idx} onIndex={(i) => pick(items[i])} size={rowSize(wide)} gap={rowGap(wide)}
        render={(i, a) => <Chip t={t} seed={100 + i} on={a}>{items[i].kind === 'glasses' ? <GlassesIcon id={items[i].id as GlassesId} size={rowSize(wide) * 0.82} lens={lens} /> : <MaskArt id={items[i].id as MaskId} size={rowSize(wide) * 0.9} />}<span hidden data-shirushi-item={`${items[i].kind}:${items[i].id}`} data-on={a ? '1' : '0'} /></Chip>} /></Row>
    </>
  );
}

/* ---------- 5b. animal ears ---------- */
function EarsStep({ t, d, dispatch, wide, stageEl, animalStage }: SP & { wide: boolean; stageEl: (s: StageStep) => React.ReactNode; animalStage: string }) {
  const ANIMALS = useLists().ears;
  const idx = Math.max(0, ANIMALS.findIndex((a) => a.id === d.ears));
  useEffect(() => { if (!d.ears) dispatch({ t: 'ears', id: ANIMALS[0].id }); }, [d.ears, dispatch, ANIMALS]);
  return (
    <>
      <Title t={t}>なりたい動物</Title>
      {stageEl('animal')}
      {animalStage !== 'mirrors' ? <Row><Carousel label="どうぶつ" ink={t.ink} count={ANIMALS.length} index={idx} onIndex={(i) => dispatch({ t: 'ears', id: ANIMALS[i].id })} size={rowSize(wide)} gap={rowGap(wide)}
        render={(i, a) => <Chip t={t} seed={160 + i} on={a}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={earArt(ANIMALS[i].id)} alt={ANIMALS[i].ja} draggable={false} style={{ width: '84%', height: '84%', objectFit: 'contain' }} /><span hidden data-ears-item={ANIMALS[i].id} /></Chip>} /></Row> : <div style={{ height: 80 }} aria-hidden />}
    </>
  );
}

/* ---------- 6. confirm ---------- */
function ConfirmStep({ t, d, spec, photoUrl, err, stageEl }: { stageEl: (s: StageStep) => React.ReactNode; t: Tokens; d: Draft; spec: McSpec | null; tier: AgeTier | null; photoUrl: string | null; err: string | null }) {
  const face = d.face;
  return (
    <>
      <Title t={t}>これで いい？</Title>
      <div className="pf-split">
        {stageEl('confirm')}
        <div className="pf-ctl" data-summary style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%', paddingTop: 8 }}>
          <BrushPlate seed={70} fill={t.plate} line={t.plateLine} r={24} style={{ minHeight: 72 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '10px 16px' }}>
              <div style={{ width: 48, height: 48, borderRadius: '50%', overflow: 'hidden', flex: 'none', background: '#f3e4c2', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {face?.kind === 'mask' ? (
                  <MaskArt id={face.id} size={46} />
                ) : face?.kind === 'animal' ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={animalUrl(face.id)} alt={animalJa(face.id)} style={{ width: '92%', height: '92%', objectFit: 'contain' }} />
                ) : photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photoUrl} alt="しゃしん" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : null}
              </div>
              <span data-summary-name style={{ fontFamily: FONT, fontWeight: 900, fontSize: 22, color: t.plateInk, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{checkName(d.name).ok ? (checkName(d.name) as { name: string }).name : ''}</span>
              {d.colour && (/* eslint-disable-next-line @next/next/no-img-element */ <img src={discUrl(d.colour, 64)} alt={colourJa(d.colour)} width={38} height={38} style={{ flex: 'none' }} />)}
            </div>
          </BrushPlate>
          {err && <p role="alert" data-error style={{ margin: '0 4px', fontFamily: FONT, fontWeight: 700, fontSize: 15, color: t.ink }}>{err}</p>}
        </div>
      </div>
    </>
  );
}

/* ---------- done ---------- */
function Done({ t, p, stageEl }: { t: Tokens; p: Profile; stageEl: (s: StageStep) => React.ReactNode }) {
  const gl = p.glassesId && (GLASSES as readonly { id: string }[]).some((x) => x.id === p.glassesId) ? (p.glassesId as GlassesId) : null;
  const acc: Acc | null = p.avatar?.kind === 'fullmask' ? { mask: p.avatar.id as MaskId } : p.avatar?.kind === 'face' ? { glasses: gl, mask: (p.maskId as MaskId | null) ?? null, wear: p.glassesWear ?? 'eyes', ears: (p.earsId as EarId | null) ?? null, lens: lensOf(p.memberColor) } : null;
  return (
    <div data-done style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <Title t={t}>{`ようこそ、${p.displayName}`}</Title>
      {stageEl('done')}
    </div>
  );
}

/** the 402 answer after the photo step: the price card was not seen as short (a race, or it could not load): ask the core again for the numbers and show the short screen */
function ShortNow({ t, onBack }: { t: Tokens; onBack: () => void }) {
  const price = useAvatarPrice();
  return <ManaShort t={t} price={price} onBack={onBack} />;
}
