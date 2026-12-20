# M1 on the iPad: what to provision, and the exact check (owner)

Status 2026-12-20 (run 2). The code is done and tested locally (core + web adapter, see `M1-PLAN.md` §11). Nothing is deployed and nothing was created in the cloud. This page is what you do once, to try it on the iPad.

## JA summary (日本語)
1. 「core-test」用に、テスト専用のデータベースとサーバーを1つずつ用意します（本番とは別。下の A〜D）。
2. 用意できたら GitHub の「Deploy core (test)」を手で1回動かします（ブランチへの push では動きません）。
3. テスト用のデータを入れます（E）。写真と曲のファイルを入れる置き場所も必要です（F）。
4. ウェブ側は「プレビュー」だけに、つなぐ先のアドレスを入れます（G）。本番サイトには入れません。
5. iPad で、プレビューのアドレスに `?core=1` をつけて開きます。切ると元どおり（`?core=0`）。ダチのみは1つのスイッチで、知らない人には「ダチだけ」とだけ出ます。

## A. Database (Cloud SQL, the existing instance is fine for the test environment)
- Create a database `obolo_core_test` (own database, not the old API's). A separate instance is required before M5, not now.
- Create a database user for it; build the URL `postgres://USER:PASSWORD@/obolo_core_test?host=/cloudsql/PROJECT:asia-northeast1:INSTANCE`.
- Secret Manager: create the secret `obolo-core-test-database-url` with that URL (the deploy reads `:latest`).

## B. Service account
- Create `obolo-core-runtime@PROJECT.iam.gserviceaccount.com` with roles: Cloud SQL Client, Secret Manager Secret Accessor (on that one secret only). Nothing else.
- The existing deployer service account (`obolo-deployer`) must be allowed to act as it (Service Account User on `obolo-core-runtime`).

## C. Artifact Registry
- The existing repository `obolo` in `asia-northeast1` is used (image `obolo-core-test`). Nothing new unless it does not exist.

## D. GitHub repository variables (Settings > Secrets and variables > Actions > Variables)
| Variable | Value |
|---|---|
| `CORE_DEPLOY_ENABLED` | `true` (the switch; absent = the workflow does nothing) |
| `CORE_OLD_API_URL` | the old API's public address (the core asks it `GET /me` to know who a token belongs to) |
| `CORE_TEST_MEDIA_PUBLIC_BASE` | public base of the test media bucket, with a trailing slash (F) |
| `CORE_CORS_ORIGINS` | optional: extra web origins (comma list). Built in already: `https://obolo.life`, `https://www.obolo.life`, `https://oboloorder-web*.vercel.app` previews |
No secrets go into GitHub. `GCP_PROJECT_ID` and `GCP_PROJECT_NUMBER` already exist.

## E. First deploy and the test data (once)
1. Actions > "Deploy core (test)" > Run workflow (branch `claude/solar-system-home-planets-ew766y`). Check the job's last step: `/healthz` answers `{"ok":true,"db":"ok","env":"test","test":true,...}`. The service migrates its own test database on start.
2. Seed (from any machine that can reach the database, e.g. Cloud SQL Auth Proxy on port 5432; the old database is never touched):
   `CORE_ENV=test DATABASE_URL=postgres://USER:PASSWORD@127.0.0.1:5432/obolo_core_test SEED_MANIFEST=./seed-media-manifest.json pnpm --filter @obolo/core seed`
   It refuses to run unless `CORE_ENV=test` and the database is marked test. It writes `seed-media-manifest.json` (which file goes under which bucket key). Run it again before each check: it refreshes the times, so the "flying" works fly again.
3. Link ONE real old test account (it gets the same id in the core and becomes a ダチ of the seeded ミオ and ソラ):
   `CORE_ENV=test DATABASE_URL=... pnpm --filter @obolo/core link-old-user -- <old user uuid> "テスト"`

## F. Media bucket (R2 or Cloud Storage), test only
- A bucket with a public base URL and CORS `Access-Control-Allow-Origin: *` for GET (the 3D scenes load the pictures as textures; without CORS the pictures stay blank).
- Upload every file of `seed-media-manifest.json`: object key = `key`, content = `apps/web/public/<source>` (766 keys from 49 distinct files in apps/web/public).

## G. Web preview (not production)
- Vercel > Project > Settings > Environment Variables: `NEXT_PUBLIC_CORE_URL` = the Cloud Run URL of `obolo-core-test`, scope **Preview only**. Leave Production empty: with it empty the adapter does not exist for that build.
- Redeploy a preview of the working branch. The variable is read at build time.

## H. The iPad check
Open `<preview>/lab/planet/jupiter?core=1` while signed in with the linked old test account.
1. A small label 「コア」 at the bottom left = the core is on. No label = off (or `NEXT_PUBLIC_CORE_URL` missing in that build).
2. Jupiter: the six friends fly round, the oshi trees show their words. Fly to ミオ (tap a friend, tap the little face on the card): the escort flight plays, 「ミオのジュピター」 appears. The door opens the room with 2 rings (folders) and 42 works. Sit on the sofa there: the host's own flying works play.
3. Tap ユキ's little face: only a calm note 「ユキのジュピターは ダチだけ」, no flight (ユキ has ダチのみ on and is not your ダチ). ソラ also has ダチのみ on but she is your ダチ, so she opens.
4. Mercury: `<preview>/lab/planet/mercury?core=1`: the same people (ミオ, ソラ, ハル, ミナ), song jackets, their rooms.
5. Switch off: `?core=0` (or remove the variable): everything is as before, with no request to the core.
6. Sign off, or send the fix list. Rollback = remove `NEXT_PUBLIC_CORE_URL` and redeploy; the core keeps running harmlessly (scale to zero).

## I. Alerts (optional, after the first deploy)
`apps/core/ops/ALERTS.md` has the two log queries (5xx, slow) and the three steps to make them alerts.
