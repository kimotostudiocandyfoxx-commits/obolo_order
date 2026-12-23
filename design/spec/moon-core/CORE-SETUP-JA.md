# 新コア セットアップ（オーナー用・本番用の名前）

iPad のブラウザだけでできるように書きました。**パスワードやキーは、チャットに貼りません。** 入れる場所（画面）に直接貼ります。

## もう終わっていること
- Cloud SQL「obolo-core-pg」（ストレージ 10GB）を作成済み。
- R2 のバケット「obolo-core-media」を作成済み。
- 公開用の開発URL（仮・いま使っているもの）：`https://pub-df3ad4a4cd174016b623ba7cb8815d4e.r2.dev`
- コード・自動デプロイの設定・テストは、全部できています。**本番モード（CORE_ENV=real）で動いています**（サービス名 `obolo-core`、招待制ログイン）。
- 古い名前の注意：以前の公開URL `pub-4f6e…r2.dev` のバケットと、Cloud SQL の `obolo-core-pg2` は **使いません（古い）**。いまの名前は上のとおり（インスタンス `obolo-core-pg`、公開URL `pub-df3a…r2.dev`）。
- 古い API（www.obolo.life を動かしているもの）には、触りません。これからも使いません。

## これからやること（順番どおり）

### 1. データベースとユーザー
- ここを開く：https://console.cloud.google.com/sql/instances
- 「obolo-core-pg」をタップ。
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
    - 中身：`postgres://obolo_core:パスワード@/obolo_core?host=/cloudsql/プロジェクトID:asia-northeast1:obolo-core-pg`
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
  - `CORE_MEDIA_PUBLIC_BASE` ＝ `https://pub-df3ad4a4cd174016b623ba7cb8815d4e.r2.dev`
  - `CORE_DEPLOY_ENABLED` ＝ `true`（**いちばん最後**）
- 入れなくてよいもの：バケット名（初期値 `obolo-core-media`）、Cloud SQL の名前（初期値 `…:asia-northeast1:obolo-core-pg`）。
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

### 11. 招待コードの作りかた（まとめ）
招待コードは、**あなた（オーナー）だけ**が作れます。アプリの中には作る入口はありません。
1. https://console.cloud.google.com/run/jobs →「obolo-core-admin」→「実行」の横の矢印 →「オーバーライドを指定して実行」。
2. 引数を1つずつ分けて入れる：`dist/auth/mintCli.js` / `--count` / `2` / `--days` / `14` / `--note` / `テスター2人`
   - `--count` は 1〜500。`--days` は有効日数（入れないと期限なし）。`--note` はメモ（自分用）。
3. 「実行」→ 終わったら「ログ」タブを開く。`XXXXX-XXXXX` の形のコードが人数分出ます。**そのコードはここでしか見られません**（アプリ側には暗号化した形でしか残りません）。
4. 1人に1つ、LINE などで個別に送る。1回使うと使えなくなります。使われたかどうかは、その人がログインできたかで分かります。
5. 作りすぎたら：期限（`--days`）で自然に消えます。取り消したいコードは、いまは手作業（オーナーに相談）です。

### 12. ダチの入ってきかた（招待されたあと、友だち同士になるまで）
1. **招待された人（Aさん）**：送られた招待コードで `…/lab/login?core=1` から登録 → プロフィールを作る → 「つきへ」。
2. 登録だけでは **まだ誰ともダチではありません**。ダチになるのは、2人が「ダチのコード」を交換したときだけです。
3. **Aさん**：`…/lab/dachi?core=1` を開く →「コードを だす」。`XXXX-XXXX` の8文字が出ます（24時間・1回だけ有効）。口で読んでも、LINE で送ってもOK。
4. **Bさん**（同じく招待されて登録済みの人）：同じ画面の「コードを いれる」にそれを入れて「ダチに なる」。その場で2人ともダチになり、お互いの「みんな」に出ます（承認の画面はありません。コードを出した人が同意したことになります）。
5. 名前をタップすると、そのダチとのチャットが開きます。名前のよこの「…」から「はずす」「ブロック」（どちらも、もう一度押して確定）。
6. 間違えたコードは10回／1時間まで。コードは新しく出すと古いものは使えなくなります。1時間に10回まで出せます。
7. テスターが2人そろわないと試せません。**招待コードは最低2つ**作ってください（手順11）。

## 写真から作るキャラを、あとでオンにする（iPad でできます）
いまは **オフ** です。オンにしても、費用の上限を入れるまで何も作られません（上限 0 円＝作られない）。順番に：

1. **Runware のキーを作る**：https://my.runware.ai にログイン →「API Keys」→ 新しいキーを作る（名前は「obolo-core」など）。表示された文字列を一度だけコピー（あとで見られません）。ここで **データを保存しない・学習に使わない** 設定やプランも確認する（下の FACE-FIGURE.md のチェックリスト）。
2. **Secret Manager に入れる**：https://console.cloud.google.com/security/secret-manager →「シークレットを作成」→ 名前は **`obolo-core-runware-api-key`**（この綴りのとおり）→ 値にキーを貼る →作成。作ったあと、シークレットの「権限」で `obolo-core-runtime@…` に「Secret Manager のシークレット アクセサー」を付ける（ほかのシークレットと同じ）。
3. **GitHub の変数を2つ入れる**：リポジトリ → Settings → Secrets and variables → Actions → Variables。
   - `CORE_FIGURE_TOTAL_CAP_YEN` ＝ 費用の上限（円）。**おすすめ：最初は `3000`**（1人 約5〜6円なので500人ぶん。足りなくなると自動で止まります。いつでも変えられます）。入れない/0 のままだと、何も作られません。
   - `CORE_FIGURE_ENABLED` ＝ `true`（**これを最後に**入れる）。
4. **コアをデプロイし直す**：Actions →「Deploy core (real)」→ Run workflow。うまくいくとログに「checks passed」。
5. **ためす**：テスト用アカウントで、プロフィールの写真のところで同意カードが出て、両方チェックするとカメラが開くか。作成に 30〜40秒ほどかかります。実際の顔写真を使う前に、必ず FACE-FIGURE.md の確認が済んでいること。
6. **止めたいとき**：変数 `CORE_FIGURE_ENABLED` を消して、もう一度デプロイ（写真の入り口が閉まります）。急ぐときは `CORE_FIGURE_TOTAL_CAP_YEN` を `0` にしてデプロイ。

## 2Dキャラと3Dの頭を「いっしょに」オンにする（iPad でできます）
本番の起動のときは、2Dキャラ（写真から作る）と3Dの頭を**同時に**オンにします。3Dの頭は、2Dキャラが出来上がったあとに自動で作られます（約2〜3分、1人 約61円）。**いまはどちらもオフ**です。上限（円）を入れるまで、オンにしても何も作られません。

1. 上の「写真から作るキャラを、あとでオンにする」の 1〜2（Runware のキーを作って Secret Manager に入れる）を済ませる。**3Dの頭にも同じキーを使います**（Tripo も Runware 経由なので、別のキーは要りません）。
2. **GitHub の変数（Settings → Secrets and variables → Actions → Variables）を入れる**：
   - `CORE_FIGURE_TOTAL_CAP_YEN` ＝ 2Dキャラの費用の上限（円）。例：1人 約5〜10円 × 人数。
   - `CORE_HEAD3D_TOTAL_CAP_YEN` ＝ 3Dの頭の費用の上限（円）。**1人 約61円**なので、例：300人なら `18300`（足りなくなると自動で止まります。いつでも変えられます）。入れない/0 のままだと3Dの頭は作られません。
   - `CORE_AVATAR_USER_CAP_YEN` ＝ **1人のアバター全体（2D＋3D、失敗とやり直しを含む）の上限**。入れなければ `74`（円）。これ×1.08 ＝ アバターの最大請求（約80マナ）です。
   - `CORE_HEAD3D_MAX_CONCURRENT` ＝ 同時に作る頭の数。入れなければ `1`（メモリのため。変えなくて大丈夫）。
   - `CORE_FIGURE_ENABLED` ＝ `true`、`CORE_HEAD3D_ENABLED` ＝ `true`（**この2つを最後に**。どちらかが無いと3Dの頭は動きません）。
3. **Actions →「Deploy core (real)」→ Run workflow**（メモリは 2GiB に上がります。ログに「checks passed」）。
4. **ためす**：テスト用アカウントで写真→2Dキャラ→しばらくして3Dの頭が出るか。費用は、ログと管理画面の「アバターの費用」（失敗・やり直しも含めた実費）で見えます。
5. **止めたいとき**：
   - すぐ止める：`CORE_HEAD3D_TOTAL_CAP_YEN` を `0` にして Run workflow（新しい頭は作られません。2Dキャラは続きます）。
   - 3Dだけ止める：変数 `CORE_HEAD3D_ENABLED` を消して Run workflow。
   - 2Dも3Dも止める：`CORE_FIGURE_ENABLED` を消して Run workflow（写真の入り口ごと閉まります）。
   - すでにできた頭と2Dキャラはそのまま残ります（消えません）。
6. 3Dの頭が作れなかった人（品質チェックで合格しなかった等）は、自動で2Dキャラのままになります。やり直しの選択肢は、ユーザーには出ません。

## 戻し方
- 止めたいとき：GitHub の変数 `CORE_DEPLOY_ENABLED` を消す（新しいデプロイが動かなくなる）。
- サービスを消す：Cloud Run の「obolo-core」→「削除」。古い API は関係ありません。
- Vercel の `NEXT_PUBLIC_CORE_URL` を消して再デプロイすれば、ウェブはコアを見なくなります。

## まだやらないこと
- 本番のウェブ（www.obolo.life）を新コアに切り替えること。**承認をもらってから**です。それまでは古い API が動き続けます。
- 顔の機能（写真から作るキャラ）は、法務の確認は終わりました（オーナー報告）。ただし **今はオフ** のままです。オンにする手順は上の「写真から作るキャラを、あとでオンにする」。
- 古い会員・作品の引っ越し。まだ決まっていません。
