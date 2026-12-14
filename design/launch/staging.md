# リハーサル用サイト（ステージング）の作り方

目的：本番（www.obolo.life）とまったく同じ作りの「練習用サイト」を、別のデータベースで動かします。毎回ここで自動テスト（全画面のスクショ比較、通しプレイ）を通してから、本番に出します。

- 住所の案：**https://staging.obolo.life**
- API の案：Cloud Run の **obolo-api-staging**（東京）

## 1. 本番と分けるもの・共有するもの

| もの | 本番 | ステージング | 共有？ |
|---|---|---|---|
| Web（Vercel） | プロジェクト `obolo-order-web`（今のまま） | **2つ目の Vercel プロジェクト**（同じリポジトリ・同じブランチ） | 分ける |
| API（Cloud Run） | `obolo-api` | `obolo-api-staging`（最大3台） | 分ける |
| データベース（Cloud SQL） | `obolo-pg` | **`obolo-pg-staging`**（いちばん小さい型） | 分ける |
| Redis（Upstash） | 今のもの | **新しい無料のもの** | 分ける |
| 管理トークン | `obolo-admin-token` | `obolo-staging-admin-token` | 分ける |
| 写真・声などのファイル（R2） | バケット `obolo-media` | **`obolo-media-staging`** | 分ける |
| Bunny | 使う | 使わない | ― |
| 支払い（Stripe・KOMOJU） | 本物（Stripe は live） | **デモ（お金は動かない）** | ― |
| ログインのコード | メールで送る（Resend） | **画面に出す**（テストのロボットが読むため） | ― |
| AI のキー（Runware・Gemini・Claude・Fish・ElevenLabs） | ― | ― | **共有**（同じ請求先） |
| 曲の GPU（obolo-music） | ― | ― | 共有 |

AI のキーは共有なので、ステージングで作った絵や声のお金も同じ請求に入ります。自動テストでたくさん作りすぎないように、テストの中では回数を決めて使います（通しプレイ1回の原価は readiness.md を参照）。

## 2. もう入れてある準備（まだ何も動きません）

- `.github/workflows/deploy-api-staging.yml`（新規）：作業ブランチに API の変更を push するたびに、ステージングへ出します。**変数 `STAGING_ENABLED` が `true` になるまでは動きません。**
- `.github/workflows/deploy-api.yml`：`target: staging` で呼ばれた時だけ、上の表の「分ける」ものに切りかえます。呼ばれていない時（本番）は、今までと1文字も変わらない値になります。
  - ステージングでは Stripe・KOMOJU・Resend・審査用ログインの鍵を**渡しません**（本物のお金やメールが動かないように）。
  - Bunny も渡しません（本番のファイル置き場に書かないように）。
- `apps/web/scripts/vercel-ignore.sh`：環境変数 `OBOLO_STAGING=1` のある Vercel プロジェクト（＝ステージング）は、push のたびに作り直します。本番のプロジェクトには関係ありません。

## 3. あなたにしかできないこと（順番どおり）

### A. Google Cloud（約20分）
1. Cloud SQL → インスタンスを作成 → PostgreSQL 16、名前 **obolo-pg-staging**、東京（asia-northeast1）、Enterprise、**db-f1-micro**、ストレージ 10GB。
2. 作ったインスタンスで、データベース `obolo` とユーザーを作る（パスワードはメモ。チャットには書かない）。
3. Secret Manager → シークレットを3つ作る（**中身はチャットに貼らない**）：
   - `obolo-staging-database-url` … `postgres://ユーザー:パスワード@/obolo?host=/cloudsql/プロジェクトID:asia-northeast1:obolo-pg-staging`
   - `obolo-staging-redis-url` … 下の B の URL
   - `obolo-staging-admin-token` … 長いランダムな文字（本番と別のもの）
4. 実行用のサービスアカウント（obolo-api-runtime）に、新しい3つのシークレットの「アクセス」権限をつける（本番のシークレットと同じつけ方）。
5. （あれば）Cloud Tasks に `obolo-jobs-staging` のキューを作る。無くても動きます（長い作業はその場で実行）。

### B. Upstash（約5分）
1. console.upstash.com → Create Database → 名前 `obolo-staging`、東京、無料プラン。
2. `rediss://…` の URL を A-3 のシークレットに入れる。

### C. Cloudflare R2（約5分）
1. R2 → バケット作成 → **obolo-media-staging**。
2. 公開の URL（r2.dev か `media-staging.obolo.life`）を有効にする。
3. 今の R2 の API トークンが「すべてのバケット」に使えるものか確認する。使えない時は、新しいバケットも入れたトークンに作り直す。

### D. GitHub（約5分）
Settings → Secrets and variables → Actions → **Variables** に追加：

| 名前 | 値 |
|---|---|
| `STAGING_R2_BUCKET` | `obolo-media-staging` |
| `STAGING_R2_PUBLIC_BASE` | C-2 の公開 URL |
| `STAGING_TESTER_EMAILS` | テストに使うメール（あなた＋テスト用ロボットのアカウント） |
| `STAGING_CLOUD_TASKS_QUEUE` | （A-5 を作った時だけ）`projects/…/locations/asia-northeast1/queues/obolo-jobs-staging` |
| `STAGING_ENABLED` | **最後に** `true` |

（省略できるもの：`STAGING_SERVICE`、`STAGING_CLOUDSQL_INSTANCE`、`STAGING_WEB_ORIGIN`、`STAGING_CORS_ORIGINS` … 上の名前どおりなら不要）

最後に Actions → **Deploy API (staging)** → Run workflow。終わりの画面に API の URL が出ます。

### E. Vercel（約10分）
1. Add New → Project → 同じ GitHub リポジトリをもう一度 Import → 名前 `obolo-staging`、Root Directory `apps/web`。
2. Settings → Git → Production Branch を作業ブランチ（`claude/solar-system-home-planets-ew766y`）にする。
3. Environment Variables（Production）：
   - `OBOLO_STAGING` = `1`
   - `NEXT_PUBLIC_API_URL` = D の最後に出た API の URL
   - `NEXT_PUBLIC_SITE_URL` = `https://staging.obolo.life`
   - そのほかの `NEXT_PUBLIC_…`（`NEXT_PUBLIC_FIREBASE_CONFIG`、`NEXT_PUBLIC_AC_HOMES`、`NEXT_PUBLIC_MARS_FILM`、`NEXT_PUBLIC_HALF_OPEN`、`NEXT_PUBLIC_PLANET_HOMES…`、`NEXT_PUBLIC_ONBOARDING_MEDIA_BASE`、`NEXT_PUBLIC_AC_STORY_BG`）は、本番のプロジェクトと同じ値をコピー。
4. Domains → `staging.obolo.life` を追加 → 表示された DNS の1行（CNAME）を、obolo.life の DNS に足す。

### F. 最初の確認
- `https://staging.obolo.life` を開き、招待コードで新しいアカウントを作れること（コードは画面に出ます）。
- 管理画面は **ステージング用の管理トークン**で入ること（本番のトークンでは入れないのが正しい）。

## 4. 月の費用の目安

| もの | 目安（月） |
|---|---|
| Cloud SQL db-f1-micro ＋ 10GB | 約 ¥1,500〜2,200 |
| Cloud Run（使った時だけ、最低0台） | 約 ¥0〜500 |
| Upstash（無料枠） | ¥0 |
| R2（10GB まで無料） | ¥0 |
| Vercel（今のプランのまま、プロジェクト追加） | ¥0（Hobby の場合は商用不可なので Pro が必要。Pro は1人 約 ¥3,200） |
| **合計** | **約 ¥2,000〜3,000**（＋テストで使う AI の原価） |

## 5. 気をつけること
- ステージングのデータは、いつ消してもよいものとして扱います（本物の利用者は入れない）。
- 本番の**本物の写真・声**をステージングに写さない。テストのアカウントは合成の人物だけ。
- 検索に出ないように、ステージングのページには `noindex` を付ける（**まだ未実装**：次の作業で `NEXT_PUBLIC_SITE_URL` が staging の時だけヘッダーを足す）。
