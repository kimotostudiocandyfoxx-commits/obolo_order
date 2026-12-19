# RULEBOOK v1.9 — technical notes (for workers)

Companion to `RULEBOOK.md` (owner-facing, Japanese). Built 2026-12-19 from branch `claude/solar-system-home-planets-ew766y` @ e287044a (R124).
Precedence: `design/DECISIONS-LATEST.md` > the coordinator's owner-decision list (2026-12-19) > specs (newest section wins inside a spec) > code > older docs.
v1.1 (2026-12-19): the owner answered all 14 owner questions (C1–C16) with the recommended answers; see "Resolutions" below.
85 active rules (v1.9): BASE 7, PLAY 14, DATA 19, LOOK 17, PLANET 6, SCREEN 5, PERF 5, OPEN 12 (resolved stubs not counted).

v1.9 (owner, 2026-12-19, relayed): Venus names マイドーム / 推しドーム (was ホール). Planet looks: Saturn D (turntable + tonearm boardwalk; frame = microphone grille ring, not a record), Venus a (dome-top tube radio), Pluto a (snowfall over the book-tower library) — specs `design/spec/planet-{saturn,venus,pluto}.md`. New DATA-19 growth: tree size = `stageOf(worksCount)` single source; visited trees show their real stage. New LOOK-16 member colour (8 soft colours, `apps/web/lib/planet/memberColor.ts`), tinting only My Tree leaves / My Island conch. New LOOK-17 no word fan in rooms. DATA-14: for-sale works show their title everywhere (supersedes winged-frame "no title plate until unwrapped"); figure-8 frame with title in rooms. PLAY-05: no lead-in text when sitting. PERF-05 crowd: 4 per oshi tree if headroom else 3 (`PlanetConfig.treeCrowd`). DATA-12 wording fixed: "a thing that looks small is always far away (far things hide behind near ones)" replaces the ambiguous v1.8 "ordering by distance". Parked open items: OPEN-16 user-made oshi trees (word + palette colour + preset fan shape, small fee, caps by the owner, no image generation), OPEN-17 NPC launch (DECISIONS §3c), OPEN-18 Bluena icon pick.

79 active rules (v1.8) history:
79 active rules (v1.8): BASE 7, PLAY 14, DATA 18, LOOK 15, PLANET 6, SCREEN 5, PERF 5, OPEN 9 (resolved stubs not counted).

v1.8 (owner, 2026-12-19, relayed by the coordinator): PLAY-13 visit from anywhere (own plaza, someone's plaza, sky island, Showtime), chain on without end; back = edge swipe = previous plaza, home = own plaza; warping while visiting goes to the host's plaza on the chosen planet (same lock rules); the maker's head stays 2.2 s after the card as a bust of their own kit; arrival banner 「＜名前＞の＜惑星名＞」; on-screen wording 「その人の＜惑星名＞へ」 / Showtime 「この人のところへ」 (ユアツリー / visited tree = internal names only). DATA-15 every user has a plaza on every planet (no dead ends). New PLAY-14 planet warp (arc carousel, Moon at the end, only available planets selectable; flick / tap centre to go; token under the map when the sky planet is hidden; icon-only). New LOOK-13 sky planet placement (right, mid height, >= 56 px target, data per planet). New OPEN-15 planet unlocking (now Jupiter + Mercury by a developer switch). DATA-12: no flyers in oshi rooms (only the ring of 88); "room ordering by distance" relayed as given (meaning to confirm with the coordinator: draw / ring order by distance). New LOOK-14 jacket art clipped to the round label edge to edge, Mercury vinyl rim 50 %. PLAY-03 card durations 3 s tap card / 5 s for-sale (auto-closes, never auto-bought), song samples 3 s / for-sale teaser 5 s (supersedes the v1.3 "~1 s taste / art 1.5-2 s"; voice still plays to the end). New PERF-05 plaza <= 65k tris / ~50 draws at the default view on phone + iPad on every planet; friends drawn only within a radius of the hero (brush in / out), ~3 per oshi island; checklist `design/spec/planet-conformance.md` (NOTE: that file is not in the branch at the time of this commit — link kept as instructed). The old meadow row (80 draws / 15k world tris) is replaced. New DATA-18 head 3D storage (per user / per version, outside quota, DECISIONS §5a) and LOOK-15 head seat by face / jaw / neck (`design/spec/user-head-pipeline.md`). JA §10 gains: no maker mini on room cards yet; shell sofa / seat Tripo models; NPC note (DECISIONS §3c, parked).

72 active rules (v1.7) history:
72 active rules (v1.7): BASE 7, PLAY 13, DATA 17, LOOK 12, PLANET 6, SCREEN 5, PERF 4, OPEN 8 (OPEN-08/09/10/11/12/14 kept as resolved stubs, not counted).

v1.7 (owner, 2026-12-19): OPEN-14 resolved: the user-facing verb for keeping to Bluena is **「あつめる」** (collect); explanation text where needed: 「あつめた作品は、ブルーナにコピーされます。もとの作品は、作った人のままです」; buying a for-sale work = 「買う」. Screens stay icon-only (the pouch with a count). The JA rulebook now says あつめる everywhere instead of キープ. Internal names (keep, kept, `bluenaSaves`, `sky-kept-v1`, `onKeep` ...) stay as they are; English docs may keep saying "keep".

73 active rules (v1.6): BASE 7, PLAY 13, DATA 17, LOOK 12, PLANET 6, SCREEN 5, PERF 4, OPEN 9.

v1.6 (owner clarification, 2026-12-19): PLAY-13 "read-only" corrected: a guest cannot edit the host's things (tree, works, order, pins, folders) but can do everything a visitor does elsewhere: keep published works to Bluena (the original always stays with the creator; the collector holds a copy / reference) and buy for-sale works (8 yen). New OPEN-14: the user-facing verb for keep (candidates あつめる / コピー / ブルーナにいれる / いただく); until decided, the rulebook says 「キープ（ブルーナにコピー）」 and the UI stays icon-only (do not add a word label).

72 active rules (v1.5): BASE 7, PLAY 13, DATA 17, LOOK 12, PLANET 6, SCREEN 5, PERF 4, OPEN 8.

v1.5 (owner, 2026-12-19): BASE-07 concept (everyone an artist, sell from 8 yen, the plaza = exhibition + shop, taste visible from the oshi trees). PLAY-13 (resolves OPEN-10, OPEN-12): tap a user -> the round work card; the mini user at the card's lower left with the name below; tapping the mini flies to their plaza; the work is kept when the visit starts unless swiped away first; the visited owner's character is shown if online near their tree. DATA-16 (resolves OPEN-11 and `ringPublic`): anyone may visit by default; a 'ダチのみ' lock; no separate oshi-ring hiding (`ringPublic` superseded). DATA-17 age rules (決定, 要確認): <15 friends-only forced; 15-17 friends-only by default, beyond friends only with parental permission; 18+ free, default public; the same idea for 8-yen selling/buying. OPEN-13: the mechanism (age verification, parental consent, store/payment terms, legal check) is NOT to be invented; owner + legal first.

### What already exists for age, safety and payments (read from HEAD, not changed)
- Age = birth YEAR only: `users.onboarding_json.birthYear` (set once, day 1) and a `users.birthdate` column; `birthYearOf` in shared. Age by year is approximate (off by up to a year) — a gap for the 15 / 18 lines.
- Visibility: `CHILD_AGE = 15` (`packages/shared/src/schemas.ts`); `apps/api/src/common/child.ts` `notChild`, `viewerIsYoung`, `viewerSeesAuthor` (M-R150 / M-R213): under 15 (or no birth year) people meet only their dachi (mutual follows), never appear in name search, みんな sky or ひろば. Matches DATA-17 "<15 friends-only forced". **Missing:** the 15-17 "friends-only by default until parental permission" state and a user-set 'ダチのみ' lock for adults.
- Payments: `isMinorPayer` (under 18) + `users.pay_guardian_at` = a one-time self-declared 「保護者の人の同意を得ています」 before the first payment (client 2026-11-29); monthly caps `JUNIOR_MONTHLY_PAY_MAX_JPY = 888` (age <= `JUNIOR_PAY_MAX_AGE` 15), `MINOR_MONTHLY_PAY_MAX_JPY = 8888` (16-17), adults none (`packages/shared/src/pay.ts`, `pouch.service.ts monthLeft`). Note the bands (<=15 / 16-17) differ from the owner's (<15 / 15-17).
- Market: `packages/shared/src/pouch.ts` `POUCH_MARKET_MIN_AGE = 13`: under 13 no market (no 8円 at all); 13-15 may buy, may SELL only after a guardian's yes (`pouch_state.guardian_consent_at`; "the real flow comes later"). `work_purchases` table (buyer, maker, price_jpy, maker_jpy), `earnings_ledger`, `mana_ledger` (hash-chained), `payments`, `wallets`, Stripe columns on `users`, `kyc_status`, `virtual_account_no`.
- Media consent: `users.consent_version/at` (start-of-app agreement), `guardian_consent_version/at` (13-15, photo and voice), `apps/api/src/voice/media-consent.ts` (never under 13).
- Safety: `user_blocks`, `user_reports`, `work_hides` (〔見えなくする〕), `person_hides`, `users.suspended_at` (team review), `apps/api/src/planets/work-safety.service.ts`, `packages/ai/src/moderation.ts`; invite-only sign-up (`invited_by_user_id`, `invites`).
- So: there is no real parental-consent verification (only self-declared checkboxes), no age verification beyond the typed birth year, and no per-user visibility lock. All of that is OPEN-13.

v1.4 history:
71 active rules (v1.4): BASE 6, PLAY 13, DATA 15, LOOK 12, PLANET 6, SCREEN 5, PERF 4, OPEN 10 (OPEN-08/09 kept as resolved stubs, not counted).

v1.4 (owner, 2026-12-19): PLANET-06 naming: a user's plaza = マイ＜planet＞ (マイジュピター, マイサターン, マイマーキュリー, マイビーナス, マイプルート, マイマーズ, マイウラヌス, マイネプチューン); centre = My-○○. DATA-15: every user has their own My-○○ with their own works and their own plaza from the same template (every flying friend / user too). PLAY-13: visiting another user's plaza = the same scene with THEIR My-○○ at the centre (ユアツリー / visited tree = internal names only, see v1.8), THEIR 8 oshi trees (their pushed categories), their works inside; the viewer is a read-only guest, may collect published works via tap, never edits. OPEN-10 how to fly there (proposals: long-press a friend, tap the author name on a card, Showtime home icon), OPEN-11 who may visit (friends only vs anyone; minors' safety/privacy), OPEN-12 whether the visited owner's character is shown. Only Jupiter's viewer-side name (ユアツリー) is given; other planets' "your-○○" names follow BASE-06 (names decided later). Existing hooks: interior visitor mode `?visit=friend1|friend2` (mytree-interior §11), Showtime 「この人の庭へ」 (showtime §15), `ringPublic` (world-growth) — note ringPublic implies a hidden ring option, which PLAY-13 ("THEIR 8 oshi trees around") does not mention: confirm with the owner before relying on it.

v1.3 history:
65 active rules (v1.3): BASE 6, PLAY 12, DATA 14, LOOK 12, PLANET 5, SCREEN 5, PERF 4, OPEN 7 (OPEN-08/09 kept as resolved stubs, not counted).

v1.3 (owner, 2026-12-19): new PLAY-12 = per-planet `consumedAt: 'tap' | 'later'` (tap: jupiter art, saturn voice; later: mercury, mars, pluto, venus, neptune, uranus). Tap kinds: card stays ~1.5-2 s for art or until the user acts; voice plays to the end then auto-keeps; swipe stops and skips; the Moon is storage/browsing with auto-suggested folders (no triage). Later kinds: ~1 s taste, the Moon is where content is enjoyed and triaged (folder or release). OPEN-08 resolved into DATA-12 (tap planets: best 44 counts all keeps; later planets: keeps still held after the Moon review). OPEN-09 resolved into PLAY-04 (outside places collect-only; inside rooms = enjoy). PLAY-11: the Showtime sofa stays on every planet as lean-back discovery; on the Moon the same player is fed by the Bluena inbox. PLANET-04: every Mercury oshi island has an entrance/room; banner words are placeholders. Suggested code home: add `consumedAt` to `PlanetConfig` in `apps/web/lib/planet/planets.ts` (not done; docs only).

v1.2 history:

v1.2 (owner, 2026-12-19, fast sorting; coordinator relay): PLAY-02 rewritten (collect tap = card ~1 s then AUTO-keep unless swiped; a 2nd tap keeps at once), PLAY-04 rewritten (planets are collect-only; curating on the Moon), new PLAY-10 (Showtime tap = keep + next immediately, swipe = skip + next immediately, idle auto-advance stays), new PLAY-11 (Showtime sources: planet live feed + Moon Bluena inbox; Moon tap = keep in a folder, swipe = release), DATA-01 (Moon release is a new action, not an undo of keep), DATA-10 (release on the Moon), DATA-14 (for-sale never auto-kept, never bought by a tap; unwrap is an explicit action), OPEN-08 (best-44 counts all keeps vs keeps surviving Moon review), OPEN-09 (do the planet My-○○ / oshi rooms stay as enjoy places? PLAY-04 vs mytree-interior / oshi-tree-gallery / showtime "enjoy" wording — flagged, not guessed).
Lagging code for v1.2: meadow / sky / island tap card (`MeadowTapCard`, sky cards) still need tap-on-card to keep; Showtime keeps through card A and waits 5 s per post; no Moon release action or Moon inbox provider exists yet.

**Read `design/RULEBOOK.md` first before any task**, then this file for sources.

## How workers use it
1. Before building anything, find the rule IDs it touches. Cite them in the commit body / handoff (e.g. "R-DATA-12, R-PERF-03").
2. A change that contradicts a 決定 rule needs the owner. Do not "fix" a rule in code; report "needs R-xxx changed".
3. 仮 rules: follow them, but expect change; don't build hard dependencies on them.
4. 未定 / R-OPEN-*: build nothing that presumes an answer (no points, missions, ranks, rewards, story order, server contracts).
5. JA §10 lists decided-but-not-yet-implemented items (code/docs lagging behind v1.1). Fix them when you touch the area; cite the rule.
6. New planet: walk the §9(b) checklist; code entry points: `apps/web/lib/planet/planets.ts` (`PLANETS`, `CAPS`), `components/frame/themes.ts` (`THEMES`), Showtime `ContentProvider` (`lib/showtime/types.ts`), `createPlanetMini` FORMS.
7. When the owner changes a rule: edit status/date in place, keep the old text as "→ changed m/d", bump version; add the same line to DECISIONS-LATEST.md.

## Sources per rule
| Rule | Source |
|---|---|
| BASE-01/02 | DECISIONS §1 (template; planet-only rules after foundation) |
| BASE-03 | DECISIONS header (newest wins, OUTDATED headers) |
| BASE-04 | coordinator owner list ("root-level game design is the owner's later decision") |
| BASE-05 | HANDOFF §0, RELEASE.md, coordinator list |
| BASE-06 | DECISIONS §1 (working names) |
| PLAY-01..04 | DECISIONS §3; winged-frame "Two modes" |
| PLAY-05 | showtime §17 (first person only, creator rider default), §18 (cloud sofa at root, east flank) — see C1 |
| PLAY-06 | showtime §13/§15 queue (≤88 h, never own) |
| PLAY-07 | showtime §10 (dropped), §15 Ambient |
| PLAY-08 | mytree-interior §11 gesture-first; winged-frame audit (MeadowHint); showtime §19 hint |
| PLAY-09 + gesture table | mytree-interior §11 table; oshi-tree-gallery Gestures (skylight, long pull); showtime §15/§19; R123 drag feel (1:1, 0.88 size) |
| DATA-01 | DECISIONS §3; oshi-tree-gallery "Keeping is final"; sky §17.5 |
| DATA-02 | DECISIONS §3; oshi-tree-gallery Privacy |
| DATA-03 | DECISIONS §3; oshi-tree-gallery "No ranks" |
| DATA-04 | mytree-interior §3 (planetId/publishedAt, one planet, auto-send off), DECISIONS §2 |
| DATA-05 | DECISIONS §3; mytree-interior §3; `CAPS.freshHours` |
| DATA-06 | mytree-interior §3/§7 (`sendWork`), `CAPS.display` |
| DATA-07 | mytree-interior §3a/§6 |
| DATA-08 | mytree-interior §11 "Floors are folders" |
| DATA-09 | DECISIONS §2; mytree-interior §3 (delete only on Moon) |
| DATA-10 | DECISIONS §2 (8 folder trees per planet × 88; supersedes mytree §3a) |
| DATA-11 | DECISIONS §1; `CAPS.oshi` |
| DATA-12 | DECISIONS §3; oshi-tree-gallery "Which 88" (`bestAndRotating`, `lib/oshi/gallery.ts`) |
| DATA-13 | DECISIONS §1 ("outside: newest-88-hour posts"), oshi-tree-gallery roles |
| DATA-14 | DECISIONS §4; winged-frame FOR-SALE (`lib/work/sale.ts` SALE_PRICE=8, variant b default; only art built; no payment) |
| LOOK-01 | world-style-w1 §1–§11 |
| LOOK-02 | W1 §10/§11; DECISIONS §5 (silver dab sparkles) — see C6 |
| LOOK-03/05 | DECISIONS §5; HANDOFF §0; W1 §11 |
| LOOK-04 | W1 §4/§5/§7 |
| LOOK-06/07 | winged-frame (States, `locked`, `lib/frame/shape.ts` key `obolo.frameShape`) |
| LOOK-08 | DECISIONS §1/§5; `THEMES` |
| LOOK-09 | winged-frame "Typefaces and the title plate"; `FrameTheme.font` per planet |
| LOOK-10 | coordinator list (owner request, pending release); existing code `lib/brush/paintover.ts`, `lib/brushui/goldStorm.ts` (chapter wipe), sky §17.8 `SkyWipe` gold bands (scene wipe) |
| LOOK-11 | coordinator list; oshi-tree-gallery flyers depth-tested |
| LOOK-12 | DECISIONS §5; sky §17.7 |
| PLANET table | DECISIONS §1 + `PLANETS`; frame column from `THEMES` labels; Mercury world from coordinator list (not yet in any spec) |
| PLANET-02 | DECISIONS §1; `CAPS` |
| PLANET-03 | DECISIONS §1 (¥400/planet, ¥3,000 total) |
| SCREEN-01 | owner messages (square, PC, TV) via coordinator |
| SCREEN-02 | showtime §15 (`lib/showtime/layout.ts`) |
| SCREEN-03 | winged-frame audit (`uiScaleOf` ≤1.8), oshi/mytree audit (`hudScale` ≤1.5), sky §17.9 (`hudScaleOf` ≤1.45) |
| SCREEN-04/05 | proposal (仮) from the owner's latest messages; no keyboard/wheel/remote handlers exist in showtime/interior/oshi/meadow/sky (grep for ArrowLeft/wheel found none) |
| PERF-01 | coordinator list; `MeadowCanvas.tsx` L767 (`LOOK_BRUSH` default → DPRS [1, 0.85]) |
| PERF-02/03 | sky §17.8, oshi Loading, showtime §8, mytree §11 |
| PERF-04 table | meadow-look §8 (≤80 draws, ≤15k world tris), sky §4 (<30 draws, <40k), mytree §5 (<40, <20k; measured 13–15, <10k), oshi Budgets (11–15, ≤15.1k, ≤3 atlases), showtime §8 (+2 draws; measured 21/16k) |
| OPEN-* | coordinator list; DECISIONS §1 (names, Uranus), showtime §15 still-open |

## Conflicts found
| # | Conflict | Sources |
|---|---|---|
| C1 | Showtime default seat: §17 batch 3 "pouf default", §18 batch 4 "cloud sofa (`?sofa=a`) default again". Brief says "pouf/cloud sofa". Code default per §18 = cloud. | showtime §17 vs §18 |
| C2 | 89th-publish bump "with toast and undo" and recall "with undo" (mytree §3/§7/§11 4 s ring timer) vs "owner's 月へもどす undo only" — is the auto-bump an allowed owner undo? | mytree-interior §3, §7; DECISIONS §3 |
| C3 | Sky islands: "posts older than 88 h are still allowed here" vs outside = newest 88 h only. | sky-explore §2 vs DECISIONS §1/§3 |
| C4 | "No ranks anywhere" vs ランキング listed as an undecided game-root item. | DECISIONS §3 vs brief ch.8 |
| C5 | Moon sort sheet rates 1–3 stars (mytree §3a, world-growth §1) vs no-ranks. Private rating, but unconfirmed. | mytree-interior §3a |
| C6 | Sparkle colour: DECISIONS §5 / sky §1 / mytree "silver paint-dab"; brief "flat white dab". | DECISIONS §5 vs brief |
| C7 | Look: W1 (cream paper, moss, muted, "not a mobile-game cartoon") vs meadow-look (bright cosy life-sim palette #9BDB72 grass). Both dated 12-17; Jupiter meadow follows meadow-look. | world-style-w1 vs meadow-look |
| C8 | Mercury frame theme = vinyl record (`THEMES.mercury`, also world-growth §2), but Mercury world = pastel reef / conch; Saturn is also a record ring. | themes.ts vs brief |
| C9 | Venus has no `THEMES` entry (radio dial not built); `planets.ts` sets theme 'venus' → falls back to Jupiter wood. | themes.ts, planets.ts |
| C10 | Uranus frame = 'sign' (看板, shop era) and world-growth says Uranus ribbon; Uranus is now 3D data. | themes.ts, world-growth §2 |
| C11 | Scene wipe: current scene wipe = gold brush bands (`SkyWipe`, sky §17.8), My Tree uses `InkWipe`, Showtime a lilac brush wipe; Van Gogh small-stroke wipe is the owner's request, not released. | sky §17.8, mytree §1, showtime §15 |
| C12 | dpr: meadow default 1 (brush look), but sky adaptive up to device ratio 2 (sky §(adaptive)), Showtime "adaptive dpr: drops to 1 if fps < 40". | MeadowCanvas.tsx L767, sky-explore L237, showtime §15 |
| C13 | Sky budget <40k tris (§4) vs measured 77–88k (§17). | sky-explore |
| C14 | HUD scale caps differ: 1.8 (meadow `uiScaleOf`), 1.5 (interior/oshi `hudScale`), 1.45 (sky `hudScaleOf`). | winged-frame, oshi, sky §17.9 |
| C15 | Uranus = goods / My Shop still in `packages/shared/src/finds.ts` `KIND_HOME_PLANET` (goods→uranus), W1 §12 (UR-1 goods), mytree-interior intro ("My Island/My Shop (goods)" — マイアイランド is now Mercury), world-growth §3/§5. DECISIONS marks these superseded; code not updated. | as listed |
| C16 | W1 §12 planet picks (Mercury ME-1 Groovy Terraces with records/gramophone) are "pending client OK" and contradict the Mercury reef decision. | world-style-w1 §12 |
| C17 | Stale text inside specs (already superseded, not owner questions): mytree §1 exit "swipe down past first ring" + 2 s undo (now push up past floor 1, no undo); sky §1 "tap twice to keep" and §3 5 s swap undo (removed §17.5); showtime §1/§4 controls (replaced §15). | — |
| C18 | meadow-look §8 "no full-screen post pass" vs Showtime's 1/4-res gaussian background blur (scene-local, arguably not a post pass). | meadow-look §8, showtime §15 |
| C19 | Fonts: W1 §9 asks a rounded serif heading face; Jupiter uses Kaisei Decol / Yusei Magic per planet theme — compatible, noted only. | — |

C1–C16 are resolved (v1.1). C17–C19 remain tech-only.

## Resolutions (owner, 2026-12-19, "all recommended")
| # | Answer | Rule |
|---|---|---|
| C1 | Patchwork cloud sofa (`?sofa=a`, current default) is final | PLAY-05 |
| C2 | The 89th-publish auto return to the Moon shows an undo (keep stays final) | DATA-01 |
| C3 | Sky islands show only posts <= 88 h outside (code still allows older: to fix) | DATA-13 |
| C4 | Ranking stays 未定; no ranks shown until the owner decides | DATA-03, OPEN-01 |
| C5 | Moon 1–3 stars = personal marker, not a rank | DATA-10 |
| C6 | Sparkle dabs are white (DECISIONS §5 "silver" updated) | LOOK-02 |
| C7 | Bright meadow look is the current truth; W1 is the base idea | LOOK-01 |
| C8 | Mercury keeps the vinyl frame; Saturn's frame becomes a voice shape (mic / cassette, proposal later); frames must not repeat across planets | PLANET-05, OPEN-07 |
| C9 | Venus = radio-dial frame (placeholder `components/frame/planets/venus.ts`, ring kind `dial`, exists at 75c042be) | table |
| C10 | Uranus frame changes to fit 3D data (proposal later) | OPEN-04 |
| C11 | Van Gogh scene wipe ships in the next release | LOOK-10 |
| C12 | dpr 1 standard everywhere, lower only when slow (sky / Showtime adaptive-up-to-2 to fix) | PERF-01 |
| C13 | Sky triangle cap 80k until real-device measurements | PERF-04 |
| C14 | One iPad UI scale cap = 1.5x (`uiScaleOf` 1.8 and sky `hudScaleOf` 1.45 to align) | SCREEN-03 |
| C15/16 | Uranus goods leftovers stay listed (R-OPEN-04, `design/spec/uranus-3d-impact.md`); W1 §12 Mercury pick superseded by PLANET-04 | OPEN-04, PLANET-04 |

New rules from the owner (2026-12-19): PLANET-04 Mercury world (pastel reef, conch-shell My Island, 8 shell-family oshi islands with canvas sail banners, jelly Bati); LOOK-11 depth rule now 決定 with no exception (the sky horizon band drawn without depth test must be re-checked).

## Gaps (not conflicts)
- Mercury world and the depth rule are now in DECISIONS-LATEST §1 / §5 (v1.1).
- Sky horizon band is drawn without depth test (background, last pass): check it against LOOK-11 (owner said no exceptions).
- Square / PC / TV: only Showtime layout handles landscape explicitly; no input mapping for mouse/keyboard/remote exists.
