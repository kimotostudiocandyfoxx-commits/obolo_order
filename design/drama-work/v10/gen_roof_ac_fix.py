# Rooftop AC pilot, polish round: edit the chosen frames (keep everything, fix one thing each).
import json, sys
Q = '/home/user/obolo_order/design/mv-art-queue.json'
O = 'design/mv-art/out/mikiemv/'; L = O + 'look/'; R = O + 'ac/raw/p1-05-'
SR = [L + 'ac1-entrance.jpg']; CM = L + 'cs-mikie.jpg'; CSo = L + 'cs-souta.jpg'
KEEP = ("Edit the FIRST reference image. Keep EVERYTHING identical - the same painterly oil/gouache rendering and brush strokes, composition, camera angle, "
        "faces, expressions, hair, costumes, lighting, colours and background - and change ONLY this: ")
END = " No text, no letters, no numbers, no logos, no watermark."
HOOK = ("the chrome hook must be a single clean J-shaped hook: a straight chrome shaft coming out of the gunmetal cuff, then ONE smooth curve ending in a point, "
        "like a classic pirate hook (no S-curve, no double bend, no spiral)")
FIX = {
 '13b-eyes-k': ("At the bottom right, " + HOOK + ". The gatling gauntlet on the other side stays as it is. Her face and eyes must stay exactly the same.", [R + '13b-eyes-k.jpg', CM]),
 '13-glasses-crop-g': (HOOK + "; the round black sunglasses hang from the tip of the J-hook by one temple arm while the boy's fingers lift them off.", [R + '13-glasses-crop-g.jpg', CM]),
 'r02c-lens': ("the metal forearm on the right is ONLY a plain gunmetal cuff with the chrome J-hook: remove the glass bottles / ammunition tubes attached to it "
               "(those belong to her gatling on the OTHER arm, which is not in this frame).", [R + 'r02c-lens.jpg', CM]),
 '14-city-fog': ("the two round lenses must be DARK TINTED SUNGLASS LENSES: everything seen through the lenses is darkened and tinted smoky grey-green, while the area "
                 "outside the lenses (around the rims) is out-of-focus and nearly black; the black mist river stays clearly visible and even more menacing.", [R + '14-city-fog.jpg']),
 '03-souta-up': ("the boy is now STANDING at the rooftop chain-link fence instead of sitting (upper body framing, same face, same hand lowering the round black "
                 "sunglasses, same look toward the woman at frame left); behind him the fence and the town far below, no concrete step under him.", [R + '03-souta-up.jpg', CSo]),
}
only = sys.argv[1:] or list(FIX)
q = json.load(open(Q)); ids = []
for k in only:
    p, refs = FIX[k]
    it = {"id": f"mikiemv/ac/raw/p1-05-{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
          "refs": refs + SR, "prompt": KEEP + p + END}
    q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
