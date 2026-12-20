# Latest owner decisions (the single source of truth)

Only decisions the owner made, with their date. When any other document disagrees with this file, **this file wins**; the older
document gets an `OUTDATED` header line pointing here (nothing is deleted). Newest first inside each section. Code: the planet table
lives in `apps/web/lib/planet/planets.ts` (PlanetKit, `PLANETS`). The owner-readable rulebook built from these decisions is
`design/RULEBOOK.md` (v1.7, Japanese; sources and lagging code in `design/RULEBOOK-notes-tech.md`). Workers read it first.

## 1. The planets (2026-12-19, the owner's table; supersedes the older planet survey where they differ)

| Planet | Content | Magic (make tool) | My-○○ (the centre, 「マイ○○の真ん中に」) | Oshi-○○ (up to 8 per planet) |
|---|---|---|---|---|
| 木星 Jupiter | 絵 art | アート魔法 | マイツリー | 推しツリー |
| 土星 Saturn | 声 voice | ボイス魔法 | マイレコード | 推しレコード |
| 水星 Mercury | 曲 song (with lyrics data) | ソング魔法 | マイアイランド | 推しアイランド |
| 金星 Venus | ラジオ radio | ラジオ魔法 | マイドーム (was マイホール, 12/19) | 推しドーム (was 推しホール) |
| 冥王星 Pluto | 本 book | ブック魔法 | マイ図書館 | 推し図書館 |
| 火星 Mars | 映像 video | ムービー魔法 | マイシアター | 推しシアター |
| 天王星 Uranus | 3Dデータ 3D data | クラフト魔法 | マイアトリエ | 推しアトリエ |
| 海王星 Neptune | ゲーム game | ゲーム魔法 | マイシェル | 推しシェル |

- Every planet has the **Jupiter meadow composition**: the My-○○ stands at the exact centre, the oshi-○○ ring (8, evenly spaced) round it,
  the planet's own world look, Bati and the member in the planet's own forms (already finished, `createPlanetMini` FORMS), and the winged
  round frame as the planet's own object (record, film, shell ...) (2026-12-19).
- Inside a My-○○: up to **88 works**. Outside it: the newest-88-hour posts of ダチ (friends) and oshi fly round (2026-12-19).
- Each oshi-○○ holds up to **88** (curated, as the oshi tree gallery) with its related newest-88-hour posts flying outside (2026-12-19).
- **Uranus is 3D data** (supersedes "goods / shop" in older docs and in `packages/shared` `KIND_HOME_PLANET`, which still says goods) (2026-12-19).
  Only the front-end planet config follows it now; the shared / server / billing side is listed in `design/spec/uranus-3d-impact.md` for the owner.
- Planet-only special rules (Uranus walking street, a 30 cap, Saturn rolling ...) come after the foundation; until then every planet uses
  the Jupiter template exactly (2026-12-19).
- The My-○○ names in the table are working names; all names are decided together later (2026-12-19).
- Image budget for the planet worlds: ¥400 per planet, ¥3,000 in all; stop and ask before going over (2026-12-19).
- **Mercury world** (2026-12-19): a pastel reef; the conch-shell My Island at the centre, 8 shell-family oshi islands round it with canvas
  sail banners; the jelly Bati.
- **Frame shapes never repeat across planets** (2026-12-19): Mercury keeps the vinyl record frame; Saturn's frame becomes a voice shape
  (microphone, cassette ...; proposal later); Venus = the radio-dial frame; Uranus's frame changes to fit 3D data (proposal later).
- Confirmed (2026-12-19): **Pluto = 本 / マイ図書館, Uranus = 3Dデータ / マイアトリエ** (two row labels in the hand-written table were swapped typos).

## 1b. Next planets' art direction (owner 2026-12-19; specs design/spec/planet-saturn.md, planet-venus.md, planet-pluto.md)

- **Saturn**: world A "Ring Dunes" (golden dunes, Saturn's rings in the sky). マイレコード = a giant record on the dunes with the
  gramophone house at its centre; variant **D** (turntable with a tonearm boardwalk to the door). Works and friends gather on the
  grooves; the record grows more grooves with the growth stages. The frame is NOT a record (Mercury's): the mic-grille ring.
- **Venus**: world A "Cloud Terrace Radio Town"; the home is variant **a**, a tube radio with a dome top. Names: **マイドーム /
  推しドーム** (replace マイホール / 推しホール; working names, R-BASE-06).
- **Pluto**: world A "Snowy Lilac Bookland", variant **a**: snowfall over the book-tower library; lilac / pink sky (never navy);
  nothing moon-like (the Moon is its own place).

## 2. The Moon (2026-12-18 / 2026-12-19)

- The Moon is the hub and vault: it gathers **one My-○○ per planet** (マイツリー, マイアイランド, マイ図書館, マイアトリエ ...) and stores all of
  the member's data (2026-12-19).
- Each My-○○ on the Moon has its own **folder trees: up to 8 per planet**, each up to 88 works, for works kept with Bluena (supersedes
  "8 folder trees on the Moon for every kind", mytree-interior §3a) (2026-12-19).
- Own works not sent to a planet stay on the Moon (private, shown with a padlock); sending (飛ばす) publishes to the work's planet (2026-12-18).
- The Moon shows works (supersedes "the Moon shows no content objects", world-growth §3) (2026-12-18).

## 2b. The new core is the future production (owner, 2026-12-20)

- The new Moon core (`apps/core`, `packages/core-types`, `design/spec/moon-core/`) becomes the **future production backend**. The old API (`apps/api`) stays **frozen** and keeps running; things move from old to new one piece at a time, the **story last**; new features are never added to the old API; old test data is **not** migrated. Full decision: `design/spec/moon-core/DECISIONS.md` #21; inventory and staged plan: `design/spec/moon-core/OLD-SERVER-INVENTORY.md`.

## 3. Collecting and enjoying (2026-12-18)

- **Keeping is final** everywhere: no undo / もどす after a keep or a take-home (supersedes the 2 s / 5 s undo chips). The owner's own
  月へもどす keeps its undo, and so does the automatic return to the Moon of the oldest unpinned work on the 89th publish (2026-12-19).
- **88 hours**: a new post flies outside for 88 h; after that it goes inside (My-○○ / oshi gallery). Sky islands too: only posts <= 88 h
  fly outside (supersedes sky-explore §2 "older than 88 h allowed on islands") (2026-12-19).
- **No ranks**: no rank numbers or rankings are ever shown. Whether a ranking ever enters the game is the owner's later decision
  (2026-12-19). The Moon's 1-3 star marks when sorting are a personal marker, not a rank (2026-12-19).
- Oshi-○○ 88 = **44 most kept (Bluena count) + 44 rotating** newer works pushed in after their 88 h (first in, first out).
- Creators **never see who kept** their work.
- Showtime seat: the patchwork **cloud sofa** at the My-○○ root is final (2026-12-19).
- Two modes: **collect** (on the planet, decide in 1-3 s: tap = keep into Bluena, swipe = pass) and **enjoy** (inside the My-○○ / Moon). (Superseded in part by "Fast sorting" below, 2026-12-19.)
- **Fast sorting** (2026-12-19):
  - Collect (plaza / sky / island): tapping a friend or butterfly shows the card for about 1 s, then it is **kept to Bluena automatically**
    unless the user swipes the card away; a second tap during that beat keeps it at once.
  - Showtime (sofa): **tap = keep and the next post appears immediately; swipe = skip and the next appears immediately**. Speed matters;
    auto-advance stays when idle.
  - For-sale (8 yen) works are **never auto-kept and never bought by a tap**; unwrapping (buying) is an explicit action.
  - **Planets are collect-only**: taps put works into the Bluena inbox (未整理); enjoying and curating happen on the **Moon** (view the
    inbox, then keep in a folder or **release** it). Releasing is a new owner action, **not** an undo of keep (keep stays final).
  - Showtime has two sources: the planet's live feed and the Moon's Bluena inbox (on the Moon: tap = keep in a folder, swipe = release).
- **Enjoy now or later** (2026-12-19, supersedes parts of "Fast sorting" above):
  - Each planet has `consumedAt`: **'tap'** = Jupiter (art), Saturn (voice): the content is enjoyed fully on the tap card; keep means
    "I like it, collect"; no triage on the Moon (the Moon is storage and browsing, folders auto-suggested). **'later'** = Mercury (song),
    Mars (video), Pluto (book), Venus (radio), Neptune (game), Uranus (3D): the tap shows a taste; the Moon is where the content is enjoyed
    and triaged (keep in a folder or release).
  - Tap kinds: the card stays long enough to enjoy: art about 1.5-2 s or until the user acts; voice plays to the end, then auto-keeps;
    a swipe stops it and skips. Later kinds keep the ~1 s taste.
  - Oshi-○○ "best 44": 'tap' planets count all keeps; 'later' planets count only works still kept after the Moon review.
  - **Outside places (plaza, sky, islands) are collect-only; inside rooms (My-○○ room, oshi room) are enjoy places** (replaces "planets
    are collect-only" above).
  - The Showtime sofa stays on every planet as lean-back discovery; on the Moon the same player is fed by the Bluena inbox.
  - Mercury: every oshi island has an entrance and a room; its banner words are placeholders.
- **No flyers in rooms** (2026-12-19): the oshi rooms (Jupiter oshi tree, Mercury shell) and the My-○○ rooms show only the ring of the curated
  works; fresh posts are seen in the plaza, the sky and Showtime (supersedes the small winged flyers inside the oshi rooms).
- **No word token in rooms** (2026-12-19): the uchiwa word at the top of the oshi rooms is removed; the rooms state no category word.
- **For-sale works** (2026-12-19): drawn as the figure-8 in every room ring (owner and visitors, every planet), and they show their title plate like any
  work (people decide by the title); the price is only the 8 mark.

## 3a. Mercury (2026-12-19)

- **Sea trip** (Mercury's 新しい島を探す旅, design/spec/sea-explore.md) (2026-12-19): the same flow as Jupiter's sky trip; 4 placeholder
  island categories ボカロ / 邦ロック / アニソン / 弾き語り with 8 sub words each (names decided later); the islands **sit in the sea**
  (not in the air); each island's sign is a **sail with its word** (not an uchiwa).

- **Showtime on a song planet** (2026-12-19, owner OK to audit r2 A; supersedes "Showtime" in the full-song places below): each post
  plays its **chorus, about 15 s** (a for-sale work its 5 s teaser), the post stays at least that long before the auto-advance, a collect
  or a skip moves on at once; **whole songs only in the rooms (My Island, oshi rooms) and on the Moon**. Same mute / mix, `?song=off`;
  the plaza ambience steps down under a song. Code: `SONG_SAMPLE.showSec`, `lib/planet/songPlayer.ts`.
- **Audit r2 answers** (2026-12-19, owner: all as recommended): rooms show **one lyric line** under the front record while its song plays;
  the owner's unnamed ring plate is **pale with a small pen mark** (no words); plaza 〔おうち〕 = back to my own plaza (glide to the start),
  〔ちず〕 = the round map opened big (no 「（試作）」 anywhere); Jupiter's plaza gets a **very quiet meadow breeze** (procedural); Mercury's
  sky planet moves up-left of the conch (clear of the bunting and mast); the sea-trip islets get a **foam rim and a shallow-water ring**.
- **Song samples**: the tap card plays an automatic **3 s** sample; a work **for sale** plays a **5 s** teaser; the **whole song** plays only
  where works are enjoyed (the My Island room, the oshi rooms, the Moon, Showtime). Code: `SONG_SAMPLE` / `PLANETS.mercury.sample` in
  `apps/web/lib/planet/planets.ts` (read by the song player, still to be built) (2026-12-19).
- **My Island grows by adding parts** (r77 concept, OK): stage 0 a small shell in a sand mound; 1 the small conch cottage; 2 a pier;
  3 a lantern and a coral garden; 4 pearl strands; 5 bunting; 6 a second small conch; 7 a balcony and a rowboat; 8 the lighthouse lamp.
  The house itself only scales a little (0.55 → 1). Same thresholds as My Tree (1 / 3 / 6 / 11 / 20 / 33 / 55 / 88 works) (2026-12-19).
- The new warm plum vinyl frame (cream name plate) and the oshi-island seats at the door's side: OK (2026-12-19).
- The 8 oshi island words are one list in the planet config (`oshiWords`, placeholders until named) (2026-12-19).

## 3b. Plazas and visiting (2026-12-19)

- **A visited My-○○ shows the host's REAL growth stage**, the same as the works inside it (supersedes the earlier "visited tree neutral
  stage 4" default; the neutral stage only via the lab URL `?treesize=neutral`). One source of truth: `stageOf(worksCount)` over all the
  rings of the My-○○ room (cap 88); the plaza data, the room and the tree always agree (2026-12-19).

- **Naming:** a user's own plaza (their My-○○ at the exact centre, their up to 8 oshi-○○ round it) is **マイ＜planet name＞** on every planet:
  マイジュピター, マイサターン, マイマーキュリー, マイビーナス, マイプルート, マイマーズ, マイウラヌス, マイネプチューン. The centre stays the My-○○
  (マイツリー, マイレコード, マイアイランド, マイドーム, マイ図書館, マイシアター, マイアトリエ, マイシェル).
- **Every user** has their own My-○○ with their own works and their own plaza, all built from the same template. Every friend / user who
  flies as a butterfly or mini in a plaza has one.
- **Visiting:** a user can fly to another user's マイ＜planet＞: the same scene with **their** My-○○ at the centre (seen from the visitor it
  is the **ユアツリー**, internal name: visited tree; one's own is マイツリー), **their** 8 oshi trees (their pushed categories) round it and
  their works inside. The visitor is a guest: can NOT edit the host's things (tree, works, order,
  pins, folders), but CAN do everything a visitor does elsewhere: keep published works to Bluena (the original always stays with the
  creator; the collector gets a copy / reference, nothing is taken away) and buy for-sale works (8 yen) (corrected 2026-12-19).
- **Wording** (2026-12-19): the user-facing verb for keeping to Bluena is **「あつめる」** (collect). Where an explanation is needed:
  「あつめた作品は、ブルーナにコピーされます。もとの作品は、作った人のままです」. Buying a for-sale work = 「買う」. Screens stay icon-only
  (the pouch with a count). Internal data names (keep, kept ...) stay as they are.
- **Concept** (2026-12-19): everyone can be an artist; works sell from 8 yen; each user's マイ＜planet＞ is both their exhibition space and
  their shop; their taste shows in the oshi trees round their My-○○, so a visitor can roughly tell who they are.
- **How to fly there** (2026-12-19): tap a friend / user -> the work card pops up as a round frame; the mini user appears at the card's
  lower left with their name below; tapping that mini flies to their ユアツリー (their マイ＜planet＞). The work is kept as the visit starts
  (auto-keep), unless it was swiped away first. The visited owner's character is shown if they are online near their tree.
- **Who may visit** (2026-12-19): anyone, by default (like a profile on other SNS: posts and oshi trees visible). A user may lock their
  plaza to **ダチのみ** (friends only). There is no separate hiding of the oshi ring (supersedes `ringPublic`, world-growth).
- **Age** (2026-12-19, decided but **to confirm**: legal check, age verification and a parental-consent mechanism are needed and not
  built; do not invent them): under 15 = friends-only, forced; 15-17 = friends-only by default, beyond friends only with parental
  permission; 18+ = free choice, default public. The same applies to selling and buying (8 yen). What exists today on the server is
  listed in `design/RULEBOOK-notes-tech.md` (v1.5).

## 3c. Launch content: NPC characters (2026-12-19, parked)

- At launch all fictional demo users / posts are removed; ~15 fixed NPC characters (the owner will provide details later) with their posts only.
- NPC posts follow the normal 88 h rule and get a new post every 88 h later (AI-generated, later). Details to be provided by the owner; nothing built yet.

## 3d. 激推しモード / super-collect mode: lab prototype (2026-12-19; design/spec/gekioshi.md)

- Owner idea, built as a **lab prototype behind `?gekioshi=1`** (default OFF for everyone), Jupiter first; Mercury's jelly kit follows through the planet's `gekioshi` look block (2026-12-19).
- Start: **long-press the hero** (key **G** for the keyboard); after 0.5 s the Bati strains, at **3 s** it transforms (a slightly dragon-like butterfly, soft rainbow body); release earlier = cancel (2026-12-19).
- While it runs: speed x1.15; friends the hero touches or passes within ~6 units are pulled in, one pull = one work. Works go ONLY into the player's own Bluena inbox (未整理) with a run id; they carry
  `viaGekioshi` and **never count toward oshi-tree collect statistics or any ranking**; trees are never collected. A for-sale (8 yen) work is **never bought automatically**: it waits as pending (2026-12-19).
- Limits for the prototype: **25 s or 30 works** (`?gekiTime=` / `?gekiMax=`), no cooldown. After it, the player always returns to My Tree's sofa and Showtime sorts exactly this run's works: **tap = keep, swipe = drop**,
  a pending 8 yen work offers an explicit buy (2026-12-19).
- **Not decided (owner's game design, later):** how / when the mode unlocks, cooldown, rewards, any ranking (R-BASE-04).

## 4. Selling (2026-12-19)

- Any planet can sell works. Price: **a flat 8 yen per work**.
- A work for sale is shown in an **8-shaped frame** with only the two small circles of the 8 open (the rest hidden), so it reads as "for
  sale" at a glance (frame worker: `?sale=a|b|c` variants).

## 5. Look and feel (standing rules)

- No emoji in the UI, no 'AI' wording in the UI, no glow / bloom (tiny flat **white** paint-dab sparkles are allowed; 2026-12-19, was silver), synthetic people only.
- Minimal text and buttons: tap and swipe first.
- Look (2026-12-19): the bright, cute Jupiter meadow look (`meadow-look.md`) is the current truth; W1 (`world-style-w1.md`) is the base idea.
- **Depth** (2026-12-19): anything nearer always hides anything farther, everywhere, no exceptions.
- Scene change wipe (2026-12-19): the Van Gogh style wipe of many small strokes; ships in the next release.
- **3D heads keep one fixed gentle expression** (2026-12-19): per-user 3D heads have their own mesh topology, so no mouth / blink /
  expression on them; 3D animates body, wings, sway and head turn only. Surprise, joy, talk, story and cut-ins use the 2D 4.3-head art.
  Rich 3D is shown where it does not cost frame time (one figure on screen), never by making the user wait (fallback: effect, then M).
  Pipeline and costs: `design/spec/user-head-pipeline.md` (owner items open there).

## 5b. Per-user data (2026-12-19; design/spec/user-data-model.md)

- One stable user id (`users.id`) keys every per-user row, file and cache; a plaza is (userId, planetId), every user has one on
  every planet; per-user data domains are listed in one registry (delete / export / retention per domain) (2026-12-19).
- **A leaving user's works are really deleted** (not only hidden). Works someone bought for 8 円: **legal check, not decided** (2026-12-19).
- **One 「ダチのみ」 lock per user for all planets** (2026-12-19).
- **The per-work 「ダチだけ」 visibility is dropped**; the plaza lock decides; Moon-private works are unchanged (2026-12-19).
- Old characters (puni, kororin, butterfly ...) and 「ダチに届ける」: **open** until the owner explains the story (2026-12-19).

## 5c. Member colour (2026-12-19; code: apps/web/lib/planet/memberColor.ts)

- Every user has **one member colour from 8 soft colours** (fixed palette only): さくら `#E58A97` (a soft pinkish red, never a strong
  red), コーラル `#F2A58E`, たまご `#F2CF7A`, わかば `#A9D18E`, ミント `#8FD3C0`, そら `#8FB8E8`, ふじ `#B7A0E0`, るり `#7A8BD4` (a soft indigo; **replaced すな**, 12/19); code ids: sakura, coral, tamago, wakaba, mint, sky (そら), fuji, ruri
  (values may be tuned by eye to sit in the painted world, always soft) (2026-12-19).
- Default: auto-assigned deterministically from the user id until the user picks one (2026-12-19).
- It tints **one lead part only**, so it never gets garish: Jupiter's My Tree foliage (hue shift; the painting's brightness and
  saturation kept; trunk, door and props unchanged) and Mercury's My Island conch (its pink drawn toward the colour). Visitors see
  the host's colour on the host's My-○○; the visited-tree growth rule is unchanged (2026-12-19).
- **Member colour ↔ planet colour** (2026-12-19): the 8 colours are also the 8 planets' colours (`PlanetConfig.planetColor`, used by
  planet UI such as the warp icons): わかば = 木星, ミント = 水星, コーラル = 金星, さくら = 火星, たまご = 土星, そら = 天王星, ふじ = 冥王星,
  るり = 海王星. A member's colour stays their own: it is **not tied** to which planet they like.
- **Not now** (owner's later design): a picker UI, unlocks / rewards, any other use (name plates, frames, mini-bust rings ...) (2026-12-19).

## 5d. User-made oshi trees — later, not built (2026-12-19; design/spec/user-data-model.md §7a)

- Owner idea for later: **users will be able to create their own oshi trees**. A tree = a **word** (typeset text) + a **leaf colour**
  from the fixed palette (like the member colours) + a **fan (uchiwa) shape** from a preset set, with its creator's user id, a
  category / content kind and its creation date; stored per user (data domain `oshiTrees`) (2026-12-19).
- **No image generation for the fan face**: the fan is word + colour + preset shape, typeset by the app (2026-12-19).
- Creating a tree **may cost a small fee** (friction against mass creation); legal / age rules and monthly caps apply. The fee and
  the limits per user are **owner decisions, not decided** (2026-12-19).
- Status: **later, not built** (2026-12-19).

## 5a. Per-user 3D heads (2026-12-19; design/spec/user-head-pipeline.md)

- Approved: ≈ ¥65 per user per look (measured ¥63), hard cap **¥120 per user per look**; rich (R) only when one figure is on screen;
  members without a usable photo get a head from their painted non-photo look; hats removed, hijab / turban kept; the 15-person
  fictional e2e test (done, ¥1,068.8; GO). The 4 fixes before real members are approved (neck placement from R, long-braid tops,
  the garment check's colour rule, the real-device R check on the owner's iPad).
- **Storage (owner, 2026-12-19):** head files are small, so they are **not counted in the member's storage quota** — but each member's
  head data is kept **strictly apart**: its own media kind (`head3d`), its own folder per member and version
  (`head3d/<shard>/<userId>/<version>/<tier>`), its own accounting line (`MediaService.head3dUsage`), its own removal
  (`removeHead3d(user[, version])`), never mixed with the member's uploads or works. Reason: paying members may later change their
  looks / forms freely; a per-user, per-version namespace keeps that from becoming a tangle on our side.
- Old head versions: the previous head stays **7 days** (plaza snapshots may still hold its URLs), older ones go at once; at most 2
  versions per member. 〔写真を消す〕 and account deletion remove every version.

## 6. Screens and cost (2026-12-19)

- Render pixel ratio 1 is the standard everywhere; lower only when slow (supersedes the sky / Showtime adaptive steps up to 2).
- One iPad UI scale cap: **1.5x** for every scene (supersedes 1.8 / 1.45).
- Sky triangle cap: **80k** until real-device measurements (supersedes sky-explore §4's 40k).
- Goal (owner): every screen enjoyable on phone, iPad, square, PC and TV; the check rule (R-SCREEN-04) is still 仮, see RULEBOOK §6.
- Jupiter decisions on looks (2026-12-18 / 19): sky cloud style a; the sky planet paint unchanged; the oshi tree crowns stay plain (the
  leaf-paint tile was rejected; the paint stays on the ground); the winged round wooden frame is the template for every planet.
