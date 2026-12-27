#!/usr/bin/env python3
"""P1: production catalog metadata (slots, labels, recolour type, compat rules, ear situations).  Idempotent.  usage: python3 scripts/profile/hparts-catalog-meta.py  (then re-bake the contours)"""
import json, re
HP = 'design/concepts/moon/human-parts'
LAB = {  # id: (ja, en)
 'hair-long': ('ロング', 'Long straight'), 'hair-curls': ('アフロ', 'Afro'), 'hair-short': ('ショート', 'Short side part'), 'hair-braids': ('みつあみ', 'Two plaits'),
 'hair-bob': ('ボブ', 'Bob'), 'hair-ponytail': ('ポニーテール', 'Ponytail'), 'hair-bun': ('おだんご', 'Top bun'), 'hair-twintails': ('ツインテール', 'Twin tails'), 'hair-wavy': ('ゆるウェーブ', 'Wavy'),
 'hair-twists': ('ツイスト', 'Twists'), 'hair-boxbraids': ('ボックスブレイズ', 'Box braids'), 'hair-locs': ('ロックス', 'Locs'), 'hair-cornrows': ('コーンロウ', 'Cornrows'),
 'hair-undercut': ('ツーブロック', 'Undercut'), 'hair-buzz': ('ボウズ', 'Buzz cut'), 'hair-fade': ('フェード', 'Fade'), 'hair-elder': ('うすがみ', 'Thin hair'),
 'hair-pixie': ('ピクシー', 'Pixie'), 'hair-puffs': ('アフロパフ', 'Afro puffs'), 'hair-spacebuns': ('ふたつおだんご', 'Space buns'),
 'beard-full': ('フルひげ', 'Full beard'), 'beard-stubble': ('みじかいひげ', 'Short beard'), 'beard-goatee': ('あごひげ', 'Goatee'), 'beard-moustache': ('くちひげ', 'Moustache'), 'beard-handlebar': ('カールひげ', 'Handlebar'),
 'beard-long': ('ながいひげ', 'Long beard'), 'beard-chinstrap': ('あごラインひげ', 'Chin strap'), 'beard-mutton': ('もみあげひげ', 'Mutton chops'),
 'hijab': ('ヒジャブ', 'Hijab'), 'turban': ('ターバン', 'Turban'), 'cover-beanie': ('ニットぼう', 'Beanie'), 'cover-beret': ('ベレーぼう', 'Beret'), 'cover-bandana': ('バンダナ', 'Bandana'),
 'cover-skullcap': ('キッパー・クフィ風', 'Skullcap'), 'cover-headband': ('ヘアバンド', 'Headband'), 'cover-cap': ('キャップ', 'Cap'),
 'mark-freckles': ('そばかす', 'Freckles'), 'mark-moles': ('ほくろ', 'Moles'), 'mark-agelines': ('しわ', 'Age lines'), 'mark-vitiligo': ('はくはん', 'Vitiligo'), 'mark-birthmark': ('あざ', 'Birthmark'),
}
cat = json.load(open(f'{HP}/catalog.json'))
for pid, p in cat['parts'].items():
    ja, en = LAB[pid]; p['label'] = {'ja': ja, 'en': en}
    p['recolour'] = {'hair': 'hair14', 'beard': 'hair14|same', 'cover': 'cloth12|robe', 'mark': 'skin'}[p['slot']]
    if p['slot'] in ('hair', 'cover'): p['earSit'] = re.sub(r'^(hair|cover)-', '', pid)
    p['crownTop'] = p['offset'][1]            # top of the sprite on the canvas (normal head; the bakes carry their own)
cat['compat'] = {
 'note': 'P1 production catalog.  Draw order (bottom to top): ears behind < base(skin, marks, look) < ears mid < beard < hair < cover < ears front < glasses.',
 'slots': {'contour': 'one of ids', 'skin': '0..11', 'hair': '<=1', 'beard': '<=1', 'cover': '<=1', 'marks': '0..3 (any combination; skin pixels only)', 'ears': '8 animals', 'look': 'soft|normal|bold|none'},
 'rules': [
  'cover.hidesHair !== false (hijab, turban, beanie, beret, bandana, cap): the hair sprite is NOT drawn under it (the stored hair choice is kept so removing the cover restores it)',
  'cover.hidesHair === false (skullcap, headband): hair AND cover are drawn (hair below, cover above)',
  'ear fit situation = cover id if it hides hair, else hair id, else cover id (skullcap / headband alone), else bald (ears/ear-fit.json, key earSit)',
  'beard is always below hair and cover; beard colour = hair colour (c "same") or any of the 14',
  'marks never leave skin pixels (label 9 / 7): glasses, mouth ink, hair, beard and cover always draw above',
 ],
 'ears': {'situationKey': 'earSit', 'table': 'ears/ear-fit.json', 'gate': 'hparts-qa.mjs: floating ear parts = 0, ears with visible root = 0'},
 'p1': {'hair': 20, 'beard': 8, 'cover': 8, 'marks': 5},
}
cat['note'] = 'Human parts maker, P1 production catalog (contours baked in puffy*/; all parts of this catalog are contour-only except the 7 E1 parts which also live in the unwarped head)'
json.dump(cat, open(f'{HP}/catalog.json', 'w'), indent=1, ensure_ascii=False)
print({s: sum(1 for p in cat['parts'].values() if p['slot'] == s) for s in ('hair', 'beard', 'cover', 'mark')})
