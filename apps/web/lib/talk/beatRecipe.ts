import type { FxLevel, FxSettings } from './chatFx';
import { moodOf, type ChatMood } from './chatFx';
import { choose, type Variant } from './variety';

/**
 * client 2026-12-08 — the BEAT RECIPE: a strong moment on the talk stage is made of composable layers, one variant each,
 * so the variety multiplies (the same arm with another face, another backdrop, another entrance…):
 *   face overlay × arm swap × backdrop × particles × entrance × sound
 * The ESCALATION LADDER decides how far it goes: L1 (most lines) a small reaction only; L2 (notable: a strong mood or
 * a trigger word) the camera snaps in and the face / arms / particles happen ON THE STAGE; L3 (rare peaks, the cut-in's
 * ~1 per 30 s) everything, the backdrop too. The viewer's dials cap it — an INTENSITY BUDGET of layers:
 *   ひかえめ 0–1 · ふつう 2–3 · つよめ up to 5   (ギャグ allows faces and arms, 演出 backdrops and particles)
 * Compatibility tags keep it from getting messy (demon arms never under a heavenly sky; tears never in confetti…).
 * Variants come with no recent repeat per layer (lib/talk/variety.ts), with rare jackpots.
 */
export type Ladder = 'L1' | 'L2' | 'L3';
export type FaceKind = 'gagmouth' | 'heroic' | 'tears' | 'gaan' | 'sweat' | 'blush';
export type ArmKind = 'muscle-thumbs' | 'muscle-ok' | 'muscle-peace' | 'muscle-flex' | 'muscle-fist' | 'muscle-crossed' | 'demon' | 'robot' | 'rune';
export type Backdrop = 'celebrate' | 'storm' | 'love' | 'surprise' | 'magic' | 'laugh';
export type Particles = 'confetti' | 'petals' | 'hearts' | 'rain' | 'sparkles' | 'speed' | 'marks';
export type Entrance = 'pop' | 'slide' | 'flex-shake' | 'sparkle-flash';
export type Sfx = 'chime' | 'boing' | 'bell' | 'thunder' | 'whoosh' | 'pop';

export type Recipe = {
  ladder: Ladder;
  mood: ChatMood;
  face?: { kind: FaceKind; variant: string };
  arms?: { kind: ArmKind; variant: string; look?: string };
  backdrop?: { kind: Backdrop; variant: string };
  particles?: { kind: Particles; count: number; hue: number };
  entrance: Entrance;
  sfx?: Sfx;
  /** the camera snaps in on the speaker (L2 / L3) */
  snap: boolean;
  /** how many layers it used (≤ the budget) */
  layers: number;
};

/** the budget of layers by the viewer's dials */
export function budgetOf(level: Pick<FxSettings, 'gag' | 'show'>): number {
  const n = (l: FxLevel) => (l === 'strong' ? 2.5 : l === 'normal' ? 1.5 : 0);
  const b = Math.round(n(level.gag) + n(level.show));
  return Math.max(0, Math.min(5, b));
}

const has = (re: RegExp, t: string) => re.test(t);
const T = {
  thumbs: /👍|いいね|ナイス|まかせ|任せ|オッケ|おっけ|りょ(?!う)|グッド/,
  ok: /👌|\bOK\b|ＯＫ|ok！|オーケー|大丈夫/i,
  peace: /✌|ピース|へいへい|いえーい|イエーイ/,
  flex: /自慢|勝った|できた|最強|余裕|天才|合格|優勝|1位|一位/,
  fist: /がんば|頑張|やるぞ|いくぞ|負けない|ファイト|💪/,
  crossed: /当然|あたりまえ|当たり前|ふふん|フフン/,
  demon: /呪|のろ[いう]|最悪|こわ[いっ]|ゆるさん|許さん|ゆるさない|地獄/,
  robot: /了解|計算|ピピ|ロボ|機械|アップデート|処理中|システム/,
  rune: /魔法|まほう|スペル|呪文|ルーン|魔力/,
  celebrate: /おめでと|合格|誕生日|やった|優勝|祝/,
  sad: /かなし|悲し|つら[いか]|辛い|最悪|泣|しょんぼり|😢|😭/,
  love: /ありがと|すき|好き|大好き|感謝|うれし/,
  magic: /魔法|まほう|月|星|キラキラ|奇跡|ふしぎ/,
};

/** what the words call for, before the dials */
function wants(text: string, mood: ChatMood) {
  const arms: ArmKind | null = has(T.demon, text)
    ? 'demon'
    : has(T.robot, text)
      ? 'robot'
      : has(T.rune, text)
        ? 'rune'
        : has(T.ok, text)
          ? 'muscle-ok'
          : has(T.thumbs, text)
            ? 'muscle-thumbs'
            : has(T.peace, text)
              ? 'muscle-peace'
              : has(T.flex, text)
                ? 'muscle-flex'
                : has(T.fist, text)
                  ? 'muscle-fist'
                  : has(T.crossed, text)
                    ? 'muscle-crossed'
                    : null;
  const backdrop: Backdrop | null = has(T.celebrate, text) || mood === 'celebrate'
    ? 'celebrate'
    : has(T.sad, text) || mood === 'fail'
      ? 'storm'
      : has(T.love, text)
        ? 'love'
        : mood === 'surprise' || mood === 'shock'
          ? 'surprise'
          : has(T.magic, text) || mood === 'magic'
            ? 'magic'
            : mood === 'laugh'
              ? 'laugh'
              : null;
  const face: FaceKind | null =
    mood === 'laugh' ? 'gagmouth' : arms?.startsWith('muscle') || mood === 'praise' ? 'heroic' : backdrop === 'storm' ? (has(/泣|😭/, text) ? 'tears' : 'gaan') : mood === 'awkward' ? 'sweat' : backdrop === 'love' ? 'blush' : mood === 'shock' ? 'gaan' : null;
  const particles: Particles | null =
    backdrop === 'celebrate' ? 'confetti' : backdrop === 'storm' ? 'rain' : backdrop === 'love' ? 'hearts' : backdrop === 'surprise' ? 'speed' : backdrop === 'magic' ? 'sparkles' : backdrop === 'laugh' ? 'confetti' : mood === 'joy' ? 'sparkles' : /[！？!?]/.test(text) ? 'marks' : null;
  return { arms, backdrop, face, particles };
}

/** pairs that clash (never together) */
export function clashes(r: Pick<Recipe, 'face' | 'arms' | 'backdrop' | 'particles'>): boolean {
  const b = r.backdrop?.kind;
  const a = r.arms?.kind;
  const f = r.face?.kind;
  const p = r.particles?.kind;
  if (a === 'demon' && (b === 'celebrate' || b === 'love' || b === 'laugh')) return true;
  if (f === 'heroic' && b === 'storm') return true;
  if (f === 'tears' && (p === 'confetti' || b === 'celebrate')) return true;
  if (a === 'robot' && b === 'love') return true;
  if (f === 'blush' && a === 'demon') return true;
  return false;
}

const VARIANTS = {
  face: { gagmouth: ['a', 'b'], heroic: ['a', 'b'], tears: ['a', 'b'], gaan: ['a', 'b'], sweat: ['a', 'b'], blush: ['a', 'b'] } as Record<FaceKind, string[]>,
  arms: { 'muscle-thumbs': ['a', 'b'], 'muscle-ok': ['a', 'b'], 'muscle-peace': ['a'], 'muscle-flex': ['a', 'b'], 'muscle-fist': ['a', 'b'], 'muscle-crossed': ['a'], demon: ['a', 'b'], robot: ['a', 'b'], rune: ['a'] } as Record<ArmKind, string[]>,
  backdrop: { celebrate: ['clouds', 'fireworks', 'golden'], storm: ['thunder', 'lamp', 'sea'], love: ['lanterns', 'blossom', 'glow'], surprise: ['impact', 'lines', 'flash'], magic: ['circle', 'aurora', 'starfall'], laugh: ['pop', 'streamers', 'bubbles'] } as Record<Backdrop, string[]>,
  entrance: ['pop', 'slide', 'flex-shake', 'sparkle-flash'] as Entrance[],
};
const SFX: Record<string, Sfx[]> = { celebrate: ['bell', 'chime'], storm: ['thunder'], love: ['chime'], surprise: ['whoosh', 'pop'], magic: ['chime'], laugh: ['boing', 'pop'], arms: ['boing', 'pop'] };

/** recent picks per layer (the caller keeps them: on the device, lib/talk/variety) */
export type Recent = Partial<Record<'face' | 'arms' | 'backdrop' | 'entrance' | 'sfx', string[]>>;

const vs = (ids: string[], prefix: string): Variant<string>[] => ids.map((id) => ({ id: `${prefix}:${id}`, value: id }));

/**
 * The recipe for one line (pure with `rand` and `recent` — the tests): what the words call for, cut to the ladder and the
 * viewer's budget, clashing layers dropped (the weaker one), one variant a layer with no recent repeat.
 */
export function beatRecipe(text: string, o: { level: Pick<FxSettings, 'gag' | 'show'>; ladder: Ladder; recent?: Recent; rand?: () => number }): Recipe {
  const rand = o.rand ?? Math.random;
  const recent = o.recent ?? {};
  const mood = moodOf(text);
  const w = wants(text, mood);
  const budget = budgetOf(o.level);
  const gagOk = o.level.gag !== 'calm';
  const showOk = o.level.show !== 'calm';
  const r: Recipe = { ladder: o.ladder, mood, entrance: 'pop', snap: o.ladder !== 'L1' && showOk, layers: 0 };
  const pick = (layer: keyof Recent, ids: string[], prefix: string) => choose(vs(ids, prefix), recent[layer] ?? [], 3, rand)?.value ?? ids[0];
  // the order layers are added in (the most telling first): L1 a face or particles only
  const order: ('face' | 'arms' | 'particles' | 'backdrop')[] = o.ladder === 'L1' ? ['particles', 'face'] : o.ladder === 'L2' ? ['face', 'arms', 'particles'] : ['arms', 'face', 'backdrop', 'particles'];
  const cap = o.ladder === 'L1' ? Math.min(1, budget) : budget;
  for (const layer of order) {
    if (r.layers >= cap) break;
    if (layer === 'face' && w.face && gagOk && (o.level.gag === 'strong' || w.face === 'blush' || w.face === 'sweat' || o.ladder !== 'L1')) {
      r.face = { kind: w.face, variant: pick('face', VARIANTS.face[w.face], w.face) };
    } else if (layer === 'arms' && w.arms && gagOk && (o.level.gag === 'strong' || o.ladder === 'L3')) {
      r.arms = { kind: w.arms, variant: pick('arms', VARIANTS.arms[w.arms], w.arms) };
    } else if (layer === 'backdrop' && w.backdrop && showOk && (o.level.show === 'strong' || o.ladder === 'L3')) {
      r.backdrop = { kind: w.backdrop, variant: pick('backdrop', VARIANTS.backdrop[w.backdrop], w.backdrop) };
    } else if (layer === 'particles' && w.particles && showOk) {
      const strong = o.level.show === 'strong';
      r.particles = { kind: w.particles, count: Math.round((strong ? 26 : 14) * (0.8 + rand() * 0.4)), hue: Math.round(rand() * 40 - 20) };
    } else continue;
    // a clash: this layer goes again (the earlier, more telling one stays)
    if (clashes(r)) {
      delete r[layer];
      continue;
    }
    r.layers++;
  }
  r.entrance = r.arms ? (r.arms.kind === 'muscle-flex' ? 'flex-shake' : (pick('entrance', VARIANTS.entrance, 'in') as Entrance)) : r.face?.kind === 'heroic' ? 'sparkle-flash' : 'pop';
  const sfxFrom = r.arms ? SFX.arms : r.backdrop ? SFX[r.backdrop.kind] : null;
  if (sfxFrom && r.layers) r.sfx = pick('sfx', sfxFrom, 'sfx') as Sfx;
  return r;
}
