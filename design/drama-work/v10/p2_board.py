# MISAKO part storyboard data (script draft 11). v10: sfx= one name or a list; bgm=(cue, start|stop|pause|resume|duck[, gain]). Each beat: image spec, lines [(speaker, text)], options.
# image: cut name | ('ov', cut, viewers, [comments]) | 'graph' | 'rank' | 'phone' | 'end'
B = []
def b(img, *lines, d=0.0, note='', **kw): B.append(dict(img=img, lines=list(lines), d=d, note=note, **kw))
import itertools
_N = itertools.cycle(['mii_22', 'kpop_ok', 'yuzu', 'nana7', 'rk_0', 'hina', 'tomo__', 'sae', 'kei.k', 'momo3', 'ren_', 'aoi88'])
c = lambda *a: [(next(_N), t) for t in a]
# 10
b('00-exterior', d=2.2, bgm=('stage_rina', 'start'), sfx='hall')
b(('ov','10-01-wide',12480,c('うまっ','この子推せる','声きれい')), d=2.6, note='配信タイトル「New Generation K-POP」。歌って踊るリナ', title=True)
b('10-02-sing-st', d=1.6); b('10-03-dance-st', d=1.6, note='歌が終わる', bgm=('stage_rina', 'stop'))
b('10-05-judgeb-v2', ('B','すごい上手だったよ'))
b('10-06-rina-st', ('R','ありがとうございます！　毎日朝から晩まで、頑張って頑張って、頑張り続けました！'))
b('10-07-judgea-v3', ('A','君の努力は伝わった。期待してるよ'), nagare=3.4, haze=(.50, .25, 1))
b('10-08-judgec-v2', ('C','最後に、言いたいことがあればどうぞ'))
b(('ov','10-09-bow-st',13020,c('がんばれ！','応援してる')), ('R','売れるためなら、なんでもします！'))
# 11
b(('ov','11-02-no5-st',18920,c('顔面国宝','優勝','レベチ')), d=2.6, note='No.19 のパフォーマンス', bgm=('stage_n19', 'start'))
b('11-01-wait', ('Rn','このブロックの合格者は2人。あいつは絶対合格。レベルが違う'), bgm=('stage_n19', 'duck'))
b('11-03-glance', ('Rn','残るは、あとひと枠。……とんでもない化け物でも現れない限り、合格は私'), bgm=('stage_n19', 'stop'))
b('11-04-call-v2', ('C','では、最後の方、どうぞ'))
b('11-05-door', d=1.8, note='扉が開く', sfx='studiodoor')
# 12
b(('ov','12-01-walk-pk',19410,c('え？','おばあちゃん？？','スタッフさん？')), d=2.6, note='MISAKO が入ってくる')
b('12-02r-rina', d=1.2)
b('12-03-center', ('C','……か、簡単な自己紹介を'))
b('12-04-close-st', ('M','MISAKO⭐︎FANFARE・HARD・TRANCE。98歳'))
b(('ov','12-05b-judgea-v2',31204,c('98歳！？','放送事故？','名前強すぎww')), d=2.2, note='ざわっ')
b('12-05c-cards-v2', ('C','そ、それでは披露曲をどうぞ'))
# 13 (music starts)
b('13-01r-still-st', d=4.0, note='曲が流れる。MISAKO、ポケットに手を入れたまま何もしない（約5秒）', music='start')
b('13-01c-host-ahem', ('C','あの〜、曲、始まってますよ'))
b('13-02-angry-v2', ('A','なにをしている！　早く歌え！'), nagare=2.8, haze=(.48, .20, 1))
b('13-03-nolyrics-st', ('M','この曲に、歌詞はないわ'))
b('13-02b-angry-side', ('A','なんだと？'))
b('13-04-judgeb-v2', ('B','なるほど……'), ('B','……つまり、ダンスだけで挑むということだね？'))
b('13-05-nodance-st', ('M','いいえ。踊らないわ'))
b('13-08e-judgeb-v6', ('B','な……'))
b('r03-lens', ('M','私は踊らせる側よ'))
b('13-06-judgec-v4', ('C','じゃあ我々は一体、なにを審査すれば……'), pre=0.8)
b('13-09-shh-solo', ('M','シー。黙って。……ドロップよ'), note='MISAKO のアップ、ソロ')
b(('ov','13-07-drop-pk',58316,c('鳥肌','なにこれ','音やばい','イヤホン推奨')), d=3.4, note='ドロップ', music='drop', shake=True)
b('13-08a-judgea-v3', d=1.1, shake=True); b('13-08c-papers-v2', d=1.1, shake=True)
b('13-08f-judgeb-awe', ('B','な、なんだこの、とてつもない迫力のサウンドは……'))
b('16-01-host-v2', ('C','これは一体……なんてジャンルなんだ？'))
b('15-01r-low-pk', ('M','MISAKO⭐︎FANFARE・HARD・TRANCE。私が作った、私だけのジャンル'))
# 14
b('14-10-judgea-rant-v2', ('A','ふざけるのもいい加減にしろ！　みんな、歌もダンスも、朝から晩まで頑張って、努力してきてるんだ！'), nagare=7.4, haze=(.50, .09, -1), seq=['12-04-close-st'])
b('14-02-push-st', ('M','頑張る？　努力？　……まるで、嫌なことでもしてるみたいね'))
b('13-08e-judgeb-v6', d=0.9, note='言葉を失う審査員B')
b('14-04-profile-pk', ('M','ここに来てる子たちは、歌もダンスも、好きなんじゃないの？'))
b('14-03-rina', ('M','だったら、ただ好きなことをしてるだけじゃない。それを"頑張ってる"なんて、押しつけがましいわ'), note='リナ、はっとする', seq=['r12-topdown'])
b('14-03b-souta-react', d=1.4)
b('14-03c-yui-react', ('M','私は曲を作るのが大好き。楽しくて、朝から晩まで作ってるわ'))
b('14-11-judgeb-plead-v2', ('B','そんなこと言っても、アーティストなんだから、せめて歌わないと！'), nagare=4.4, haze=(.20, .22, 1))
b('r02-walk-profile', ('M','いいえ。歌う人は、歌手よ。アーティストは、アートをする人。芸術なの'), seq=['r14-pearls'])
b('15-02-silent', ('M','芸術に、正解も不正解もないわ'))
b('12-02r-rina', d=0.9, note='リナ、はっとする')
b('r07-judgea-slam-v2', ('A','そんな屁理屈が、ここで通用するわけないだろ！　ここはK-POPアイドルのオーディション会場なんだぞ！'), nagare=7.0, haze=(.50, .15, 1))
b('15-03-back-pk', ('M','"K-POPはこうなんだ""アイドルはこうなんだ"。そう言って誰かの背中を追っている人は、本当にアイドルかしら？'), seq=['r13-silhouette', '14-03-rina'])
b('r05-lookback', ('M','いいえ。背中を追われるのが、アイドルよ'))
b(('ov','r05-lookback',60940,c('名言','鳥肌','かっこよ')), d=1.0)
b('15-05-dream-pk', ('M','歌がうまくて、ダンスもうまいK-POPが誕生して、それは本当に、新時代かしら？'), ('M','かっこいい子、可愛い子がオーディションで合格して、若い子は夢、みれるのかしら？'), seq=['r11-lips-ecu', '14-03b-souta-react'])
b('r04-high', ('M','歌いも踊りもしない98歳の私が、夢を見せる'))
b('r01-overjudges-m', ('M','……私が、新時代のアイドルよ'), music='end')
b('r16-hush', d=2.0, sfx='hall')
b(('ov','15-02-silent',64812,c('……','拍手','拍手拍手拍手','拍手')), d=2.4, note='静寂 → 拍手のコメントが埋め尽くす')
# 16
b('r08-host-stand-v3', ('C','あ！　さ、最後に、審査員に伝えたいことがあればどうぞ'))
b('16-02-terms-pk', ('M','取り分は私が92%、事務所が8%'), seq=['r15-judgeb-gape'])
b('16-03c-judgec-v3', d=1.4, note='ざわめく会場')
b(('ov','r06-cheeky',62118,c('92%ｗｗｗ','強すぎる','恋愛は自由')), ('M','それと、恋愛禁止は受け付けない。恋愛は自由にさせていただくわね'))
b('black', d=0.8)
# 17
b('17-01-empty', d=2.0, note='隣の席に、MISAKO はもういない')
b('graph', d=1.6, sfx='pop', note='視聴数・コメント数・視聴者投票、すべて MISAKO が1位')
b('rank', d=1.6, sfx='pop')
b('vote', d=1.6, sfx='pop')
b('17-06-monitor', d=1.6, note='審査員A、固まる'); b('17-08-judgeb-no-v2', d=1.6, note='審査員B、首を横に振る')
b('17-02-announce-v2', ('C','ええっと、合格者は……エントリーナンバー5番と、19番の方です！'))
b('17-01-empty', ('Rn','……合格発表を聞かずに帰るなんて……なにがしたかったんだろう……'))
b('17-02b-host-look', ('C','5番の方？'))
b('17-03-shock', ('Rn','え、5番……私？'))
b('17-03-shock', ('R','は、はい！'), pre=1.0)
b(('ov','17-04-two-st',40210,c('おめでとう！','この2人は納得')), ('C','合格者のお二人、前へ。カメラに向かって一言'))
b('17-09-no5-cu', ('N5','ありがとうございます！　皆さんの期待に応えれるように頑張ります！'))
b('17-05-resolve-st2', ('R','……さっき、売れるためならなんでもします、って言いました'))
b('r09-rina-cu', ('R','でも、やっぱり、やりたくないことは、やりたくないです'), pre=0.9)
b(('ov','17-05-resolve-st2',41003,c('この子好き','応援する')), ('R','私のやりたいことで、売れたいです'))
b('17-05-resolve-st2', d=1.5)
b('phone', d=2.6, note='急上昇1位', sfx='trend')
# 18
b('18-01-exit', d=1.8)
b('18-02-pillar', ('M','聞こえてたわよ。さっきの一言'))
b('18-04s-rina', ('R','……え'))
b('18-03r-glassesup', ('M','あなたなら、なれるかもしれないわ。……エージェントに'), note='初めて目が見える')
b('r10-rina-stand', ('R','エージェント……？'))
b('18-05b-envelope-step', ('M','いつか、oboloで会えたらいいわね'))
b('18-06-leave-pk', ('M','……ミキエ。こっちも、一人見つけたわ'))
# 19 envelopes / ending
b('18-07-glow', d=2.4, note='封筒を手に持つリナ', sfx='shine', bgm=('gate', 'start'))
b('19-02-yui-tvoff', d=1.9, note='テレビを消し、もう一度封筒をまじまじと見るユイ', sfx='tvoff')
b('P1:s11-10-open', d=1.9, note='そして、封筒をゆっくり開けようとする')
b('P1:p1-08-bed', d=1.6, note='ソウタも、封筒をまじまじと見る')
b('19-04-souta-haze', d=1.6, nagare=5.0, note='頭の上に、もやが流れる', echo=('Mi','ナガレに、流されないで'))
b('19-04-souta-haze', ('S','……やっぱ、才能あるやつしか、受かんないんだよな'))
b('P1:p1-08-trash', d=1.6, note='封筒を開けずに、ゴミ箱へ', sfx='trash')
b('19-05-souta-leave', d=2.0, note='部屋から出ていくソウタ', sfx='doorclose')
b('19-06-trash-glow', d=1.8, note='封筒が神秘的に光り、消えていく', sfx='shine')
b('19-07-light-sky', d=1.8, note='光が空へ飛んでいく', sfx='rise')
b('19-08-gate-hand', d=1.8, note='本部の門番の元に、招待状が現れる', sfx='appear')
b('19-09-gate-back', ('K','……そうか、開けなかったか'))
b('19-08-gate-hand', ('K','なら、この招待状は――運のいい誰かの元へ'))
b('19-10-gate-vanish', d=2.6, note='招待状が神秘的に光って、消える', sfx='vanish')
b('end', d=3.5, bgm=('gate', 'stop'))

# M-R520: redesigned audition cuts (new studio). Board name -> p2-x-<cut> image.
X = {
"13-01c-host-ahem": "13-01c-host",
"16-03c-judgec-v3": "16-03c-judgec",
"10-03-dance-st": "10-03-dance",
"10-05-judgeb-v2": "10-05-judgeb",
"10-06-rina-st": "10-06-rina",
"10-07-judgea-v3": "10-07-judgea",
"10-08-judgec-v2": "10-08-judgec",
"10-09-bow-st": "10-09-bow",
"11-02-no5-st": "11-02-no5",
"11-04-call-v2": "11-04-call",
"12-01-walk-pk": "12-01-walk",
"12-03-center": "12-03-host",
"12-04-close-st": "12-04-name",
"12-05b-judgea-v2": "12-05-row",
"13-01r-still-st": "13-01-still",
"13-02-angry-v2": "13-02-angry",
"13-03-nolyrics-st": "13-03-nolyrics",
"13-04-judgeb-v2": "13-04-judgeb",
"13-05-nodance-st": "13-05-nodance",
"13-06-judgec-v4": "13-06-judgec",
"13-09-shh-st": "13-09-shh",
"16-01-host-v2": "16-01-host",
"15-01r-low-pk": "15-01-genre",
"14-10-judgea-rant-v2": "14-10-rant",
"14-04-profile-pk": "14-04-profile",
"14-11-judgeb-plead-v2": "14-11-judgeb",
"15-02-silent": "15-02-silent",
"r07-judgea-slam-v2": "r07-slam",
"15-05-dream-pk": "15-05-dream",
"r08-host-stand-v3": "r08-host",
"16-02-terms-pk": "16-02-terms",
"r06-cheeky": "r06-cheeky",
"00-exterior": "00-exterior",
"10-01-wide": "10-01-wide",
"11-01-wait": "11-01-wait",
"11-03-glance": "11-03-glance",
"10-02-sing-st": "10-02-sing",
"11-05-door": "11-05-door",
"12-02r-rina": "12-02-rina",
"12-05c-cards-v2": "12-05c-cards",
"13-02b-angry-side": "13-02b-angry"
}
