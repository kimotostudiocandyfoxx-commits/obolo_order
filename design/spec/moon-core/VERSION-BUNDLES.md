# Version bundles and storage tidy-up (Bluena)

Status: DECIDED, owner-approved 2026-12-21 ("おすすめどおり"; DECISIONS.md #23). Lab only: mock data, nothing calls the core. Code: `apps/web/lib/moon3d/collectionModel.ts` (version ops, sizes, usage), `apps/web/lib/bluena/shelfModel.ts`, `apps/web/components/bluena/BluenaShelf.tsx`, Bati lab `/lab/bati-talk?ver=2`, over-quota demo `?quota=over`.

## 日本語のまとめ (やさしい言葉で)

- バティと いっしょに つくった ものは、ブルーナに ひとりでに はいる。1つの つくる チャット(なんども つくりなおす)は、**まるい 1つの まとめ**に なる。まとめの なかは V1, V2, V3… (あたらしい じゅん)。
- V の かずに **せいげんは ない**。チャットの もじは 400にち で きえるけど、まとめと さくひんは、ようりょうを はらっている あいだ ずっと のこる。(もじが きえたら「チャットを ひらく」だけ できなくなる)
- ようりょうは ユーザーごとに GB で はらう。**はらった ぶんを こえた とき**は、かってに けさない。あたらしく つくるのを とめて、やさしく おしらせ。30にち まつ。
- せいり: まとめから **すきな 1つだけ のこして、ほかを ぜんぶ けす**。または まとめごと けす。けす まえに「なんこ・なんMB けす」と かいてある。
- へんしゅう(ながおし / えんぴつ)で、それぞれの おおきさ(MB / GB)が ちいさく でる。「おおきい順」も ある。さくひんの ランキングは ぜったい しない。
- けしたら 5びょうは「もどす」。さらに 24じかん「さいきん けした」に のこる(その あいだは りょうきんに ならない)。
- だれかが あつめている さくひんを けす とき は「だれかが あつめています」と だけ しらせる(なんにん、は いわない)。
- マナで ようりょうを はらえない ときも おなじ(かってに けさない、おしらせ、30にち、そのあと せいりを おねがい)。

**Layout (owner-approved 2026-12-21):** Bluena starts at the BOTTOM and lists upward. Row 1 (bottom) = 「バティと つくった もの」: THESE version bundles, newest first from the left (a fixed automatic row, `rule.origin = 'bati'`); row 2 = 「わくせいで あつめた もの」 (everything from the planets); then free user rows going up. See COLLECT-FOLDERS.md section 0.

## 1. Concepts

- A **creation thread** = one Bati making conversation (several re-makes). Every work it produces is reflected into Bluena automatically (collected as an own work) and becomes **version N** of that thread.
- A thread with 2+ works is shown as ONE round **versions bundle** (kind `versions`): the stack mark plus a small hand-painted `V3` badge (the latest number). Opened, it is a row V(n)..V1, newest first, each round thumbnail with its own `Vk` mark. A thread with 1 work is a plain item.
- Cover = the latest version by default; the user may pin any version as the cover (`pinCover`); if the pinned cover is deleted the cover falls back to the latest.
- Order is fixed (newest first), no manual reorder, a versions bundle cannot be nested into another bundle and has no member cap (differs from the plain user bundle: max 24).
- Versions bundles are DERIVED (like smart folders): grouped by `works.parent_thread_id` in the fixed row 「バティと つくった もの」; they act on the works themselves (so the delete actions work in any folder, smart or user). Copying one into a user folder makes an ordinary plain bundle of references.

## 2. Rules

| action | effect |
|---|---|
| delete one version | that work is deleted for good (storage freed); cover falls back; with 1 version left the bundle dissolves into that work |
| keep only (`このバージョンだけのこす`) | one favourite stays, all other versions of the thread are deleted in one go |
| delete the whole bundle | all versions deleted |
| exhibit / send | uses ONE chosen version; a sent work-card references that version's work id |
| chat text expires (chat 400 d; Bati text 88 d per DECISIONS #10, Q7) | the bundle and works stay; only the "open the conversation" link disappears |

Confirm sheet always states how many versions and how many MB/GB will be deleted ("この版だけ のこして、ほかの 3こ（760 MB）を けします").

**Collected by others (DECIDED):** a collected work vanishes when its creator deletes it (existing rule). Before deleting a version that someone collected, show a yes/no flag only: "だれかが あつめています". Never a count, never a ranking. (Core needs `collected_by_others boolean`, computed server side, not a list.)

**Over quota (DECIDED):** the user's used bytes exceed what they pay for (M2-NOTES: 2.5 mana/GB-month, min 1.0, 1 GB = 1e9 bytes). Never auto-delete. New making and uploads are blocked with a gentle notice (`MANA_SHORT`-style answer); posted works stay. Grace period 30 days from the first over-quota day. What happens AFTER the grace period is an OPEN owner decision. Options: (A) keep blocking making only, forever (safe, recommended default until decided); (B) hide, not delete, the oldest versions of big bundles from public exhibition; (C) after a 2nd notice, ask the user to tidy and block login-to-make only; never (D) auto-delete. The same policy applies when mana cannot pay the storage bill.

**Undo / recently deleted (DECIDED):** 5 s `もどす` as in the lab, plus a **24 h hold** `さいきん消した` for deleted versions and bundles (soft delete `deleted_at`, hard purge after 24 h). Storage in the hold does NOT add to the fee (it is excluded from the billed snapshot) and does not count toward the quota; it does count toward the hidden total cap (50 GB). Justification: it removes fear of tidy-up without making people pay for what they chose to delete, and 24 h is short enough to cost little.

**Sizes (DECIDED):** MB/GB shown only in edit mode (long-press / pencil), under each item and in the confirm sheet, plus a calm storage meter in the shelf header ("2.3 / 5 GB", bar turns gold when over) and an `おおきい順` sort in edit mode (display only, never stored, never a ranking of works).

## 3. Core tables sketch (M3)

- `works`: + `parent_thread_id text null`, `version_no int null`, `bytes bigint not null`, `deleted_at timestamptz null`; unique (parent_thread_id, version_no).
- `creation_threads(id, owner_id, title, pinned_cover_work_id null, created_at)`; `bati_jobs.result_work_id` -> the new work gets `parent_thread_id` = the job's thread and `version_no = max+1`.
- `bundles(id, owner_id, kind 'plain'|'versions', title, ...)`; versions bundles need no rows (derived by thread) or one row per thread if the query cost demands it; `bundle_items` only for plain bundles.
- `storage_usage` view: per user, sum(bytes) of own works where `deleted_at is null` (the daily snapshot of M2 reads this); `collected_by_others` flag view per work.
- Limits: COLLECT-FOLDERS.md 888 folders / 8888 saved works / 8888 per folder; versions are own works and do not count toward "saved" (they are made, not collected) but each folder reference does count toward the folder's 8888.

## 4. API sketch (`/v1`, Bearer, writes `Idempotency-Key`, `If-Match: <etag>` on bundle/cover edits)

- `GET /threads/{id}/versions`; `PATCH /threads/{id}` {pinned_cover_work_id} (If-Match).
- `POST /threads/{id}/keep` {work_id} -> deletes the others (returns the plan first with `dry_run=1`: count + bytes, used by the confirm sheet).
- `DELETE /works/{id}` (soft, 24 h hold), `DELETE /threads/{id}/versions` (whole bundle), `POST /works/{id}/restore` (within 24 h).
- `GET /me/storage` -> {used_bytes, paid_bytes, over, grace_ends_at}.

## 5. Tests (first group exists in the lab: `lib/bluena/shelfModel.test.ts`)

Derived bundle = one per thread, newest first, V mark = latest; cover default/pin/fallback; keep-only frees the rest and dissolves; delete version / bundle; sizes, usage and over state; confirm text; menu actions; biggest-first sort. Core: soft-delete hold excludes bytes from the snapshot; restore within 24 h; version_no monotonic under concurrent re-makes; blocked making when over quota; no auto-delete anywhere.
