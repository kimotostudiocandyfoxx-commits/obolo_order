# -*- coding: utf-8 -*-
"""動画化（Seedance 2.5）のプロンプト部品と、キュー項目の組み立て（M-R533/M-R534）。
使い方:  cd design/drama-work/v10 && python3 -c "from vid_build import *; ..."
  add(unit('V010', 'intro2-gate-sinister-empty', 8, event='...', camera='...'))  → design/mv-video-queue.json に追記
固定の文言はここに1か所だけ置く。毎回手で書かない（書き方が揺れて品質がそろわなくなるため）。"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
QUEUE = os.path.join(ROOT, 'design', 'mv-video-queue.json')
MODEL = 'bytedance:seedance@2.5'

STYLE = ("[Style] Hand-painted oil/gouache animated feature film, a moving painting: keep the visible brush strokes, "
         "canvas texture, colour palette and lighting of the first frame exactly. Not live-action, not 3D CG. ")
LOCK = "[Asset lock] Every face, hairstyle, costume and object keeps exactly its first-frame design throughout. "
ACT = ("[Acting] Performances are nuanced and realistic, like a live-action film actor, never exaggerated: small, slow, "
       "continuous movements. Emotion shows only through eyes, breathing, shoulders and hands. "
       "Normal human eyes, no glowing eyes. ")
EXC = ("[Exclusions] No subtitles, no text, no logos, no watermarks. No cuts, no scene changes, no white flashes, no speed ramps. "
       "Exclude cartoonishness, slapstick, jumping, screaming wide-open mouths, face swaps, changes in age or clothing, "
       "duplicated characters, extra or fused fingers, malformed hands, distorted faces, flicker, camera shake.")
HANDS = "Hands are anatomically correct. "
# 人物ごとの固定文（映る時だけ cast に名前を入れる）
CAST = {
    'mikie': ("Mikie's right forearm is a large gatling gauntlet with soy-sauce tanks, her left forearm a large chrome J-hook in a thick cuff, "
              "both attached at the wrist below the blazer sleeves; they are never human hands. Her right lower leg is a silver spiral drill; "
              "her left leg wears a navy sock and white sneaker. Her round black sunglasses stay correctly worn and never float or disappear "
              "(unless the shot is the one where she takes them off: then they leave once, and are never put back on). "
              "Mikie keeps her mouth naturally closed the whole time and responds only through her eyes and expression. "),
    'misako': "MISAKO keeps her mouth naturally closed the whole time; her sunglasses keep their first-frame position and never float or disappear. ",
    'closed': "Everyone keeps their mouth naturally closed and responds only through their eyes and expression. ",
}
# カメラ（1クリップ1種類だけ）
CAM = {
    'static': "Locked-off camera.",
    'push': "One slow, steady push-in, ending about 10% closer.",
    'pull': "One slow, steady pull-back, ending about 10% wider.",
    'pan': "One slow, steady pan from left to right.",
    'track': "Smooth tracking shot following the subject at a natural pace.",
}


def unit(uid, image, dur, event, camera='static', cast=(), speaker=None, subjects='', last=None, draft=None, res=None, small=False):
    """1クリップ分のキュー項目を作る。
    image: 絵コンテ動画で使っている画像名（build.find の名前）か、リポジトリ内パス
    event: 英語。6秒未満は1文、6秒以上は '0-3s: ... 3-6s: ...'（1区間に動作1つ）
    camera: CAM のキー（または自由文）  cast: ('mikie','misako','closed')
    speaker: 口が動く人物名（例 'Souta'）。None なら全員口を閉じる
    last: 最後の絵（カメラの向き・背景が同じ2枚のときだけ。違うと背景が溶ける）
    draft: True=ドラフト(480p)のみ / None=自動（演・分・合・維→ドラフト、微→直接720p は res で指定）"""
    path = image if '/' in image else _find(image)
    p = STYLE + LOCK
    if last: p += "Image 1 is the first frame and Image 2 is the last frame. "
    if subjects: p += f"[Subjects] {subjects} "
    p += f"[Event script] {event} " + ACT
    mouths = []
    if speaker: mouths.append(f"{speaker} talks quietly with small natural mouth movements; everyone else keeps their mouth naturally closed.")
    for c in cast:
        if c in CAST: mouths.append(CAST[c].strip())
    if not speaker and not any(c in cast for c in ('mikie', 'misako', 'closed')): mouths.append(CAST['closed'].strip())
    p += "[Mouths] " + ' '.join(mouths) + ' '
    p += f"[Camera] {CAM.get(camera, camera)} [Continuity] Characters keep their positions, eyelines and relative sizes. {HANDS}" + EXC
    it = dict(id=uid, model=MODEL, always=False, image=path, duration=dur, prompt=p, frameSize=[1920, 1080])
    if last: it['last'] = last if '/' in last else _find(last)
    if draft: it['draft'] = True
    if res: it['resolution'] = res
    if small: it['frameSize'] = [1280, 720]
    return it


def _find(name):
    from build import find
    return os.path.relpath(find(name, 'p1' if not name.startswith('p2') else 'p2'), ROOT)


def add(*items):
    q = json.load(open(QUEUE))
    have = {x['id'] for x in q['items']}
    for it in items:
        if it['id'] in have: print('skip (already queued):', it['id']); continue
        q['items'].append(it)
    json.dump(q, open(QUEUE, 'w'), ensure_ascii=False, indent=1); open(QUEUE, 'a').write('\n')


def final_of(draft_id, uid=None):
    """ドラフトが OK だった時の 1080p 本番（ドラフトと同じ動きになる）"""
    return dict(id=uid or draft_id.replace('-draft', '-final'), draftOf=draft_id, model=MODEL)


# ---- M-R605 最小プロンプト版（映っているものだけを書く） ----
LEAN_STYLE = ("Hand-painted oil/gouache animated film, a moving painting: keep the brush strokes, canvas texture, colours and lighting "
              "of the first frame. Not live-action, not 3D CG. ")
LEAN_END = ("Faces, hairstyles and costumes stay exactly as in the first frame. No new people or objects, no cuts, no text, "
            "no flicker, no exaggerated expressions.")
LEAN_MIKIE = ("Mikie wears round black sunglasses that stay on; her right forearm is a gatling gauntlet and her left forearm a chrome J-hook, "
              "never human hands; she keeps her mouth closed. ")


def lean(uid, image, dur, subjects, action, camera='static', mikie=False, mouth_closed=True, last=None, draft=True):
    """映っている人物・物だけを書く短いプロンプト。subjects は『絵に映っているものだけ』を英語で。
    mikie=True の時だけミキエの装備文を入れる。action は動作1つ。camera は CAM のキーか自由文。"""
    path = image if '/' in image else _find(image)
    p = (LEAN_STYLE + f"[Subjects] {subjects} " + (LEAN_MIKIE if mikie else '') +
         f"[Action] {action} " + ("Mouths stay closed. " if mouth_closed else '') +
         f"[Camera] {CAM.get(camera, camera)} " + LEAN_END)
    it = dict(id=uid, model=MODEL, always=False, image=path, duration=dur, prompt=p, frameSize=[1920, 1080])
    if last: it['last'] = last if '/' in last else _find(last)
    if draft: it['draft'] = True
    return it
