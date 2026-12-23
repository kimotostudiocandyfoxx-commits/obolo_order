# Profile contract (core): request / response shapes and tier rules

Status: CONTRACT for the profile screen's mock adapter and the core server (`apps/core`). Server side is built behind flags that are OFF by default; the core itself is OFF in production. Later changes are **backward compatible** (new optional fields, new enum values the screen may ignore). Types and rules live in code as `packages/core-types/src/profile.ts` (zod + pure functions: `checkDisplayName`, `ageTierOf`, `permissionsOf`, `birthProblem`); the mock adapter should import them, so mock and server give the same answers.

All routes need login (same bearer token as every core route). Errors are `{ code, message, details? }`, `details = { field, reason }` where `reason` is a stable code (the screen maps it to its own words; never show `message`).

## Routes

| Route | Purpose |
|---|---|
| `GET /v1/profile/options` | static menus and rules (colours, robe styles, name length, mask / animal ids, tier table, whether face is possible) |
| `GET /v1/me/profile` | my profile + what I may do |
| `PUT /v1/me/profile` | create or change my profile (idempotent: same body, same result) |
| `GET /v1/users/:id/profile` | someone's public profile (self, friend, or a visitor the owner's ダチのみ lets in) |
| `POST /v1/me/profile/face-photo` | STUB, always refuses (see below) |

## Values

* `memberColor`: `sakura | coral | tamago | wakaba | mint | sky | fuji | ruri` (no "none": a new profile must choose).
* `robeStyle`: `whitish | full` (whitish = the pattern close to white with a hint of the colour; full = the member-colour-like one).
* `avatar` (request): `{kind:'mask', id}` | `{kind:'animal', id}` | `{kind:'face'}`. `id` must be in the catalogue from `GET /v1/profile/options` (`avatarCatalog.mask` / `.animal`; candidate lists, the owner fixes the final menu).
* `avatar` (response): `{kind:'mask'|'animal', id:string}` | `{kind:'face', id:null}` | `null` (not chosen yet).
* `ageTier`: `elementary | junior_high | high_school | adult` (response only, never sent in a request).

## GET /v1/me/profile  ->  200

```json
{
  "complete": false,
  "writable": true,
  "displayName": "たろう",
  "memberColor": null,
  "robeStyle": null,
  "avatar": null,
  "planetAvatar": null,
  "glassesId": null,
  "glassesWear": null,
  "earsId": null,
  "birthSet": false,
  "ageTier": null,
  "guardianConsent": false,
  "faceConsent": null,
  "guardianPermissionChecked": false,
  "permissions": { "planets": false, "avatarKinds": ["mask", "animal"], "facePhoto": false, "faceNeedsGuardianPermission": false, "faceMoonOnly": false, "foreheadGlassesAllowed": false, "purchases": "blocked" }
}
```

* `complete` false until the first successful PUT: show the profile step. `writable` false = the server's `PROFILE_WRITE_ENABLED` is off, PUT answers `FEATURE_DISABLED` (show nothing or a "not open yet" state).
* `birthSet`: a birth year AND month are stored. **Birth year / month are never returned**, not even to the owner (so the screen cannot prefill them; after the first PUT it simply leaves `birth` out).
* `faceConsent`: `{ "version": "1", "acceptedAt": "2026-12-22T09:00:00.000Z", "guardianConsent": false, "guardianPermissionChecked": true } | null` (the latest consent record; every acceptance is kept as history).
* `guardianPermissionChecked` (added): the latest recorded **guardian-permission check mark** ("a parent / guardian allows my face"). It is **self-declared** (a check box, nobody verifies it): **legal item L4 for the lawyer**. Render the check box when `permissions.faceNeedsGuardianPermission` is true.
* `guardianConsent`: true only after a guardian flow records it (not built; this PUT can never set it). It is what opens **purchases** under 18. The check mark never does.
* `glassesId` (added, nullable): one of `round | square | cat | hexagon | heart | star | oval | visor` (also `glasses` in `GET /v1/profile/options`). Only a **face** avatar has glasses.
* `planetAvatar` (added): what the member wears on the planets. Same as `avatar`, except a junior-high member with a face wears the mask / animal they chose for the planets.
* `permissions` (the screen uses these, it does not re-derive them):
  * `planets`: false for `elementary` (Moon only) and while the birth is unknown.
  * `avatarKinds`: the kinds the PUT will accept now. `face` appears only when the tier allows it AND the server flags allow it (today never) AND, under 18, the check mark is recorded.
  * `facePhoto`: the face path exists for this member (tier + server flags). Under 18 the face still needs the check mark: show the check box when `faceNeedsGuardianPermission` and add `face` once it is checked in the same PUT.
  * `faceNeedsGuardianPermission` (added): junior high and high school: true. `faceMoonOnly` (added): junior high: true (face on the Moon only, a mask / animal on the planets).
  * `purchases`: `blocked` (no birth yet) | `needs_guardian_consent` (under 18, no recorded consent) | `allowed` (18+, or consent recorded).

## PUT /v1/me/profile

Request (strict: unknown keys are refused). Send the whole profile every time:

```json
{
  "displayName": "たろう",
  "birth": { "year": 2011, "month": 4 },
  "memberColor": "mint",
  "robeStyle": "whitish",
  "avatar": { "kind": "animal", "id": "fox" }
}
```

* `birth` is **required until `birthSet` is true**, afterwards it may be left out; if sent it must equal the stored value (else `STATE_CONFLICT` / `birth_locked`). Birth cannot be edited by the member (it decides the tier); a correction is a support action later.
* `faceConsent: { "version": "1", "guardianPermissionChecked": true }` is only for `avatar.kind = "face"` (required then). Under 18 `guardianPermissionChecked` must be `true`, otherwise the face is refused (mask / animal always work). The time and the consent version are recorded server side.
* `glassesId` (added, optional, nullable): **required under 18 when `avatar.kind` is `face`** (400 `{field:'glassesId', reason:'required'}`); optional for an adult face; **refused** with a mask / animal avatar (`not_allowed`); an unknown id is `invalid`. Not asking for it keeps older clients working for every case except an under-18 face (which is flag-off today).
* `planetAvatar: { "kind": "mask", "id": "oni" }` (added): **required** for a junior-high face (the mask / animal worn on the planets), **refused** (`not_allowed`) in every other case.
* The `Idempotency-Key` header is accepted and not needed: PUT is naturally idempotent (the same body twice = same state, no second consent record).

Face example (high school; junior high adds `planetAvatar`):
```json
{ "displayName": "みお", "memberColor": "sakura", "robeStyle": "full", "avatar": { "kind": "face" }, "faceConsent": { "version": "1", "guardianPermissionChecked": true } }
```

Response `200`: the same shape as `GET /v1/me/profile` with `complete: true`.

### Display name rules (`checkDisplayName`)

Normalised first (Unicode NFKC, control / invisible characters removed, whitespace collapsed, trimmed); the stored value is the normalised one. 1 to 12 visible characters. Names are **not unique** (two people may both be "たろう"; identity is the id; recommended because short Japanese nicknames collide constantly and a "taken" screen is a poor first minute). Reasons (`details.field = "displayName"`): `name_empty`, `name_too_long`, `name_bad_chars` (`< > " \`), `name_reserved` (obolo, bati, bluena, admin, 運営, 公式 ... as a whole name), `name_looks_like_contact` (`@`, `http`, `://`, `www.`, phone-like digits).

### Birth and tier (`ageTierOf`, `birthProblem`)

The day is unknown, so the person counts as born on the **last day** of the month (the safe side: never treated as older). Age is derived at read time, so a member moves up a tier by itself.

| Tier | Age | planets | avatar kinds | face needs | glasses | purchases |
|---|---|---|---|---|---|---|
| `elementary` | 8-12 | **no (Moon only)** | `animal`, `fullmask` | (no face) | - | needs guardian consent |
| `junior_high` | 13-15 | yes | `face` (only with the check mark, see below), else **`fullmask` only** (no animal, no half mask) | guardian-permission check mark | on the eyes only | needs guardian consent |
| `high_school` | 16-17 | yes | `face`, `mask`, `animal`, `fullmask` | guardian-permission check mark | on the eyes only | needs guardian consent |
| `adult` | 18+ | yes | `face`, `mask`, `animal`, `fullmask` | nothing | eyes or forehead | allowed (own) |

`face` is further limited by the check mark (under 18) and by server flags (`FACE_PHOTO_ENABLED` AND `LEGAL_GATE_L1_L12_PASSED`, both false today), so the tier table says what is allowed in principle and `permissions.avatarKinds` says what works now. Birth reasons (`details.field = "birth"`): `birth_future`, `birth_too_young` (under 8), `birth_too_old` (over 110).

### Errors of PUT

| Status / code | details | When |
|---|---|---|
| 400 `BAD_REQUEST` | `{field, reason}` | `displayName` reasons above; `birth_required`; `birth_*`; `memberColor` / `robeStyle` / `avatar` with reason `invalid` (not in the list); `faceConsent` reason `consent_required` or `consent_not_allowed`; unknown keys reason `unknown_field` |
| 403 `AGE_RESTRICTED` | `{field:'avatar', reason:'tier_not_allowed'}` | face avatar for elementary |
| 403 `AGE_RESTRICTED` | `{field:'faceConsent', reason:'guardian_permission_required'}` | face under 18 without `guardianPermissionChecked: true` |
| 400 `BAD_REQUEST` | `{field:'planetAvatar', reason:'required' \| 'not_allowed'}` | junior-high face without a planet mask; or `planetAvatar` anywhere else |
| 403 `FEATURE_DISABLED` | `{field:'avatar', reason:'face_disabled'}` or none | `PROFILE_WRITE_ENABLED` off; or face avatar while the face flags are off |
| 409 `STATE_CONFLICT` | `{field:'birth', reason:'birth_locked'}` | `birth` differs from the stored one |
| 401 | | no / bad token (as everywhere) |

## GET /v1/profile/options  ->  200

```json
{
  "memberColors": ["sakura","coral","tamago","wakaba","mint","sky","fuji","ruri"],
  "robeStyles": ["whitish","full"],
  "displayName": { "min": 1, "max": 12 },
  "glasses": ["round","square","cat","hexagon","heart","star","oval","visor"],
  "avatarCatalog": { "mask": ["fasnacht","greek","..."], "animal": ["cat","dog","..."] },
  "ageTiers": [ { "tier": "elementary", "minAge": 8, "maxAge": 12, "planets": false, "avatarKinds": ["mask","animal"], "faceNeedsGuardianPermission": false, "faceMoonOnly": false, "purchases": "needs_guardian_consent" } ],
  "birth": { "minAge": 8, "maxAge": 110 },
  "facePhoto": false
}
```

## GET /v1/users/:id/profile  ->  200 (what a friend sees)

```json
{ "id": "…", "displayName": "たろう", "memberColor": "mint", "robeStyle": "whitish", "avatar": { "kind": "animal", "id": "fox" }, "planetAvatar": { "kind": "animal", "id": "fox" }, "glassesId": null }
```

Nothing else is ever returned about another person here: no birth, no tier, no consent, no guardian flag. Self and mutual friends always see it; a stranger only while the owner's (effective) ダチのみ is off, else `403 FRIENDS_ONLY`; a blocked pair, a missing or deleted user is `404`.

## POST /v1/me/profile/face-photo and GET (the figure job, stage 2B; built, flags OFF by default)

Details, measurements and legal items: `FACE-FIGURE.md`. Summary of the contract:

* **Gate** (answered BEFORE the body is read, one answer whichever flag is closed): `FACE_PHOTO_ENABLED` AND `LEGAL_GATE_L1_L12_PASSED` AND `FACE_FIGURE_ENABLED` AND a generator is wired, else `403 FEATURE_DISABLED` (also on GET). No login = 401.
* **Consent first (owner card, text version `face-2026-12-v2` (v1 = the earlier wording, now outdated: members who accepted it are asked again))**: before the camera the screen shows the consent card (two checkboxes). The profile PUT then carries `faceConsent.photoConsent = { version: 'face-2026-12-v1', adultConfirmed: true, ownFaceConfirmed: true }` (both must be true and the version current, else `400 {faceConsent, consent_incomplete | consent_version_unknown}`; under 18 `403 {faceConsent, adult_only}`); it is recorded append-only in `face_consents` (no photo data). `GET /v1/me/profile` shows `faceConsent.photoConsent {version, adultConfirmed, ownFaceConfirmed, current}`. The photo route answers `403 FORBIDDEN {faceConsent, photo_consent_required | photo_consent_outdated}` BEFORE reading the body when the latest record is not the current version with both boxes; a changed text version asks everybody again.
* **Who**: the member must already have a SAVED **adult** face profile (`avatar.kind = face`, `glassesId`, `earsId`; the ears in the saved profile are what gets painted). No such profile: `409 STATE_CONFLICT {profile, face_profile_required}`. Under 18: `403 AGE_RESTRICTED` (out of scope for now). So the screen saves the profile first (a provisional colour is fine, the final PUT overwrites it) and then sends the photo.
* **POST** body = the photo as raw bytes (`image/jpeg | image/png | image/webp`; the type header is not trusted, the first bytes decide) or `multipart/form-data` with a `photo` part. Limit `FIGURE_MAX_PHOTO_BYTES` (6 MB; the screen shrinks to <= 1280 px JPEG first, which also drops EXIF). Optional `Idempotency-Key` header: the same key never starts or pays for a second generation. Answer `202` (`200` for a repeated key) with the status below. Errors: `400 {photo, empty|bad_type|too_large}`, `409 {job, job_running}` (one at a time), `429 RATE_LIMITED {job, daily_limit}` (3 per member per rolling 24 h, failed ones count) or `{job, budget_exhausted}` (total cost cap).
* **GET** (poll every 1-2 s while `generating`; typical 30-40 s): `{ state: idle|generating|ready|failed, jobId, figureUrl, figureThumbUrl, figureVersion, errorCode, remainingToday }`. `errorCode` (when failed): `upstream | quality | timeout | budget | internal`. The screen maps `state` to `StageProps.photo.state`.
* **The photo is never stored, logged or sent anywhere else.** It lives in server memory during one generation attempt (a Buffer that is overwritten with zeros in `finally`, success or failure) and goes only to the generator. Only the two finished files are stored (webp with alpha, 512x768 and 256x384) as media rows + `head_assets` tiers `fig` / `figt` (own quota-free pattern), previous figure removed. State, cost and counters live in `figure_jobs`.
* **New fields** (all nullable, also absent for older cores, backward compatible): `figureUrl`, `figureThumbUrl`, `figureVersion` in `GET /v1/me/profile`, `GET /v1/users/:id/profile`, the friend ring items and chat members. A client that sees `figureUrl` draws it instead of the stand-in chibi and does not draw the ears / glasses overlay (they are painted in); the member colour is applied with the runtime recolour (`apps/web/lib/memberColor/robeMasks.ts`).

## Migration note for the screen

Existing members have a name (copied from the old login) and no profile: `complete:false`, `birthSet` true only if a birth month is stored (never, today), colour / robe / avatar `null`. The profile step must run for them too; the member colour stays unset (untinted) until they choose. Once `complete` is true the old login's name no longer overwrites the core name.

## Other server effects (added with the build; not part of the screen's request shapes)

* Elementary-school members (by the stored birth year-month) are Moon only: `GET /v1/plazas`, `GET /v1/plazas/:userId/:planet[/works|/flying]` and `PATCH /v1/plazas/me/:planet` answer `403 AGE_RESTRICTED` for them. A member with no birth stored is not restricted by this check (but `permissions.planets` is false until the profile is complete).
* The existing under-15 rule stays: under 15 is friends-only whatever the switch says (`effectiveFriendsOnly`), so strangers get `403 FRIENDS_ONLY` on `GET /v1/users/:id/profile` too.
* New error codes: `FEATURE_DISABLED` (403), `NOT_IMPLEMENTED` (501); error bodies may carry `details`.
* Not yet in the friend ring / chat member DTOs: `robeStyle` and `avatar` (they carry `memberColor` today). Until they are added there, fetch `GET /v1/users/:id/profile`.


## Update: owner decisions of 2026-12-22 (supersede anything above that disagrees)

* **New avatar kind `fullmask`** (`{ "kind": "fullmask", "id": "oni" }`, id from `avatarCatalog.fullmask` in `GET /v1/profile/options`; candidate list, art decides). Junior high may pick ONLY this. Elementary: `animal` or `fullmask`. A kind the tier may not pick is `403 AGE_RESTRICTED {field:'avatar', reason:'tier_not_allowed'}` (this also applies to `mask` / `animal` for junior high, which used to be allowed). The plain `mask` kind (half masks) stays for high school and adults.
* **Junior high has no face at all**, so `planetAvatar` in the request is **superseded**: always refused (`400 {planetAvatar, not_allowed}`); in responses `planetAvatar` stays and always equals `avatar`; `permissions.faceMoonOnly` stays and is always `false`.
* **Every face avatar** (high school and adults, no null) must send three more fields; missing / null is `400 {field, reason:'required'}`:
  * `glassesId`: `round | square | cat | hexagon | heart | star | oval | visor` (`glasses` in options)
  * `glassesWear`: `eyes | forehead` (`glassesWear` in options). `forehead` only for 18+; under 18 it is `403 AGE_RESTRICTED {glassesWear, eyes_required}`. Use `permissions.foreheadGlassesAllowed` to show the choice.
  * `earsId`: an animal id (same list as the animal avatars, `ears` in options)
  A non-face avatar takes none of the three (`not_allowed`; `null` is fine). Unknown values are `invalid`. Switching away from a face clears them.
* **Read fields (profile and friends' view):** `glassesId`, `glassesWear`, `earsId` (each nullable); the friend view still shows nothing about birth, tier or consent.
* **Sign-up is invite-only** (section "Login" in `CORE-TEST-ENV.md`): `POST /v1/auth/code/request` takes an optional `inviteCode` string; the answer never tells whether it was valid.


## Update 2 (owner, later the same day; supersedes the junior-high lines above)

* **Junior high (13-15) is back to the high-school rule for a face:** check mark recorded (`faceConsent.guardianPermissionChecked: true`) -> `face` is allowed, with `glassesId` + `glassesWear: 'eyes'` (forehead refused, `eyes_required`) + `earsId` required. **Unchecked -> `fullmask` only** (no animal, no half mask). A junior-high face is **not** Moon-only and has **no** planet mask: `planetAvatar` in the request stays refused and in responses equals `avatar`; `permissions.faceMoonOnly` stays and is always false. `permissions.avatarKinds` for a junior-high member is `['fullmask']` until the mark is recorded, then `['face','fullmask']` (flags permitting); `faceNeedsGuardianPermission` is true for junior high and high school.
* **Elementary (8-12):** never a face; `animal` or `fullmask`.
* **The menus grow.** The UI must render whatever `GET /v1/profile/options` returns (`avatarCatalog.mask|animal|fullmask`, `glasses`, `glassesWear`, `ears`, `memberColors`, `robeStyles`) and never hard-code a list. To add an item: add its id to the list in `packages/core-types/src/profile.ts` (one place; ids are lower-case letters, digits, hyphens, 2-24 characters), add its art, ship. No migration, no screen change. Never remove or rename an id members may have chosen. A new kind of thing (e.g. accessories) is a new list plus new fields: ask first.

### Face photo: requirements for the FUTURE photo route (nothing is built; flags stay off)

1. The original photo is **discarded right after the stylised (cartoon, with glasses) result is made**; only the stylised result is kept. No original is stored, logged or sent to anyone who keeps it.
2. Any external processing service must be configured **not to retain the image and not to train on it** (contract term, checked before use).
3. The photo never reaches a server before `FACE_PHOTO_ENABLED=true` AND `LEGAL_GATE_L1_L12_PASSED=true`.
4. **Legal item for the lawyer (L-list):** the stylised result and anything derived from the face (e.g. a 3D head) may still count as personal information; minors (13-17) with only a self-declared guardian check mark (L4); consent text version and retention.
