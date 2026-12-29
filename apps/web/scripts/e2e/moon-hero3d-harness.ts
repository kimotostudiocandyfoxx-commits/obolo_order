// QA harness (no Next, no disk cache): boots the REAL Moon plaza world (components/moon3d/moonWorld.ts createMoonWorld) on a bare canvas with the lab's own option helpers,
// so the hero lane can be filmed / measured with a ~6 MB esbuild bundle instead of a 450 MB `next dev`. Query: ?animal= ?colour= ?look= ?robe= ?animals=1 ?friends=N ?arrival=1 ?rocket=0 ?hero=moonBody
import { createMoonWorld } from '@/components/moon3d/moonWorld';
import { fscaleFrom } from '@/lib/moon3d/scale';
import { rocketOverrideFrom } from '@/lib/moon3d/rocket';
import { craterFrom, floorFrom } from '@/lib/moon3d/groundOpts';
import { sofaVariantFrom } from '@/lib/moon3d/sofaGlb';
import { TYPES } from '@/lib/bluena/planetariumTheme';
import { preloadSofaAssets } from '@/components/moon3d/SofaModel';
import { loadRocketGlb } from '@/components/moon3d/rocketModel';
import { avatarSpecOf } from '@/lib/avatar/spec';
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { MEMBER_COLOR_IDS } from '@/lib/planet/memberColor';
import { U } from '@/lib/moon3d/feel';
import { LOOK_IDS } from '@/lib/profile/looksOverlay';

const q = new URLSearchParams(location.search);
const ROBES = ['classic', 'whitish', 'ombre', 'deep', 'midnight'] as const;
const labAnimalOf = (id: string) => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return avatarSpecOf({ animal: PROFILE_ANIMAL_IDS[h % 8], colour: MEMBER_COLOR_IDS[(h >> 3) % 8], look: LOOK_IDS[(h >> 6) % 3], robe: ROBES[(h >> 9) % 5] }); };
const canvas = document.getElementById('c') as HTMLCanvasElement;
const sofaV = sofaVariantFrom(q.get('sofa'));
const label = document.getElementById('lbl') as HTMLDivElement;
void preloadSofaAssets(sofaV).then(() => {
  const reduced = (() => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } })();
  const arrive = q.get('arrival') === '1' || (q.get('arrival') == null && q.get('rocket') !== '0' && q.has('animal') && !q.has('hero')); // like /lab/moonarrive: a rocket + an animal = the arrival
  const w = createMoonWorld({
    canvas, light: q.get('light') === '1', move: 'walk', hero: q.get('hero') === 'moonBody' ? 'moonBody' : 'moonBody', forceDome: false, standIn: false, sofa: 'glb', sofaVariant: sofaV, floor: floorFrom(q.get('floor')), crater: craterFrom(q.get('crater')),
    friendSource: 'moonWalk', fscale: fscaleFrom(q.get('fscale')), heads: 'lod', camNear: false, onLights: () => {}, member: 'p2', heroHead: null, heroRobe: null, friendHeads: undefined, pics: [],
    ...(q.get('hero') ? {} : { heroAnimal: { animal: q.get('animal') ?? 'dog', colour: q.get('colour') ?? 'sakura', look: q.get('look'), robe: q.get('robe') } }),
    friendAnimals: q.get('animals') === '0' ? undefined : labAnimalOf, liveAnimals: q.get('live') != null ? Number(q.get('live')) : undefined,
    browse: { sky: { onPick: () => {}, onLocked: () => {}, startId: 'moon' }, source: null, reduced: false, pl: TYPES[1], onEvent: () => {} },
    dpr: Number(q.get('dpr')) || 1, onPhase: () => {}, twoShot: { on: false, artOf: () => ({} as never), heroArt: () => ({} as never) }, onChatCancel: () => {}, onTap: () => {}, jump: { on: false, still: true }, skyBlocked: () => false, place: null,
    rocket: q.get('rocket') === '0' ? null : { override: rocketOverrideFrom(q.get('rocketat')), reduced, enter: true, launch: false, onLaunchComplete: () => false } as never,
    ...(arrive ? { arrival: { spec: null, planet: 'earth', reduced } } : {}), summon: null, onPreview: () => {}, onProject: (l: { id: string; x: number; y: number; vis: boolean }[]) => { (window as unknown as { __proj: unknown }).__proj = l; },
  } as never);
  (window as unknown as { __moon3d: unknown }).__moon3d = { world: w, U };
  const n = Number(q.get('friends') ?? (q.get('animals') ? 8 : 0));
  if (n) w.setFriends(Array.from({ length: n }, (_, i) => ({ userId: `f${i + 1}`, band: i < 3 ? 'near' : i < 6 ? 'mid' : 'far' })) as never, []);
  void (q.get('rocket') === '0' ? Promise.resolve(null) : loadRocketGlb()).then((d) => { if (q.get('rocket') !== '0') w.addRocket(d); });
  label.textContent = 'ready';
});
