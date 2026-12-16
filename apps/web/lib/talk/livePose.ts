/**
 * client 2026-12-14 — 「ライブ」, the new version's chat (design/spec/chat-v2.md): what the moving figure (the member's 4.3-head
 * painted rig, lib/rig) does for a line — its expression, its body clip, and the pose it strikes.
 *
 * Pure: no DOM. The poses come from two places, the same way:
 *  - the painted views every member-43 rig already has (wave / reach / fly / sit — BUILTIN_POSES), and
 *  - the pose library (design/spec/member-poses.md, made in parallel): `<rig>/poses/index.json` lists more painted poses
 *    ({ id, view, tags, level, hold? }); each pose's parts are merged into the rig like the ears are. Whatever the library
 *    lists is picked automatically by the same tags — a new pose needs no code here.
 */
import type { ChatMood } from './chatFx';
import type { TalkFace } from '@obolo/shared';
import type { Clip } from '@/lib/rig/anim';

/** what the fitted face states can show (lib/rig/gl Figure.expr) */
export type LiveExpr = 'smile' | 'surprise' | 'sad';

/** a pose: a painted view of the rig, the moods it fits, and how big a moment it is (1 everyday, 2 big, 3 the 決め / 神々しい) */
export type LivePose = { id: string; view: string; tags: readonly string[]; level: 1 | 2 | 3; hold?: number; /** library poses: the words that call it, and its small accent while it holds */ words?: readonly string[]; accent?: LiveAccent };
export type LiveAccent = 'bob' | 'float' | 'pop' | 'sway' | 'none';

/** the tags a line can carry: its mood (lib/talk/chatFx ChatMood) plus a few the words themselves say */
export type LiveTag = ChatMood | 'greet' | 'bye' | 'point' | 'question' | 'doya' | 'divine';

/** the painted views every member-43 rig has (design/spec/member-look.md): the library adds to these */
export const BUILTIN_POSES: readonly LivePose[] = [
  { id: 'wave', view: 'wave', tags: ['greet', 'bye', 'joy', 'laugh', 'celebrate'], level: 2, hold: 2600 },
  { id: 'reach', view: 'reach', tags: ['point', 'question', 'praise', 'doya', 'angry', 'surprise'], level: 2, hold: 2400 },
  { id: 'fly', view: 'fly', tags: ['divine', 'magic', 'moved', 'celebrate', 'praise'], level: 3, hold: 3400 },
  { id: 'sit', view: 'sit', tags: ['calm', 'awkward', 'fail'], level: 1, hold: 3000 },
];

const WORD_TAGS: [LiveTag, RegExp][] = [
  ['greet', /^(おは|こんにち|こんばん|やっほ|やあ|ハロー|はろー|はじめまして|ひさしぶり|久しぶり)/],
  ['bye', /(またね|ばいばい|バイバイ|おやすみ|じゃあね|また明日|またあした)/],
  ['point', /(みて|見て|これ|あれ|ほら|こっち|ここ)/],
  ['question', /[?？]$/],
  ['doya', /(どや|ドヤ|どうだ|見たか|まかせて|任せて|余裕|天才)/],
  ['divine', /(奇跡|伝説|神|運命|誓|光あれ|ひかり)/],
];

/** the tags of a line: its mood and what its words say */
export function liveTags(text: string, mood: ChatMood): LiveTag[] {
  const t = (text ?? '').trim();
  const out: LiveTag[] = [mood];
  for (const [tag, re] of WORD_TAGS) if (re.test(t)) out.push(tag);
  return out;
}

/** a small stable random 0..1 from a string (the same line strikes the same pose every time it is seen) */
export function seeded(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return (h % 10007) / 10007;
}

/**
 * the pose a line strikes, or null (they talk standing). Level 1 lines only pose for a greeting or a goodbye (a wave);
 * level 2 picks a big-reaction pose that fits a tag; level 3 the 決め / 神々しい one (any level-3 pose fitting a tag, else
 * the strongest that fits). Library poses (`more`) win over the built-in ones on a tie. Only views the rig has count.
 */
export function pickLivePose(o: { text: string; mood: ChatMood; level: 1 | 2 | 3; seed: string; has: (view: string) => boolean; more?: readonly LivePose[] }): LivePose | null {
  const tags = liveTags(o.text, o.mood);
  const all = [...(o.more ?? []), ...BUILTIN_POSES].filter((p) => o.has(p.view));
  const t = (o.text ?? '').toLowerCase();
  const called = (p: LivePose) => !!p.words?.some((w) => w && t.includes(w.toLowerCase()));
  const fits = (p: LivePose) => called(p) || p.tags.some((x) => tags.includes(x as LiveTag));
  let pool: LivePose[];
  if (o.level === 1) {
    if (!tags.includes('greet') && !tags.includes('bye')) return null;
    pool = all.filter((p) => fits(p) && p.level <= 2 && (p.tags.includes('greet') || p.tags.includes('bye')));
  } else if (o.level === 2) {
    pool = all.filter((p) => fits(p) && p.level === 2);
    if (!pool.length) pool = all.filter((p) => fits(p) && p.level === 1);
  } else {
    pool = all.filter((p) => fits(p) && p.level === 3);
    if (!pool.length) pool = all.filter((p) => p.level === 3);
    if (!pool.length) pool = all.filter((p) => fits(p) && p.level === 2);
  }
  if (!pool.length) return null;
  // the library's own poses first (newer, made for this), then a stable pick among the equals
  // a pose its own words call for wins; then the library's own poses (newer, made for this); then a stable pick
  const said = pool.filter(called);
  const lib = (said.length ? said : pool).filter((p) => o.more?.includes(p));
  const from = lib.length ? lib : said.length ? said : pool;
  return from[Math.floor(seeded(o.seed) * from.length) % from.length];
}

/** the face of a line on the fitted states (shy smiles with the head down — see liveClip) */
export function liveExpr(face: TalkFace | undefined, mood?: ChatMood): LiveExpr | undefined {
  if (face === 'smile' || face === 'shy') return 'smile';
  if (face === 'surprised') return 'surprise';
  if (face === 'sad') return 'sad';
  if (face === 'thinking') return undefined;
  if (!mood) return undefined;
  if (mood === 'joy' || mood === 'laugh' || mood === 'celebrate' || mood === 'praise' || mood === 'moved' || mood === 'awkward') return 'smile';
  if (mood === 'surprise' || mood === 'shock') return 'surprise';
  if (mood === 'fail') return 'sad';
  return undefined;
}

/** the body clip: talking while their words come out, a head tilt while thinking or shy, else idle (breathing, sway, blinks) */
export function liveClip(state: 'idle' | 'talk' | 'listen' | 'think', face?: TalkFace): Clip {
  if (state === 'think' || face === 'thinking' || face === 'shy') return 'tilt';
  if (state === 'talk') return 'talk';
  return 'idle';
}

/** the view the figure stands in: the back for the viewer seen over the shoulder, else 3/4 toward the one they face */
export function liveStandView(o: { back: boolean; has: (v: string) => boolean }): string {
  if (o.back && o.has('back')) return 'back';
  return o.has('q3') ? 'q3' : 'front';
}

/** the views' order for a turn's direction (the wipe sweeps the way the figure turns) */
const TURN_ORDER = ['back', 'side', 'q3', 'front', 'point', 'reach', 'wave', 'sit', 'fly'];
export const turnDir = (from: string, to: string): 1 | -1 => (TURN_ORDER.indexOf(to) >= TURN_ORDER.indexOf(from) ? 1 : -1);

/** how many moving figures one screen keeps live at once (the rest stand in their painted look) */
export const LIVE_MAX = 4;

/**
 * the pose library's catalogue (lib/rig/poses.ts, `<rig>/poses/poses.json`: { cats, poses: { [id]: { cat, mood, tr, expr,
 * accent, views } }, views }) read as LivePoses: the category gives the size of the moment (神々しい / 決め / スタイリッシュ are
 * the level-3 ones), the category and the pose's own moods give the tags, its trigger words call it by name.
 */
const CAT: Record<string, { level: 1 | 2 | 3; tags: LiveTag[]; hold: number }> = {
  doya: { level: 2, tags: ['doya', 'praise'], hold: 2600 },
  ou: { level: 2, tags: ['doya', 'angry'], hold: 2800 },
  kami: { level: 3, tags: ['divine', 'magic', 'moved'], hold: 3400 },
  kime: { level: 3, tags: ['celebrate', 'praise', 'joy'], hold: 3000 },
  st: { level: 3, tags: ['doya', 'celebrate'], hold: 3200 },
  re: { level: 2, tags: [], hold: 2400 },
  gr: { level: 1, tags: ['greet', 'bye'], hold: 2400 },
  em: { level: 2, tags: [], hold: 2600 },
  co: { level: 2, tags: ['laugh', 'awkward'], hold: 2600 },
};
const MOOD: [RegExp, LiveTag][] = [
  [/proud|confident|smug|cool/, 'doya'],
  [/happy|joy|glad|cheer/, 'joy'],
  [/laugh|funny|silly/, 'laugh'],
  [/surpris|shock|startl/, 'surprise'],
  [/shock/, 'shock'],
  [/sad|cry|fail|down|sulk/, 'fail'],
  [/angry|mad|pout/, 'angry'],
  [/love|moved|touched|thank/, 'moved'],
  [/shy|awkward|embarrass/, 'awkward'],
  [/calm|sleepy|think|relax/, 'calm'],
  [/celebrat|party|win|victory/, 'celebrate'],
  [/prais|clap|great/, 'praise'],
  [/holy|divine|god|magic|myst/, 'divine'],
  [/greet|hello|wave|bow/, 'greet'],
  [/bye/, 'bye'],
  [/point/, 'point'],
  [/question|wonder/, 'question'],
];
export function libraryPoses(lib: { poses?: Record<string, { cat?: string; mood?: string[]; tr?: string[]; accent?: string; views?: string[] }> } | null | undefined): LivePose[] {
  const out: LivePose[] = [];
  for (const [id, m] of Object.entries(lib?.poses ?? {})) {
    const c = CAT[m.cat ?? ''] ?? { level: 2 as const, tags: [], hold: 2600 };
    const tags = new Set<string>(c.tags);
    for (const mood of m.mood ?? []) for (const [re, tag] of MOOD) if (re.test(mood.toLowerCase())) tags.add(tag);
    const accent = (['bob', 'float', 'pop', 'sway', 'none'] as const).find((a) => a === m.accent);
    out.push({ id, view: m.views?.includes(id) === false && m.views?.[0] ? m.views[0] : id, tags: [...tags], level: c.level, hold: c.hold, words: m.tr ?? [], ...(accent ? { accent } : {}) });
  }
  return out;
}

/** a pose's accent at t seconds into it: the feet's lift (× the figure's height) and a scale about the feet */
export function liveAccentAt(a: LiveAccent | undefined, t: number): { lift: number; scale: number } {
  if (a === 'bob') return { lift: 0.018 * Math.max(0, Math.exp(-t * 3) * Math.sin(t * 14)) + 0.004 * Math.sin(t * 2.2), scale: 1 };
  if (a === 'float') return { lift: 0.035 * (0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, t / 0.8))) + 0.012 * Math.sin(t * 1.4), scale: 1 };
  if (a === 'pop') {
    const k = Math.exp(-t * 5) * Math.sin(t * 18);
    return { lift: 0.02 * Math.max(0, k), scale: 1 + 0.05 * k };
  }
  return { lift: 0, scale: 1 };
}

/** this browser's tester switch 〔ライブの見本の姿〕: people without a rig of their own get a synthetic sample one (lab faces) */
export const LIVE_SAMPLE_KEY = 'obolo.liveRigSample';
const SAMPLE_FACES = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'] as const;
const SAMPLE_ROBES = ['red', 'teal', 'cobalt', 'violet', 'green', 'pink', 'gold'] as const;
/** face method D (2026-12-16): each sample member's head is painted once with one ear kind — hood up the same kind sits
 * on the hood, so the sample keeps the ears its painted head has */
export const SAMPLE_EARS: Record<(typeof SAMPLE_FACES)[number], string> = { p1: 'fox', p2: 'bear', p3: 'rabbit', p4: 'bear', p5: 'cat', p6: 'hamster', p7: 'fox', p8: 'cat' };
/** a stable synthetic rig for an id (the same person always gets the same sample) */
export function sampleRigOf(id: string): { face: string; robe: string; ears: string } {
  const n = Math.floor(seeded(id) * 10007);
  const face = SAMPLE_FACES[n % SAMPLE_FACES.length];
  return { face, robe: SAMPLE_ROBES[(n >> 3) % SAMPLE_ROBES.length], ears: SAMPLE_EARS[face] };
}
/**
 * the rigs of the people on a screen, for those in ライブ: their own (look.rig), else — only with the tester switch, and
 * never for a story character — a sample. At most LIVE_MAX, the viewer's partner(s) first (the order given).
 */
export function liveRigsOf<T extends { id: string; look?: { rig?: { body?: string; face: string; robe?: string | null; ears?: string | null } | null } | null }>(
  people: readonly T[],
  liveOf: Readonly<Record<string, true>>,
  sample: boolean,
  /** story characters keep their own art (never a sample) */
  cast: (id: string) => boolean = () => false,
): Record<string, { base: string; face: string; robe?: string | null; ears?: string | null }> {
  const out: Record<string, { base: string; face: string; robe?: string | null; ears?: string | null }> = {};
  for (const p of people) {
    if (!liveOf[p.id] || Object.keys(out).length >= LIVE_MAX) continue;
    const r = p.look?.rig ?? (sample && !cast(p.id) ? sampleRigOf(p.id) : null);
    if (r?.face) out[p.id] = { base: `/rig/${('body' in r && r.body) || 'member-43'}`, face: r.face, robe: r.robe ?? null, ears: r.ears ?? null };
  }
  return out;
}
export function liveSampleOn(): boolean {
  try {
    return typeof window !== 'undefined' && (localStorage.getItem(LIVE_SAMPLE_KEY) === '1' || new URLSearchParams(window.location.search).get('liveRig') === 'sample');
  } catch {
    return false;
  }
}
