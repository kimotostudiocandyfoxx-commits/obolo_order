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

### 9. 最初の招待リンク
- アプリは**招待制**です。招待されていない人は誰も入れません。招待は「リンク」（`https://www.obolo.life/join/XXXXX-XXXXX`）で渡します（コードを打たせません）。
- https://console.cloud.google.com/run/jobs →「obolo-core-admin」→「実行」の横の矢印→「オーバーライドを指定して実行」。
- 引数を1つずつ分けて入れる：`dist/auth/mintCli.js` / `--count` / `3` / `--days` / `14`
- 実行したら、「ログ」タブに **`# links` の下にリンクが3本**（1行ずつ）、その下の `# codes` にコードが3つ出ます。リンクをそのままコピーして LINE などに貼ればOK。1人1本、1回だけ使えます。14日で失効します（`--days` なしでも14日）。

### 10. ためしにログイン（メールが届くか）
- Cloud Run の「obolo-core」のURLを控える。
- Vercel のプレビュー（本番ではない）に、環境変数 `NEXT_PUBLIC_CORE_URL` ＝ そのURL を入れて再デプロイ（Preview だけにチェック）。
- ログ（手順9）に出たリンクの `https://www.obolo.life` の部分を、プレビューのURLに替えて開く（`プレビューのURL/join/XXXXX-XXXXX`）。自分のメールで登録。
- メールが来たら成功。迷惑メールに入っていないか、Gmail の「元のメッセージを表示」で SPF と DKIM が PASS かも見る。

### 11. 招待リンクの作りかた（まとめ）
招待リンクは、**あなた（オーナー）だけ**が作れます（ともだちを呼ぶ機能は、いまは止めてあります。手順12の最後）。
1. https://console.cloud.google.com/run/jobs →「obolo-core-admin」→「実行」の横の矢印 →「オーバーライドを指定して実行」。
2. 引数を1つずつ分けて入れる：`dist/auth/mintCli.js` / `--count` / `2` / `--days` / `14` / `--note` / `テスター2人`
   - `--count` は 1〜500。`--days` は有効日数（入れなくても14日）。`--note` はメモ（自分用）。`--mana` は招待でもらえるマナ（入れなければ88。0なら無し）。
3. 「実行」→ 終わったら「ログ」タブを開く。`# links` の下に **リンクが人数分、1行ずつ**出ます。**ここでしか見られません**（アプリ側には暗号化した形でしか残りません）。`# codes` の下には、同じ招待のコードも出ます（リンクを使えない人の予備）。
4. 1人に1本、LINE などで個別に送る。リンクを開いただけでは使われません（LINE がリンクの中身を先に見に行っても大丈夫）。登録が終わったときに使われます。使われたかどうかは、管理画面（`/core-admin`）の「しょうたい リンク」の一覧（「つかった」）で見えます。
5. 取り消したいときは、管理画面の一覧で「とりけす」（2回押し）。そのリンクはすぐ使えなくなります。
6. 期限（14日）が過ぎたリンクは、開くと「このリンクは もう つかえないよ」と出ます。新しいリンクを作って送り直してください。

#### 20本のリンクを配る手順（iPad）
1. 上の手順11で `--count` / `20` / `--days` / `14` / `--note` / `1ぱん` を指定して実行。
2. 「ログ」タブの `# links` の下の20行を、ぜんぶ選んでコピー（長押し → 選択）。
3. メモアプリに貼り、1行ずつ人に送る（1行 = 1人。同じリンクを2人に送らない）。
   - もっと楽に：Safari で `…/core-admin` を開き、管理トークンを貼って「はいる」→「しょうたい リンク」の個数に `20` → 「つくる」。出てきたリンクの横の「コピー」で1本ずつ、「ぜんぶ コピー」で20行まとめてコピーできます（トークンは画面を閉じると消えます）。
4. 途中で足りなくなったら、同じ手順でもう一度作る（古いリンクはそのまま使えます）。

### 12. ダチの入ってきかた（招待されたあと、友だち同士になるまで）
1. **招待された人（Aさん）**：送られた招待リンクを開く →「ようこそ」（メンバーが作ったリンクなら「○○さんから しょうたいされたよ」）→ メールを入れて「おくる」→ 届いた6けたを入れる → プロフィールを作る →「つきへ」。
2. **メンバーが作った招待リンクで登録した場合は、その2人は自動でダチになります**（コード交換は要りません。ブロックしている相手・やめた人とは、ならない）。オーナーが作ったリンクで登録した場合は、**まだ誰ともダチではありません**。
3. ダチになるのは、そのほかには**もう会員の人同士が「ダチのリンク」を使ったとき**だけです（コード打ちは、いまは小さな予備です）。
4. **Aさん**：`…/friends` を開く →「ともだちに なる」。**QRコードと「リンクを おくる」**が出ます（`https://www.obolo.life/f/…`・24時間・1人1回だけ有効）。LINE などで送るか、会って話すときは相手のスマホのカメラでQRを読んでもらいます（アプリ内のカメラはありません。ふつうのカメラアプリで開きます）。
5. **Bさん**（同じく招待されて登録済みの人）：リンクを開く（ログインしていなければ、メールと6けたを入れると同じ画面に戻ります）→「○○さんと ともだちに なる?」→「ともだちに なる」を1回押す。その場で2人ともダチになり、「チャットを ひらく」が出ます（承認の画面はありません。リンクを出した人が同意したことになります）。**リンクを開くだけでは使われません**（LINE などが先に中身を見に行っても大丈夫）。
6. 名前をタップすると、そのダチとのチャットが開きます。名前のよこの「…」から「はずす」「ブロック」（どちらも、もう一度押して確定）。
7. リンクは「あたらしく つくる」で作り直すと、前のものは使えなくなります。1時間に10回まで作れます。使えないリンク（期限切れ・使用済み・ブロック）は、どれも同じ「この リンクは もう つかえないよ」の画面です（理由は出しません）。
   - 予備：同じ画面の小さな「コードを いれる」に、リンクをそのまま貼るか、これまでの `XXXX-XXXX` を入れると、同じ確認の画面に進みます（大文字小文字・ハイフン・空白は問いません）。これまでに出したコードも、そのまま使えます。
8. テスターが2人そろわないと試せません。**招待リンクは最低2本**作ってください（手順11）。

#### 「ともだちを よぶ」（メンバーが自分でリンクを作る機能。いまは止めてあります）
- 設定 `INVITE_MEMBER_ENABLED`（初期値は止まっている）をオンにすると、プロフィールに「ともだちを よぶ」が出ます。**deploy-core.yml には入れていません**（オンにするときは、環境変数を1つ足して再デプロイ）。
- マナの考えかた（MANA-6A.md）では、メンバーが人を呼ぶときは「買ったジェム」でまかなう決まりで、ジェムはまだ売っていません。そのため、オンにしても**メンバーのリンクにはマナが付きません**（無料でマナを作らない）。さらに**1人あと3本まで**（`INVITE_MEMBER_MAX`）、**同時に開けておけるのは1本**、14日で失効します。
- 呼ばれた人がAさんのリンクで登録すると、AさんとBさんは自動でダチになります。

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
