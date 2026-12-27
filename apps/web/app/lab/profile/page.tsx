'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ProfileFlow } from '@/components/profile/ProfileFlow';
import { createMockAdapter } from '@/lib/profile/adapter';
import { genModeOf, mockGenerator } from '@/lib/profile/gen';
import { createMockFigureApi, clearMockFigure } from '@/lib/profile/mockFigureApi';
import { resumeDraftOf, shouldResume, type ResumeInfo } from '@/lib/profile/figureFlow';
import { isAnimalId } from '@/lib/profile/animals';
import { isProfileAnimalId } from '@/lib/profile/defaultProfile';
import { isLookId } from '@/lib/profile/looksOverlay';
import { isEarId } from '@/lib/profile/ears';
import { HUMAN_STEPS, type Draft, type Step } from '@/lib/profile/flow';
import { checkHumanSpec, defaultHumanSpec } from '@/lib/profile/human/spec';
import { isGlassesId } from '@/lib/profile/glasses';
import { isMaskId } from '@/lib/profile/masks';
import { isMemberColorId } from '@/lib/planet/memberColor';
import { isRobeStyle } from '@/lib/memberColor/robeRecolour';

/**
 * /lab/profile: the profile creation flow (name, birth, face, member colour, robe style) on the mock adapter (localStorage), NOT linked from the app.
 *   ?theme=night|paper (or ?look=paper)   visual direction (default night); ?look=soft|normal|bold is the animal profile's look
 *   ?mode=photo         start the paid photo profile's older steps (default: the free animal x colour x look profile); ?animal=cat (the 8) &colour=ruri &look=bold
 *   ?step=name|birth|face|colour|robe|confirm   start at a step with a prepared draft (the lab stills): ?name=  ?birth=2008-05  ?animal=fox  ?photo=1  ?mc=<colour>  ?robe=whitish|full
 *   ?gen=fast|slow|fail   the MOCK generation wait (fast ~3 s, slow ~45 s, fail = the first try fails, the retry works)
 *   ?figureapi=1        use the core-style figure job (lib/profile/mockFigureApi.ts: same shapes and rules as POST / GET face-photo, job kept in sessionStorage so a reload resumes it); ?gen= also picks its mode (+ failphoto, failever), ?genms=8000 sets the duration
 *   ?now=2026-12-22     fix the clock     ?notes=1  show the lab-only notes
 * A face photo is kept in memory only; nothing is uploaded or stored (lib/profile/flags.ts FACE_PHOTO_ENABLED = false).
 */
function Lab() {
  const q = useSearchParams();
  const look = q.get('theme') === 'paper' || q.get('look') === 'paper' ? 'paper' : 'night';
  const now = useMemo(() => { const n = q.get('now'); const d = n ? new Date(`${n}T12:00:00+09:00`) : new Date(); return Number.isNaN(d.getTime()) ? new Date() : d; }, [q]);
  const adapter = useMemo(() => createMockAdapter({ now: () => now, delayMs: 250, facePhoto: true }), [now]);
  const [run, setRun] = useState(0);
  const gm = q.get('gen');
  const generator = useMemo(() => mockGenerator(genModeOf(gm)), [gm, run]);
  const figureApi = useMemo(() => (q.get('figureapi') === '1' ? createMockFigureApi({ mode: genModeOf(gm), ms: Number(q.get('genms')) || undefined }) : undefined), [q, gm, run]);
  // a reload while the (mock) job runs: the same resume the real login page does
  const [resume, setResume] = useState<(ResumeInfo & { birthStored?: boolean }) | null | undefined>(undefined);
  useEffect(() => {
    if (!figureApi) { setResume(null); return; }
    void (async () => {
      const job = await figureApi.status(); const prof = await adapter.get();
      if (job.ok && prof.ok && prof.value.avatar?.kind === 'face' && shouldResume(prof.value, job.value)) {
        const b = (q.get('birth') ?? '').match(/^(\d{4})-(\d{1,2})$/);
        setResume({ job: job.value, draft: resumeDraftOf(prof.value, b ? { year: Number(b[1]), month: Number(b[2]) } : null), birthStored: !b });
      } else setResume(null);
    })();
  }, [figureApi, adapter, q]);
  const initial = useMemo<Partial<Draft>>(() => {
    const s = q.get('step') as Step | null;
    const o: Partial<Draft> = {};
    if (s && ['name', 'birth', 'face', 'colour', 'glasses', 'ears', 'confirm', 'dpType', 'dpAnimal', 'dpColour', 'dpLook', ...HUMAN_STEPS].includes(s)) o.step = s;
    // the DEFAULT profile (animal x colour x look) is the start; ?mode=photo (or any older-flow step / photo / mask param) starts the paid photo profile's older steps
    const legacyStep = !!s && ['face', 'colour', 'glasses', 'ears'].includes(s);
    if (q.get('mode') === 'photo' || legacyStep || q.get('photo') === '1' || q.get('mask')) o.mode = 'photo';
    // the human maker: ?step=hpHair (any hp step) or ?type=human start it; ?human=<json spec> / ?skin= ?hair= ?ears= prepare the person
    const humanStart = !!s && (HUMAN_STEPS as readonly string[]).includes(s) || q.get('type') === 'human';
    if (humanStart && !o.mode) {
      o.mode = 'human'; o.kind = 'human';
      const mc0 = q.get('mc') ?? q.get('colour'); const col = isMemberColorId(mc0) ? mc0 : 'sakura'; o.colour = col;
      const base = defaultHumanSpec(col); const sk = q.get('skin'); const hr = q.get('hair'); const ec = q.get('ears'); const ct = q.get('contour');
      const cand = { ...base, ...(sk != null ? { skin: Number(sk) } : {}), ...(ct ? { contour: ct } : {}), ...(hr ? { hair: hr === 'none' ? null : { id: hr.startsWith('hair-') ? hr : `hair-${hr}`, c: Number(q.get('haircolour') ?? 1) } } : {}), ...(ec ? { ears: ec } : {}), ...(q.get('beard') ? { facial: { id: `beard-${q.get('beard')}`, c: 'same' } } : {}), ...(q.get('cover') ? { cover: { id: q.get('cover') === 'hijab' || q.get('cover') === 'turban' ? q.get('cover') : `cover-${q.get('cover')}`, c: 'robe' } } : {}), ...(q.get('marks') ? { marks: (q.get('marks') as string).split(',').map((m) => `mark-${m}`) } : {}) };
      o.human = checkHumanSpec(cand) ?? base; o.earsPicked = !!ec;
    }
    const dpa = q.get('animal'); if (isProfileAnimalId(dpa) && (!o.mode || o.mode === 'default')) o.animal = dpa;
    const lk = q.get('look'); if (isLookId(lk)) o.look = lk;
    if (q.get('name')) o.name = q.get('name') as string;
    const b = (q.get('birth') ?? '').match(/^(\d{4})-(\d{1,2})$/);
    if (b) { o.birthYear = Number(b[1]); o.birthMonth = Number(b[2]); }
    const a = q.get('animal');
    if (o.mode === 'photo' && isAnimalId(a)) o.face = { kind: 'animal', id: a };
    else if (q.get('photo') === '1') o.face = { kind: 'photo', taken: true, consent: true };
    if (q.get('guardian') === '1') o.guardian = true;
    const gl = q.get('glasses'); if (isGlassesId(gl)) o.glasses = gl;
    const ea = q.get('ears'); if (isEarId(ea)) o.ears = ea;
    if (q.get('wear') === 'forehead') o.glassesWear = 'forehead';
    const mk = q.get('mask'); if (isMaskId(mk)) o.face = { kind: 'mask', id: mk };
    const mc = q.get('mc') ?? q.get('colour'); if (isMemberColorId(mc)) { o.colour = mc; if (!o.mode || o.mode === 'default') o.colourPicked = true; }
    const r = q.get('robe'); if (isRobeStyle(r)) o.robe = r;
    return o;
  }, [q]);
  return (
    <>
      {resume !== undefined && <ProfileFlow key={run} generator={generator} figureApi={figureApi} resume={resume ?? undefined} adapter={adapter} look={look} now={now} initial={initial} labNotes={q.get('notes') !== '0'} showPhoto={q.get('photoui') !== '0'} showHuman={q.get('human') !== '0'} photoEntry={q.get('photoentry') === '1'} animalStage={q.get('animalstage') === 'holo' ? 'holo' : q.get('animalstage') === 'big' ? 'big' : 'mirrors'} />}
      {q.get('chrome') !== '0' && (
        <button type="button" onClick={() => { try { localStorage.removeItem('obolo.profile.mock.v4'); } catch { /* */ } clearMockFigure(); setRun((n) => n + 1); }} style={{ position: 'fixed', right: 8, bottom: 8, zIndex: 9, minWidth: 44, minHeight: 44, fontSize: 11, opacity: 0.5, background: 'none', border: '1px solid #8883', color: 'inherit', borderRadius: 8 }}>lab: reset</button>
      )}
    </>
  );
}
export default function Page() { return <Suspense fallback={null}><Lab /></Suspense>; }
