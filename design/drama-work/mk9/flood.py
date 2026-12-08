# Fast multilingual (ko/ja/zh/id) comment flood for the live-stream overlay. Private, scratchpad only.
import random
from PIL import Image, ImageDraw, ImageFont
S = '/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
def _f(path, n):
    f = ImageFont.truetype(path, n)
    try: f.set_variation_by_name('Bold')
    except Exception: pass
    return f
FONT = {'ko': S + '/fonts/NotoSansKR.ttf', 'zh': S + '/fonts/NotoSansSC.ttf', 'ja': S + '/fonts/ZenKakuGothicNew-Bold.ttf', 'id': S + '/fonts/ZenKakuGothicNew-Bold.ttf'}
_C = {}
def F(lang, n):
    k = (lang, n)
    if k not in _C: _C[k] = _f(FONT[lang], n)
    return _C[k]
P = {
 'start': {'ko': ['노래 잘한다', '이 애 응원할래', '목소리 예뻐', '대박', '귀여워'], 'ja': ['うまっ', 'この子推せる', '声きれい', 'かわいい', '神'],
           'zh': ['唱得好棒', '我粉了', '声音好美', '好可爱', '太强了'], 'id': ['suaranya bagus', 'aku dukung dia', 'keren banget', 'imut', 'mantap']},
 'cheer': {'ko': ['힘내!', '응원해', '화이팅', '할 수 있어'], 'ja': ['がんばれ！', '応援してる', 'ファイト', 'いける'],
           'zh': ['加油！', '支持你', '冲啊', '你可以的'], 'id': ['semangat!', 'aku dukung', 'ayo!', 'kamu bisa']},
 'pretty': {'ko': ['얼굴 국보급', '우승이다', '차원이 달라', '미쳤다'], 'ja': ['顔面国宝', '優勝', 'レベチ', 'やばい'],
            'zh': ['神颜', '冠军', '不是一个级别', '绝了'], 'id': ['cantik banget', 'juara', 'beda level', 'gila']},
 'who': {'ko': ['응?', '할머니??', '스태프인가?', '누구야', '???'], 'ja': ['え？', 'おばあちゃん？？', 'スタッフさん？', '誰', '？？？'],
         'zh': ['啊？', '奶奶？？', '工作人员？', '谁啊', '？？？'], 'id': ['hah?', 'nenek??', 'staf ya?', 'siapa itu', '???']},
 'age': {'ko': ['98세!?', '방송사고?', '이름 너무 세다ㅋㅋ', '실화냐'], 'ja': ['98歳！？', '放送事故？', '名前強すぎww', 'マジか'],
         'zh': ['98岁！？', '放送事故？', '名字太强了哈哈', '真的假的'], 'id': ['98 tahun!?', 'kecelakaan siaran?', 'namanya kuat wkwk', 'serius?']},
 'drop': {'ko': ['소름', '이게 뭐야', '사운드 미쳤다', '이어폰 필수', '와'], 'ja': ['鳥肌', 'なにこれ', '音やばい', 'イヤホン推奨', 'うわ'],
          'zh': ['起鸡皮疙瘩', '这是什么', '音效炸了', '建议戴耳机', '哇'], 'id': ['merinding', 'apa ini', 'suaranya gila', 'pakai earphone', 'wow']},
 'clap': {'ko': ['👏👏👏', '박수', '……', '전설'], 'ja': ['👏👏👏', '拍手', '……', '伝説'], 'zh': ['👏👏👏', '鼓掌', '……', '传奇'], 'id': ['👏👏👏', 'tepuk tangan', '……', 'legenda']},
 'cheeky': {'ko': ['92%ㅋㅋㅋ', '너무 세다', '연애는 자유', '멋있어'], 'ja': ['92%ｗｗｗ', '強すぎる', '恋愛は自由', 'かっこいい'],
            'zh': ['92%哈哈哈', '太强了', '恋爱自由', '好帅'], 'id': ['92% wkwk', 'kuat banget', 'cinta itu bebas', 'keren']},
 'congrats': {'ko': ['축하해!', '이 둘 인정', '최고', '울었다'], 'ja': ['おめでとう！', 'この2人は納得', '最高', '泣いた'],
              'zh': ['恭喜！', '这两位实至名归', '最棒', '哭了'], 'id': ['selamat!', 'dua ini pantas', 'terbaik', 'nangis']},
 'love': {'ko': ['이 애 좋아', '응원할게', '꼭 데뷔해', '팬 됐다'], 'ja': ['この子好き', '応援する', '絶対売れて', 'ファンになった'],
          'zh': ['喜欢她', '支持你', '一定要红', '我成粉了'], 'id': ['suka dia', 'aku dukung', 'pasti sukses', 'jadi fans']},
}
CUT = {'10-01-wide': 'start', '10-09-bow-st': 'cheer', '11-02-no5-st': 'pretty', '12-01-walk-pk': 'who', '12-05b-judgea-v2': 'age',
       '13-07-drop-pk': 'drop', '15-02-silent': 'clap', 'r06-cheeky': 'cheeky', '17-04-two-st': 'congrats', '17-05-resolve-st2': 'love'}
EMO = ['🔥', '💜', '😮', '👏', '✨', '😭', '🙌', '💯']
LANGS = ['ko', 'ja', 'zh', 'id']
def _user(r): return r.choice(['min', 'yuki', 'wei', 'putri', 'jin', 'hana', 'lin', 'dewi', 'soo', 'rio', 'mei', 'adit', 'kai', 'nara']) + r.choice(['', '_', '.']) + str(r.randint(1, 999))
def stream(cut, n_frames, fps=30, rate=12, seed=0):
    """Yield (frame index -> list of rows). rate = new comments per second (subliminal speed)."""
    r = random.Random(hash(cut) % 99991 + seed); pool = P[CUT.get(cut, 'start')]
    every = max(1, round(fps / rate)); rows = []; out = []
    for i in range(n_frames):
        if i % every == 0:
            lang = LANGS[(i // every) % 4] if r.random() < 0.7 else r.choice(LANGS)
            txt = r.choice(pool[lang]) + (' ' + r.choice(EMO) if r.random() < 0.35 else '')
            rows.append((_user(r), lang, txt))
        out.append(list(rows[-11:]))
    return out
def draw(rows, size=(1920, 1080), scroll=0.0):
    im = Image.new('RGBA', size, (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    W, H = size; lh = 62; y = H - 60 - len(rows) * lh + int(scroll * lh)
    for k, (u, lang, t) in enumerate(rows):
        a = 255 if k > 1 else (110 if k == 0 else 190)
        fu = F('id', 22); ft = F(lang, 34)
        parts = t.split(' '); emo = parts[-1] if parts[-1] in EMO else None; body = t[:-len(emo) - 1] if emo else t
        uw = d.textlength(u, font=fu); bw = d.textlength(body, font=ft); ew = 44 if emo else 0
        d.rounded_rectangle([24, y, 24 + uw + bw + ew + 64, y + 52], 26, fill=(0, 0, 0, int(a * 0.6)))
        d.text((44, y + 14), u, font=fu, fill=(160, 220, 255, a)); d.text((44 + uw + 14, y + 2), body, font=ft, fill=(255, 255, 255, a))
        if emo:
            import live_wide as LW; e = LW.emoji(emo, 36); x = int(44 + uw + 14 + bw + 8); im.alpha_composite(e, (x, y + 8))
        y += lh
    return im
