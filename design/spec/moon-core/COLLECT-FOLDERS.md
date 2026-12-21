# Collect folders and bundles (the Moon dome browser)

Status: design for M3 (limits updated by the owner 2026-12-20: 888 folders, 8888 saved works, 8888 per folder; exhibition is separate, §2a) (collect + kept). The lab version runs on mock data (`apps/web/lib/moon3d/collectionModel.ts`, tested; UI in `components/moon3d/DomeBrowser.ts`). Nothing calls the core yet. Written 2026-12-20 after the owner's rule: **the system must not restrict what goes in which folder.**
Read with `CORE-DESIGN.md` (§1 `collects`, `folders`; §2 API; §7 delete user) and `DECISIONS.md` (#1 one Work row, #3 seller leaves, #12 fee, "keeping is final"). Where this file differs from the `folders` row of CORE-DESIGN §1, this file wins and CORE-DESIGN §1 must be updated when M3 starts (see "What changes in CORE-DESIGN").

## 日本語のまとめ (やさしい言葉で)

- **ブルーナのかず (オーナー決定 12/20)**: フォルダは1人 **888こ** まで、ブルーナにしまえる作品は1人 **8888こ** まで、1つのフォルダに入れられるのも **8888こ** まで。いっぱいのときは「いっぱいです」と、やさしく出します。ふやしても、つくった人がほぞん代をはらっているので、こまりません。
- **てんじ(かざる)はべつ**: 各わくせいにかざれるのは、えらんだ作品 **88こ** まで（わくせい1つにつき）。月は「88じかんのとうこう」で、てんじとはべつのものです。かざりをやめても、作品はブルーナにのこります。作品のかざれるわくせいは、中身で自動できまります（曲は水星、絵は木星…）。だから1つの作品がかざれるわくせいは、かならず1つだけです。88こは、1人・1わくせいごとにかぞえます。
- ほかの人の作品をあつめたとき、ほぞん代ははらうのは、つくった人のままです。つくった人が作品をけすと、あつめた人のフォルダ・まとめからも、じどうできえます。
- 「あつめたら、もどせない」はそのまま（あつめるのをやめるボタンはありません）。でも、フォルダから「はずす」のは、いつでもできます。
- ブルーナのボタンは、バティとセット（バティについてくる）になりました（MOON-UI の §6、ブランチ doc-bati-bluena のコミット 130d9f61f）。このメモのしくみには、えいきょうしません。

- ソファーにすわると、ガラスのドームに「フォルダ」がたてにならび、よこにスライドすると、そのフォルダの中身が丸いサムネでずらっとならびます。
- フォルダは2しゅるいです。
  - **おまかせの2つの列**（いちばん下から「つくったもの」「あつめたもの」。ブルーナはいちばん下から上にならぶ）。あつめたものから自動でできて、新しい順にならびます。けしたり、なまえをかえたりはできません。でも、中身を自分のフォルダにコピーできます。
  - **じぶんのフォルダ**。なまえも、ならびも、中に入れるものも、ぜんぶ自由です。絵でも曲でも、どの星であつめたものでも、自分の作品でも、どのフォルダにでも入れられます。ひとつの作品をいくつかのフォルダに入れてもOKです。
- **まとめ（丸いフォルダアイコン）**: いくつか（さいだい24こ）をひとつの丸にまとめられます。丸の中は3〜4まいのコラージュで、すみに小さな「かさね」マークがつきます。タップすると中身が横にならび、もどるボタンで外に出ます。
- フォルダから作品を「はずす」だけでは、作品はきえません。あつめたままです（「あつめたら、もどせない」はそのまま）。作品がほんとうに消えるのは、つくった人が作品をけしたときだけです（そのときは、みんなのフォルダからも自動でなくなります）。
- へんしゅう: ながおしで、丸がゆらゆらします。たてにドラッグ = 別のフォルダへ（ふだんはコピー、「うつす」にするとひっこし）。丸を丸にのせる = まとめができる。まとめから外へ出す = はずれる。ラベルのながおし = なまえをかえる。下の「＋」= あたらしいフォルダ。からっぽのじぶんのフォルダだけ、けせます。まちがえたら「もどす」（5びょう）。
- 2つのたんまつで同時にいじったときは、あとからの人に「さいしんにしてね」と出て、よみこみなおします（ぬけた作品はそのまま）。

## 0. Layout (owner-approved 2026-12-21, revised: everything is made with Bati): two fixed rows + free user rows, bottom-up

Bluena (the dome browser AND the compact sheet, in the plaza, in chats, seated) **starts at the BOTTOM and lists upward**, like a chat. Every work in this software is made through Bati, so the fixed rows split by WHO MADE the work, not by how:

| row (from the bottom) | name | rule | contents |
|---|---|---|---|
| 1 | 「つくった もの」 | `origin: 'made'` (the work is the user's own) | everything the user made, on any planet or the Moon; a creation thread with 2+ works is ONE versions bundle (V1, V2...), otherwise single items; newest first; a small planet disc on each item that came from a planet. Icon: the Bluena cloud mark |
| 2 | 「あつめた もの」 | `origin: 'collected'` (works of OTHER people) | what the user collected from the planets, newest first; planet chips beside the row's name (see the per-folder chips below) and a small planet disc on each thumbnail. Icon: a small stack of planet discs |
| 3... | the user's own names | `user` rows | free rows in the user's order going UP; a new row lands right above the fixed rows |

The old rows (木星のえ / 水星のきょく / じぶんの作品, then バティとつくったもの / わくせいであつめたもの) are gone; the gold 'mine' star is gone too (row 1 already says it). Fixed rows cannot be renamed, deleted or reordered; their items can be copied into user rows and bundles (an item may live in several rows; removing a reference never deletes a work). Lab: `MADE_ROW` / `COLLECTED_ROW` in `collectionModel.ts`; stored bottom first (`folders[0]` = the bottom row), the sheet and the dome show `bottomUp(rows)`.

## 0b. Per-planet views (owner-approved 2026-12-21; the seated dome; the old `?domeplanets=0` single view was removed after R142)

A strip of 8 painted planet icons at the bottom of the seated view (the Moon first = the 'all' view and the default on open; Jupiter and Mercury released; five locked slots shown dimmed with a lock and '？', they cannot be chosen: 'まだ いけないよ'). Choosing a planet shows only THAT planet's works in the same arrangement: bottom 「つくった もの」 (made on that planet, version bundles as usual), 「あつめた もの」 (collected from that planet), then the user's folders above in the user's order, each holding only that planet's items. **Only folders that contain works of the chosen planet are shown** (no empty / dim folders); exceptions: edit mode shows all folders (the empty ones dimmed, so they can be managed), and a folder created just now stays until the view changes. The Moon view shows everything and all folders; chat pickers keep the Moon view; the per-folder planet chips exist only in the compact Bluena shelf sheet (the glass dome uses the planet strip as its one narrowing). A work belongs to a planet by its `planet` field. The backdrop follows the planet (Moon = the epic Earth image C, others painted theme 1 tinted until their own images are chosen), the chosen planet's name is shown as a film title (English capitals, the Japanese name tiny under it). Code: `lib/bluena/planetView.ts` (`viewForPlanet`, tested), `components/moon3d/PlanetStrip.tsx` / `PlanetTitle.tsx`, `domeTheme.ts` (`createDomePlanetBg`).

**Entrance, 'house lights' (owner 2026-12-21, R141):** when the hero lies down the plaza dims (a dark scrim, 0.8 s, never fully black; the plaza's badges / bubble fade), the glass dome rises, then the planet title, the thumbnail rows (the focused row first, 90 ms apart) and last the planet strip fade and rise in (700 ms each; delays 380 / 640 / 900 ms after the dome starts). Leaving is the soft reverse: title / strip / rows fade out at once, the dome lowers, the scrim holds, then the lights come up. No glow. Reduced motion: lights 0.25 s, no rise, no stagger, the dome twice as fast. The focused thumbnail eases up a little (+7 % size) over a deeper feathered shadow (planet space only, no frame lines; none in reduced motion). Portrait: the focused row sits 4.5 deg lower so the row above keeps its label on the screen; the browser and the backdrop are drawn from the lying seat's own eye (the first thumbnail was ~6 deg left of the centre on a phone). Locked planets: 'まだ いけないよ' shows above the title. Code: `lib/bluena/cinema.ts` (pure, tested), `moonWorld.ts` (`onLights`), `DomeBrowser.ts` (entrance clock, lift), `PlanetTitle.tsx` / `PlanetStrip.tsx`.

**Sky planet, the DEFAULT seated look (owner 2026-12-21; the BOTTOM planet is confirmed; `?sky=0` or `?domeplanets=0` = the old single backdrop with the planet strip, `?skypos=top` = a planet at the top, kept for comparison only):** the backdrop is layers drawn behind the rows in their own sky camera: a far nebula + starfield (slowest) and ONE real 3D planet (a UV sphere, slow self-rotation) at the BOTTOM of the screen. Phones: the planet's top edge is at 66 % of the height, its diameter 82 % of the width (tablets portrait: at most 42 % of the half-height units, i.e. about 42 % of the height), the neighbours (drawn 6 % smaller, touching) peek in from both sides; wide screens (iPad landscape): top edge at 76 %, a smaller planet with the neighbours fully visible. The planet title sits just above the planet (34 % + 14 px; wide: 24 % + 12 px), the thumbnail rows are raised 3 degrees on phones (`SKY_BOT`, `lib/bluena/skyLook.ts`), and only the focused row shows its label. The planet is painted in the watercolour-disc colours in style 1 (watercolour) with a hand-painted brown outline, no glow (see SKY-PLANET-LOOK.md; other looks by `?skystyle=`). A horizontal swipe in the bottom band (below the planet's top edge minus 2 %) moves the planets with the finger 1:1 (lib/bluena/skySlide.ts is the pure state); a press that starts on a thumbnail or a row label never counts as a planet swipe; a tap on a peeking neighbour goes to it; dragging toward a locked planet shows a rubber band and 「まだ いけないよ」. The planet icon strip and the Bluena cloud button are not shown. Cost: the whole scene reports 28 draws and about 30k tris on an iPhone.

## 0a. Bag (ふくろ) metaphor (owner-approved 2026-12-21)

Storage is shown as a fluffy hand-painted **bag** (same soft pink-cream cloud family as Bluena's cloud) that fills from the bottom as the user's own works use more of what they pay for. Vocabulary (UI, plain Japanese):

| word | meaning |
|---|---|
| ふくろ | the user's storage (never 'ストレージ', never MB/GB in the main UI) |
| わり (割) | tenths of the bag: `7わり`; under 1 割 = `ほんの すこし`; empty = `からっぽ` |
| いっぱい | 10 割 (from 9.5 on) or over: the bag bulges, the knot is pulled tight |
| おおきくする | buy a bigger bag with mana (stub, later) |
| くわしく | the only place that shows MB / GB (inside the bag card) |

Three drawings are in the lab (`?bag=1|2|3`: 1 round cloud pouch with a knotted ribbon, 2 drawstring cloud sack, 3 plump cloth bundle with a crescent patch); recommended and default: **2**, because the drawstring pulled tight reads instantly as "full" and the wide body shows the fill level at 36 px. Code: `components/bluena/BagMeter.tsx`, `lib/bluena/bag.ts`. Details: VERSION-BUNDLES.md.

**Opening a bundle (owner 2026-12-21):** tapping a bundle's round icon unfolds its items as a VERTICAL column on a hand-painted plate right beside the icon (left of it near the right screen edge, growing upward near the bottom; at most 60 % of the visible area, scrolls inside with faded edges); tapping the same icon folds it back; only one is open at a time; there is no 'まとめ' back chip. A gesture that starts outside the column closes it and goes on as the normal scroll (a plain tap outside only closes it); the dome's pull-past-the-edge leave is off while a column is open. Send mode: select members (the icon shows a count) or 'まるごと えらぶ' for the bundle as one. Code: `lib/bluena/bundleColumn.ts` (pure, tested), `components/bluena/BundleColumn.tsx`, over the dome canvas by `components/moon3d/DomeBundleColumn.tsx`.

## 1. Concepts

| Term | Meaning |
|---|---|
| Collected work | a row in `collects` (the ONLY keep store; keeping is final). The unit the user owns. Includes the user's own works (`works.owner_id = user`), which appear in the smart folder つくった もの whether or not they were "collected". |
| Folder | a named, ordered list of REFERENCES to collected works and bundles. Two kinds: `smart` and `user`. |
| Smart folder | derived, never stored as rows of items: a saved rule over the collected list, newest `collected_at` first. Cannot be deleted, renamed, or have items added; its items can be copied into user folders. Defaults: Jupiter art (`kind=art`), Mercury songs (`kind=song`), つくった もの (own works). Rules are data (`rule` jsonb), so a later planet adds a default row without code (only Jupiter and Mercury are active until the pause ends, DECISIONS #4). |
| User folder | created, named (<= 12 characters), ordered and filled by the user. May hold ANY collected work or own work: no kind or planet check anywhere. |
| Folder entry | `{work}` or `{bundle}` at a position. A work may be an entry of any number of folders (and of bundles); a folder holds a given work at most once at its top level. |
| Bundle | ONE round item grouping 2..24 works (max `BUNDLE_MAX = 24`). Belongs to one user folder. Cover = automatic collage of the first four members' covers (computed on the client from member covers, cached in the atlas; nothing stored). A bundle with fewer than 2 members dissolves into its remaining item. Bundles do not nest. |
| Removing | "remove from folder" / "take out of bundle" delete only the reference. The work stays collected and stays in its other folders. |

Defaults: a new entry goes to the FRONT of a user folder; smart folders are newest-collected first (a user can re-order only user folders). Copy is the default for drag between folders; "move" is an explicit toggle (うつす) and is possible only from a user folder (a smart source can only be copied from).

## 2. Interaction rules (the dome UI, fixed by the lab)

1. Seated view = vertical rows of folders; the focused row is large and centred; swipe sideways = slide the focused folder's items (snap, momentum); swipe up/down = next/previous folder (Jupiter's floor snap). Tap the front item = open it large; tap a side item or a neighbouring row = bring it forward.
2. Tap the front BUNDLE = its members replace the row (a sub-row) and a round chip with the bundle's name appears; chip or Escape = back out (the row returns to where it was).
3. Long press on an item = EDIT MODE (items wiggle gently, a small brushed "move" mark on each ring; no emoji, no red ×; reduced effects = no wiggle). Long press on a user folder's label = rename (keyboard; voice later).
4. In edit mode: drag an item onto another row = copy there (or move with the うつす toggle); drag onto an item of the same user folder = a bundle forms there (a brush swirl round the new round icon); drag a plain item onto a bundle of another folder = joins it (source untouched); drag out of a bundle (into empty space) = it leaves the bundle and sits right after it; drag onto a smart row = refused with a short note. "＋" circle at the bottom = new folder (named あたらしいフォルダ, then renamed). An EMPTY user folder shows a dashed slot and a 「このフォルダをけす」 chip. Every change is undoable with one もどす button for 5 s.
5. Limits (owner decision 2026-12-20; named constants in `lib/moon3d/collectionModel.ts`, enforced in the pure ops and again by the core): `FOLDER_MAX = 888` user folders per user (smart folders do not count; the screen shows about 8 at a time by scrolling); `SAVED_MAX = 8888` saved (collected) works per user in total (an item in several folders counts once); `FOLDER_ITEMS_MAX = 8888` entries per folder; `BUNDLE_MAX = 24` members; folder name 12 characters. They replace "max 8 folders per planet, each up to 88 collects" of CORE-DESIGN §1. When full, the UI says so calmly (フォルダが いっぱいです / このフォルダは いっぱいです) and changes nothing. The lab mock holds at most 200 entries in one folder; the limits are tested with synthetic libraries.

## 2a. Bluena saving vs exhibition (owner 2026-12-20)

Two different things, two different limits:
- **Bluena (this file)**: everything the user saves (collected works and their own works), folders and bundles. Limits above (888 / 8888 / 8888). Nobody ranks or counts them for anyone else.
- **Exhibition**: the works the owner chose to DISPLAY on a planet (the My~ and the posted works of that planet). **At most 88 per planet**, per owner. A work can be exhibited on exactly ONE planet: its planet is decided automatically by its content kind (song -> Mercury, picture -> Jupiter, ...; the `kind -> planet` table of CORE-DESIGN §1 Work), so the same content can never go to two planets and no data-model field lists planets. The 88 is counted per user per planet (the user's exhibited works of that planet's kinds). Removing a work from display never deletes it: it stays in Bluena (the Moon / the work room). The 88 is about quality of what is shown, not storage.
- **The Moon is not an exhibition**: Moon posts have the 88-hour flying life (computed from `posted_at`, CORE-DESIGN §1 Work). Folders do not extend or shorten it. The Moon and the planets are separate things; only the number 88 is shared by name.
- Folders may hold works from any planet; a folder is never an exhibition, and exhibiting does not require a folder.
- The Bluena button now belongs to the Bati + Bluena set (Bluena follows Bati; MOON-UI.md section 6 in branch `doc-bati-bluena`, commit 130d9f61f). No change to this design.

## 3. Tables (M3)

`collects` stays as in CORE-DESIGN (the only keep store, `(user_id, work_id)`, `planet`, `stars`, `source`, `collected_at`). Its `folder_id` column is DROPPED (a collect is no longer in one folder) and the old `folders` table is replaced by:

| Table | Columns | Notes |
|---|---|---|
| `collect_folders` | `id` UUIDv7, `user_id`, `kind` (`smart`\|`user`), `title` (<= 12), `rule` jsonb null (smart: `{origin:'bati'\|'planet'}` for the two fixed rows; older shape `{kind?, planet?}` still allowed), `position` int, `version` int, `created_at`, `updated_at` | `position` orders folders (user-reorderable, including moving a user folder above a smart one). Smart rows are created lazily per user (defaults) and have `title` = the localized default; `DELETE` and rename refused. UNIQUE `(user_id, id)`; CHECK `kind='smart' <=> rule is not null`. |
| `collect_folder_items` | `folder_id`, `position` (fractional or gapped int), `entry_type` (`work`\|`bundle`), `work_id` null, `bundle_id` null, `added_at`, PK `(folder_id, position)`, UNIQUE `(folder_id, work_id)` where `entry_type='work'` | only for `user` folders. A smart folder has no item rows. `work_id` must be a work the user has collected or owns (checked on write). |
| `bundles` | `id` UUIDv7, `user_id`, `folder_id`, `title` null, `version`, `created_at` | belongs to one user folder; deleted with it. |
| `bundle_items` | `bundle_id`, `position`, `work_id`, `added_at`, PK `(bundle_id, position)`, UNIQUE `(bundle_id, work_id)` | max 24 per bundle (CHECK by trigger or in the service, tested). |

Per-user limits are enforced in the service (409 `FOLDER_LIMIT` at 888 user folders, `FOLDER_FULL` at 8888 entries, `SAVED_LIMIT` at 8888 saved works on collect, `BUNDLE_FULL` at 24). Own works: `work_id` of a work whose `owner_id` = the user is accepted without a `collects` row; the smart folder つくった もの = `works where owner_id = me and deleted_at is null` newest first.

Smart folder membership = `collects c join works w ... where rule matches`, ordered by `c.collected_at desc`, with the `kind -> planet` table from `packages/core-types`. Cursor pagination as the rest of the API (limit <= 88 per page; the browser asks for the window it shows plus a page ahead).

## 4. Deletion and visibility rules

| Action | Effect |
|---|---|
| Remove from a user folder / take out of a bundle | reference row deleted. Work stays collected, stays in other folders and bundles. |
| Delete a bundle (dissolve) | members become plain entries of the folder (those not already in it). |
| Delete an empty user folder | allowed only when it has no entries (so nothing is lost by accident). A non-empty folder must be emptied first (the lab offers the chip only when empty). |
| Smart folder | cannot be deleted, renamed, or filled. |
| Un-collect | NOT provided: keeping is final (CORE-DESIGN §1 `collects`, DECISIONS "keeping is final"). If CORE-DESIGN's `DELETE /v1/collects` (release) is kept for some other reason, it must first remove every `collect_folder_items` / `bundle_items` row of that work for that user in the same transaction. Folder editing never calls it. |
| Collected work of someone else | the CREATOR keeps paying its storage (DECISIONS #7: storage is billed to the owner of the media, never to collectors, so no collector limit depends on size). A collector's folders only hold references. If the creator deletes the work it disappears from every collector's folders and bundles (next row). |
| Seller deletes a work or leaves (DECISIONS #3, #16, CORE-DESIGN §5/§7) | `works.deleted_at` is set; the work disappears from every folder and bundle of every user at read time (reads join `works` and skip deleted/missing; no per-reference cascade needed for correctness). A nightly sweep deletes orphaned reference rows. A bundle that loses members shows the rest; with 0 visible members it is hidden (the row is swept). The viewer is not told who deleted it. |
| Buyer-visible rights | a purchased work is a collect for this purpose; folders follow the right to view: when the seller leaves and the buyer is refunded, the work leaves the buyer's folders. |
| Delete me (CORE-DESIGN §7 step 3) | folders, entries, bundles hard-deleted with the user; others' references to my works are removed with the works. |
| Creators never see keepers | folders are private: no endpoint returns who collected or foldered a work, nor counts (CORE-DESIGN principle 7). Internal keep counts for oshi ranking (M3) are computed from `collects` only, never from folder rows. |

## 5. API (REST, `/v1`, all `Authorization: Bearer`, writes accept `Idempotency-Key`)

Folders and bundles are mutable documents with `version` int and optimistic concurrency (`If-Match: <version>`, 409 `STALE_VERSION` on mismatch, same rule as `PATCH /v1/plazas/me/:planet`). The folder LIST has its own version (`GET /v1/me/collect-folders` returns `listVersion`; create/delete/reorder of folders require it).

| Call | Purpose |
|---|---|
| `GET /v1/me/collect-folders` | the folders in order (smart + user): `{id, kind, title, rule?, position, version, count}` and `listVersion`. `count` is internal use (the UI omits numbers). |
| `POST /v1/me/collect-folders` `{title}` | create a user folder at the end. 409 `FOLDER_LIMIT`. |
| `PATCH /v1/me/collect-folders/:id` `{title?}` + `If-Match` | rename (user only; 403 `SMART_FOLDER`). |
| `PUT /v1/me/collect-folders/order` `{ids[]}` + `If-Match: listVersion` | reorder folders. |
| `DELETE /v1/me/collect-folders/:id` + `If-Match` | delete an EMPTY user folder (409 `NOT_EMPTY`). |
| `GET /v1/me/collect-folders/:id/items?cursor=&limit=` | entries in order; a work entry = work card (id, kind, title, cover, audio ref if song, author, `planet`), a bundle entry = `{bundleId, title, count, covers[4]}`. Smart folders are computed. |
| `POST /v1/me/collect-folders/:id/items` `{workId, at?}` | add (copy) a work to a user folder (409 `DUP_IN_FOLDER`, `FOLDER_FULL`, 403 `SMART_FOLDER`, 404 if the user neither collected nor owns the work). |
| `POST /v1/me/collect-folders/move` `{from:{folderId, entry, bundleId?}, to:{folderId, at?}, mode:'copy'\|'move'}` + `If-Match` for both folders | the drag between rows (one transaction; `move` from a smart folder behaves as copy). |
| `PATCH /v1/me/collect-folders/:id/items/:entry` `{at}` + `If-Match` | reorder inside a user folder. |
| `DELETE /v1/me/collect-folders/:id/items/:entry` + `If-Match` | remove the reference. |
| `POST /v1/me/bundles` `{folderId, aEntry, bEntry, title?}` + `If-Match` | drop A on B: a bundle forms at B's place with `[B, A]` (A and B leave the top level); if B is a bundle A joins it; if A is a bundle and B a work, B joins A. |
| `POST /v1/me/bundles/:id/items` `{workId}` / `DELETE .../items/:workId` | join (a work from anywhere the user has) / take out (the item is placed right after the bundle; the bundle dissolves below 2). `If-Match` on the bundle. |
| `PATCH /v1/me/bundles/:id` `{title?}`, `DELETE /v1/me/bundles/:id` (dissolve) | |

Undo: the client-side 5 s undo sends the inverse call(s) (a normal write). The server keeps no undo state; every call is idempotent by key.

## 6. Two devices, conflicts

- Every mutable document carries `version`; the client keeps the last versions it saw. A stale write returns 409 `STALE_VERSION` with the current document. The client then refetches the affected folder(s) and shows 「さいしんにしました」; the user repeats the action (no silent overwrite, no merge of drags).
- Safe merges handled server-side without a 409: adding a reference that already exists is a no-op (`DUP_IN_FOLDER` returned as 200 with `{already:true}` for `Idempotency-Key` retries); removing a reference that is gone is a no-op; a work deleted by its seller is skipped on read.
- Folder list changes (create / delete / reorder) use `listVersion`; item changes use the folder's `version` (bumped by any change to its entries). A bundle change bumps both the bundle's and its folder's version.
- Offline / lost response: writes are idempotent by `Idempotency-Key = scope:userId:ref` (`@obolo/ledger` `idempotencyKey()`), so a retry never duplicates a bundle or an entry.
- Ordering inside a folder uses gapped integers (steps of 1024) with renumbering when a gap closes, to keep one-row updates for a drag.

## 7. Fit with M3 and the 88 rules

- M3 (CORE-DESIGN §11) = `collects`, `folders`, rings write, localStorage upload-once, Bluena inbox on server, internal keep counts. This file REPLACES the `folders` part of M3 with the four tables above (about +2 days to the 5-7 day estimate: tables, 12 endpoints, the browser adapter); `collects` and the keep rules are unchanged. The lab adapter `fromCoreFolders()` in `collectionModel.ts` already takes `entries` (work or bundle), `rule` and `kind`, so the web side swaps the mock for the core by one provider (the pattern of CORE-DESIGN §9 `coreCollectStore`). First-run upload of existing localStorage keeps: the old inbox (`obolo.bluena.inbox`) becomes the collected list; the old per-planet folders (if any) become user folders named as they were.
- The 88-hour life is untouched: it governs how long a POST flies, not how long a kept work is kept. A kept work stays kept after its flying life ends, as before; a folder reference never extends or shortens a flying life.
- The old "up to 88 collects per folder / 8 folders per planet" is replaced by 8888 / 888 (above, owner-decided). The number 88 remains for the 88 h life, the exhibition (88 per planet, §2a), 88 per page, 88 daily buys, 88 mana.
- Keeping is final stays: no un-collect in the folder UI. Un-collect appears nowhere in this design.
- Priced works (`price_yen > 0`) cannot be kept by a tap (purchase instead); a purchased work is collected and can be foldered like any other (it keeps its right-to-view rule: if the work is gone, it vanishes from folders).

## 8. Test list (contract + unit; the first group already exists in the lab)

Lab (`lib/moon3d/collectionModel.test.ts`, `domeBrowse.test.ts`): the limits 888 / 8888 / 8888 (synthetic libraries); create / rename (12-char cap, empty refused) / reorder / delete-empty-only; smart folders refuse rename, delete, add; any content into any user folder; duplicate refused; copy default, move leaves a user source only; smart source only copies; bundle forms at B's place, joins, takes an item in, max 24, bundle-on-bundle refused; take out places after the bundle and dissolves below 2; dissolve returns members; bundle copy makes a new bundle; deleted work vanishes from folders and bundles; ops never mutate input; undo valid for 5 s; newest-first for smart folders; core adapter maps smart / user / bundles.
Core (to write in M3): all of the above against Postgres; version conflicts (two clients, 409, refetch); idempotent retries; limits (`FOLDER_LIMIT` 888, `FOLDER_FULL` 8888, `SAVED_LIMIT` 8888, `BUNDLE_FULL` 24; the 889th folder / 8889th entry / 8889th saved work refused, removing frees a place); smart rule queries match `kind -> planet`; own works appear in つくった もの and need no collect row; seller delete hides the work everywhere and the sweep removes orphans; delete-me removes folders; no endpoint reveals keepers or counts to creators; pagination stable under concurrent inserts.

## 9. What changes in CORE-DESIGN when M3 starts

§1 `Folder` row and `Collect` row (`folder_id` dropped; `folders` replaced by the four tables); §2 `folders` API line and `PATCH /v1/collects` (`folderId` removed); the error-code list gains `FOLDER_LIMIT`, `FOLDER_FULL`, `SAVED_LIMIT`, `BUNDLE_FULL`, `NOT_EMPTY`, `SMART_FOLDER`, `DUP_IN_FOLDER`; §8 mapping `bluena_saves + planet, folder, stars` becomes `collects` + `collect_folders`; §11 M3 line. Not applied now: CORE-DESIGN is signed off, the owner decides.

## 10. Open items (recommended answers)

1. Numbers: DECIDED: 888 folders, 8888 saved works, 8888 per folder; bundle 24 and 12-character names are still my proposals. Recommend: as written.
2. Rename by voice: keyboard only at first (the hand-lettered input pattern). Recommend: voice later, after M3.
3. Nested bundles / bundles shared between folders: not now. Recommend: keep flat.
4. Share a folder with a ダチ (read-only link): not in M3. Recommend: later, only through the existing friends rules and without counts.

**Per-folder narrowing chips (owner 2026-12-21: 「タップでしぼる」 beside the folder name, on every folder):** in the compact shelf sheet the small round planet chips sit on the SAME line right beside each folder's name label (not in a separate line under it), on EVERY row: 「つくった もの」, 「あつめた もの」 and all user folders. Tap a planet = that folder shows only that planet's works (bundles are hidden while narrowed; the count shows the narrowed number); tap the same chip again = clear. The state is per folder (`chips: Record<rowId, planet>` in `BluenaShelf`); the chips are computed from the UNnarrowed row so they stay while one is on. A folder with works of only one planet (or none) shows NO chips (nothing to narrow). Each chip is a 44px tap target with the planet disc only, no text; the group carries `aria-label="タップでしぼる"` and each chip `aria-label="<planet>でしぼる"`. If the chips are wider than the row they scroll sideways. Code: `chipsFor`, `withChips`, `toggleChip` in `lib/bluena/shelfModel.ts` (tested in `shelfModel.test.ts`). The old text hint 「タップで しぼる」 under 「あつめた もの」 is gone.
