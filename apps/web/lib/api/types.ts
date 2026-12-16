import type { TalkReaction, TalkReactionKind, WorkScope } from '@obolo/shared';
import type { CreateGroupBody, DachiGroupView, UpdateGroupBody } from '@obolo/shared';
import type { BatiAssistBody, BatiAssistResponse } from '@obolo/shared';
import type { HalfState } from '@obolo/shared';
/** GET /me/half: the state plus {bati2}'s egg */
export type HalfView = HalfState & { egg: 'winter' | 'summer' | null };
import type { LinkPreview } from '@obolo/shared';
import type { VoiceFixAiBody, VoiceFixAiResult, VoiceFixPair } from '@obolo/shared';
import type { PayCheckout, PayCheckoutBody, PaymentView, PayOptions } from '@obolo/shared';
import type { ContinentLandingView, ContinentSkyView, ContinentView, FavouriteSlots, PlanetPersonView, PlanetSongView } from '@obolo/shared';
import type { IncantBody, IncantView } from '@obolo/shared';
import type { ArtTitleBody, ArtTitleView } from '@obolo/shared';
import type { LyricsBody, LyricsView, SongLyrics, SongTweakBody, SongTweakResult, SongVoiceBody, SongVoiceQuoteView, SongVoiceUseView, SongVoiceVersion } from '@obolo/shared';
import type { BookView, CompassSpell, GameBrokenBody, GameBuildBody, GameView, GoodsMakeBody, GoodsView, MoonCompassBody, NovelChapterBody, SaveSpellBody, SaveSpellResult, SavedSpell } from '@obolo/shared';
import type { ClipFile, ClipStartBody, ClipUploadStart, ChangeResult, HomeOshi, HomePlanet, PlanetHomeView, AddVersionBody, CreateMoonWorkBody, DemoJobBody, MakeConfirm, MakeKind, SpellBody, SpellKind, SpellTag, SpellView, HomecomingView, MoonWorkView, WorkVersion, FindTalksQuery, FindWorksQuery, FoundWork, ItemMarksView, ItemMarkView, MarkNames, MarkNamesBody, SetItemMarkBody, TalkDayView, BatiEggKind, BatiRole, DachiHistoryPage, DachiMessageView, DachiThreadView, DachiVoiceDraft, CuteVoiceInfo, VoiceTuneBody, VoiceTuneView, VoiceVersion, SendDachiMessageBody, PlanetWorkKind, PlanetWorkReportBody, BluenaKeptView, CreateRadioShowBody, RadioDeckSong, RadioHome, RadioLiveState, RadioLiveView, RadioMessageBody, RadioMessageView, RadioNowBody, RadioReportBody, RadioShowView, StartRadioLiveBody, CompassCard, StoryResult, BuddyPicture, OboloCardAsk, OboloCardPeek, OboloCardView, DachiView, DeliverBody, DeliveryView, LineVoicesBody, LineVoicesView, LineVoiceNowBody, LineVoiceNowView, AtelierLayout, CommsContact, CommsFound, CommsStatus, DmMessage, JobView, MvProjectView, MvEditBody, MvCutsBody, MvMoveBody, MvPicturesBody, MvRedrawBody } from '@obolo/shared';
import type {
  MembersDay,
  BuddyChatResponse,
  BuddyMessageView,
  BuddyProfileView,
  BuddyQuotaView,
  CreateJupiterPostBody,
  CreatePlazaBody,
  JupiterAuthor,
  JupiterFlyer,
  JupiterPostView,
  JupiterReplyView,
  JupiterRootView,
  JupiterTreeView,
  MarsBackstageBody,
  FullSongBody,
  CreatePlanetPostBody,
  PlanetFlyer,
  PlanetPostView,
  PlanetProfileView,
  PlanetReplyView,
  TimelinePlanet,
  MarsBackstageVideo,
  CreateSaturnPostBody,
  InviteView,
  CreatedInvite,
  InviteGiftPay,
  Locale,
  MyInviteView,
  Me,
  Paged,
  PlazaView,
  SaturnPostView,
  SaturnProfileView,
  PuniPicBody,
  PuniPicResult,
  UpdateBuddyProfileBody,
  UpdateProfileBody,
  EntryKind,
  VerifyResult,
  NeoLookBody,
  NeoLookResult,
  BatiRestyleResult,
  WalletView,
  BillingPortal,
  OrderCheckout,
  GemCheckout,
  GemCredit,
  ComposeChatBody,
  ComposeChatResult,
  ComposeDesignBody,
  SongDesign,
  InstrumentalBody,
  InstrumentalResult,
  RegisterVoiceBody,
  SingBody,
  SongEditBody,
  SongEditResult,
  SongView,
  SpeakBody,
} from '@obolo/shared';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Everything the web app needs from the backend. Implemented by HttpApi (Cloud Run) and DemoApi (in-browser). */
export interface UploadedPhoto {
  id: string;
  url: string;
  width: number;
  height: number;
}

export interface UploadedVideo {
  id: string;
  url: string;
  posterUrl: string;
  seconds: number;
  width: number;
  height: number;
}

/** R11: a paid making asked in the Moon atelier carries the member's yes to the plan and its price */
export type Paid = { confirm?: MakeConfirm; /** the spell said yes to (its key is confirm.spell) */ spell?: SpellTag[]; /** R13: a song's lyrics with metatags (the yes covers them too) */ lyrics?: SongLyrics };

/** R12: what the Moon atelier's chat sends with a message (BuddyChatBody) */
/** `pictures: false`: no picture in this talk at all (day 2's first talk with the newborn {bati}, client 2026-11-30) */
export type BuddyChatOpts = { history?: { role: 'user' | 'buddy'; text: string }[]; canMake?: boolean; pictures?: boolean };

/** client 2026-12-09: a magic room's bookmark on the server (apps/api/src/moon/rooms.service.ts) */
export type RoomBookmark = { id: string; kind: string; title: string | null; workId: string | null; thumb: string | null; spell: string[]; summary: string | null; status: 'making' | 'done'; doneAt: string | null; seenAt: string | null; toldAt: string | null; createdAt: string; updatedAt: string };
export type RoomBookmarkSave = { kind: string; title?: string | null; workId?: string | null; thumb?: string | null; spell?: string[] | null; summary?: string | null; status?: 'making' | 'done'; doneAt?: string | null; seenAt?: string | null; toldAt?: string | null; createdAt?: string | null };
export type BatiTalkSummary = { talkId: string; talkAt: string; count: number; lastAt: string };
export type BatiTalkMessage = { id: string; pos: number; msg: Record<string, unknown> };

export interface Api {
  readonly mode: 'live' | 'demo';
  /** Entry: members and invited people get a 6-digit code; anyone else → NOT_INVITED. */
  requestCode(email: string): Promise<{ sent: true; kind: EntryKind; devCode?: string }>;
  /** Members get a session; invited people get their invitation (account is created on Day 1). */
  verify(email: string, code: string): Promise<VerifyResult>;
  /** /review: the payment providers' reviewer (a fixed username and the server's password); 404 when it is off */
  reviewLogin(username: string, password: string): Promise<VerifyResult & { kind: 'member' }>;
  logout(): Promise<void>;
  me(): Promise<Me>;
  updateMe(body: UpdateProfileBody): Promise<Me>;
  wallet(): Promise<WalletView>;
  /** client 2026-11-25: the mana of each making now (the price rule: cost + Stripe's fee + 8%) */
  manaPrices(): Promise<import('@obolo/shared').ManaPrices>;
  buddyProfile(): Promise<BuddyProfileView>;
  updateBuddyProfile(body: UpdateBuddyProfileBody): Promise<BuddyProfileView>;
  buddyMessages(cursor?: string): Promise<Paged<BuddyMessageView>>;
  buddyQuota(): Promise<BuddyQuotaView>;
  /** R12: `opts.history` — the talk's own recent turns (oldest first); `opts.canMake` — the chat can make works */
  buddyChat(text: string, locale: Locale, opts?: BuddyChatOpts): Promise<BuddyChatResponse>;
  /** client 2026-12-07 (バティに話すだけで, phase 1): what was said to the planets' {bati} button → one act to run */
  batiAssist(body: Partial<BatiAssistBody> & { text: string }): Promise<BatiAssistResponse>;
  /** the same, with the ordinary answer shown as it is written (live API only) */
  buddyChatStream?(text: string, locale: Locale, onText: (piece: string) => void): Promise<BuddyChatResponse>;
  buddyForget(): Promise<void>;
  uploadVoice(blob: Blob): Promise<{ id: string; url: string }>;
  /** Mercury 作曲: the partner's reply while talking about the song. */
  composeChat(body: ComposeChatBody): Promise<ComposeChatResult>;
  /** Mercury 作曲: the song design (lyrics in kana, chords, melody). */
  composeDesign(body: ComposeDesignBody): Promise<SongDesign>;
  /** Mercury 伴奏: the instrumental from the design (GPU service), stored on Bunny. */
  composeInstrumental(body: InstrumentalBody): Promise<InstrumentalResult>;
  /** The GPU studio's state (phase, download progress, error) while it warms up. */
  composeMusicStatus(): Promise<Record<string, unknown>>;
  /** Register one of the two voices (own / Bati) from a recording of the fixed script. */
  registerVoice(body: RegisterVoiceBody): Promise<Me>;
  /** M-R456 (D04-S004 声のたね): one read card, kept (first trip: recorded only) */
  voiceSeed(body: import('@obolo/shared').VoiceSeedBody): Promise<{ id: string; url: string; card: number }>;
  /** 半月編 (story P06, shared/halfMoon.ts): the rank, the 中級 step and the 88-minute clock (server time) */
  half(): Promise<HalfView>;
  halfBorn(body: import('@obolo/shared').HalfBornBody): Promise<HalfView>;
  /** H1 (半月編 HALF-S001): {bati2}'s egg cracks — four forms of the winter / summer egg × the animal (on Me.batis, half2Forms) */
  bati2Forms(body: import('@obolo/shared').HalfBati2Body): Promise<Me>;
  /** H1: the form tapped becomes {bati2} */
  bati2Pick(form: string): Promise<Me>;
  /** H1: {bati2}'s name */
  bati2Name(name: string): Promise<Me>;
  /** a 中級 magic learned (1 = voice … 8 = craft) — the server checks the order and the wait */
  halfLearned(n: number): Promise<HalfView>;
  halfResume(scene: import('@obolo/shared').HalfScene | null): Promise<HalfView>;
  /** the review page: the wait over now (testers only) */
  halfSkipWait(): Promise<HalfView>;
  /** 半月編 H5 (HALF-S008): the 中級 rhythm game — paid with the yes (HALF_MAKE_MANA.game), made once (again: the same) */
  halfMakeGame(body: import('@obolo/shared').HalfGameMakeBody): Promise<import('@obolo/shared').HalfGameView>;
  /** 半月編 H5 (HALF-S009): one item for the shop, cut out — paid with the yes (HALF_MAKE_MANA.craft), made once */
  halfMakeCraft(body: import('@obolo/shared').HalfCraftMakeBody): Promise<import('@obolo/shared').HalfCraftView>;
  /** 半月編 H2: the 中級 art / movie / cuts / book / one page again — each made once (no 作り直す), charged as usual */
  halfArt(body: import('@obolo/shared').HalfArtBody & { bati2Image?: string | null }): Promise<import('@obolo/shared').HalfArtView>;
  halfMovie(songId: string): Promise<{ mvId: string; job: JobView }>;
  halfCuts(mvId: string, body: import('@obolo/shared').HalfCutsBody): Promise<JobView>;
  /** 中級ムービー魔法 (M-D001): one cut moves, image-to-video */
  halfAnimate(mvId: string, body: import('@obolo/shared').HalfAnimateBody): Promise<JobView>;
  halfBook(body: import('@obolo/shared').HalfBookBody): Promise<import('@obolo/shared').HalfBookView>;
  halfBookPage(prompt: string): Promise<{ url: string }>;
  /** 半月編 H3 (HALF-S002): the three voice seeds' cards read so far, one card kept, the kororin read with a feeling */
  halfSeeds(): Promise<import('@obolo/shared').HalfSeedsView>;
  halfSeed(body: import('@obolo/shared').HalfSeedBody): Promise<{ color: import('@obolo/shared').HalfSeedColor; card: number; seeds: import('@obolo/shared').HalfSeedsView }>;
  halfVoice(body: import('@obolo/shared').HalfSpeakBody): Promise<import('@obolo/shared').HalfSpeakView>;
  /** 半月編 H4 (HALF-S004): the compass (a loved song's four words) and the 中級 song (20 s, BPM 135) */
  halfCompass(body: import('@obolo/shared').HalfCompassBody): Promise<import('@obolo/shared').HalfCompass>;
  halfSong(body: import('@obolo/shared').HalfSongBody): Promise<SongView>;
  /** M-R246: the day-2 recording (the takes, appended) → the member's own voice model (queued; M-R342: not {bati}'s voice, no pitch change) */
  batiVoice(body: import('@obolo/shared').BatiVoiceBody): Promise<Me>;
  /** 〔声を消す〕: the recording and the voice model deleted; {bati} speaks in the default voice */
  removeBatiVoice(): Promise<Me>;
  /** 〔写真を消す〕: the looks made from the photo deleted (the photo itself was never kept); the placeholder look */
  removeLook(): Promise<Me>;
  /** M-R247: the start-of-app agreement (terms, privacy, photos and voice) */
  /** M-R252: with the start screen's branch (`media: false` = no photo and voice) and the birth year asked there */
  consent(version: string, guardian?: boolean, opts?: { media?: boolean; birthYear?: number | null }): Promise<Me>;
  /** whether the voice service (Fish Audio) is connected */
  voiceStatus(): Promise<{ fish: boolean }>;
  /** Read a text aloud in a registered voice (Fish Audio). */
  speak(body: SpeakBody): Promise<{ url: string }>;
  /** one sentence of {bati}'s answer in {bati}'s story voice (M-R179); url null when it cannot be made now */
  batiSays(text: string): Promise<{ url: string | null }>;
  /** The words of one of your recordings (from uploadVoice). */
  transcribe(mediaId: string): Promise<{ text: string }>;
  /**
   * The words of what was just said (the mic where the browser has no speech recognition of its own: iPhone Chrome,
   * in-app browsers …). The recording is turned into words and thrown away — nothing is kept (POST /voice/dictate).
   */
  /** `partial` (client 2026-12-01, lib/mic/live.ts): a piece of a take still going on — its own, wider limit on the server */
  dictate(blob: Blob, o?: { partial?: boolean }): Promise<{ text: string }>;
  /** a mic failure for the operator (POST /diag/mic): the fault and the browser family only, no personal data */
  micDiag(report: import('@/lib/mic/core').MicReport): Promise<void>;
  /** story lines with the member's names in them: voiced ones back, the rest being voiced (poll) */
  lineVoices(body: LineVoicesBody): Promise<LineVoicesView>;
  /** M-R350: the first {name} line after the name step, voiced now (url null: not now — the player goes on without it) */
  lineVoiceNow(body: LineVoiceNowBody): Promise<LineVoiceNowView>;
  /** Sing the song in a registered voice and mix it over its instrumental (Fish [singing] + ffmpeg). */
  composeSing(body: SingBody): Promise<SongView>;
  /** the whole song sung by the music studio (ACE-Step + HTDemucs + Seed-VC) — a background job */
  composeFullSong(body: FullSongBody): Promise<JobView>;
  /** background work (a song, an MV): poll until done */
  getJob(id: string): Promise<JobView>;
  activeJobs(): Promise<{ jobs: JobView[] }>;
  /** M-R253 §4: a review stand-in job (no AI): it only takes its seconds */
  /** R11: `pay` — the browser demo charges the stand-in like the API charges the real one (with the yes) */
  demoJob(body: DemoJobBody & { pay?: { kind: MakeKind; confirm: MakeConfirm; spell?: { kind: SpellKind; tags: SpellTag[]; lyrics?: SongLyrics } } }): Promise<JobView>;
  /** R11: the spell (スペル) {bati} lays out for a paid making — fresh for the words, or changed by them */
  moonSpell(body: SpellBody): Promise<SpellView>;
  /** R17: words to {bati} checked on the server (members only get anything but { premium: false }) */
  incant(body: IncantBody): Promise<IncantView>;
  /** R13: a song's スペル入りの歌詞 (lyrics with metatag talismans) for its style spell, or changed by the words */
  moonLyrics(body: LyricsBody): Promise<LyricsView>;
  /** story 2026-11-25: {bati}'s one title for a picture's spell (`before`: the title now, for another one) */
  artTitle(body: Partial<ArtTitleBody>): Promise<ArtTitleView>;
  /** R13: a finished song changed for free (tempo, key, 2番カット …), or one back; `demo`: the review demo's card state */
  songTweak(id: string, body: SongTweakBody, demo?: { lyrics?: SongLyrics; seconds?: number }): Promise<SongTweakResult>;
  /** R18 (君の声にする魔法): the mana {bati} says for a finished song sung in your own voice (or why not) */
  songVoiceQuote(id: string): Promise<SongVoiceQuoteView>;
  /** R18: the yes — charged once at that quote; a job (poll getJob), the mana back if it fails */
  songVoice(id: string, body: SongVoiceBody): Promise<JobView>;
  /**
   * M-R407 (D06-S006 〔歌ってもらう〕): the song sung again by KIMORIN⭐︎ in the background — a job (poll getJob); its result
   * is the new song 「… feat. KIMORIN⭐︎」 (in Bluena, the same jacket). TODO(mana): free for now
   */
  songFeatKimorin(id: string): Promise<JobView>;
  /** R18: the original voice or 君の声 — a free switch; `demo`: the review demo's card audio */
  songVoiceUse(id: string, use: SongVoiceVersion, demo?: { url?: string }): Promise<SongVoiceUseView>;
  /** R12: {bati}'s コンパス — a photo of yours (a 📎 file), a pasted image or a YouTube link read into a spell */
  compassSpell(body: MoonCompassBody): Promise<CompassSpell>;
  /** R12: {bati}'s スペルブック — the spells you keep (newest first), keep one, rename, used, throw away */
  spellBook(): Promise<SavedSpell[]>;
  saveSpell(body: SaveSpellBody): Promise<SaveSpellResult>;
  renameSpell(id: string, name: string): Promise<SavedSpell>;
  usedSpell(id: string): Promise<SavedSpell>;
  /** M-R388: ★ a kept spell (on / off) */
  starSpell(id: string, on: boolean): Promise<SavedSpell>;
  dropSpell(id: string): Promise<{ ok: true }>;
  /** client 2026-12-09 (rooms): the magic rooms' bookmarks on the server (any device of the account) */
  roomBookmarks(): Promise<RoomBookmark[]>;
  saveRoomBookmark(id: string, body: RoomBookmarkSave): Promise<RoomBookmark>;
  dropRoomBookmark(id: string): Promise<{ ok: true }>;
  /** client 2026-12-09: {bati}'s talks kept 88 days on the server (the same talk on phone and PC) */
  batiTalks(): Promise<BatiTalkSummary[]>;
  batiTalkMessages(id: string): Promise<BatiTalkMessage[]>;
  pushBatiTalk(id: string, body: { talkAt: string; msgs: BatiTalkMessage[] }): Promise<{ saved: number }>;
  dropBatiTalk(id: string): Promise<{ ok: true }>;
  /** client 2026-11-25 (本): a new book from its spell, or the next chapter from a chapter spell (free; capped a day) */
  novelChapter(body: NovelChapterBody): Promise<BookView>;
  books(): Promise<BookView[]>;
  /** your own book, or one a ダチ sent you */
  book(id: string): Promise<BookView>;
  /** client 2026-11-25 (ゲーム): a game built / tweaked with the yes (a background job; its result is the game) */
  gameBuild(body: GameBuildBody): Promise<JobView>;
  /** R17: your own games (none yet → the first game is the cheap trial from a template) */
  games(): Promise<GameView[]>;
  /** your own game, or one a ダチ sent you (played in the sandbox) */
  game(id: string): Promise<GameView>;
  /** the version did not run in the sandbox: its mana back (soon after it was built, a few a day) */
  gameBroken(id: string, body: GameBrokenBody): Promise<{ refunded: number }>;
  /** 05: a book to Pluto / a game to Neptune ({on: false}: back to the Moon) */
  /** M-R352: `scope` who may see it (planet | dachi | mine; missing: planet) */
  flyBook(id: string, on?: boolean, scope?: WorkScope): Promise<{ id: string; flownAt: string | null }>;
  flyGame(id: string, on?: boolean, scope?: WorkScope): Promise<{ id: string; flownAt: string | null }>;
  /** story 2026-11-25: a game's case picture — one of your own arts (a Jupiter root), or null for the neon face */
  setGameCover(id: string, rootId: string | null): Promise<GameView>;
  /** story 2026-11-25 (グッズ): a kind + one of your own arts (free, made at once) */
  makeGoods(body: GoodsMakeBody): Promise<GoodsView>;
  /**
   * client 2026-11-28: the first journey's own book (day 8) / game (day 9) made a real work — free, once (asked again:
   * the same work, `again`); NOT_STORY_DAY on any other day. Flown afterwards with flyBook / flyGame.
   */
  storyFirstBook(body: import('@obolo/shared').StoryFirstBookBody): Promise<import('@obolo/shared').StoryFirstBookView>;
  storyFirstGame(body: import('@obolo/shared').StoryFirstGameBody): Promise<import('@obolo/shared').StoryFirstGameView>;
  /** client 2026-11-28: the residents taken off oshi (♡) and the cast works ☆-saved to Bluena */
  castChoices(): Promise<import('@obolo/shared').CastChoicesView>;
  setCastOshi(key: import('@obolo/shared').CastOshiKey, on: boolean): Promise<import('@obolo/shared').CastChoicesView>;
  saveCastWork(id: string, on: boolean): Promise<import('@obolo/shared').CastChoicesView>;
  goodsList(): Promise<GoodsView[]>;
  goodsOne(id: string): Promise<GoodsView>;
  /** to the Uranus home ({on: false}: back to the Moon) */
  flyGoods(id: string, on?: boolean, scope?: WorkScope): Promise<{ id: string; flownAt: string | null }>;
  /** M-R253: the Moon atelier's works — tries inside one work, the face, material, where it was made */
  moonWorks(ids?: string[]): Promise<MoonWorkView[]>;
  createMoonWork(body: CreateMoonWorkBody): Promise<MoonWorkView>;
  addMoonVersion(id: string, body: AddVersionBody): Promise<MoonWorkView & { dropped: WorkVersion[] }>;
  setMoonFace(id: string, index: number): Promise<MoonWorkView>;
  dropMoonVersion(id: string, index: number): Promise<MoonWorkView & { dropped: WorkVersion }>;
  /** M-R253 §5: flown works back home (88 h), not told yet; and told */
  homecomings(): Promise<HomecomingView[]>;
  homecomingsTold(keys: string[]): Promise<void>;
  /** 手直し: a chat message about a sung song (or a retried command) → the partner's reply + the new mix. */
  composeSongEdit(id: string, body: SongEditBody): Promise<SongEditResult>;
  /** 保存する: keep this version of the song. */
  composeSongSave(id: string): Promise<SongView>;
  /** Photo → WebP ≤ 1600 px on the server (docs/media.md). */
  uploadPhoto(blob: Blob): Promise<UploadedPhoto>;
  /** Bluena's 📎 (shared/clip.ts): a file from the device, in pieces — start, each piece, done (the kept file) */
  startClip(body: ClipStartBody): Promise<ClipUploadStart>;
  putClipPart(id: string, n: number, piece: Blob, onProgress?: (sent: number) => void): Promise<void>;
  finishClip(id: string): Promise<ClipFile>;
  /** your 📎 files in Bluena, newest first */
  clips(): Promise<ClipFile[]>;
  /** a 📎 file's bytes (yours, or one a ダチ sent you), for an object URL */
  clipBlob(id: string): Promise<Blob>;
  dropClip(id: string): Promise<void>;
  /** a 📎 file handed to {bati}: a picture is looked at; the line {bati} says */
  lookClip(id: string): Promise<{ line: string; looked: boolean }>;
  /** R12: a pasted link's preview for its portal in the talk (cached on the server; pictures as data: URLs) */
  unfurl(url: string): Promise<LinkPreview>;
  /** Video → 720p / ~1.5 Mbps MP4 trimmed to `maxSeconds`, plus a poster image. */
  uploadVideo(blob: Blob, maxSeconds: number): Promise<UploadedVideo>;
  /** `plaza`: only the voices dropped in that ひろば (みんな map) */
  saturnFeed(cursor?: string, fresh?: boolean, tab?: 'all' | 'following' | 'friends', limit?: number, plaza?: string): Promise<Paged<SaturnPostView>>;
  /** ひろば (みんな map): most members first; `q` searches the names */
  plazas(q?: string): Promise<PlazaView[]>;
  plaza(id: string): Promise<PlazaView>;
  createPlaza(body: CreatePlazaBody): Promise<PlazaView>;
  joinPlaza(id: string, on: boolean): Promise<PlazaView>;
  /** The voice replies under a post (oldest first). */
  saturnReplies(postId: string): Promise<SaturnPostView[]>;
  saturnProfile(userId: string): Promise<SaturnProfileView>;
  saturnUserPosts(userId: string, cursor?: string): Promise<Paged<SaturnPostView>>;
  followSaturnUser(userId: string, on: boolean): Promise<SaturnProfileView>;
  createSaturnPost(body: CreateSaturnPostBody): Promise<SaturnPostView>;
  deleteSaturnPost(id: string): Promise<void>;
  /** 〔公開する〕: a kororin kept in your room (Bluena's Saturn folder) flies out to Saturn; its 88 hours start now (M-R208) */
  publishSaturnPost(id: string, scope?: WorkScope): Promise<SaturnPostView>;
  starSaturnPost(id: string, on: boolean): Promise<{ starCount: number; starredByMe: boolean }>;
  // --- Invite-only onboarding
  getInvite(code: string): Promise<InviteView>;
  /** client 2026-11-27: with the birth year asked before day 1 — no account is made without it (BIRTH_YEAR_REQUIRED) */
  acceptInvite(code: string, displayName: string, birthYear?: number | null, nameReading?: string | null): Promise<{ token: string; user: Me; isNew: boolean }>;
  completeJourneyDay(day: number, answers?: Record<string, string>): Promise<Me>;
  /** SYS-S002 from the settings: its flags (kept as sys.<key> in me.story) */
  saveSysStory(answers: Record<string, string>): Promise<Me>;
  /** the second journey: chapter `chapter` (shared LAP2) finished */
  completeLap2(chapter: number, answers?: Record<string, string>): Promise<Me>;
  /** Operator testing (/lab, admin token): move this account to a journey day (1–10) or a members' day ('m1'〜'm3'). */
  jumpJourney(day: number | MembersDay): Promise<Me>;
  /** The tester entrance (Me.tester only; 403 otherwise): open everything — every Moon atelier kind, {bati}, Bluena, the ダチ. */
  testerUnlockAll(): Promise<Me>;
  testerMana(): Promise<Me>;
  /** 〔ペルソナを作り直す〕: the first look's confirmation and the gacha's pulls forgotten (testers only) */
  testerLookAgain(): Promise<Me>;
  /** The tester entrance: a journey day 1–8 or a members' day from its start, no wait. */
  testerJump(day: number | MembersDay): Promise<Me>;
  /** The tester entrance: the next day now (the wait skipped). */
  testerNext(): Promise<Me>;
  /** The tester entrance: this account back to before day 1 (the account and the login stay). */
  testerReset(): Promise<Me>;
  /** 〔N章〕 / 〔コスモス後〕 (shared/chapters.ts): this account as if played up to just before chapter N */
  testerChapter(chapter: number | 'cosmos'): Promise<Me>;
  /** 〔バティを新しい絵で〕 (client 2026-12-11): this tester's own {bati} / {bati2} births in the AC world touch (Me.story['sys.batiAc']) */
  testerBatiAc(on: boolean): Promise<Me>;
  /** client 2026-12-12: this tester's own AC persona (the look gacha paints the planet's AC types; the persona + its flying pose) */
  testerAcPersona(on: boolean, again?: boolean): Promise<Me>;
  /** Start the next day (skip = "明日まで待てへん"). */
  advanceJourney(skip: boolean): Promise<Me>;
  /** Day 9 Eclipse payment: Stripe Embedded Checkout, or demo mode when billing is not configured. */
  orderCheckout(): Promise<OrderCheckout>;
  /** After Embedded Checkout completed: the server checks the session and records the order. */
  confirmOrder(sessionId: string): Promise<Me>;
  /** Demo mode only: "OK" without a charge. */
  becomeOrder(): Promise<Me>;
  /** P-BILL-4: the Stripe Customer Portal (change the card, cancel); demo mode has none. */
  billingPortal(): Promise<BillingPortal>;
  /** P-BILL-1: buy a mana gem (MANA_GEMS id) — Embedded Checkout, or demo mode (the mana is added at once). Members only. */
  gemCheckout(gemId: string): Promise<GemCheckout>;
  /** P-BILL-1: after the gem's Embedded Checkout completed — adds its mana once (NOT_PAID while pending). */
  confirmGem(sessionId: string): Promise<GemCredit>;
  /** client 2026-11-29: what the pay screens may offer (providers, Order passes, under-18 state, the mana ceiling) */
  payOptions(): Promise<PayOptions>;
  /** public: which providers are on */
  payProviders(): Promise<{ stripe: boolean; komoju: boolean }>;
  /** an Order pass through Stripe Embedded Checkout (demo: applied at once) */
  passCheckout(passId: string): Promise<PayCheckout>;
  /** after a one-time Embedded Checkout completed (passes): paid → granted, konbini / bank transfer → awaiting */
  confirmPayment(sessionId: string): Promise<PaymentView>;
  /** a gem or a pass on KOMOJU's hosted page → { mode: 'komoju', url } */
  komojuCheckout(body: PayCheckoutBody): Promise<PayCheckout>;
  /** one payment's state (back from KOMOJU) */
  payment(id: string): Promise<PaymentView>;
  /** under 18: 「保護者の人の同意を得ています」, once */
  payGuardian(): Promise<Me>;
  /** {bati} said 「そろそろ、オーダーの期限だよ」 */
  orderNoticeTold(what: 'soon' | 'today'): Promise<void>;
  // --- Day 3/4: generated OBOLO NEO look and the Bati egg (client decision 2026-10-05)
  lookCandidates(body: NeoLookBody): Promise<NeoLookResult>;
  /** One instruction → one new version of a candidate (3 per apprentice). */
  /** `mediaId` null: change the look worn now (the second journey's basin) */
  /** `magic`: Bati's magic in Bati's room (the Moon) — rounds counted per day (BATI_MAGIC_PER_DAY), free on the first journey */
  refineLook(mediaId: string | null, instruction: string, magic?: boolean, paid?: Paid): Promise<NeoLookResult>;
  chooseLook(mediaId: string): Promise<Me>;
  // --- client 2026-11-27 (story M-R334; shared lookSteps.ts): a look changed step by step — {bati}'s 進化, one's own 変身
  lookStepsInfo(): Promise<import('@obolo/shared').LookStepsInfo>;
  /** one step: how to change it from the look it has now (words and / or a reference picture); one step's mana */
  lookStep(body: { who: import('@obolo/shared').LookStepWho; wish: string; image?: { mime: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }; part?: string }): Promise<import('@obolo/shared').LookStepResult>;
  /**
   * client 2026-12-01: one pull of the own-look planet gacha — the planet's 8 looks in the chosen colour, from the selfie
   * or the words, painted at once; `onLook` hears each as soon as it is ready (the stream); free (no re-roll)
   */
  /** one of the planet's 8 looks as made, stored as one's own picture (then lookStepBase / lookStepFix) */
  lookGachaPreset(archetype: string): Promise<import('@obolo/shared').LookGachaCandidate>;
  /** client 2026-12-08: which generation the gacha paints (v3 asks for the animal before the planet) */
  lookGachaGen(): Promise<{ gen: import('@obolo/shared').LookGen }>;
  lookGacha(body: import('@obolo/shared').LookGachaBody, onLook?: (c: import('@obolo/shared').LookGachaCandidate) => void): Promise<import('@obolo/shared').LookGachaResult>;
  lookStepBase(mediaId: string): Promise<import('@obolo/shared').LookStepResult>;
  /** client 2026-12-13 (persona v7): 決定 / a free switch — the persona dressed and worn (the member's look, decided) */
  lookP7Wear(body: import('@obolo/shared').P7WearBody): Promise<import('@obolo/shared').P7WearResult & { me: Me }>;
  /** the personas made so far and the one worn */
  lookP7Made(): Promise<{ set: import('@obolo/shared').P7Set | null; made: { body: string; url: string }[]; wear: import('@obolo/shared').P7Record['wear'] | null }>;
  /** tester 〔新しいペルソナ〕 (persona v7 at the Day 2 profile step, this account only) */
  testerPersona7(on: boolean): Promise<Me>;
  testerP7Types(on: boolean): Promise<Me>;
  /** client 2026-12-14 〔声のバンク〕: chat read aloud in our stock voices for this tester */
  testerBankVoice(on: boolean): Promise<Me>;
  /** 〔↶ ひとつ前の姿にもどす〕: the picture before the last step again (the count and the mana stay) */
  lookStepBack(who: import('@obolo/shared').LookStepWho): Promise<import('@obolo/shared').LookStepResult>;
  /** the round is decided: the picture is worn (one's own look is confirmed with it) */
  lookStepFix(who: import('@obolo/shared').LookStepWho): Promise<import('@obolo/shared').LookStepResult & { me: Me }>;
  /** an Obolo Order member starts a new round from the look worn now */
  lookStepOpen(who: import('@obolo/shared').LookStepWho): Promise<import('@obolo/shared').LookStepResult>;
  /** Saturn picture character: 2 painted candidates from a description (+ optional inspiration picture). */
  puniPicCandidates(body: PuniPicBody): Promise<PuniPicResult>;
  /** Pick a candidate as your Saturn character (null = back to the code-drawn look). */
  choosePuniPic(mediaId: string | null): Promise<Me>;
  /** ダチ (draft 21): your dachi; Saturn D04-S005c makes the inviter one; 〔ダチへ〕 delivers; 〔推し〕 lists what came */
  dachi(): Promise<DachiView[]>;
  befriendInviter(): Promise<DachiView | null>;
  /** オボロカード (client 2026-11-29): your one card (kept until 〔カードを作り直す〕); opening one only asks; the owner answers */
  oboloCard(): Promise<OboloCardView>;
  renewOboloCard(): Promise<OboloCardView>;
  peekOboloCard(token: string): Promise<OboloCardPeek>;
  askOboloCard(token: string): Promise<OboloCardPeek>;
  oboloCardAsks(): Promise<OboloCardAsk[]>;
  /** the owner: 〔ダチになる〕 (the new dachi back), 〔ことわる〕 or block (null back) */
  answerOboloCard(id: string, answer: 'yes' | 'no' | 'block'): Promise<DachiView | null>;
  deliver(body: Partial<DeliverBody> & Pick<DeliverBody, 'kind'>): Promise<{ to: number }>;
  oshi(kind?: DeliveryView['kind']): Promise<DeliveryView[]>;
  /** ダチの声のメッセージ (M-R212): the atelier drawer's threads ({inviter} / KIMORIN⭐︎ / MIKIE⭐︎DRILL / other dachi), empty until D04-S005c */
  dachiThreads(): Promise<DachiThreadView[]>;
  /** R10: a page at a time — the newest, or the ones before `before` (oldest first) */
  dachiMessages(thread: string, page?: { before?: string; limit?: number }): Promise<DachiMessageView[]>;
  /**
   * client 2026-12-13: 「チャットの演出」 per sender — each person's chosen style and stored poses (never paints, never charges)
   */
  chatPoses(ids: string[]): Promise<{ people: Record<string, { style: 'live' | 'brush' | 'anime' | 'divine' | 'manga'; poses: Partial<Record<1 | 2 | 3, string>> }> }>;
  /** the viewer's own 演出: the choice, the styles bought, their poses, the prices (buy, and a repaint at cost) */
  chatStyleState(): Promise<ChatStyleView>;
  /** wear アニメ or a style bought */
  chooseChatStyle(style: 'live' | 'brush' | 'anime' | 'divine' | 'manga'): Promise<ChatStyleView>;
  /** buy a style like a sticker set — its price paints the buyer's three poses */
  buyChatStyle(style: 'divine' | 'manga'): Promise<ChatStyleView>;
  /** the poses painted again (free after a pose gave up; the paintings' cost after a new look) */
  repaintChatStyle(style: 'divine' | 'manga'): Promise<ChatStyleView>;
  /** client 2026-12-09: a talk's quick reactions (拍手 / 爆笑 / びっくり / すき) since a time, and sending one */
  talkReactions(thread: string, since?: number): Promise<TalkReaction[]>;
  talkReact(thread: string, r: TalkReactionKind, on?: string): Promise<TalkReaction>;
  /** R10: every ダチ talk, newest first, with its last message */
  dachiHistory(cursor?: string | null): Promise<DachiHistoryPage>;
  /** a voice message (mediaId from uploadVoice, ≤ 60 s) or a Bluena work card; only between dachi */
  /** M-R360 〔Bluenaから送る〕: the works kept in your Bluena, each with whether this ダチ may see it */
  dachiKept(thread: string): Promise<import('@obolo/shared').BluenaSendable[]>;
  sendDachiMessage(thread: string, body: SendDachiMessageBody): Promise<DachiMessageView>;
  readDachiThread(thread: string): Promise<void>;
  /**
   * client 2026-12-08 — グループの会話 (shared/dachiGroup.ts). A group's talk uses the same calls as a talk of two with the
   * thread id `g:<group id>` (dachiMessages / sendDachiMessage / readDachiThread); these are the group itself. No read
   * marks, no typing: only your own unread count.
   */
  /** client 2026-12-08: ask {bati} inside Bluena — the words → a filter (the model, else the rules); matched on the device */
  bluenaQuery(text: string): Promise<{ query: import('@obolo/shared').BluenaQuery; by: 'model' | 'rules' }>;
  dachiGroups(): Promise<DachiGroupView[]>;
  createDachiGroup(body: CreateGroupBody): Promise<DachiGroupView>;
  updateDachiGroup(id: string, body: UpdateGroupBody): Promise<DachiGroupView>;
  inviteToDachiGroup(id: string, userIds: string[]): Promise<DachiGroupView>;
  /** your own id: leave; another's (管理者): take them out */
  removeFromDachiGroup(id: string, userId: string): Promise<{ ok: true; left: boolean }>;
  muteDachiGroup(id: string, muted: boolean): Promise<{ muted: boolean }>;
  /**
   * client 2026-11-27: a take made ready to send (POST /dachi/voice) in the version the member sends — 「そのまま」: the
   * recording in their voice settings, kept as a draft; 「きれい」: heard as words only, nothing kept (shared
   * voiceVersion.ts). `as`: the other version of the same take (the button on the draft card). Heard as words, a sound
   * picked from them. `seconds`: the recording's length (the demo has no server to measure it).
   */
  /** `words` (client 2026-12-09): the words already shown while it was spoken — the server does not hear it again */
  dachiVoiceDraft(blob: Blob, seconds: number, as?: VoiceVersion, words?: string): Promise<DachiVoiceDraft>;
  /** 〔とりなおす〕 / the other version chosen: the draft's file goes */
  discardDachiVoice(mediaId: string): Promise<void>;
  /**
   * client 2026-11-27 (shared/cuteVoice.ts): is this member's ダチ talk read by the default cute voice (a member who is
   * not recorded), and the live price's two numbers (cuteVoiceMana)
   */
  dachiCuteVoice(): Promise<CuteVoiceInfo>;
  /**
   * client 2026-11-27 (shared voiceTune.ts): the member's own voice settings for their recorded ダチ voice messages —
   * read and changed (the parts given; `reset` = the default; clamped on the server). {bati} says them in words; they are heard on the next voice message
   */
  voiceTune(): Promise<VoiceTuneView>;
  setVoiceTune(body: VoiceTuneBody): Promise<VoiceTuneView>;
  /** Jupiter: 🦋 蝶を描いてもらう (2 painted candidates, 3 tries a day) */
  butterflyCandidates(body: PuniPicBody): Promise<PuniPicResult>;
  chooseButterfly(mediaId: string | null): Promise<Me>;
  /** Jupiter (first journey): Bati draws a sticker's picture from its words (kept only for you). */
  stickerArt(text: string, style?: string, paid?: Paid): Promise<{ id: string; url: string }>;

  // Jupiter — パタパタ
  jupiterSky(tab: 'all' | 'following' | 'friends'): Promise<JupiterFlyer[]>;
  jupiterRoots(): Promise<JupiterRootView[]>;
  /** after POST /media/photo (Jupiter is photos only; videos go to Mars's 裏スタジオ) */
  /** planets 2-1: `spell` = the spell an atelier picture was painted with (its hidden tags fly with the post) */
  /** story 2026-11-25: `title` = the art's title ({bati}'s proposal from the spell) */
  addJupiterRoot(body: { mediaId: string; spell?: SpellTag[]; title?: string }): Promise<JupiterRootView>;
  /** story 2026-11-25: the art's title changed by words (its flown posts too) */
  setJupiterRootTitle(id: string, title: string): Promise<JupiterRootView>;
  /** story 2026-11-27: a song's title changed by words (its Mercury post and its reading in your voice follow) */
  setSongTitle(id: string, title: string): Promise<{ id: string; title: string }>;
  removeJupiterRoot(id: string): Promise<void>;
  createJupiterPost(body: CreateJupiterPostBody): Promise<JupiterPostView>;
  starJupiterPost(id: string, on: boolean): Promise<{ starCount: number; starredByMe: boolean }>;
  jupiterReplies(postId: string): Promise<JupiterReplyView[]>;
  replyJupiter(postId: string, text: string): Promise<JupiterReplyView>;
  jupiterTree(userId: string): Promise<JupiterTreeView>;
  renameJupiterBranch(index: number, name: string): Promise<{ branches: string[] }>;
  searchJupiter(q: string): Promise<JupiterAuthor[]>;

  /** your saved songs (the soil of your island); `posted` = already sent out as a ship */
  savedSongs(): Promise<(SongView & { posted: boolean })[]>;
  // Mercury & Mars timelines (songs / square movies)
  planetSky(planet: TimelinePlanet, tab: 'all' | 'following' | 'friends'): Promise<PlanetFlyer[]>;
  planetProfile(planet: TimelinePlanet, userId: string): Promise<PlanetProfileView>;
  createPlanetPost(planet: TimelinePlanet, body: CreatePlanetPostBody): Promise<PlanetPostView>;
  starPlanetPost(planet: TimelinePlanet, id: string, on: boolean): Promise<{ starredByMe: boolean }>;
  planetReplies(planet: TimelinePlanet, id: string): Promise<PlanetReplyView[]>;
  replyPlanet(planet: TimelinePlanet, id: string, text: string): Promise<PlanetReplyView>;

  // Earth mail & phone (members, between ダチ)
  commsStatus(): Promise<CommsStatus>;
  commsContacts(): Promise<CommsContact[]>;
  findPerson(handle: string): Promise<{ person: CommsFound | null }>;
  followPerson(id: string, on: boolean): Promise<CommsFound>;
  blockPerson(id: string, on: boolean): Promise<CommsFound>;
  blockedPeople(): Promise<CommsFound[]>;
  reportPerson(body: { userId: string; kind: 'mail' | 'call' | 'person' | 'voice' | 'group'; reason: 'mean' | 'scary' | 'other'; note?: string; groupId?: string }): Promise<void>;
  dmMessages(peerId: string, after?: string): Promise<DmMessage[]>;
  sendDm(peerId: string, body: { text: string; audioUrl?: string }): Promise<DmMessage>;
  readDm(peerId: string): Promise<void>;
  firebaseToken(): Promise<{ token: string; projectId: string | null }>;
  subscribePush(sub: { endpoint: string; keys: { p256dh: string; auth: string } }): Promise<void>;
  unsubscribePush(endpoint: string): Promise<void>;

  // Mars 裏スタジオ: every video you keep
  marsBackstage(): Promise<MarsBackstageVideo[]>;
  /** Uranus: your atelier (ORDER members) */
  atelier(): Promise<AtelierLayout>;
  saveAtelier(layout: AtelierLayout): Promise<AtelierLayout>;
  /** client 2026-12-09: the Moon DJ booth's mode and finished lessons, kept per member */
  djBooth(): Promise<DjBoothPrefsWire>;
  saveDjBooth(p: DjBoothPrefsWire): Promise<DjBoothPrefsWire>;
  /** client 2026-12-10: the mic's learned mendings (heard → chosen), kept per member and merged */
  voiceFixes(): Promise<{ pairs: VoiceFixPair[] }>;
  saveVoiceFixes(pairs: VoiceFixPair[]): Promise<{ pairs: VoiceFixPair[] }>;
  /** client 2026-12-10: AI mending, only when the member asks (more candidates / the whole sentence; a daily cap) */
  voiceFixAi(body: VoiceFixAiBody): Promise<VoiceFixAiResult>;
  /** client 2026-12-09: 〔データをうけとる〕 — the member's own data as JSON (GET /me/export) */
  exportData(): Promise<Record<string, unknown>>;
  /** client 2026-12-09: 〔アカウントをけす〕 — the second step sends the word 「けす」 (POST /me/delete) */
  deleteAccount(confirm: 'けす'): Promise<{ deleted: true; subscriptionCancelled: boolean }>;
  /** after POST /media/video */
  keepMarsVideo(body: MarsBackstageBody): Promise<MarsBackstageVideo>;
  removeMarsVideo(id: string): Promise<void>;
  // Mars MV studio: a Mercury song + videos / photos → Bati's MV
  mvCreate(songId: string): Promise<MvProjectView>;
  mvGet(id: string): Promise<MvProjectView>;
  mvAddMaterial(id: string, body: { mediaId: string; kind: 'photo' | 'video'; posterUrl?: string | null; seconds?: number | null }): Promise<MvProjectView>;
  mvRemoveMaterial(id: string, mediaId: string): Promise<MvProjectView>;
  /** waits until the MV is made (a minute or two) */
  mvRender(id: string): Promise<MvProjectView>;
  /** the lyrics on the MV — a background job */
  mvLyrics(id: string): Promise<JobView>;
  /** story MV: painted from the song and the profile picture; `mood` may be empty (Bati decides) — a background job */
  mvStory(id: string, mood: string, from?: 'atelier', paid?: Paid): Promise<JobView>;
  /** R13: a video of your own pictures (nothing painted), with the yes — a background job */
  mvPictures(id: string, body: MvPicturesBody): Promise<JobView>;
  /** M-D001: アート魔法 paints the MV's cuts; ムービー魔法 moves them */
  mvCuts(id: string, body: MvCutsBody): Promise<JobView>;
  mvMove(id: string, body: MvMoveBody): Promise<JobView>;
  /** R13: a free change of how it moves (re-rendered from the kept pictures) — a background job */
  mvEdit(id: string, body: MvEditBody): Promise<JobView>;
  /** R13: scenes painted again from a small spell, with the yes — a background job */
  mvRedraw(id: string, body: MvRedrawBody): Promise<JobView>;
  /** `egg`: the egg chosen on the altar (M-R215: 'moon' = 女の子寄り, 'sun' = 男の子寄り); the personality is decided from the food (M-R217) — SEED_REASK: OBOLON asks again */
  batiEgg(food: string, egg?: BatiEggKind): Promise<Me>;
  /** M-R218: the grown egg hatched in the Moon temple from its seed (the 2nd: a sound, the 3rd: a word); EGG_NOT_READY / BATI_FULL / SEED_REASK */
  batiNew(egg: BatiEggKind, seed: string): Promise<Me>;
  /** M-R215: another of the member's {bati} comes into the chat */
  batiSwitch(id: string): Promise<Me>;
  /** M-R215: how {bati} calls the member and its 一人称 (null = the birth's) */
  batiSpeech(body: { id?: string; call?: string | null; self?: string | null }): Promise<Me>;
  /** M-R222: the card's 〔覚えさせる〕 (the chat's 「覚えといて」 is found by the server); MEMORY_REFUSED / MEMORY_FULL / MEMORY_ALREADY */
  batiMemory(text: string, id?: string): Promise<Me>;
  /** M-R222: forget one of 「覚えてること」 (or all without `memory`) */
  batiForget(memory?: string, id?: string): Promise<Me>;
  batiRole(role: BatiRole, id?: string): Promise<Me>;
  /** The egg hatches: client 2026-12-01 — the four forms are painted (≈30 s) and come back as Me.bati.forms (a stand-in: Me.bati.imageUrl). */
  batiHatch(): Promise<Me>;
  /** client 2026-12-01: the form tapped out of the four becomes {bati} (the birth's mana is taken now) */
  batiPick(form: string): Promise<Me>;
  /** client 2026-11-27: the stand-in {bati} gets its real birth picture (the normal price; given back when it fails again) */
  batiBirthRetry(): Promise<Me>;
  batiName(name: string): Promise<Me>;
  /** Bati's six expressions from the hatched picture (once; M-R139) */
  batiFaces(): Promise<Me>;
  /**
   * {bati} dressed up / changed a little by the wish — an Obolo Order member's paid making in the Moon atelier (always the
   * look's mana; BATI_RESTYLE_PER_DAY rounds a day). A resident: 403 BATI_LOOK_LOCKED (M-R338)
   */
  batiRestyle(wish?: string, from?: string, paid?: Paid): Promise<BatiRestyleResult>;
  /** one of them becomes the Bati picture (its expressions are drawn again in the background; a resident: BATI_LOOK_LOCKED) */
  chooseBatiRestyle(id: string): Promise<Me>;
  /** M-R223: Bluena's first shelf — a {bati} look kept before (Me.bati.looks), worn again (a resident: BATI_LOOK_LOCKED) */
  batiLookRestore(url: string): Promise<Me>;
  /** M-R223: Bluena's first shelf — a look of one's own worn before (Me.lookHistory), worn again */
  lookRestore(url: string): Promise<Me>;
  /** the NEO look standing without a background (M-R149), drawn once per look */
  lookStandee(): Promise<Me>;
  /** the small chibi NEO (M-R155/M-R161), drawn once per look */
  lookChibi(): Promise<Me>;
  /** 〔🖼 絵で見る〕 under one of Bati's answers (null = none found) */
  buddyPicture(question: string, answer?: string, max?: number): Promise<{ picture: BuddyPicture | null; pictures?: BuddyPicture[] }>;
  /** 〔🧭 スペルコンパス〕: a picture / a song clip / a YouTube link → spell cards */
  compass(body: { kind: 'art' | 'song'; focus?: string; media?: { mime: string; data: string }; url?: string }): Promise<{ cards: CompassCard[] }>;
  /** 天王星 〔✒️ 書く〕: said → spell cards (free) / cards → a short story (mana) */
  storyCards(said: string): Promise<{ cards: string[] }>;
  writeStory(cards: string[]): Promise<StoryResult>;
  myInvites(): Promise<MyInviteView[]>;
  /** `message`: a few words of your own printed on the invitation (optional); `voice`: a short voice note (M-R212, from uploadVoice) */
  createInvite(email: string, message?: string, voice?: { mediaId: string; seconds: number }, pay?: InviteGiftPay): Promise<CreatedInvite>;
  /** M-R355: Embedded Checkout completed for the gift (NOT_PAID while Stripe is still taking it) */
  confirmInviteGift(sessionId: string): Promise<MyInviteView>;
  /** M-R355: take back an unused invitation; a paid gift comes back as 88 mana */
  cancelInvite(code: string): Promise<{ invite: MyInviteView; manaBack: number }>;

  // Venus — the radio planet (docs/工房とブルーナ_設計.md §9–10)
  radioHome(): Promise<RadioHome>;
  /** the booth: Bluena's songs that may go on air (Bluena = the DJ's USB stick) */
  radioDeck(): Promise<RadioDeckSong[]>;
  /** "radio / DJ OK" on one of your songs */
  setSongRadio(songId: string, allow: boolean): Promise<{ allowRadio: boolean }>;
  /** the recording of a show (POST /media/show) */
  uploadShow(blob: Blob): Promise<{ id: string; url: string }>;
  createRadioShow(body: CreateRadioShowBody): Promise<RadioShowView>;
  /** your shows = Bluena's Venus folder */
  myRadioShows(): Promise<RadioShowView[]>;
  /** someone's booth: their public shows back home after 88 hours on the air (M-R208) */
  radioHostShows(hostId: string): Promise<RadioShowView[]>;
  publishRadioShow(id: string, on: boolean, scope?: WorkScope): Promise<RadioShowView>;
  removeRadioShow(id: string): Promise<void>;
  radioShow(id: string): Promise<RadioShowView>;
  startRadioLive(body: StartRadioLiveBody): Promise<RadioLiveView>;
  radioLive(id: string): Promise<RadioLiveState>;
  setRadioNow(id: string, now: RadioNowBody['now']): Promise<RadioLiveView>;
  endRadioLive(id: string): Promise<RadioLiveView>;
  radioMessage(id: string, body: RadioMessageBody): Promise<RadioMessageView>;
  hideRadioMessage(liveId: string, messageId: string): Promise<void>;
  reportRadio(body: RadioReportBody): Promise<void>;
  /** M-R236: your ★ / marks on everything, and your names for ♠♦♥♣ */
  itemMarks(): Promise<ItemMarksView>;
  /** M-R236: one item's ★ (0–3) and mark (no ★ and no mark = cleared) */
  setItemMark(body: SetItemMarkBody): Promise<ItemMarkView>;
  setMarkNames(body: MarkNamesBody): Promise<MarkNames>;
  /** M-R237: Bluena's works across the planets (newest first), filtered by planet / ★ / mark / words */
  findWorks(f: FindWorksQuery): Promise<FoundWork[]>;
  /** R18: Bluena's room (the calm bar), ふくろの魔法's tiers and plan, a notice for {bati} to say once */
  storage(): Promise<import('@obolo/shared').StorageView>;
  /** R18: the yes to a ふくろの魔法 tier at the price {bati} said (a full month now) */
  expandStorage(gb: number, confirm: { id: string; price: number }): Promise<import('@obolo/shared').StorageExpandResult>;
  /** R18: 「ふくろの魔法をやめて」 (ends at the month's end) */
  cancelStorage(): Promise<{ cancelled: boolean; view: import('@obolo/shared').StorageView }>;
  /** R18: {bati} said the notice */
  storageTold(what: import('@obolo/shared').StorageSay): Promise<void>;
  /** R18: Bluena's 〔消す〕 — the work, its tries and its files */
  removeWork(kind: string, id: string): Promise<import('@obolo/shared').RemoveWorkResult>;
  /** M-R237: a thread's past talk as days (newest first), filtered by ★ / mark / words */
  findTalkDays(f: FindTalksQuery): Promise<TalkDayView[]>;
  /** M-R213: 〔見えなくする〕 a stranger's planet work, for you only (kept on the server) */
  hidePlanetWork(kind: PlanetWorkKind, id: string, on: boolean): Promise<{ hidden: boolean }>;
  /** M-R213: 〔通報〕 a stranger's planet work */
  reportPlanetWork(kind: PlanetWorkKind, id: string, body: PlanetWorkReportBody): Promise<void>;
  /** 02 §2 (M-R288): a Mercury song opened — sound, jacket, title, timed lyrics */
  planetSong(id: string): Promise<PlanetSongView>;
  /** 2-4 / 2-5 じぶんの空: the continents and your five */
  continentSky(planet: HomePlanet): Promise<ContinentSkyView>;
  /** ☆ one continent (409 FULL when five: swap with `slot`) */
  continentFavourite(planet: HomePlanet, key: string, on: boolean, slot?: number): Promise<{ favourites: FavouriteSlots }>;
  /** 〔🔍 大陸をさがす〕 (best first, the same score at random; `count` = public works drifted there) */
  continentSearch(planet: HomePlanet, q: string, tag?: string | null): Promise<ContinentView[]>;
  /** 〔✈ 旅〕 six unseen continents first (M-R312) */
  continentTravel(planet: HomePlanet, n?: number): Promise<ContinentView[]>;
  /** 降りる: the continent and the works drifted there */
  continentLand(planet: HomePlanet, key: string): Promise<ContinentLandingView>;
  /** landed (the seen record) */
  continentVisit(planet: HomePlanet, key: string): Promise<{ ok: true }>;
  /** ☆ a work into Bluena (M-R309) */
  savePlanetWork(kind: PlanetWorkKind, id: string, on: boolean, trip?: { planet: HomePlanet; lane: import('@obolo/shared').TripLane }): Promise<{ saved: boolean }>;
  /** client 2026-12-13 (旅): played to TRIP_WATCHED_SHARE — its trip slot frees up (it stays in Bluena) */
  /** 旅 (polish round 2): taken, nothing chosen, faded away — passed (a mild no: not offered on your trips for a while) */
  passTripWork(kind: PlanetWorkKind, id: string, trip: { planet: HomePlanet; lane: import('@obolo/shared').TripLane }): Promise<{ passed: boolean }>;
  watchedPlanetWork(kind: PlanetWorkKind, id: string): Promise<{ freed: boolean }>;
  /** M-R258 星のホーム: own forever / dachi and 推し 88 hours / a few strangers far (none under 15) */
  planetHome(planet: HomePlanet): Promise<PlanetHomeView>;
  /** 04 §3: a person's past works on a planet for their profile (yourself, a dachi, a 推し you may see) */
  planetPerson(planet: HomePlanet, id: string): Promise<PlanetPersonView>;
  /** 旅 (client 2026-12-13): the three lanes — いま流行り / あなたにおすすめ / まだ知らない人 */
  planetTrip(planet: HomePlanet): Promise<import('@obolo/shared').PlanetTripView>;
  /** client 2026-12-13 (ポーチ, design/pouch/DESIGN.md): the pouch — what is in it, your private 売上, the last moves */
  pouch(): Promise<import('@obolo/shared').PouchView>;
  /** 〔8円で観る〕 (confirm: the first time's yes, remembered) */
  pouchBuy(kind: PlanetWorkKind, workId: string, confirm?: boolean): Promise<import('@obolo/shared').PouchBuyResult>;
  /** testers: a gem's worth into the pouch with no money */
  pouchTestCharge(gem: 'gem88' | 'gem888' | 'gem8888'): Promise<import('@obolo/shared').PouchView>;
  /** the maker's PRIVATE 売上 page */
  pouchSales(): Promise<import('@obolo/shared').PouchSalesView>;
  /** the maker: on sale (8 yen) / free */
  pouchSetPrice(kind: PlanetWorkKind, workId: string, paid: boolean): Promise<{ price: number }>;
  /** a tester's own 〔ポーチ〕 */
  testerPouch(on: boolean): Promise<Me>;
  /** testers only, until the real 「保護者の同意」 flow exists: set or clear one's own guardian consent */
  pouchTestGuardian(on: boolean): Promise<import('@obolo/shared').PouchView>;
  /** M-R352 (D04-S007): the one who invited you — name, space look, note (null: nobody) */
  inviter(): Promise<import('@obolo/shared').InviterView | null>;
  /** client 2026-12-03: find the hands of your and your inviter's MV pose cut-outs made before (the pompoms); counts looked at */
  mvHands(): Promise<{ me: number; inviter: number }>;
  /** M-R352: the owner changes who may see a work (from the profile) */
  setWorkScope(kind: PlanetWorkKind, id: string, scope: WorkScope): Promise<{ kind: PlanetWorkKind; id: string; scope: WorkScope }>;
  /** opened now (the next visit sparkles what came after); answers the visit before */
  planetHomeVisit(planet: HomePlanet): Promise<{ lastVisitAt: string | null }>;
  /** 並べかえ: your own works in your place */
  planetHomeOrder(planet: HomePlanet, ids: string[]): Promise<{ ids: string[] }>;
  /** 外す: your own work back into Bluena only */
  planetHomeTakeOut(planet: HomePlanet, id: string): Promise<void>;
  /** M-R263: what {bati} can change (the registry in @obolo/shared changeables) — read all, set one (keeps what it was) */
  changeables(): Promise<Record<string, string>>;
  setChangeable(id: string, value: string): Promise<ChangeResult>;
  /** M-R262: your record's colour on a planet home (Saturn) */
  /** 推し: who you follow (dachi marked, in by themselves) */
  oshiList(): Promise<HomeOshi[]>;
  /** 〔推す〕 / 外す (a dachi cannot be taken out) */
  setOshi(userId: string, on: boolean): Promise<HomeOshi[]>;
  /** 〔ブルーナにしまう〕 someone else's song (a Mercury post) */
  keepInBluena(postId: string, on: boolean): Promise<{ kept: boolean }>;
  /** Bluena 〔しまった作品〕: your kept works (links) */
  bluenaKept(): Promise<BluenaKeptView[]>;
}

/** the Moon DJ booth's prefs on the wire: the mode, finished lessons, best stars per challenge, the day {bati} last offered one */
export type DjBoothPrefsWire = { mode: 'easy' | 'normal' | 'pro'; done: number[]; stars?: Record<string, number>; asked?: string | null };

/** client 2026-12-13: the viewer's 「チャットの演出」 (GET /me/chat-style) */
export interface ChatStyleView {
  style: 'live' | 'brush' | 'anime' | 'divine' | 'manga';
  owned: ('divine' | 'manga')[];
  poses: Partial<Record<'divine' | 'manga', Partial<Record<1 | 2 | 3, string>>>>;
  /** still being painted */
  painting: Partial<Record<'divine' | 'manga', boolean>>;
  /** what 〔ポーズを描きなおす〕 would be: none, a free retry, a repaint at cost (a new look) */
  redo: Partial<Record<'divine' | 'manga', 'none' | 'retry' | 'repaint'>>;
  price: Record<'divine' | 'manga', { buy: number; repaint: number }>;
}
