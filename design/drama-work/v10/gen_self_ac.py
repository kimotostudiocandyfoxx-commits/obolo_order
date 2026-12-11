# One-off: the requester's own face (encrypted photo, set=me -> /tmp/mv-me-1.jpg) in the AC look, 6 outfits. Not part of the drama.
import json
Q = 'design/mv-art-queue.json'; q = json.load(open(Q)); L = 'design/mv-art/out/mikiemv/look/'
AC = ("Painterly animated feature film look (like a moving oil/gouache painting: clearly visible brush strokes and canvas texture, simplified bold shapes, minimal line "
      "art, rich warm-cool painterly colour) combined with blockbuster cinematography: dramatic lighting, volumetric light shafts and floating dust, deep shadows with "
      "warm bounce light, atmospheric depth, the composition of a movie poster. Match the rendering of the style reference frames. Clearly an illustration, never a photograph. ")
FACE = ("The man is EXACTLY the person in the FIRST reference photo, a recognisable likeness, drawn flattering and heroic: Japanese man around thirty, very short "
        "cropped black hair, thick straight dark eyebrows, calm dark eyes, broad face, small stud earrings; confident, composed expression. ")
END = " Upper body to mid-thigh, three-quarter view, he is the clear hero of the frame. No text, no letters, no runes, no symbols, no numbers, no logos, no watermark."
LOOKS = {
 'self-1-hoodie': "He wears an OVERSIZED WINE-RED (burgundy) hoodie with a big hood up over his head, the hood casting a soft shadow on his brow, hands in the front pocket; "
                  "a Tokyo backstreet at golden hour, warm sun flaring between buildings, neon just starting to glow.",
 'self-2-wizard': "A powerful WIZARD: long deep wine-red robe with a high collar and gold embroidery patterns (no letters), a dark hooded mantle pushed back, a tall "
                  "gnarled wooden staff topped with a glowing amber crystal; standing on a windswept cliff at dusk, swirling sparks of magic light around his hand.",
 'self-3-monk': "A serene MONK / friar: simple hooded habit of rough brown wool with a rope belt and wooden prayer beads, hood lowered on his shoulders; "
                "in a quiet stone cloister, candlelight and a shaft of morning sun through a high arch, incense smoke curling.",
 'self-4-battlemage': "A BATTLE MAGE: dark leather armour with wine-red hooded cloak billowing, bracers, one hand raised with a sphere of crackling blue-white arcane "
                      "light; ruined fortress at night, embers flying, storm clouds lit from within.",
 'self-5-alchemist': "An ALCHEMIST-SCHOLAR: layered wine-red waistcoat and long dark coat, rolled sleeves, leather satchel and brass instruments, holding a glowing "
                     "glass flask; a cluttered tower library with floating open books (blank pages) and warm lamplight, dust in the light.",
 'self-6-priest': "A HIGH PRIEST / oracle: flowing white and ivory robes with gold trim and a long wine-red stole, a simple gold circlet, open palm emitting soft "
                  "golden light; a vast sunlit temple of white stone with tall columns, light shafts and drifting petals.",
}
ids = []
for k, p in LOOKS.items():
    it = {"id": f"mikiemv/look/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1024, "h": 1536, "size": [1024, 1536], "always": False,
          "refs": ['/tmp/mv-me-1.jpg', L + 'ac1-entrance.jpg', L + 'ac2-reveal.jpg'], "prompt": AC + FACE + p + END}
    q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
