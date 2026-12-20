# MC (chat) notes: what was built, the API, the numbers, and what the owner must confirm

Status: server built and tested (2026-12-20). Nothing deployed, no cloud resource created, no secret written. The web side is a thin adapter behind the existing core flag (default OFF) and a dummy-data chat for the lab; no shipped screen, story code, `design/story-voices.json` or `apps/api` was touched. Spec: `CORE-DESIGN.md` §13, `MOON-UI.md`, `DECISIONS.md` #10 / #16 / #18.

## 1. Where things are

| What | Where |
|---|---|
| Migration (hand-written SQL, `test` on every row) | `apps/core/migrations/0002_chat.sql` (money is 0003, written elsewhere) |
| Drizzle tables (own file) | `apps/core/src/db/schema-chat.ts` |
| Rules and logic | `apps/core/src/chat/` : `service.ts` (threads, messages, groups, read state), `moderation.ts` (reports, blocks), `ring.ts` (Moon friend ring), `maintenance.ts` (purge, account deletion, notification rule), `routes.ts` (HTTP), `sql.ts` (helpers) |
| Shared types, numbers, request bodies | `packages/core-types/src/chat.ts` |
| Seed (test chats, `test = true`) | `apps/core/src/seed/seedChat.ts`, called by `scripts/seed-test.ts` |
| Web adapter (flag-gated, nothing imports it yet) | `apps/web/lib/core/chat/` : `chatClient.ts` (HTTP), `chatMock.ts` (dummy data with the same rules), `types.ts` |
| Contract (one set of assertions for the mock and the core) | `packages/core-types/contract/chatApi.contract.ts` |
| Tests | `apps/core/test/chat*.test.ts`, `seedChat.test.ts`, `webChat*.test.ts` |

Only two shared files got a line each: `app.ts` (one `registerChatRoutes(...)` call) and `db/migrate.ts` (the real-environment "no test rows" check now also looks at the four chat tables). `packages/core-types` got `chat.ts`, one `export *` line and three error codes.

## 2. Tables (migration 0002)

- `threads`: `type` dm | group | bati; dm has `pair_key` (min:max of the two ids, UNIQUE: one thread per pair); bati has `bati_user_id` + `bati_topic` (UNIQUE: one per user and topic); group has a name (1-40). `last_message_id/at`, `deleted_at`.
- `thread_members`: role member | admin, `muted`, `joined_at`, `left_at` (the row stays so a re-join keeps one row and a poll sees the change), `last_read_seq`, `last_read_message_id`, `unread_count` (denormalised, updated in the send transaction, recomputable), `last_notified_at` (push rule), `rev` (version counter, see polling).
- `messages`: `seq` (strictly increasing, the order and the cursor; message ids are UUIDv7 but random inside one millisecond), `kind` text | image | voice | work | system, `text`, `media_id` (the existing `media` table: a file is stored once), `seconds`, `work_id` (points at the work, never a copy), `meta` (opaque JSON, see §5), `idem_key` + `idem_hash` (partial unique index per thread and sender), `deleted_at` (tombstone: content columns must be empty, enforced by a CHECK).
- `reports`: reporter, target person, thread, message, reason, detail, `state` open | reviewed | actioned | dismissed.
- Links to `media` and `works` are `ON DELETE SET NULL`, so the money / storage work can delete a file or a work without breaking chat.

## 3. API (all need a login; errors are `{ code, message }`)

| Route | What |
|---|---|
| `GET /v1/me/moon/friends?cursor=&limit=12` | friend ring: mutual ダチ, chatted first (most recent first), then never-chatted by the date they became ダチ (newest first); `band` near <= 7 d, mid <= 30 d, far; `unread`, `threadId`, `dachiSince`; offset cursor, 12 at a time; blocked and left people are not in it |
| `GET /v1/me/threads?q=&unread=1&type=&cursor=&limit=` | the sofa list: newest message first; `q` searches member names and group name (a literal `%` or `_` matches itself); `unread=1` filter; `unreadTotal` (the badge) and `rev`; ETag |
| `GET /v1/me/threads/changes?since=<rev>` | polling: threads changed after `since`, `removedIds` (left, removed, closed, hidden by a block), new `rev`; ETag |
| `POST /v1/threads/dm {friendId}` | get or create the one 1-1 thread; mutual ダチ only |
| `POST /v1/threads/group {name, memberIds}` | 201; creator is admin; every member must be the creator's mutual ダチ |
| `POST /v1/threads/bati {topic?}` | the viewer's own Bati chat (one per topic); Bati's lines are stored by `appendBatiMessage()` (a function, not a route: the Moon's Bati service calls it) |
| `GET /v1/threads/:id` | thread + all members with roles + `lastReadSeq` (the client resumes after it) + `retentionDays` |
| `PATCH /v1/threads/:id {name}` | rename a group (admin) |
| `GET /v1/threads/:id/messages?before=&after=&limit=` | history, cursor pagination, ETag (see §4) |
| `POST /v1/threads/:id/messages` | send; `Idempotency-Key` header required; 201, or 200 + `Idempotent-Replay: true` on a retry |
| `DELETE /v1/threads/:id/messages/:mid` | the sender removes their own message (tombstone) |
| `POST /v1/threads/:id/read {upTo?}` | mark read (never moves backward); answers new unread numbers |
| `PUT /v1/threads/:id/mute {muted}` | mute (unread still counts; only the push rule respects it) |
| `POST /v1/threads/:id/members {userIds}`, `DELETE /v1/threads/:id/members/:userId`, `POST /v1/threads/:id/leave` | group members |
| `POST /v1/reports {messageId \| userId, reason, detail?, alsoBlock?}` | report; reasons spam, harassment, sexual, violence, self_harm, other |
| `POST /v1/blocks {userId}`, `DELETE /v1/blocks/:userId`, `GET /v1/me/blocks` | block (the M1 core had no block routes; these are new) |

## 4. Rules as built

- Chat only between mutual ダチ (1-1) and group members. A stranger: `FRIENDS_ONLY` (403). A non-member, a person who left, a deleted thread, a deleted person, yourself and a blocked person: the same `NOT_FOUND` (404), so existence is not revealed. An unfriended pair can still read the old chat but not write (`FRIENDS_ONLY`).
- Block (either direction): the 1-1 chat disappears for both people (list, open, send, ring); in a shared group the blocked person's messages are not shown to the blocker (and the other way) and do not add to unread. The friendship row is left alone. Unblock brings everything back.
- Under 15 and ダチのみ: chat is already ダチ-only, so the plaza switch does not change it. Extra safety rule: wherever either person of a pair in a group is under 15, those two must be mutual ダチ (checked when creating a group and when adding members). The answer is the same `FRIENDS_ONLY`, the age is never revealed.
- Retention is derived from time at every read (no cron): 1-1 and group 400 days, Bati 88 days (`CHAT_RETENTION_DAYS`). Expired messages are invisible and are not unread-counted by the next read. `purgeExpired()` (in `maintenance.ts`) hard-deletes them, fixes counters and removes empty closed threads; it is tested and NOT scheduled anywhere (a test checks `main.ts` does not call it).
- Unread: a counter per member, +1 in the send transaction for every other active member (not for a blocked sender), reset by `read`; sending counts as having read everything before it; `recomputeUnread()` rebuilds a counter from the messages (tested: no drift).
- Notification rule (data only, nothing is sent): `claimUnreadNotification(userId, threadId)` is atomic and true at most once per chat per hour, only with unread, only for an active, un-muted member; `listNotifiable()` lists candidates.
- Account deletion: `deleteUserChat(userId)` removes their messages, Bati chats and 1-1 chats (including the other person's lines in them, the other side no longer sees the chat), their group membership (the group goes on, an admin is kept), their blocks, reports about them, and the name on reports they filed. `DELETED_USER_CHAT_COLUMNS` lists every column that points at a user; a test fails if a new chat table or column is added without being handled. The user-deletion registry (Q15) should call it before it removes media or works.
- A new group member sees only messages from the time they joined.
- Messages: text <= 2000 characters (trimmed, emoji count as one), `meta` <= 2048 bytes, voice <= 180 s. An image or voice message must point at the sender's own `ready` media of the right kind; a work message at the sender's own work or a work that is shown to others (posted, not taken back, not held).

## 5. Images and the 2D expression

An image message is `{kind:'image', mediaId, text?, meta?}`. The picture lives once in `media`; the chat row only points at it. `meta` is opaque JSON for the web to fill (for example `{ "expression": "smile", "mouth": { "open": 0.4 } }`); the server only bounds its size and returns it unchanged. The same `meta` is available on text, voice and work messages for the chat mood effect.

## 6. Numbers (all in `packages/core-types/src/chat.ts`, enforced by the server)

| Limit | Value |
|---|---|
| Text per message | 2000 characters |
| `meta` per message | 2048 bytes |
| Voice length | 180 s |
| Group name | 40 characters |
| Group members (creator included) | 30 |
| Messages sent per person | 30 per rolling minute, 3000 per rolling 24 h (HTTP 429, code `RATE_LIMITED`) |
| Groups created per person | 10 per hour |
| Reports per person | 20 per day |
| Page size | default 30, at most 88 (messages); at most 50 (thread list, ring); ring default 12 |
| Search text | 40 characters |
| Request body | 64 KB (the server-wide limit) |
| Idempotency-Key | 8-64 characters of letters, digits, `_ . : -` |
| Unread push | at most 1 per chat per hour |

Rate limits are counted from the database (messages and reports tables), so they hold across Cloud Run instances.

## 7. Realtime: polling first

- Every `thread_members` row has a `rev` taken from one sequence; every change that matters to a member (new message, delete, read, mute, rename, member change, block) gives that member's row a new `rev`.
- `GET /v1/me/threads` and `/changes` answer `304` when the inbox version has not changed (one small query). `GET /v1/threads/:id/messages` answers `304` when that thread's version has not changed for the viewer. Suggested client rhythm: an open chat polls `messages?after=<last seq>` with `If-None-Match` every 5 s; the Moon polls `/changes?since=<rev>` every 15-30 s.
- Later (not built): an SSE stream (`GET /v1/stream`) can push the same `rev` numbers instead of the client asking. It needs Cloud Run `min-instances >= 1` and a longer request timeout (CORE-DESIGN §13); no response shape would change.

## 8. Tests (at the time of writing)

`apps/core`: 168 passing in this checkout (chat: schema 4, authorization / sending / unread / history / retention / groups / reports / ring / deletion / notification / Bati 35, seed 5, contract on the dummy-data chat 10, contract on the core through the web adapter 15). The two suites that need the whole web app (`webAdapter.contract.test.ts`, and one seed test that reads `apps/web/public`) cannot run in the sparse checkout used here and are unchanged by this work. `tsc` is clean for `apps/core` and for the three web files under `apps/web/lib/core/chat` (checked with a stand-alone tsconfig).

## 9. Decisions made here that the owner should confirm (plain)

1. **Message pages are oldest-first inside a page** (the design sketch said newest first). Easier for the screen; going back uses `before`.
2. **`Idempotency-Key` is required** on send (a missing one is an error), so a retry on a bad connection can never double-send.
3. **Group rules**: any member can add their own mutual ダチ; only an admin can remove somebody or rename; anybody can leave; the longest-standing member becomes admin when the admin leaves; at most 30 members; a group nobody is left in is closed.
4. **A new member does not see older messages** (privacy; they see messages from when they joined).
5. **Block keeps the friendship**; it only hides chat both ways (a 1-1 chat vanishes for both, group lines are filtered).
6. **When a person deletes their account, the whole 1-1 chat with them goes** for the other person too (matches "no half conversation" in CORE-DESIGN §13); in groups only their own lines go.
7. **Sending counts as reading** everything before it.
8. **Friends who never chatted are ordered newest ダチ first** in the far ring (the decision said "by when they became ダチ"; I chose newest first). A friend whose only chat expired (older than 400 days) counts as never chatted.
9. **No search inside message text** (names and group names only), to keep chat content out of search and keep the query cheap.
10. **Reports** can name a message the person can see, or a person they share a chat with, are ダチ with, or have blocked (so ids cannot be probed). The operator list is the function `listOpenReports()`; there is no operator HTTP route yet (the operator tool does not exist).
11. **Rate-limit numbers** in §6 are my proposal.
12. **Block routes** (`/v1/blocks`, `/v1/me/blocks`) are new; the M1 core only read the `blocks` table.
13. **Three new error codes**: `RATE_LIMITED` (429), `IDEMPOTENCY_CONFLICT` (409), `FORBIDDEN` (403).
14. **A sender can delete their own message** (tombstone); not in the original sketch.
15. The optional **lab page** for the chat list was not built (the dummy-data chat in `chatMock.ts` is ready for it).
16. The real environment's start-up check now also refuses test rows in the four chat tables.

## 10. To run it

`pnpm --filter @obolo/core test`; the test environment applies migration 0002 on start (`CORE_ENV=test`); a real environment migrates by hand (`db:migrate`) as in M1. `pnpm --filter @obolo/core seed` also seeds the test chats (viewer with Mio, Sora, a group and a Bati chat).

## 10. Owner decisions (2026-12-20)
Owner accepted the recommended answers for MC section 9, items 1-11 as written (groups: members add own ダチ, admin renames/removes, admin passes to longest-standing; new members see messages from joining; block hides chat only; account deletion wipes the 1-1 chat for both sides, groups only that person's lines; search by names only; rate limits are provisional and tuned in use).
