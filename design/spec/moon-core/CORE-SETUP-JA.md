# 新コア セットアップ（オーナー用・本番用の名前）

iPad のブラウザだけでできるように書きました。**パスワードやキーは、チャットに貼りません。** 入れる場所（画面）に直接貼ります。

## もう終わっていること
- Cloud SQL「obolo-core-pg2」（ストレージ 10GB）を作成済み。
- R2 のバケット「obolo-core-media」を作成済み。
- 公開用の開発URL（仮）：`https://pub-4f6e29478e9e4b868b9932c9086f35aa.r2.dev`
- コード・自動デプロイの設定・テストは、全部できています。まだデプロイはしていません。
- 古い API（www.obolo.life を動かしているもの）には、触りません。これからも使いません。

## これからやること（順番どおり）

### 1. データベースとユーザー
- ここを開く：https://console.cloud.google.com/sql/instances
- 「obolo-core-pg2」をタップ。
- 左メニュー「データベース」→「データベースを作成」→ 名前 `obolo_core` → 作成。
- 左メニュー「ユーザー」→「ユーザー アカウントを追加」→ 名前 `obolo_core`。
  - パスワードは**自分で決める**（英数字だけ、20文字以上。記号は入れない）。パスワード管理アプリに控える。
- 左メニュー「Cloud SQL Studio」を開く。
  - ユーザー `postgres` でログイン（パスワードが分からなければ「ユーザー」画面で postgres のパスワードを変更）。
  - データベースは `obolo_core` を選ぶ。
  - 次の1行を実行：
    `ALTER DATABASE obolo_core OWNER TO obolo_core;`
- これをしないと、表が作れません。

### 2. シークレット（5つ）
- ここを開く：https://console.cloud.google.com/security/secret-manager
- 「シークレットを作成」を5回。名前と中身は次のとおり。
  - `obolo-core-database-url`
    - 中身：`postgres://obolo_core:パスワード@/obolo_core?host=/cloudsql/プロジェクトID:asia-northeast1:obolo-core-pg2`
    - 「パスワード」は手順1で決めたもの。「プロジェクトID」は画面上部で見える名前。
  - `obolo-core-auth-pepper`
    - 中身：英数字のランダムな文字を64文字以上（パスワード管理アプリの「強力なパスワード」で作る）。
    - **なくしたり変えたりすると、ログインも招待も全部使えなくなります。** 必ず控える。
  - `obolo-core-resend-api-key`（手順4で作るキー）
  - `obolo-core-r2-access-key-id`（手順3で出るもの）
  - `obolo-core-r2-secret-access-key`（手順3で出るもの）
- 他の設定は初期のままでOK。

### 3. R2 のキーと CORS
- ここを開く：https://dash.cloudflare.com/ →「R2」
- 「R2 API トークンの管理」→「API トークンを作成」。
  - 権限：「オブジェクトの読み取りと書き込み」。
  - 対象：「特定のバケットのみ」→ `obolo-core-media` だけ。
  - 出てきた「アクセスキーID」と「シークレットアクセスキー」を、手順2のシークレットに貼る。**画面を閉じると二度と見えません。**
- R2 の画面右側の「アカウント ID」を控える（秘密ではありません）。
- バケット `obolo-core-media` →「設定」→「CORS ポリシー」→「追加」→ これを貼る：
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
- 仮の公開URL（r2.dev）は、練習用で回数制限があります。本番に切り替える前に、自分のドメインの名前（例 `media.…`）に変えます。そのときは「設定」→「カスタムドメイン」。

### 4. Resend（メール）
- ここを開く：https://resend.com/domains
- 前に登録したドメインが「Verified」になっているか見る。違ったら、画面に出る DNS の行を、ドメインの DNS（たぶん Cloudflare）に足す。
- 新しい送信元アドレスを決める。例：`OBOLO ORDER <login@あなたのドメイン>`。
- https://resend.com/api-keys →「Create API Key」→ 名前 `core`、権限「Sending access」、ドメインはそれだけ。
- 出たキーを手順2のシークレットに貼る。古い API のキーは使いません。

### 5. 実行用アカウントと権限
- ここを開く：https://console.cloud.google.com/iam-admin/serviceaccounts
- 「サービス アカウントを作成」→ 名前 `obolo-core-runtime` → ロール「Cloud SQL クライアント」を付ける。
- Secret Manager に戻り、5つのシークレットそれぞれを開く：「権限」→「アクセス権を付与」→ プリンシパルに `obolo-core-runtime@プロジェクトID.iam.gserviceaccount.com`、ロール「Secret Manager のシークレット アクセサー」。
- サービス アカウント一覧で `obolo-core-runtime` を開く →「権限」→「アクセスを許可」→ プリンシパルに `obolo-deployer@プロジェクトID.iam.gserviceaccount.com`、ロール「サービス アカウント ユーザー」。
- https://console.cloud.google.com/iam-admin/iam で `obolo-deployer` に「Cloud Run デベロッパー」があるか見る。なければ足す（ジョブを作るため）。

### 6. GitHub の変数
- ここを開く：https://github.com/kimotostudiocandyfoxx-commits/obolo_order/settings/variables/actions
- 「New repository variable」で次を足す（Secrets ではなく **Variables**）。
  - `CORE_MAIL_FROM` ＝ 手順4の送信元（`OBOLO ORDER <login@…>`）
  - `CORE_R2_ACCOUNT_ID` ＝ 手順3のアカウント ID
  - `CORE_MEDIA_PUBLIC_BASE` ＝ `https://pub-4f6e29478e9e4b868b9932c9086f35aa.r2.dev`
  - `CORE_DEPLOY_ENABLED` ＝ `true`（**いちばん最後**）
- 入れなくてよいもの：バケット名（初期値 `obolo-core-media`）、Cloud SQL の名前（初期値 `…:asia-northeast1:obolo-core-pg2`）。
- 前に `CORE_OLD_API_URL` などを入れていたら、消してOK。

### 7. デプロイ（手で1回）
- ここを開く：https://github.com/kimotostudiocandyfoxx-commits/obolo_order/actions
- 左の「Deploy core (real)」→「Run workflow」→ ブランチ `claude/solar-system-home-planets-ew766y` →「Run workflow」。
- 全部緑になれば成功。最後に `checks passed` と出ます。
- 失敗したら、赤い所の名前を教えてください。よくあるのは次の3つ。
  - 「Missing repository variables」→ 手順6の入れ忘れ。
  - 「permission」→ 手順5の権限。
  - 「Secret … not found」→ 手順2。

### 8. 動いているか見る
- https://console.cloud.google.com/run →「obolo-core」→ 上のURLをタップ。そのURLの後ろに `/health` を付けて開く（`/healthz` は Google が使うので、Cloud Run では 404 になります）。
- `"db":"ok"` と `"env":"real"` が出ればOK。

### 9. 最初の招待コード
- 招待コードがないと、誰も登録できません。
- https://console.cloud.google.com/run/jobs →「obolo-core-admin」→「実行」の横の矢印→「オーバーライドを指定して実行」。
- 引数を1つずつ分けて入れる：`dist/auth/mintCli.js` / `--count` / `3` / `--days` / `14`
- 実行したら、「ログ」タブに `XXXXX-XXXXX` の形のコードが3つ出ます。1人1つ、1回だけ使えます。14日で失効します。

### 10. ためしにログイン（メールが届くか）
- Cloud Run の「obolo-core」のURLを控える。
- Vercel のプレビュー（本番ではない）に、環境変数 `NEXT_PUBLIC_CORE_URL` ＝ そのURL を入れて再デプロイ（Preview だけにチェック）。
- `プレビューのURL/lab/login?core=1` を開き、自分のメールと招待コードで登録。
- メールが来たら成功。迷惑メールに入っていないか、Gmail の「元のメッセージを表示」で SPF と DKIM が PASS かも見る。

## 戻し方
- 止めたいとき：GitHub の変数 `CORE_DEPLOY_ENABLED` を消す（新しいデプロイが動かなくなる）。
- サービスを消す：Cloud Run の「obolo-core」→「削除」。古い API は関係ありません。
- Vercel の `NEXT_PUBLIC_CORE_URL` を消して再デプロイすれば、ウェブはコアを見なくなります。

## まだやらないこと
- 本番のウェブ（www.obolo.life）を新コアに切り替えること。**承認をもらってから**です。それまでは古い API が動き続けます。
- 顔の機能（写真から作るキャラ）。法務の確認のあとです。今はオフです。
- 古い会員・作品の引っ越し。まだ決まっていません。
