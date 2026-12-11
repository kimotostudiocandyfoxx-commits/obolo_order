# Redo the last rooftop cut (Souta looking at the envelope) on GPT image: his own face, not shoujo-manga eyes.
import json
Q = 'design/mv-art-queue.json'; q = json.load(open(Q)); H = 'design/mv-art/out/mikiemv/h/'
P = ("Semi-realistic illustrated K-drama look, halfway between a polished Korean webtoon (manhwa) illustration and a premium painterly animated feature film: realistic "
     "proportions, fine thin clean line art, smooth gradient shading with light hand-painted brush texture, cinematic rim lighting, soft teal-and-warm grade. Clearly an "
     "illustration, never a photograph. Match the look of the reference frames exactly. "
     "MEDIUM CLOSE SHOT on the sunny school rooftop at noon (green chain-link fence, concrete ledge, the town and big white clouds behind, slightly low sun from the side): "
     "SOUTA, the 16-year-old boy from the references (messy black hair falling over his forehead, NAVY school blazer, white shirt, loose red tie), sits alone on the ledge "
     "holding a silver envelope with a dark red wax seal in both hands, looking down at it, quiet and thoughtful, lips slightly parted, a hint of hope. His face must match "
     "the boy in the references: realistic, natural-sized eyes with normal dark irises and small simple highlights, straight brows, a teenage boy's face. NOT shoujo manga: "
     "no huge sparkling eyes, no long eyelashes, no glossy multi-highlight eyes, no pretty-boy blush. Only the envelope in his hands (no sunglasses). Head fully inside the "
     "frame with headroom. No text, no letters, no logos, no watermark.")
ids = []
for v in ('a', 'b'):
    it = {"id": f"mikiemv/hx/p1-05-18-souta-envelope-gpt-{v}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
          "refs": [H + 'p1-05-r08-souta-cu.jpg', H + 'p1-05-03-souta-up.jpg', 'design/mv-art/out/mikiemv/d/ch-souta.jpg', H + 'p1-05-18-souta-envelope-b.jpg'], "prompt": P}
    q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
