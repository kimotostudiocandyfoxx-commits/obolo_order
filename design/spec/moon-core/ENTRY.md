# The new world's front door and the real plaza (stage 5A)

Status: built and checked locally (dev:local core, iPhone portrait 390x844 @3x). Nothing here changes what visitors of www.obolo.life see: the old app stays the default; the owner decides the cutover.

## What was added
- **`/enter`** (production address; `/lab/enter` is the same page, kept as a dev address) (page `apps/web/app/lab/enter/page.tsx`, logic `components/enter/EnterApp.tsx`, routing rules `lib/core/entry.ts`, tested). The core flag (`?core=1`, or the one a login stored for the browser session) is required; without it the page only says 「まだ ひらいてないよ」 and requests nothing.
  | state | what happens |
  |---|---|
  | core flag off | quiet note + 「ホームへ」, no request to the core |
  | not signed in | goes to `/login?next=/enter` (returning members: e-mail + 6 digits), which returns here |
  | signed in, profile incomplete | goes to the same login page, which runs the profile flow for a signed-in incomplete account and returns here (the profile components are composed, not edited) |
  | signed in, profile complete | the Moon plaza (3D) with the real ring |
  | core does not answer | 「つながらないよ」 + 「もういちど」 (never a dummy world, never a crash); a dead session (401) goes back to login |
- **Navigation** (`components/enter/EntryNav.tsx`): one round menu button at the top right (only while the plaza is the plain view): ひろば / ダチ (`/lab/dachi`, which has 「ひろばへ」 back) / チャット (opens the plaza's own chat list, the summon pad) / ブルーナ (opens the Bluena shelf) / プロフィール (a read-only sheet with my figure, name, colour, and ログアウト).
- **The plaza on the core** (`components/moon3d/Moon3DLab.tsx`, only when `?core=1` AND signed in; otherwise byte-for-byte the demo plaza):
  - ring = `GET /v1/me/moon/friends` through the chat client (not the mock world); polled every 10 s (every 40 s after repeated failures, not while the tab is hidden or a chat is open); a poll without change rebuilds nothing;
  - friends wear their member colour / robe style from the ring DTO at once (also a friend who joins while the plaza is open); a friend with a generated 3D head wears it (lib/core/coreHeads.ts, unchanged), a friend without one is the stand-in kit (never a hole);
  - my own figure: the generated head when the core has one, else the stand-in head in my saved robe colour (`lib/core/coreRobes.ts`);
  - my placed things come from the core (`?place=1` is the entry's default; the placement store was already core-ready);
  - tap a friend (first tap: fly to them, second: chat) = the existing 3D -> flat hand-over with the poof, the chat is the REAL duo chat with that friend (the same `buildCoreWorld` world as `/lab/moon-chat?with=<userId>`, with `peerId`, my look and the friend's look); leaving returns to the plaza; the sofa and the summon pad still work (the pad lists real DMs only; groups are left out until their real chat is wired);
  - unread marks over friends come from the ring's `unread`.
- **Empty and failure states** (`components/enter/PlazaNotes.tsx`): no friends yet -> 「まだ ダチが いないよ」 + 「ダチを ふやす」 (to the friend codes); ring never came / failed twice -> 「つながらないよ」 + 「もういちど」, the plaza itself stays.

## What is still demo / not done
- Bati's own 3D chat inside the plaza and the dome's collection are the existing local ones (Bluena persistence and placement go through the core flags as before).
- The flat chat figure of a friend is the stand-in chibi (`standInFor`) with their robe colour, ears and glasses drawn on it, or their generated figure when the ring carries one; the 3D stand-in kit and that chibi are not the same person until the member's generated figure / head exist (flags `FACE_FIGURE` / `HEAD3D` are off).
- A friend who becomes ダチ while the plaza is open appears (stand-in or colour) at the next poll; their generated 3D head, if any, shows after the next entry (the heads are loaded once when the world is built).
- No profile editing after sign-up. No `?with=<id>` deep link into the plaza yet (the Dachi list opens the flat chat page, which returns to the Dachi list).
- Group chats on the pad are not wired.

**Update (stage 5D):** the hero, the friends, the chat and the lists now draw one look per member through one resolver (no flip, no red); see LOOK-LINK.md. The two lines above about the stand-in chibi are superseded by it.

## Production entry and THE switch (owner instruction: testers use the real released state)
Member-facing addresses (no "lab"): **`/enter`** (the plaza = front door), **`/friends`** (ダチ: friend codes, list), **`/chat`** (the real duo chat page; the plaza opens the same chat in place), **`/me`** (my profile + ログアウト), **`/login`** (returning members only: e-mail + 6 digits; first-timers arrive by an invite LINK at **`/join/<code>`**, see below), **`/join/<code>`** (invite link: welcome, e-mail, 6 digits, then the profile flow for the new account, then `/enter`). They are thin pages over the same components as the `/lab/*` ones (which stay as dev tools). Constants: `lib/core/newWorld.ts` `ROUTES`.

**The switch: `NEXT_PUBLIC_NEW_WORLD=1`** (a build-time env var of the web project, read only in `lib/core/newWorld.ts`; default unset = OFF).
| | OFF (today) | ON |
|---|---|---|
| core flag | only with `?core=1` (or the flag a login stored) | on for everyone (still needs `NEXT_PUBLIC_CORE_URL`); `?core=0` turns it off for that browser session |
| `/` and `/moon` | the old home / old Moon, unchanged | replaced by a client redirect to `/enter` |
| `/enter /friends /chat /me /login` | work with `?core=1` | work for everyone |
| old routes (/jupiter, /settings ...) | unchanged | unchanged (not front doors; only `/` and `/moon` redirect). Redirecting more is one line per page |
**Cutover:** in the web's Vercel project set `NEXT_PUBLIC_CORE_URL=<core url>` and `NEXT_PUBLIC_NEW_WORLD=1` (Production), redeploy the web. **Rollback:** delete `NEXT_PUBLIC_NEW_WORLD` (or set it to 0) and redeploy; `/` and `/moon` serve the old app again at once; members' core accounts and data are untouched. (Build-time env: a redeploy is needed for either direction; there is no runtime toggle.)

## Invite LINKS (replace typing invite codes; the app stays invite-only)
- **Link**: `https://www.obolo.life/join/XXXXX-XXXXX` (the existing single-use invite code; accepted with or without the hyphen, any case, pasted with spaces). The core builds the base from `INVITE_LINK_BASE` (default `https://www.obolo.life`, no deploy change needed). Links live `INVITE_LINK_DAYS` (default 14) and the operator can pass `--days`.
- **Opening a link never uses it up** (chat apps' link-preview crawlers fetch it): the page only calls `GET /v1/auth/invite/preview?c=<code>` -> `{valid, expired, used, inviterName|null, mana}`, read only, rate limited per client (`INVITE_PREVIEW_PER_MINUTE`, default 20), `no-store`, the same shape for unknown / malformed / used / expired / revoked codes (nothing but the code itself is revealed; never an e-mail). Only the final sign-up verification (`POST /v1/auth/code/verify`) consumes the invite, as before. The page is `noindex` with `referrer: no-referrer`.
- **Screens** (`components/login/LoginFlow.tsx`; thin pages `app/join/[code]`, `app/login`, `app/lab/login`): `/join/<code>`: 「○○さんから しょうたいされたよ」 (only when a member sent it; else 「ようこそ」, plus 「マナ 88 が もらえるよ」 when it carries mana) -> e-mail -> 「おくる」 -> 6 digits -> profile flow (existing) -> `/enter`. An invalid, used, expired or revoked link shows ONE calm screen (「このリンクは もう つかえないよ」, ask the sender for a new one) with no form. The invite lives in the URL (and `sessionStorage` of the tab, never localStorage), so a reload or the round trip to the mail app keeps it; nothing logs the code (the core stores only an HMAC).
- **`/login`**: returning members only (e-mail + 6 digits). The 「はじめて」 plate and the invite-code input are gone. The server answer for an unknown address stays generic; the screen always shows one quiet line (「しょうたいされた ひとだけが はいれるよ。しょうたいの リンクから きてね。」). A small 「コードを もっている」 opens a field that takes a pasted code or a whole link (any case, hyphen or not, spaces) and sends the person to `/join/<code>`. Already minted codes still work (the old API call is unchanged).
- **Auto friendship**: an invite made by a member (`invites.inviter_id`, column already added by migration 0019; no new migration) makes the new member and the inviter mutual ダチ inside the sign-up transaction (idempotent; none when the inviter is no longer active or either blocked the other; the sign-up itself still works). Operator invites have no inviter. Purchased gem invites (6A) carry the buyer as inviter and therefore make the friendship too.
- **Operator**: `dist/auth/mintCli.js` prints `# links` (one per line) then `# codes`; `POST /v1/admin/invites` returns `{codes, links}`; `/core-admin` shows the links with a copy button each and 「ぜんぶ コピー」 (the token stays in memory). Admin can revoke (`POST /v1/admin/invites/:id/revoke`, the link stops at once). Default life 14 days.
- **Member-issued links** (「ともだちを よぶ」, behind `INVITE_MEMBER_ENABLED`, default OFF, not wired into deploy-core.yml): `POST /v1/me/invites` (ONE link, only when none is open), `GET /v1/me/invites` (status; the link itself only while open and only to its owner: derived from the invite id + pepper, nothing kept in clear), `POST /v1/me/invites/:id/revoke`. With the flag off the routes do not exist (404) and the profile sheet shows nothing. 6A says a member-issued invite must be funded by a purchased gem, which is not on sale: so a member's link is a PLAIN invite (no mana is created), capped at `INVITE_MEMBER_MAX` (default 3) used-or-open links per member, one open at a time. The gem-funded path stays the existing checkout (`createPurchasedInvite`). Web: `components/enter/InviteSheet.tsx` (copy, share via `navigator.share` when available, QR drawn on the device with the `qrcode` package, state used/unused, 「とりけす」).
- Tests: `apps/core/test/inviteLinks.test.ts` (18), `apps/web/lib/core/inviteLinks.test.ts` (5); e2e `scripts/e2e/invite-links.mjs` (real core + real web, iPhone 390x844 and 360x740 / 430x932 / 820x1180 stills).
