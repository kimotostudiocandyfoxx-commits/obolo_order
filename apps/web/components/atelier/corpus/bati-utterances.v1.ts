/**
 * Client 2026-12-09 (Bati QA): how members talk to {bati} in the Moon chat — the base phrasings, per chat state, each with
 * the step it must reach (route.ts routeLabel; `a|b` = either is right). The test (corpus.test.ts) also says each base
 * line again the ways a phone hears it (no punctuation, a 「ねえバティ、」 in front, a trailing 〜) unless `exact`.
 * Version 1. Add lines here when a member's words go the wrong way; never remove a line to make the test pass.
 *
 * States: none · plan:<kind>[:asked] (a spell waits for its yes) · tool:<save|drop|base|compass> ({bati} asked) · book
 * (the spell book open) · kind:<kind> ({bati} asked 「どんな〇〇にする？」) · voiceSpell · last:<kind> (a work on the
 * table) · liked:<kind> (a spell cast, its work done, a few works made) · craft:<kind> · voiceTune.
 */
export type CorpusCase = { text: string; expect: string; exact?: boolean; note?: string };
export type CorpusGroup = { state: string; area: string; cases: CorpusCase[] };

const c = (expect: string, texts: string[], exact = false): CorpusCase[] => texts.map((text) => ({ text, expect, ...(exact ? { exact } : {}) }));

export const CORPUS_V1: CorpusGroup[] = [
  // ───────────── making, nothing waiting ─────────────
  {
    state: 'none',
    area: 'magic:art',
    cases: c('make:art', [
      '猫の絵を描いて',
      '空飛ぶクジラの画像を作って',
      'イラスト描いてほしい',
      '夜の海の絵がほしい',
      'アート作って、宇宙っぽいやつ',
      '魔法で絵を描いて',
      '写真みたいな犬の画像を生成して',
      '推しっぽいイラスト作れる？',
      'スマホの壁紙にできる絵を描いてほしいな',
      'ねえ、ドラゴンの絵かいて',
      'かわいいパンダのイラスト描いて！',
      'え、かいて',
      '絵を描いてほしいんだけど、夕焼けの屋上で二人が座ってるやつ',
      'お絵かきして',
      'ゆめかわな部屋の絵つくって',
      '桜と富士山の画像作ってくれない？',
      'ペンギンが宇宙を旅してるイラストお願い',
      '雨の日のカフェの絵がほしいです',
      'アートを作りたい',
      '魔法で画像を作って欲しい',
      'draw a cat on the moon',
      'make a picture of a red dragon',
    ]),
  },
  {
    state: 'none',
    area: 'magic:song',
    cases: c('make:song', [
      '失恋の曲作って',
      '夏っぽい歌つくって',
      '勉強中に聞くBGMがほしい',
      'ロックな曲を作りたい',
      '歌作って',
      '魔法で曲を作って',
      'うた作って',
      '友だちの誕生日の歌をつくって',
      'エモい曲作ってほしいな',
      'テンション上がる音楽つくって',
      'バラード作ってくれない？',
      '雨の日のための曲がほしい',
      '推しへのラブソング作って',
      'make a song about summer',
    ]),
  },
  {
    state: 'none',
    area: 'magic:video',
    cases: c('make:video', ['MV作って', '動画作りたい', 'この曲のMVつくって', 'ムービー作って', '映像をつくって', '宇宙を旅する動画を作ってほしい', 'ミュージックビデオ作って', 'ビデオ作れる？']),
  },
  {
    state: 'none',
    area: 'magic:radio',
    cases: c('make:radio', ['ラジオやりたい', 'ラジオ番組作って', '番組を録りたい', 'ラジオ魔法', 'ラジオしたい', 'ラジオ魔法を唱えて', 'ラジオ録音したい', '自分のラジオ番組を作りたいな']),
  },
  // client 2026-12-09: the DJ booth asked for by name opens it (the radio card); a DJ only talked about does not
  {
    state: 'none',
    area: 'magic:radio',
    cases: [
      ...c('make:radio', ['DJブース出して', 'DJやりたい', 'ブースひらいて', 'DJしたい', 'ラジオブース', 'DJブースひらいて', 'ＤＪやりたい', 'DJの練習したい', 'ブース開いて', 'DJブース使いたい', 'でぃーじぇーやりたい', 'DJやってみたい', 'ラジオブース出して']),
      ...c('lookup', ['DJってなに？', 'DJってどういう意味', 'DJとは']),
      ...c('make:song', ['DJっぽい曲作って', 'DJが流すみたいな曲を作って']),
    ],
  },
  {
    state: 'none',
    area: 'magic:voice',
    cases: c('make:voice', ['コロリン作って', 'つぶやきたい', 'コロリンにして', 'ころりん作りたい', 'つぶやきをコロリンにしたい']),
  },
  {
    state: 'none',
    area: 'magic:look',
    cases: c('make:look', ['見た目変えたい', 'プロフィールの姿を変えて', '自分の姿を変身させて', 'ペルソナ変えたい', '自分の見た目をかっこよくして']),
  },
  {
    state: 'none',
    area: 'magic:bati',
    cases: c('make:bati', ['バティ着せかえして', 'バティを変身させて', 'バティにコスプレさせて', 'バティ着替えて', 'バティの着せ替えしたい']),
  },
  {
    state: 'none',
    area: 'magic:novel',
    cases: c('make:novel', ['小説書いて', '物語作って', 'お話をかいて', '本を作りたい', '冒険の物語つくって', 'ラブコメの小説書いてほしい']),
  },
  {
    state: 'none',
    area: 'magic:game',
    cases: c('make:game', ['ゲーム作って', 'ミニゲーム作りたい', '簡単なゲームつくって', '猫が走るゲーム作れる？']),
  },
  {
    state: 'none',
    area: 'magic:goods',
    cases: c('make:goods', ['グッズ作りたい', 'Tシャツ作って', 'この絵でステッカー作って', 'マグカップ作りたい', 'トートバッグ作って', 'アクスタ作れる？']),
  },
  {
    state: 'none',
    area: 'magic:any',
    cases: c('makeAny', ['魔法で作って欲しい', 'なんか作って', '魔法でつくって'], true),
  },
  // ───────────── pictures that exist (never the art magic) ─────────────
  {
    state: 'none',
    area: 'picture',
    cases: c('picture', [
      'マレーシアの食べ物の画像見たい',
      'ネットから画像を引っ張ってきてほしい。マレーシアで有名な食べ物',
      'パンダの写真ある？',
      '東京タワーの写真見せて',
      '本物のナシレマの写真見せて',
      '画像を作るんじゃなくて、食べ物の画像を見たい',
      'ネットで猫の画像探して',
      '実際のオーロラの写真見たい',
      'ラクサの写真見せて',
      'ググって富士山の画像出して',
      'エッフェル塔の画像を探して',
      '描かなくていいから、本物のペンギンの写真見せて',
      'ネットにあるシロクマの写真見せて',
    ]),
  },
  // ───────────── questions and talk ─────────────
  {
    state: 'none',
    area: 'lookup',
    cases: c('lookup', [
      'ナシレマのレマってどういう意味なの？',
      '宇宙ってどこまであるの？',
      '光の速さを知りたい',
      'ブラックホールってなに',
      '東京から大阪まで何キロ？',
      'なんで空は青いの？',
      '土星の輪って何でできてるの？',
      'ジョホールバルで有名なご飯を教えて',
      'マレーシアの首都ってどこ？',
      'ラクサってどんな料理か教えて',
      '月までどれくらい？',
    ]),
  },
  {
    state: 'none',
    area: 'talk',
    cases: c('talk', ['やっほー', 'おはよう', '今日つかれた', 'ありがとう', 'バティかわいいね', 'ひまー', '眠い', 'テストやばい', 'いまマレーシアにいるよ', 'ただいま', 'おやすみ', 'すき', '今日はいい天気だね', 'うーん']),
  },
  // ───────────── the compass ─────────────
  {
    state: 'none',
    area: 'compass',
    cases: [
      ...c('tool:compassOpen', ['コンパス出して', 'コンパス', 'コンパス使いたい', 'コンパス見せて', 'コンパス貸して', 'コンパスお願い', 'この画像のスペル読んで', 'この写真のプロンプト教えて', 'この曲のスペル知りたい', 'こんぱすだして', 'こんぱす使いたい', 'コンパスで読んで', 'この絵の呪文を読み取って']),
      ...c('tool:compassLink', ['https://youtu.be/dQw4w9WgXcQ', 'これ読んで https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'この曲みたいなの作りたい https://youtu.be/dQw4w9WgXcQ'], true),
    ],
  },
  // ───────────── the spell book ─────────────
  {
    state: 'none',
    area: 'spellbook',
    cases: [
      ...c('tool:bookOpen', ['スペルブック出して', 'スペルブック見せて', 'スペルブック開いて', 'スペルブック', 'スペルブックある？', 'プロンプト集見せて', 'すぺるぶっく出して', 'スペルブック使いたい', 'スペルブック読んで', 'スペル帳見せて', '呪文の本見せて', '魔法の本出して']),
      ...c('tool:noSpell', ['スペル見せて', 'プロンプト見せて', 'いまのスペル見せて'], true),
    ],
  },
  {
    state: 'book',
    area: 'spellbook',
    cases: [
      ...c('tool:page', ['次', '次のページ', 'めくって', '前に戻って', '前のページ'], true),
      ...c('tool:bookClose', ['とじて', '閉じて', 'もういい', 'しめて', 'おしまい'], true),
      ...c('tool:use', ['夏の海使って', '「星空」を使って', '夏の海で作って', '星空のスペルを使いたい']),
    ],
  },
  {
    state: 'liked:art',
    area: 'spellbook',
    cases: [
      ...c('tool:save', ['しまって', 'スペルブックにしまって', '保存して', 'これ保存しといて', 'とっておいて', 'いまのスペルしまっといて']),
      ...c('tool:rename', ['名前を夏の海にして', '「星空」って名前にして', '名前を猫の夜に変えて']),
      ...c('tool:discard', ['夏の海は捨てて', '星空を捨てて']),
      ...c('tool:show', ['スペル見せて', 'さっきのスペル見せて', 'プロンプト見せて', 'スペルは？', 'いまの呪文見せて']),
      ...c('tool:offer', ['いいね！', '最高', 'かわいい！', 'これ好き', 'やばい天才', 'めっちゃいい感じ'], true),
    ],
  },
  {
    state: 'tool:save',
    area: 'spellbook',
    cases: [
      ...c('tool:yes:save', ['うん', 'しまって', 'お願い', 'いいよ', 'しまっといて', 'うん、しまっておいて', 'はい', 'よろしく', '保存して']),
      ...c('tool:no:save', ['いらない', 'しまわない', 'ううん', 'いいや', 'やめとく', 'まだいい', '別にいい']),
    ],
  },
  {
    state: 'tool:drop',
    area: 'spellbook',
    cases: [...c('tool:yes:drop', ['うん', '捨てて', 'いいよ', 'はい']), ...c('tool:no:drop', ['捨てない', 'やっぱいい', 'ううん', 'だめ'])],
  },
  {
    state: 'tool:base',
    area: 'spellbook',
    cases: [...c('tool:yes:base', ['うん', 'それで', 'いいね', 'はい']), ...c('tool:no:base', ['新しく作りたい', 'いいえ', 'ちがうの'])],
  },
  // ───────────── a spell waiting for its yes ─────────────
  {
    state: 'plan:art',
    area: 'spell:yes',
    cases: c('cast', [
      'そのスペルで作るから作ってみて。',
      'そのスペルで作って',
      'それで作って',
      '作ってみて',
      'それでいい',
      'いいよ',
      'うん',
      'おねがい',
      'お願いします！',
      '唱えて',
      'それで！',
      'はい',
      'じゃあそれで作って',
      'そのまま作って',
      'よし作ろう',
      'オッケー作って',
      'いいね作って',
      'それでつくってちょうだい',
      'ばっちり、それで',
      'いいじゃん作って',
      'それで頼む',
      'やっちゃって',
      'はい、お願いします',
      'それでおねがい',
      'うん作って',
      'よろしく',
      'これで作って',
      '猫と夜のやつで作って',
      '魔法唱えて',
      'まほうとなえて',
      '魔法かけて',
      'いっちゃって',
      '早く作って',
      'それでよろしく',
      'それでいいよ作って',
      '画像作って',
      '魔法で作って欲しい',
      'go',
      'うんうん',
      'もちろん',
      'ぜひ',
      'そうして',
      'それがいい',
      'いいと思う',
      'ok作って',
      'うん、それでいこう',
      'はいはい作って',
    ]),
  },
  {
    state: 'plan:art',
    area: 'spell:edit',
    cases: c('spellEdit', [
      'もっと明るく',
      '背景を海にして',
      '猫を犬に変えて',
      '水彩じゃなくて油絵で',
      '星も足して',
      '夜はなしで',
      'もうちょいかわいく',
      '色を青っぽく',
      'やっぱ青',
      'かっこよくして',
      '派手にして',
      'もっとおもしろく',
      'いいね、でも色をもっと青くして',
      'アニメっぽくして',
      'リアルな感じにして',
      '猫を二匹にして',
      'うーん、もっと幻想的に',
      'ピンクも入れて',
      '水彩は外して',
      'もっと大きく描いて',
    ]),
  },
  {
    state: 'plan:art',
    area: 'spell:cancel',
    cases: c('cancel', ['やめて', 'やっぱいい', 'いらない', 'また今度', 'キャンセル', 'やめとく', 'やっぱやめる', 'もう作らなくていい', '今はいいや', '作るのやめた']),
  },
  {
    state: 'plan:art',
    area: 'spell:switch',
    cases: [...c('switch:song', ['やっぱり曲にして', '絵じゃなくて曲が作りたい', '曲を作りたい']), ...c('switch:video', ['動画がいい', 'やっぱMVにして'])],
  },
  {
    state: 'plan:art',
    area: 'spell:unclear',
    cases: c('spellAskOnce', ['えー', 'どうしよう', '迷う', 'うーん'], true),
  },
  {
    state: 'plan:art:asked',
    area: 'spell:yes',
    cases: c('cast', ['うーん', 'うん', 'えー、まあいいか', 'それで'], true),
  },
  {
    state: 'plan:art',
    area: 'picture',
    cases: c('picture', ['ネットから猫の画像見せて', '作るんじゃなくて本物の猫の写真見たい']),
  },
  {
    state: 'plan:song',
    area: 'spell:yes',
    cases: c('cast', ['それで作って', 'うん、唱えて', 'その曲で作って', 'いいね、作って', 'それでお願い', '作って', 'その歌でいい', 'はい']),
  },
  {
    state: 'plan:song',
    area: 'spell:edit',
    cases: c('spellEdit', ['もっと速く', 'ロックにして', 'サビを明るく', '女性ボーカルで', 'テンション上げて', '落ち着いた感じにして', 'ピアノも入れて', 'ギターは外して', '全然違う、サイケデリックトランスにして', 'しっとりにして', 'もっとふざけて']),
  },
  {
    state: 'plan:video',
    area: 'spell:yes',
    cases: c('cast', ['それで作って', 'その動画で作って', 'いいよ', 'お願い']),
  },
  {
    state: 'plan:look',
    area: 'spell:yes',
    cases: c('cast', ['それでいい', 'その見た目で作って', 'うん、変身させて', 'はい']),
  },
  {
    state: 'plan:bati',
    area: 'spell:yes',
    cases: c('cast', ['それで着替えて', 'いいよ', 'それでお願い']),
  },
  // ───────────── {bati} asked 「どんな〇〇にする？」 ─────────────
  {
    state: 'kind:art',
    area: 'answer',
    cases: [...c('answer:art', ['猫', '宇宙で泳ぐクジラ', 'おまかせ', 'なんでもいい', '夜の街', 'かわいいやつ']), ...c('make:song', ['やっぱ曲にして', '曲を作りたい'])],
  },
  {
    state: 'kind:song',
    area: 'answer',
    cases: c('answer:song', ['夏の失恋', '明るい感じ', 'おまかせで', 'ロック']),
  },
  // ───────────── a work on the table ─────────────
  {
    state: 'last:art',
    area: 'refine',
    cases: [...c('refine', ['もっと明るく', 'やり直して', '色を変えて', 'もっとかわいく']), ...c('title', ['タイトルは星の夜にして', '「夏の海」ってタイトルにして'])],
  },
  {
    state: 'voiceSpell',
    area: 'magic:voice',
    cases: [...c('voiceSpell:yes', ['唱えて', 'お願い', 'うん', 'やって']), ...c('voiceSpell:no', ['やめとく', '高いからいい', 'また今度', 'いいえ'])],
  },
  // ───────────── settings by words ─────────────
  {
    state: 'none',
    area: 'settings:fx',
    cases: c('fx', ['ギャグ強めにして', '演出ひかえめで', 'もっとふざけて', '地味にして', '演出なしで', 'ダチのチャット派手にして', 'ギャグはひかえめ', 'まじめにして', '演出つよめで']),
  },
  {
    state: 'none',
    area: 'settings:storage',
    cases: [...c('storage', ['ふくろの魔法', '袋を増やして', 'ブルーナを広げたい']), ...c('storage:cancel', ['ふくろの魔法やめて']), ...c('settings', ['設定', '設定を開いて', 'アプリの設定見たい', 'データを受け取りたい', 'アカウント消したい', '退会したい'])],
  },
  // ───────────── your own works (Bluena) ─────────────
  {
    state: 'none',
    area: 'find',
    cases: c('find', ['★がついた曲見せて', 'ハートの画像出して', 'お気に入りの曲見せて']),
  },
  {
    state: 'none',
    area: 'open',
    cases: c('open', ['ブルーナの夏の歌流して', '私が作った猫の絵見せて', '自分の曲聴きたい']),
  },
  {
    state: 'none',
    area: 'change',
    cases: c('change', ['吹き出しを水色にして', 'チャットの色をピンクにして', 'コロリンをドヤ顔にして', 'コロリンを12番にして', '吹き出しの色を変えたい']),
  },
  // ═════════════ round 3: the hard set (near-misses, slang, voice slips, mixed asks) ═════════════
  {
    state: 'none',
    area: 'hard:talk',
    cases: [
      ...c('talk', ['絵が下手なんだよね', '歌うの好き', '曲聴いてた', 'ラジオ聞いてる', 'ゲームしてた', 'この前描いた絵、よかったよね', '昨日MV見た', '絵の話をしてるだけ', '最近アニメばっかり見てる', '推しの新曲よかった', 'さっきの動画おもしろかった', '本読むの苦手']),
      ...c('lookup', ['画像って何？', 'MVってなんの略？', 'スペルってなに？', 'コロリンってなに？']),
    ],
  },
  {
    state: 'none',
    area: 'hard:make',
    cases: [
      ...c('make:song', ['えっとね、今日学校でさ、友達と夏祭りの話になって、それで夏祭りっぽい曲を作ってほしいんだけど', 'きょく作って', '曲つくってくれん？', 'can you make a song for my friend', 'ボカロっぽい曲ほしい']),
      ...c('make:art', ['え描いて', '絵描いてくんない？', '画像を作成していただけますか', 'いらすと描いて', 'なんか猫の絵とか描ける？', 'イラスト頼む']),
      ...c('make:video', ['MVよろ', 'むーびー作って', 'さっきの曲で動画作って']),
      ...c('make:radio', ['らじおやりたい']),
      ...c('make:game', ['げーむ作って']),
      ...c('make:novel', ['しょうせつ書いて']),
      ...c('which|make:art', ['猫の絵と曲を作って']),
      ...c('picture', ['show me pictures of Kyoto', '富士山の写真ある']),
    ],
  },
  {
    state: 'none',
    area: 'hard:tools',
    cases: [
      ...c('tool:bookOpen', ['スペルブックどこ？', 'スペルブックひらいて', 'すぺるぶっくみせて', 'スペルブックちょうだい']),
      ...c('tool:compassOpen', ['この絵のスペルなに？', 'この画像なんの呪文？', 'このYouTubeのスペル教えて', '羅針盤だして']),
    ],
  },
  {
    state: 'plan:art',
    area: 'hard:spell',
    cases: [
      ...c('cast', ['うん！それで！', 'お、いいね！それでいこう', 'それで大丈夫', '大丈夫です', 'おっけ', 'ん、作って', 'yes', 'sure', 'go ahead', 'いいっすね', 'いいじゃんそれ', 'それにする', 'これにする', 'これでいこ', 'じゃあそれ', 'うむ']),
      ...c('spellEdit', ['猫をもっと大きく', 'あと星空も', '背景だけ変えて', '青じゃなくて赤', 'もうちょい暗め', '夜じゃなくて朝', 'もう少しシンプルに', '文字は入れないで', 'うん、でも猫は白にして', 'いいけど背景は海で', 'それでいいけど色だけ青']),
      ...c('cancel', ['やっぱなしで', 'やめよっか', 'ごめんやっぱいいや', 'ストップ']),
      ...c('hold', ['まって', 'ちょっと待って', 'ちょい待ち', '考えさせて']),
    ],
  },
  {
    state: 'plan:art:asked',
    area: 'hard:spell',
    cases: c('hold', ['まって', 'ちょっと待って', '考え中']),
  },
  {
    state: 'kind:art',
    area: 'hard:answer',
    cases: [...c('answer:art', ['えーっと、猫かな', 'まかせる', 'わかんない']), ...c('cancel', ['やっぱやめる', 'やっぱいいや', 'やめとく'])],
  },
  {
    state: 'tool:save',
    area: 'hard:spellbook',
    cases: [...c('tool:yes:save', ['しまっておいて！', 'お願い、しまって']), ...c('tool:no:save', ['いや、いい', 'いらないかな'])],
  },
  {
    state: 'liked:art',
    area: 'hard:spellbook',
    cases: [...c('tool:save', ['これスペルブックにしまっといて']), ...c('refine', ['さっきの絵もっと明るくして'])],
  },
  {
    state: 'none',
    area: 'hard:fx',
    cases: c('fx', ['演出を普通にして', 'ギャグなしで', 'もっと派手な演出にして', 'チャットの演出うるさい', '演出やりすぎ']),
  },
  {
    state: 'voiceSpell',
    area: 'hard:voice',
    cases: c('voiceSpell:no', ['うーん高いな', 'やっぱいいや']),
  },
  // ═════════════ round 4: follow-ups that depend on the state, slips and typos ═════════════
  {
    state: 'kind:lookup',
    area: 'r4:follow',
    cases: [...c('lookup', ['マレーシアの首都', 'ナシレマのこと', 'もっと詳しく']), ...c('make:art', ['やっぱ絵を描いて'])],
  },
  {
    state: 'kind:image',
    area: 'r4:follow',
    cases: [...c('picture', ['パンダ', '夜の東京タワー', 'オーロラ']), ...c('make:art', ['魔法で作って欲しい'])],
  },
  {
    state: 'plan:art',
    area: 'r4:slips',
    cases: [
      ...c('cast', ['つくって', 'つくっえ', 'それでつくってー', 'おk', 'おけ', 'いいよー', 'うんうんそれで', 'お願いしまーす', 'okay', 'それでお願いしまーす']),
      ...c('switch:song', ['きょくにして', 'やっぱうたがいい']),
      ...c('spellEdit', ['あかるくして', 'もっとあかるく', 'ねこを犬にして', 'いぬにかえて']),
    ],
  },
  {
    state: 'plan:song',
    area: 'r4:slips',
    cases: [...c('cast', ['それでうたって', 'その曲調でいい', 'いいね最高']), ...c('spellEdit', ['もっとアップテンポで', 'ラップ入れて', 'サビ長くして'])],
  },
  {
    state: 'liked:art',
    area: 'r4:spellbook',
    cases: [...c('tool:save', ['スペルブックに入れて', 'スペルブックに保存']), ...c('tool:bookOpen', ['スペルブック出して'])],
  },
  {
    state: 'book',
    area: 'r4:spellbook',
    cases: [...c('tool:page', ['つぎ', 'つぎのページ', 'まえのページ']), ...c('tool:bookClose', ['もうとじて', 'スペルブックしまって'])],
  },
  {
    state: 'none',
    area: 'r4:slips',
    cases: [
      ...c('make:art', ['絵かいてて', '画像つくっえ', 'がぞう作ってほしい']),
      ...c('make:song', ['うたつくって', 'おんがく作って']),
      ...c('tool:compassOpen', ['コンパスだして', 'こんぱすみせて']),
      ...c('picture', ['ネコの写真みせて', 'ねこのしゃしんみたい']),
    ],
  },
];
