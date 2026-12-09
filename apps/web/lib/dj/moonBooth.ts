/**
 * The Moon radio booth's rules (client 2026-12-09): the Venus console kept as it was, but with three modes so a first
 * timer is not lost and a keen one still learns a real controller — かんたん (play, SYNC, the crossfader, the pads), ふつう
 * (+ CUE, EQ, filter, channel faders, hot cues, LOOP), プロ (+ the tempo slider, FX, KEY). The real names stay (CUE, SYNC,
 * LOOP…) so what is learnt here works on real gear; a long press on any control explains it in Japanese. {bati}'s lesson
 * walks through the basics and opens the next mode. Pure: no React, no audio.
 */

export type BoothMode = 'easy' | 'normal' | 'pro';
export const BOOTH_MODES: BoothMode[] = ['easy', 'normal', 'pro'];
export const BOOTH_MODE_LABEL: Record<BoothMode, string> = { easy: 'かんたん', normal: 'ふつう', pro: 'プロ' };

/** every control the booth can show or hide */
export type ControlId =
  | 'play'
  | 'cue'
  | 'sync'
  | 'tempo'
  | 'jog'
  | 'track'
  | 'pads'
  | 'padMode'
  | 'hotcue'
  | 'loop'
  | 'key'
  | 'eq'
  | 'low'
  | 'filter'
  | 'fxMenu'
  | 'chFader'
  | 'xfader'
  | 'phase'
  | 'scratch'
  | 'auto';

/** the first mode each control appears in */
const FIRST: Record<ControlId, BoothMode> = {
  play: 'easy',
  sync: 'easy',
  jog: 'easy',
  track: 'easy',
  pads: 'easy',
  xfader: 'easy',
  phase: 'easy',
  scratch: 'easy',
  auto: 'easy',
  cue: 'normal',
  padMode: 'normal',
  hotcue: 'normal',
  loop: 'normal',
  eq: 'normal',
  low: 'normal',
  filter: 'normal',
  chFader: 'normal',
  tempo: 'pro',
  fxMenu: 'pro',
  key: 'pro',
};

const RANK: Record<BoothMode, number> = { easy: 0, normal: 1, pro: 2 };

/** shown in this mode — or because the lesson points at it right now */
export function shows(mode: BoothMode, id: ControlId, highlight?: ControlId | null): boolean {
  if (highlight === id || (highlight === 'low' && id === 'eq')) return true;
  return RANK[mode] >= RANK[FIRST[id]];
}

/** the pad modes, like a real controller's performance pads */
export type PadMode = 'hotcue' | 'sampler' | 'fx';
export const PAD_MODE_LABEL: Record<PadMode, string> = { hotcue: 'HOT CUE', sampler: 'SAMPLER', fx: 'FX' };

/** the pad modes a mode offers (かんたん: the sampler only; ふつう: + hot cues; プロ: + FX) */
export function padModes(mode: BoothMode): PadMode[] {
  return mode === 'easy' ? ['sampler'] : mode === 'normal' ? ['sampler', 'hotcue'] : ['sampler', 'hotcue', 'fx'];
}
/** the next pad mode on a tap of the selector (wraps; one the mode lacks falls back to the first) */
export function nextPadMode(mode: BoothMode, now: PadMode): PadMode {
  const list = padModes(mode);
  const i = list.indexOf(now);
  return list[(i + 1) % list.length] ?? list[0];
}
/** the pad mode to show now (one the mode no longer offers falls back) */
export const padModeIn = (mode: BoothMode, now: PadMode): PadMode => (padModes(mode).includes(now) ? now : padModes(mode)[0]);

/**
 * The one LOOP button (½ / ×2 folded into it): off → 4 beats → 8 → 2 → off. Returns what the tap does.
 */
export const LOOP_CYCLE = [4, 8, 2] as const;
export function loopTap(on: boolean, beats: number): { kind: 'on'; beats: number } | { kind: 'size'; beats: number } | { kind: 'off' } {
  if (!on) return { kind: 'on', beats: LOOP_CYCLE[0] };
  const i = (LOOP_CYCLE as readonly number[]).indexOf(beats);
  if (i < 0) return { kind: 'size', beats: LOOP_CYCLE[0] };
  if (i === LOOP_CYCLE.length - 1) return { kind: 'off' };
  return { kind: 'size', beats: LOOP_CYCLE[i + 1] };
}

/**
 * The beat alignment between the decks: how far deck B's beat is from deck A's, in beats (−0.5 … 0.5; + = B ahead),
 * and whether they are in phase (close in phase and in BPM). `phaseA` / `phaseB`: 0–1 into the current beat.
 */
export const IN_PHASE_BEATS = 0.06;
export const IN_TEMPO_BPM = 0.3;
export function beatOffset(phaseA: number, phaseB: number): number {
  let d = phaseB - phaseA;
  d -= Math.round(d);
  return d === 0.5 ? -0.5 : d;
}
export function alignment(a: { bpm: number | null; phase: number }, b: { bpm: number | null; phase: number }): { offset: number; drift: number | null; inPhase: boolean } {
  if (!a.bpm || !b.bpm) return { offset: 0, drift: null, inPhase: false };
  const offset = beatOffset(a.phase, b.phase);
  const drift = b.bpm - a.bpm;
  return { offset, drift, inPhase: Math.abs(offset) <= IN_PHASE_BEATS && Math.abs(drift) <= IN_TEMPO_BPM };
}

/** the long-press explanations (PROVISIONAL wording) */
export const EXPLAIN: Record<ControlId, string> = {
  play: '▶II：曲をかける・とめる',
  cue: 'CUE：曲の始まりの位置を決める。押しているあいだだけ、そこから鳴る',
  sync: 'SYNC：もう片方の曲と、テンポと拍をそろえる',
  tempo: 'テンポ：曲の速さを変える。2つの曲の拍をそろえるのに使う',
  jog: 'ジョグ：回すと曲が進む・もどる。ふちを回すと少しだけずらせる',
  track: '曲名：タップすると、かける曲をえらべる',
  pads: 'パッド：押すと音や効果が鳴る。上のボタンで種類を切り替え',
  padMode: 'パッドの切り替え：HOT CUE（好きな位置に飛ぶ）・SAMPLER（音を鳴らす）・FX（効果をかける）',
  hotcue: 'HOT CUE：押した位置を覚えて、次に押すとそこへ飛ぶ',
  loop: 'LOOP：同じところをくり返す。押すたびに 4拍→8拍→2拍→おわり',
  key: 'KEY：テンポを変えても、声の高さを変えない',
  eq: 'EQ：HI（高い音）・MID（まんなか）・LOW（低い音）の大きさ',
  low: 'LOW：低い音（ドラムやベース）の大きさ。つなぐときに下げる',
  filter: 'FILTER：左に回すとこもった音、右に回すとシャカシャカした音',
  fxMenu: 'FX：エコーなどの効果をえらぶ（長押しでメニュー）',
  chFader: 'チャンネルフェーダー：それぞれの曲の大きさ',
  xfader: 'クロスフェーダー：左右の曲を切り替える・まぜる',
  phase: '曲名とBPM：2つの曲の拍がそろうと、BPMが金色に光る',
  scratch: 'スクラッチ：押すと「キュキュッ」。いつも拍に合わせて鳴る',
  auto: 'つなぐ：押すだけで、8小節かけて反対の曲へ、プロみたいにつなぐ',
};

// --- {bati}'s lessons --------------------------------------------------------------------------------------------------

/** what the booth looks like right now (for the lesson's checks) */
export type BoothSnapshot = {
  aPlaying: boolean;
  bPlaying: boolean;
  bLoaded: boolean;
  /** SYNC pressed on deck B since the step began */
  bSynced: boolean;
  /** deck B's LOW knob (dB) */
  lowB: number;
  /** 0 = deck A only … 1 = deck B only */
  crossfader: number;
  hotCueSet: boolean;
  loopOn: boolean;
  /** seconds the decks have stayed in phase without SYNC */
  inPhaseFor: number;
};

export type LessonStep = { id: string; control: ControlId; line: string; done: (s: BoothSnapshot) => boolean; deck?: 0 | 1 };
export type Lesson = { id: number; title: string; steps: LessonStep[]; unlocks: BoothMode; end: string };

/** PROVISIONAL lines */
export const LESSONS: Lesson[] = [
  {
    id: 1,
    title: 'DJのきほん',
    unlocks: 'normal',
    end: 'できた！ これでDJのきほんはバッチリ。次は「ふつうのわざ」もやってみよう',
    steps: [
      { id: 'playA', control: 'play', deck: 0, line: 'まずは左の曲をかけよう。▶II をタップ！', done: (s) => s.aPlaying },
      { id: 'syncB', control: 'sync', deck: 1, line: '右の曲もかけて、SYNC でテンポをそろえよう', done: (s) => s.bPlaying && s.bSynced },
      { id: 'lowB', control: 'low', deck: 1, line: '右の LOW を下げてみて。低い音がぶつからなくなるよ', done: (s) => s.lowB <= -12 },
      { id: 'xfade', control: 'xfader', line: 'クロスフェーダーを右へ。曲がきりかわるよ！', done: (s) => s.crossfader >= 0.85 },
    ],
  },
  {
    id: 2,
    title: 'ふつうのわざ',
    unlocks: 'pro',
    end: 'すごい！ 本物のDJの動きだよ。チャレンジにも挑戦してみてね',
    steps: [
      { id: 'hotcue', control: 'hotcue', deck: 0, line: 'HOT CUE を押すと、その位置を覚えるよ。押してみて', done: (s) => s.hotCueSet },
      { id: 'loop', control: 'loop', deck: 0, line: 'LOOP で同じところをくり返そう', done: (s) => s.loopOn },
      { id: 'beat', control: 'phase', line: 'テンポのつまみで2曲の拍をそろえよう。そろうとBPMが金色に光るよ', done: (s) => s.inPhaseFor >= 2 },
    ],
  },
];

export type LessonState = { lesson: number; step: number } | null;

/** the step a lesson is on, or null */
export function lessonStep(st: LessonState): LessonStep | null {
  if (!st) return null;
  return LESSONS.find((l) => l.id === st.lesson)?.steps[st.step] ?? null;
}

/**
 * One check of the lesson: the step done → the next (and its line), the last done → the lesson's end (and what it
 * unlocks). Steps already satisfied when they start move on at once.
 */
export function lessonTick(st: LessonState, snap: BoothSnapshot): { state: LessonState; say?: string; finished?: Lesson } {
  if (!st) return { state: null };
  const lesson = LESSONS.find((l) => l.id === st.lesson);
  if (!lesson) return { state: null };
  const step = lesson.steps[st.step];
  if (!step || !step.done(snap)) return { state: st };
  const next = st.step + 1;
  if (next >= lesson.steps.length) return { state: null, say: lesson.end, finished: lesson };
  return { state: { lesson: st.lesson, step: next }, say: lesson.steps[next].line };
}

// --- what is kept per member ---------------------------------------------------------------------------------------------

/**
 * `stars`: the best stars per challenge (client 2026-12-09, lib/dj/beginner.ts); `asked`: the day {bati} last offered
 * one (at most once a day)
 */
export type BoothPrefs = { mode: BoothMode; done: number[]; stars: Record<string, number>; asked: string | null };
export const DEFAULT_PREFS: BoothPrefs = { mode: 'easy', done: [], stars: {}, asked: null };

/** the modes this member may pick freely — every mode stays switchable (the lessons open them as a suggestion) */
export function unlockedBy(done: readonly number[]): BoothMode {
  return done.includes(2) ? 'pro' : done.includes(1) ? 'normal' : 'easy';
}
/** the next lesson to offer (null when all are done) */
export const nextLesson = (done: readonly number[]): Lesson | null => LESSONS.find((l) => !done.includes(l.id)) ?? null;

/** a lesson finished: remembered, and the booth moves up to the mode it opens (never down) */
export function finishLesson(p: BoothPrefs, lesson: Lesson): BoothPrefs {
  const done = p.done.includes(lesson.id) ? p.done : [...p.done, lesson.id].sort();
  const mode = RANK[lesson.unlocks] > RANK[p.mode] ? lesson.unlocks : p.mode;
  return { ...p, mode, done };
}

export function parsePrefs(raw: unknown): BoothPrefs {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<BoothPrefs>;
  const mode = BOOTH_MODES.includes(o.mode as BoothMode) ? (o.mode as BoothMode) : 'easy';
  const done = Array.isArray(o.done) ? [...new Set(o.done.filter((n): n is number => LESSONS.some((l) => l.id === n)))].sort() : [];
  return { mode, done, stars: parseStars(o.stars), asked: typeof o.asked === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.asked) ? o.asked : null };
}
/** the stars kept per challenge: short ids, 1–3 each */
export function parseStars(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 24)) if (/^[a-z0-9]{1,16}$/i.test(k) && Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 3) out[k] = v as number;
  return out;
}
const mergeStars = (a: Record<string, number>, b: Record<string, number>) => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = Math.max(out[k] ?? 0, v);
  return out;
};

const KEY = (member: string) => `obolo.djBooth.${member || 'me'}`;
export function readPrefs(member: string): BoothPrefs {
  return readLocalPrefs(member) ?? DEFAULT_PREFS;
}
/** this device's copy, or null when this device has none yet (a new device takes the server's) */
export function readLocalPrefs(member: string): BoothPrefs | null {
  try {
    const raw = localStorage.getItem(KEY(member));
    return raw ? parsePrefs(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/**
 * Client 2026-12-09: the prefs are kept on the server too (GET/PUT /me/dj-booth), so another device starts where this one
 * left off. Merge: finished lessons from both; the mode this device chose wins when it has a copy, else the server's.
 */
export function mergePrefs(local: BoothPrefs | null, remote: BoothPrefs | null): BoothPrefs {
  if (!local && !remote) return DEFAULT_PREFS;
  const done = [...new Set([...(local?.done ?? []), ...(remote?.done ?? [])])].sort((a, b) => a - b);
  const stars = mergeStars(local?.stars ?? {}, remote?.stars ?? {});
  const asked = [local?.asked, remote?.asked].filter((x): x is string => !!x).sort().pop() ?? null;
  return parsePrefs({ mode: (local ?? remote)!.mode, done, stars, asked });
}
const starsKey = (s: Record<string, number>) => Object.keys(s).sort().map((k) => `${k}${s[k]}`).join();
export const samePrefs = (a: BoothPrefs, b: BoothPrefs) => a.mode === b.mode && a.done.join() === b.done.join() && starsKey(a.stars) === starsKey(b.stars) && a.asked === b.asked;
export function savePrefs(member: string, p: BoothPrefs) {
  try {
    localStorage.setItem(KEY(member), JSON.stringify(p));
  } catch {
    /* private mode: this visit only */
  }
}

// --- client 2026-12-09 (after R71): the booth opens free, the radio flow is short, the lessons open with Order ---------

/**
 * The booth opens as a plain booth: every control shown (no かんたん / ふつう / プロ hiding anything). The stored mode is
 * kept for older pages and otherwise ignored.
 */
export const FREE_MODE: BoothMode = 'pro';

/** {bati}'s lessons and the challenges open once the member is Obolo Order (`member`: isActiveMember of Me) */
export const lessonsOpen = (member: boolean): boolean => member;
export const LESSON_LOCKED_NOTE = 'オーダーになると、ひらくよ';

/**
 * The radio magic's guide (big text, {bati} pointing): ① talk about your song (ON AIR) → ② play it → ③ ON AIR again to
 * end. That alone is the radio magic. A member whose voice is not recorded (under 13 …) skips the talking: {bati} says
 * the intro and the song plays.
 */
export type RadioGuideStep = 'intro' | 'talk' | 'song' | 'finish';
export type RadioGuideState = { phase: 'cold' | 'ready' | 'onair' | 'saving' | 'done'; songStarted: boolean; mediaOk: boolean; dismissed: boolean; busy: boolean };
export function radioGuideStep(s: RadioGuideState): RadioGuideStep | null {
  if (s.dismissed || s.busy) return null;
  if (s.phase === 'ready') return 'intro';
  if (s.phase !== 'onair') return null;
  if (s.songStarted) return 'finish';
  return s.mediaOk ? 'talk' : 'song';
}
/** PROVISIONAL lines: the big line, the small line under it, and the control {bati} points at */
export const RADIO_GUIDE: Record<RadioGuideStep, { line: string; sub: string; point: 'onair' | 'play' }> = {
  intro: { line: 'まず、曲の紹介をしゃべってみよう', sub: '〔ON AIR〕を押して、「こんな曲を作りました」って話してね', point: 'onair' },
  talk: { line: '話しおわったら、曲をかけよう！', sub: '〔▶ 曲をかける〕を押すと、きみの曲がながれるよ', point: 'play' },
  song: { line: 'じゃあ、曲をかけよう！', sub: '〔▶ 曲をかける〕を押すと、きみの曲がながれるよ', point: 'play' },
  finish: { line: 'いい感じ！', sub: '曲がながれたら、もう一度〔ON AIR〕を押して放送おわり', point: 'onair' },
};
/** {bati}'s intro for a member who does not talk (said into the show) */
export const radioIntroLine = (title: string) => (title ? `今日の一曲、「${title.slice(0, 24)}」。聴いてね！` : '今日の一曲、聴いてね！');

/** 〔つぎへ〕 in a lesson: the step counted as done (the same result as lessonTick when the step is done) */
export function lessonSkip(st: LessonState): { state: LessonState; say?: string; finished?: Lesson } {
  if (!st) return { state: null };
  const lesson = LESSONS.find((l) => l.id === st.lesson);
  if (!lesson) return { state: null };
  const next = st.step + 1;
  if (next >= lesson.steps.length) return { state: null, say: lesson.end, finished: lesson };
  return { state: { lesson: st.lesson, step: next }, say: lesson.steps[next].line };
}
