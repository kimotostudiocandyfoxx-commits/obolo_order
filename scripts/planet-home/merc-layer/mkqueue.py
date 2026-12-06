import json, sys
base = ["01-red", "02-orange", "03-yellow", "04-green", "05-sky", "06-blue", "07-purple", "08-pink", "09-white", "10-black", "11-red", "12-orange"]
P = ("Redraw THIS exact mini DJ boat (the reference picture): the very same design, hull shape, ornaments, lanterns, lights, colours, gold trims "
     "and the same polished semi-realistic anime illustration style and detail - but seen from a clear THREE-QUARTER view: the whole boat rotated "
     "about 35 degrees so its BOW points to the LOWER-LEFT; we clearly see the front of the boat AND a good part of its long right side hull with "
     "strong perspective, camera slightly from above. The DJ booth (a box with two turntables on top) stands in the MIDDLE of the deck, rotated with "
     "the boat, its top surface with the turntables visible, its front panel facing the lower-left. Directly BEHIND the booth there is open empty "
     "deck space where a DJ would stand - leave that space EMPTY, nothing tall right behind the booth's centre. Nobody on the boat: no people, no "
     "characters, no animals. The WHOLE boat centred with a clear margin on every side, about 80% of the picture width. Alone on a plain flat "
     "light-grey background (#C8C8C8): NO water, NO sea, NO sky, NO reflection, NO shadow. No text, no letters, no logos.")
items = []
for b in base:
    items.append({"id": f"lay-{b}", "model": "openai:gpt-image@2.5-sunburst", "prompt": P, "w": 1024, "h": 1024, "size": [1024, 1024],
                  "refs": [f"design/cast/merc-gpt/mini2-{b}.jpg"], "quality": "medium", "always": False, "cut": True})
q = {"note": "依頼主 2026-12-06：水星ホームのミニ船「重ねる案」のきちんとした試し。12デザインのななめ向き・ブース空っぽの船（GPT-2.5 Sunburst）。",
     "dir": "../../../design/cast/merc-layer", "png": False, "always": "", "quality": "medium", "redo": [],
     "ledger": "design/cast/merc-layer/costs.md", "items": items}
json.dump(q, open(sys.argv[1], 'w'), ensure_ascii=False, indent=1)
