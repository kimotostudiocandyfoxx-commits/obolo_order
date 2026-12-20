/**
 * Sticker script v1: the "director's notes" of an OFFICIAL motion sticker (design/spec/moon-core/STICKER-SHOP.md).
 * A script is authored ONCE by us and is the same for every user; only the sprite sheet (the key pictures, drawn with the user's own face)
 * differs per user. A script says which KEY PICTURES are shown when (hold / blend / code tween between them), WHEN the text appears and HOW,
 * and what the CAMERA does. The number of key pictures is NOT fixed: ONE flat price (¥8) means ONE cost budget; the cap on key pictures
 * comes out of the arithmetic below (27). The 6x4 sheet of the default pack is just a 24-key packing. Pure types + validator (no DOM, no deps).
 */
export const SCRIPT_VERSION = 1 as const;

/**
 * ONE flat price: every official sticker costs exactly 8 yen (owner 2026-12-20). The mana price rule is ceil(cost / (1 - 3.6%) x 1.08),
 * so the generation cost one sticker may incur is 8 x 0.964 / 1.08 = 7.14 yen. A script whose ESTIMATED cost exceeds it is rejected.
 */
export const PRICE_YEN = 8;
export const COST_BUDGET_YEN = (PRICE_YEN * 0.964) / 1.08; // 7.1407
export const COST_MODEL = {
  /** FLUX.2 klein 9B KV edit, 512x768, Runware */
  perPictureYen: 0.161,
  /** assumed average tries per key picture (gates, rerolls) */
  retryFactor: 1.5,
  /** the one paid face-fit preview picture */
  previewYen: 0.161,
  /** vision QA (hood peek etc.), placeholder */
  qaYen: 0.4,
} as const;
/** estimated generation cost (yen) of a sticker with `keys` key pictures */
export function estimateCostYen(keys: number): number {
  const C = COST_MODEL;
  return keys * C.perPictureYen * C.retryFactor + C.previewYen + C.qaYen;
}
/** the largest key count whose estimate fits the budget (27 with the numbers above) */
export const MAX_KEYS = (() => {
  let k = 0;
  while (estimateCostYen(k + 1) <= COST_BUDGET_YEN + 1e-12) k++;
  return k;
})();
/** size budget of ONE sticker's sheet: file <= 400 KB (the same cap as the free defaults); decoded <= 12 MB (a 6x5 sheet of 256x384 cells = 11.8 MB) */
export const SHEET_BUDGET = { minKeys: 2, maxKeys: MAX_KEYS, maxBytes: 400 * 1024, maxDecodedBytes: 12 * 1024 * 1024 } as const;
export const DEFAULT_PACK = 'default';

export const SCRIPT_LIMITS = {
  maxTotalMs: 2500,
  maxSteps: 48,
  minStepMs: 40,
  minFps: 4,
  maxFps: 24,
  maxCellW: 256,
  maxCellH: 384,
  maxTextCues: 12,
  maxCameraCues: 10,
  maxSoundCues: 4,
  maxLiteralChars: 8,
  minCueMs: 80,
  zoomMin: 0.8,
  zoomMax: 2.5,
  /** shake amplitude as a fraction of the stage width */
  shakeMaxAmp: 0.04,
  shakeMinHz: 4,
  shakeMaxHz: 16,
  /** the sum of all shake durations */
  shakeMaxTotalMs: 900,
  tintMaxAlpha: 0.35,
  /** a tint must not flash: each tint cue lasts at least this long, and there are at most 3 of them (photosensitivity: <= 3 changes per second) */
  tintMinMs: 250,
  maxTintCues: 3,
  textScaleMin: 0.6,
  textScaleMax: 3,
} as const;

export const EMOTIONS = ['neutral', 'happy', 'laugh', 'angry', 'sad', 'surprised', 'shy', 'thinking', 'love', 'smug'] as const;
export type StickerEmotion = (typeof EMOTIONS)[number];
export const EASINGS = ['linear', 'easeIn', 'easeOut', 'easeInOut', 'backOut', 'elasticOut', 'steps'] as const;
export type Easing = (typeof EASINGS)[number];
export const TEXT_MODES = ['fade', 'pop', 'type', 'slam', 'rise', 'shakeIn'] as const;
export type TextMode = (typeof TEXT_MODES)[number];
export const TEXT_SPLITS = ['none', 'char', 'word', 'line'] as const;
export type TextSplit = (typeof TEXT_SPLITS)[number];
export const TINTS = ['red', 'gold', 'blue', 'dark', 'pink'] as const;
export type Tint = (typeof TINTS)[number];
/** how a step gets to the NEXT step: cut = hold this key then switch; cross = crossfade; tween = code in-between of this key's pose (xf) */
export const BLENDS = ['cut', 'cross', 'tween'] as const;
export type Blend = (typeof BLENDS)[number];

/** relative stage coordinates: x,y in 0..1 (0,0 = top-left of the stage the sticker is shown in) */
export interface Pt { x: number; y: number }

/** code-driven transform of the figure reached at the END of a step (relative to the figure's rest position): the squash/stretch/sway that saves key pictures */
export interface Xf { dx?: number; dy?: number; sx?: number; sy?: number; rot?: number }
/** one step of the picture timeline */
export interface KeyStep {
  /** index of the key picture in the sheet (0-based; the same key may be used many times) */
  key: number;
  /** how long this step lasts (ms); default = 1000 / fps. Per-frame durations = different ms per step */
  ms?: number;
  blend?: Blend;
  ease?: Easing;
  xf?: Xf;
}

export interface TextCue {
  /** ms from script start */
  t: number;
  /** the cue ends at t+dur; the chat keeps the final line visible after the script as plain text */
  dur: number;
  /** 'message' = the line the user typed; 'literal' = a fixed word of the sticker (an effect word like ドンッ) */
  from: 'message' | 'literal';
  literal?: string;
  mode: TextMode;
  split: TextSplit;
  /** delay between pieces when split != none (ms) */
  staggerMs?: number;
  /** relative size 0.6..3 (1 = normal chat size) */
  scale: number;
  weight: 400 | 500 | 700 | 900;
  pos: Pt;
  align?: 'left' | 'center' | 'right';
  /** degrees, small */
  tilt?: number;
}

interface CamBase { t: number; dur: number; ease?: Easing }
export type CameraCue =
  /** zoom / push (scale > 1) / pull (scale < 1): `scale` is the ABSOLUTE camera scale at the end of the cue (1 = whole sticker); `focus` is the point kept centred */
  | (CamBase & { kind: 'zoom'; scale: number; focus: Pt })
  | (CamBase & { kind: 'shake'; amp: number; hz: number })
  /** hit-stop: camera and the picture timeline freeze for `dur` (emphasis) */
  | (CamBase & { kind: 'hold' })
  /** cut-in framing: bars/diagonal/circle frame around a close crop of `focus` (manga-like); ends when the cue ends */
  | (CamBase & { kind: 'cutin'; shape: 'bars' | 'diag' | 'circle'; scale: number; focus: Pt })
  | (CamBase & { kind: 'tint'; color: Tint; alpha: number })
  | (CamBase & { kind: 'pan'; to: Pt });
export const CAMERA_KINDS = ['zoom', 'shake', 'hold', 'cutin', 'tint', 'pan'] as const;

/** optional, later: a short sound from OUR sound bank (no user audio); played only if sound is on and effects are not reduced */
export interface SoundCue { t: number; sound: string; gain: number }

export interface StickerScript {
  v: typeof SCRIPT_VERSION;
  /** catalogue id, e.g. 'angry-a' */
  id: string;
  title: { ja: string; en?: string };
  emotion: StickerEmotion;
  /** pack id, e.g. 'daily', 'default' */
  pack: string;
  /** the sprite sheet LAYOUT every user's render of this sticker has (the url is per user, not part of the script). rows = ceil(keys / cols) */
  sheet: { keys: number; cols: number; cellW: number; cellH: number };
  /** default step length is 1000/fps; stepped feel: 6-12 for light/standard, up to 24 for rich */
  fps: number;
  /** the picture timeline; the clip ends when the steps end and holds its last picture until the script ends (or loops, see loop) */
  steps: KeyStep[];
  loop: boolean;
  /** total script length (ms) <= 2500, >= the clip length */
  durationMs: number;
  /** which key picture is the poster / the reduced-effects picture */
  reducedKey: number;
  text: TextCue[];
  camera: CameraCue[];
  sound?: SoundCue[];
}

export type ScriptProblemCode =
  | 'type' | 'version' | 'id' | 'emotion' | 'pack' | 'title' | 'cost' | 'sheet' | 'fps' | 'steps' | 'duration' | 'reduced-key' | 'count' | 'time'
  | 'range' | 'enum' | 'literal' | 'shake-total' | 'tint' | 'unknown-key' | 'sound';
export interface ScriptProblem { path: string; code: ScriptProblemCode; msg: string }
export interface ScriptResult { ok: boolean; problems: ScriptProblem[] }

const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const inEnum = <T extends string>(list: readonly T[], x: unknown): x is T => typeof x === 'string' && (list as readonly string[]).includes(x);

/** length of the picture timeline in ms (each step: its ms, else 1000/fps) */
export function clipMs(s: Pick<StickerScript, 'steps' | 'fps'>): number {
  return s.steps.reduce((a, st) => a + (st.ms ?? 1000 / s.fps), 0);
}
/** steps that show every key once at the script's fps (used by the three defaults and by simple light stickers) */
export const uniformSteps = (keys: number): KeyStep[] => Array.from({ length: keys }, (_, key) => ({ key }));
/** size of the sheet picture in px for a layout */
export const sheetPx = (h: { keys: number; cols: number; cellW: number; cellH: number }) => ({ w: h.cols * h.cellW, h: Math.ceil(h.keys / h.cols) * h.cellH });
/** a sensible near-square column count for n keys (the 'standard' packing 24 -> 6x4) */
export const colsFor = (keys: number): number => (keys === 24 ? 6 : Math.max(1, Math.ceil(Math.sqrt(keys))));

/** Pure validator. Strict: unknown keys are problems (keeps the catalogue clean); `ok` means the script may be stored and played. */
export function validateStickerScript(input: unknown): ScriptResult {
  const P: ScriptProblem[] = [];
  const add = (path: string, code: ScriptProblemCode, msg: string) => P.push({ path, code, msg });
  const L = SCRIPT_LIMITS;
  const keys = (o: Record<string, unknown>, allowed: readonly string[], path: string) => {
    for (const k of Object.keys(o)) if (!allowed.includes(k)) add(`${path}.${k}`, 'unknown-key', 'unknown field');
  };
  const pt = (x: unknown, path: string) => {
    if (!isObj(x) || !isNum(x.x) || !isNum(x.y)) return add(path, 'type', 'need {x,y}');
    keys(x, ['x', 'y'], path);
    if (x.x < 0 || x.x > 1 || x.y < 0 || x.y > 1) add(path, 'range', 'x,y must be 0..1');
  };
  if (!isObj(input)) return { ok: false, problems: [{ path: '$', code: 'type', msg: 'script must be an object' }] };
  const s = input;
  keys(s, ['v', 'id', 'title', 'emotion', 'pack', 'sheet', 'fps', 'steps', 'loop', 'durationMs', 'reducedKey', 'text', 'camera', 'sound'], '$');
  if (s.v !== SCRIPT_VERSION) add('$.v', 'version', `unsupported version (this reader knows ${SCRIPT_VERSION}); show the reduced fallback`);
  if (typeof s.id !== 'string' || !ID_RE.test(s.id) || s.id.length > 40) add('$.id', 'id', 'lowercase letters/digits/hyphens, <= 40');
  if (typeof s.pack !== 'string' || !ID_RE.test(s.pack)) add('$.pack', 'pack', 'lowercase pack id');
  if (!inEnum(EMOTIONS, s.emotion)) add('$.emotion', 'emotion', `one of ${EMOTIONS.join(',')}`);
  if (!isObj(s.title) || typeof s.title.ja !== 'string' || !s.title.ja || s.title.ja.length > 16) add('$.title', 'title', 'title.ja 1-16 chars');
  else keys(s.title, ['ja', 'en'], '$.title');
  if (typeof s.loop !== 'boolean') add('$.loop', 'type', 'boolean');

  // sheet: the key count must fit the ONE cost budget (7.14 yen) and the size budget
  let nKeys = 0;
  if (!isObj(s.sheet)) add('$.sheet', 'sheet', 'missing');
  else {
    const h = s.sheet;
    keys(h, ['keys', 'cols', 'cellW', 'cellH'], '$.sheet');
    nKeys = isNum(h.keys) ? h.keys : 0;
    const okCell = isNum(h.cellW) && isNum(h.cellH) && h.cellW > 0 && h.cellH > 0 && h.cellW <= L.maxCellW && h.cellH <= L.maxCellH;
    if (!(Number.isInteger(h.keys) && nKeys >= SHEET_BUDGET.minKeys && Number.isInteger(h.cols) && (h.cols as number) >= 1 && okCell)) add('$.sheet', 'sheet', 'keys>=2, cols>=1, cell <= 256x384');
    else {
      if (estimateCostYen(nKeys) > COST_BUDGET_YEN) add('$.sheet.keys', 'cost', `${nKeys} keys would cost ~${estimateCostYen(nKeys).toFixed(2)} yen to make; the budget is ${COST_BUDGET_YEN.toFixed(2)} (max ${MAX_KEYS} keys)`);
      const px = sheetPx(h as { keys: number; cols: number; cellW: number; cellH: number });
      if (px.w * px.h * 4 > SHEET_BUDGET.maxDecodedBytes) add('$.sheet', 'sheet', 'decoded sheet over the 12 MB budget');
    }
  }
  if (!(isNum(s.fps) && s.fps >= L.minFps && s.fps <= L.maxFps)) add('$.fps', 'fps', `${L.minFps}..${L.maxFps}`);
  const fps = isNum(s.fps) && s.fps > 0 ? s.fps : 12;

  // picture timeline
  let clip = 0;
  if (!Array.isArray(s.steps) || s.steps.length < 1 || s.steps.length > L.maxSteps) add('$.steps', 'steps', `1..${L.maxSteps} steps`);
  else s.steps.forEach((st, i) => {
    const p = `$.steps[${i}]`;
    if (!isObj(st)) return add(p, 'type', 'object');
    keys(st, ['key', 'ms', 'blend', 'ease', 'xf'], p);
    if (!Number.isInteger(st.key) || (st.key as number) < 0 || (nKeys > 0 && (st.key as number) >= nKeys)) add(`${p}.key`, 'steps', 'index of a key picture in the sheet');
    if (st.ms !== undefined && !(isNum(st.ms) && st.ms >= L.minStepMs && st.ms <= L.maxTotalMs)) add(`${p}.ms`, 'range', `${L.minStepMs}..${L.maxTotalMs}`);
    if (st.blend !== undefined && !inEnum(BLENDS, st.blend)) add(`${p}.blend`, 'enum', BLENDS.join('|'));
    if (st.ease !== undefined && !inEnum(EASINGS, st.ease)) add(`${p}.ease`, 'enum', EASINGS.join('|'));
    if (st.xf !== undefined) {
      if (!isObj(st.xf)) add(`${p}.xf`, 'type', 'object');
      else {
        keys(st.xf, ['dx', 'dy', 'sx', 'sy', 'rot'], `${p}.xf`);
        for (const k of ['dx', 'dy'] as const) if (st.xf[k] !== undefined && !(isNum(st.xf[k]) && Math.abs(st.xf[k] as number) <= 0.15)) add(`${p}.xf.${k}`, 'range', '|v| <= 0.15 of the figure size');
        for (const k of ['sx', 'sy'] as const) if (st.xf[k] !== undefined && !(isNum(st.xf[k]) && (st.xf[k] as number) >= 0.7 && (st.xf[k] as number) <= 1.4)) add(`${p}.xf.${k}`, 'range', '0.7..1.4');
        if (st.xf.rot !== undefined && !(isNum(st.xf.rot) && Math.abs(st.xf.rot) <= 20)) add(`${p}.xf.rot`, 'range', '|rot| <= 20 degrees');
      }
    }
    clip += isNum(st.ms) ? st.ms : 1000 / fps;
  });
  const total = isNum(s.durationMs) ? s.durationMs : -1;
  if (!(total >= 400 && total <= L.maxTotalMs)) add('$.durationMs', 'duration', `script length 400..${L.maxTotalMs} ms`);
  else if (clip > total + 1e-6) add('$.durationMs', 'duration', 'script is shorter than its picture timeline');
  if (!Number.isInteger(s.reducedKey) || (s.reducedKey as number) < 0 || (nKeys > 0 && (s.reducedKey as number) >= nKeys))
    add('$.reducedKey', 'reduced-key', 'index of a key picture (the static fallback picture)');

  const timed = (c: Record<string, unknown>, path: string) => {
    if (!isNum(c.t) || !isNum(c.dur)) return add(path, 'type', 't and dur must be numbers');
    if (c.t < 0 || c.dur < L.minCueMs) add(path, 'time', `t >= 0 and dur >= ${L.minCueMs}`);
    else if (total > 0 && c.t + c.dur > total + 1e-9) add(path, 'time', 'cue ends after the script');
  };

  if (!Array.isArray(s.text)) add('$.text', 'type', 'array');
  else {
    if (s.text.length > L.maxTextCues) add('$.text', 'count', `at most ${L.maxTextCues} text cues`);
    if (!s.text.some((c) => isObj(c) && c.from === 'message')) add('$.text', 'count', "at least one cue must show the user's message");
    s.text.forEach((c, i) => {
      const p = `$.text[${i}]`;
      if (!isObj(c)) return add(p, 'type', 'object');
      keys(c, ['t', 'dur', 'from', 'literal', 'mode', 'split', 'staggerMs', 'scale', 'weight', 'pos', 'align', 'tilt'], p);
      timed(c, p);
      if (c.from !== 'message' && c.from !== 'literal') add(`${p}.from`, 'enum', "'message' | 'literal'");
      if (c.from === 'literal') {
        if (typeof c.literal !== 'string' || !c.literal || [...c.literal].length > L.maxLiteralChars) add(`${p}.literal`, 'literal', `1-${L.maxLiteralChars} chars`);
      } else if (c.literal !== undefined) add(`${p}.literal`, 'literal', "only with from:'literal'");
      if (!inEnum(TEXT_MODES, c.mode)) add(`${p}.mode`, 'enum', TEXT_MODES.join('|'));
      if (!inEnum(TEXT_SPLITS, c.split)) add(`${p}.split`, 'enum', TEXT_SPLITS.join('|'));
      if (c.staggerMs !== undefined && !(isNum(c.staggerMs) && c.staggerMs >= 0 && c.staggerMs <= 200)) add(`${p}.staggerMs`, 'range', '0..200');
      if (!(isNum(c.scale) && c.scale >= L.textScaleMin && c.scale <= L.textScaleMax)) add(`${p}.scale`, 'range', `${L.textScaleMin}..${L.textScaleMax}`);
      if (![400, 500, 700, 900].includes(c.weight as number)) add(`${p}.weight`, 'enum', '400|500|700|900');
      if (c.align !== undefined && !inEnum(['left', 'center', 'right'] as const, c.align)) add(`${p}.align`, 'enum', 'left|center|right');
      if (c.tilt !== undefined && !(isNum(c.tilt) && Math.abs(c.tilt) <= 15)) add(`${p}.tilt`, 'range', '|tilt| <= 15 degrees');
      pt(c.pos, `${p}.pos`);
    });
  }

  if (!Array.isArray(s.camera)) add('$.camera', 'type', 'array');
  else {
    if (s.camera.length > L.maxCameraCues) add('$.camera', 'count', `at most ${L.maxCameraCues} camera cues`);
    let shakeMs = 0;
    let tints = 0;
    s.camera.forEach((c, i) => {
      const p = `$.camera[${i}]`;
      if (!isObj(c)) return add(p, 'type', 'object');
      if (!inEnum(CAMERA_KINDS, c.kind)) return add(`${p}.kind`, 'enum', CAMERA_KINDS.join('|'));
      timed(c, p);
      if (c.ease !== undefined && !inEnum(EASINGS, c.ease)) add(`${p}.ease`, 'enum', EASINGS.join('|'));
      const scale = () => {
        if (!(isNum(c.scale) && c.scale >= L.zoomMin && c.scale <= L.zoomMax)) add(`${p}.scale`, 'range', `${L.zoomMin}..${L.zoomMax}`);
      };
      switch (c.kind) {
        case 'zoom': keys(c, ['kind', 't', 'dur', 'ease', 'scale', 'focus'], p); scale(); pt(c.focus, `${p}.focus`); break;
        case 'cutin':
          keys(c, ['kind', 't', 'dur', 'ease', 'shape', 'scale', 'focus'], p); scale(); pt(c.focus, `${p}.focus`);
          if (!inEnum(['bars', 'diag', 'circle'] as const, c.shape)) add(`${p}.shape`, 'enum', 'bars|diag|circle');
          break;
        case 'shake':
          keys(c, ['kind', 't', 'dur', 'ease', 'amp', 'hz'], p);
          if (!(isNum(c.amp) && c.amp > 0 && c.amp <= L.shakeMaxAmp)) add(`${p}.amp`, 'range', `0..${L.shakeMaxAmp} of stage width`);
          if (!(isNum(c.hz) && c.hz >= L.shakeMinHz && c.hz <= L.shakeMaxHz)) add(`${p}.hz`, 'range', `${L.shakeMinHz}..${L.shakeMaxHz}`);
          if (isNum(c.dur)) shakeMs += c.dur;
          break;
        case 'hold': keys(c, ['kind', 't', 'dur', 'ease'], p); if (isNum(c.dur) && c.dur > 400) add(p, 'range', 'hold <= 400 ms'); break;
        case 'tint':
          keys(c, ['kind', 't', 'dur', 'ease', 'color', 'alpha'], p); tints++;
          if (!inEnum(TINTS, c.color)) add(`${p}.color`, 'enum', TINTS.join('|'));
          if (!(isNum(c.alpha) && c.alpha > 0 && c.alpha <= L.tintMaxAlpha)) add(`${p}.alpha`, 'tint', `0..${L.tintMaxAlpha}`);
          if (isNum(c.dur) && c.dur < L.tintMinMs) add(`${p}.dur`, 'tint', `tint >= ${L.tintMinMs} ms (no flashing)`);
          break;
        case 'pan': keys(c, ['kind', 't', 'dur', 'ease', 'to'], p); pt(c.to, `${p}.to`); break;
      }
    });
    if (shakeMs > L.shakeMaxTotalMs) add('$.camera', 'shake-total', `total shake <= ${L.shakeMaxTotalMs} ms`);
    if (tints > L.maxTintCues) add('$.camera', 'tint', `at most ${L.maxTintCues} tint cues`);
  }

  if (s.sound !== undefined) {
    if (!Array.isArray(s.sound) || s.sound.length > L.maxSoundCues) add('$.sound', 'sound', `array of <= ${L.maxSoundCues}`);
    else s.sound.forEach((c, i) => {
      const p = `$.sound[${i}]`;
      if (!isObj(c)) return add(p, 'type', 'object');
      keys(c, ['t', 'sound', 'gain'], p);
      if (!(isNum(c.t) && c.t >= 0 && c.t < total)) add(`${p}.t`, 'time', 'inside the script');
      if (typeof c.sound !== 'string' || !ID_RE.test(c.sound)) add(`${p}.sound`, 'sound', 'sound-bank id');
      if (!(isNum(c.gain) && c.gain >= 0 && c.gain <= 1)) add(`${p}.gain`, 'range', '0..1');
    });
  }
  return { ok: P.length === 0, problems: P };
}

/** which key picture is shown at time t (ms): walks the steps; after the clip it holds the last key (or loops when `loop`) */
export function keyAt(s: Pick<StickerScript, 'steps' | 'fps' | 'loop'>, tMs: number): number {
  const len = clipMs(s);
  let t = tMs < 0 ? 0 : tMs;
  if (s.loop && len > 0) t %= len;
  let acc = 0;
  for (const st of s.steps) {
    acc += st.ms ?? 1000 / s.fps;
    if (t < acc) return st.key;
  }
  return s.steps[s.steps.length - 1]?.key ?? 0;
}

/** the camera's absolute scale at time t (1 before the first zoom cue); zoom cues only, linear; helper for tests / the later player */
export function zoomAt(script: Pick<StickerScript, 'camera'>, tMs: number): number {
  let cur = 1;
  const zs = script.camera.filter((c): c is Extract<CameraCue, { kind: 'zoom' }> => c.kind === 'zoom').sort((a, b) => a.t - b.t);
  for (const z of zs) {
    if (tMs <= z.t) break;
    const k = Math.min(1, (tMs - z.t) / z.dur);
    cur = cur + (z.scale - cur) * k;
    if (k < 1) break;
  }
  return cur;
}
