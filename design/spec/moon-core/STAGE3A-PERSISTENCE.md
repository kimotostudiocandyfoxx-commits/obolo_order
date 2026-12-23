# Stage 3A: what a member makes is saved by the core (works, Bluena collect, placement)

Status: built and tested locally on the core (PGlite) and the web (`?core=1`). Nothing is deployed. All of it is OFF by default (server flags below; the web only uses the core when `NEXT_PUBLIC_CORE_URL` is set AND `?core=1`). Adults only (18+); no under-18 path. The old API is not used or ported.

## What is real now (core + web adapter, tested)
| Part | Core | Web | Flag |
|---|---|---|---|
| **Works** (own art / songs) | `POST /v1/works` (existing, Idempotency-Key), `GET /v1/me/works`, `GET /v1/works/:id`, **new** `DELETE /v1/works/:id` (soft delete, repeatable, files stop counting) | `lib/works/store.ts` (mock) + `coreWorks.ts`; own planet = the existing plaza routes (flying / inside); Bluena "made" row = the `made` list of `GET /v1/me/bluena` | none new (routes existed) |
| **Bluena collect** | migration `0012`; `GET /v1/me/bluena` (whole shelf), `POST /v1/me/collects {messageId \| workId}` (idempotent, `SAVED_LIMIT` 8888, `BAG_FULL` = unpaid storage bill), folders: `POST/PATCH/DELETE /v1/me/collect-folders[/:id]`, `PUT .../order`, `POST/DELETE .../:id/items[/:itemId]`, `PUT .../:id/items/order`; `If-Match` optional (409 `STALE_VERSION`); limits 888 folders / 8888 per folder; **unsend policy A**: `deleteMessage` deletes every copy made from the message (and its folder entries, bumping folder versions) | `lib/bluena/store.ts` (mock) + `coreStore.ts` + `shelfSync.ts` (the browser's pure folder ops -> core calls) + `useCoreShelf.ts` (BluenaButton) + the chat "しまう" button (`MoonChatView.saveItem`) | `COLLECT_CORE_ENABLED` |
| **Placement** | migration `0013`; `GET /v1/me/placements`, `PUT/DELETE /v1/me/placements/:spot` (own items only; schema v2: `s1..s8`, rot 0..7; same rules as the web, `src/placement/rules.ts`; refusal = 422 with `details.reason` = the web's `Reason`) | `lib/moon3d/placementCoreStore.ts` (same `PlacementStore` interface as the mock), chosen in `components/moon3d/placementSetup.ts` when `?core=1`; `?placestore=local` still wins | `PLACE_CORE_ENABLED` |

Drift pins (like `webProfile.contract.test.ts`): `apps/core/test/webPlacement.contract.test.ts` (spots, rotation, limits, budget, catalogue rows, 500+ verdicts), `webBluena.contract.test.ts` (limits, shelf shape), `webWorks.contract.test.ts`.

## Still mock / not built
- Real file upload needs R2 (stage 2A backend); the local lab uses `PUT /dev-upload/*` on `dev:local`. `ATTACH_NETWORK_UPLOAD` (chat attachments) is unchanged (false).
- **Bundles** (round "まとめ", `bundles` tables) and **Bati version bundles** (`origin.threadId` on a work) are not in the core: they stay local to the browser session and are not saved.
- Moving a folder entry between folders is sent as add + remove (no atomic `move` call); `GET .../:id/items` pages and the nightly orphan sweep are not built (reads skip deleted works / missing files instead).
- A chat picture the member SENDS from the phone is not a work and is not on the shelf; only received items are kept.
- `BAG_FULL` is the unpaid-storage-bill state (the core has no "paid bytes" quota yet); the lab's byte meter (`usageOf`) is still the mock's.
- Making a work (Bati make, mana charge) is stage 4; works are created through the existing `POST /v1/works`.
- Friends' placed items are never sent or drawn (first release draws only the viewer's own).
- "Delete me" helpers exist (`deleteUserBluena`, `deleteUserPlacements`) but the account-deletion flow does not call them yet.

## Local e2e
`flock /tmp/claude-0/heavy.lock node scripts/e2e/stage3a-persist.mjs` (core `dev:local` + web dev server, iPhone 390x844 @3x, synthetic cartoons only): 16 checks, stills + video in `OUT` (default `/tmp/claude-0/stage3a-out`).
