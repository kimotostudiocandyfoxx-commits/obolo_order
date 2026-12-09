import { changeRequest, isSettingsAsk, isStorageAsk, isStorageCancel, songTitleTalk, artTitleTalk, voiceTuneTalk, VOICE_TUNE_DEFAULT, SPELL_TOOL_MEMORY_EMPTY, type SpellToolMemory } from '@obolo/shared';
import { detectOpen } from '@/lib/bluena/find';
import { fxVoiceIntent, type FxSettings } from '@/lib/talk/chatFx';
import type { AtelierKind } from '@/lib/atelier/unlock';
import { detect, isBare, spellPendingTurn } from './intent';
import { isYes, spellReply } from './plan';
import { voiceSpellAnswer } from './songTurn';
import { toolStep, type ToolAsk } from './tools';
import { chipRoom, continueAsk, opensRoom } from './rooms';
import type { Talk } from './shelf';

/**
 * Client 2026-12-09 (Bati QA): what one member line does in the Moon chat with {bati}, as a pure function of the words
 * and the chat's state — the same order of checks as AtelierChat's send → sendOn (keep the two in step). Used by the
 * utterance corpus (corpus/bati-utterances.v1.json) so every phrasing is checked offline, and by AtelierChat itself for
 * the gates that decide before anything else (fxGate).
 *
 * Steps that need the member's data (Bluena's works, the changeables' stores, a song's lyrics) are reported as the step
 * that would take the words ('open', 'change', 'songTitle' …); what that step then does is its own tests'.
 */
export type RoutePending =
  | null
  | { plan: { kind: AtelierKind; tags?: string[]; asked?: boolean; restyle?: boolean } }
  | { tool: ToolAsk }
  | { kind: AtelierKind }
  | { voiceSpell: true }
  | { voiceTune: true }
  | { craft: AtelierKind }
  | { radioName: true };

export type RouteState = {
  pending?: RoutePending;
  /** {bati}'s spell book is open */
  bookOpen?: boolean;
  /** the newest work on the table (its kind), if any */
  last?: AtelierKind | null;
  /** a spell was cast in this talk (done: its work is ready; kept: in the book) */
  cast?: { done: boolean; kept: boolean } | null;
  mem?: SpellToolMemory;
  fx?: FxSettings;
  /** the member may record their voice (the voice settings answer) */
  mediaOk?: boolean;
  /** client 2026-12-09 (rooms.ts): the saved talks (the magic rooms among them) and whether this talk is a room */
  talks?: Talk[];
  inRoom?: boolean;
};

export type Route =
  | { to: 'fx'; change: Partial<FxSettings> }
  | { to: 'storage'; cancel?: boolean }
  | { to: 'settings' }
  | { to: 'voiceTune' }
  | { to: 'tool'; do: string }
  | { to: 'dropSpell'; switchTo?: AtelierKind }
  | { to: 'voiceSpell'; answer: 'yes' | 'no' | 'other' }
  | { to: 'cast' }
  | { to: 'spellEdit' }
  | { to: 'spellAskOnce' }
  | { to: 'hold' }
  | { to: 'askDropped' }
  | { to: 'picture' }
  | { to: 'radioName' }
  | { to: 'craftAnswer' }
  | { to: 'open'; strong: boolean }
  | { to: 'title' }
  | { to: 'change' }
  | { to: 'answer'; kind: AtelierKind }
  | { to: 'make'; kind: AtelierKind; bare: boolean }
  | { to: 'makeAny' }
  | { to: 'find' }
  | { to: 'lookup' }
  | { to: 'refine' }
  | { to: 'which'; options: AtelierKind[] }
  | { to: 'room'; id: string }
  | { to: 'roomOffer'; id: string }
  | { to: 'talk' };

const FX_DEFAULT: FxSettings = { gag: 'strong', show: 'strong' } as FxSettings;
/** the ダチ talks' dials named in the words (ギャグ / 演出 / the talks themselves) */
const FX_NAMED = /ギャグ|演出|えんしゅつ|ダチ|だち|チャット|トーク|会話|かいわ|しゃべり方|喋り方/;

/**
 * Client 2026-12-09 (Bati QA): the dials of the ダチ talks are changed by words BEFORE anything else — but 「もっと
 * おもしろく」「派手にして」「落ち着いた感じの曲に」 while a spell waits or a work is on the table are about that work (a
 * spell change), not the dials. Without the dials' own names the words count only when nothing is being made.
 */
export function fxGate(text: string, now: FxSettings, busyMaking: boolean): Partial<FxSettings> | null {
  const fx = fxVoiceIntent(text, now);
  if (!fx) return null;
  if (FX_NAMED.test(text)) return fx;
  if (busyMaking) return null;
  // a making request carries its own style words (「派手な絵を描いて」「落ち着いた感じの曲を作って」)
  const it = detect(text, false);
  if (it.kind === 'make' || it.kind === 'makeAny' || it.kind === 'ask') return null;
  return fx;
}

/**
 * Client 2026-12-09 (Bati QA): the words as they are meant — a call in front (「ねえバティ、」「バティ」「えっと」「あのさ」)
 * and a trailing 〜 say nothing, but they broke almost every reading that looks at the start or the end of the words
 * (「ねえバティ、スペルブック出して」 became a book to write, 「ねえバティ、うん」 was no yes). AtelierChat reads
 * every member line through this first (the message shows as said).
 */
const CALL = /^(?:ねえねえ|ねえ|ねぇ|ねー|ね、|なあ|なぁ|あのさ|あのね|あの、|えっと|えーっと|えーと|えと|ちょっと|おーい|ヘイ|hey|ばてぃ|バティ(?:ちゃん|くん|さん|ー)?)(?=[、,！!？?\s　ー〜~]|$|[^ぁ-ん])[、,！!？?\s　ー〜~]*/i;
export function plainSaid(text: string): string {
  let t = (text ?? '').trim();
  for (let i = 0; i < 4; i++) {
    const n = t.replace(CALL, '').trim();
    if (n === t || !n) break;
    t = n;
  }
  return t.replace(/(?<=[ぁ-んァ-ヶ一-龠a-zA-Z0-9！!？?。])[〜~]+$/, '').replace(/(?<=[ぁ-ん])ー+$/, '').trim() || (text ?? '').trim();
}

export function routeOf(raw: string, s: RouteState = {}): Route {
  const text = plainSaid(raw);
  const p = s.pending ?? null;
  const making = !!(p && ('plan' in p || 'kind' in p || 'craft' in p)) || !!s.last;
  const fx = fxGate(text, s.fx ?? FX_DEFAULT, making);
  if (fx) return { to: 'fx', change: fx };
  // sendOn
  if (isStorageCancel(text)) return { to: 'storage', cancel: true };
  if (isStorageAsk(text)) return { to: 'storage' };
  if (isSettingsAsk(text)) return { to: 'settings' };
  const inTune = !!(p && 'voiceTune' in p);
  const songOnTable = !!(p && 'plan' in p) || s.last === 'song';
  if (voiceTuneTalk(text, VOICE_TUNE_DEFAULT, inTune) || voiceTuneTalk(text, { key: 0, speed: 1.4, tune: 0.4, cut: false }, inTune)) {
    if (!(songOnTable && !inTune && !/(?:声|こえ|ボイス)の?(?:設定|せってい|加工)|ダチ|メッセージ|オートチューン|間を(?:つめ|詰め)/.test(text))) return { to: 'voiceTune' };
  }
  const asked = p && 'tool' in p ? p.tool : null;
  const a = toolStep(text, {
    asked,
    plan: !!(p && 'plan' in p),
    bookOpen: !!s.bookOpen,
    cast: !!s.cast,
    castDone: !!s.cast?.done,
    kept: !!s.cast?.kept,
    spell: !!s.cast,
    mem: s.mem ?? SPELL_TOOL_MEMORY_EMPTY,
  });
  // a plain 「〇〇使って / 〇〇で作って」 is the book's only when it names a kept spell (none in the corpus): the words go on
  if (a && !(a.do === 'use' && !a.named)) return { to: 'tool', do: a.do === 'yes' || a.do === 'no' ? `${a.do}:${a.to}` : a.do };
  if (p && 'voiceSpell' in p) {
    const ans = voiceSpellAnswer(text, isYes);
    if (ans) return { to: 'voiceSpell', answer: ans };
  }
  if (p && 'plan' in p) {
    const turn = spellPendingTurn(text, p.plan.kind);
    if (turn) return { to: 'dropSpell', ...('switchTo' in turn ? { switchTo: turn.switchTo } : {}) };
    const said = detect(text, false);
    if (said.kind === 'make' && said.what === 'image' && !isBare(said.content)) return { to: 'picture' };
    const reply = spellReply(text, p.plan.tags ?? []);
    const bareYes = (said.kind === 'makeAny' || (said.kind === 'make' && said.what === p.plan.kind)) && isBare(said.content);
    const yes = reply === 'yes' || (reply !== 'edit' && reply !== 'cancel' && reply !== 'hold' && (bareYes || !!p.plan.asked));
    if (yes) return { to: 'cast' };
    if (reply === 'cancel') return { to: 'dropSpell' };
    if (reply === 'hold') return { to: 'hold' };
    if (reply === 'unclear') return { to: 'spellAskOnce' };
    return { to: 'spellEdit' };
  }
  if (p && 'radioName' in p) return { to: 'radioName' };
  if (p && 'craft' in p) {
    const it = detect(text, false);
    if (!(it.kind === 'make' && it.what !== p.craft && it.what !== 'lookup') && it.kind !== 'find') return { to: 'craftAnswer' };
  }
  // client 2026-12-09: a room's chip; in the lobby 「さっきの歌の続き」 → that work's room is offered
  const chipped = chipRoom(text, s.talks ?? []);
  if (chipped) return { to: 'room', id: chipped.id };
  if (!s.inRoom && !p) {
    const back = continueAsk(text, s.talks ?? []);
    if (back) return { to: 'roomOffer', id: back.room.id };
  }
  const op = detectOpen(text);
  if (op?.strong) return { to: 'open', strong: true };
  if (songTitleTalk(text) || (artTitleTalk(text) && s.last === 'art')) return { to: 'title' };
  if (changeRequest(text)) return { to: 'change' };
  if (op) return { to: 'open', strong: false };
  const again = p && 'kind' in p ? detect(text, false) : null;
  const other = (again?.kind === 'make' && p && 'kind' in p && again.what !== p.kind && again.what !== 'lookup') || (again?.kind === 'makeAny' && p && 'kind' in p && p.kind === 'lookup');
  if (p && 'kind' in p && !other) {
    if (spellReply(text) === 'cancel') return { to: 'askDropped' };
    if (again?.kind === 'makeAny') return { to: 'make', kind: p.kind === 'image' ? 'art' : p.kind, bare: false };
    if (p.kind === 'lookup') return { to: 'lookup' };
    if (p.kind === 'image') return { to: 'picture' };
    return { to: 'answer', kind: p.kind };
  }
  const it = detect(text, !!s.last);
  if (it.kind === 'makeAny') return { to: 'makeAny' };
  if (it.kind === 'find') return { to: 'find' };
  if (it.kind === 'make' && it.what === 'lookup') return { to: 'lookup' };
  if (it.kind === 'make' && it.what === 'image' && !isBare(it.content)) return { to: 'picture' };
  if (it.kind === 'make') return { to: 'make', kind: it.what, bare: isBare(it.content) };
  if (it.kind === 'refine' && s.last) return { to: 'refine' };
  if (it.kind === 'ask') return { to: 'which', options: it.options };
  return { to: 'talk' };
}

/** client 2026-12-09 (rooms.ts): in the lobby a making goes to a new magic room (never in a story step, never in a room) */
export function makeOpensRoom(r: Route, s: RouteState & { story?: boolean }): boolean {
  if (r.to !== 'make' && r.to !== 'answer') return false;
  return opensRoom({ story: !!s.story, inRoom: !!s.inRoom, kind: r.kind, canOpen: true });
}

/** a route as one short label (the corpus' expectations) */
export function routeLabel(r: Route): string {
  switch (r.to) {
    case 'fx':
      return 'fx';
    case 'tool':
      return `tool:${r.do}`;
    case 'dropSpell':
      return r.switchTo ? `switch:${r.switchTo}` : 'cancel';
    case 'askDropped':
      return 'cancel';
    case 'voiceSpell':
      return `voiceSpell:${r.answer}`;
    case 'storage':
      return r.cancel ? 'storage:cancel' : 'storage';
    case 'open':
      return 'open';
    case 'answer':
      return `answer:${r.kind}`;
    case 'make':
      return `make:${r.kind}`;
    case 'which':
      return 'which';
    default:
      return r.to;
  }
}
