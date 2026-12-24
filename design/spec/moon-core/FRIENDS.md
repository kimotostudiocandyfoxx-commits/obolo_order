# Friends (ダチ) and friend chat in real use (stage 4A)

Status 2026-12-23: built, tested with two synthetic accounts on `dev:local`. Web only behind `NEXT_PUBLIC_CORE_URL` + `?core=1` (the mock stays the default). The old API is not used. Adults 18+ only for now (profile rule); no real photos in tests.

## How two members become ダチ (what the core had, what was added)
Before: the core had `friendships` (mutual rows), blocks and the ring, but **no route that creates a friendship** (only the seed did). Added (`apps/core/src/friends`, migration `0016_friend_codes.sql`):

| Route | Does |
|---|---|
| `POST /v1/me/friend-code` | a fresh one-time code `XXXX-XXXX` (Crockford base32, 40 bits) for me; my older unused codes stop working; 24 h; at most 10 per hour (`RATE_LIMITED`, reason `too_many_codes`) |
| `GET /v1/me/friend-code` | `{ liveUntil }` (is a code out?) - never the code |
| `POST /v1/friends/redeem { code }` | both become mutual ダチ in one transaction, the code is spent. Same person again = `already:true` (a retry after a lost answer is safe). Unknown / expired / spent by somebody else / your own / blocked either way / deleted owner = the **same** `404 invalid_code`, counted as a wrong try: 10 per hour per person (then `429 too_many_wrong`, also for a right code) |
| `DELETE /v1/friends/:userId` | removes both rows (idempotent). The old chat stays readable, nobody can send until they are ダチ again |
| `GET /v1/me/capabilities` | `{ chatImage, chatVideo:false }`: chat pictures are on only when an object store is wired |

**Default way since stage 5E: a friend LINK + QR** (ENTRY.md, "Friend LINKS"). `POST /v1/me/friend-link` {link, expiresAt} (a 12-character token derived from the row id + pepper; same table, same 24 h / single use / 10 per hour, a new one retires the old), `GET /v1/me/friend-link` ({link|null}; only a link-made row can be shown again, a typed code never), `POST /v1/friends/preview { code }` (read only look for a signed-in member: `{valid, self, alreadyFriends, owner|null}`; never spends, never records, the same `valid:false` for unknown / expired / spent / blocked / gone; per-member and per-address rate limit). `redeem` accepts the 8-character typed code and the 12-character link token alike. The typed code stays as the quiet 「コードを いれる」 on `/friends/new`. Tests: `test/friendLinks.test.ts`.

Blocking, report, ring: the existing chat routes (`/v1/blocks`, `/v1/reports`, `/v1/me/moon/friends`).
**Decision (no separate "accept")**: the code is the agreement of the person who shows it; typing it is the agreement of the other. Both are ダチ at once. Only the HMAC of a code is stored (pepper = `AUTH_PEPPER`; without one the dev pepper is used, which only matters in tests). Friends-only (ダチのみ) chat is unchanged: a DM needs a mutual friendship, so a code is the only door.

Web (before 5E; the two code boxes are now the quiet fallback on `/friends/new`): `/lab/dachi?core=1` (`apps/web/app/lab/dachi/page.tsx`, `lib/core/friends.ts`): 「コードを だす」, 「コードを いれる」, the list (the ring; refreshes every 8 s, backs off on errors), 「…」 = 「はずす」 / 「ブロック」 (second tap confirms), 「ブロックしてる」 with 「ゆるす」. Minimal words, brush plates, no emoji. A tap on a friend opens `/lab/moon-chat?with=<userId>`.

## Chat
`/lab/moon-chat` with the core on and signed in (and none of the lab's dummy picks `?cf= ?friend= ?dummy=1`) is the **real** chat: `MoonChatView` gets a core world (`lib/core/chat/coreWorld.ts`: `world.real.meId`) and `peerId`. What changes with a real world (the dummy world is untouched):
- no dummy friend that answers, no opening line, no mock attachments;
- my id comes from the core login; senders are compared with it;
- **one Idempotency-Key per line** (`sendKeyOf(entry key)`): a retry of the same line sends the same key, the core answers with the first message (`replay`), never a duplicate;
- **delivery states**: sending / sent / failed per line; a quiet chip 「おくれなかったよ。もういちど」 retries every failed line (the two-shot layout hides the per-line retry); the offline bar 「つながっていません」 after two failed polls;
- **history**: the newest 60 on open; scrolling to the top loads 40 more (`before` cursor);
- **read marks**: `markRead` on open and when new lines are played (the ring/unread numbers come from the core);
- **unsend** (policy A): the sender's unsend calls `DELETE .../messages/:id`; the core deletes it for everybody and the receiver's saved copy. The receiver's open chat shows the quiet 「送信を取り消しました」 placeholder (from the tombstone in the polled window).

### Realtime: polling with backoff (decision)
Cloud Run runs with min-instances=0 and a 300 s request limit: an SSE stream would be cut every 5 minutes, keep an instance (and the bill) alive for nobody, and needs a reconnect/resume layer. The core already answers `GET /threads/:id/messages` with an ETag (a 304 is one small query), so the web **polls**: every 1.5 s while open, 5 s after 30 s of silence, 12 s after about 3 minutes, 30 s when the tab is hidden, and 2 s doubling to 30 s on errors; it polls at once when the tab becomes visible or the network returns (`lib/core/chat/poll.ts`, tested). The same request carries unsends (a deleted message keeps its place as a tombstone), so there is no second channel. A later SSE can sit on `thread_members.rev` without changing any response shape. Push for unread is still not built.

### Bugs found and fixed on the way
The core's CORS answer allowed only `GET, PUT, PATCH, OPTIONS` and no `If-None-Match`: a browser would have refused **DELETE** (unsend, remove a friend, unblock, leave) and **conditional polling**. Fixed in `apps/core/src/cors.ts` (+ test). This affects every browser use of the core, not only this stage: it needs the redeploy.

## Attachments (pictures) through the core
See ATTACHMENTS.md, section "Through the core". Short: registered, PUT to the presigned R2 URL, completed (the core reads the stored file and accepts only the preset), then an `image` message carries the media id. Videos are **not** part of this stage (the core's message kinds are text / image / voice / work; the picker says 「ビデオは まだ おくれないよ」).

## Tests
- core: `test/friends.test.ts` (14: code rules, idempotence, races, limits, blocked, remove, capabilities, CORS), `test/webFriends.contract.test.ts` (4: the web's own client code against this server incl. a picture upload to the fake store)
- web: `lib/core/friends.test.ts`, `lib/core/chat/poll.test.ts`, `lib/core/chat/upload.test.ts`
- e2e (two synthetic accounts, real e-mail-code login on `dev:local`, iPhone portrait 390x844 @3x): friend code -> redeem -> both rings -> text both ways -> picture -> sender unsend seen by the receiver -> offline send fails, retry arrives exactly once -> remove friend.

## Still mock / not built
- the 3D Moon plaza's friend ring and sofa list still read the dummy world (`buildMoonWorld`); the flat chat and the ダチ screen are real. Wiring the 3D ring to `GET /v1/me/moon/friends` is the next step.
- friend stickers: a real friend draws as a stand-in chibi (look from the ring) with the lab sticker pack; per-user stickers are not stored in the core.
- Bluena work cards in chat need real work ids (the button is hidden in a core chat unless the Bluena store is the core one).
- push for unread, moderation hooks for media (report record with thumbnail hash, classifier), group chat UI, voice messages, video.
