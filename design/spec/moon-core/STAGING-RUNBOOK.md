# Staging runbook for the new core (owner-only steps) / 新コア ステージング手順書（オーナー専用）

Status 2026-12-23 (stage 2A). **Nothing is deployed, nothing was created in the cloud, no money was spent, no repository variable or secret was touched.** The code and the workflow are ready; the steps below are the part only the owner can do (the sandbox that built this cannot reach Google Cloud, Cloudflare, Resend, GitHub settings or Vercel).
2026-12-23 時点（段階2A）。**何もデプロイしていません。クラウドには何も作っていません。お金も使っていません。GitHub の変数・シークレットにも触っていません。** コードと GitHub Actions の設定は用意済みです。下の手順は、オーナーにしかできない部分です。

Rules that never change / 変わらないルール
- The old API (`obolo-api`, its database, its secrets, its R2 bucket) is **not touched and not used**. The new core never calls it. / 古い API（サービス・データベース・シークレット・バケット）には**触りません。使いません。**
- **Never paste a key, password or token into the chat or into a file in the repo.** The commands below read them from a hidden prompt and send them straight to Secret Manager. / キー・パスワードを**チャットやリポジトリのファイルに貼らない**。下のコマンドは、画面に出ない入力で受けて、そのまま Secret Manager に入れます。
- Test data only. Real members come only at the cutover (section 6). / ここは練習用です。本物の利用者は、切り替え（6章）のあとです。

---

## 0. The shortest path / いちばん短い道

**Strictly needed before the FIRST deploy (nothing starts without all of them) / 最初のデプロイの前に、全部必要:**
1. Read what exists (step 1) — especially the Cloud SQL **connection limit**. / いまあるものを確認（手順1）。特に Cloud SQL の**接続数の上限**。
2. New database + user inside the existing instance, and the secret with its URL (steps 2–3). / 既存インスタンスの中に新しい DB とユーザー、その URL のシークレット（手順2〜3）。
3. Login pepper secret (step 3). / ログイン用ペッパーのシークレット（手順3）。
4. Runtime service account and its permissions (step 4). / 実行用サービスアカウントと権限（手順4）。
5. R2 bucket for the core + its key (step 5). / コア専用の R2 バケットとキー（手順5）。
6. Resend: a sender address on the registered domain + a NEW API key (step 6). / Resend：登録済みドメインの新しい送信元アドレス＋**新しい** API キー（手順6）。
7. GitHub repository variables, `CORE_DEPLOY_ENABLED=true` last (step 7). / GitHub の変数（最後に `CORE_DEPLOY_ENABLED=true`）（手順7）。
8. Run the workflow by hand (step 8). / 手でワークフローを動かす（手順8）。

**Can wait until after the first deploy / 最初のデプロイのあとでよい:** bucket CORS (step 10), invite codes (step 11), mail and login test (step 12), file upload test (step 13), the nicer media address (step 5 option), Vercel preview (step 14), alerts, ffprobe.

Each step: **What / Where / Expected / Rollback** (何を・どこで・うまくいった時の見え方・戻し方).

---

## 1. What is known, what is not (read from the repo) / わかっていること・わからないこと

| Item | Known from the repo | Unknown (the owner must look) |
|---|---|---|
| Google Cloud project | The id is the repo variable `GCP_PROJECT_ID` (number: `GCP_PROJECT_NUMBER`). Region `asia-northeast1` (Tokyo). | The id itself (not in files). |
| Cloud SQL instance | Name `obolo-pg` is the default in `deploy-core.yml` and in the old docs. It was created as **db-f1-micro** (`readiness.md`). | Whether it is still f1-micro, its **max connections** (f1-micro: about 25), disk size, whether backups are on. |
| Deploy service accounts | `obolo-deployer@PROJECT` (via Workload Identity pool `github`) deploys the old API. The core expects `obolo-core-runtime@PROJECT` as its runtime account. | Whether `obolo-core-runtime` exists (it was "to be created" in `M1-IPAD-CHECK.md`) and whether the deployer may create Cloud Run **jobs**. |
| Artifact Registry | Repository `obolo` in `asia-northeast1`. | That it still exists. |
| Secrets | Old names: `obolo-resend-api-key`, `obolo-r2-access-key-id`, `obolo-r2-secret-access-key`, `obolo-admin-token`. The core uses **its own new names** (step 3). | Nothing needed from the old ones. |
| R2 | Old bucket `obolo-media`, public address `https://media.obolo.life`, repo variables `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_PUBLIC_BASE`. A custom domain on R2 needs the DNS zone in Cloudflare, so **`obolo.life` DNS is very likely on Cloudflare** (inference). | The account id (same variable), whether the old token covers new buckets, where DNS really is. |
| Resend | The old API sends mail with `EMAIL_FROM` from "a domain verified at Resend" (`deploy-api.yml`). | **Which domain** is verified, whether SPF/DKIM are still green, the plan/limits, who owns the account. |
| Web | Production web `https://www.obolo.life` (also `obolo.life`) on Vercel project `obolo-order-web`. The web talks to the core only with `NEXT_PUBLIC_CORE_URL` + `?core=1`. | Where DNS is edited. |
| Core code | Native e-mail-code login, invite-only sign-up, real Resend sender (tested against a fake only), R2 backend (tested against a fake S3 and the AWS signing examples only). | **Nothing was ever run against the live Google, Cloudflare or Resend services.** |

---

## 2. The steps / 手順

Open **Google Cloud Shell** (the `>_` button at the top right of console.cloud.google.com, project selected). All commands below are for Cloud Shell. Set the names once per Cloud Shell session / まず Cloud Shell で、名前を一度だけ入れます:

```
export PROJECT_ID="<your GCP project id>"
export REGION=asia-northeast1
export INSTANCE=obolo-pg          # change if step 1 shows another name
gcloud config set project "$PROJECT_ID"
```

### Step 1 — Read what exists (read only) / いまあるものを見る（読むだけ）
- **What / 何を**: check the database instance, accounts, registry. / インスタンス・アカウント・レジストリを確認。
- **Where / どこで**: Cloud Shell.
```
gcloud sql instances describe "$INSTANCE" --format="value(settings.tier,settings.dataDiskSizeGb,state,settings.backupConfiguration.enabled)"
gcloud sql databases list --instance "$INSTANCE" --format="value(name)"
gcloud iam service-accounts list --format="value(email)"
gcloud artifacts repositories list --location "$REGION" --format="value(name)"
```
Then Console → SQL → `obolo-pg` → **Cloud SQL Studio** → log in as user `postgres` → run `SHOW max_connections;` and `SELECT count(*) FROM pg_stat_activity;` / コンソール → SQL → Studio で上の2行を実行。
- **Expected / 見え方**: tier (e.g. `db-f1-micro`), the old database names, an `obolo-deployer@…` account, repository `obolo`. If `max_connections` is about 25 and the old API already uses many, **do not reuse the instance**: go to the cost section 5 (option B) and create a small second instance instead. The core is set to at most 2 instances × 4 connections = 8 (the migration job: 1). / `max_connections` が25前後で、古い API がすでに多く使っているなら、**この共有はやめて**、5章（B案）の小さい別インスタンスを作ってください。コアは最大 8 本（2台×4本）です。
- **Rollback / 戻し方**: nothing changed. / 何も変えていません。

### Step 2 — New database and user in the existing instance / 既存インスタンスの中に新しい DB とユーザー
- **What**: database `obolo_core_test` and user `obolo_core_test`. The old databases and users are not touched. / 古いものには触りません。
- **Where**: Cloud Shell, then Cloud SQL Studio (one SQL line).
```
DB_PASS=$(openssl rand -hex 24)
gcloud sql databases create obolo_core_test --instance "$INSTANCE"
gcloud sql users create obolo_core_test --instance "$INSTANCE" --password "$DB_PASS"
printf 'postgres://obolo_core_test:%s@/obolo_core_test?host=/cloudsql/%s:%s:%s' "$DB_PASS" "$PROJECT_ID" "$REGION" "$INSTANCE" \
  | gcloud secrets create obolo-core-test-database-url --data-file=- --replication-policy=automatic
unset DB_PASS
```
Then in **Cloud SQL Studio**, log in as `postgres`, choose database `obolo_core_test`, run / そのあと Studio（`postgres` でログイン、DB は `obolo_core_test`）で1行:
```
ALTER DATABASE obolo_core_test OWNER TO obolo_core_test;
```
(Without it the core cannot create its tables. / これが無いと、表が作れません。)
- **Expected**: `gcloud secrets versions list obolo-core-test-database-url` shows 1 enabled version. / バージョンが1つ出る。
- **Known risk (unverified)**: a user made this way can log in to the instance and name other databases; it has no rights on the old tables unless the old setup granted them to everyone. Do not change the old database to test this. / このユーザーは他の DB に接続はできますが、古い表を読む権限は（古い設定が全員に許していない限り）ありません。確認のために古い DB をいじらないでください。
- **Rollback**: `gcloud sql databases delete obolo_core_test --instance "$INSTANCE"`, `gcloud sql users delete obolo_core_test --instance "$INSTANCE"`, `gcloud secrets delete obolo-core-test-database-url`.

### Step 3 — The other secrets (hidden input) / ほかのシークレット（画面に出ない入力）
- **What**: login pepper (made here), Resend key, R2 keys (typed hidden; you get the Resend and R2 values in steps 5–6, so do those two lines after them). / ペッパーは今作る。Resend と R2 のキーは、手順5・6で作ってから、下の2行を実行。
```
# login pepper: 64 random characters. If it is LOST or CHANGED, every login code, session and invite becomes invalid.
openssl rand -hex 32 | tr -d '\n' | gcloud secrets create obolo-core-test-auth-pepper --data-file=- --replication-policy=automatic

# after step 6 (type or paste the Resend key; nothing is shown)
read -rs RESEND_KEY; printf '%s' "$RESEND_KEY" | gcloud secrets create obolo-core-test-resend-api-key --data-file=- --replication-policy=automatic; unset RESEND_KEY

# after step 5 (R2 key id, then secret)
read -rs K1; printf '%s' "$K1" | gcloud secrets create obolo-core-test-r2-access-key-id --data-file=- --replication-policy=automatic; unset K1
read -rs K2; printf '%s' "$K2" | gcloud secrets create obolo-core-test-r2-secret-access-key --data-file=- --replication-policy=automatic; unset K2
```
- **Expected**: `gcloud secrets list --filter="name~obolo-core-test"` shows 5 secrets. / 5つ出る。
- **Rollback**: `gcloud secrets delete NAME` for each. (Back up the pepper in your password manager first if you keep it.) / 消す前に、ペッパーはパスワード管理に控えを。

### Step 4 — Runtime service account and permissions / 実行用アカウントと権限
- **What**: the account the core runs as. It may read exactly the five secrets and use Cloud SQL, nothing else. / コアが動く時のアカウント。5つのシークレットと Cloud SQL だけ。
```
SA="obolo-core-runtime@${PROJECT_ID}.iam.gserviceaccount.com"
DEPLOYER="obolo-deployer@${PROJECT_ID}.iam.gserviceaccount.com"      # the account the old deploy already uses; check name in step 1
gcloud iam service-accounts describe "$SA" >/dev/null 2>&1 || gcloud iam service-accounts create obolo-core-runtime --display-name "obolo core runtime"
gcloud projects add-iam-policy-binding "$PROJECT_ID" --member "serviceAccount:$SA" --role roles/cloudsql.client --condition=None
for S in obolo-core-test-database-url obolo-core-test-auth-pepper obolo-core-test-resend-api-key obolo-core-test-r2-access-key-id obolo-core-test-r2-secret-access-key; do
  gcloud secrets add-iam-policy-binding "$S" --member "serviceAccount:$SA" --role roles/secretmanager.secretAccessor
done
gcloud iam service-accounts add-iam-policy-binding "$SA" --member "serviceAccount:$DEPLOYER" --role roles/iam.serviceAccountUser
```
(Run the loop after all five secrets exist. / ループは5つ揃ってから。)
- **Unverified**: the deployer can already create/update Cloud Run **services**; whether it can create **jobs** (the migration and admin jobs) is unknown. If step 8 fails at "Migrate the database" with a permission error, either `gcloud projects add-iam-policy-binding "$PROJECT_ID" --member "serviceAccount:$DEPLOYER" --role roles/run.developer`, or set the repo variable `CORE_SKIP_JOBS=true` (the service then migrates itself on start; invites are minted from your machine, step 11 option B). / ジョブを作る権限があるかは不明。エラーなら上の1行、または変数 `CORE_SKIP_JOBS=true`。
- **Rollback**: `gcloud iam service-accounts delete "$SA"` (also removes its bindings).

### Step 5 — The core's own R2 bucket and key / コア専用の R2 バケットとキー
- **What**: bucket `obolo-core-test-media` (NOT `obolo-media`), a token that can touch only that bucket. / 古いバケット `obolo-media` は使わず、新しいバケットだけ。
- **Where**: dash.cloudflare.com → R2.
1. **Create bucket** → name `obolo-core-test-media`, location automatic (Asia-Pacific hint is fine). / バケット作成。
2. Bucket → **Settings → Public access**: either **Custom Domain** `media-test.<your domain>` (recommended; needs the domain's DNS in this Cloudflare account) or temporarily **R2.dev subdomain → Allow Access** (rate limited, test only). Copy the https address: this is `CORE_TEST_MEDIA_PUBLIC_BASE`. / 公開アドレスを有効に（独自ドメインがおすすめ。r2.dev は練習用）。このアドレスを控える。
3. R2 overview → **Manage R2 API Tokens → Create API token** → permission **Object Read & Write**, **Apply to specific buckets only → obolo-core-test-media**, no IP limit. Copy the **Access Key ID** and **Secret Access Key** once (they are shown once) straight into the hidden prompts of step 3. / トークン作成：権限は Object Read & Write、**対象はこのバケットだけ**。キーは一度しか出ません。手順3の入力にそのまま。
4. Copy your **Account ID** (R2 overview, right side): this is `CORE_R2_ACCOUNT_ID` (not a secret). / アカウント ID を控える（秘密ではありません）。
- **Expected**: the empty bucket exists; the public address answers 404 (not an auth error) for a missing file. / 空のバケット。公開アドレスは存在しないファイルに 404。
- **Rollback**: delete the token and the bucket (empty it first). The old bucket and token are untouched. / トークンとバケットを削除。古いものは無関係。

### Step 6 — Resend: sender on the registered domain + a new key / Resend：登録済みドメインの送信元と新しいキー
- **What**: use the **existing Resend account and the domain you registered earlier**; create a **new sender address** and a **new API key** only for the core. / 既存の Resend アカウントと登録済みドメインを使い、コア専用の新しいアドレスと新しい API キーを作る。
- **Where**: resend.com → Domains, API Keys.
1. Domains: find the verified domain (status **Verified**; if the old API's mail still works it is). If it shows Pending/Failed, open it and re-add the DNS rows exactly as shown (SPF `TXT`, DKIM `TXT`/`CNAME`, optional MX) at the place where the domain's DNS lives (very likely Cloudflare → DNS → Records; set the proxy to **DNS only**). / 状態が Verified か確認。違えば表示どおりの DNS 行を足す（Cloudflare なら「DNS only」）。
2. Decide the sender, e.g. `OBOLO ORDER <login@YOUR-DOMAIN>`. Any address on a verified domain works without more DNS. (Safer for reputation: a subdomain such as `core.YOUR-DOMAIN` added as a second domain in Resend with its own records; then `login@core.YOUR-DOMAIN`. Optional.) This value is the repo variable `CORE_MAIL_FROM`. / 送信元を決める。`CORE_MAIL_FROM` の値になる。
3. API Keys → **Create API Key** → name `core-test`, permission **Sending access**, domain = that domain only. Copy it once into the hidden prompt of step 3. **Do not reuse the old key** (the old API keeps its own; you can revoke the core's alone). / 新しいキー（Sending access・そのドメインのみ）。古いキーは使いません。
- **Expected**: Domain **Verified**; key listed as `core-test`. Free plan today (to be checked on the Resend billing page): about 3,000 mails per month, 100 per day. / ドメインが Verified、キーが一覧に。
- **Rollback**: delete the API key `core-test` (mail stops, nothing else). / キーを削除。

### Step 7 — GitHub repository variables / GitHub の変数
- **Where**: github.com/kimotostudiocandyfoxx-commits/obolo_order → Settings → Secrets and variables → Actions → **Variables** tab → New repository variable. **No secrets go into GitHub.** / **Variables** タブ。シークレットは GitHub に入れません。

| Name / 名前 | Value / 値 |
|---|---|
| `CORE_MAIL_FROM` | `OBOLO ORDER <login@YOUR-DOMAIN>` |
| `CORE_R2_ACCOUNT_ID` | Cloudflare account id (step 5.4) |
| `CORE_TEST_R2_BUCKET` | `obolo-core-test-media` |
| `CORE_TEST_MEDIA_PUBLIC_BASE` | the public address of step 5.2 (https, no trailing slash) |
| `CORE_CORS_ORIGINS` | optional: your Vercel preview address(es), comma separated |
| `CORE_TEST_CLOUDSQL_INSTANCE` | only if the instance is not `PROJECT:asia-northeast1:obolo-pg` |
| `CORE_SKIP_JOBS` | only if step 4 says so (`true`) |
| `CORE_DEPLOY_ENABLED` | `true` — **set this LAST** |

`GCP_PROJECT_ID` and `GCP_PROJECT_NUMBER` already exist. **Remove `CORE_OLD_API_URL` if you set it earlier** (the core no longer uses the old API; the workflow ignores it). / `GCP_PROJECT_ID` などは既存。`CORE_OLD_API_URL` があれば消してかまいません（もう使いません）。
- **Rollback**: set `CORE_DEPLOY_ENABLED` to `false` or delete it: the workflow does nothing. / `CORE_DEPLOY_ENABLED` を消すか false に。

### Step 8 — First deploy (by hand) / 最初のデプロイ（手動）
- **Where**: GitHub → Actions → **Deploy core (test)** → Run workflow → branch `claude/solar-system-home-planets-ew766y`. (It never runs from a push.) / 手動のみ。push では動きません。
- **Expected**: steps in order: Preflight → auth → Build & push image → Migrate the database → Admin job → Deploy → **Check** (green: `checks passed`). The log shows the service address `https://obolo-core-test-xxxx-an.a.run.app`. / 順番に緑。最後に `checks passed`。
- **Typical failures / よくある失敗**:
  - `Missing repository variables:` → step 7. / 変数の入れ忘れ。
  - `Permission … run.jobs…` → step 4 note. / 手順4のメモ。
  - `Secret … was not found` or `permission denied on secret` → steps 3–4 (all five secrets must exist and be readable by the runtime account). / シークレットが無い・権限が無い。
  - `/healthz did not answer` → Cloud Run → `obolo-core-test` → Logs: a line `Bad core configuration: NAME: …` names the setting that is wrong (never its value). / ログに、直す設定の名前が出ます。
  - `database not reachable` → wrong URL secret, missing `ALTER DATABASE … OWNER`, or the Cloud SQL role. / URL・OWNER の1行・権限のどれか。
- **Rollback**: Cloud Run → `obolo-core-test` → Revisions → send traffic to the previous revision; or delete the service: `gcloud run services delete obolo-core-test --region "$REGION"` (also delete jobs `obolo-core-test-migrate` and `obolo-core-test-admin`). The old `obolo-api` service is never part of this. / 前のリビジョンに戻す、またはサービスごと削除。

### Step 9 — Set the address once / アドレスを変数に入れる
```
URL=$(gcloud run services describe obolo-core-test --region "$REGION" --format='value(status.url)')
curl -s "$URL/healthz"
```
- **Expected**: `{"ok":true,"db":"ok","env":"test","test":true,"devAuth":false,"sha":"…"}`.

### Step 10 — Bucket CORS (the web must be allowed to read figures and upload) / バケットの CORS
Needed before any picture is drawn by the web from the bucket, or uploaded by the browser. / 絵をウェブが読む・アップロードする前に必要。
- **Option A (dashboard, no token)** — R2 → bucket → Settings → **CORS Policy → Add** → paste: / ダッシュボードに貼る:
```
[
  {
    "AllowedOrigins": ["https://obolo.life", "https://www.obolo.life"],
    "AllowedMethods": ["GET", "HEAD", "PUT"],
    "AllowedHeaders": ["content-type", "range"],
    "ExposeHeaders": ["etag", "content-length"],
    "MaxAgeSeconds": 86400
  }
]
```
  Add your Vercel preview address as another entry in `AllowedOrigins` (exact address; R2 may not accept `*` inside an address — unverified). / プレビューのアドレスは、そのまま足す。
- **Option B (script)**: needs a token that may edit bucket settings ("Admin Read & Write"), so create a **temporary** one and delete it afterwards: `R2_ACCOUNT_ID=… R2_BUCKET=obolo-core-test-media R2_ACCESS_KEY_ID=… R2_SECRET_ACCESS_KEY=… CORS_ORIGINS=<preview> pnpm --filter @obolo/core r2-cors` (`--dry` only prints the XML). / スクリプトでもできます（一時トークンを作って、終わったら消す）。
- **Expected** (this also checks `Vary: Origin`): after step 13 uploads a file,
```
curl -sI -H 'Origin: https://www.obolo.life' "<public base>/<storageKey>" | grep -i 'HTTP/\|access-control-allow-origin\|vary\|cache-control'
```
  shows `access-control-allow-origin: https://www.obolo.life` and `vary: Origin`. Without a header from a foreign origin: `curl -sI -H 'Origin: https://evil.example' …` must show **no** `access-control-allow-origin`. / 自分のサイトには ACAO と `Vary: Origin`、他のサイトには出ない。
- **If `Vary: Origin` is missing** (unverified here): Cloudflare → the media domain's zone → Rules → Transform Rules → **Modify Response Header** → when hostname equals the media address → Set static `Vary` = `Origin`. A cached answer without CORS would otherwise be reused by a page that needs it. / 出ない場合は、Cloudflare の「Modify Response Header」で `Vary: Origin` を付ける。
- **Rollback**: R2 → CORS Policy → delete the rule (files then load only without CORS-needing features).

### Step 11 — First invite codes / 最初の招待コード
Sign-up is **invite-only**: nobody can create an account until you mint codes. / 招待コードが無いと、誰も登録できません。
- **Option A (no secret on your computer)**:
```
gcloud run jobs execute obolo-core-test-admin --region "$REGION" --wait \
  --args=dist/auth/mintCli.js,--count,3,--days,14,--note,first-test
gcloud logging read 'resource.type="cloud_run_job" AND resource.labels.job_name="obolo-core-test-admin"' --limit 10 --freshness=10m --format='value(textPayload)'
```
  Prints lines like `ABCDE-FGHJK`. Each works once, expires in 14 days, is shown only now (only its hash is stored). Give each to one person you trust. The codes also sit in the job log (visible to project members): that is why they expire. / 各コードは1回だけ使え、14日で失効。ログにも残ります。
- **Option B** (if `CORE_SKIP_JOBS=true`): Cloud SQL Auth Proxy on your machine + `CORE_ENV=test DATABASE_URL=… AUTH_PEPPER=… pnpm --filter @obolo/core mint-invites -- --count 3 --days 14` (you must read the pepper from Secret Manager; avoid if you can). / B案はペッパーを手元に出すので、なるべく A で。
- **Expected**: 3 codes. A 4th mint is fine; there is no revoke screen yet (delete the row by hand). / コードが3つ。
- **Rollback**: delete the unused rows in table `invites` (Cloud SQL Studio, database `obolo_core_test`). / 使わないコードは `invites` 表から削除。

### Step 12 — First real test mail and login / 最初の本物のメールとログイン
```
curl -s -X POST "$URL/v1/auth/code/request" -H 'content-type: application/json' \
  -d '{"email":"YOUR-OWN-ADDRESS","inviteCode":"ABCDE-FGHJK"}'
```
- **Expected**: `{"ok":true,"resendAfterSeconds":60}` and, within a minute, a mail "Obolo Order 確認コード" with a 6-digit code from your `CORE_MAIL_FROM`. Check: not in spam; in Gmail "Show original" says `SPF: PASS`, `DKIM: PASS`. / 1分以内にメールが届き、SPF・DKIM が PASS。
- If no mail: Resend → **Logs** shows whether it was sent or rejected (an unverified domain gives a clear message); Cloud Run logs show `mail provider answered 4xx` (no address, no code is logged). The HTTP answer is deliberately identical whether or not a mail goes out. / メールが無い時は Resend の Logs と Cloud Run のログ。API の返事は、送れても送れなくても同じです。
```
TOKEN=$(curl -s -X POST "$URL/v1/auth/code/verify" -H 'content-type: application/json' -d '{"email":"YOUR-OWN-ADDRESS","code":"123456"}' | jq -r .token)
curl -s "$URL/v1/me/profile" -H "authorization: Bearer $TOKEN"
```
- **Expected**: a token (43 characters) and a profile with `"complete":false` (new account). The same call with a wrong invite or without one gets the same answer but **no mail**. The 5-code-per-hour limit and the 60 s resend gap apply. / プロフィールが返る。招待が無い・間違いならメールは来ません。
- **Rollback**: `POST $URL/v1/auth/logout` with the token; delete the user rows in `users` of the test database if wanted. / ログアウト。

### Step 13 — File upload and CORS check / ファイルのアップロードと CORS の確認
```
printf 'UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==' | base64 -d > t.webp      # a valid 1x1 picture, 34 bytes
SHA=$(sha256sum t.webp | cut -d' ' -f1); BYTES=$(wc -c < t.webp)
R=$(curl -s -X POST "$URL/v1/media" -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' -d "{\"kind\":\"image\",\"mime\":\"image/webp\",\"bytes\":$BYTES,\"sha256\":\"$SHA\"}")
UP=$(echo "$R" | jq -r .uploadUrl); ID=$(echo "$R" | jq -r .mediaId); KEY=$(echo "$R" | jq -r .storageKey)
curl -s -o /dev/null -w 'PUT %{http_code}\n' -X PUT "$UP" -H 'content-type: image/webp' --data-binary @t.webp
curl -s -X POST "$URL/v1/media/$ID/complete" -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{}'
```
- **Expected**: `PUT 200`; complete answers `"state":"ready"` with `width:1,height:1`. Then run the `curl -sI … Origin` check of step 10. / PUT 200、complete が ready。そのあと手順10の確認。
- **Rollback**: delete the object in the bucket (R2 → Objects); the row can stay in the test database. / バケットのファイルを削除。

### Step 14 — Web preview (optional) / ウェブのプレビュー（任意）
Vercel → project → Settings → Environment Variables: `NEXT_PUBLIC_CORE_URL` = `$URL`, scope **Preview only** (never Production); redeploy a preview; open `<preview>/lab/login?core=1`; sign in with an invite. / `NEXT_PUBLIC_CORE_URL` は **Preview だけ**。本番には入れません。Rollback = remove the variable and redeploy. / 変数を消して再デプロイ。

### Step 15 — Alerts (optional) / アラート（任意）
`apps/core/ops/ALERTS.md` (two log queries).

### What stays OFF on purpose / わざとオフのもの
`FACE_PHOTO_ENABLED`, `LEGAL_GATE_L1_L12_PASSED`, `FACE_FIGURE_ENABLED` = false in the workflow. Turning the face figure on later needs: the legal items (SIGN-OFF.md), a Runware key stored as a secret (`RUNWARE_API_KEY`), `FIGURE_GENERATOR=runware`, `FIGURE_TOTAL_CAP_YEN` (0 = nothing runs), and a **new** deploy by hand (the workflow will need those lines added then). The code, the robe reference picture (in the image) and CPU-always-on/300 s are ready. / 顔機能は、法務の確認と Runware キーのあとに、別途オンにします。

---

## 3. What was built in stage 2A / 段階2Aで作ったもの

- `apps/core/src/media/r2.ts` (+ `s3sign.ts`): real `MediaBackend` for R2 (signed PUT/DELETE/HEAD/GET, presigned upload URL, image check with `sharp`, glb check, optional ffprobe for audio/video). The old API's R2 code was the pattern; the core has its own copy (no new package dependency).
- `apps/core/src/media/bucketCors.ts`, `scripts/r2-cors.ts`: bucket CORS (origins listed, never `*`).
- `TRUST_PROXY_HOPS=1` (the login limit per address now sees real client addresses behind Cloud Run), `DB_POOL_MAX`, R2 settings in the config.
- `sharp` dependency (+3 lockfile lines), Dockerfile: robe reference picture + `FIGURE_ROBE_REF_PATH`, optional ffprobe.
- `src/auth/mintCli.ts`: invite minting that also runs as a Cloud Run job.
- `deploy-core.yml`: preflight, migration job, admin job, safe config, CPU always on, 300 s, health/security checks.
- Tests for all of it (AWS signing examples, fake S3, upload flow, CORS XML, config, workflow text, the Check step against the real app).

---

## 4. What could NOT be verified here / ここでは確認できていないこと

The sandbox cannot reach Google Cloud, Cloudflare, Resend, GitHub settings, Vercel or any production host. So, unverified until you run steps 8–13: the Docker image build in CI (the same `pnpm deploy --prod` was run locally and loads `sharp`); that Cloud Run accepts the flags; that R2 accepts the presigned URL and the CORS call (the signing code matches the AWS documentation examples); that Resend accepts the sender; that `Vary: Origin` is sent; that the deployer may create jobs; the real Cloud SQL connection limit.

---

## 5. Cost per month (yen, rough, from memory; check each console) / 月額の目安

Assumes about 160 yen per USD, test traffic only (a few hours of use per day, dozens of mails), face features off. / 練習用の少ない使い方、顔機能オフ。

| Item | Reuse the existing Cloud SQL instance (recommended if step 1 is fine) | New small instance instead (option B) | Unknown / how to check |
|---|---|---|---|
| Cloud SQL | **+0** (a database inside the instance) plus a few yen of disk | about **1,500–2,200** (db-f1-micro + 10 GB; `staging.md` quotes the same) | Current tier and price of `obolo-pg`: Billing → Reports. Connection limit (step 1). |
| Cloud Run `obolo-core-test` | **0–1,500**. CPU is always allocated while an instance is up (needed for the figure job and the mail), billed by instance time: about 11 yen per hour for 1 CPU + 1 GiB, instances live ~15 min after the last request, 0 when idle. 3 h of use per day ≈ 1,000. **Never set min-instances=1** (≈ 8,000 a month). | same | Free tier for this billing mode (unknown); Tokyo price. |
| Cloud Run jobs (migrate, admin) | ≈ 0 | ≈ 0 | |
| Artifact Registry | 0–100 (images ≈ 250 MB each; 0.5 GB free; then ≈ 16 yen/GB) | same | Add a cleanup rule later. |
| Secret Manager (5 secrets) | 0–50 | same | |
| Cloudflare R2 | **0** (10 GB free, 1 M writes free, egress free) then ≈ 2.4 yen per GB-month | same | Plan on the Cloudflare billing page. |
| Resend | **0** (free plan ≈ 3,000 mails/month, 100/day) ; 3,200 (20 USD) if you outgrow it | same | Your current plan and who pays. |
| Domain | 0 extra (subdomain on the registered domain) | same | |
| Cloud Logging | 0 (50 GiB free) | same | |
| AI (Runware) | **0** (face job off). Later the cap is `FIGURE_TOTAL_CAP_YEN` (you choose), each person ≤ 12 yen. | same | |
| **Total** | **about 0–3,000** | **about 1,500–5,500** | |

Before any real money (stage M5 in the design docs) the real core needs its **own** instance with backups: that is the largest new fixed cost (the doc estimates 1,500–2,500 for the smallest, more for a safe size; read the real prices in the console). / 本物のお金を扱う前は、バックアップ付きの**専用インスタンス**が必要です（最大の固定費）。

---

## 6. Cutover from the old API to the new core — a PROPOSAL only / 古い API から新コアへの切り替え（提案のみ）

Nothing here is done or scheduled. The owner approves each phase. / どれも実施していません。各段階はオーナーが承認します。

1. **Staging proven** (this runbook, steps 1–14) with a handful of invited testers on test data. / ここまで。
2. **Build the real core**: a second service `obolo-core` with `CORE_ENV=real` (no test rows, no dev login), its **own** Cloud SQL instance + database `obolo_core`, own bucket `obolo-core-media`, own secrets and mail sender. `deploy-core.yml` has no "real" target on purpose; a `target: real` input would be added in that stage (a small, tested change). Face flags stay off until the legal list is cleared. / `CORE_ENV=real` の別サービス・専用インスタンス・専用バケット。
3. **Parallel run (weeks)**: the old stack stays the live product; the web gets the core only on a **preview** (`NEXT_PUBLIC_CORE_URL`, `?core=1`) for invited people. Compare, fix. Money stays off. / 古い方が本番のまま。コアはプレビューで招待した人だけ。
4. **Address**: use the Cloud Run address as is, or give the core a name such as `core.YOUR-DOMAIN` (Cloud Run domain mapping, or a load balancer ≈ 2,500+ yen/month; the availability of domain mapping in Tokyo is unverified). The web at `www.obolo.life` stays on Vercel: the "DNS switch" for users is mainly **which backend the web talks to** (`NEXT_PUBLIC_CORE_URL` in Production) plus, if wanted, the new `core.` name (one CNAME). TTL lowered to 60 s a day before. / ユーザーから見た切り替えは、主に「ウェブがどちらのサーバーを呼ぶか」です。
5. **Switch day**: set `NEXT_PUBLIC_CORE_URL` in Vercel **Production** and redeploy; everyone signs in again with an e-mail code (accounts are new; linking old users is possible per person with `link-old-user`; **a bulk migration of old data does not exist and is an open decision**). / 本番の Vercel に変数を入れて再デプロイ。全員メールコードで入り直し。古いデータの一括移行は未決定。
6. **Rollback** (minutes): remove `NEXT_PUBLIC_CORE_URL` from Production and redeploy (or promote the previous Vercel deployment); the old API was never stopped, its database never touched. The core keeps its data. / 変数を消して再デプロイ（または前のデプロイを Promote）。古い API は止めていないので、すぐ戻れます。
7. **Retire the old API** only after N weeks (suggest 4) with zero traffic on `obolo-api` (Cloud Run metrics), after a final Cloud SQL backup/export is stored: scale it to 0, wait, then delete the service; then its secrets, its database, the old R2 bucket (after a copy) and Bunny. Do **not** delete the Cloud SQL instance if the core still lives in it. / 4週間ほどトラフィック0を確認し、最後のバックアップを保存してから、0台→削除。コアが同じインスタンスにいるうちは、インスタンスは消さない。

Open decisions for the owner: real-core instance size; bulk migration of old members and works; whether `www.obolo.life` keeps the old story screens; the legal list before face features and real money. / オーナーの決定が必要：インスタンスの大きさ、古い会員・作品の移行、法務リスト。
