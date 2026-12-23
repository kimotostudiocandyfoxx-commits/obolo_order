# The new world's front door and the real plaza (stage 5A)

Status: built and checked locally (dev:local core, iPhone portrait 390x844 @3x). Nothing here changes what visitors of www.obolo.life see: the old app stays the default; the owner decides the cutover.

## What was added
- **`/enter`** (production address; `/lab/enter` is the same page, kept as a dev address) (page `apps/web/app/lab/enter/page.tsx`, logic `components/enter/EnterApp.tsx`, routing rules `lib/core/entry.ts`, tested). The core flag (`?core=1`, or the one a login stored for the browser session) is required; without it the page only says 「まだ ひらいてないよ」 and requests nothing.
  | state | what happens |
  |---|---|
  | core flag off | quiet note + 「ホームへ」, no request to the core |
  | not signed in | goes to `/login?next=/enter` (はじめて / おかえり), which returns here |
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
Member-facing addresses (no "lab"): **`/enter`** (the plaza = front door), **`/friends`** (ダチ: friend codes, list), **`/chat`** (the real duo chat page; the plaza opens the same chat in place), **`/me`** (my profile + ログアウト), **`/login`** (はじめて / おかえり, then the profile flow for a new account, then back to `/enter`). They are thin pages over the same components as the `/lab/*` ones (which stay as dev tools). Constants: `lib/core/newWorld.ts` `ROUTES`.

**The switch: `NEXT_PUBLIC_NEW_WORLD=1`** (a build-time env var of the web project, read only in `lib/core/newWorld.ts`; default unset = OFF).
| | OFF (today) | ON |
|---|---|---|
| core flag | only with `?core=1` (or the flag a login stored) | on for everyone (still needs `NEXT_PUBLIC_CORE_URL`); `?core=0` turns it off for that browser session |
| `/` and `/moon` | the old home / old Moon, unchanged | replaced by a client redirect to `/enter` |
| `/enter /friends /chat /me /login` | work with `?core=1` | work for everyone |
| old routes (/jupiter, /settings ...) | unchanged | unchanged (not front doors; only `/` and `/moon` redirect). Redirecting more is one line per page |
**Cutover:** in the web's Vercel project set `NEXT_PUBLIC_CORE_URL=<core url>` and `NEXT_PUBLIC_NEW_WORLD=1` (Production), redeploy the web. **Rollback:** delete `NEXT_PUBLIC_NEW_WORLD` (or set it to 0) and redeploy; `/` and `/moon` serve the old app again at once; members' core accounts and data are untouched. (Build-time env: a redeploy is needed for either direction; there is no runtime toggle.)
