'use client';

import { SigilKeysButton } from '@/components/dachi/ChatDock';
import { planTalk } from '@/lib/talk/director';
import { ReactionBar } from '@/components/talk/StageFx';
import { addTalkReaction, type TalkReaction, type TalkReactionKind } from '@obolo/shared';
import { hashOf, seeded } from '@/lib/talk/lyricWays';
import { fxApplyEverywhere, fxChangedLine, readFxSettings } from '@/lib/talk/chatFx';
import { fxGate, plainSaid } from './route';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { TalkComposer } from '@/components/talk/TalkComposer';
import { typingBack } from '@/lib/talk/typingBack';
import { playMiniVoice } from '@/lib/voice/miniVoice';
import { miniSpecOf, useMiniPrefs } from '@/lib/voice/miniVoicePrefs';
import { SpokenVoice } from '@/components/dachi/SpokenVoice';
import { BluenaClip } from './BluenaClip';
import { GLASS, talkMuted, TalkScene, type TalkItem, type TalkPerson } from '@/components/talk/TalkScene';
import { batiVoiceUrl, speakable } from '@/lib/atelier/batiSpeak';
import { loadManaPrices, manaPricesNow } from '@/lib/manaPrices';
import { canPlay, loadClip, playClip, readyClip, VOICE_WAIT_MS } from '@/lib/voice/webVoice';
import { preloadQuick, quickManifest, quickVoiceKey, speakChain, voiceParts } from '@/lib/voice/batiQuick';
import { BARGE_FADE_MS, onBargeIn } from '@/lib/voice/barge';
import { restyleAnswer, songStyleChange, voiceSpellAnswer } from './songTurn';
import { logVoice } from '@/lib/voice/voiceLog';
import { BATI_COLOR, batiLook, characterLook, SELF_COLOR, selfLook, selfTone } from '@/lib/talk/looks';
import { ApiError, getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { batiLine, batiLineVoiceOf } from '@/lib/onboarding/batiLine';
import { atelierMakeCost, CRAFT_LINES, VIDEO_LINES, KIND_HOME_PLANET, spellFrom, spellKey, type SpellTag, type SpellView, HOME_OF_WORK, PLANET_HOMES, TALK_BUBBLE_COLOUR, TALK_COLOR_KEY, type ChangeResult, type Me, changeableById, changeLines, changeRequest, etaMinutes, fillLine, homecomingSay, MOON_LINES, type RefineTarget, type WorkMaterial, MARK_GLYPH, STAR_TIP_AT, STAR_TIP_KEY, STAR_TIP_LINE, TALK_FIXED_FACE_KEY, type BluenaPlanet, type ItemMarkId, SPELL_TOOL_LINES, bookMatch, findSpell, shouldSuggestBook, spellScore, spellBookName, type CompassSpell, type SavedSpell, type SpellBookKind, onFirstTrip } from '@obolo/shared';
import { useMarkRing } from '@/components/finds/MarkRing';
import { viewsOf } from '@/lib/story/views';
import { markNames } from '@/lib/finds/marks';
import { findAll, PLANET_NAME, workMarkRef, type Found } from '@/lib/finds/works';
import { choiceOf, detectOpen, pickOpen, type OpenAsk } from '@/lib/bluena/find';
import { EDIT_EVENT, openInBluena, takeEdit } from '@/lib/bluena/edit';
import { isSettingsAsk, isStorageAsk, isStorageCancel, storageTierOf, STORAGE_LINES, type StorageTierPrice, type StorageView } from '@obolo/shared';
import { ART_TITLE_LINES, artTitleTalk, songTitleTalk, type ArtTitleTalk } from '@obolo/shared';
import { LOOK_ANIMAL_KEY, ruleBeats } from '@obolo/shared';
import { isWordSpell, spellBookGiven, wordSpellWords } from '@obolo/shared';
import { keepWordSpell } from '@/lib/spellKeep';
import { sendScopeLabels, WORK_SCOPES, type HomePlanet, type WorkScope } from '@obolo/shared';
import { VOICE_TUNE_CHIPS, VOICE_TUNE_DEFAULT, VOICE_TUNE_LINES, voiceTuneTalk, voiceTuneWords } from '@obolo/shared';
import { coverTalk, GAME_COVER_LINES, GOODS_LINES, goodsKindOf, MAKE_COST, pickArt, type GoodsArt, type GoodsKind } from '@obolo/shared';
import { BATI_LOOK_LOCKED_LINE, BATI_REST_HINT, type BatiRest, BLUENA_LINES, formatMana, LOOK_LOCKED_LINE, gameTierFor, gameMakeKind, matchGameTemplate, type GameTemplateId, type GameTier } from '@obolo/shared';
import { daysUntil, isOpen, KINDS, lockLine, openKinds, openLessons, type AtelierKind, type Lesson } from '@/lib/atelier/unlock';
import { kindToldToday, spellBookShownToday } from '@/lib/atelier/told';
import { historyOf, recentRequest } from './carry';
import { usePartner } from '@/lib/partner';
import { useAtelierCtx } from './ctx';
import { ASK, DONE, detect, greetingOf, isBare, KIND_NOUN, KIND_WORD, spellPendingTurn, wantsPicture, type SpellTurn } from './intent';
import { dropTry, fly, failLine, keep, keepFace, keepShow, make, wear, type MakeOpts } from './makers';
import { asMaterial, fromMaterial, PROPOSAL_ASK, proposalFor, usesOf } from './material';
import { dragLine } from './proposal';
import { patchRoom, saveTalk, talks, type Talk } from './shelf';
import { chipRoom, continueAsk, newRoom, opensRoom, roomChip, roomName, roomsToTell, ROOM_LINES } from './rooms';
import { jobSaid, markJobSaid, msLeft, onJobs, watchJob } from '@/lib/atelier/jobs';
import { failedCard, freshMsgs, refreshWork, stale } from './refresh';
import { dayOf } from '@/lib/finds/spiral';
import { nextLine } from '@/lib/atelier/lineTurn';
import { cues, withWords, type StoryMode } from './story';
import { contentOf } from './intent';
import { toggleAudio } from '@/lib/audio';
import { Teach } from './Teach';
import { KindMark, StoryRadioCard, WorkCard, WorkThumb } from './WorkCard';
import { ChangePreview } from './ChangePreview';
import { DeviceButton } from './DeviceButton';
import { SpellBookButton, SpellBookSheet } from '@/components/bati/SpellBook';
import { ClipRelic } from '@/components/relic/ClipRelics';
import { PortalRelic } from '@/components/relic/PortalRelic';
import { CLUSTER_MAX } from '@/lib/relic/layout';
import { talkPlain, linkDomain, wordsAndLinks, type ClipFile, isLyricsTalk, lyricsDiff, lyricsEdit, lyricsFallback, lyricsSecondVerse, ownLyricsOf, parseTweak, songSpellKey, SONG_LINES, PREMIUM_LINES, isActiveMember, type IncantView, type LyricsView, type SongLyrics, VOICE_SPELL_LINES, VOICE_INVITE_KEY, parseVoiceInvite, voiceAskOf, voiceInvite, voiceInviteValue, CHARGE_ERROR_WORDS, type SongVoiceVersion } from '@obolo/shared';

/** R12: your line in the Bati chat — a file handed over floats as its relic; a URL in your words becomes a portal */
function meItem(m: { id: string; text: string; file?: ClipFile | null }): TalkItem {
  const { words, urls } = m.file ? { words: m.text, urls: [] as string[] } : wordsAndLinks(m.text);
  const relics = m.file ? [<ClipRelic key={m.id} file={m.file} />] : urls.map((u, k) => <PortalRelic key={`${m.id}-${k}`} id={`${m.id}-${k}`} url={u} />);
  return { id: m.id, who: 'me', text: words, mark: { kind: 'local', id: m.id }, ...(relics.length ? { relics, relicLabel: m.file ? `📎 ${m.file.name}` : `🔗 ${linkDomain(urls[0])}`, relicFan: m.file?.kind === 'photo' } : {}) };
}
import { useClipSend } from '@/lib/clip/useClip';
import { BowlFx, TEMPLE_PLATE, type BowlState } from './BowlFx';
import { useCastWait } from './CastClock';
import { WaitActProps, waitActBody } from './WaitActs';
import { actAt, previewStrength, seedOf, waitActs, waitPush } from '@/lib/atelier/waitShow';
import { looksLikeLookup, SEARCH_DANCE_AFTER_MS, SEARCH_DANCE_LINE } from '@/lib/atelier/searchDance';
import { canFly, FLIES, faceTo, uid, versionsOf, type Msg, type Work } from './work';
import { isYes, planOf, spellKindOf, spellReply, type Plan } from './plan';
import { RenseiCircle } from '@/components/spell/RenseiCircle';
import { radioGuide } from '@/lib/dj/storyRadio';
import { removeSaid, spellWithout } from './spellRemove';
import { FloatingSpell, floatLayout, MANA_H, SpellRecord, type FloatSpell } from './FloatingSpell';
import { LyricSheet, LyricsRecord } from './LyricSheet';
import { spellLookFor } from './spellLooks';
import { useGameBroken } from './GamePlay';
import { BatiCompass, SpellBookFloat, BOOK_PER_PAGE, type BookMode, type BookSaving, type CompassPhase } from './BatiTools';
import { bookAt, bookKindOf, compassAt, saveToolMemory, toolMemory, toolStep, type ToolAsk } from './tools';
import { uploadClip } from '@/lib/clip/useClip';
import { craftAnswer, craftBegin, craftConfirmLine, craftDoneLines, craftSpellKind, craftStartLine, isCraftKind, wantsNew, type CraftAsk } from './craft';
import { fixVideoSpell, videoBegin, videoChange, videoPrice, videoQuestionVars } from './video';
import { withoutBack } from '@/lib/talk/ownBack';

const SERIF = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
const TAUGHT_KEY = 'obolo.atelier.taught';
// client 2026-11-25: each kind's home planet from the one shared map
const PLANET_OF = KIND_HOME_PLANET as Record<string, string>;
const PLANET_WORD = Object.fromEntries(Object.entries(KIND_HOME_PLANET).map(([k, p]) => [k, PLANET_NAME[p]])) as Record<string, string>;
const LESSON_OF: Partial<Record<AtelierKind, Lesson>> = { voice: 'voice', art: 'art', song: 'song', video: 'video', radio: 'radio' };
// PLACEHOLDER (P-ATELIER-5): {bati}'s line when the words were not understood (iPad feedback: no longer the opening)
/** R16: {bati}'s word when a job could not be made (a game's / a video's mana is back) */
const failedLine = (kind: AtelierKind) => (kind === 'video' ? VIDEO_LINES.failed : isCraftKind(kind) ? CRAFT_LINES.gameBroken : MOON_LINES.stop);
const HELLO = 'なにをする？ ことばで頼んでね';
/** this visit has greeted already (the first new talk of a visit, after earlier talks, is 「おかえり！」) */
const VISIT_KEY = 'obolo.atelier.visit';
/** client 2026-12-09: the rooms were explained once (rooms.ts ROOM_LINES.first) */
const ROOM_TAUGHT_KEY = 'obolo.atelier.roomTaught';
const USE = '使う';
const NEW_TODAY = '今日は新しく';
const PROPOSED_KEY = 'obolo.atelier.proposed';
/** M-R497 / M-R498: {bati}'s word when a remake is asked on the first trip (each magic is made once there) */
const ONE_SHOT_LINE = 'この旅の魔法は、一回だけ！　できたのを、大事にしよう！';
/** client 2026-11-24: the morning offer is off (never steering toward making) */
const OFFER_ON_MORNING: boolean = false;

/** M-R253: the cards as they are now, for a card opened big (the talk keeps a copy of what was opened) */
const Cards = createContext<{ get: (id: string) => Work | undefined; render: (w: Work) => React.ReactNode }>({ get: () => undefined, render: () => null });
function LiveCard({ id, fallback }: { id: string; fallback: Work }) {
  const c = useContext(Cards);
  return <>{c.render(c.get(id) ?? fallback)}</>;
}

/**
 * a fresh talk with {bati}: iPad feedback — it opens with a short greeting only (やっほー！ / やっほー、{neo}！ / おかえり！),
 * no question and no row of kinds; what to make is asked in words. `bati`: {bati}'s manner (none: KIMORIN, as written).
 */
export function newTalk(me: Pick<Me, 'displayName' | 'bati'> | null | undefined, bati = true): Talk {
  let returning = false;
  try {
    // the visit's first talk (its start is kept; a second call at once — React's strict mode — is the same talk)
    const start = Number(sessionStorage.getItem(VISIT_KEY)) || 0;
    if (!start) sessionStorage.setItem(VISIT_KEY, String(Date.now()));
    returning = (!start || Date.now() - start < 1500) && talks().length > 0;
  } catch {
    /* no memory: the plain greeting */
  }
  const tpl = greetingOf({ neo: me?.displayName, returning, turn: returning ? 0 : Number(nextLine('hello', ['0', '1'] as const)) });
  const text = fillLine(bati ? batiLine(tpl, batiLineVoiceOf(me?.bati)) : tpl, { neo: me?.displayName ?? '' });
  return { id: uid(), at: new Date().toISOString(), msgs: [{ id: uid(), who: 'bati', text }] };
}

/** R11: a plan waiting for the member's yes (the message its card is on, what is made with it, its price) */
type PlanAsk = {
  id: string;
  plan: Plan;
  prompt: string;
  prev?: Work;
  opts: MakeOpts;
  price: number;
  /** R14: {bati} asked 「歌詞も、{restyle}っぽく書きなおす？」 (the genre changed a lot; the lyrics stayed) */
  restyle?: string;
  /** R14: the style talismans are out, the lyrics are still being written (a yes meanwhile waits for them) */
  writing?: boolean;
  /** client 2026-12-09: {bati} already asked once whether to cast as it is — the next answer that is no change casts */
  asked?: boolean;
};
/** client 2026-11-25: {bati}'s questions for a book / a game (`craft`), and a book / a game just made (its next words change it: `after`) */
/** R18: 君の声にする魔法 asked — {bati} said its mana and waits for the yes (the quote's price and spell key go with the yes) */
type VoiceAsk = { card: Work; price: number; spell: string };
/** R18: ふくろの魔法 — which size (the tiers said), then the yes to its price */
type StorageAsk = { tiers: StorageTierPrice[]; plan: StorageView['plan']; gb?: number; price?: number };
/** story 2026-11-25 (グッズ): what is known so far — the kind, the art (one of the member's own, newest first) */
type GoodsAsk = { kind?: GoodsKind; art?: GoodsArt; arts: GoodsArt[]; said: string };
/** story 2026-11-25: a game just made — its case: one of the member's arts, {bati} paints one, or the neon face */
type CoverAsk = { game: Work; arts: GoodsArt[] };
type Pending = { goods: GoodsAsk } | { cover: CoverAsk } | { storage: StorageAsk } | { kind: AtelierKind } | { gameTrial: { said: string } } | { radioName: string } | { tweak: Work } | { voiceSpell: VoiceAsk } | { voiceAgain: true } | { voiceTune: true } | { use: AtelierKind; materials: Work[] } | { plan: PlanAsk } | { craft: CraftAsk } | { after: Work } | { tool: ToolAsk; spell?: SavedSpell; forKind?: AtelierKind; content?: string } | null;
/** R12: {bati}'s tool out in the sky (the compass while it reads; the spell book open, or taking a spell in) */
type ToolShow = { kind: 'compass'; phase: CompassPhase; leaving?: boolean; key: number } | { kind: 'book'; mode: BookMode; page: number; spells: SavedSpell[]; saving?: BookSaving; key: number } | null;

/** R18: the chip under {bati}'s 「まず君の声を登録してね」 (opens the voice registration) */
const VOICE_REGISTER = '声の登録';

/** a fresh id for one yes (MakeConfirm.id: a UUID) */
function yesId(): string {
  const c = typeof crypto !== 'undefined' ? crypto : undefined;
  if (c?.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * 月で作る (client M-R210/M-R211): one {bati} chat for everything — your look, {bati}'s dress-up / 変身, lookups, pictures,
 * then コロリン → アート → 曲 → 映像 → ラジオ as the journey's days open them. You ask in words; the result comes into the talk
 * as a card (〔再生〕〔やり直し〕〔星へ飛ばす〕) and is in Bluena at once. A change is asked in words too ("もっと明るく", or
 * pointing at the part on the card first) and is stacked inside the same card (M-R253; 「新しく作って」 makes a new one).
 * A slow one says when to come back and is finished by the app's job host wherever you are; on the morning a kind opens
 * {bati} offers earlier works as material; works back home from their planets are reported here. The chat never changes its look while something is made. This is {bati}'s thread in the shell
 * (Shell.tsx: left = the conversations, right = Bluena from day 3). Opened from a story step it plays the day's script
 * lines at their moments and hands what was made back to the story (`story`, story.ts).
 */
export function AtelierChat({ first, talk, story, onList, unread, onBack, welcome, banner, onDevice, onRoom }: { first: AtelierKind | null; talk: Talk; story?: StoryMode; /** client 2026-12-09 (rooms.ts): open a magic room (a new one, or a saved one) */ onRoom?: (t: Talk) => void; /** R10: the Bluena device (bottom left, beside the mic) */ onDevice?: () => void; /** the Moon chat's tabs, just under the bar (MoonTabs) */ banner?: React.ReactNode; /** M-R253 §6 ⑤: opened from the toast / the push — {bati}'s word for coming back */ welcome?: boolean; /** the shell's drawers, from the talk's top bar */ onList?: () => void; unread?: boolean; onBack?: () => void }) {
  const { me, setMe } = useAuth();
  /** M-R497 / M-R498: the first trip (to the eclipse) makes each magic once — no 〔やり直し〕, no change of a made work */
  const oneShot = onFirstTrip(me);
  const own = usePartner();
  // in a story step the story's {bati} talks (the review page has no account: its {bati} is the story's)
  const partner = story ? { ...own, name: story.speaker('バティ').name, face: story.speaker('バティ').avatar ?? own.face } : own;
  const day = me?.journeyDay;
  // SYS-S001 ⑥ (M-R349): today's new kind opens at OBOLON's line in the story's workshop (a story step is past it)
  const told = !!story || kindToldToday(me);
  const talkId = talk.id;
  // R16: the saved copy where a card in it is further along (a slow one finished while this talk was not open)
  const [msgs, setMsgs] = useState<Msg[]>(() => (story ? (story.works ?? []).map((work) => ({ id: uid(), who: 'work' as const, work })) : freshMsgs(talk.id, talk.msgs)));
  const lines = cues(story?.lines);
  const [busy, setBusy] = useState(false);
  /** client 2026-12-09: {bati}'s search-magic dance while a lookup is under way */
  const [dance, setDance] = useState(false);
  /** R18: {bati} rests (a non-member out of mana / a member's long day): the composer shows a calm hint */
  const [rest, setRest] = useState<BatiRest | null>(null);
  useEffect(() => {
    if (story) return;
    const check = () =>
      void getApi()
        .buddyQuota()
        .then((q) => setRest(q.rest ?? null))
        .catch(() => undefined);
    check();
    // a gem bought, or the next day: the talk opens again
    const onVis = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story]);
  /** 〔星へ飛ばす〕: the work flying up for a moment (its kind) */
  const [launch, setLaunch] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [bar, setBar] = useState(0);
  /** client 2026-12-09: ⌨ was tapped — the typing composer instead of the big mic (its mic button comes back) */
  const [typingBati, setTypingBati] = useState(false);
  const miniPrefs = useMiniPrefs();
  // client 2026-12-09 (mic-first): the keyboard closed with nothing typed → the big mic again
  const leaveTypingBati = useRef(typingBack());
  useEffect(() => {
    if (typingBati) leaveTypingBati.current = typingBack();
  }, [typingBati]);
  // client 2026-12-09: the left of {bati}'s composer, as in a ダチ talk — Bluena, and the 月のスマホ (the phone's own picker)
  const batiLeft = (
    <span className="flex items-center gap-1.5" data-testid="bati-composer-pair">
      {onDevice && (
        <span className="[&>button]:h-11 [&>button]:w-11 [&>button]:border-[rgba(240,215,150,.35)]">
          <DeviceButton onClick={onDevice} />
        </span>
      )}
      <BluenaClip mode="bati" phone />
    </span>
  );
  const [talkState, setTalkState] = useState({ listening: false, keyboard: false });
  /** client 2026-12-09: the quick reactions with {bati} — just the two of you, so they stay on this device; {bati} sometimes answers in kind */
  const [batiReacts, setBatiReacts] = useState<TalkReaction[]>([]);
  const reactBati = (r: TalkReactionKind) => {
    const at = Date.now();
    setBatiReacts((l) => addTalkReaction(l, { id: `me-${at}`, who: 'me', r, at }, 12));
    if (Math.random() < 0.6) {
      const back: TalkReactionKind = r === 'love' ? 'love' : r === 'wow' ? 'lol' : r;
      window.setTimeout(() => setBatiReacts((l) => addTalkReaction(l, { id: `bati-${at}`, who: 'bati', r: back, at: Date.now() }, 12)), 1300);
    }
  };
  const held = useRef(new Map<string, { blob: Blob; seconds: number }>());
  const lastSong = useRef<string | undefined>(undefined);
  const realCtx = useAtelierCtx();
  const test = !!story?.test;
  const ctx = useMemo(() => (test ? { ...realCtx, test } : realCtx), [realCtx, test]);

  // client 2026-11-25: the live mana prices, ready before the first confirm card
  useEffect(() => {
    void loadManaPrices();
  }, []);
  // the talk is kept for the left drawer (the works themselves are in Bluena)
  useEffect(() => {
    if (story?.mode === 'fly') return;
    // a card waiting for its job is kept (it is finished later, wherever you are: M-R253 §4)
    saveTalk({ id: talkId, at: new Date().toISOString(), msgs: msgs.filter((m) => m.who !== 'work' || m.work.status !== 'making' || !!m.work.job), ...(talk.room ? { room: talk.room } : {}) });
    // client 2026-12-09: a room is named after its newest finished work (and is seen: it is open now)
    if (talk.room) {
      const done = [...msgs].reverse().find((m): m is Extract<Msg, { who: 'work' }> => m.who === 'work' && m.work.status === 'ready');
      const now = new Date().toISOString();
      if (done) patchRoom(talkId, { workId: done.work.id, ...(done.work.title ? { title: done.work.title } : {}), ...(done.work.image || done.work.poster ? { thumb: (done.work.image || done.work.poster) ?? undefined } : {}), seenAt: now });
      else patchRoom(talkId, { seenAt: now });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msgs, talkId]);

  // {bati}'s own lines in its personality's manner (M-R216); KIMORIN (no {bati} yet) as written
  const batiVoice = own.isBati ? batiLineVoiceOf(me?.bati) : undefined;
  const say = (text: string, chips?: string[], found?: Work[]) => setMsgs((m) => [...m, { id: uid(), who: 'bati', text: story ? story.voice('バティ', text) : batiLine(text, batiVoice), chips, found }]);
  const ring = useMarkRing();
  /** M-R253 §6: an official line in {bati}'s manner, then its placeholders */
  const tline = (tpl: string, vars: Record<string, string | number | undefined> = {}) => fillLine(story ? story.voice('バティ', tpl) : batiLine(tpl, batiVoice), { neo: me?.displayName ?? '', ...vars });
  const sayT = (tpl: string, vars: Record<string, string | number | undefined> = {}, chips?: string[], fix: [string, string][] = []) => {
    let text = tline(tpl, vars);
    for (const [a, b] of fix) text = text.replace(a, b);
    setMsgs((m) => [...m, { id: uid(), who: 'bati', text, chips }]);
  };
  // ② when to come back — R11 (client): to this talk; {bati} never tempts you elsewhere meanwhile
  const backLine = (kind: AtelierKind, ms: number) => {
    const n = etaMinutes(ms);
    if (kind === 'video') sayT(MOON_LINES.backBig, { n });
    else if (kind === 'song') sayT(nextLine('back-song', [MOON_LINES.backSong, ...MOON_LINES.back]), { n });
    else sayT(nextLine('back', MOON_LINES.back), { n });
    // client 2026-12-09: you need not wait here — another talk or a planet meanwhile; the toast tells when it is done
    if (!story) sayT(MOON_LINES.away);
  };
  /**
   * R11 (client): {bati} casts — it goes to the left and casts into the bowl (which glows) for at least `ms`; it stays
   * there while a quick making runs, and comes back to the middle once a slow one is under way (the bowl shimmers)
   */
  const [castTill, setCastTill] = useState(0);
  const castNow = (ms = 1800) => {
    const t = Date.now() + ms;
    setCastTill(t);
    setTimeout(() => setCastTill((x) => (x === t ? 0 : x)), ms + 30);
  };
  const lates = useRef(new Map<string, number>());

  /** M-R236: 「★がついた曲、見せて」 — your works with that ★ / mark, as cards in the talk */
  const showFound = async (f: { star: boolean; mark?: ItemMarkId; planet?: BluenaPlanet }) => {
    setBusy(true);
    try {
      const list = (await findAll({ star: f.star || undefined, mark: f.mark, planet: f.planet })).slice(0, 12);
      // PLACEHOLDER (P-FINDS-1): {bati}'s words around what it found
      const what = `${f.star ? '★' : ''}${f.mark ? (markNames()[f.mark] || MARK_GLYPH[f.mark]) : ''}`;
      if (!list.length) say(`${what}がついたのは、まだないみたい`);
      else say(`${what}がついた${f.planet ? (PLANET_NAME[f.planet] + 'の') : ''}作品、これだよ！`, undefined, list.map((x) => x.work));
    } finally {
      setBusy(false);
    }
  };

  // M-R236 §4: the first time there are five works, {bati} tells about ★ and marks — once
  const tipped = useRef(false);
  const tipCheck = useCallback(async () => {
    if (tipped.current || story || !me || me.story?.[`sys.${STAR_TIP_KEY}`] === '1') return;
    const n = (await findAll({}).catch(() => [])).length;
    if (n < STAR_TIP_AT || tipped.current) return;
    tipped.current = true;
    say(STAR_TIP_LINE);
    void getApi()
      .saveSysStory({ [STAR_TIP_KEY]: '1' })
      .then(setMe)
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, story]);
  /** a script line, word for word in its speaker's manner (then the made words in it, then the story's placeholders) */
  const line = (cue: keyof typeof lines, words = '') => {
    for (const l of lines[cue] ?? []) setMsgs((m) => [...m, { id: uid(), who: 'bati', speaker: l.who, text: story!.fill(withWords(story!.voice(l.who, l.text), words)) }]);
    return !!lines[cue]?.length;
  };
  const put = (w: Work) => setMsgs((m) => (m.some((x) => x.who === 'work' && x.work.id === w.id) ? m.map((x) => (x.who === 'work' && x.work.id === w.id ? { ...x, work: w } : x)) : [...m, { id: `m-${w.id}`, who: 'work', work: w }]));
  /** a card finished later (a redo, a slow one) comes to the end of the talk, so it is in view again */
  const putLast = (w: Work) => setMsgs((m) => [...m.filter((x) => !(x.who === 'work' && x.work.id === w.id)), { id: `m-${w.id}`, who: 'work', work: w }]);
  const cardOf = (id: string) => msgsRef.current.find((m): m is Extract<Msg, { who: 'work' }> => m.who === 'work' && m.work.id === id)?.work;
  const msgsRef = useRef(msgs);
  msgsRef.current = msgs;
  // §3: works chosen as material for the next thing made (from {bati}'s proposal, or dragged in from Bluena)
  const [mats, setMats] = useState<Work[]>([]);
  const [peek, setPeek] = useState<Work | null>(null);
  const matsRef = useRef(mats);
  matsRef.current = mats;
  const lastWork = () => [...msgs].reverse().find((m): m is Extract<Msg, { who: 'work' }> => m.who === 'work' && m.work.status !== 'making')?.work;

  const start = useCallback(
    async (kind: AtelierKind, prompt: string, prev?: Work, opts: MakeOpts = {}) => {
      // M-R497 / M-R498: no remake of a made work on the first trip (a free change of a video's motion included)
      // M-D001: the ムービー魔法 after the アート魔法's cuts is the second step of one making, not a remake
      const moving = !!opts.move && !!prev?.cuts;
      if (prev && oneShot && prev.status !== 'failed' && !moving) return void say(ONE_SHOT_LINE);
      setBusy(true);
      if (story && !moving) {
        line(prev ? 'refine' : 'react');
        // M-R497: the four-button radio says its spell once 録音停止's 錬成陣 has turned (recorded)
        if (!(story.radio4 && kind === 'radio')) line('spell', prompt);
      }
      const materials = opts.materials ?? (prev ? undefined : mats.length ? mats : undefined);
      if (materials) setMats([]);
      const id = prev?.id ?? uid();
      // M-R253 §1: a redo is made inside the same card (its tries stay; the new one comes on top)
      const shell: Work = prev
        ? { ...prev, status: 'making', versions: versionsOf(prev), target: opts.target, job: undefined }
        : { id, kind, prompt, status: 'making', materials: materials?.map(asMaterial), origin: { thread: 'bati', talkId, msgId: `m-${id}`, day: dayOf(new Date().toISOString()), at: new Date().toISOString() } };
      put(shell);
      try {
        const made = await make(kind, prompt, { ...ctx, lastSongId: lastSong.current }, prev, { ...opts, materials, ...(story?.bpm && kind === 'song' ? { bpm: story.bpm } : {}) });
        const { started, ...rest } = made;
        // R16: the spell it was cast with stays on the work (Bluena's viewer shows its talismans)
        const res: typeof rest = !rest.spell && opts.plan?.tags?.length ? { ...rest, spell: opts.plan.tags } : rest;
        if (res.spell && !shell.spell) shell.spell = res.spell;
        if (started) {
          // §4: slow → {bati} says when to come back; the card counts down; the app's host finishes it
          const ms = msLeft(started.job);
          const long = ms > 30_000;
          const card: Work = { ...shell, ...(prev ? {} : { prompt: res.prompt, title: res.title }), ref: res.ref ?? shell.ref, ...(res.lyrics ? { lyrics: res.lyrics } : {}), job: { id: started.job.id, long } };
          watchJob({ jobId: started.job.id, what: started.what, card, talkId, toast: long, words: started.words, extra: started.extra, since: Date.now() }, started.job);
          put(card);
          if (long) backLine(kind, ms);
          return;
        }
        if (res.status === 'failed') {
          // a redo that could not be made: the work stays as it was
          put(prev ?? { ...res, id: shell.id });
          if (!(story && line('fail')) && res.note && !res.image) say(res.note);
          return;
        }
        const w = res.status === 'ready' ? await keep(prev ? shell : undefined, { ...res, id: shell.id, materials: shell.materials, origin: shell.origin }, opts.target) : { ...res, id: shell.id, materials: shell.materials, origin: shell.origin };
        if (w.ref?.songId) lastSong.current = w.ref.songId;
        if (prev) putLast(w);
        else put(w);
        afterMade(w, prompt);
      } catch (e) {
        put(prev ?? { ...shell, status: 'failed', note: failLine(e) });
        if (prev) say(failLine(e));
        if (story) line('fail');
      } finally {
        setBusy(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ctx, mats, oneShot],
  );

  /**
   * R11 (client): a making. Free → at once. One that spends mana never starts on the ask: a vague ask gets one question
   * (a few ideas inside the sentence); otherwise {bati} lays out the spell (its talismans float over the bowl, the mana
   * under them) and asks; a yes in words (「OK」「いいよ」「作って」) casts it, other words change it — no buttons.
   */
  const run = (kind: AtelierKind, prompt: string, prev?: Work, opts: MakeOpts = {}) => {
    // M-R497 / M-R498 (client 2026-12-11): the first trip makes each magic once — no remakes
    if (prev && oneShot && prev.status !== 'failed' && !(opts.move && prev.cuts)) return void say(ONE_SHOT_LINE);
    // story 2026-11-25: グッズ is asked in words (which kind, which art), then made at once
    if (kind === 'goods' && !opts.goods && !story) return void goodsStart(prompt);
    const cost = story?.test ? null : atelierMakeCost(kind, day, kind === 'game' && !!prev, manaPricesNow());
    if ((!cost && !(isCraftKind(kind) && !story)) || opts.confirm) return start(kind, prompt, prev, opts);
    if (!prev && !opts.materials?.length && isBare(prompt)) {
      setPending({ kind });
      return sayT(MOON_LINES.ask[kind as keyof typeof MOON_LINES.ask] ?? ASK[kind]);
    }
    return propose(kind, prompt, prev, opts);
  };
  /** R14: the last lines of the talk (the model reads a correction 「全然違うよ…」 against them) */
  const talkHistory = () =>
    msgsRef.current
      .filter((m): m is Extract<Msg, { who: 'me' | 'bati' }> => (m.who === 'me' || m.who === 'bati') && !!m.text?.trim())
      .slice(-6)
      .map((m) => ({ who: m.who as 'me' | 'bati', text: talkPlain(m.text).slice(0, 300) || m.text.slice(0, 300) }))
      .filter((h) => h.text.trim());
  /** R14: the spell being shown / changed now (a change during the lyrics' writing makes the old lyrics late) */
  const spellGen = useRef(0);
  /** R14: a yes said while the lyrics were still being written (cast as soon as they come) */
  const yesWaiting = useRef<string | null>(null);
  /** R17: the template the first game is made from (set by the answer to {bati}'s offer) */
  const trialTemplate = useRef<GameTemplateId | null>(null);
  /** R17: the member has no game yet (the review page's story steps never offer the trial) */
  const firstGameNow = async () => {
    if (story) return false;
    if (msgsRef.current.some((m) => m.who === 'work' && m.work.kind === 'game')) return false;
    return getApi()
      .games()
      .then((g) => g.length === 0)
      .catch(() => false);
  };
  const manaNow = () =>
    getApi()
      .wallet()
      .then((w) => w.manaBalance)
      .catch(() => null);
  /**
   * the spell (スペル): fresh for the words, or `before` changed by them (`view`: a change already made). Its talismans
   * float in the sky over the bowl (FloatingSpell, the scene's `stage`); the talk keeps 「じゃあ、こういうスペルになるね。」
   * with a small record of it, and {bati}'s question 「このスペルで作る？　それとも、どこか変える？」
   */
  const propose = async (kind: AtelierKind, said: string, prev: Work | undefined, opts: MakeOpts, before?: PlanAsk, view?: SpellView, extra?: { lead?: [string, Record<string, string>?]; from?: 'compass' | 'book'; lyrics?: SongLyrics; /** R17: the secret spell (its grant and price) */ premium?: MakeOpts['premium'] }) => {
    // R17: the secret spell stays through the spell's changes (gold talismans, its own price); a new making is normal again
    const prem = kind === 'song' ? (extra?.premium ?? opts.premium ?? before?.opts.premium) : undefined;
    if (prem) opts = { ...opts, premium: prem };
    // client 2026-11-25: a book's spell is free (no mana words), a game's tweak costs its own; a chapter has its own spell
    const craft = isCraftKind(kind);
    // client 2026-11-25: the live price (re-read at most once a minute) — the card shows it, the yes carries it
    await loadManaPrices();
    const cost = atelierMakeCost(kind, day, kind === 'game' && !!prev, manaPricesNow()) ?? (craft ? { kind: 'game' as const, mana: 0 } : null);
    const sk = craftSpellKind(kind, prev) ?? spellKindOf(kind);
    if (!cost || !sk) return start(kind, said, prev, opts);
    // R13: a song's spell has two parts — the style talismans, then the lyrics with metatags (not in a story day's script)
    const twoPart = kind === 'song' && !story;
    if (twoPart && before && isLyricsTalk(said, before.plan.lyrics)) return reLyric(before, said);
    if (before) setMsgs((m) => m.map((x) => (x.id === before.id && x.who === 'bati' && x.plan ? { ...x, plan: { ...x.plan, done: 'changed' as const } } : x)));
    setBusy(true);
    // R13: 「歌詞はこれで：…」 — the style spell is from the words before the lyrics
    const own = twoPart && !before ? ownLyricsOf(said) : null;
    // a song made before, changed in its lyrics (「3番を足して」「歌詞を変えて」): its style stays, its lyrics are changed
    const lyricEdit = twoPart && !before && !!prev?.lyrics && !own && isLyricsTalk(said, prev.lyrics);
    const styleSaid = own ? said.slice(0, Math.max(0, said.indexOf(own))).replace(/(歌詞は(これ|こう|こちら)で|この歌詞で|歌詞)[\s:：、。]*$/, '').trim() : said;
    const asked = before || craft ? styleSaid : prev ? (lyricEdit ? prev.prompt : `${prev.prompt}。${styleSaid}`) : styleSaid;
    // a game's change edits the spell it was cast with (「もっと難しく」); a chapter's spell is fresh from the words
    const was = before ? before.plan.tags : (kind === 'game' || kind === 'video') && prev?.spell?.length ? prev.spell : undefined;
    const gen = ++spellGen.current;
    const hist = talkHistory();
    // R14: a song's style changed while its spell waits (「全然違うよ、サイケデリックトランスにして」): the style spell only
    // (the model, with the talk) — the lyrics stay, and {bati} asks once when the genre changed a lot
    let restyle = null as string | null;
    const v: SpellView =
      view ??
      (twoPart && before
        ? await songStyleChange(getApi(), { tags: before.plan.tags, said: asked || said, lyrics: before.plan.lyrics, history: hist }).then((r) => {
            restyle = r.restyle;
            return r.view;
          })
        : await getApi()
            .moonSpell({ kind: sk, said: asked.slice(0, 200) || 'おまかせ', ...(was ? { tags: was } : {}), ...(hist.length ? { history: hist } : {}) })
            .catch((): SpellView => (before ? { tags: before.plan.tags, added: [], removed: [] } : { tags: spellFrom(sk, asked || 'おまかせ'), added: [], removed: [] })));
    if (gen !== spellGen.current) return;
    const [have] = await Promise.all([manaNow()]);
    setBusy(false);
    // R13: a video's spell has exactly one song talisman (picked by its name); its price follows what it is for
    const vv = kind === 'video' ? fixVideoSpell(v, said) : v;
    const plan0 = planOf(kind, vv);
    // R17: a game's price is its tier's — the first game from a template (the trial), a small request (cheap), a big one
    // or a tweak the cheap magic could not make (full); the tier goes with the yes
    if (kind === 'game') {
      const template = opts.game?.template ?? before?.opts.game?.template;
      const tier: GameTier = opts.game?.tier === 'full' || before?.opts.game?.tier === 'full' ? 'full' : gameTierFor({ recast: !!prev, firstGame: !!template && !prev, template, said: plan0.words || said, tags: vv.tags, escalate: false });
      opts = { ...opts, game: { tier, ...(template ? { template } : {}) } };
    }
    const price = prem ? prem.price : kind === 'video' && opts.move ? manaPricesNow().mvPictures : kind === 'video' ? videoPrice(vv.tags, opts.redraw, manaPricesNow()) : kind === 'game' ? (manaPricesNow()[gameMakeKind(!!prev, opts.game!.tier)] ?? cost.mana) : cost.mana;
    // R13: the lyrics carry over a change of the style talismans; a fresh song gets them written for its style
    const plan: Plan = twoPart && before?.plan.lyrics ? { ...plan0, lyrics: before.plan.lyrics } : plan0;
    const id = uid();
    const genreNow = vv.tags.find((t) => t.group === 'genre')?.ja;
    const text = extra?.lead ? tline(extra.lead[0], extra.lead[1]) : before && v.respelled && kind === 'song' && genreNow ? tline(SONG_LINES.styleRespell, { genre: genreNow }) : tline(before ? MOON_LINES.replan : twoPart ? SONG_LINES.songPlan : MOON_LINES.plan);
    const fid = before && floatingRef.current ? floatingRef.current.id : id;
    setMsgs((m) => [...m, { id, who: 'bati', text, plan: { kind, tags: plan.tags, price, have } }]);
    setFloating((f) => ({ id: fid, kind, look: spellLookFor(kind), tags: plan.tags, removed: before ? plan.removed : [], price, have, from: extra?.from, lyrics: twoPart && before && f?.lyrics ? f.lyrics : undefined, ...(prem ? { gold: true } : {}), subject: [me?.displayName, me?.bati?.food].filter((x): x is string => !!x), ...(onFirstTrip(me) ? { hideMana: true } : {}) }));
    hinted.current.clear();
    // a redo is asked with the change's own words (the card's words carry over); a new one with the spell's
    const ask: PlanAsk = { id, plan, prompt: craft ? (before ? `${before.prompt}、${said}` : said) : prev ? (before ? `${before.prompt}、${styleSaid}` : styleSaid) : plan.words, prev, opts, price };
    if (twoPart && !plan.lyrics) {
      // the style talismans come out first (「曲調のスペルはこんなんだね。」); meanwhile {bati} writes the lyrics — R14: and
      // the spell already waits (a change now makes it again; a yes now waits for the lyrics)
      setPending({ plan: { ...ask, writing: true } });
      const t0 = Date.now();
      const base = extra?.lyrics ?? prev?.lyrics;
      const got: LyricsView = lyricEdit && prev?.lyrics
        ? await getApi()
            .moonLyrics({ tags: plan.tags, said: said.slice(0, 1200), lyrics: prev.lyrics })
            .catch((): LyricsView => lyricsLocal(prev.lyrics!, said))
        : base
        ? { lyrics: base, how: 'new' }
        : await getApi()
            .moonLyrics({ tags: plan.tags, said: (own ? `歌詞はこれで：${own}` : asked || plan.words || 'おまかせ').slice(0, 1200) })
            .catch((): LyricsView => ({ lyrics: lyricsFallback(plan.tags, asked || plan.words), how: 'new' }));
      // the talismans finish coming in before the sheet (each 230 ms, then a breath)
      const wait = 1400 + plan.tags.length * 230 - (Date.now() - t0);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      if (floatingRef.current?.id !== fid || floatingRef.current.leaving || gen !== spellGen.current) return;
      showLyrics(fid, got, lyricEdit && got.how === 'edit' ? prev!.lyrics! : null);
      if (lyricEdit) lyricsFailed.current = got.how === 'kept' ? lyricsFailed.current + 1 : 0;
      const lead = lyricEdit ? (got.how === 'edit' ? SONG_LINES.lyricsChanged : SONG_LINES.songLyrics) : got.declined === 'copy' ? SONG_LINES.lyricsCopy : got.declined === 'flagged' ? SONG_LINES.lyricsFlagged : got.how === 'own' ? SONG_LINES.lyricsOwn : SONG_LINES.songLyrics;
      setMsgs((m) => [...m, ...(got.declined === 'flagged' ? [{ id: uid(), who: 'bati' as const, text: tline(lead) }] : []), { id: uid(), who: 'bati', text: tline(got.declined === 'flagged' ? SONG_LINES.songLyrics : lead), lyricsRec: got.lyrics }]);
      const done: PlanAsk = { ...ask, plan: { ...plan, lyrics: got.lyrics } };
      // R14: a yes said while they were being written: cast now, with them
      if (yesWaiting.current === ask.id) {
        yesWaiting.current = null;
        return void drawCircle(done);
      }
      // the question once the sheet is out
      askLater(fid, 4200);
      return setPending({ plan: done });
    }
    // R14: the genre changed a lot and the lyrics stayed: {bati} asks once whether to write them again for it
    if (restyle) {
      setMsgs((m) => [...m, { id: uid(), who: 'bati', text: tline(SONG_LINES.lyricsRestyleAsk, { genre: restyle! }) }]);
      return setPending({ plan: { ...ask, restyle } });
    }
    setMsgs((m) => [...m, { id: uid(), who: 'bati', text: tline(craft ? craftConfirmLine(kind, prev) : MOON_LINES.confirm) }]);
    setPending({ plan: ask });
  };
  /**
   * R14: 「歌詞も、〇〇っぽく書きなおす？」 answered yes — the lyrics written again for the style spell as it is now (the
   * writer gets the style talismans and the genre's guidance), then the question
   */
  const restyleLyrics = async (pa: PlanAsk) => {
    const fid = floatingRef.current?.id;
    const gen = ++spellGen.current;
    setBusy(true);
    const got = await getApi()
      .moonLyrics({ tags: pa.plan.tags, said: `${pa.plan.words || pa.prompt}（${pa.restyle ?? ''}っぽく）`.slice(0, 1200) })
      .catch((): LyricsView => ({ lyrics: lyricsFallback(pa.plan.tags), how: 'new' }));
    setBusy(false);
    if (gen !== spellGen.current) return;
    if (fid) showLyrics(fid, got, null);
    const id = uid();
    setMsgs((m) => [...m, { id, who: 'bati', text: tline(SONG_LINES.lyricsRestyled, { genre: pa.restyle ?? '' }), lyricsRec: got.lyrics }]);
    if (fid) askLater(fid, 3400);
    setPending({ plan: { ...pa, id: pa.id, restyle: undefined, plan: { ...pa.plan, added: [], removed: [], lyrics: got.lyrics } } });
  };
  /** R13: 「このスペルで作る？…」 a moment after the lyric sheet came out or changed (not when the spell is gone or cast) */
  const askTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const askLater = (fid: string, ms: number) => {
    if (askTimer.current) clearTimeout(askTimer.current);
    askTimer.current = setTimeout(() => {
      if (floatingRef.current?.id === fid && !floatingRef.current.casting) setMsgs((m) => [...m, { id: uid(), who: 'bati', text: tline(MOON_LINES.confirm) }]);
    }, ms);
  };
  /** R13: the lyric sheet shown (or changed: `before` the lyrics it was) under the style talismans, now compact */
  const showLyrics = (fid: string, got: LyricsView, before: SongLyrics | null) =>
    setFloating((f) => (f && f.id === fid ? { ...f, removed: [], lyrics: { lyrics: got.lyrics, change: before ? lyricsDiff(before, got.lyrics) : undefined, v: (f.lyrics?.v ?? 0) + 1 } } : f));
  /** R13 fix: lyric changes failed in a row (the second says another thing) */
  const lyricsFailed = useRef(0);
  /** R13 fix: the lyric changes that need no writer (a phrase replaced, a tag on / off, 2番 again) — when the API cannot */
  const lyricsLocal = (now: SongLyrics, said: string): LyricsView => {
    const e = lyricsEdit(now, said);
    if (e) return { lyrics: { ...e.lyrics, title: now.title }, how: 'edit' };
    if (/[2-4２-４二三四]番/.test(said) && /足|たし|追加|入れ|いれ|ほしい|欲しい|作|つく/.test(said)) {
      const two = lyricsSecondVerse(now);
      if (two !== now) return { lyrics: two, how: 'edit' };
    }
    return { lyrics: now, how: 'kept' };
  };
  /**
   * R13: words about the lyrics while the song's spell waits (「サビをもっと明るく」「2番を足して」「ささやきを外して」
   * 「歌詞の〇〇を△△に」「歌詞はこれで：…」) — {bati} changes the lyrics (changed lines glow, tags fall / drop in) and asks again
   */
  const reLyric = async (before: PlanAsk, said: string) => {
    const now = before.plan.lyrics ?? lyricsFallback(before.plan.tags);
    setBusy(true);
    const got = await getApi()
      .moonLyrics({ tags: before.plan.tags, said: said.slice(0, 1200), lyrics: now })
      // R13 fix: no lyrics endpoint (an older API) or a failure → the changes that need no writer, made here
      .catch((): LyricsView => lyricsLocal(now, said));
    setBusy(false);
    const fid = floatingRef.current?.id;
    const changed = got.how !== 'kept' && !got.declined;
    if (fid && changed) showLyrics(fid, got, got.how === 'own' ? null : now);
    // R13 fix: one apology, then another way to say it (never the same apology in a loop)
    const failedBefore = lyricsFailed.current;
    lyricsFailed.current = got.how === 'kept' && !got.declined ? failedBefore + 1 : 0;
    const lead = got.declined === 'copy' ? SONG_LINES.lyricsCopy : got.declined === 'flagged' ? SONG_LINES.lyricsFlagged : got.how === 'kept' ? (failedBefore ? SONG_LINES.lyricsFailAgain : SONG_LINES.lyricsFail) : got.how === 'own' ? SONG_LINES.lyricsOwn : SONG_LINES.lyricsChanged;
    if (got.declined === 'copy' && fid) showLyrics(fid, got, null);
    const id = uid();
    setMsgs((m) => [...m.map((x) => (x.id === before.id && x.who === 'bati' && x.plan ? { ...x, plan: { ...x.plan, done: 'changed' as const } } : x)), { id, who: 'bati', text: tline(lead), ...(changed || got.declined === 'copy' ? { lyricsRec: got.lyrics } : {}) }]);
    if (fid) askLater(fid, changed ? 3400 : 1200);
    setPending({ plan: { ...before, id, plan: { ...before.plan, added: [], removed: [], lyrics: changed || got.declined === 'copy' ? got.lyrics : now } } });
  };
  /** the spell floating over the bowl (from its first showing through its changes, until it is cast) */
  const [floating, setFloating] = useState<FloatSpell | null>(null);
  const floatingRef = useRef(floating);
  floatingRef.current = floating;
  /** a talisman tapped: it wobbles; {bati} says, once a talisman, how to take it off (no ✕, no buttons) */
  const hinted = useRef(new Set<string>());
  const tapTag = (t: SpellTag) => {
    if (hinted.current.has(t.en) || hinted.current.size >= 2) return;
    hinted.current.add(t.en);
    sayT(MOON_LINES.tapHint, { tag: t.ja });
  };
  /**
   * client 2026-12-09: the × on a charm — as if the member said 「〇〇を外して」 (their line, then the changed spell and
   * its price from {bati}), with exactly that charm taken off
   */
  const removeTag = (t: SpellTag) => {
    const p = pending;
    if (busy || !p || !('plan' in p) || floatingRef.current?.casting) return;
    const v = spellWithout(p.plan.plan.tags, t);
    if (!v) return;
    const said = removeSaid(t);
    setMsgs((m) => [...m, { id: uid(), who: 'me', text: said }]);
    setPending(null);
    void propose(p.plan.plan.kind, said, p.plan.prev, p.plan.opts, p.plan, v);
  };
  /** the cast: the talismans fly down into the bowl, then they are gone */
  const castSpell = () => {
    setFloating((f) => (f ? { ...f, removed: [], casting: true } : f));
    setTimeout(() => setFloating((f) => (f?.casting ? null : f)), 2200);
  };
  /**
   * R13 fix: 「やめて」 / 「曲を作るのをやめて画像を作りたい」 while a spell waits — its talismans and lyric sheet fade away,
   * {bati} says so, and (another kind) that kind's making starts with the words that came with it
   */
  const dropSpell = (kind: AtelierKind, planId: string | null, turn: SpellTurn) => {
    if (askTimer.current) clearTimeout(askTimer.current);
    if (planId) markPlan(planId, 'changed');
    setFloating((f) => (f ? { ...f, removed: [], leaving: true } : f));
    setTimeout(() => setFloating((f) => (f?.leaving ? null : f)), 1200);
    if ('cancel' in turn) return sayT(SONG_LINES.spellCancel, { what: KIND_NOUN[kind] });
    sayT(SONG_LINES.spellSwitch, { what: KIND_NOUN[kind], next: KIND_NOUN[turn.switchTo] });
    ask(turn.switchTo, turn.content);
  };
  const markPlan = (id: string, done: 'yes' | 'changed' | 'short') => setMsgs((m) => m.map((x) => (x.id === id && x.who === 'bati' && x.plan ? { ...x, plan: { ...x.plan, done } } : x)));
  const accepted = useRef(new Set<string>());
  /** the yes: enough mana → charged with this yes and started ({bati} casts); not enough → said, and (members) the gems */
  /**
   * story plan WP1 (M-R454): the yes to a spell is the 錬成陣 — the member draws the circle (RenseiCircle), then the
   * magic is cast; 〔やめる〕 leaves the spell waiting as it was (the cards stay, a change can still be said)
   */
  const [circle, setCircle] = useState<PlanAsk | null>(null);
  const drawCircle = (pa: PlanAsk) => {
    if (accepted.current.has(pa.id)) return;
    setCircle(pa);
  };
  const accept = async (pa: PlanAsk) => {
    if (accepted.current.has(pa.id)) return;
    accepted.current.add(pa.id);
    setPending(null);
    markPlan(pa.id, 'yes');
    const have = await manaNow();
    // client 2026-12-03: on the first trip a making is never stopped for lack of mana (the server lets the rest wait)
    if (have != null && have < pa.price && !onFirstTrip(me)) {
      markPlan(pa.id, 'short');
      setFloating(null);
      // M-R401 (a story's making): {bati}'s own line for it, and the story goes on without the work — no purchase offered
      if (story?.onShort) {
        if (!line('noMana')) sayT(MOON_LINES.noMana, { short: formatMana(pa.price - have) });
        const done = story.onShort;
        const made = msgs.flatMap((x) => (x.who === 'work' ? [x.work] : []));
        setTimeout(() => done(made), 2600);
        return;
      }
      sayT(MOON_LINES.noMana, { short: formatMana(pa.price - have) });
      // no story here: only a member is offered the mana gems (NoManaNotice)
      window.dispatchEvent(new CustomEvent('obolo:nomana', { detail: { plain: true } }));
      return;
    }
    sayT(isCraftKind(pa.plan.kind) ? craftStartLine(pa.plan.kind) : MOON_LINES.start);
    castNow();
    castSpell();
    const sk = craftSpellKind(pa.plan.kind, pa.prev) ?? spellKindOf(pa.plan.kind);
    // R12: the spell just cast (「しまっておいて」 keeps it; a happy word once its work is done may bring the offer)
    const bk = bookKindOf(sk);
    lastCast.current = bk ? { kind: bk, tags: pa.plan.tags, ...(pa.plan.lyrics ? { lyrics: pa.plan.lyrics } : {}), done: false } : lastCast.current;
    // R13: a song's yes covers its style talismans and its lyrics with metatags
    const key = sk === 'song' && pa.plan.lyrics ? songSpellKey(pa.plan.tags, pa.plan.lyrics) : sk ? spellKey(sk, pa.plan.tags) : null;
    void start(pa.plan.kind, pa.prompt, pa.prev, { ...pa.opts, plan: pa.plan, confirm: { id: yesId(), price: pa.price, ...(key ? { spell: key } : {}) } });
  };

  // ── R18 (client 2026-11-25): Bluena's room (in 袋, 1袋 = 1GB) and ふくろの魔法 — all in words, no buttons ──
  /** {bati}'s notice said once: 80% (「ブルーナの袋がいっぱいになってきたよ。…」), the renewal's grace, the lapse */
  const storageNotice = async () => {
    if (story) return;
    const v = await getApi()
      .storage()
      .catch(() => null);
    if (!v?.say) return;
    if (v.say === 'near') sayT(STORAGE_LINES.near);
    else if (v.say === 'grace') sayT(STORAGE_LINES.grace, { days: v.plan?.graceUntil ? Math.max(1, Math.ceil((Date.parse(v.plan.graceUntil) - Date.now()) / 86400_000)) : 7 });
    else sayT(STORAGE_LINES.lapsed);
    void getApi()
      .storageTold(v.say)
      .catch(() => undefined);
  };
  /** 「ふくろの魔法」「袋をふやして」 (or the old 「保存の魔法」): the tiers and their mana in one sentence; a size said with it goes to its price */
  const storageExplain = async (text: string) => {
    setBusy(true);
    const v = await getApi()
      .storage()
      .catch(() => null);
    setBusy(false);
    if (!v) return sayT(STORAGE_LINES.failed);
    const ask: StorageAsk = { tiers: v.tiers, plan: v.plan };
    const gb = storageTierOf(text);
    if (gb) return storagePrice(ask, gb);
    const p = (n: number) => formatMana(v.tiers.find((t) => t.gb === n)?.mana ?? 0);
    sayT(STORAGE_LINES.explain, { p10: p(10), p30: p(30), p100: p(100) });
    setPending({ storage: ask });
  };
  /** the size heard: its mana a month, then the yes */
  const storagePrice = (ask: StorageAsk, gb: number) => {
    const price = ask.tiers.find((t) => t.gb === gb)?.mana;
    if (price == null) return sayT(STORAGE_LINES.which);
    if (ask.plan?.gb === gb && !ask.plan.cancelled && !ask.plan.graceUntil) return sayT(STORAGE_LINES.already, { bags: gb });
    sayT(STORAGE_LINES.confirm, { bags: gb, price: formatMana(price) });
    setPending({ storage: { ...ask, gb, price } });
  };
  /** the yes: a full month charged (once per yes), the room bigger at once */
  const storageCast = async (gb: number, price: number) => {
    const have = await manaNow();
    if (have != null && have < price) {
      sayT(MOON_LINES.noMana, { short: formatMana(price - have) });
      window.dispatchEvent(new CustomEvent('obolo:nomana', { detail: { plain: true } }));
      return;
    }
    setBusy(true);
    try {
      const r = await getApi().expandStorage(gb, { id: yesId(), price });
      castNow(1800);
      sayT(r.status === 'already' ? STORAGE_LINES.already : STORAGE_LINES.done, { bags: gb });
      window.dispatchEvent(new Event('obolo:storage'));
    } catch (e) {
      if (e instanceof ApiError && e.code === 'NO_MANA') sayT(CHARGE_ERROR_WORDS.NO_MANA);
      else if (e instanceof ApiError && e.code === 'PRICE_CHANGED') sayT(CHARGE_ERROR_WORDS.PRICE_CHANGED);
      else sayT(STORAGE_LINES.failed);
    } finally {
      setBusy(false);
    }
  };
  /** 「ふくろの魔法をやめて」: it ends at the month's end */
  const storageCancel = async () => {
    const r = await getApi()
      .cancelStorage()
      .catch(() => null);
    if (!r) return sayT(STORAGE_LINES.failed);
    sayT(r.cancelled ? STORAGE_LINES.cancel : STORAGE_LINES.cancelNone);
    window.dispatchEvent(new Event('obolo:storage'));
  };
  /** the words while ふくろの魔法 waits (true: taken here) */
  const storageAnswer = (text: string, a: StorageAsk): boolean => {
    const gb = storageTierOf(text);
    if (a.gb && a.price != null) {
      const yn = voiceSpellAnswer(text, isYes);
      if (yn === 'yes' && !(gb && gb !== a.gb)) return void storageCast(a.gb, a.price), true;
      if (yn === 'no') return sayT(STORAGE_LINES.stop), true;
      if (gb) return storagePrice(a, gb), true;
      return false;
    }
    if (gb) return storagePrice(a, gb), true;
    if (voiceSpellAnswer(text, isYes) === 'no') return sayT(STORAGE_LINES.stop), true;
    // a short answer that is no size: asked again; anything longer is another matter
    if (text.trim().length <= 12) {
      sayT(STORAGE_LINES.which);
      setPending({ storage: a });
      return true;
    }
    return false;
  };
  useEffect(() => {
    void storageNotice();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * story 2026-11-25: a picture's title in words, as a song's is — 「タイトルは〇〇にして」 sets it, 「ほかのタイトルにして」
   * asks {bati} for another (the small writer, POST /moon/art-title); kept on its Jupiter root (and the posts flown from it)
   */
  const artTitleSend = (text: string): boolean => {
    // story 2026-11-27: a song's title is changed by the same words — the words are about the work made last (a
    // picture or a song), or about the song when they say 曲名 / 曲の名前
    const st = songTitleTalk(text);
    const made = [...msgsRef.current].reverse().filter((m): m is Extract<Msg, { who: 'work' }> => m.who === 'work' && m.work.status === 'ready' && (m.work.kind === 'art' || m.work.kind === 'song'));
    const song = st ? (st.named ? made.find((m) => m.work.kind === 'song') : made[0]?.work.kind === 'song' ? made[0] : undefined)?.work : undefined;
    if (st && song) {
      void retitleSong(song, st.to);
      return true;
    }
    const t = artTitleTalk(text);
    if (!t) return false;
    const art = made.find((m) => m.work.kind === 'art')?.work;
    if (!art) return false;
    void retitle(art, t);
    return true;
  };
  /**
   * client 2026-11-27 (shared voiceTune.ts): the words about the member's own voice for ダチ voice messages — 「声の設定」
   * says where they are, 「声を低くして」「もっとゆっくり」「オートチューンをなしに」「もとの声に近づけて」「間をつめないで」
   * change them (kept on the server, inside its limits), 〔もとにもどす〕 is the default. {bati} says the new settings in
   * words: nothing is played here (there is no trial on a kept take); 「きいてみたい」 gets one line — the settings apply
   * from the next voice message, heard on its draft card and in the talk. `inTalk`: the turn before was about them (short words count). With a song on the table the words must
   * say they are about the voice settings — 「もっとゆっくり」 is the song's then. true: taken here.
   */
  const voiceTuneSend = (text: string, inTalk: boolean, songOnTable: boolean): boolean => {
    const first = voiceTuneTalk(text, VOICE_TUNE_DEFAULT, inTalk);
    // (asked at the default settings; the real ones are read below — whether the words are about the voice is the same)
    if (!first && !voiceTuneTalk(text, { key: 0, speed: 1.4, tune: 0.4, cut: false }, inTalk)) return false;
    if (songOnTable && !inTalk && !/(?:声|こえ|ボイス)の?(?:設定|せってい|加工)|ダチ|メッセージ|オートチューン|間を(?:つめ|詰め)/.test(text)) return false;
    const chips = [VOICE_TUNE_CHIPS.reset];
    void (async () => {
      setBusy(true);
      try {
        // a member who is not recorded has no voice of their own to set (the default cute voice reads their words)
        if (!me?.mediaOk) return sayT(VOICE_TUNE_LINES.notRecorded);
        const api = getApi();
        const now = await api.voiceTune();
        const t = voiceTuneTalk(text, now.tune, inTalk) ?? { do: 'open' as const };
        if (t.do === 'listen') sayT(VOICE_TUNE_LINES.noListen, { now: voiceTuneWords(now.tune) }, now.isDefault ? [] : chips);
        else if (t.do === 'open') sayT(VOICE_TUNE_LINES.open, { now: voiceTuneWords(now.tune) }, now.isDefault ? [] : chips);
        else if (t.do === 'limit') sayT(VOICE_TUNE_LINES.limit, { now: voiceTuneWords(now.tune) }, chips);
        else {
          const r = await api.setVoiceTune(t.do === 'reset' ? { reset: true } : t.next);
          sayT(t.do === 'reset' ? VOICE_TUNE_LINES.reset : VOICE_TUNE_LINES.changed, { now: voiceTuneWords(r.tune) }, r.isDefault ? [] : chips);
        }
        setPending({ voiceTune: true });
      } catch {
        sayT(VOICE_TUNE_LINES.failed);
      } finally {
        setBusy(false);
      }
    })();
    return true;
  };
  /** the song keeps the new title (its Mercury post and its reading in your voice follow: PATCH /compose/songs/:id/title) */
  const retitleSong = async (w: Work, to: string) => {
    const card = cardOf(w.id) ?? w;
    setBusy(true);
    try {
      const title = card.ref?.songId ? (await getApi().setSongTitle(card.ref.songId, to)).title : to;
      put({ ...card, title });
      sayT(ART_TITLE_LINES.changed, { title });
    } catch (e) {
      sayT(e instanceof ApiError && e.code === 'MODERATION' ? ART_TITLE_LINES.flagged : ART_TITLE_LINES.failed);
    } finally {
      setBusy(false);
    }
  };
  const retitle = async (w: Work, t: NonNullable<ArtTitleTalk>) => {
    const card = cardOf(w.id) ?? w;
    setBusy(true);
    try {
      const title = 'to' in t ? t.to : (await getApi().artTitle({ tags: card.spell ?? [], said: (card.prompt ?? '').slice(0, 300), before: card.title })).title;
      if (card.ref?.rootId) await getApi().setJupiterRootTitle(card.ref.rootId, title);
      put({ ...card, title });
      sayT('to' in t ? ART_TITLE_LINES.changed : ART_TITLE_LINES.again, { title });
    } catch (e) {
      sayT(e instanceof ApiError && e.code === 'MODERATION' ? ART_TITLE_LINES.flagged : ART_TITLE_LINES.failed);
    } finally {
      setBusy(false);
    }
  };

  /** what is said once a card is made */
  const afterMade = (w: Work, prompt: string) => {
    // M-D001: the アート魔法 painted the MV's cuts — now its ムービー魔法, a small spell of its own (almost no mana)
    if (w.kind === 'video' && w.cuts && w.status === 'ready') {
      sayT(VIDEO_LINES.cutsDone);
      void proposeRef.current('video', prompt, w, { move: true }, undefined, w.spell?.length ? { tags: w.spell, added: [], removed: [] } : undefined, { lead: [VIDEO_LINES.moveSpell] });
      return;
    }
    if (story) {
      // the card sings (a kororin), then the script's own words after it
      if (line('sing', w.text ?? prompt) && w.audio) void toggleAudio(w.audio).catch(() => undefined);
      if (w.status === 'ready') line('saved');
      // R12 (day 4): {bati} shows the spell of the art just made in its spell book (shown once). Story plan WP1 (M-R442):
      // nothing is written by itself any more — the member writes a spell in with 〔スペルブックに書きこむ〕
      if (w.status === 'ready' && lines.book?.length) introBook(w, prompt);
      // story plan WP2: not before OBOLON has handed the book over (D05-S007, day 4 — the story's own 〔書きこむ〕 then)
      if (w.status === 'ready' && lastCast.current && ((me?.journeyDay ?? 0) > 4 || me?.story?.['d4.f_spellbook'] === 'true')) offerBook(w.id);
      line('after');
      line('fix');
    } else if (isCraftKind(w.kind) && w.status === 'ready') {
      // client 2026-11-25: a chapter / a game made — {bati} asks what next; the next words change it (or start a new one)
      for (const l of craftDoneLines(w)) sayT(l.text, l.vars);
      if (!w.book?.done) setPending({ after: w });
      // story 2026-11-25: a new game (its first build, no case picture yet) — {bati} offers its case
      if (w.kind === 'game' && w.game && !w.game.cover && w.game.version === 0) void coverOffer(w);
    } else if (w.kind === 'goods' && w.status === 'ready') {
      // story 2026-11-25 (グッズ): made at once, kept in Bluena; 〔星へ飛ばす〕 sends it to the Uranus shop
      sayT(GOODS_LINES.done, { title: w.title ?? '' });
    } else if (w.kind === 'song' && w.status === 'ready') {
      // R13 (client): a song made — {bati} asks if it should be changed more (free: tempo, length, 2番カット …); R18: now
      // and then (the first song, then at most once every few, never twice in a row) 君の声にする魔法 too — no price
      const inv = voiceInviteNow(w);
      setMsgs((m) => [...m, { id: uid(), who: 'bati', text: tline(SONG_LINES.editAsk) + (inv ? tline(VOICE_SPELL_LINES.invite) : '') }]);
      setPending({ tweak: w });
    } else if (DONE[w.kind]) say(DONE[w.kind]);
    // story 2026-11-25: a picture made — {bati}'s one title for it (kept already; words change it, no buttons)
    if (!story && w.kind === 'art' && w.status === 'ready' && w.title) sayT(ART_TITLE_LINES.propose, { title: w.title });
    // story 2026-11-25: painted for a game's case — it is on the case now
    if (!story && w.kind === 'art' && w.status === 'ready' && w.ref?.coverFor && w.image) {
      coverOn(w.ref.coverFor, w.image);
      sayT(GAME_COVER_LINES.painted);
    }
    if (w.status === 'ready' && !story) void tipCheck();
    // M-R389: a kororin's words are a spell of the ボイス魔法 page (kept quietly; the story keeps its own)
    if (w.status === 'ready' && !story && w.kind === 'voice' && w.text) keepWordSpell('voice', w.text);
    // R18: the room after it (80%: said once)
    if (w.status === 'ready' && !story) void storageNotice();
    // R12: a work of the spell just cast is done (a happy word about it may bring {bati}'s offer to keep the spell)
    if (w.status === 'ready' && !story && lastCast.current && !lastCast.current.done) {
      lastCast.current = { ...lastCast.current, done: true };
      // story plan WP1 (M-R442): the スペルブック no longer keeps every spell by itself — a small 〔スペルブックに書きこむ〕
      // under the card writes this one in (whole), with no line from {bati}
      offerBook(w.id);
      const m = toolMemory();
      saveToolMemory({ ...m, works: m.works + 1 });
    }
  };

  /**
   * R18: the invitation's turn (voiceInvite): only with a registered voice and the consent rules (mediaOk), never for a
   * song already in the member's voice; the count is kept on the member (me.story) so it holds across devices.
   */
  const voiceInviteNow = (w: Work): boolean => {
    if (story || !me) return false;
    const st = parseVoiceInvite(me.story?.[`sys.${VOICE_INVITE_KEY}`]);
    const r = voiceInvite(st, { hasVoice: !!me.voices?.selfSings, mediaOk: !!me.mediaOk, voiced: w.voice?.using === 'own' });
    void getApi()
      .saveSysStory({ [VOICE_INVITE_KEY]: voiceInviteValue(r.next) })
      .then(setMe)
      .catch(() => undefined);
    return r.invite;
  };
  /** R18: the song card's id on the server */
  const songIdOf = (card: Work) => card.ref?.songId ?? card.id;
  /** R18: the card heard in the other voice (a free switch; the changes so far are made again from that voice's stems) */
  const switchVoice = async (w: Work, use: SongVoiceVersion, quiet = false) => {
    const card = cardOf(w.id) ?? w;
    setBusy(true);
    try {
      const r = await getApi().songVoiceUse(songIdOf(card), use, { url: card.audio });
      const next: Work = { ...card, ...(r.song.url ? { audio: r.song.url } : {}), voice: { using: r.using, versions: r.versions } };
      put(next);
      if (!quiet) sayT(r.using === 'own' ? VOICE_SPELL_LINES.toOwn : VOICE_SPELL_LINES.toOriginal);
      setPending({ tweak: next });
      return next;
    } catch {
      if (!quiet) sayT(SONG_LINES.editFail);
      return card;
    } finally {
      setBusy(false);
    }
  };
  /**
   * R18 (client 2026-11-25): words about a finished song's voice — 「自分の声にして」「君の声にする魔法」: {bati} says the
   * mana and asks (no voice yet: how to register it, nothing charged); 「元の声で」「自分の声で」 once both are there: a
   * free switch; another person's / a famous voice: kindly no.
   */
  const voiceWords = async (w: Work, ask: 'own' | 'original' | 'other') => {
    const card = cardOf(w.id) ?? w;
    if (ask === 'other') return sayT(VOICE_SPELL_LINES.other);
    if (ask === 'original') return void (card.voice?.using === 'own' ? switchVoice(card, 'original') : sayT(VOICE_SPELL_LINES.isOriginal));
    if (card.voice?.versions.includes('own')) return void (card.voice.using === 'own' ? sayT(VOICE_SPELL_LINES.done) : switchVoice(card, 'own'));
    setBusy(true);
    const q = await getApi()
      .songVoiceQuote(songIdOf(card))
      .catch(() => null);
    setBusy(false);
    if (!q || q.status === 'off' || q.status === 'noConsent') return sayT(VOICE_SPELL_LINES.noConsent);
    if (q.status === 'noVoice') return sayT(VOICE_SPELL_LINES.noVoice, {}, [VOICE_REGISTER]);
    if (q.status === 'has') return void switchVoice(card, 'own');
    setPending({ voiceSpell: { card, price: q.price, spell: q.spell } });
    sayT(VOICE_SPELL_LINES.price, { n: q.price });
  };
  /** R18: the yes — charged at the quote said (once per yes), the job (split when never split, then the conversion) */
  const castVoice = async (v: VoiceAsk) => {
    setPending(null);
    const have = await manaNow();
    if (have != null && have < v.price && !onFirstTrip(me)) {
      sayT(MOON_LINES.noMana, { short: v.price - have });
      window.dispatchEvent(new CustomEvent('obolo:nomana', { detail: { plain: true } }));
      return;
    }
    sayT(VOICE_SPELL_LINES.start);
    castNow(2400);
    castSpell();
    const card = cardOf(v.card.id) ?? v.card;
    const id = songIdOf(card);
    setBusy(true);
    try {
      const job = await getApi().songVoice(id, { confirm: { id: yesId(), price: v.price, spell: v.spell } });
      const until = Date.now() + 15 * 60_000;
      for (let j = job; j.status !== 'done'; ) {
        if (j.status === 'failed' || Date.now() > until) throw new Error('voice');
        await new Promise((ok) => setTimeout(ok, 3000));
        j = await getApi().getJob(job.id);
      }
      const next = await switchVoice(card, 'own', true);
      putLast(next);
      sayT(VOICE_SPELL_LINES.done);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'NO_MANA') sayT(CHARGE_ERROR_WORDS.NO_MANA);
      else if (e instanceof ApiError && e.status === 409 && e.code !== 'ALREADY_STARTED') sayT(CHARGE_ERROR_WORDS.PRICE_CHANGED);
      // a job that failed for good gave its mana back (the server's refund)
      else sayT(VOICE_SPELL_LINES.failed);
      setPending({ tweak: card });
    } finally {
      setBusy(false);
    }
  };

  const sayTRef = useRef(sayT);
  sayTRef.current = sayT;
  const afterRef = useRef(afterMade);
  afterRef.current = afterMade;
  const proposeRef = useRef(propose);
  proposeRef.current = propose;
  // M-R253 §4: the app's job host says how this talk's slow cards are doing
  useEffect(
    () =>
      onJobs((e) => {
        if (!e || !msgsRef.current.some((m) => m.who === 'work' && m.work.id === e.w.card.id)) return;
        const sayT = sayTRef.current;
        const n = etaMinutes(msLeft(e.job));
        if (e.kind === 'late') {
          // ③ a quick one is waited in place: no time, no "late"; the second delay has its own line
          if (!e.w.toast) return;
          const k = (lates.current.get(e.job.id) ?? 0) + 1;
          lates.current.set(e.job.id, k);
          sayT(k >= 2 ? MOON_LINES.late2 : nextLine('late', MOON_LINES.late), { n });
        } else if (e.kind === 'retrying') sayT(e.w.toast ? nextLine('retry', MOON_LINES.retry) : MOON_LINES.retryQuick, { n });
        else if (e.kind === 'done' && e.work) {
          const said = jobSaid(e.job.id);
          markJobSaid(e.job.id);
          if (e.work.ref?.songId) lastSong.current = e.work.ref.songId;
          putLast({ ...e.work, id: e.w.card.id });
          // R16: already said (a card looked at again): the card only
          if (said) return;
          // ⑤ a slow one: {bati}'s word for coming back to it; a quick one: as any card
          if (e.w.toast && !story) sayT(nextLine('welcome', MOON_LINES.welcome));
          if (!(e.w.toast && !story) || isCraftKind(e.work.kind) || (e.work.kind === 'song' && !story)) afterRef.current(e.work, e.w.words);
        } else if (e.kind === 'failed') {
          const said = jobSaid(e.job.id);
          markJobSaid(e.job.id);
          // a redo: the try before stays; a game: the one before (its mana is back: the server gave it); R16: the failed card says so
          put({ ...(e.work ?? failedCard(e.w.card, e.job)), id: e.w.card.id });
          if (said) return;
          // R17: the secret spell could not be made — its mana is back; {bati} offers the normal spell (laid out, with its price)
          if (e.w.card.premium) {
            sayT(PREMIUM_LINES.failed);
            return void proposeRef.current('song', e.w.card.prompt, undefined, {}, undefined, e.w.card.spell?.length ? { tags: e.w.card.spell, added: [], removed: [] } : undefined, { lead: [MOON_LINES.plan], ...(e.w.card.lyrics ? { lyrics: e.w.card.lyrics } : {}) });
          }
          // R17: a cheap tweak the checks refused twice — its mana is back; the strong magic is offered at its own price
          if (e.w.card.kind === 'game' && e.job.errorCode === 'VALIDATION' && e.w.card.ref?.gameId && e.w.card.ref.gameTier !== 'full') {
            sayT(CRAFT_LINES.gameStrongOffer);
            const prevCard: Work = { ...e.w.card, status: 'ready' };
            return void proposeRef.current('game', e.w.card.prompt, prevCard, { game: { tier: 'full' } }, undefined, e.w.card.spell?.length ? { tags: e.w.card.spell, added: [], removed: [] } : undefined, { lead: [MOON_LINES.plan] });
          }
          // ④ two failures in a row: the re-try stops (R13: a video's mana is back)
          sayT(failedLine(e.w.card.kind));
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // R16: the talk opened again — a slow card finished (or failed) while it was not open is said once now (as if it had
  // been watched here), and a card still waiting for its job is looked at on the server at once (the job host's events
  // above say it when it is over)
  useEffect(() => {
    if (story) return;
    for (const m of msgsRef.current) {
      if (m.who !== 'work') continue;
      const w = m.work;
      if (stale(w)) {
        void refreshWork(w, talkId);
        continue;
      }
      if (!w.settled || jobSaid(w.settled.job)) continue;
      markJobSaid(w.settled.job);
      if (w.settled.failed) {
        sayTRef.current(failedLine(w.kind));
        continue;
      }
      if (w.status !== 'ready') continue;
      if (w.ref?.songId) lastSong.current = w.ref.songId;
      putLast(w);
      if (!welcome) sayTRef.current(nextLine('welcome', MOON_LINES.welcome));
      if (isCraftKind(w.kind) || w.kind === 'song') afterRef.current(w, w.prompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // client 2026-11-25: the maker's game did not run in its sandbox → {bati} says so, and its mana goes back
  useGameBroken((d) => {
    if (story) return;
    void getApi()
      .gameBroken(d.gameId, { version: d.version, reason: d.reason })
      .then((r) => sayTRef.current(r.refunded ? CRAFT_LINES.gameBroken : CRAFT_LINES.failed))
      .catch(() => sayTRef.current(CRAFT_LINES.failed));
  });

  /** a kind asked for (by words or a chip): locked → the day it opens; only its name → what should it be */
  const ask = (kind: AtelierKind, content: string) => {
    // a story step makes its kind whatever day the review page plays
    if (story) {
      setPending({ kind });
      const opened = line('open');
      // R12 (day 4): {bati} shows its compass for a moment
      if (line('compass')) showCompass('open', 3800);
      return opened;
    }
    // R12 (client): not open yet → the kind by name and the day it opens (「絵は、4日目から作れるようになるよ。」)
    if (!isOpen(kind, day, told)) return setMsgs((m) => [...m, { id: uid(), who: 'bati', text: lockLine(kind, day, batiVoice?.personality ?? 'genki') }]);
    // client 2026-11-25: a resident's own look stays as it is once confirmed (day 2's night) until they join the Order —
    // {bati} says so instead of offering a spell (PLACEHOLDER line, LOOK_LOCKED_LINE)
    if (kind === 'look' && me?.lookLocked) return setMsgs((m) => [...m, { id: uid(), who: 'bati', text: tline(LOOK_LOCKED_LINE) }]);
    // client 2026-11-27 (M-R338): {bati}'s look too stays as decided on day 2 until Obolo Order (PLACEHOLDER line)
    if (kind === 'bati' && me && !isActiveMember(me)) return setMsgs((m) => [...m, { id: uid(), who: 'bati', text: tline(BATI_LOOK_LOCKED_LINE) }]);
    // R12: only the kind named (「画像を作りたい」) → what was asked for a few turns ago (「空飛ぶクジラが…」)
    if (isBare(content)) {
      const r = recentRequest(msgsRef.current);
      if (r && r.what === kind && r.content) content = r.content;
    }
    // client 2026-12-09 (rooms.ts): in the lobby a making opens its own magic room, the request (and the material) in it
    if (opensRoom({ story: !!story, inRoom: !!talk.room, kind, canOpen: !!onRoom })) {
      const lastMe = [...msgsRef.current].reverse().find((m): m is Extract<Msg, { who: 'me' }> => m.who === 'me');
      const room = newRoom(kind, lastMe?.text ?? '', content);
      // the member's words go in as said, with a file from the phone if one came with them
      if (lastMe) room.msgs = [{ ...lastMe, id: `${room.id}-me` }];
      if (mats.length) room.carry = { ...room.carry!, mats };
      sayT(ROOM_LINES.open);
      setMats([]);
      setTimeout(() => onRoom?.(room), 650);
      return;
    }
    // client 2026-11-25: a book / a game starts with {bati}'s 2–4 short questions
    if (kind === 'video' && !story) return void videoStart(content);
    // R17: a member's first game starts from one of our templates (cheap): {bati} names them in a sentence, words answer
    if (kind === 'game' && !story) {
      const words = content;
      return void firstGameNow().then((first) => {
        if (!first) return craftAsk(craftBegin('game', words, isBare(words)));
        setPending({ gameTrial: { said: isBare(words) ? '' : words } });
        sayT(CRAFT_LINES.gameTrialOffer);
        sayT(CRAFT_LINES.gameTrialList);
      });
    }
    if (isCraftKind(kind)) return craftAsk(craftBegin(kind, content, isBare(content)));
    if (kind === 'goods' && !story) return void goodsStart(content);
    // R12: a kept spell that fits the words — {bati} offers it now and then (「スペルブックの『…』をもとにする？」)
    if (suggestFromBook(kind, content)) return;
    // R11: one that spends mana: {bati}'s question or plan first (run)
    if (atelierMakeCost(kind, day, false, manaPricesNow())) return void run(kind, content);
    // client 2026-12-09: the radio asks nothing first — its booth opens at once (the show's name defaults to 〇〇のラジオ)
    if (isBare(content) && kind !== 'radio') {
      setPending({ kind });
      return say(ASK[kind]);
    }
    void run(kind, content);
  };

  /**
   * M-R263 (月の工房 §7): a change of something {bati} can change (the registry: @obolo/shared changeables). A choice →
   * it is changed at once and a card shows it (〔元に戻す〕); one that is not there → the nearest few; none → which one.
   * Returns false when the words are not about a changeable thing.
   */
  const changeAsk = (text: string, chipped = false): boolean => {
    const r = changeRequest(text);
    if (!r) return false;
    if ('ask' in r) {
      say(changeLines.ask(r.item), (r.item.offer?.(r.item.choices) ?? r.item.choices).map((c) => r.item.chip(c)));
      return true;
    }
    if ('near' in r) {
      say(changeLines.near(r.asked, r.near), r.near.map((c) => r.item.chip(c)));
      return true;
    }
    void chipped;
    setBusy(true);
    // R11: a change is cast into the bowl too
    castNow();
    getApi()
      .setChangeable(r.item.id, r.choice.id)
      .then((res) => {
        bubbleNow(res.id, res.to);
        setMsgs((m) => [...m, { id: uid(), who: 'bati', text: batiLine(r.item.doneLine(r.choice), batiVoice), changed: res }]);
      })
      .catch(() => say('いまは、うまく変えられなかった。もう一回言ってみて'))
      .finally(() => setBusy(false));
    return true;
  };
  /** iPad feedback: your bubble colour changed by {bati} shows at once (the server keeps it as Me.story 'sys.talk_color') */
  const bubbleNow = (id: ChangeResult['id'], to: string) => {
    if (id !== TALK_BUBBLE_COLOUR.id || !me) return;
    setMe({ ...me, story: { ...(me.story ?? {}), [TALK_COLOR_KEY]: to } });
  };
  /** 〔元に戻す〕 on a change card: the same change back to what it was */
  const undoChange = (msgId: string) => {
    const m = msgs.find((x): x is Extract<Msg, { who: 'bati' }> => x.id === msgId && x.who === 'bati');
    const ch = m?.changed;
    const item = ch ? changeableById(ch.id) : undefined;
    if (!ch || !item || ch.undone) return;
    setBusy(true);
    getApi()
      .setChangeable(ch.id, ch.from)
      .then(() => {
        bubbleNow(ch.id, ch.from);
        setMsgs((l) => [...l.map((x) => (x.id === msgId && x.who === 'bati' && x.changed ? { ...x, changed: { ...x.changed, undone: true } } : x)), { id: uid(), who: 'bati', text: batiLine(item.undoneLine(item.choices.find((c) => c.id === ch.from) ?? item.choices[0]), batiVoice) }]);
      })
      .catch(() => say('いまは、戻せなかった……'))
      .finally(() => setBusy(false));
  };

  /**
   * client 2026-11-24 (iPad, R7): {bati} answers in the talk itself — a question, a worry, a chat — through the buddy
   * (short, plain words; a health question gets kind general words and "see a doctor if it goes on", never a
   * diagnosis), then a picture as a picture bubble when one fits (never for a worry or a danger). No card to open.
   */
  const converse = async (text: string) => {
    setBusy(true);
    let handoff: AtelierKind | null = null;
    // client 2026-12-09: a lookup → his search-magic dance at once; any other long wait turns into it (lib/atelier/searchDance)
    if (looksLikeLookup(text)) setDance(true);
    const danceLater = window.setTimeout(() => setDance(true), SEARCH_DANCE_AFTER_MS);
    try {
      // R12 (client: "it forgets the message from two turns ago"): the talk itself goes with the message — the last 20
      // turns, the app's own lines and the cards made included — and the same call says when it is a making request
      const history = historyOf(msgsRef.current);
      const r = await Promise.race([getApi().buddyChat(text, 'ja', { history, canMake: !story }), new Promise<never>((_, no) => setTimeout(() => no(new Error('slow')), 25_000))]);
      if (r.make && (KINDS as string[]).includes(r.make)) {
        handoff = r.make as AtelierKind;
        return;
      }
      setMsgs((m) => [...m, { id: uid(), who: 'bati', text: r.reply.text }]);
      // R18: {bati}'s once-a-day line for resting — the talk closes after it
      if (r.rest) {
        setRest(r.rest);
        return;
      }
      const noPic = !!r.kind && r.kind !== 'normal';
      const drawn = r.reply.image?.url;
      if (drawn) setMsgs((m) => [...m, { id: uid(), who: 'bati', text: '', pic: { url: drawn } }]);
      else if (!noPic && wantsPicture(text)) {
        const pic = await Promise.race([getApi().buddyPicture(text, r.reply.text), new Promise<never>((_, no) => setTimeout(() => no(new Error('slow')), 10_000))])
          .then((x) => x.picture)
          .catch(() => null);
        if (pic) setMsgs((m) => [...m, { id: uid(), who: 'bati', text: '', pic: { url: pic.url, title: pic.title, source: pic.source, pageUrl: pic.pageUrl } }]);
      }
    } catch (e) {
      // R18: {bati} already said why it rests today — no error, the composer shows the calm hint
      if (e instanceof ApiError && (e.code === 'BATI_NO_MANA' || e.code === 'BATI_TIRED')) setRest(e.code === 'BATI_NO_MANA' ? 'noMana' : 'tired');
      else say('むむ…いまは、うまく答えられなかった。もう一回言ってみて');
    } finally {
      window.clearTimeout(danceLater);
      setDance(false);
      setBusy(false);
    }
    // R12: the reply's own classification found a making request the words missed → the making flow (no search)
    if (handoff) makeFrom(handoff, text);
  };
  /** R12: a making request → its kind's flow, with what was asked for in the turns before when this one names nothing */
  const makeFrom = (kind: AtelierKind, text: string) => {
    const own = contentOf(text);
    const r = recentRequest(msgsRef.current);
    ask(kind, !isBare(own) ? own : r && r.what === kind ? r.content : '');
  };
  /** 「〇〇の絵を見せて」: the picture straight into the talk */
  const showPicture = async (what: string) => {
    setBusy(true);
    try {
      // client 2026-12-09: a small row (up to 4) from the free-licence libraries, each linked to its page
      const r = await getApi().buddyPicture(what, undefined, 4);
      const pics = (r.pictures?.length ? r.pictures : r.picture ? [r.picture] : []).map((p) => ({ url: p.url, title: p.title, source: p.source, pageUrl: p.pageUrl }));
      if (pics.length > 1) setMsgs((m) => [...m, { id: uid(), who: 'bati', text: '', pic: pics[0], pics }]);
      else if (pics.length) setMsgs((m) => [...m, { id: uid(), who: 'bati', text: '', pic: pics[0] }]);
      else say('ぴったりの写真は、見つからなかった……。言い方を変えて、もう一回たのんでみて。');
    } catch {
      say('いまは、絵を見つけられなかった……');
    } finally {
      setBusy(false);
    }
  };

  // ── story 2026-11-25 (グッズ・ゲームのケース): the member's own arts, chosen in words ──
  /** the member's arts (their Jupiter pictures), newest first */
  const myArts = async (): Promise<GoodsArt[]> =>
    (await getApi()
      .jupiterRoots()
      .catch(() => []))
      .filter((r) => r.kind === 'photo')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((r) => ({ id: r.id, title: r.title ?? null, url: r.url }));
  /** the arts shown small under {bati}'s question (a tap opens them) */
  const artCards = (arts: GoodsArt[]): Work[] => arts.slice(0, 8).map((a) => ({ id: `art-${a.id}`, kind: 'art', prompt: '', status: 'ready', title: a.title ?? undefined, image: a.url, ref: { rootId: a.id }, saved: true }));
  const sayArts = (tpl: string, arts: GoodsArt[], vars: Record<string, string | number> = {}) => setMsgs((m) => [...m, { id: uid(), who: 'bati', text: tline(tpl, vars), found: artCards(arts) }]);
  /** an art named by its title in the words (the start: 「星の森でトートを作って」) */
  const artNamed = (arts: GoodsArt[], words: string) => arts.find((a) => a.title && words.replace(/\s/g, '').includes(a.title.replace(/\s/g, '')));
  /** 「グッズを作りたい」: the kind and the art said already count; the rest is asked */
  const goodsStart = async (content: string) => {
    setBusy(true);
    const arts = await myArts();
    setBusy(false);
    if (!arts.length) return sayT(GOODS_LINES.noArt);
    const said = isBare(content) ? '' : content;
    // an art brought in from Bluena is the one
    const mat = matsRef.current.find((m) => m.kind === 'art' && m.ref?.rootId);
    if (mat) setMats([]);
    const art = (mat && arts.find((a) => a.id === mat.ref?.rootId)) || artNamed(arts, said) || undefined;
    goodsNext({ kind: goodsKindOf(content) ?? undefined, art, arts, said });
  };
  const goodsNext = (a: GoodsAsk) => {
    if (!a.kind) {
      setPending({ goods: a });
      return sayT(GOODS_LINES.askKind);
    }
    if (!a.art) {
      setPending({ goods: a });
      return sayArts(GOODS_LINES.askArt, a.arts);
    }
    setPending(null);
    sayT(GOODS_LINES.make);
    castNow(1200);
    void start('goods', a.said || `${a.art.title ?? ''}${a.kind}`, undefined, { goods: { kind: a.kind, rootId: a.art.id, image: a.art.url } });
  };
  const goodsAnswer = (a: GoodsAsk, text: string) => {
    if (!a.kind) {
      const k = goodsKindOf(text) ?? (/おまかせ|なんでも|どれでも/.test(text) ? 'トート' : null);
      if (!k) {
        setPending({ goods: a });
        return sayT(GOODS_LINES.kindAgain);
      }
      return goodsNext({ ...a, kind: k, art: a.art ?? artNamed(a.arts, text) });
    }
    const art = pickArt(a.arts, text);
    if (!art) {
      setPending({ goods: a });
      return sayT(GOODS_LINES.artAgain);
    }
    goodsNext({ ...a, art, kind: goodsKindOf(text) ?? a.kind });
  };
  /** a game's case shows a picture (Neptune): the game card on the talk shows it too */
  const coverOn = (gameId: string, url: string | null) =>
    setMsgs((m) => m.map((x) => (x.who === 'work' && x.work.ref?.gameId === gameId && x.work.game ? { ...x, work: { ...x.work, game: { ...x.work.game, cover: url } } } : x)));
  /** a game made: {bati} offers its case — one of your arts, or one it paints at the art's price; none: the neon face */
  const coverOffer = async (game: Work) => {
    const arts = await myArts();
    const mana = formatMana(manaPricesNow().jacketArt ?? MAKE_COST.jacketArt);
    if (arts.length) sayArts(GAME_COVER_LINES.offer, arts, { mana });
    else sayT(GAME_COVER_LINES.offer, { mana });
    setPending({ cover: { game, arts } });
  };
  /** the answer: an art by its name / 「新しいの」, 「描いて」, 「いらない」; false = not about the case (a tweak, another kind) */
  const coverAnswer = (c: CoverAsk, text: string): boolean => {
    const gameId = c.game.ref?.gameId;
    if (!gameId) return false;
    const it = detect(text, false, markNames());
    if (it.kind === 'find' || (it.kind === 'make' && it.what !== 'art' && it.what !== 'image' && it.what !== 'game' && it.what !== 'lookup')) return false;
    const t = coverTalk(text);
    if (t === 'none') {
      setPending({ after: c.game });
      sayT(GAME_COVER_LINES.none);
      return true;
    }
    if (t === 'paint') {
      setPending(null);
      sayT(GAME_COVER_LINES.paint);
      const words = isBare(text.replace(/描いて|かいて|描く|かく|バティ|おまかせ|が|で|ケース|の絵|絵/g, '')) ? `${c.game.title ?? 'ゲーム'}のゲームのケースの絵` : text;
      // the art's own spell, price and yes (jacketArt); once painted it goes on this game (MakeOpts.coverFor)
      void propose('art', words.slice(0, 200), undefined, { coverFor: gameId });
      return true;
    }
    const art = pickArt(c.arts, text);
    if (art) {
      void getApi()
        .setGameCover(gameId, art.id)
        .then((g) => {
          coverOn(gameId, g.cover ?? art.url);
          sayT(GAME_COVER_LINES.picked, { title: art.title || '絵' });
        })
        .catch((e) => say(failLine(e)));
      setPending({ after: c.game });
      return true;
    }
    if (/アート|絵|イラスト|ケース|カバー/.test(text) && c.arts.length) {
      setPending({ cover: c });
      sayT(GOODS_LINES.artAgain);
      return true;
    }
    return false;
  };

  /**
   * client 2026-11-25 (本・ゲーム): {bati}'s next question (no buttons; the examples are in the sentence), or — the answers
   * in — the spell distilled from them (its talismans float over the bowl; 「このスペルで作る？　それとも、どこか変える？」)
   */
  const craftAsk = async (a: CraftAsk) => {
    if (a.left.length) {
      setPending({ craft: a });
      return sayT(a.left[0].text, a.kind === 'video' ? videoQuestionVars() : {});
    }
    const said = a.answers.map((x) => x.said).join('。').slice(0, 200) || 'おまかせ';
    setBusy(true);
    const view = await getApi()
      .moonSpell({ kind: a.kind, said, answers: a.answers })
      .catch(() => null);
    setBusy(false);
    // R17: the first game's template goes with its spell (the trial's price)
    const template = a.kind === 'game' ? (a.template ?? trialTemplate.current ?? undefined) : undefined;
    trialTemplate.current = null;
    void propose(a.kind, said, undefined, template ? { game: { tier: 'trial', template } } : {}, undefined, view ?? undefined);
  };
  /**
   * R13 (client 2026-11-25): a finished song changed in words, for free — 「テンポ速くして2番カット」「サビをもう一回」
   * 「30秒にして」「キーを上げて」「歌だけ大きく」「カラオケにして」「元に戻して」. The bowl glows a moment (a change is cast
   * too), the card plays the new version, {bati} says what it did. What needs the studio (new words sung, a new melody,
   * longer with new music, another voice / genre) → {bati} says so and lays out the song's spell (mana, the yes).
   * true: the words were taken here.
   */
  const tweakSend = (text: string, asked: Work | null): boolean => {
    const last = lastWork();
    const w = asked ?? (last?.kind === 'song' && last.status === 'ready' ? last : null);
    if (!w) return false;
    // R18: the song's voice (君の声にする魔法, the free switch, never another person's voice)
    const va = voiceAskOf(text);
    if (va) {
      void voiceWords(w, va);
      return true;
    }
    const rule = parseTweak(text);
    const it = detect(text, true, markNames());
    const about = rule.undo || rule.ops.length > 0 || !!rule.paid;
    // another making / a search is not about this song; unknown words only while {bati} has just asked
    if (!about && (!asked || it.kind === 'make' || it.kind === 'makeAny' || it.kind === 'find')) return false;
    if (rule.paid) {
      sayT(SONG_LINES.editPaid);
      void run('song', text, cardOf(w.id) ?? w);
      return true;
    }
    void (async () => {
      const card = cardOf(w.id) ?? w;
      const id = card.ref?.songId ?? card.id;
      setBusy(true);
      if (!rule.undo) castNow(1400);
      try {
        // (the demo works from the lyrics as sung; the API keeps them itself)
        const sung = card.tweak?.lyrics0 ?? card.lyrics;
        const ask = () => getApi().songTweak(id, rule.undo ? { undo: true } : { said: text.slice(0, 200) }, { lyrics: sung, seconds: card.tweak?.seconds });
        let r = await ask();
        // R17: the song is split on our studio first (the voice and the music apart, the line times) — once, then the words again
        if (r.status === 'wait' && r.jobId) {
          sayT(SONG_LINES.editWait);
          const until = Date.now() + 12 * 60_000;
          for (;;) {
            await new Promise((ok) => setTimeout(ok, 4000));
            const j = await getApi().getJob(r.jobId).catch(() => null);
            if (j?.status === 'done') break;
            if (j?.status === 'failed' || Date.now() > until) throw new Error('split');
          }
          r = await ask();
          if (r.status === 'wait') throw new Error('split');
        }
        if (r.status === 'paid') {
          sayT(SONG_LINES.editPaid);
          return void run('song', text, card);
        }
        if (r.status === 'none') return void converse(text);
        if (r.status === 'voice' && r.voice) return void voiceWords(card, r.voice);
        if (r.status === 'first') sayT(SONG_LINES.editFirst);
        else if (r.status === 'missing') sayT(SONG_LINES.editMissing);
        else {
          // R16: the version before is kept on the card (Bluena's viewer switches between them); one back drops the newest
          const past = card.tweak?.past ?? [];
          const before = r.status === 'done' ? [...past, { url: card.audio, what: card.tweak?.what, lyrics: card.lyrics }].slice(-8) : past.slice(0, -1);
          const next: Work = { ...card, ...(r.song ? { audio: r.song.url } : {}), ...(r.lyrics ? { lyrics: r.lyrics } : {}), tweak: { versions: r.versions, what: r.status === 'done' ? r.what : undefined, seconds: r.song?.seconds ?? card.tweak?.seconds, ...(sung ? { lyrics0: sung } : {}), past: before } };
          putLast(next);
          if (r.status === 'done') sayT(SONG_LINES.editDone, { what: r.what ?? '' });
          else sayT(SONG_LINES.editUndo);
          setPending({ tweak: next });
          return;
        }
        setPending({ tweak: card });
      } catch (e) {
        sayT(e instanceof ApiError && e.status === 429 ? SONG_LINES.editBusy : SONG_LINES.editFail);
        setPending({ tweak: card });
      } finally {
        setBusy(false);
      }
    })();
    return true;
  };
  /** R13: a video starts with {bati}'s few questions (what it is for, which of your songs, how the pictures move) */
  const videoStart = async (content: string) => {
    setBusy(true);
    const a = await videoBegin(content, isBare(content)).catch(() => null);
    setBusy(false);
    if (!a) return sayT(VIDEO_LINES.noSong);
    return craftAsk(a);
  };
  /**
   * R13: words after a video — how it moves (camera, pace, fades, lyrics, order, a scene cut, length, the part of the
   * song, colours) is re-rendered for free from the same pictures; a scene to paint again is a small spell; anything
   * else is a new spell for it
   */
  const videoAfter = (w: Work, text: string): boolean => {
    const card = cardOf(w.id) ?? w;
    const r = videoChange(card, text);
    if (!r) {
      void run('video', text, card);
      return true;
    }
    if (r.kind === 'free') {
      sayT(VIDEO_LINES.rerender);
      void start('video', text, card, { edit: { params: r.params, order: r.order } });
      return true;
    }
    if (!r.scenes.length) {
      setPending({ after: card });
      sayT(VIDEO_LINES.whichScene);
      return true;
    }
    void propose('video', text, card, { redraw: r.scenes }, undefined, undefined, { lead: [VIDEO_LINES.redraw] });
    return true;
  };
  /** words after a book / a game: another kind asked for, or a new one of it — else a change (the next chapter, a tweak) */
  const craftAfter = (w: Work, text: string): boolean => {
    // story 2026-11-25: 「ケースの絵を変えて」 — the case's picture again (before 絵 is read as a new art)
    if (w.kind === 'game' && /ケース|カバー|パッケージ/.test(text)) {
      void coverOffer(cardOf(w.id) ?? w);
      return true;
    }
    const it = detect(text, true, markNames());
    if (it.kind === 'find' || (it.kind === 'make' && it.what !== w.kind && it.what !== 'lookup')) return false;
    if (w.kind === 'video' && wantsNew(text) && !(it.kind === 'make' && it.what !== 'video')) {
      void videoStart(text.replace(/新しく|あたらしく|別の|べつの|もう一つ|もうひとつ/g, '').replace(/^[、。\s]+/, ''));
      return true;
    }
    if (w.kind === 'video') return videoAfter(w, text);
    if (it.kind === 'make' && it.what === w.kind && wantsNew(text)) {
      void craftAsk(craftBegin(w.kind as 'novel' | 'game', '', true));
      return true;
    }
    void run(w.kind, text, cardOf(w.id) ?? w);
    return true;
  };


  // ── R12 (client 2026-11-25): {bati}'s two tools — the compass (reads a spell from a photo / a YouTube link) and the
  // spell book (keeps the spells liked). Never shown all the time: they float up over the bowl only while used. ──
  const [tool, setTool] = useState<ToolShow>(null);
  /** M-R388: the スペルブック's pages (from the bar's button) */
  const [pages, setPages] = useState(false);
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const toolTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const later = (ms: number, f: () => void) => {
    if (toolTimer.current) clearTimeout(toolTimer.current);
    toolTimer.current = setTimeout(f, ms);
  };
  /** the spell just cast in this talk (its work done or not), and whether it is in the book */
  const lastCast = useRef<{ kind: SpellBookKind; tags: SpellTag[]; lyrics?: SongLyrics; done: boolean; kept?: SavedSpell } | null>(null);
  const lastKept = useRef<SavedSpell | null>(null);
  const bookList = useRef<SavedSpell[] | null>(null);
  const loadBook = async (fresh = false) => {
    if (!bookList.current || fresh) bookList.current = await getApi().spellBook().catch(() => bookList.current ?? []);
    return bookList.current;
  };
  useEffect(() => {
    if (story || !me) return;
    void loadBook();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id, story]);
  const showCompass = (phase: CompassPhase, awayIn?: number) => {
    const key = toolRef.current?.kind === 'compass' ? toolRef.current.key : Date.now();
    setTool({ kind: 'compass', phase, key });
    if (awayIn) later(awayIn, () => compassAway());
    else if (toolTimer.current) clearTimeout(toolTimer.current);
  };
  const compassAway = () => {
    setTool((t) => (t?.kind === 'compass' ? { ...t, leaving: true } : t));
    later(950, () => setTool((t) => (t?.kind === 'compass' ? null : t)));
  };
  const bookAway = () => {
    setTool((t) => (t?.kind === 'book' ? { ...t, mode: 'close' } : t));
    later(1250, () => setTool((t) => (t?.kind === 'book' ? null : t)));
  };
  /** the compass reads: the spell's talismans come out of it, and the usual 「このスペルで作る？」 */
  const compassRead = async (body: { fileId?: string; url?: string; image?: { mime: string; data: string } }, sayReading: boolean) => {
    showCompass('reading');
    if (sayReading) sayT(SPELL_TOOL_LINES.compassReading);
    setBusy(true);
    let r: CompassSpell | null = null;
    try {
      r = await getApi().compassSpell(body);
    } catch {
      r = null;
    }
    setBusy(false);
    if (!r) {
      compassAway();
      return sayT(SPELL_TOOL_LINES.compassFail);
    }
    const kind = r.kind as AtelierKind;
    if (!isOpen(kind, day, told)) {
      compassAway();
      return sayT(SPELL_TOOL_LINES.compassLocked, { d: daysUntil(kind, day, told) });
    }
    showCompass('done', 2300);
    const words = r.tags.filter((t) => t.group === 'theme').map((t) => t.ja).join('、') || r.tags.map((t) => t.ja).join('、');
    void propose(kind, words, undefined, {}, undefined, { tags: r.tags, added: [], removed: [] }, { lead: [SPELL_TOOL_LINES.compassRead], from: 'compass' });
  };
  /**
   * story plan WP1 (M-R442): the cards under a work that may be written into the book — the spell cast for it, until
   * it is written in (whole: the cards are fixed later, when the spell is called up)
   */
  const [bookable, setBookable] = useState<Record<string, NonNullable<typeof lastCast.current>>>({});
  const offerBook = (workId: string) => {
    const c = lastCast.current;
    if (c && !c.kept) setBookable((b) => ({ ...b, [workId]: c }));
  };
  const writeBook = async (workId: string) => {
    const c = bookable[workId];
    if (!c || busy) return;
    lastCast.current = c;
    await keepCast();
    if (lastCast.current?.kept) setBookable((b) => Object.fromEntries(Object.entries(b).filter(([k]) => k !== workId)));
  };
  /** 「しまっておいて」 / a yes to {bati}'s offer: the spell just cast goes into the book (it floats up and takes it in) */
  const keepCast = async (name?: string) => {
    const c = lastCast.current;
    if (!c) return sayT(SPELL_TOOL_LINES.bookNothing);
    if (c.kept && !name) return sayT(SPELL_TOOL_LINES.bookAlready, { spell: c.kept.name });
    setBusy(true);
    try {
      const r = await getApi().saveSpell({ kind: c.kind, tags: c.tags, ...(c.lyrics && c.kind === 'song' ? { lyrics: c.lyrics } : {}), ...(name ? { name } : {}) });
      lastCast.current = { ...c, kept: r };
      lastKept.current = r;
      if (r.already) return sayT(SPELL_TOOL_LINES.bookAlready, { spell: r.name });
      bookList.current = [r, ...(bookList.current ?? []).filter((x) => x.id !== r.id)];
      setTool({ kind: 'book', mode: 'save', page: 0, spells: (bookList.current ?? []).filter((x) => x.id !== r.id), saving: { kind: c.kind, tags: c.tags, name: r.name }, key: Date.now() });
      later(4600, () => setTool((t) => (t?.kind === 'book' && t.mode === 'save' ? null : t)));
      sayT(SPELL_TOOL_LINES.bookSaved, { spell: r.name });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'SPELL_BOOK_FULL') sayT(SPELL_TOOL_LINES.bookFull);
      else say('いまは、うまくしまえなかった……。もう一回言ってみて');
    } finally {
      setBusy(false);
    }
  };
  const openBook = async () => {
    setBusy(true);
    const spells = await loadBook(true);
    setBusy(false);
    setTool({ kind: 'book', mode: 'open', page: 0, spells, key: Date.now() });
    if (toolTimer.current) clearTimeout(toolTimer.current);
    sayT(spells.length ? SPELL_TOOL_LINES.bookOpen : SPELL_TOOL_LINES.bookEmpty);
    if (!spells.length) later(3600, bookAway);
  };
  const turnPage = (step: 1 | -1) =>
    setTool((t) => {
      if (t?.kind !== 'book' || t.mode !== 'open') return t;
      const spreads = Math.max(1, Math.ceil(t.spells.length / (BOOK_PER_PAGE * 2)));
      const page = Math.max(0, Math.min(spreads - 1, t.page + step));
      return page === t.page ? t : { ...t, page };
    });
  /** a kept spell brought back: it becomes the spell (its talismans come out of the book), then the usual question */
  const useKept = (sp: SavedSpell) => {
    // M-R389: a word spell (a question looked up, a kororin's words) is said again as it was
    if (isWordSpell(sp.kind)) {
      void getApi().usedSpell(sp.id).catch(() => undefined);
      send(wordSpellWords(sp));
      return;
    }
    const kind = sp.kind as AtelierKind;
    if (!isOpen(kind, day, told)) return sayT(SPELL_TOOL_LINES.bookLocked, { spell: sp.name, d: daysUntil(kind, day, told) });
    const wasOpen = toolRef.current?.kind === 'book';
    if (!wasOpen) setTool({ kind: 'book', mode: 'open', page: 0, spells: [sp], key: Date.now() });
    // the book stays open while the talismans come out of it, then it closes
    later(wasOpen ? 2000 : 2200, bookAway);
    void getApi().usedSpell(sp.id).catch(() => undefined);
    lastKept.current = sp;
    // R13: a song spell kept with its lyrics brings both parts back
    void propose(kind, sp.name, undefined, {}, undefined, { tags: sp.tags, added: [], removed: [] }, { lead: [SPELL_TOOL_LINES.bookUse, { spell: sp.name }], from: 'book', ...(sp.lyrics ? { lyrics: sp.lyrics } : {}) });
  };
  /** R12: a kind asked for, and a kept spell of that kind fits the words — {bati} asks (now and then) */
  const suggestFromBook = (kind: AtelierKind, content: string): boolean => {
    const sk = spellKindOf(kind);
    if (story || !sk || isBare(content) || !bookList.current?.length) return false;
    const m = toolMemory();
    const asks = m.asks + 1;
    const hit = bookMatch(sk, content, bookList.current);
    if (!hit || !shouldSuggestBook({ ...m, asks })) {
      saveToolMemory({ ...m, asks });
      return false;
    }
    saveToolMemory({ ...m, asks, suggestedAt: asks });
    sayT(SPELL_TOOL_LINES.bookSuggest, { spell: hit.name });
    setPending({ tool: 'base', spell: hit, forKind: kind, content });
    return true;
  };
  /** R12 (day 4, the story): the art just made — its spell goes into {bati}'s spell book (kept for real, not on the review page) */
  const introBook = (w: Work, prompt: string) => {
    const tags = lastCast.current?.tags ?? spellFrom('art', prompt || w.prompt || 'アート');
    setTool({ kind: 'book', mode: 'save', page: 0, spells: [], saving: { kind: 'art', tags, name: spellBookName('art', tags) }, key: Date.now() });
    later(4600, () => setTool((t) => (t?.kind === 'book' ? null : t)));
    line('book');
  };
  /** the words for the tools (true: done here) */
  const toolSend = (text: string, p: Pending): boolean => {
    const asked = p && 'tool' in p ? p.tool : null;
    const a = toolStep(text, {
      asked,
      plan: !!(p && 'plan' in p),
      bookOpen: toolRef.current?.kind === 'book' && toolRef.current.mode === 'open',
      cast: !!lastCast.current,
      castDone: !!lastCast.current?.done,
      kept: !!lastCast.current?.kept,
      spell: !!lastCast.current,
      mem: toolMemory(),
    });
    // the spell waiting for its yes stays (the book's words go before it); a new spell replaces it
    const keepPlan = () => p && 'plan' in p && setPending(p);
    if (!a) {
      if (asked === 'compass') compassAway();
      return false;
    }
    switch (a.do) {
      case 'compassLink':
        if (!isOpen('song', day, told)) {
          sayT(SPELL_TOOL_LINES.compassLocked, { d: daysUntil('song', day, told) });
          return true;
        }
        void compassRead({ url: a.url }, true);
        return true;
      case 'compassOpen':
        // a spell waiting is put away: what the compass reads next is the new spell
        setFloating(null);
        showCompass('open');
        sayT(SPELL_TOOL_LINES.compassOpen);
        setPending({ tool: 'compass' });
        return true;
      case 'bookOpen':
        keepPlan();
        void openBook();
        return true;
      case 'show': {
        // R13: 「プロンプト見せて」 — the spell waiting for its yes floats up again; else the one cast last comes back as the spell
        if (p && 'plan' in p) {
          keepPlan();
          const pa = p.plan;
          setFloating((f) => ({ id: uid(), kind: pa.plan.kind, look: spellLookFor(pa.plan.kind), tags: pa.plan.tags, removed: [], price: pa.price, have: f?.have ?? null }));
          sayT(SPELL_TOOL_LINES.spellShow);
          return true;
        }
        const c = lastCast.current;
        if (!c) {
          sayT(SPELL_TOOL_LINES.spellNone);
          return true;
        }
        void propose(c.kind as AtelierKind, '', undefined, {}, undefined, { tags: c.tags, added: [], removed: [] }, { lead: [SPELL_TOOL_LINES.spellShow] });
        return true;
      }
      case 'noSpell':
        sayT(SPELL_TOOL_LINES.spellNone);
        return true;
      case 'bookClose':
        bookAway();
        if (a.quiet) return false;
        keepPlan();
        sayT(SPELL_TOOL_LINES.bookClosed);
        return true;
      case 'page':
        keepPlan();
        turnPage(a.step);
        return true;
      case 'save':
        keepPlan();
        void keepCast();
        return true;
      case 'rename': {
        keepPlan();
        const k = lastKept.current;
        if (!k) {
          if (lastCast.current) void keepCast(a.name);
          else sayT(SPELL_TOOL_LINES.bookNoName);
          return true;
        }
        void getApi()
          .renameSpell(k.id, a.name)
          .then((r) => {
            lastKept.current = r;
            bookList.current = (bookList.current ?? []).map((x) => (x.id === r.id ? r : x));
            if (lastCast.current?.kept?.id === r.id) lastCast.current = { ...lastCast.current, kept: r };
            setTool((t) => (t?.kind === 'book' ? { ...t, spells: t.spells.map((x) => (x.id === r.id ? r : x)) } : t));
            sayT(SPELL_TOOL_LINES.bookRenamed, { spell: r.name });
          })
          .catch(() => sayT(SPELL_TOOL_LINES.bookNotFound));
        return true;
      }
      case 'discard': {
        keepPlan();
        const f = findSpell(a.query, bookList.current ?? []);
        if (!f.spell) {
          if (f.close.length) sayT(SPELL_TOOL_LINES.bookWhich, { list: f.close.map((x) => `『${x.name}』`).join('と') });
          else sayT(SPELL_TOOL_LINES.bookNotFound);
          return true;
        }
        sayT(SPELL_TOOL_LINES.bookDropAsk, { spell: f.spell.name });
        setPending({ tool: 'drop', spell: f.spell });
        return true;
      }
      case 'use': {
        const f = findSpell(a.query, bookList.current ?? []);
        // a plain 「〇〇使って」 (the book not open, no スペルブック) is the book's only when it names a kept spell well
        if (!a.named && !(f.spell && spellScore(a.query, f.spell) >= 0.9)) return false;
        if (!f.spell) {
          keepPlan();
          if (f.close.length) sayT(SPELL_TOOL_LINES.bookWhich, { list: f.close.map((x) => `『${x.name}』`).join('と') });
          else sayT(SPELL_TOOL_LINES.bookNotFound);
          return true;
        }
        useKept(f.spell);
        return true;
      }
      case 'offer': {
        const m = toolMemory();
        saveToolMemory({ ...m, offeredAt: m.works });
        sayT(SPELL_TOOL_LINES.bookAsk);
        setPending({ tool: 'save' });
        return true;
      }
      case 'yes':
        if (a.to === 'save') void keepCast();
        else if (a.to === 'drop' && p && 'tool' in p && p.spell) {
          const sp = p.spell;
          void getApi()
            .dropSpell(sp.id)
            .then(() => {
              bookList.current = (bookList.current ?? []).filter((x) => x.id !== sp.id);
              if (lastKept.current?.id === sp.id) lastKept.current = null;
              if (lastCast.current?.kept?.id === sp.id) lastCast.current = { ...lastCast.current, kept: undefined };
              setTool((t) => (t?.kind === 'book' ? { ...t, spells: t.spells.filter((x) => x.id !== sp.id) } : t));
              sayT(SPELL_TOOL_LINES.bookDropped, { spell: sp.name });
            })
            .catch(() => sayT(SPELL_TOOL_LINES.bookNotFound));
        } else if (a.to === 'base' && p && 'tool' in p && p.spell) useKept(p.spell);
        return true;
      case 'no':
        if (a.to === 'save') sayT(SPELL_TOOL_LINES.bookKeepNot);
        else if (a.to === 'drop') sayT(SPELL_TOOL_LINES.bookDropNot);
        else if (a.to === 'base' && p && 'tool' in p && p.forKind) {
          // a fresh spell for the words, as asked
          void run(p.forKind, p.content ?? '');
        }
        return true;
    }
  };
  // R12: an image pasted in the talk is handed to {bati} like a 📎 photo (kept in Bluena, read with the compass)
  useEffect(() => {
    if (story) return;
    const onPaste = (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/'));
      if (!f || !isOpen('art', day, told)) return;
      e.preventDefault();
      void (async () => {
        showCompass('reading');
        const file = await uploadClip(new File([f], f.name || 'image.png', { type: f.type }), () => undefined).catch(() => null);
        if (!file) {
          compassAway();
          return sayT(SPELL_TOOL_LINES.compassFail);
        }
        setMsgs((m) => [...m, { id: uid(), who: 'me', text: '', file }]);
        void compassRead({ fileId: file.id }, false);
      })();
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, story, told]);

  const roomTurn = (text: string, p: Pending): boolean => {
    const all = talks();
    const chipped = chipRoom(text, all);
    if (chipped) {
      onRoom?.(chipped);
      return true;
    }
    if (talk.room || p) return false;
    const back = continueAsk(text, all);
    if (!back) return false;
    const name = roomName(back.room.room!);
    setMsgs((m) => [...m, { id: uid(), who: 'bati', text: tline(ROOM_LINES.offer(name)), chips: [roomChip(name)] }]);
    return true;
  };
  const send = (said: string) => {
    setMsgs((m) => [...m, { id: uid(), who: 'me', text: said }]);
    // client 2026-12-09 (Bati QA, route.ts): read without a call in front (「ねえバティ、」) or a trailing 〜
    const text = plainSaid(said);
    // client 2026-12-08: 「もっとふざけて」「しっとりにして」 — the ダチ talks' ギャグ / 演出 dials, changed by {bati}; never
    // while a spell waits or a work is on the table unless the words name the dials (「派手にして」 is that spell's then)
    const making = !!(pending && ('plan' in pending || 'kind' in pending || 'craft' in pending || 'tweak' in pending)) || !!lastWork();
    const fx = story ? null : fxGate(text, readFxSettings(null), making);
    if (fx) {
      fxApplyEverywhere(fx);
      sayT(fxChangedLine(fx));
      return;
    }
    const p = pending;
    setPending(null);
    // R17: a member's words go by the server first (only it knows the secret spell's passphrase); anyone else, or any
    // other words, go on as always — a short wait at most, never a sign of it
    if (!story && isActiveMember(me) && text.trim().length >= 2) {
      void Promise.race([getApi().incant({ said: text.slice(0, 400) }), new Promise<IncantView>((r) => setTimeout(() => r({ premium: false }), 2500))])
        .catch((): IncantView => ({ premium: false }))
        .then((r) => (r.premium ? premiumSpell(r, p) : sendOn(text, p)));
      return;
    }
    sendOn(text, p);
  };
  /**
   * R17 (client 2026-11-25): the passphrase heard — {bati} is a little surprised, and the song's spell is laid out again in
   * gold (the talismans glow gold; the mana is the secret spell's). The words after the passphrase are the request; none:
   * the song spell waiting (its talismans and lyrics kept), else the last song asked for.
   */
  const premiumSpell = (r: Extract<IncantView, { premium: true }>, p: Pending) => {
    sayT(PREMIUM_LINES.known);
    const premium = { grant: r.grant, price: r.price };
    const waiting = p && 'plan' in p && p.plan.plan.kind === 'song' ? p.plan : null;
    if (waiting && !r.request) return void propose('song', '', waiting.prev, waiting.opts, waiting, { tags: waiting.plan.tags, added: [], removed: [] }, { lead: [PREMIUM_LINES.plan], premium });
    const last = lastWork();
    const prev = last?.kind === 'song' && last.status === 'ready' && !r.request ? last : undefined;
    void propose('song', r.request || (prev ? '' : 'おまかせ'), prev, {}, undefined, undefined, { lead: [PREMIUM_LINES.plan], premium, ...(prev?.lyrics ? { lyrics: prev.lyrics } : {}) });
  };
  const sendOn = (text: string, p: Pending) => {
    // R16: the answer to 「どれかな？」 (which of the works found to open)
    if (!story && openChoices.current && openChosen(text)) return;
    // client 2026-12-09 (rooms.ts): a room's chip opens it; in the lobby 「さっきの歌の続き」 offers that work's room
    if (!story && onRoom && roomTurn(text, p)) return;
    // R18: ふくろの魔法 — the size / the yes while it waits; 「ふくろの魔法をやめて」; 「ふくろの魔法」「袋をふやして」
    if (!story && p && 'storage' in p && storageAnswer(text, p.storage)) return;
    if (!story && isStorageCancel(text)) return void storageCancel();
    if (!story && isStorageAsk(text)) return void storageExplain(text);
    // client 2026-12-09: 「設定」「データをうけとる」「アカウントを消して」 → the settings page (your data, the account)
    if (!story && isSettingsAsk(text)) {
      say('設定を開くね。');
      window.setTimeout(() => window.location.assign('/settings'), 700);
      return;
    }
    // client 2026-11-27: the member's own voice settings for ダチ voice messages (「声の設定」「声を低くして」 …)
    if (!story && voiceTuneSend(text, !!(p && 'voiceTune' in p), !!(p && ('tweak' in p || 'plan' in p)))) return;
    // R12: {bati}'s compass and spell book (a link, their names, the answers to its questions, the offer)
    if (!story && toolSend(text, p)) return;
    // R13 fix: a spell still coming out (its lyrics being written) can be called off too
    const fl = floatingRef.current;
    if (!story && fl && !fl.casting && !fl.leaving && !(p && 'plan' in p)) {
      const turn = spellPendingTurn(text, fl.kind as AtelierKind);
      if (turn) return dropSpell(fl.kind as AtelierKind, null, turn);
    }
    // R18: 「君の声にする魔法は、◯マナだよ。唱える？」 — yes casts it, no drops it, other words go on as any other
    if (!story && p && 'voiceSpell' in p) {
      const a = voiceSpellAnswer(text, isYes);
      if (a === 'yes') return void castVoice(p.voiceSpell);
      if (a === 'no') {
        setPending({ tweak: p.voiceSpell.card });
        return sayT(VOICE_SPELL_LINES.cancel);
      }
      return sendOn(text, { tweak: p.voiceSpell.card });
    }
    // R11: the plan waiting for a yes — a yes starts it, any other words change it
    if (p && 'plan' in p) {
      // R13 fix: 「やめて」「曲を作るのをやめて画像を作りたい」 — the spell goes (before any reading as a change of it)
      const turn = story ? null : spellPendingTurn(text, p.plan.plan.kind);
      if (turn) return dropSpell(p.plan.plan.kind, p.plan.id, turn);
      // R14: 「歌詞も、〇〇っぽく書きなおす？」 — yes writes them again, no keeps them (then the usual question)
      if (p.plan.restyle) {
        const a = restyleAnswer(text);
        if (a === 'yes') return void restyleLyrics(p.plan);
        if (a === 'no') {
          setPending({ plan: { ...p.plan, restyle: undefined } });
          sayT(SONG_LINES.lyricsKept);
          return sayT(MOON_LINES.confirm);
        }
      }
      // client 2026-12-09: the answer read as yes / change / no / unclear (plan.ts spellReply) — never an endless
      // 「このスペルで作る？」: an unclear answer is asked about once, and the next one that is no change casts
      const said = detect(text, false, markNames());
      // client 2026-12-09: 「ネットから画像を…」「画像を見たい」 while a spell waits: pictures from the web, the spell goes quietly
      if (said.kind === 'make' && said.what === 'image' && !isBare(said.content)) {
        markPlan(p.plan.id, 'changed');
        setFloating((f) => (f ? { ...f, removed: [], leaving: true } : f));
        setTimeout(() => setFloating((f) => (f?.leaving ? null : f)), 1200);
        return void showPicture(said.content);
      }
      const reply = spellReply(text, p.plan.plan.tags.map((t) => t.ja));
      // R12: 「魔法で作って欲しい」「画像を作りたい」 (making this, nothing to change) are a yes too
      const bareYes = (said.kind === 'makeAny' || (said.kind === 'make' && said.what === p.plan.plan.kind)) && isBare(said.content);
      const yes = reply === 'yes' || (reply !== 'edit' && reply !== 'cancel' && reply !== 'hold' && (bareYes || p.plan.asked));
      // R14: a yes while the lyrics are still being written: cast as soon as they come
      if (yes && p.plan.writing) {
        yesWaiting.current = p.plan.id;
        return setPending(p);
      }
      if (yes) return void drawCircle(p.plan);
      if (reply === 'cancel') return dropSpell(p.plan.plan.kind, p.plan.id, { cancel: true });
      // client 2026-12-09 (Bati QA): 「ちょっと待って」 — the spell waits (never cast by the one-question rule)
      if (reply === 'hold') {
        setPending(p);
        return sayT(MOON_LINES.confirmHold);
      }
      if (reply === 'unclear') {
        setPending({ plan: { ...p.plan, asked: true } });
        return sayT(MOON_LINES.confirmOnce);
      }
      return void propose(p.plan.plan.kind, text, p.plan.prev, p.plan.opts, p.plan);
    }
    if (p && 'radioName' in p) {
      const h = held.current.get(p.radioName);
      const w = msgs.find((m): m is Extract<Msg, { who: 'work' }> => m.who === 'work' && m.work.id === p.radioName)?.work;
      if (h && w) return void recorded({ ...w, title: text.slice(0, 40) }, h.blob, h.seconds);
    }
    // R17: the answer to the first game's offer — a template by its words; none named → asked once more
    if (p && 'gameTrial' in p) {
      const it = detect(text, false, markNames());
      if (!(it.kind === 'make' && it.what !== 'game' && it.what !== 'lookup') && it.kind !== 'find') {
        const t = matchGameTemplate(text);
        if (!t) {
          setPending(p);
          return sayT(CRAFT_LINES.gameTrialAgain);
        }
        trialTemplate.current = t;
        const said = [p.gameTrial.said, text].filter(Boolean).join('。');
        return void craftAsk({ ...craftBegin('game', said, false), template: t });
      }
    }
    // client 2026-11-25: an answer to {bati}'s question for a book / a game (unless another kind is asked for)
    if (p && 'craft' in p) {
      const it = detect(text, false, markNames());
      if (!(it.kind === 'make' && it.what !== p.craft.kind && it.what !== 'lookup') && it.kind !== 'find') return void craftAsk(craftAnswer(p.craft, text));
    }
    // story 2026-11-25 (グッズ): the answer to {bati}'s kind / art question (unless another kind is asked for)
    if (p && 'goods' in p) {
      const it = detect(text, false, markNames());
      if (!(it.kind === 'make' && it.what !== 'goods' && it.what !== 'lookup' && it.what !== 'art' && it.what !== 'image') && it.kind !== 'find') return void goodsAnswer(p.goods, text);
    }
    // story 2026-11-25: the game's case (an art, 「描いて」, 「いらない」); other words are the game's change as before
    if (p && 'cover' in p && !story) {
      if (coverAnswer(p.cover, text)) return;
      if (craftAfter(p.cover.game, text)) return;
    }
    // R16: 「ブルーナの〇〇流して」 said plainly as one of your works goes before a change of the work on the table
    if (!story && detectOpen(text)?.strong && openAsk(text)) return;
    if (p && 'after' in p && !story && craftAfter(p.after, text)) return;
    // story 2026-11-25: words about the last picture's title (「タイトルは〇〇にして」「ほかのタイトルにして」)
    if (!story && artTitleSend(text)) return;
    // R13: words about a finished song — a free change, one back, or (the studio's work) the spell
    if (!story && tweakSend(text, p && 'tweak' in p ? p.tweak : null)) return;
    // in a story step every message makes the day's kind again (a new card), unless it is a change of the last one
    if (story?.mode === 'make' && first && !p) {
      const last = lastWork();
      const it = detect(text, !!last);
      if (it.kind === 'refine' && last && last.kind !== 'voice' && last.kind !== 'radio') return void run(last.kind, it.content, last);
      return void run(first, text);
    }
    // M-R263: 「土星のレコード、ピンクにして」 — {bati} changes it (no buttons on the planets)
    if (!story && changeAsk(text)) return;
    // R16: 「ブルーナの〇〇流して」 — one of your works opened in Bluena's viewer
    if (!story && openAsk(text)) return;
    if (p && 'voiceAgain' in p) return void run('voice', text);
    if (p && 'use' in p) return void run(p.use, text, undefined, { materials: p.materials });
    // R12: the answer to {bati}'s question — unless it asks for another kind, or to make it (「魔法で作って欲しい」
    // after 「なんの絵を見る？」 is the picture asked for before, made — not searched)
    const again = p && 'kind' in p ? detect(text, false, markNames()) : null;
    const other = (again?.kind === 'make' && p && 'kind' in p && again.what !== p.kind && again.what !== 'lookup') || (again?.kind === 'makeAny' && p && 'kind' in p && p.kind === 'lookup');
    if (p && 'kind' in p && !other) {
      // client 2026-12-09 (Bati QA): 「やっぱやめる」 after 「どんな絵にする？」 was made into a picture of those words
      if (spellReply(text) === 'cancel') return sayT(MOON_LINES.askDropped);
      if (again?.kind === 'makeAny') return makeFrom(p.kind === 'image' ? 'art' : p.kind, text);
      if (again?.kind === 'make' && again.what === p.kind) return ask(p.kind, again.content);
      if (p.kind === 'lookup') return void converse(text);
      if (p.kind === 'image') return void showPicture(text);
      return void run(p.kind, text);
    }
    const last = lastWork();
    const it = detect(text, !!last, markNames());
    // R12: 「魔法で作って欲しい」 — the making request of the turns before (「空飛ぶクジラの画像…」); none → which kind
    if (it.kind === 'makeAny') {
      const r = recentRequest(msgsRef.current);
      if (r) return ask(r.what, r.content);
      if (!story) return void converse(text);
    }
    if (it.kind === 'find') return void showFound(it);
    // client 2026-11-24: a lookup is answered right in the talk (short, plain words; a picture as a picture bubble)
    if (it.kind === 'make' && it.what === 'lookup') return void converse(text);
    if (it.kind === 'make' && it.what === 'image' && !isBare(it.content)) return void showPicture(it.content);
    if (it.kind === 'make') return ask(it.what, it.content);
    // M-R253 §1: 「新しく作って」 — a new card of the same kind (a change is made inside the card)
    if (last && /新しく|あたらしく|別の|べつの/.test(text)) {
      const c = contentOf(text).replace(/新しく|あたらしく|別の|べつの|を?作って|のを?/g, '').trim();
      if (isBare(c)) {
        setPending({ kind: last.kind });
        return say(ASK[last.kind]);
      }
      return void run(last.kind, c);
    }
    if (it.kind === 'refine' && last) {
      if (last.kind === 'voice') {
        setPending({ voiceAgain: true });
        return say('もう一回、つぶやきを言ってみて');
      }
      if (last.kind === 'radio') return say('カードの〔やり直し〕で、録り直せるよ');
      if (last.kind === 'video' && !story && videoAfter(last, text)) return;
      return void run(last.kind, it.content, last);
    }
    if (it.kind === 'ask') return say('どれにする？', it.options.map((k) => KIND_WORD[k]));
    // client 2026-11-24: no 「なにをする？」 and no menu — anything else is talk, answered by {bati} itself
    return void converse(text);
  };

  // client 2026-12-09 (rooms.ts): a room just opened takes the request it was opened with (once), and explains rooms the
  // first time; the lobby says 「〇〇ができたよ」 for rooms finished while they were not open (once each)
  const roomStart = useRef(false);
  useEffect(() => {
    if (roomStart.current || story) return;
    roomStart.current = true;
    if (talk.room) {
      const c = talk.carry;
      let first = false;
      try {
        first = !localStorage.getItem(ROOM_TAUGHT_KEY);
        localStorage.setItem(ROOM_TAUGHT_KEY, '1');
      } catch {
        /* no memory: no explanation */
      }
      if (first) sayT(ROOM_LINES.first);
      // client 2026-12-09 (talkSync.ts): a room this device has lost the talk of (a new device, the talk older than 88
      // days): 「前の話のまとめ」 from its bookmark, which also goes to {bati} as the talk so far
      if (!c && !msgsRef.current.length && (talk.room.summary || talk.room.spell?.length)) {
        const recap = talk.room.summary || `${roomName(talk.room)}。スペル：${talk.room.spell!.join('・')}。`;
        setMsgs((m) => [...m, { id: uid(), who: 'bati', text: `${ROOM_LINES.recap}：${recap}` }]);
        setTimeout(() => sayT(ROOM_LINES.recapGo), 500);
      }
      if (c) {
        talk.carry = undefined;
        if (c.mats?.length) setMats(c.mats);
        setTimeout(() => ask(c.kind, c.content), first ? 900 : 300);
      }
      return;
    }
    const tell = roomsToTell(talks()).slice(0, 2);
    if (!tell.length) return;
    const now = new Date().toISOString();
    for (const t of tell) {
      const name = roomName(t.room!);
      setMsgs((m) => [...m, { id: uid(), who: 'bati', text: tline(ROOM_LINES.done(name)), chips: [roomChip(name)] }]);
      patchRoom(t.id, { toldAt: now });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const chip = (label: string, from?: string) => {
    // R18: 「声の登録」 — the voice registration (the member's own recording)
    if (label === VOICE_REGISTER) return void (window.location.href = '/voice');
    // client 2026-12-09: 「〇〇」の部屋へ
    const roomTo = !story && onRoom ? chipRoom(label, talks()) : null;
    if (roomTo) return void onRoom?.(roomTo);
    const k = (Object.keys(KIND_WORD) as AtelierKind[]).find((x) => KIND_WORD[x] === label);
    setMsgs((m) => [...m, { id: uid(), who: 'me', text: label }]);
    // R16: which of the works found to open
    if (!story && openChoices.current && openChosen(label)) return;
    if (!story && changeAsk(label, true)) return;
    // M-R253 §3: {bati}'s proposal of the material
    if (label === USE && proposal.current) {
      const pr = proposal.current;
      proposal.current = null;
      return void run(pr.kind, PROPOSAL_ASK[pr.kind] ?? '', undefined, { materials: pr.materials });
    }
    if (label === NEW_TODAY && proposal.current) {
      // ① 「了解！　まっさらから、いこう。」 and the day's own way to make
      const k2 = proposal.current.kind;
      proposal.current = null;
      return sayT(MOON_LINES.fresh, {}, [KIND_WORD[k2]]);
    }
    // ⑦ a material asked into a kind not open yet
    if (k && mats.length && mats.some((x) => usesOf(x.kind).includes(k)) && !isOpen(k, day, told) && !story) return sayT(MOON_LINES.dragLocked, { d: daysUntil(k, day, told) });
    if (k && mats.length && mats.some((x) => usesOf(x.kind).includes(k))) {
      setPending({ use: k, materials: mats });
      return say(ASK[k]);
    }
    if (k) ask(k, '');
  };

  // M-R253 §3 (the morning's offer of earlier works as material) — client 2026-11-24 (iPad, R7): {bati} never steers
  // toward making, so it no longer offers on its own; works dragged in from Bluena are still material
  const proposal = useRef<{ kind: AtelierKind; materials: Work[] } | null>(null);
  useEffect(() => {
    if (OFFER_ON_MORNING === false || story || !me || !day) return;
    const key = `${PROPOSED_KEY}.${day}`;
    try {
      if (localStorage.getItem(key)) return;
    } catch {
      return;
    }
    let live = true;
    void findAll({})
      .then((all) => {
        const pr = proposalFor(day, all.map((x) => ({ work: x.work, createdAt: x.createdAt })));
        if (!live || !pr || !isOpen(pr.kind, day, told)) return;
        proposal.current = { kind: pr.kind, materials: pr.materials };
        try {
          localStorage.setItem(key, '1');
        } catch {
          /* said again next time */
        }
        sayT(pr.line, pr.vars, [USE, NEW_TODAY], pr.fix);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id, day, told]);

  // M-R253 §6 ⑤: back to a finished slow card (from the toast / the push)
  const welcomed = useRef(false);
  useEffect(() => {
    if (!welcome || welcomed.current || story) return;
    welcomed.current = true;
    sayT(nextLine('welcome', MOON_LINES.welcome));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [welcome]);

  // R16: 〔バティといじる〕 in Bluena's viewer — the work comes onto the table as the one being changed: its card at the
  // end of the talk, {bati} asks 「どういじる？」, and the words after it change it as they would right after it was made
  // (a song's free changes, a video re-rendered, a picture redone or a new spell, a book's next chapter, a game's tweak)
  const takeToEdit = (w: Work) => {
    const card: Work = { ...w, status: 'ready', saved: true, job: undefined };
    putLast(card);
    setPending(card.kind === 'song' ? { tweak: card } : { after: card });
    sayT(BLUENA_LINES.editAsk, { title: (card.title || card.prompt || KIND_WORD[card.kind]).replace(/（MV）$/, '').slice(0, 24) });
  };
  const editRef = useRef(takeToEdit);
  editRef.current = takeToEdit;
  useEffect(() => {
    if (story) return;
    const go = () => {
      const w = takeEdit();
      if (w) editRef.current(w);
    };
    go();
    window.addEventListener(EDIT_EVENT, go);
    return () => window.removeEventListener(EDIT_EVENT, go);
  }, [story]);

  // R16: 「ブルーナの〇〇流して」「この前の〇〇の絵見せて」「〇〇の本読みたい」 — {bati} opens the nearest of your works in
  // Bluena's viewer (a song plays, a book / a game opens); two about as near: which one (their titles as chips)
  const openChoices = useRef<{ list: Found[]; a: OpenAsk } | null>(null);
  const titleOf = (x: Found) => (x.title || x.work.title || x.work.prompt || KIND_WORD[x.work.kind]).slice(0, 30);
  const openFound = (x: Found, a: OpenAsk) => {
    const title = titleOf(x);
    const play = x.work.kind === 'song' || x.work.kind === 'radio' || x.work.kind === 'voice';
    sayT(play ? BLUENA_LINES.openPlay : BLUENA_LINES.openShow, { title });
    openInBluena({ item: { key: `${x.kind}:${x.id}`, work: x.work, title, createdAt: x.createdAt, mark: { kind: x.kind, id: x.id } }, autoplay: play, autoOpen: a.verb === 'read' || a.verb === 'game' });
  };
  /** true: the words were taken (an open ask); a loose one with nothing near goes on as talk */
  const openAsk = (text: string): boolean => {
    const a = detectOpen(text);
    if (!a) return false;
    void (async () => {
      setBusy(true);
      const all = await findAll({}).catch(() => [] as Found[]);
      setBusy(false);
      const pick = pickOpen(all, a);
      if ('hit' in pick) return openFound(pick.hit, a);
      if ('choose' in pick) {
        openChoices.current = { list: pick.choose, a };
        return sayT(BLUENA_LINES.openWhich, {}, pick.choose.map(titleOf));
      }
      if (a.strong) return sayT(BLUENA_LINES.openNone);
      void converse(text);
    })();
    return true;
  };
  /** the answer to 「どれかな？」 (a chip, or words) */
  const openChosen = (said: string): boolean => {
    const c = openChoices.current;
    openChoices.current = null;
    if (!c) return false;
    const x = choiceOf(c.list, said);
    if (!x) return false;
    openFound(x, c.a);
    return true;
  };

  // M-R253 §3: a work dragged in from Bluena is material
  useEffect(() => {
    const got = (e: Event) => {
      const w = (e as CustomEvent<Work>).detail;
      if (!w) return;
      const all = [...matsRef.current.filter((x) => x.id !== w.id), w].slice(-3);
      setMats(all);
      // M-R253 §6 ⑦: two or more works / the one kind it can be made into today / a kind not open yet / as a rule
      const name = (x: Work) => (x.title || x.text || KIND_WORD[x.kind]).slice(0, 16);
      const d = dragLine(all, day, name, (k) => KIND_WORD[k], !!story, told);
      if (d.only) setPending({ use: d.only, materials: all });
      sayT(d.line, d.vars, d.kinds.map((k) => KIND_WORD[k]));
    };
    window.addEventListener('obolo:material', got);
    return () => window.removeEventListener('obolo:material', got);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, told]);

  // Bluena's 📎: files from the device handed to {bati} — shown on your side; a picture is looked at, the rest answered
  useClipSend('bati', (files) => {
    setMsgs((m) => [...m, ...files.map((file) => ({ id: uid(), who: 'me' as const, text: '', file }))]);
    // R12: a photo handed to {bati} — it brings out its compass and reads the photo's spell
    const photo = files.find((f) => f.kind === 'photo');
    if (photo && !story && isOpen('art', day, told)) {
      setPending(null);
      void compassRead({ fileId: photo.id }, false);
      if (files.length > 1) say(`${files.length}こ、うけとったよ。ブルーナにも、しまってあるからね`);
      return;
    }
    void (async () => {
      const first = files.find((f) => f.kind === 'photo') ?? files[0];
      const r = await getApi()
        .lookClip(first.id)
        .catch(() => null);
      if (r?.line) say(r.line);
      if (files.length > 1) say(`${files.length}こ、うけとったよ。ブルーナにも、しまってあるからね`);
    })();
  });

  // M-R253 §5: works back home from their planets — {bati} tells who reacted (under 15: only the dachi; the server)
  useEffect(() => {
    if (story || !me) return;
    let live = true;
    void getApi()
      .homecomings()
      .then((hs) => {
        if (!live || !hs.length) return;
        for (const h of hs) for (const l of homecomingSay(h)) sayT(l.text, l.vars);
        void getApi().homecomingsTold(hs.map((h) => h.key)).catch(() => undefined);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id]);

  /** §2: the part pointed at on a card, then the words */
  const askAt = (w: Work, text: string, target: RefineTarget) => {
    setMsgs((m) => [...m, { id: uid(), who: 'me', text }]);
    if (w.kind === 'voice' && target.kind === 'span') {
      // the words chosen are said anew: 「」 words replace them
      const now = w.text ?? '';
      const put2 = contentOf(text) || text;
      return void run('voice', `${now.slice(0, target.start)}${put2}${now.slice(target.end)}`.slice(0, 140));
    }
    if (w.kind === 'radio') return say('カードの〔やり直し〕で、録り直せるよ');
    void run(w.kind, text, w, { target });
  };
  const faceIt = (w: Work, i: number) => {
    const f = faceTo(w, i);
    put(f);
    keepFace(f);
  };
  const dropIt = async (w: Work, i: number) => put(await dropTry(w, i));
  const openMaterial = (m: WorkMaterial) => setPeek(msgsRef.current.flatMap((x) => (x.who === 'work' && (x.work.id === m.id || x.work.atelierId === m.id) ? [x.work] : []))[0] ?? fromMaterial(m));

  const recorded = async (w: Work, blob: Blob, seconds: number, voice?: 'colorin' | 'readname') => {
    setBusy(true);
    try {
      const kept = await keepShow(w, blob, seconds);
      const out = voice ? { ...kept, ref: { ...kept.ref, radioVoice: voice } } : kept;
      held.current.delete(w.id);
      // M-R497: 〈スペル〉——ここに、こえを。 after the 錬成陣 of 録音停止 (the four-button radio)
      if (story?.radio4 && w.kind === 'radio') line('spell', w.title ?? '');
      put(out);
      if (!(story && line('saved'))) say('ブルーナにしまったよ。聴いてみて。〔やり直し〕で、何度でも録り直せるよ');
    } catch (e) {
      put(w);
      if (e instanceof ApiError && e.code === 'MODERATION') {
        // the take is kept: only the name has to change
        held.current.set(w.id, { blob, seconds });
        setPending({ radioName: w.id });
        say('その番組の名前は使えないみたい。別の名前を教えて');
      } else say(failLine(e));
    } finally {
      setBusy(false);
    }
  };

  const again = async (w: Work) => {
    // M-R497 / M-R498: no remakes on the first trip
    // (a making that failed was never made: it may be tried again)
    if (oneShot && w.status !== 'failed') return void say(ONE_SHOT_LINE);
    if (story) line('again');
    if (w.kind === 'radio') {
      if (w.ref?.showId) await getApi().removeRadioShow(w.ref.showId).catch(() => undefined);
      return put({ ...w, status: 'record', audio: undefined, ref: {}, saved: false, flown: false });
    }
    void run(w.kind, w.prompt, w);
  };

  const flyIt = async (w: Work, scope: WorkScope = 'planet') => {
    setBusy(true);
    try {
      await fly(w, ctx, scope);
      put({ ...w, flown: true });
      // in a story the next lines say it; standalone {bati} says where it went
      if (story?.onFly) setTimeout(() => story.onFly!(PLANET_OF[w.kind] ?? '', scope), 900);
      else {
        // M-R258 §3: a short launch (the work flies up), then {bati}'s line for that planet's home
        const home = HOME_OF_WORK[w.kind];
        setLaunch(w.kind);
        setTimeout(() => {
          setLaunch(null);
          if (home) sayT(PLANET_HOMES[home].flown);
          else say(`${PLANET_WORD[w.kind] ?? '星'}へ飛んでいった。ロケットで行けば、見られるよ`);
        }, 1300);
      }
    } catch (e) {
      say(failLine(e));
    } finally {
      setBusy(false);
    }
  };

  const wearIt = async (w: Work) => {
    setBusy(true);
    try {
      const m = await wear(w);
      if (m) setMe(m);
      put({ ...w, worn: true });
    } catch (e) {
      say(failLine(e));
    } finally {
      setBusy(false);
    }
  };

  // coming with a kind (a Bluena folder's 〔月で作る〕, Saturn's 〔つぶやく〕): ask for it once
  const started = useRef(false);
  useEffect(() => {
    // a story step asks at once (the review page plays it with no account)
    if (started.current || !first || (!me && !story)) return;
    started.current = true;
    // M-R497 (D07V-S003): the four-button radio asks nothing — its card (and the four buttons) comes at once
    if (story?.radio4 && first === 'radio') return void run('radio', '');
    ask(first, '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [first, me]);

  // OBOLON's lesson, once for each thing that opened (laid over the talk)
  const [lesson, setLesson] = useState<Lesson | null>(null);
  useEffect(() => {
    if (!me) return;
    // from a story step the morning scene has taught: no sheet here, and the standalone atelier will not teach it again
    if (story) {
      const l = first ? LESSON_OF[first] : undefined;
      if (l && me.story?.[`sys.atelier_${l}`] !== '1') taught(l);
      return;
    }
    let local: string[] = [];
    try {
      local = JSON.parse(localStorage.getItem(TAUGHT_KEY) ?? '[]') as string[];
    } catch {
      /* no memory on this device */
    }
    // M-R366: the basics are Bluena's (handed over on day 4's morning now): not before it is in hand
    const bluena = me.journeyDay >= 6 || me.story?.['d5.f_bluena'] === 'true' || me.story?.['d3.f_d04_bluena'] === 'true';
    const next = openLessons(day, told).find((l) => (l !== 'basics' || bluena) && !local.includes(l) && me.story?.[`sys.atelier_${l}`] !== '1');
    setLesson(next ?? null);
  }, [me, day, told]);
  function taught(l: Lesson) {
    try {
      const local = JSON.parse(localStorage.getItem(TAUGHT_KEY) ?? '[]') as string[];
      localStorage.setItem(TAUGHT_KEY, JSON.stringify([...new Set([...local, l])]));
    } catch {
      /* ignore */
    }
    void getApi()
      .saveSysStory({ [`atelier_${l}`]: '1' })
      .then(setMe)
      .catch(() => setLesson(null));
  }

  // client 2026-11-24: {bati} speaks its replies aloud (batiSpeak.ts): each new {bati} line once, the newest one when several
  // come together; not in a story step (its script lines are the story's); quiet when muted / not unlocked / no voice.
  // R9 (client): the bubble and the voice start together — a new line is held back (… thinking) while its voice is
  // fetched and decoded, at most VOICE_WAIT_MS (2.5 s); then the bubble shows as the voice starts. Not ready by then:
  // the bubble shows, and the voice plays when it comes.
  const [speaking, setSpeaking] = useState<{ who: string; level: () => number } | null>(null);
  const known = useRef<Set<string> | null>(null);
  // what was in the talk when it opened shows at once and is not read again (the greeting of a fresh talk is)
  if (known.current === null) known.current = new Set(msgs.filter((m) => story || m.who !== 'bati' || msgs.some((x) => x.who === 'me')).map((m) => m.id));
  const voiceHeld = useRef(new Set<string>());
  /** R14: how long each line's voice is (its words come out at that pace) */
  const voiceMs = useRef(new Map<string, number>());
  const talkStateRef = useRef(talkState);
  talkStateRef.current = talkState;
  const [, rerender] = useState(0);
  const [toPlay, setToPlay] = useState<{ url: string; g: number } | null>(null);
  const speakGen = useRef(0);
  const speakClip = useRef<{ stop: (fadeMs?: number) => void } | null>(null);
  // the quick lines of this {bati}'s voice, fetched and decoded ahead (so the first reply's quick line is instant)
  const quickReady = useRef(false);
  useEffect(() => {
    if (story) return;
    void preloadQuick(me?.bati?.egg).then(() => quickManifest().then((m) => (quickReady.current = !!m?.voices[quickVoiceKey(me?.bati?.egg)])));
  }, [story, me?.bati?.egg]);
  /** a {bati} line not shown yet: new (not looked at yet) or waiting for its voice */
  const hidden = (m: Msg) => !story && m.who === 'bati' && (!known.current!.has(m.id) || voiceHeld.current.has(m.id));
  useEffect(() => {
    if (story) return;
    const fresh = msgs.filter((m) => !known.current!.has(m.id));
    if (!fresh.length) return;
    for (const m of fresh) known.current!.add(m.id);
    const said = fresh.filter((m): m is Extract<Msg, { who: 'bati' }> => m.who === 'bati' && !!m.text);
    const last = said.at(-1);
    const words = last ? speakable(last.text) : '';
    // R14: the member's turn (the mic on / typing): {bati}'s new lines are words only, no voice over theirs
    if (!last || !words || talkMuted() || talkStateRef.current.listening) return void rerender((n) => n + 1);
    const g = ++speakGen.current;
    // client 2026-12-07: a quick line in {bati}'s own voice at once (lib/voice/batiQuick.ts), the reply's voice right
    // after it — the bubble shows now (not held for the voice); the reply's voice is made in two parts (the first
    // sentence alone, heard sooner). Without the quick lines (not made yet / not decoded), the hold below as before.
    if (quickReady.current && canPlay()) {
      logVoice('quick', last.id, 0);
      rerender((n) => n + 1);
      const said = [...msgs].reverse().find((m) => m.who === 'me' && 'text' in m && !!m.text);
      void speakChain({
        egg: me?.bati?.egg,
        reply: last.text,
        said: said && 'text' in said ? said.text : undefined,
        parts: voiceParts(words).map((w) => batiVoiceUrl(w)),
        alive: () => g === speakGen.current && !talkMuted() && !talkStateRef.current.listening,
        onClip: (clip) => {
          speakClip.current = clip;
          setSpeaking({ who: 'bati', level: clip.level });
        },
      }).then(({ firstSoundMs }) => {
        logVoice('first sound', last.id, firstSoundMs ?? -1);
        if (g === speakGen.current) setSpeaking(null);
      });
      return;
    }
    voiceHeld.current.add(last.id);
    rerender((n) => n + 1);
    const t0 = performance.now();
    void (async () => {
      const urlP = batiVoiceUrl(words);
      const url = await Promise.race([urlP, new Promise<null>((r) => setTimeout(() => r(null), VOICE_WAIT_MS))]);
      const ready = url ? await readyClip(url, Math.max(0, VOICE_WAIT_MS - (performance.now() - t0))) : false;
      if (g !== speakGen.current) return;
      voiceHeld.current.delete(last.id);
      if (ready && url && canPlay()) {
        // R14: the words come out at the voice's pace (a faster {bati} reveals faster), when the voice reads the line whole
        const buf = await loadClip(url);
        if (g !== speakGen.current) return;
        if (buf && words.length >= [...talkPlain(last.text).replace(/\s+/g, ' ').trim()].length - 1) voiceMs.current.set(last.id, buf.duration * 1000);
        // the bubble and the voice in the same frame (the clip starts in the effect after the talk has shown the line)
        logVoice('together', last.id, performance.now() - t0);
        setToPlay({ url, g });
        return;
      }
      logVoice('words first', last.id, performance.now() - t0);
      rerender((n) => n + 1);
      // the voice was late: it plays when it comes
      const late = url ?? (await urlP);
      if (late && g === speakGen.current && !talkMuted()) setToPlay({ url: late, g });
    })();
  }, [msgs, story]);
  useEffect(() => {
    if (!toPlay || toPlay.g !== speakGen.current || talkMuted() || talkStateRef.current.listening) return;
    const { url, g } = toPlay;
    void (async () => {
      const clip = await playClip(url);
      if (!clip || g !== speakGen.current) return void clip?.stop();
      speakClip.current = clip;
      setSpeaking({ who: 'bati', level: clip.level });
      await clip.done;
      if (g === speakGen.current) setSpeaking(null);
    })();
  }, [toPlay]);
  useEffect(() => () => void (speakGen.current++, speakClip.current?.stop()), []);
  // R14 (client 2026-11-25): barge-in — the mic pressed / typing started while {bati} speaks: the voice fades out, the
  // line waiting for its voice shows at once (as words), nothing queued is said; the next reply speaks as usual
  useEffect(
    () =>
      onBargeIn(() => {
        speakGen.current++;
        speakClip.current?.stop(BARGE_FADE_MS);
        speakClip.current = null;
        voiceHeld.current.clear();
        setToPlay(null);
        setSpeaking(null);
        rerender((n) => n + 1);
      }),
    [],
  );

  // M-R232: the side-by-side talk — you at the right, {bati} (or the story's speaker) at the left, the Moon behind
  const people: TalkPerson[] = [
    // (no {bati} yet: the neutral stand-in, the egg, smaller — client 2026-11-24)
    { id: 'bati', name: partner.name, look: batiLook(me?.bati, partner.face), color: BATI_COLOR, ...(own.placeholder && !story ? { scale: 0.55, headAt: 0.5 } : {}) },
    // client 2026-11-24: face to face over your shoulder — your back in the front: your look's own back view (client
    // 2026-11-25, painted with the talk's pictures), the talk cast's back until it is made
    { id: 'me', name: me?.displayName ?? '', look: selfLook(me), color: SELF_COLOR, tone: selfTone(me), self: true, avatar: me?.lookIcon, views: { ...withoutBack(viewsOf('talk-user')), ...(me?.lookBack ? { back: me.lookBack } : {}) } },
  ];
  const itemsRaw: TalkItem[] = msgs.filter((m) => !hidden(m)).map((m) =>
    m.who === 'me'
      ? meItem(m)
      : m.who === 'bati'
        ? {
            id: m.id,
            who: 'bati',
            text: m.text,
            ...(voiceMs.current.has(m.id) ? { voiceMs: voiceMs.current.get(m.id) } : {}),
            mark: { kind: 'local', id: m.id },
            card: m.changed
              ? { label: m.text, thumb: <ChangePreview change={m.changed} />, full: <ChangePreview change={m.changed} big /> }
              : m.found?.length
              ? {
                  label: m.text,
                  thumb: <FoundThumb works={m.found} />,
                  full: (
                    <div className="no-scrollbar max-h-[70svh] space-y-2 overflow-y-auto">
                      {m.found.map((w) => (
                        <WorkCard key={w.id} w={w} busy={busy} onFly={(s) => void flyIt(w, s)} onWear={() => undefined} onPick={() => undefined} onRecorded={() => undefined} onRing={(at) => ring.open(workMarkRef(w).kind, workMarkRef(w).id, at)} />
                      ))}
                    </div>
                  ),
                }
              : undefined,
            name: m.speaker && story ? story.speaker(m.speaker).name : undefined,
            // client 2026-11-24: a picture right in the talk (where it came from, small under it); R11: the plan's card
            // client 2026-11-25: the spell itself floats over the bowl; the talk keeps a small record of it
            extra: m.pics && m.pics.length > 1 ? <PicRow pics={m.pics} /> : m.pic ? <PicBubble pic={m.pic} /> : m.plan ? <SpellRecord tags={m.plan.tags} /> : m.lyricsRec ? <LyricsRecord lyrics={m.lyricsRec} /> : undefined,
            chips: m.changed
              ? [{ label: m.changed.undone ? '元に戻した' : '元に戻す', onPick: () => undoChange(m.id), disabled: busy || !!m.changed.undone }]
              : m.plan
                ? undefined
                : m.chips?.map((c) => ({ label: c, onPick: () => chip(c), disabled: busy })),
          }
        : {
            id: m.id,
            who: 'bati',
            text: m.work.status === 'making' ? '' : (m.work.title ?? ''),
            mark: m.work.status === 'ready' ? workMarkRef(m.work) : undefined,
            // 〔星へ飛ばす〕 right on the bubble (the story's fly choice is made here), as on the opened card
            chips:
              canFly(m.work) && (m.work.saved || !!story)
                ? m.work.flown
                  ? [{ label: '飛んでいった', onPick: () => undefined, disabled: true }]
                  : // M-R352: the three sends (〔〇〇に飛ばす〕〔ダチに飛ばす〕〔マイ〇〇に飛ばす〕)
                    WORK_SCOPES.map((s) => ({ label: sendScopeLabels((FLIES[m.work.kind] ?? 'saturn') as HomePlanet)[s], onPick: () => void flyIt(m.work, s), disabled: busy }))
                : undefined,
            card: {
              label: m.work.title ?? m.work.prompt,
              thumb: <WorkThumb w={m.work} />,
              full: <LiveCard id={m.work.id} fallback={m.work} />,
            },
          },
  );
  // R12: files handed over together float as one cluster (the run of your relic-only lines)
  const clustered = itemsRaw.reduce<TalkItem[]>((out, it) => {
    const prev = out[out.length - 1];
    const only = (x: TalkItem) => x.who === 'me' && !x.text && !!x.relics?.length;
    if (prev && only(prev) && only(it) && prev.relics!.length < CLUSTER_MAX) out[out.length - 1] = { ...prev, relics: [...prev.relics!, ...it.relics!], relicLabel: `${prev.relicLabel?.replace(/ほか\d+つ$/, '')}ほか${prev.relics!.length}つ`, relicFan: prev.relicFan && it.relicFan };
    else out.push(it);
    return out;
  }, []);
  // client 2026-12-09 (one chat grammar): at 演出つよめ {bati}'s plain lines and yours land as lyric words like a ダチ
  // talk; a line with a card, a picture, a spell record or choices keeps its bubble (they live in it). Not on a story day.
  const fxNow = story ? null : readFxSettings(null);
  const calmMotion = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // client 2026-12-13 (吹き出しはなし、文字は大きく): the words land big at every 演出 level; the gags only at つよめ
  const items0 = clustered.map((it) => (it.text && !it.card && !it.extra && !it.chips?.length && !it.relics?.length ? { ...it, lyric: true, lyricGag: fxNow?.show === 'strong' && !calmMotion && fxNow.gag !== 'calm' } : it));
  // client 2026-12-09: the 演出ディレクター in {bati}'s hall too — each line one cut; the words reflect in the bowl's water
  const cutsNow = fxNow
    ? planTalk(
        items0.filter((it) => !!it.text).map((it, k) => ({ id: it.id, who: it.who, text: it.text, beats: it.faces, at: k * 4000, side: it.who === 'me' ? (1 as const) : (-1 as const), level: fxNow.show, gag: fxNow.gag !== 'calm', reduced: calmMotion, water: true, self: it.who === 'me' })),
        (lid) => seeded(hashOf(lid)),
      )
    : null;
  const items = cutsNow ? items0.map((it) => (cutsNow.get(it.id) ? { ...it, cut: cutsNow.get(it.id) } : it)) : items0;
  // R9 (client): making something — the bowl's water glows while it is made; when it is done, the work rises out of it
  const [rising, setRising] = useState<{ key: string; image?: string | null; kind: AtelierKind } | null>(null);
  const workState = useRef(new Map<string, string>());
  useEffect(() => {
    const was = workState.current;
    let done: Work | null = null;
    for (const m of msgs) {
      if (m.who !== 'work') continue;
      const before = was.get(m.work.id);
      if (before === 'making' && m.work.status === 'ready') done = m.work;
      was.set(m.work.id, m.work.status);
    }
    if (!done) return;
    const key = `${done.id}-${Date.now()}`;
    setRising({ key, image: done.image ?? done.poster ?? done.candidates?.[0]?.url, kind: done.kind });
    const t = setTimeout(() => setRising((r) => (r?.key === key ? null : r)), 1800);
    return () => clearTimeout(t);
  }, [msgs]);
  // R11 (client): every making — the cast (at least a moment; the whole of a quick one) lights the bowl with {bati} at the
  // left; a slow one still running after the cast keeps a soft shimmer with {bati} back in the middle
  const quickMaking = msgs.some((m) => m.who === 'work' && m.work.status === 'making' && !m.work.job?.long);
  const slowMaking = msgs.some((m) => m.who === 'work' && m.work.status === 'making' && !!m.work.job?.long);
  const reducedMotion = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // R18 (client): a work waited for — the bowl glows divinely and the arcane clock over it counts down (the talk ends above it)
  const wait = useCastWait(msgs, reducedMotion);
  const bowl: BowlState = rising ? { rise: rising } : castTill > 0 || quickMaking ? 'glow' : slowMaking ? (wait.active ? 'divine' : 'shimmer') : wait.showing ? 'divine' : 'idle';
  const casting = bowl === 'glow' || typeof bowl === 'object';
  // client 2026-12-09 (the long-magic wait v2): while a slow work is waited for, {bati} stands beside the bowl and keeps
  // you company with his acts in turn; the camera leans in toward the bowl; the work's shape shimmers on the water
  const waitOn = wait.active && !!wait.lead && !casting && !story;
  const waitAct = waitOn && wait.lead ? actAt(waitActs(wait.lead.kind, readFxSettings(null), reducedMotion), wait.lead.elapsed, seedOf(wait.lead.id)) : null;
  const screenW = typeof window === 'undefined' ? 390 : window.innerWidth;
  const screenH = typeof window === 'undefined' ? 844 : window.innerHeight;

  // a slow card does not keep {bati} 'thinking' (you may go away meanwhile)
  const making = msgs.some((m) => m.who === 'work' && m.work.status === 'making' && !m.work.job?.long);
  const renderCard = (w: Work) => (
    <>
    <WorkCard
      w={w}
      busy={busy}
      onAgain={oneShot && w.status !== 'failed' ? undefined : () => void again(w)}
      onFly={(s) => void flyIt(w, s)}
      onWear={() => void wearIt(w)}
      onPick={(id) => put({ ...w, pick: id, image: w.candidates?.find((c) => c.id === id)?.url, worn: false })}
      onRecorded={(blob, sec, voice) => void recorded(w, blob, sec, voice)}
      onRing={(at) => ring.open(workMarkRef(w).kind, workMarkRef(w).id, at)}
      onFace={(i) => faceIt(w, i)}
      onDropTry={(i) => void dropIt(w, i)}
      onAsk={oneShot ? undefined : (text, target) => askAt(w, text, target)}
      onMaterial={openMaterial}
      onVoice={(use) => void switchVoice(w, use)}
      songUrl={(() => {
        const sm = w.materials?.find((x) => x.kind === 'song' && x.audio);
        return sm ? { url: sm.audio!, title: sm.title } : undefined;
      })()}
    />
    {bookable[w.id] && w.status === 'ready' && (
      <div className="mt-1.5 flex justify-end">
        <button type="button" disabled={busy} onClick={() => void writeBook(w.id)} className="rounded-full border border-[rgba(240,215,150,.4)] bg-[rgba(16,22,64,.5)] px-3 py-1 text-[12px] tracking-[.08em] text-[#f3e2b0] backdrop-blur-[8px] transition active:scale-95 disabled:opacity-50" data-testid="book-write">
          スペルブックに書きこむ
        </button>
      </div>
    )}
    </>
  );
  const cards = { get: cardOf, render: renderCard };

  return (
    <Cards.Provider value={cards}>
    <div className="relative flex min-h-0 flex-1 flex-col" style={{ fontFamily: SERIF }}>
      {launch && <FlyLaunch kind={launch} />}
      {/* M-R497 (D07V-S003): the story's first show — the four buttons laid over the chat as soon as its card asks to be recorded */}
      {story?.radio4 &&
        (() => {
          const rw = msgs.find((m): m is Extract<Msg, { who: 'work' }> => m.who === 'work' && m.work.kind === 'radio' && m.work.status === 'record')?.work;
          if (!rw) return null;
          const sm = rw.materials?.find((x) => x.kind === 'song' && x.audio);
          return (
            <StoryRadioCard
              key={rw.id}
              w={rw}
              radio4={{ guide: radioGuide((story.lines ?? []).map((l) => story.fill(story.voice(l.who, l.text)))), kororinWords: story.radio4.kororinWords, bati: partner.face ?? null }}
              song={sm ? { url: sm.audio!, title: sm.title } : undefined}
              onRecorded={(blob, sec, voice) => void recorded(rw, blob, sec, voice)}
            />
          );
        })()}
      {circle && (
        <RenseiCircle
          key={circle.id}
          onDone={() => {
            const pa = circle;
            setCircle(null);
            void accept(pa);
          }}
          onCancel={() => setCircle(null)}
        />
      )}
      {!typingBati && !casting && (
        <div className="absolute right-2.5 z-[40]" style={{ bottom: 172 }}>
          <ReactionBar onReact={reactBati} vertical />
        </div>
      )}
      <TalkScene
        people={people}
        items={items}
        reactions={batiReacts}
        stageAmbience={!!fxNow}
        thinking={!casting && !dance && (busy || making || voiceHeld.current.size > 0) ? 'bati' : null}
        dancing={dance && busy && !casting ? { who: 'bati', line: SEARCH_DANCE_LINE } : null}
        castBy={casting ? 'bati' : null}
        voice={speaking ?? undefined}
        log
        framing="ots"
        // client 2026-12-13: the big moon mic covered most of {bati}'s body — the pair stands above it, as in a ダチ talk
        dock={story || typingBati ? undefined : 150}
        listening={talkState.listening}
        keyboard={talkState.keyboard}
        // R9 (client): {bati} in the Moon temple, before the water bowl — R11: in a story day's making too (the client's
        // song on its day had no bowl and no cast: the story kept its own place then)
        place={TEMPLE_PLATE.src}
        placeAspect={TEMPLE_PLATE.aspect}
        placeFx={(m) => <BowlFx state={bowl} at={m.at} scale={m.scale} reduced={reducedMotion} tint={wait.palette} paused={wait.hidden} kind={wait.lead?.kind} preview={waitOn && wait.lead ? previewStrength(wait.lead.fill) : 0} limitY={screenW > screenH ? screenH - 200 : undefined} />}
        waitAct={waitAct && !dance ? { who: 'bati', key: waitAct, node: <WaitActProps act={waitAct} color={BATI_COLOR} reduced={reducedMotion} />, body: waitActBody(waitAct, reducedMotion) } : null}
        placePush={waitOn && !floating && !tool ? { k: waitPush(screenW, screenH, reducedMotion), u: TEMPLE_PLATE.bowl.u, v: TEMPLE_PLATE.bowl.v } : null}
        // client 2026-11-25: the spell's talismans in the sky over the bowl (the talk ends above them)
        stage={
          floating || tool
            ? (m) => {
                const bb = m.at(TEMPLE_PLATE.bowl.u, TEMPLE_PLATE.bowl.v);
                const bot = bb.y - TEMPLE_PLATE.bowl.w * m.scale * 0.13;
                const cp = compassAt(bb, bot, m.scale, m.top + 110);
                const bk = bookAt(m.w, bot, m.top + 96);
                const toolNode =
                  tool?.kind === 'compass' ? (
                    <BatiCompass key={tool.key} phase={tool.phase} leaving={tool.leaving} cx={cp.x} cy={cp.y} size={cp.size} />
                  ) : tool?.kind === 'book' ? (
                    <SpellBookFloat key={tool.key} mode={tool.mode} spells={tool.spells} page={tool.page} saving={tool.saving} cx={bb.x} top={bk.top} w={bk.w} onPage={(step) => turnPage(step)} />
                  ) : null;
                if (!floating) return { top: tool?.kind === 'book' ? bk.top : cp.y - cp.size / 2, node: toolNode };
                const b = m.at(TEMPLE_PLATE.bowl.u, TEMPLE_PLATE.bowl.v);
                const bottom = b.y - TEMPLE_PLATE.bowl.w * m.scale * 0.13;
                const from0 = floating.from === 'compass' ? { x: cp.x, y: cp.y } : floating.from === 'book' ? { x: bb.x, y: bk.top + bk.h / 2 } : undefined;
                if (floating.lyrics) {
                  // R13: the style talismans compact upward, the lyric sheet under them, the mana under the sheet.
                  // R13 fix (client, iPad): the sheet took the sky from under the header to the bowl and hid the talk —
                  // now it is a short sheet over the bowl (about a third of the sky over it, scrolling inside), the
                  // talismans in one compact band right above it, and the talk ends above them (the stage's `top`), so
                  // the last bubbles stay whole
                  const pad = m.w >= 700;
                  const sc = pad ? 0.68 : 0.56;
                  const sheetW = Math.min(m.w - 28, pad ? 560 : 540);
                  const layout = floatLayout(floating.look, floating.tags, m.w, (sheetW + 10) / sc);
                  // the sheet comes down over the bowl's far rim (the mana words float in its foot)
                  // client 2026-12-09: in landscape the bowl is cropped off under the mic — the sheet stops above the mic
                  const sheetBottom = Math.min(b.y + 2, bottom + 40, m.w > m.h ? m.h - 200 : Infinity);
                  const manaTop = sheetBottom - 30;
                  const sky = sheetBottom - m.top;
                  const styleH = layout.height * sc;
                  const sheetH = Math.round(Math.max(116, Math.min(pad ? 330 : 250, sky * (pad ? 0.34 : 0.35))));
                  const sheetTop = sheetBottom - sheetH;
                  const styleBottom = sheetTop - 4;
                  // (the talismans drift a few px and glow past their edges: the talk keeps clear of that too)
                  return {
                    top: Math.min(styleBottom - styleH - 10, tool?.kind === 'book' ? bk.top : bottom),
                    node: (
                      <>
                        {toolNode}
                        <LyricSheet key={`${floating.id}-sheet`} sheet={floating.lyrics} cx={b.x} top={sheetTop} width={sheetW} height={sheetH} casting={floating.casting} leaving={floating.leaving} foot={floating.price > 0 ? 30 : 0} />
                        <FloatingSpell key={floating.id} spell={floating} layout={layout} cx={b.x} bottom={styleBottom} bowl={b} scale={sc} onTap={tapTag} onRemove={removeTag} from={from0} manaTop={manaTop} />
                      </>
                    ),
                  };
                }
                // client 2026-12-09 (v2): wide screens (landscape, iPad) draw the charms larger — laid out for the width
                // they will have once scaled up
                const big = m.w >= 700 ? 1.4 : 1;
                const layout = floatLayout(floating.look, floating.tags, m.w / big);
                const need = layout.height + (floating.price > 0 ? MANA_H : 0);
                // room for at least a short line of the talk above them
                const scale = Math.max(0.6, Math.min(big, (bottom - (m.top + 110)) / need));
                const from = floating.from === 'compass' ? { x: cp.x, y: cp.y } : floating.from === 'book' ? { x: bb.x, y: bk.top + bk.h / 2 } : undefined;
                return {
                  top: Math.min(bottom - need * scale, tool?.kind === 'book' ? bk.top : bottom),
                  node: (
                    <>
                      {toolNode}
                      <FloatingSpell key={floating.id} spell={floating} layout={layout} cx={b.x} bottom={bottom} bowl={b} scale={scale} onTap={tapTag} onRemove={removeTag} from={from} />
                    </>
                  ),
                };
              }
            : wait.stage
        }
        // R10 (client): {bati} in the middle, facing you, a step in front of the bowl (big enough to hide its lower rim);
        // only while it casts (the bowl glows: something is being made or changed) it goes to the left and casts into the
        // bowl behind it, then comes back to the middle
        otsAt={casting || waitOn ? 0.21 : 0.5}
        otsStand={casting || waitOn ? TEMPLE_PLATE.bati : TEMPLE_PLATE.batiFront}
        top={story ? 40 : 0}
        bar={{ title: partner.name, onList, unread, onBack, below: banner, right: !story && me && spellBookGiven(day, spellBookShownToday(me)) ? <SpellBookButton className={GLASS} onClick={() => setPages(true)} /> : undefined }}
        fixedSelfFace={me?.story?.[TALK_FIXED_FACE_KEY] === '1'}
        onRing={(it, at) => it.mark && ring.open(it.mark.kind, it.mark.id, at)}
        composer={
          // client 2026-12-09 (one chat grammar everywhere): the same bottom as a ダチ talk — the big moon mic with the words
          // live, Bluena and the 月のスマホ (photos / videos from the phone go to {bati}: a picture is read with the
          // compass, the rest looked at) at the left, ⌨ at the right. A story day keeps its scripted composer.
          story || typingBati ? (
            <TalkComposer
              key={bar}
              micPath="atelier"
              placeholder={`${partner.name}に頼む`}
              disabled={busy}
              startTyping={!story}
              hint={rest && !story ? BATI_REST_HINT[rest] : undefined}
              onState={(st) => {
                setTalkState(st);
                if (!story && leaveTypingBati.current(st)) setTypingBati(false);
              }}
              lead={!story ? batiLeft : undefined}
              side={onDevice && !story ? <DeviceButton onClick={onDevice} /> : undefined}
              onVoice={story ? undefined : () => setTypingBati(false)}
              onSend={(v) => {
                send(v);
                setBar((n) => n + 1);
              }}
            />
          ) : (
            <div>
              {rest && <p className="mb-1 text-center text-xs text-[#d9dcf7] [text-shadow:0_1px_4px_#000]">{BATI_REST_HINT[rest]}</p>}
              <SpokenVoice
                key={bar}
                disabled={busy}
                maxLength={2000}
                onSpoken={async (v) => {
                  // client 2026-12-09 (one chat grammar): your own spoken line sounds in your mini voice here too, at once
                  if (!talkMuted()) void playMiniVoice(v, miniSpecOf(me?.id ?? '', miniPrefs, me?.story?.[LOOK_ANIMAL_KEY]), ruleBeats(v, true));
                  send(v);
                  setBar((n) => n + 1);
                }}
                left={batiLeft}
                right={
                  // client 2026-12-11: the 魔方陣 mic's own gold keyboard (components/dachi/ChatDock)
                  <SigilKeysButton onClick={() => setTypingBati(true)} label="文字で頼む" />
                }
              />
            </div>
          )
        }
      />
      {story && <StoryButton story={story} msgs={msgs} busy={busy} />}
      {/* M-R388: {bati}'s スペルブック (a page per magic); a spell chosen there is cast again here */}
      {pages && (
        <SpellBookSheet
          day={day}
          told={told}
          // story plan WP3 (M-R478): the golden page appeared on Mars's night (day 6) — it stays at the back of the book
          golden={me?.story?.['d6.f_d07_golden'] === 'true' || (me?.journeyDay ?? 0) > 6}
          onClose={() => setPages(false)}
          onCast={(sp) => {
            setPages(false);
            useKept(sp);
          }}
        />
      )}
      {ring.node}
      {/* §3: the materials waiting for the next thing made */}
      {!!mats.length && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[118px] z-20 flex justify-center">
          <span className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-sky-200/40 bg-[rgba(16,22,64,.8)] px-2.5 py-1 text-[11px] text-sky-100 backdrop-blur" data-testid="material-tray">
            材料
            {mats.map((w) => (
              <span key={w.id} className="block h-6 w-6 overflow-hidden rounded-md bg-white/10">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {w.image || w.poster ? <img src={(w.image ?? w.poster)!} alt="" className="h-full w-full object-cover" /> : <KindMark kind={w.kind} className="m-1 h-4 w-4" />}
              </span>
            ))}
            <button onClick={() => setMats([])} aria-label="材料をやめる" className="ml-0.5 text-sky-100/60">
              ✕
            </button>
          </span>
        </div>
      )}
      {peek && (
        <div className="absolute inset-0 z-[35] flex items-center justify-center bg-black/55 px-4" onClick={() => setPeek(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm">
            <WorkCard w={peek} busy={busy} onFly={(s) => void flyIt(peek, s)} onWear={() => undefined} onPick={() => undefined} onRecorded={() => undefined} />
          </div>
        </div>
      )}

      {lesson && (
        <Teach
          lesson={lesson}
          neo={me?.displayName ?? ''}
          bati={partner.name}
          onClose={() => {
            taught(lesson);
            setLesson(null);
          }}
        />
      )}
    </div>
    </Cards.Provider>
  );
}

/** client 2026-11-24: a picture {bati} found or drew, as a picture bubble (the source small under it) */
function PicBubble({ pic }: { pic: NonNullable<Extract<Msg, { who: 'bati' }>['pic']> }) {
  return (
    <span className="block">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={pic.url} alt={pic.title ?? ''} className="block max-h-[220px] w-[min(240px,60vw)] rounded-xl object-cover" />
      {(pic.source || pic.title) && (
        <a href={pic.pageUrl} target="_blank" rel="noreferrer" className="mt-1 block truncate text-[10.5px] text-[#4a3410]/70 underline-offset-2 hover:underline">
          {[pic.title, pic.source].filter(Boolean).join('・')}
        </a>
      )}
    </span>
  );
}

/** client 2026-12-09: pictures from the web in a small row (swipe on a phone); each opens its own page */
function PicRow({ pics }: { pics: NonNullable<Extract<Msg, { who: 'bati' }>['pics']> }) {
  return (
    <span className="-mx-1 flex max-w-[min(320px,78vw)] snap-x gap-2 overflow-x-auto px-1 pb-1" data-testid="pic-row">
      {pics.map((p) => (
        <a key={p.url} href={p.pageUrl} target="_blank" rel="noreferrer" className="block w-[132px] shrink-0 snap-start">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.url} alt={p.title ?? ''} loading="lazy" className="block h-[104px] w-[132px] rounded-xl object-cover" />
          {(p.title || p.source) && <span className="mt-1 block truncate text-[10.5px] text-[#4a3410]/75">{p.title ?? p.source}</span>}
        </a>
      ))}
    </span>
  );
}

/** 〔次へ〕 once something was made (or could not be), or 〔今は飛ばさない〕 on the fly choice */
function StoryButton({ story, msgs, busy }: { story: StoryMode; msgs: Msg[]; busy: boolean }) {
  // anything on the table counts (a show not recorded yet too: no mic must not stop the day)
  // M-D001: an MV's cuts alone (the ムービー魔法 not cast yet) are not the work the day waits for
  const works = msgs.flatMap((m) => (m.who === 'work' && m.work.status !== 'making' && !m.work.cuts ? [m.work] : []));
  const fly = story.mode === 'fly';
  const ok = fly || works.length > 0;
  // M-R352: a made work is always sent somewhere (no 〔今は飛ばさない〕): the cards' three buttons go on
  if (fly) return null;
  return (
    <button
      onClick={() => (fly ? story.onSkip?.() : story.onDone?.(works.filter((w) => w.status === 'ready')))}
      disabled={!ok || busy}
      className="absolute left-1/2 top-1 z-20 -translate-x-1/2 rounded-full border border-amber-200/50 bg-black/55 px-4 py-1.5 text-xs tracking-[0.2em] text-amber-100 backdrop-blur disabled:opacity-0"
    >
      {fly ? '今は飛ばさない' : '次へ'}
    </button>
  );
}

/** the works {bati} found, small in its bubble: a row of their pictures / marks (a tap opens them all) */
function FoundThumb({ works }: { works: Work[] }) {
  return (
    <span className="flex items-center gap-1.5 bg-[rgba(16,11,26,0.7)] p-1.5">
      {works.slice(0, 4).map((w) => {
        const pic = w.image ?? w.poster ?? undefined;
        return pic && !pic.startsWith('idb:') ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={w.id} src={pic} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
        ) : (
          <span key={w.id} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-white/5 text-amber-100/80">
            <KindMark kind={w.kind} className="h-5 w-5" />
          </span>
        );
      })}
      {works.length > 4 && <span className="text-[12px] text-amber-100/70">+{works.length - 4}</span>}
    </span>
  );
}

/** 〔星へ飛ばす〕: the work goes up into the sky for a moment (the home's art takes over from here) */
function FlyLaunch({ kind }: { kind: string }) {
  const home = HOME_OF_WORK[kind];
  const sprite = home ? PLANET_HOMES[home].art.sprite : null;
  return (
    <div className="pointer-events-none absolute inset-0 z-[60] overflow-hidden" aria-hidden>
      <style>{'@keyframes fly-launch{0%{transform:translate(-50%,0) scale(.6);opacity:0}15%{opacity:1}100%{transform:translate(-50%,-120vh) scale(1.1);opacity:.2}}'}</style>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {sprite && <img src={sprite} alt="" className="absolute bottom-[18%] left-1/2 w-24" style={{ animation: 'fly-launch 1.2s cubic-bezier(.5,0,.8,.4) forwards' }} />}
    </div>
  );
}
