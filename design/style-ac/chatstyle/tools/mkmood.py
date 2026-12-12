import json, sys
root = sys.argv[1]
BASE = ("A people-free background plate for a chat screen in a fantasy world (the Moon's crystal temple world): no people, no characters, no creatures, no text, no letters. "
        "Painterly animated feature film look (like a moving oil/gouache painting: thick visible brush strokes and canvas texture, simplified bold shapes, rich painterly colour), "
        "low camera looking UP into a vast sky, majestic, divine and mystical, like the background art of a legendary RPG special move. "
        "Portrait phone composition: the dramatic effect fills the upper two thirds; the lower third is a calmer floor of glossy crystal tiles reflecting the light (characters will stand there later). ")
M = {
 'bg-celebrate': "MOOD celebration: a golden divine light bursting from the heavens, radiant god-rays fanning out, golden petals and sparkling motes drifting down, warm gold and white.",
 'bg-celebrate-b': "MOOD celebration: celestial fireworks made of pure light blooming over crystal spires in a deep blue night sky, gold, rose and starlight colours.",
 'bg-storm': "MOOD sadness: soft moonlit rain falling inside a vast crystal hall open to the night sky, silver rain streaks, puddles on the crystal floor reflecting the moon, melancholic blue-violet.",
 'bg-storm-b': "MOOD sadness: a lonely lantern glowing on a crystal terrace in gentle moonlit rain, mist, cool blue and silver, a quiet tender mood.",
 'bg-love': "MOOD love: rose-gold aurora curtains rippling across a starry sky, floating rose petals and tiny heart-shaped motes of light (subtle), warm rose-gold and soft pink.",
 'bg-love-b': "MOOD love: rose-gold sky lanterns rising in their hundreds above crystal towers at dusk, warm glow, petals in the air.",
 'bg-surprise': "MOOD surprise: a lightning rune storm — violet and white lightning cracking the sky, glowing ancient runes flashing inside the bolts, dramatic swirling clouds.",
 'bg-surprise-b': "MOOD surprise: a shattering burst of crystal shards exploding outward from a blinding point of light in the sky, rune fragments flying, impact rays.",
 'bg-magic': "MOOD magic: a gigantic magic circle of stars and runes spinning in the night sky, swirling galaxies of light around it, deep blue and cyan with gold glyphs.",
 'bg-magic-b': "MOOD magic: streams of falling stars pouring down like a waterfall of light from a swirling nebula, deep violet, cyan and gold.",
 'bg-laugh': "MOOD laughter: a radiant confetti of light — prismatic sparkles, ribbons of rainbow light and twinkling stars bursting joyfully across a bright twilight sky.",
 'bg-laugh-b': "MOOD laughter: hundreds of glowing bubbles of light rising and popping into sparkles, pastel rainbow shimmer, playful and bright.",
}
items = [{'id': k, 'model': 'openai:gpt-image@2.5-sunburst', 'w': 1024, 'h': 1536, 'size': [1024, 1536],
          'refs': ['design/style-ac/refs/style-ref-1.jpg', 'design/style-ac/refs/style-ref-2.jpg'],
          'prompt': "The two reference pictures are ONLY for the painting style (brushwork, texture, colour handling) — never copy their scenery. " + BASE + v, 'always': False} for k, v in M.items()]
q = {'note': '依頼主 2026-12-12：チャットの気分の背景（お祝い・かなしい・好き・びっくり・魔法・笑い）を AC の画風で。人なし。',
     'dir': '../../../design/style-ac/chatstyle/mood', 'png': False, 'always': '', 'quality': 'medium',
     'maxYen': 90, 'expectYen': 6, 'redo': [], 'ledger': 'design/style-ac/costs.md', 'items': items}
json.dump(q, open(f'{root}/design/style-ac-chatmood-queue.json', 'w'), ensure_ascii=False, indent=1)
print(len(items))
