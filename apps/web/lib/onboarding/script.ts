/**
 * Story script engine types. The scripts themselves (day1.ts, later day2.ts …) are plain data so the
 * wording, order and motions can be changed without touching the player.
 *
 * Text placeholders: {name} = the name the visitor told OBOLON, {inviter} = who invited them, {age} = times round
 * the Sun, {neo} = the name in the society (since M-R350 the day-1 name), {food} = the favourite food, {bati} = the Bati's name.
 */
import type { MotionId } from './media';
import { batiLine } from './batiLine';
import { bati2Line, isRealInviterName, NO_INVITER_NAME } from '@obolo/shared';

export type Speaker =
  | 'MONBAN'
  | 'OBOLON'
  /** M-R458: both say the line at once (name plate with both names; both takes layered — lib/story/lineVoice) */
  | 'OBOLON・KIMORIN'
  /** M-R458 (D07V-S002): KIMORIN dubs the gorillas word for word; the three say 「金星サーフィンだ。」 together */
  | 'ボスG・KIMORIN'
  | 'ロングG・KIMORIN'
  | 'ハットG・KIMORIN'
  | 'ボスG・ハットG・ロングG'
  | 'KIMORIN'
  | 'たこ焼きブラザー'
  | 'たこ焼きシスター'
  | '大根カイザー'
  | 'フリージー'
  | 'ヒポキン'
  | 'ロングG'
  | 'ハットG'
  | 'ボスG'
  | 'バティ'
  /** 半月編 (P06): the second companion {bati2} — the script's speaker 「{bati2}」; its name plate is its own name */
  | 'バティ2'
  | 'うんちピンポンくん'
  | 'コロリン'
  /** Pluto's resident since M-R341 (Uranus's before: M-R195, the client's own design) */
  | 'クロコパトラ'
  /** Neptune's resident (M-R341; the client's picture, onboarding/onimonk.webp) */
  | 'オニモンク'
  /** the seven Sushimon who board the rocket on day 3 (M-R336, D04-S002b; onboarding/sushi-<key>.webp) */
  | 'サーぽん'
  | 'ガリみ♡'
  | 'えびすけ'
  | 'ウニまる'
  | 'いかチョロ'
  | 'しゃりお'
  | 'かにぶぅ'
  /** M-R407: a ダチ on the Moon from day 2 (D03-S008); the {inviter} when nobody invited you (or an ad's invitation) */
  | 'MIKIE⭐︎DRILL'
  /** M-R407: ミサコ・ハードトランス, MIKIE's mother, KIMORIN's grandmother — Mars's resident and its MV (day 6) */
  | 'MISAKO⭐︎'
  /** the one who invited {name}: their words as a text message when they recorded no voice (D04-S005c, M-R343) */
  | '{inviter}'
  /** a voice not seen yet (（声）「おい。」) */
  | '？？？';

/** Synthesised sound effects (lib/story/sfx.ts presets). */
export type SoundFx =
  | 'sparkle' | 'chime' | 'bell' | 'gong' | 'magic' | 'whoosh' | 'pop' | 'boing' | 'knock' | 'ding' | 'heartbeat' | 'blip' | 'thud'
  // recorded-style sounds made for the story (2026-10-25); without their file they fall back to the nearest preset
  | 'gate-close' | 'smoke' | 'rocket' | 'crackers' | 'egg-crack' | 'paper' | 'stamp' | 'footsteps' | 'portal' | 'veil'
  // a planet's arrival fanfare and the riddle-book sting (ACE-Step, 2026-10-27)
  | 'arrive' | 'riddle'
  // the client's own Pinpon 2.5 press (M-R128): it rings on behind the lines and fades on the next tap; muffled from inside the egg
  | 'pinpon' | 'pinpon-muffled'
  // the 'it clicked' sting under a 〔ピンとくる〕 cut-in (synthesised, 2026-10-29)
  | 'pin'
  // day 2 told with pictures (client 2026-11-28, Seed Audio): the whip pan, a glint, the temple's doors,
  // the rocket plaza's reveal, the pillar of light, the starry ceiling, KIMORIN's flight and return, the mana gem, OBOLON
  // leaving, the push into the light
  | 'whip' | 'glint' | 'stone-door' | 'hall-reveal' | 'beam' | 'star-sky' | 'streak-up' | 'zoom-back' | 'gem-hum' | 'dissolve' | 'into-light'
  // the eggs rising out of the Moon temple's water bowl (playtest 2026-11-28)
  | 'water-rise';

/** Picture effects drawn over the background ('fx' steps). */
export type PictureFx =
  /** Saturn: KIMORIN⭐︎'s kororin (a takoyaki with KIMORIN's face) */
  | 'kimorin-kororin'
  /** Saturn: the residents' kororins circle the sky as a ring */
  | 'ring'
  /** …one falls down to your feet */
  | 'ring-drop'
  /** …and gets a ☆ (the count is never shown) */
  | 'ring-star'
  /** M-R218: the broken shell glows, gathers and becomes a small egg on the altar (over the chat; shapes, no art) */
  | 'shell-egg'
  /** SYS-S003: the grown egg on the altar, glowing (shapes, no art); -choose: the moon's and the sun's light take turns; -moon / -sun: the chosen light soaks in */
  | 'grown-egg'
  | 'grown-egg-choose'
  | 'grown-egg-moon'
  | 'grown-egg-sun'
  /**
   * D04-S007 (M-R366): the Moon home's top bar as it will be — the {bati}・ダチ banner and, at its right, the small
   * オボロカード button glinting (OBOLON 「ここのボタンで、、、読み込める。」)
   */
  | 'card-button';

export type Step =
  /**
   * Play a motion once. Cannot be skipped; the last frame stays on screen afterwards.
   * `captions` appear on top while it plays (seconds from the start of the motion; no tap needed).
   */
  /** bgmAt: the music changes at a moment of the motion (MONBAN steps out of the smoke ~7 s in: QA 7 U1) */
  | { t: 'video'; motion: MotionId; captions?: TimedCaption[]; bgmAt?: { track: string; at: number }; /** cut short: the film stops at this second of the file (on that frame) and the next step runs */ until?: number; /** started partway in: from this second of the file */ from?: number; /** client 2026-12-02: it dissolves in over the motion on screen for this many seconds (instead of a cut) */ xfade?: number }
  /** Switch background music (crossfade). null = fade out. Continues immediately. */
  | { t: 'bgm'; track: string | null; /** null + fade: a slow fade-out over this many seconds */ fade?: number; /** start it this many seconds later (the story goes on meanwhile; a later music step cancels it) */ after?: number }
  /**
   * Play a motion once IN THE BACKGROUND and continue immediately, so the dialogue can be read while
   * it plays. `then` motions follow automatically when it ends; the last one holds its final frame.
   * Still unskippable: there are no controls, the dialogue just runs on top of it.
   */
  | { t: 'bgvideo'; motion: MotionId; then?: MotionId[]; /** playback speed of the motion and its chain (1.1 = 10 % faster) */ rate?: number; /** from a still: it dissolves into the motion over this many seconds (instead of a cut) */ dissolve?: number }
  /**
   * Show a character image (transparent PNG/WebP in public/onboarding, e.g. "kimorin-1") standing in
   * front of the background motion; it stays until the next sprite step, null, or a blocking video.
   */
  | { t: 'sprite'; image: string | string[] | null; /** client 2026-12-02: two side by side, both kept on screen while one speaks (no close-up of the speaker alone; a 〔カメラ〕 step pushes in) */ together?: boolean }
  /** Still background image (public/onboarding/<image>.jpg) for scenes without a motion yet. */
  /** fade: seconds to cross-fade from the still before (it stays underneath meanwhile), e.g. OBOLON's eyes narrowing (QA 9 R23) */
  /** shot: a still-based cut (lib/onboarding/shots.ts SHOTS) — the camera moving on the picture, cut-outs on it, light effects */
  /** clear: the lines on screen go (a new place: they would hang over the cut, as a video's start clears them) */
  | { t: 'still'; image: string; fade?: number; shot?: string; clear?: boolean }
  /**
   * Saturn: the story's kororin lesson on top of the real world (ころりんぱ) — listen, drop your own voice
   * to your own room (or skip), the sister's sunset kororin. Saves answers.f_d04_kororin (try/skip).
   */
  | { t: 'saturn' }
  /** Venus (day 7, draft 21): the easy DJ — practice rhythm → your song, a kororin at the seam, 〔🎤 見せる〕. Saves answers.f_d07v_show (send / keep). Not on the first journey any more (M-R208). */
  | { t: 'venus' }
  /** Show what was made: the MV on Mars's big screen, … (tap to continue). */
  | { t: 'made'; what: 'mv' | 'film' }
  /** the days-after-joining makers and KIMORIN's three lines (components/lap2/L2Step.tsx; M-R408 removed the second journey's screens); what they decide joins the answers */
  | { t: 'l2'; what: import('./lap2').L2What; /** client 2026-12-03: days 8–10's first book / game / goods flies to its planet for real (lib/onboarding/storyFlight.ts) */ fly?: 'planet' }
  /** a song played whole over a poster with its lines (L2-MARS-S001 『MIKIE⭐︎ドリル』, M-R134); 〔スキップ〕 at the corner */
  | { t: 'song'; /** M-R407: 'misako' — MISAKO⭐︎'s new MV on Mars (D07-S002; a placeholder until it is made: MISAKO_MV) */ id: 'mikie-drill' | 'misako'; /** M-R401 (D07-S002): the first viewing on the town screens has no 〔スキップ〕 */ noSkip?: boolean; /** M-R411 (D07-S002): only the chorus (MISAKO_SABI_SECONDS) — the whole MV is watched in her theater (D07-S003) */ sabi?: boolean }
  /**
   * An MV as painted still cuts on the song's clock (M-R358; lib/onboarding/mv/<id>.json, components/story/MvPlayer.tsx):
   * BGM stops, the MV covers the screen with 〔スキップ〕; at its `hold` cut the step ends and the story goes on over the
   * last picture while the song plays out. Started again from its start when the story is reopened here.
   */
  | { t: 'mv'; id: import('./mv').MvId }
  /** waits until the MV's song has ended (at once if it has, or was never heard); the last picture stays */
  | { t: 'mvend' }
  /** 〔💬 バティに聞く〕: the chat with Bati (D03-S008 first, later on the Moon); `first` shows the how-to and the free first picture */
  | { t: 'batitalk'; first?: boolean; /** client 2026-12-02: {bati}'s first bubble in the chat, said aloud (its manner; names filled) */ opening?: string; /** Obolo Order (L2 Moon, M-R166): 〔📖 記す〕 under answers */ spell?: boolean }
  // --- the stage's directions (production UI 3, 2026-10-15) ---
  /** 〔カメラ：寄る／引く／揺れ〕 on the background; `focus` = where it moves in ("50% 30%") */
  | { t: 'cam'; move: 'in' | 'out' | 'shake'; focus?: string }
  /** 〔表情：驚き〕 a character's expression (its picture name on stage) */
  | { t: 'face'; who: string; expr: string }
  /** 〔カットイン：MONBAN〕 */
  | { t: 'cutin'; who: string }
  /** 〔ピンとくる〕 (client 2026-10-29): a wide picture flashes across the screen with its sound, then the story goes on by itself */
  | { t: 'spark'; image: string; sound?: SoundFx }
  /** 〔登場：煙〕 the "appearance" pattern: smoke wells up, the character stands there (added to the cast) */
  | { t: 'enter'; who: string; fx?: 'smoke' | 'light' }
  /** the one on stage fades away into soft light, mysteriously (client 2026-10-29: OBOLON leaving for the Moon); waits for it */
  | { t: 'vanish'; s?: number }
  /** 〔移動：惑星到着〕〔テロップ：到着〕 the "arrival" pattern: the new place fades in under a title (tap) */
  | { t: 'arrive'; image: string; caption: string }
  /** Day 1: the seal glows, the envelope bursts into light, the invitation card rises (words set in code) */
  | { t: 'invitation'; /** the motion before ends on the blank card: the words just seep in */ fromMotion?: boolean }
  /** gold motes drifting up (0 = none; at most 150) */
  | { t: 'motes'; count: number }
  /** Fade the whole screen to white (~3 s), then continue; the next still/motion fades in from white. */
  | { t: 'whiteout' }
  /** Let a moment play before the next step (e.g. the Earth comes up before KIMORIN gasps). */
  /** keepChat: the line before stays on screen meanwhile (a silent reaction to it, QA 10 R29) */
  | { t: 'wait'; s: number; keepChat?: boolean }
  /** Cut to a black screen (until the next motion appears) and continue immediately. */
  /** fade: seconds to darken (〔暗くフェード〕), the story waits until it is black (QA 12 R39); none = a cut (〔暗転〕) */
  | { t: 'black'; fade?: number }
  /** a foreground over the background motion (lib/onboarding/shots.ts FOREGROUNDS; null takes it away) */
  | { t: 'fore'; layers: string | null }
  /**
   * Start a looping background motion and continue immediately. `mode` 'mirror-xfade' (client playtest 2026-11-30: the
   * seam of MONBAN's loop jumped): each pass dissolves into the next over `xfade` s (default LOOP_XFADE, very short),
   * every other pass mirrored left to right (lib/onboarding/dualVideo.ts); `rate`: its speed (1 = as made).
   */
  | { t: 'loop'; motion: MotionId; mode?: 'cut' | 'mirror-xfade'; rate?: number; xfade?: number }
  /** テロップ: a short line in the middle of the screen (e.g. "MONBANが現れた"). Never spoken. Tap to continue. */
  /** a title; `when`: only if that story value is there (e.g. the inviter's words) */
  | { t: 'caption'; text: string; when?: 'inviterMessage'; /** client 2026-12-02: a bond (「{inviter}と、ダチになった」): a glowing telop in the middle */ bond?: boolean }
  /** 〔画面：…〕 a short guidance note about how something works (e.g. the riddle book). Tap to continue. */
  | { t: 'notice'; text: string }
  /** Character line. Tap to continue. */
  /**
   * A luxury film (M-R90, client 2026-10-26): silent parts played one after another with the film's sound on
   * the music channel; 〔スキップ〕 at the corner; once watched (or skipped) it does not play again.
   */
  | { t: 'film'; id: string; parts: number }
  | {
      t: 'say';
      who: Speaker;
      text: string;
      /** whose voice speaks it, when the name on screen hides them (「？？？」) */
      voice?: Speaker;
      /** {bati}'s line voiced at once in its own voice, as said on screen (its name, {name}, its manner): batiSays */
      live?: boolean;
      /** once shown and spoken, the line goes on by itself when the background motion (and its chain) has ended — day 1's
       * 「oboloとは、、、」 into the dark (client 2026-11-29); a tap still goes on at once */
      afterVideo?: boolean;
      /**
       * M-R421 (the first Saturn's play): said over the play — the home stays in front and keeps taking touches, and the
       * line goes on by itself after a while (no tap). The handoff's cut-in band; for now the line's usual box.
       */
      play?: boolean;
      /** must be heard: a tap while its voice plays does nothing until it ends (client 2026-11-28 — every other line is let go on a tap; lib/onboarding/tap.ts). No line is marked (client 2026-11-29: the old `hold` lines go on too) */
      listen?: boolean;
      /** the speaker's picture for this line by hand ('stand' = the standing picture, facing us) instead of one picked from the words */
      expr?: string;
      /** the speaker's picture mirrored for this line (a pose that would face away from the one they talk to) */
      flip?: boolean;
      /** the directed scene (docs/story-direction.md): the shot by hand — 'wide' | 'two[:WHO]' | 'mcu' | 'reaction[:WHO]' | 'push' | 'punch' */
      shot?: string;
      /** the directed scene: a move by hand — 'enter-left' | 'enter-right' | 'exit-left' | 'exit-right' | 'turn' | 'lean' | 'hop' | 'step-back', optionally ':WHO' */
      move?: string;
      /** the music's level while this line is on screen (0–1 of the mix; instead of the usual dip under a voice): a line that must be heard clearly over loud music */
      duck?: number;
      /**
       * M-R350 (client 2026-11-29): a line with the member's name that is said only in its own voice — the first {name}
       * line after the 'name' step is voiced at once (POST /voice/lines/now); not ready within 5 s, the line is skipped
       * (words and voice). Without the flag such a line plays its fixed words meanwhile (LineVoice.urlsOf).
       */
      needsVoice?: boolean;
      /**
       * Story plan WP0 → WP5 (M-R487, the 88-yen stretch): the words come out slowly, one letter at a time at a fixed slow
       * pace, whether or not the voice is there. Unset: the usual reveal.
       */
      slow?: boolean;
    }
  /**
   * Story plan WP0 → WP1 (M-R454, 錬成陣): the member draws a circle with a finger to cast the magic the cards spell
   * (replaces the spoken 「はい」 and 〔使う〕〔やめる〕). Saved under `key` as 'cast' (or 'cancel' when 〔やめる〕 goes back
   * to the cards: then `cancel` is the label to jump to). `fizzle`: the circle is drawn but the magic does not answer
   * (M-FAST-S003, M-R475–M-R477) — saved as 'fizzle'. Two misses → the circle draws itself (RenseiCircle's assist).
   * Until WP1's RenseiCircle lands, the player casts at once (saves 'cast' / 'fizzle') so the days stay playable.
   */
  | { t: 'cast'; key: string; magic: string; cancel?: string; fizzle?: boolean; /** 半月編 (P06 note 8): the 中級 circle shines silver */ tone?: 'silver' }
  /**
   * 半月編 H2 (P06, M-R494 / M-R502): a 中級 making of the tutorial (components/half/HalfMake): the art (HALF-S003), the
   * movie and its one or two cuts (HALF-S005), the book (HALF-S007) — each made once, charged as usual (the server's
   * HalfMakeService); 'learn' tells the server the magic is learned (POST /me/half/learned/:n). Results go to answers.
   */
  | { t: 'halfmake'; what: 'art' | 'movie' | 'cutpick' | 'cutangle' | 'cuts' | 'bookbase' | 'book' | 'bookpick' | 'bookpage' | 'learn'; n?: number }
  /**
   * 半月編 H3 / H4 (P06, M-R494 / M-R495): the 中級 voice (the three seeds, the seed's pick, the kororin read with a
   * feeling), song (the compass, the 20-second song) and radio (the two songs joined on the beat) — components/half/
   * HalfSound. `lines`: {bati2}'s guide lines the screen shows with its steps (the radio). Results go to answers.
   */
  | { t: 'halfsound'; what: 'seeds' | 'seedpick' | 'speak' | 'compass' | 'song' | 'radio'; lines?: Step[] }
  /**
   * Story plan WP0 → WP5 (M-R473): a long piece of music the client supplies, started here and left playing under the
   * story (the voices duck it) for up to `s` seconds or until a later 'track' with src null. A missing file is silent.
   */
  | { t: 'track'; src: string | null; s?: number; duck?: number }
  /**
   * M-R456 (D04-S004 声のたね): the voice seed screen (components/story/VoiceSeed) — the preparation card, the quiet check,
   * the twelve cards read aloud karaoke-like (①〜⑫: cards, not speakers), the seed sprouting. Saves `key` = done / later and
   * the kept takes' media ids under `${key}_cards`. The {bati} lines are the screen's (said in it, not as steps).
   */
  | {
      t: 'voiceseed';
      key: string;
      /** none: the same as day 3's (lib/onboarding/voiceSeed VOICE_SEED) */
      cards?: { t: 'say'; who: string; text: string }[];
      lines?: { prep: { t: 'say'; who: 'バティ'; text: string }; noisy: { t: 'say'; who: 'バティ'; text: string }; far: { t: 'say'; who: 'バティ'; text: string }; done: { t: 'say'; who: 'バティ'; text: string } };
    }
  /** M-R422: {bati}'s warp (the right-bottom {bati}'s own warp, unchanged) — a flash into `to`'s light, then on */
  | { t: 'warp'; to: 'moon' }
  /** story plan WP3 (M-R478, D07-S007): the spellbook opens by itself on its golden, unreadable last page (GoldenPage, big) — `open: false` closes it */
  | { t: 'golden'; open: boolean; /** 半月編 HALF-S010 (M-R500): half of its pattern almost turns into letters, wavering */ half?: boolean }
  /** 半月編 HALF-S010 (H6): the moon in the member's mana gem fills to `to` (art half-gem-moon-phases-1) */
  | { t: 'moongem'; to: 'new' | 'half' | 'full' }
  /** 半月編 HALF-S010 (H6): the spellbook opens by itself — each of the eight pages' lower half in silver letters (`open: false` closes it) */
  | { t: 'silverbook'; open: boolean }
  /**
   * 半月編 H5 (HALF-S008 / HALF-S009, components/half/HalfGameCraft): the 中級 game or craft made from the answers saved under
   * `answers` (game: [world, mode]; craft: [what, animal]) — paid with the 〔使う〕 just said (HALF_MAKE_MANA, the server's
   * quote), made once (no remake). Game: its card, then the member's own songs played as a rhythm game (stage 1 the first
   * trip's song, stage 2 the 中級 one); craft: the item turning with no background, then 〔マイショップに並べる〕. When it
   * is done the magic is marked learned (POST /me/half/learned/:n) and `key` keeps 'made' (else 'failed').
   */
  | { t: 'halfwork'; what: 'game' | 'craft'; key: string; answers: [string, string] }
  /**
   * Story plan WP4 (M-R460, M-FAST-S002): the fast-forward through Pluto, Neptune and Uranus — plays by itself (no taps,
   * no skip; components/story/FastForward, cuts in lib/onboarding/fast.ts), then the story goes on.
   */
  | { t: 'fast' }
  /**
   * Story plan WP5 (D08-S002, M-R455・M-R462・M-R469(4)): the mana table over the talk — the magics that use mana (art /
   * song / movie / book / game) with their mana now, and about how many of each 88 mana makes. open: false takes it away.
   */
  | { t: 'manatable'; open: boolean }
  /** A single button the visitor must press ("封を開く"). */
  | { t: 'action'; label: string }
  /**
   * Several buttons. The answer is saved under `key`; `goto` jumps to a label. `prompt` is shown above
   * the buttons (a confirmation, e.g. "この姿と名前を…保存します").
   */
  | { t: 'choice'; key: string; options: { label: string; goto?: string; /** M-R403 (〔使う〕 of a magic that uses mana): no mana left → this label instead */ short?: string }[]; prompt?: string; /** answered by voice (big 〔🎙〕, ⌨ in the corner: M-R169) */ voice?: boolean; /** answered by tapping a picture of each option (the eggs: client 2026-10-29) */ pics?: string[]; /** review pass 1 (voice): one of `words` must be heard, else {bati}'s `again` and the mic again (「月にワープ」) */ must?: { words: string[]; again: string } }
  /** Name input (Day 1: creates the account from the invitation). */
  | { t: 'name'; placeholder: string; submit: string }
  /** Day 1: how many times you went round the Sun (age, optional). 「言わない」 jumps to `skip`. Saved as answers.age. */
  | { t: 'age'; skip: string }
  /** Day 2: the name as an OBOLO NEO ({neo}); it becomes the display name. */
  | { t: 'neoname'; placeholder: string; submit: string }
  /** Day 1: the eight riddle cards rise in a ring, 1・7・8 get their words, and they become the riddle book. */
  | { t: 'riddles' }
  /**
   * The riddle book opens and card `n` gets its words (day 3: 2 「Obolo Orderは全員……」). `open`: its
   * answer opens too (day 7 at the Sun: 2 「DJ」, 1 「oboloは、町の名前」, 4 「ナガレ」).
   */
  | { t: 'seal'; n: number; open?: boolean }
  /**
   * The space ticket with its four stamp slots; `stamp` presses that planet's stamp, `flip` shows the star map on the back
   * (both wait for a tap). With neither it is the scene itself — `dest` its 本日の目的地 — and stays until the next scene.
   */
  /**
   * `unlock` (M-R341, with `flip`): on the star map the lock of that outer planet comes off (Pluto day 8, Neptune day 9,
   * Uranus day 10 — the ones before it are open already); 'all' = every star open and gold (the Eclipse day)
   */
  | { t: 'ticket'; stamp?: 'saturn' | 'jupiter' | 'mercury' | 'mars' | 'venus' | 'pluto' | 'neptune' | 'uranus'; flip?: boolean; dest?: string; unlock?: 'pluto' | 'neptune' | 'uranus' | 'all' }
  /**
   * Bluena projects (open) or closes the square screen: MONBAN at the HQ gate. `image` (M-R352): the planet seen on the
   * Moon workshop's white wall instead (its still: the residents speak 「スクリーンの中」)
   */
  | { t: 'screen'; open: boolean; image?: string }
  /** A sound effect (synthesised). Continues immediately. */
  /** after: seconds later (the story goes on meanwhile), to land on a moment of a shot */
  | { t: 'se'; sound: SoundFx; after?: number }
  /** A picture effect over the background (null = clear). Continues immediately. */
  | { t: 'fx'; fx: PictureFx | null }
  /** Ends the day here (「やめておく」, Day 2). The next visit starts again at the label `resume`. */
  | { t: 'pause'; resume: string }
  /** Choose one of the eight OBOLO NEO forms (Day 3). Saved on the account. Fallback for 'look'. */
  | { t: 'neo' }
  /**
   * Day 2 (D03-S004): the photo into the bowl of water → `ask` (OBOLON's 「何の動物に、アレンジする？」) answered by voice →
   * `spell` ({bati}'s 「いくよ、{name}！」 as the magic goes into the water) → the four looks → choose one (LookMaker).
   */
  | { t: 'look'; ask?: ScriptLine; spell?: ScriptLine }
  /**
   * D03-S004 (client 2026-11-30 / 12-01; shared lookGacha.ts): one's own space look as a planet gacha
   * (components/look/LookGacha) — the selfie on the bowl's water (`camera`, an in-app front camera only; no photo may be
   * used, or the camera is refused: the look in words, `noCamera` / `words`) → the favourite colour (glowing orbs,
   * `colour`) → the favourite planet (a carousel with its 8 silhouettes, `planet`) → `spell` while the water paints all
   * 8 of the planet (client decision 2026-12-01; each comes out as it is ready) → `pick`: the 8-way choice, a tap shows it
   * larger, 〔この姿にする〕 is the look (no re-roll), confirmed at once ({mana_fix}; the film of the bowl, the look full screen). Saves look, f_d03_photo, f_d03_card,
   * f_d03_colour, f_d03_planet, f_d03_pulls.
   */
  | { t: 'gacha'; camera: ScriptLine; noCamera: ScriptLine; words: ScriptLine; colour: ScriptLine; planet: ScriptLine; spell: ScriptLine; pick: ScriptLine }
  /**
   * D03-S005b / D03-S004 (M-R334; shared lookSteps.ts): a look changed step by step — say how to change it from the look
   * it has now (client 2026-11-29: the look a hologram over the water bowl, one OBOLON bubble, the fixed mic, ⌨ beside it,
   * 「参照画像を見せる」 → which part of it; `example` is no longer shown); each step takes {mana_step} from the gem and
   * LOOK_STEP_MAX (4, M-R364) steps: no count at first, then a small 「あと3回」「あと2回」「あと1回」 at the screen's edge
   * (`counter` names what it counts, for screen readers); after every step the choices `ok` (decide) / `more` (again);
   * after the 4th only `ok` is left and `limit` (OBOLON 「、、、今日の魔法は、ここまでだ。」) is said. `spell`: {bati}'s line as it casts.
   * Saves f_bati_evolve / f_d03_change (the steps used) and the picture (components/look/LookSteps).
   */
  | { t: 'evolve'; who: 'bati' | 'self'; counter: string; ok: string; more: string; limit: ScriptLine; spell?: ScriptLine; example: string }
  /** The favourite food → the Bati (Day 2: the food is given to the egg on the altar). */
  | { t: 'egg'; submit?: string }
  /** The egg hatches (the Bati image is generated meanwhile). */
  | { t: 'hatch' }
  /** Name the newborn Bati. */
  | { t: 'batiname'; placeholder: string; submit: string }
  /**
   * H1 (半月編 HALF-S001): {bati2}'s birth — the favourite animal by voice (the words as said in the bubble, {animal} the
   * name only), the egg chosen before (answers.half_egg) glows and cracks, its four forms float over the water and one
   * is tapped (components/half/Bati2Birth). Saves answers.animal and answers.bati2Image.
   */
  | { t: 'bati2'; mode: 'ask' | 'hatch' }
  /** H1: {bati2}'s name (then the birth is kept: POST /me/half/born) */
  | { t: 'bati2name'; placeholder: string; submit: string }
  /**
   * The Eclipse day (7): the payment (¥88/month, Stripe inside the story). Continues once paid;
   * "もう少し考える" jumps to the `cancel` label.
   */
  | { t: 'order'; cancel: string; /** what MONBAN says when the payment did not go through (D08-S006), shown on the payment screen */ failLine?: ScriptLine }
  /**
   * A handwritten-style letter card. Tap to continue. `to`: the salutation at its top (「{name}へ」), `from`: the sender
   * signed at its foot (「{inviter}」) — the inviter's letter of day 2 (client playtest 2026-11-30).
   */
  | { t: 'letter'; text: string; to?: string; from?: string }
  /**
   * Go to a label by an earlier day's answer (Me.story, e.g. "d1.f_d01_talk"): `cases` maps answers to
   * labels, `otherwise` is the label for anything else (or no answer).
   */
  | { t: 'branch'; key: string; /** value → label; '*' = any non-empty value (M-R403) */ cases: Record<string, string>; otherwise: string }
  | { t: 'label'; id: string }
  /**
   * M-R407 (D06-S006 〔歌ってもらう〕): the KIMORIN⭐︎ version of today's song (f_d06_song_id) is made in the background
   * (POST /compose/songs/:id/feat-kimorin); the story goes on at once and f_d06_feat_ready is set once it is done
   */
  | { t: 'feat'; who: 'kimorin' }
  /**
   * M-R407 (D07-S004): the movie's story around the song — {bati}'s 2–3 plans (lib/onboarding/movieStory.ts) with
   * 〔おまかせ〕〔物語なしで作る〕 (f_d07_story, the plan kept as f_d07_story_plan); `edit`: the chosen plan changed a little
   * by words (f_d07_story_edited)
   */
  | { t: 'moviestory'; edit?: boolean }
  /**
   * 月で作る inside the day (M-R208/M-R210/M-R211, days 3–7): the Moon atelier's one {bati} chat
   * (components/atelier/AtelierChat) opens with `kind` asked at once; what is made comes in as a card and is in Bluena at
   * once. 〔次へ〕 goes on with the story. `lines`: the script's lines that are said inside that chat ({bati}'s questions,
   * the card singing …), word for word, in order, for the atelier to play (it does not take them yet: see the day files).
   */
  | {
      t: 'atelier';
      kind: 'voice' | 'art' | 'song' | 'video' | 'radio';
      lines?: ScriptLine[];
      /**
       * M-R401 / M-R403: the day's first work of this kind flies to its planet by itself (published with planet scope);
       * what was made is told to the story (lib/onboarding/atelierReport.ts: made / none and the branches' flags)
       */
      autoFirst?: boolean;
      /** M-R497 (D06-S006): a song made here is sung at exactly this BPM (135: the post-join intermediate radio mixes it) */
      bpm?: number;
      /** M-R497 (D07V-S003): the radio in four buttons (録音開始 → 左＝コロリン → 右＝水星の曲 → 録音停止), not the DJ booth */
      radio4?: boolean;
    }
  /**
   * D04-S005c (M-R212): the first voice message — the inviter's ダチ thread full screen (components/dachi/DachiThread),
   * 〔あとで〕 at the top. Sending → f_d04_voice_reply = 'reply', 〔あとで〕 → 'later'. `fallback`: shown when there is
   * no thread to open ({inviter}'s 「ようこそ。……」 as a text message, M-R343; the step is not reached when nobody invited).
   */
  | {
      t: 'dachivoice';
      /** shown when there is no thread to open (none since M-R352: the inviter's words are the plaza's 「やぁ！」) */
      fallback?: ScriptLine;
      /**
       * M-R352 / オボロカード: the dachi talk has opened — the story flag DACHI_CHAT_OPEN is set (the card's unlock point).
       * The card itself is introduced later in the scene (M-R356: {bati}'s lines, then 〔オボロカードを見る／あとで〕 → 'obolocard').
       */
      unlock?: boolean;
      /** client 2026-12-02: a telop over the talk as it opens (「一言送ろう」) */
      prompt?: string;
      /** client 2026-12-02: the usual mic (heard words, sent as words) instead of a recorded voice message */
      words?: boolean;
    }
  /**
   * M-R356 (D04-S007): 〔オボロカードを見る〕 — the card sheet (lib/oboloCard/unlock.ts introduceOboloCard, the root
   * layout's OboloCardHost); the story goes on when it is closed.
   */
  | {
      t: 'obolocard';
      /**
       * M-R366 (D04-S007): the small, simple magic card instead of the sheet — {neo}'s space look and the round code;
       * a tap puts it away and the story goes on (f_obolo_card_seen)
       */
      small?: boolean;
    }
  /**
   * D04-S004 (M-R366): the first kororin at the Moon temple's water bowl — a hold-to-record mic; nothing heard → `retry`
   * ({bati}); the words become a kororin made for real (POST /media/voice → its words → POST /saturn/posts, kept for
   * {neo}) that rises over the water like the look's hologram and sings them in {neo}'s own voice (`sing`); then `made`
   * ({bati}) and the magic-light buttons 〔土星に飛ばす〕〔マイレコードに飛ばす〕 (no dachi yet on day 3): it flies for real
   * (POST /saturn/posts/:id/publish with the scope), fades away and OBOLON says `flown[scope]`. Another one from the mic,
   * as often as wanted; 〔次へ〕 goes on. Saves f_d04_colorin, f_send_scope_d04 (planet / mine), f_send_scope_planet /
   * f_send_scope_mine, kororinWords.
   */
  | {
      t: 'bowl';
      retry: ScriptLine;
      sing: ScriptLine;
      made: ScriptLine;
      flown: { planet: ScriptLine; mine: ScriptLine; /** M-R386: to the one dachi / to several */ dachi: ScriptLine; dachis: ScriptLine };
      /** M-R395 (client 2026-12-02): made in {bati}'s chat screen (a 'chatroom' is up), not at the water bowl */
      chat?: boolean;
      /** client 2026-12-03: the first kororin flies to Saturn by itself (no fly buttons); the choice from the second on */
      autoFirst?: boolean;
      /**
       * review pass 1 (script a1c383a6 D04-S004, M-R456): between the first kororin's song and its flight, {bati}'s `ask`
       * lines and 〔声のたねを作る〕〔あとで〕 (saved under `key`: done / later), then the voice seed (`step`)
       */
      seed?: { ask: ScriptLine[]; key: string; step: Extract<Step, { t: 'voiceseed' }> };
      /**
       * M-R497 (D04-S004, client 2026-12-11): {bati}'s praise after the first kororin's song, before `made` and the flight
       * (the voice seed left the first trip: it is the post-join intermediate voice magic now, M-R494)
       */
      praise?: ScriptLine;
      /** M-R497: the small examples shown under the mic until the first kororin is made */
      example?: string;
    }
  /**
   * M-R395 (client 2026-12-02, D04-S003): {neo}'s first Saturn home, up behind the script's lines (lib/onboarding/
   * storyLayers.ts): the first puts it up from black; each sets what it shows or waits for (`pops`: how many kororins
   * to pop on the home, then to hear in the cypher — the script's 6)
   */
  | { t: 'homestage'; stage: import('./storyLayers').HomeStage; pops?: number; /** M-R401: Jupiter / Mercury / Mars the same way (default Saturn) */ planet?: import('./storyLayers').StageHomePlanet; /** M-R421 (skybtn): the line said when the cloud button is not pressed (3 s, then every 8 s) */ nudge?: { t: 'say'; who: ScriptLine['who']; text: string }; /** M-R429 (race / raceland): the telop of the count, e.g. 「蝶をつかまえよう」 (shown with n/pops) */ count?: string }
  /** M-R395 (D04-S004): {bati}'s chat screen from black, up behind the scene's lines (they are its bubbles) */
  | { t: 'chatroom'; fade?: number }
  /**
   * D04-S007 (M-R366): the countdown to the next planet — text only, fading up in the middle 「新しい惑星まで　24:00:00」
   * (unlike days 1–2's), then gliding to the top right, small, where it counts the 24 hours for the rest of the day (the
   * Moon plaza, the chats) and afterwards on the Moon home (components/onboarding/NewPlanetClock). Its first second is
   * kept in the day's answers (WAIT_FROM_KEY): the day's wait counts from it.
   */
  | { t: 'countdown'; text: string }
  /**
   * 星のホーム inside the story (M-R257 / M-R258 / M-R259): the planet home full screen with a scripted place
   * (lib/planetHome/storyHomes) — `takoyaki`: the takoyaki siblings' record (D04-S005), `neo`: {neo}'s record with the
   * inviter's and KIMORIN's kororins falling in (D04-S005c). The visitor touches the rolling kororins; 〔次へ〕 goes on,
   * and on {neo}'s record hearing them all goes on by itself. Nothing is saved.
   */
  | {
      t: 'home';
      /**
       * story 2026-11-27 (M-R330): with the planet's switch on (lib/planetHomes.ts) the step shows the NEW home
       * (components/planetTemplate, lib/planetTemplate/storyCast) — Saturn's two places, and on Jupiter / Mercury / Mars /
       * Venus the resident's place (`host`) and {neo}'s (`neo`). Switch off: only Saturn's steps exist (the home of before).
       */
      // M-R343: days 8–10 too — Pluto / Neptune / Uranus, the resident's place and {neo}'s (new homes only)
      planet: 'saturn' | 'jupiter' | 'mercury' | 'mars' | 'venus' | 'pluto' | 'neptune' | 'uranus';
      place: 'takoyaki' | 'host' | 'neo';
      /**
       * what lets the story go on: 〔次へ〕 (the default), or opening {neo}'s own place (`door`: then 〔次へ〕 appears).
       * `cypher` (M-R366, D04-S003): no words at all, only hands — pop about `pops` kororins, then a hand at ▶; ▶ starts
       * the cypher and the story goes on once about `pops` have sung in it (f_d04_touched, f_d04_cypher)
       */
      until?: 'next' | 'door' | 'cypher';
      /** with `cypher`: how many kororins first (on the home) and then in the cypher (the script's 「6個ぐらい」) */
      pops?: number;
      /** M-R352: today's work is in {neo}'s own place once it was sent (any scope: SEND_SCOPE_FLAGS of the planet) */
      sent?: boolean;
    }
  /** M-R266: choose your kororin (the 8: colour + face) */
  | { t: 'kororin' }
  /**
   * D03-S005 (M-R246 / M-R247; M-R334: after {bati} is born and named — 「{bati}に声を聞かせる」, a tap starts and a tap
   * ends): a big mic in the middle; a light ring around
   * it fills with the length spoken (full at about 10 s). Stopped too soon → `short` (OBOLON 「、、、もう少し、聞かせてやれ。」)
   * and the takes go on (appended). The words heard come out as {name}'s bubble; full → the egg glows and the story goes
   * on. `example`: the small example sentence under the mic. No explanation on the screen (M-R247): a small ⓘ by the mic
   * shows how the voice is used to those who tap it. The recording becomes {bati}'s voice on the server (POST /voice/bati)
   * only with the start-of-app agreement; the demo and the review page record nothing. Saves f_d03_voice.
   */
  | { t: 'eggvoice'; example: string; short: ScriptLine }
  /** remember a flag in the day's answers (saved with the day like a choice): f_ej_heard, f_join … */
  | { t: 'set'; key: string; value: string }
  /** the script scene that starts here (D04-S002 …): shown on the review screen so notes can name it; no effect in play */
  | { t: 'scene'; id: string }
  | { t: 'goto'; id: string }
  /** M-R217: the newborn {bati}'s card in the chat (name, birth date, egg, the food as said, personality, 口ぐせ, intro) */
  | { t: 'baticard' }
  /**
   * M-R387 / M-R388 / M-R389: {bati}'s スペルブック (components/bati/SpellBook; lib/onboarding/magics.ts).
   *  - `learn` (a learning scene, it goes on by itself): the book opens, the carousel glides to that magic's medallion and
   *    it lights; with `glow` (before the book exists: day 3, and day 4's own learning) {bati} only glows.
   *  - `intro` (day 4, D05-S007, the book's first appearance): the book layer over the lines — 'appear' (out of {bati}'s
   *    palm, it opens), 'pages' (サーチ, ボイス written; アート printed in gold), 'absorb' (the art's spell goes into its
   *    page), 'close'. Each but 'close' waits for its moment, then the story goes on with the book still open.
   */
  | { t: 'spellbook'; learn: import('@obolo/shared').MagicId; glow?: boolean }
  /** story plan WP1 (M-R442): `giver: 'obolon'` — OBOLON hands the book over (it comes down to the member, no {bati} palm) */
  | { t: 'spellbook'; intro: 'appear' | 'pages' | 'absorb' | 'close'; giver?: 'obolon' }
  /**
   * SYS-S003: the grown egg's seed said (a sound / a word, the words as said) and the new {bati} born from it — it
   * comes into the chat (POST /me/bati/new, then the hatching). Saves batiImage.
   */
  | { t: 'newbati'; kind: 'sound' | 'word' | 'wish' }
  /**
   * SYS-S003: the new {bati} greets (in its own manner) and asks its role — the script's 〈言い方は、その子の性格で〉
   * lines (not `say` lines: the script keeps them as written text). Saves f_bati_role.
   */
  | { t: 'batirole'; greet: string; /** the 2nd only (M-R230): the 3rd's role comes from its wish */ ask?: string }
  | { t: 'end' };

/** a line kept in a step for the screen that step opens to say (the look, the atelier): the script's words as written */
export interface ScriptLine {
  t: 'say';
  who: Speaker;
  text: string;
}

export interface TimedCaption {
  text: string;
  /** seconds into the motion */
  from: number;
  /** seconds into the motion; omitted = until the motion ends */
  to?: number;
}

export interface StoryVars {
  name: string;
  /** H1 (半月編): the animal {bati2} was born of ({animal}) — its name, tone and picture: bati2 / bati2Tone / bati2Image below */
  animal?: string;
  /** The inviter's own words on the invitation ({inviter_message}); empty = not shown. */
  inviterMessage?: string;
  /** M-R352 (D04-S007): the inviter's own space look, walking across the Moon plaza (the '@inviter' sprite) */
  inviterLook?: string;
  /** client 2026-12-03: the inviter seen from behind (GET /me/inviter back) — the '@inviter-back' layer of a shot (the walk to the rocket) */
  inviterBack?: string;
  /** M-R398 (client 2026-12-02): the Saturn MV's cut-outs — the member's own poses and their inviter's (none: the MV alone) */
  mvPoses?: import('@obolo/shared').MvPoseSet;
  inviterMvPoses?: import('@obolo/shared').MvPoseSet;
  /** client 2026-12-03: where the hands are in those cut-outs (the pompoms of 「土星が大好き」) */
  mvHands?: Partial<Record<import('@obolo/shared').MvPose, import('@obolo/shared').MvHands>>;
  inviterMvHands?: Partial<Record<import('@obolo/shared').MvPose, import('@obolo/shared').MvHands>>;
  /** Times round the Sun ({age}). */
  age?: string;
  /** the talk looks made for the side-by-side talk (Me.talk, BatiView.talk): yours and {bati}'s, with their faces */
  talkLook?: import('@obolo/shared').TalkLook | null;
  batiTalk?: import('@obolo/shared').TalkLook | null;
  /** the year they were born, when already asked (the start screen): the seal does not ask it again */
  birthYear?: number | null;
  /** KIMORIN is shown as "KIMORIN⭐︎" (M-R351: from day 6's caption on, when MIKIE⭐︎DRILL names him — lib/story/kimorinStar.ts). */
  kimorinStar?: boolean;
  /** KIMORIN is in the red robe already (a day after day 2's change); missing: as kimorinStar */
  kimorinRobe?: boolean;
  /**
   * M-R248 / M-R250: the photo and the voice may be used (Me.mediaOk: the agreement; never under 13; 13〜15 with the
   * guardian's consent). false → the look from the animal only (no photo passage) and the egg scene records nothing.
   * Read by the 'branch' key `f_media` (yes / no). Missing (the review pages) = yes.
   */
  mediaOk?: boolean;
  /** Earlier days' answers ("d1.choice1" …), for 'branch' steps and {choice1}. */
  story?: Record<string, string>;
  /** What earlier days made (kororins → stickers → song → MV): lib/onboarding/made.ts. */
  made?: import('./made').Made;
  inviter: string;
  /** {neo}: the name in the society — since M-R350 the name told on day 1 (missing → {name}). */
  neo?: string;
  /** The Bati's name ({bati}) and pictures used by the '@bati' / '@egg' / '@me' sprites. */
  bati?: string;
  batiImage?: string;
  /** Bati's expressions (M-R139): { t: 'face', who: '@bati', expr: 'smile' } shows one; missing → batiImage */
  batiFaces?: Partial<Record<string, string>>;
  batiFood?: string;
  /** M-R215/M-R216: how this {bati} talks ({bati} lines are said in its manner; the script's words are the 元気な子's) */
  batiSpeech?: import('./batiLine').BatiLineVoice;
  /** 半月編 (P06): the second companion's name ({bati2}) and its egg (winter / summer: its manner, shared bati2Line) */
  bati2?: string;
  bati2Tone?: import('@obolo/shared').Bati2Tone;
  /** its picture (one of the member's own files: the 中級 art's second reference, HALF-S003) */
  bati2Image?: string;
  /** M-R217: the newborn {bati}'s card */
  batiCard?: import('@obolo/shared').BatiCard;
  look?: string;
  /** the small chibi NEO (M-R155/M-R161): the butterfly, the owl, the captain… */
  lookChibi?: string;
  /** the visitor standing, without a background (M-R149): behind the DJ deck on Venus (R21b) */
  lookStandee?: string;
  /** the visitor's look from behind (GET /me lookBack): the '@me-back' layer of a shot (day 3's morning, over the shoulder) */
  lookBack?: string;
}

/**
 * The inviter's letter of day 2 when they wrote no note on the invitation (client playtest 2026-11-30: a letter always
 * comes with the mana gem — also from the no-inviter name MIKIE⭐︎DRILL, M-R407). In the voice of a member of the Order welcoming
 * the one they invited; signed by the letter card itself (差出人 {inviter}).
 */
export const INVITER_LETTER_DEFAULT =
  'ようこそ、宇宙へ。\nこの小さな石は、旅のはじまりに、わたしから贈るマナジェム。\n月に着いたら、きっと使い方がわかるはず。\n楽しむ心を、忘れずに。\n宇宙のどこかで、また会いましょう。';

/** the inviter's letter: their own note when they wrote one, else INVITER_LETTER_DEFAULT */
export const inviterLetter = (v: Pick<StoryVars, 'inviterMessage'>) => v.inviterMessage?.trim() || INVITER_LETTER_DEFAULT;

/**
 * {inviter} as shown: the inviter's own name, else MIKIE⭐︎DRILL (M-R407 — also for the stand-in name of M-R402 an
 * invitation of 2026-12-03 may still carry, and '…')
 */
export function inviterShown(v: Pick<StoryVars, 'inviter'>): string {
  return isRealInviterName(v.inviter) ? v.inviter : NO_INVITER_NAME;
}

/** M-R407: `f_inviter_mikie` — nobody invited the member (or an ad's invitation): MIKIE⭐︎DRILL is their {inviter} */
export const inviterIsMikie = (v: Pick<StoryVars, 'inviter'>) => !isRealInviterName(v.inviter);

export function fill(text: string, v: StoryVars): string {
  return text
    .replaceAll('{inviter_letter}', inviterLetter(v))
    // the words {neo} put into the day-3 kororin (the atelier's card), as said; until the atelier hands them back: ……
    .replaceAll('〈{neo}が吹き込んだ言葉、そのまま〉', v.story?.['d3.kororinWords'] || '……')
    .replaceAll('{name}', v.name || '…')
    .replaceAll('{inviter_message}', v.inviterMessage || '')
    .replaceAll('{inviter}', inviterShown(v))
    // the visitor before the NEO name is chosen (the profile notice of D03-S004): the NEO name, else the name told on day 1
    .replaceAll('{me}', v.neo || v.name || '…')
    // M-R350 (client 2026-11-29): no NEO name is asked any more — {neo} is the name told on day 1 unless one was set
    .replaceAll('{neo}', v.neo || v.name || '…')
    .replaceAll('{bati2}', v.bati2 || '相方')
    .replaceAll('{animal}', v.animal || '…')
    .replaceAll('{bati}', v.bati || 'バティ')
    .replaceAll('{food}', v.batiFood || '…')
    .replaceAll('{age}', v.age || '…')
    // what was said, as said (client 2026-11-22), else the answer it matched
    .replaceAll('{choice1}', v.story?.['d1.choice1Words'] || v.story?.['d1.choice1'] || '…');
}

/**
 * A line as it is shown: {bati}'s lines in its personality's manner (M-R216, transformed here at render time — the
 * script and the sync check keep the words as written), then the names filled in.
 */
export function sayText(who: Speaker, text: string, v: StoryVars): string {
  return fill(who === 'バティ' ? batiLine(text, v.batiSpeech) : who === 'バティ2' ? bati2Line(text, v.bati2Tone) : text, v);
}

/** The name shown on a line: the Bati's own name, KIMORIN⭐︎ after his naming. */
export function speakerName(who: Speaker, v: StoryVars): string {
  if (who === 'バティ') return v.bati || 'バティ';
  if (who === 'バティ2') return v.bati2 || '相方';
  if (who === 'KIMORIN' && v.kimorinStar) return 'KIMORIN⭐︎';
  if (who === '{inviter}') return inviterShown(v); // M-R407: MIKIE⭐︎DRILL
  if (who.includes('・')) return who.split('・').map((w) => (w === 'KIMORIN' && v.kimorinStar ? 'KIMORIN⭐︎' : w)).join('・');
  return who;
}

export function labelIndex(steps: Step[], id: string): number {
  const i = steps.findIndex((s) => s.t === 'label' && s.id === id);
  if (i < 0) throw new Error(`unknown label ${id}`);
  return i;
}

/**
 * The label a branch goes to for an answer: its own case, '*' for any non-empty answer (M-R403), else `otherwise`.
 * An answer never given is '' — it goes to `otherwise` (client 2026-12-03: `'' && cases['*']` gave '' and the Uranus
 * shop stopped on 「unknown label」 for everyone not yet a member).
 */
export function branchTarget(s: Extract<Step, { t: 'branch' }>, val: string): string {
  return s.cases[val] ?? (val ? s.cases['*'] : undefined) ?? s.otherwise;
}

/** The media that should be on screen at step i (for resuming mid-story). null = black screen. */
export function mediaAt(steps: Step[], i: number): { motion: MotionId; loop: boolean; mode?: 'cut' | 'mirror-xfade'; rate?: number; xfade?: number } | null {
  for (let k = Math.min(i, steps.length - 1); k >= 0; k--) {
    const s = steps[k];
    if (s.t === 'black') return null;
    if (s.t === 'loop') return { motion: s.motion, loop: true, mode: s.mode, rate: s.rate, xfade: s.xfade };
    if (s.t === 'video') return { motion: s.motion, loop: false };
    if (s.t === 'bgvideo') return { motion: s.then?.length ? s.then[s.then.length - 1] : s.motion, loop: false };
  }
  return null;
}

/** The BGM track that should be playing at step i (for resuming mid-story). */
/**
 * A day's number as a title (「2日目」, 「会員になって、1日目」): never shown to members (client 2026-11-28) — the story
 * goes past it; the testers see the day on the review bar and the scene ids.
 */
export const DAY_TITLE = /^(?:会員になって、)?\d+日目$/;

export function bgmAt(steps: Step[], i: number): string | null {
  for (let k = Math.min(i, steps.length - 1); k >= 0; k--) {
    const s = steps[k];
    if (s.t === 'bgm') return s.track;
    // the client's long track (M-R473) stands for the music from where it starts until a later music step
    if (s.t === 'track') return s.src;
    // a motion before this step that brought its music in partway (`bgmAt`); the motion at `i` itself cues it when it plays
    if (s.t === 'video' && s.bgmAt && k < i) return s.bgmAt.track;
  }
  return null;
}
