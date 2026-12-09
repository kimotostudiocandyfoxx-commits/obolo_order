/**
 * The ダチ talk's ギャグ and 演出 (client 2026-12-08). Two dials, each つよめ / ふつう / ひかえめ, viewer-side (what YOU see —
 * a sender can't force noise on others), per chat with a global default, quick to change (the rune dial in the talk's
 * header) and changed by voice through {bati} (「もっとふざけて」「しっとりにして」, fxVoiceIntent). Pure (no React, no
 * DOM): tested in chatFx.test.ts.
 *
 *  演出 (show) — the cinematic side:
 *  - a cut-in only on a special moment (a work / kororin / gift handed over, a strong feeling, おめでとう / すごい /
 *    ありがとう, a sticker, the first line of the day), at most one per ~30 s in a chat (ひかえめ: 60 s, つよめ: 20 s;
 *    a group: twice as rare, never for the first line of the day)
 *  - text effects by mood: subtle, one per line; ひかえめ only for a celebration
 *  - the drama camera: a long line (≥ 3 lines / ≥ 45 characters — about three lines of a phone's bubble, or a voice over ~5 s), at most one per 45 s; not in a
 *    group unless つよめ; never ひかえめ
 *  ギャグ (gag) — the comic side: manga symbols (a sweat drop, an anger mark, shock lines), ガーン / ずこー words, a
 *    bouncy SFX, the comic cut-in variant. ひかえめ: only a line that is itself a gag (ガーン, ずこー); ふつう: the comic
 *    moods; つよめ: laughter and surprise too, and the cut-in turns comic.
 *  Defaults つよめ / つよめ (client 2026-12-09, groups too); reduced motion caps 演出 at ひかえめ.
 */

import { DACHI_STAGES_PER_DAY } from '@obolo/shared';

export type FxLevel = 'strong' | 'normal' | 'calm';
export const FX_LEVELS: readonly FxLevel[] = ['strong', 'normal', 'calm'];
export const FX_LEVEL_LABEL: Record<FxLevel, string> = { strong: 'つよめ', normal: 'ふつう', calm: 'ひかえめ' };
export type FxSettings = { gag: FxLevel; show: FxLevel };
/**
 * client 2026-12-09: つよめ / つよめ for everyone (new and existing members) unless they chose otherwise — a chosen
 * setting is the only thing ever saved, so it stays. Groups too (the step lighter for groups is gone: the lyric words
 * sit by each speaker there). A one-time hint says it can be quieter (FxQuietHint).
 */
export const FX_DEFAULT: FxSettings = { gag: 'strong', show: 'strong' };
/** localStorage: the global default, and each chat's own */
export const FX_KEY = 'obolo.chatFx';
export const fxChatKey = (chat: string) => `${FX_KEY}.${chat}`;

export type ChatMood = 'joy' | 'surprise' | 'moved' | 'laugh' | 'magic' | 'celebrate' | 'praise' | 'shock' | 'angry' | 'awkward' | 'fail' | 'calm';
/** the bubble's effect (TalkScene Bubble `item.fx`) */
export type ChatTextFx = 'sparkle' | 'shake' | 'fade' | 'pop' | 'rune' | 'confetti';
/** a manga symbol by the bubble (with its comic word, if any) */
export type GagFx = { mark: 'sweat' | 'anger' | 'shock' | 'lines' | 'heart'; word?: string };

export const MOOD_FX: Record<ChatMood, ChatTextFx | null> = {
  joy: 'sparkle',
  surprise: 'shake',
  moved: 'fade',
  laugh: 'pop',
  magic: 'rune',
  celebrate: 'confetti',
  praise: 'sparkle',
  shock: 'shake',
  angry: 'shake',
  awkward: null,
  fail: 'pop',
  calm: null,
};
/** the cut-in's colour by mood (the band) */
export const MOOD_COLOUR: Record<ChatMood, string> = {
  joy: '#f2c14e',
  surprise: '#5fc8ff',
  moved: '#c9a0ff',
  laugh: '#ff9fb8',
  magic: '#8fe3ff',
  celebrate: '#ffd56b',
  praise: '#ffb35c',
  shock: '#7d8bff',
  angry: '#ff6b5c',
  awkward: '#9fd8ff',
  fail: '#ffb35c',
  calm: '#a8b6ff',
};
/** the short line shouted in the cut-in when there are no words (a work, a kororin, a sticker) */
export const MOOD_SHOUT: Record<ChatMood, string> = {
  joy: 'やったー！',
  surprise: 'えっ！？',
  moved: 'うれしい…',
  laugh: 'あはは！',
  magic: '月の魔法',
  celebrate: 'おめでとう！',
  praise: 'すごい！',
  shock: 'ガーン！',
  angry: 'むむっ！',
  awkward: 'えへへ…',
  fail: 'ずこーっ！',
  calm: '',
};

const RULES: [ChatMood, RegExp][] = [
  ['celebrate', /おめでと|祝|ハッピーバースデー|happy ?birthday|🎉|🎊|🎂/i],
  ['fail', /ずこ[ーっ]|ズコ[ーッ]|こけた|コケた|やらかし|しくじ|ドジ|失敗/],
  ['shock', /ガーン|がーん|ショック|がびーん|ガビーン|orz|😨|😰/i],
  ['angry', /💢|ぷんぷん|プンプン|むかっ|ムカッ|むかつく|ムカつく|怒/],
  ['moved', /ありがと|感謝|感動|泣け|泣いた|涙|うるうる|😭|🥹|🥲/],
  ['laugh', /笑|ｗｗ|ww|草|爆笑|ウケる|うける|あはは|はは|😂|🤣|😆/i],
  ['surprise', /[!！][?？]|[?？][!！]|まじ[?？!！]|マジ[?？!！]|びっくり|驚|えっ|ええ[!！?？]|うそ[!！?？]|😲|😱|😳|🤯/],
  ['awkward', /💦|あせあせ|汗|えへへ|てへ|苦笑|気まず|😅/],
  ['praise', /すご[いっ]|すげ|天才|神すぎ|神曲|神回|神だ|神[!！]|かわい|カワイイ|かっこい|最高|上手|うま[いっ]|✨|🔥|👏/],
  ['magic', /魔法|呪文|ルーン|月の|コロリン|ブルーナ|星座|流れ星|🌙|🔮|⭐|🌟/],
  ['joy', /やった|うれし|嬉し|たのし|楽し|わーい|わくわく|ワクワク|好き|すき[!！]|😊|😄|😍|🥰|💕|❤|♪/],
];

/** the mood of a line (the first rule that matches; none → calm) */
export function moodOf(text: string): ChatMood {
  const t = text ?? '';
  for (const [m, re] of RULES) if (re.test(t)) return m;
  return 'calm';
}

/** a strong feeling: repeated marks, several feeling emoji, or a celebration / thanks / praise word */
export function strongOf(text: string, mood: ChatMood): boolean {
  if (mood === 'calm') return false;
  if (/[!！]{2,}|[?？!！]{3,}/.test(text)) return true;
  const emoji = text.match(/\p{Extended_Pictographic}/gu)?.length ?? 0;
  if (emoji >= 2) return true;
  return mood === 'celebrate' || mood === 'moved' || mood === 'praise';
}

export type FxMessage = {
  /** what was said (empty for a work / file / sticker) */
  text: string;
  kind: 'text' | 'voice' | 'work' | 'kororin' | 'gift' | 'sticker' | 'file';
  /** a voice's length (s) */
  seconds?: number | null;
  fromMe: boolean;
  /** 「見せ場」: the sender asked for this line to be shown big — up to the viewer's own setting only */
  stage?: 'gag' | 'drama' | null;
};
export type FxContext = FxSettings & {
  group?: boolean;
  /** ms since the epoch */
  now: number;
  /** when this chat's last cut-in / drama shot played (ms; 0 = never) */
  lastCutAt: number;
  lastDramaAt: number;
  /** this is the first line of the day in this chat */
  firstOfDay?: boolean;
};
export type FxPlan = {
  mood: ChatMood;
  textFx: ChatTextFx | null;
  cutIn: boolean;
  /** the cut-in's look: the anime band, or the comic one (ギャグ つよめ, a comic mood) */
  cutStyle: 'anime' | 'comic';
  drama: boolean;
  gag: GagFx | null;
  sfx: 'chime' | 'boing' | null;
  /** the sender's 見せ場 was above the viewer's setting: a small ✨ 「演出つき・タップで再生」 lets them watch it whole */
  badge: boolean;
};

const CUT_GAP: Record<FxLevel, number> = { strong: 20_000, normal: 30_000, calm: 60_000 };
const DRAMA_GAP = 45_000;
const COMIC: readonly ChatMood[] = ['shock', 'angry', 'awkward', 'fail'];
const GAG_OF: Partial<Record<ChatMood, GagFx>> = {
  shock: { mark: 'lines', word: 'ガーン' },
  fail: { mark: 'sweat', word: 'ずこー' },
  angry: { mark: 'anger' },
  awkward: { mark: 'sweat' },
  laugh: { mark: 'lines', word: 'ドッ' },
  surprise: { mark: 'shock' },
  joy: { mark: 'heart' },
};
/** the line is itself a gag (its own ガーン / ずこー) */
const SELF_GAG = /ガーン|がーん|ずこ[ーっ]|ズコ[ーッ]|がびーん|ガビーン/;

/** a long line: three lines or more, ≥ 45 characters, or a voice over ~5 s */
export function isLong(m: FxMessage): boolean {
  if (m.kind === 'voice') return (m.seconds ?? 0) > 5;
  if (m.kind !== 'text') return false;
  const lines = m.text.split('\n').filter((l) => l.trim()).length;
  return lines >= 3 || [...m.text].length >= 45;
}

function gagOf(m: FxMessage, mood: ChatMood, c: FxContext): GagFx | null {
  if (m.kind !== 'text') return null;
  const g = GAG_OF[mood];
  if (!g) return null;
  if (c.gag === 'calm') return SELF_GAG.test(m.text) ? g : null;
  if (COMIC.includes(mood)) return g;
  if (c.gag === 'strong' && (mood === 'laugh' || mood === 'surprise' || (mood === 'joy' && !c.group))) return g;
  return null;
}

/** what plays for one new line (a 見せ場 raises it up to the viewer's ceiling, never above) */
export function fxPlan(m: FxMessage, c: FxContext): FxPlan {
  const base = plainPlan(m, c);
  if (!m.stage) return base;
  if (m.stage === 'drama') {
    if (c.show === 'calm') return { ...base, badge: true };
    const long = isLong(m);
    return { ...base, cutIn: !long, cutStyle: 'anime', drama: long, textFx: base.textFx ?? (m.kind === 'text' ? (MOOD_FX[base.mood] ?? 'sparkle') : null), sfx: base.sfx ?? 'chime', badge: false };
  }
  if (c.gag === 'calm') return { ...base, badge: true };
  const gag = base.gag ?? (m.kind === 'text' || m.kind === 'voice' ? (GAG_OF[base.mood] ?? { mark: 'lines', word: 'ドーン' }) : null);
  return { ...base, gag, cutIn: c.show !== 'calm' || base.cutIn, cutStyle: 'comic', drama: false, sfx: 'boing', badge: false };
}

/** the whole show of a 見せ場 the viewer chose to watch (the ✨ tapped): as if both dials were つよめ, the gaps ignored */
export function fullPlan(m: FxMessage): FxPlan {
  return fxPlan(m, { gag: 'strong', show: 'strong', now: 1e15, lastCutAt: 0, lastDramaAt: 0 });
}

function plainPlan(m: FxMessage, c: FxContext): FxPlan {
  const handed = m.kind === 'work' || m.kind === 'kororin' || m.kind === 'gift';
  const mood: ChatMood = handed || m.kind === 'sticker' ? 'joy' : moodOf(m.text);
  const strong = strongOf(m.text, mood);
  const show = c.show;
  const gap = CUT_GAP[show] * (c.group ? 2 : 1);
  const cutFree = c.now - c.lastCutAt >= gap;
  const comicMood = COMIC.includes(mood) || mood === 'laugh';
  const special =
    show === 'calm'
      ? handed || mood === 'celebrate'
      : handed ||
        m.kind === 'sticker' ||
        strong ||
        (!c.group && !!c.firstOfDay && mood !== 'calm') ||
        (show === 'strong' && mood !== 'calm' && m.kind === 'text') ||
        // ギャグ つよめ: a comic line is a moment of its own
        (c.gag === 'strong' && comicMood && m.kind === 'text');
  const drama = show !== 'calm' && (!c.group || show === 'strong') && isLong(m) && c.now - c.lastDramaAt >= DRAMA_GAP;
  const cutIn = cutFree && special && !drama;
  const cutStyle = cutIn && c.gag !== 'calm' && comicMood && (c.gag === 'strong' || COMIC.includes(mood)) ? 'comic' : 'anime';
  // a long line takes the drama camera (it tells the story better than a band over it)
  const fx = MOOD_FX[mood];
  const textFx = m.kind !== 'text' ? null : show === 'calm' ? (mood === 'celebrate' ? fx : null) : c.group && show === 'normal' && !strong ? null : fx;
  const gag = gagOf(m, mood, c);
  const sfx = gag && c.gag !== 'calm' ? 'boing' : cutIn || (!!textFx && strong) ? 'chime' : null;
  return { mood, textFx, cutIn, cutStyle, drama, gag, sfx, badge: false };
}

const step = (l: FxLevel, by: number): FxLevel => FX_LEVELS[Math.min(2, Math.max(0, FX_LEVELS.indexOf(l) + by))];
const levelOk = (x: unknown): x is FxLevel => typeof x === 'string' && (FX_LEVELS as readonly string[]).includes(x);

/** the settings for one chat: its own, else the global default (a group a step lighter); reduced motion caps 演出 */
export function fxSettingsOf(own: string | null | undefined, global: string | null | undefined, opts: { reduced?: boolean; group?: boolean } = {}): FxSettings {
  const parse = (s: string | null | undefined): Partial<FxSettings> => {
    try {
      const o = s ? (JSON.parse(s) as Partial<FxSettings>) : {};
      return { ...(levelOk(o.gag) ? { gag: o.gag } : {}), ...(levelOk(o.show) ? { show: o.show } : {}) };
    } catch {
      return {};
    }
  };
  const g = { ...FX_DEFAULT, ...parse(global) };
  const out = { ...g, ...parse(own) };
  return opts.reduced ? { ...out, show: 'calm' } : out;
}

const read = (k: string) => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(k);
  } catch {
    return null;
  }
};
export const FX_CHANGED = 'obolo:chat-fx';
export function readFxSettings(chat: string | null, opts: { reduced?: boolean; group?: boolean } = {}): FxSettings {
  return fxSettingsOf(chat ? read(fxChatKey(chat)) : null, read(FX_KEY), opts);
}
/** keep a chat's own settings (chat null: the global default) */
export function saveFxSettings(chat: string | null, s: Partial<FxSettings>) {
  try {
    const k = chat ? fxChatKey(chat) : FX_KEY;
    const was = JSON.parse(localStorage.getItem(k) ?? '{}') as Partial<FxSettings>;
    localStorage.setItem(k, JSON.stringify({ ...was, ...s }));
    window.dispatchEvent(new CustomEvent(FX_CHANGED));
  } catch {
    /* private mode: this visit only */
  }
}

/**
 * Said to {bati}: 「もっとふざけて」「ギャグ強めで」→ ギャグ up; 「しっとりにして」「まじめに」→ ギャグ down;
 * 「派手にして」「演出つよめ」→ 演出 up; 「おちついて」「演出ひかえめ」→ 演出 down. Null: not about these.
 */
export function fxVoiceIntent(text: string, now: FxSettings): Partial<FxSettings> | null {
  const t = (text ?? '').replace(/\s/g, '');
  const lv = (s: string): FxLevel | null => (/つよ|強|多め|もっと/.test(s) ? 'strong' : /ひかえ|控え|弱|少なめ|なし|オフ/.test(s) ? 'calm' : /ふつう|普通/.test(s) ? 'normal' : null);
  const out: Partial<FxSettings> = {};
  const g = t.match(/ギャグ(?:を|は)?(つよめ|強め|強く|多め|ひかえめ|控えめ|弱め|少なめ|なし|オフ|ふつう|普通)/);
  const e = t.match(/演出(?:を|は)?(つよめ|強め|強く|多め|ひかえめ|控えめ|弱め|少なめ|なし|オフ|ふつう|普通)/);
  if (g) out.gag = lv(g[1]) ?? undefined;
  if (e) out.show = lv(e[1]) ?? undefined;
  if (!g && /もっとふざけ|ふざけて|おもしろく|面白く|ボケて|ギャグ(?:っぽく|多め)/.test(t)) out.gag = step(now.gag, -1);
  if (!g && /しっとり|まじめに|真面目に|ふざけないで|落ち着いた感じ/.test(t)) {
    out.gag = step(now.gag, 1);
    if (/しっとり/.test(t)) out.show = now.show === 'strong' ? 'normal' : now.show;
  }
  if (!e && /派手に|ド派手|アニメみたいに|かっこよく演出|もっと演出/.test(t)) out.show = step(now.show, -1);
  if (!e && /派手な演出|演出(?:を)?(?:もっと|派手に)/.test(t)) out.show = step(now.show, -1);
  // client 2026-12-09 (Bati QA): 「演出うるさい」「やりすぎ」「派手すぎ」 — calmer
  if (!e && /地味に|おとなしく|演出(?:を)?(?:へらして|減らして|やめて)|まぶしい|うるさい|やりすぎ|派手すぎ|はですぎ|多すぎ/.test(t)) out.show = step(now.show, 1);
  const clean = Object.fromEntries(Object.entries(out).filter(([, v]) => v)) as Partial<FxSettings>;
  return Object.keys(clean).length ? clean : null;
}

/** 「見せ場」 a few a day, free: counted on this device (the viewer's setting is the real limit) */
const STAGE_KEY = 'obolo.chatStage';
export function stagesLeft(today = new Date().toDateString()): number {
  try {
    const o = JSON.parse(localStorage.getItem(STAGE_KEY) ?? '{}') as { day?: string; n?: number };
    return Math.max(0, STAGES_PER_DAY - (o.day === today ? (o.n ?? 0) : 0));
  } catch {
    return STAGES_PER_DAY;
  }
}
export function useStage(today = new Date().toDateString()) {
  try {
    const o = JSON.parse(localStorage.getItem(STAGE_KEY) ?? '{}') as { day?: string; n?: number };
    localStorage.setItem(STAGE_KEY, JSON.stringify({ day: today, n: (o.day === today ? (o.n ?? 0) : 0) + 1 }));
  } catch {
    /* private mode */
  }
}
const STAGES_PER_DAY = DACHI_STAGES_PER_DAY;

/** {bati} was asked (「もっとふざけて」…): the global default changes, and the chats' own settings of that dial give way */
export function fxApplyEverywhere(patch: Partial<FxSettings>) {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(`${FX_KEY}.`)) continue;
      const o = JSON.parse(localStorage.getItem(k) ?? '{}') as Partial<FxSettings>;
      for (const f of Object.keys(patch) as (keyof FxSettings)[]) delete o[f];
      localStorage.setItem(k, JSON.stringify(o));
    }
  } catch {
    /* private mode */
  }
  saveFxSettings(null, patch);
}

/** {bati}'s answer when the dials were changed by voice */
export function fxChangedLine(patch: Partial<FxSettings>): string {
  const parts = [patch.gag && `ギャグは${FX_LEVEL_LABEL[patch.gag]}`, patch.show && `演出は${FX_LEVEL_LABEL[patch.show]}`].filter(Boolean);
  return `わかった。ダチとの会話、${parts.join('、')}にしておくね`;
}
