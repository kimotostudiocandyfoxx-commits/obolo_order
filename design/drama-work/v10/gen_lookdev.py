# Look development (M-R506): the same two key shots drawn in four candidate looks on GPT image, to pick ONE look for the
# whole film before any cut is redone. Output: mikiemv/look/<style>-<shot>.jpg (3:2).
import json
Q = 'design/mv-art-queue.json'; q = json.load(open(Q)); H = 'design/mv-art/out/mikiemv/h/'; D = 'design/mv-art/out/mikiemv/d/'
STYLES = {
    's1-kdrama': ("Premium semi-realistic Korean webtoon (manhwa) look raised to feature-film quality: realistic proportions and refined faces, thin clean line art, soft "
                  "gradient shading with subtle painted texture, glossy hair, soft teal-and-warm colour grade, gentle bloom."),
    's2-anime-film': ("Top-tier Japanese theatrical anime feature film look: crisp confident line art, refined cel shading with two-tone shadows and soft gradients on skin, "
                      "richly hand-painted photographic-detail backgrounds, dramatic natural light with lens flare, atmospheric depth, saturated summer colours, every frame a key visual."),
    's3-painterly': ("Painterly stylized-realism animated feature look (like a high-end 2D/3D hybrid film): bold shapes, visible hand-painted brush strokes and texture over "
                     "volumetric lighting, slightly stylized faces with strong character design, rich cinematic colour grading, dramatic rim light and depth of field."),
    's4-cinematic-real': ("Cinematic realistic anime look: anime-proportioned but grounded faces, subtle line art, filmic lighting as if shot with an anamorphic cine lens "
                          "(shallow depth of field, gentle film grain, halation on highlights), restrained natural colour grade, quiet and emotional."),
}
COMMON = (" Clearly an illustrated / animated film frame, never a photograph. Wide cinematic frame. No text, no letters, no numbers, no logos, no watermark, no border. "
          "Anatomically correct, heads fully inside the frame with headroom.")
MI = ("MIKIE, the elegant woman of about fifty from the references, drawn flattering like an elegant actress, never saggy or masculine: shoulder-length wavy black hair, open "
      "navy school blazer over a pink blouse, sparkling necklace, floral knee-length skirt; her RIGHT forearm is a thick gunmetal multi-barrel GATLING gauntlet and her LEFT "
      "forearm ends in a chrome J-hook on a gunmetal cuff (NO human hands); her RIGHT lower leg is a big silver spiral DRILL, her LEFT leg a navy sock and white sneaker; "
      "shoulders relaxed and naturally lowered, long elegant neck")
SHOTS = {
    'entrance': ("DYNAMIC LOW-ANGLE SHOT from the back row of a Japanese high-school classroom in morning light: in the soft-focus foreground the backs of students' heads; "
                 "at the open sliding door at the front, " + MI + ", wearing ROUND BLACK SUNGLASSES, steps in, the drill leg striking the floor with a small burst of dust, "
                 "sunlight from the windows slicing across her. Deadpan, cool, unforgettable entrance.",
                 [H + 's1-d21-doorway.jpg', H + 's1-d23-walk.jpg', D + 'ch-mikie-gear.jpg', D + 'ch-mikie-face.jpg']),
    'reveal': ("MEDIUM CLOSE-UP on a sunny school rooftop at noon (green chain-link fence, big white clouds, the town beyond): " + MI + " has just lifted her ROUND BLACK "
               "SUNGLASSES up with her chrome hook; for the first time her eyes are visible: kind, deep, calm, a quiet confident smile. Wind in her hair. Beside her at the "
               "edge of frame, SOUTA (messy black hair, navy blazer, red tie, an ordinary 16-year-old boy with natural eyes) looks at her, stunned.",
               [H + 'p1-05-13b-eyes-k.jpg', H + 'p1-05-13c-glasses-off.jpg', D + 'ch-mikie-gear.jpg', D + 'ch-souta.jpg']),
}
L = 'design/mv-art/out/mikiemv/look/'
ROUND2 = {  # (style, ref override per shot)
    'a-cinema': ("Look 3 (warm painterly anime film) pushed to blockbuster cinematography: EXTREME lighting and camera — very wide-angle lens close to the subject, strong "
                 "perspective, a dramatic low angle, intense golden backlight with volumetric light shafts and dust in the air, deep shadows with warm bounce light, heavy "
                 "atmospheric depth and lens flare, foreground objects framing the shot, the composition of a movie poster.",
                 {'entrance': [L + 's3-painterly-entrance.jpg', D + 'ch-mikie-gear.jpg'], 'reveal': [L + 's3-painterly-reveal.jpg', D + 'ch-mikie-gear.jpg', D + 'ch-souta.jpg']}),
    'b-gekijo': ("Japanese theatrical anime feature film look pushed all the way: crisp precise line art, clean cel shading with HARD-EDGED two-tone shadows, vivid deep "
                 "summer sky gradients, enormous towering cumulonimbus clouds, intensely detailed hand-painted backgrounds with sparkling light on every surface, crisp "
                 "contrast, iconic anime key-visual framing. Do NOT copy the rendering of the reference images; use them only for character design.",
                 {'entrance': [D + 'ch-mikie-gear.jpg', D + 'ch-mikie-face.jpg'], 'reveal': [D + 'ch-mikie-gear.jpg', D + 'ch-mikie-face.jpg', D + 'ch-souta.jpg']}),
    'c-painting': ("Painterly animated feature film look pushed all the way: like a moving oil/gouache painting, clearly visible thick brush strokes and canvas texture on "
                   "faces, clothes and backgrounds, simplified bold shapes, minimal or no line art, rich painterly colour with warm-cool contrast, soft edges, dramatic "
                   "painted light. Do NOT copy the rendering of the reference images; use them only for character design.",
                   {'entrance': [D + 'ch-mikie-gear.jpg', D + 'ch-mikie-face.jpg'], 'reveal': [D + 'ch-mikie-gear.jpg', D + 'ch-mikie-face.jpg', D + 'ch-souta.jpg']}),
}
AC = ("Painterly animated feature film look (like a moving oil/gouache painting: clearly visible brush strokes and canvas texture, simplified bold shapes, minimal line "
      "art, rich warm-cool painterly colour) COMBINED WITH blockbuster cinematography: wide-angle lens with strong perspective, dramatic camera angle, intense golden "
      "backlight with volumetric light shafts and floating dust, deep shadows with warm bounce light, atmospheric depth, painted lens flare, foreground elements framing "
      "the shot, the composition of a movie poster. Camera never lower than her knees and never looks up her skirt; tasteful, dignified framing.")
if __import__('os').environ.get('ROUND3'):
    ROUND2 = {v: (AC + ('' if v == 'ac1' else ' Alternative take: a different bold camera angle and lens.'),
                  {'entrance': [L + 'c-painting-entrance.jpg', L + 'a-cinema-entrance.jpg', D + 'ch-mikie-gear.jpg'],
                   'reveal': [L + 'c-painting-reveal.jpg', D + 'ch-mikie-gear.jpg', D + 'ch-souta.jpg']}) for v in ('ac1', 'ac2')}
if __import__('os').environ.get('ROUND2') or __import__('os').environ.get('ROUND3'):
    STYLES = {k: v[0] for k, v in ROUND2.items()}
    SHOTS = {sk: {k: (p, ROUND2[sk][1][k]) for k, (p, r) in SHOTS.items()} for sk in ROUND2}
else:
    SHOTS = {sk: SHOTS for sk in STYLES}
ids = []
for sk, st in STYLES.items():
    for k, (p, refs) in SHOTS[sk].items():
        it = {"id": f"mikiemv/look/{sk}-{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
              "refs": refs, "prompt": f"{st}{COMMON} {p}"}
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
