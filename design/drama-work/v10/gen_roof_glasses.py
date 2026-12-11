# Rooftop redo (M-R505): MIKIE's bare eyes are shown ONCE (glasses off -> "未来は、来るものじゃない。作るもの").
# Every later rooftop cut hides her eyes (back / over-the-shoulder / backlit silhouette) and she takes the glasses
# back and puts them on before the envelope. Production-quality angles. Refs are drawn frames only (no photos).
import json
Q = 'design/mv-art-queue.json'; q = json.load(open(Q))
H = 'design/mv-art/out/mikiemv/h/'; D = 'design/mv-art/out/mikiemv/d/'
STYLE = ("Semi-realistic illustrated K-drama look, exactly halfway between a polished Korean webtoon (manhwa) illustration and a premium painterly animated feature film: "
         "realistic proportions and refined faces, fine clean line art kept subtle and thin, smooth soft gradient shading blended with light visible hand-painted brush texture "
         "on skin, hair, clothes and backgrounds, glossy hair highlights, cinematic rim lighting and depth, soft teal-and-warm colour grade. Clearly a hand-made illustration / "
         "animation, never a photograph. Match the look, colours and the sunny noon school rooftop of the reference frames (green chain-link fence, concrete ledge, small grey "
         "stair hut, blue sky with big white clouds, the town beyond). Wide horizontal 16:9 cinematic frame, finished high-end anime feature-film key visual quality, "
         "anatomically correct. No text, no letters, no numbers, no logos, no watermark, no border.")
MI = ("MIKIE (the elegant woman of about fifty from the reference frames: shoulder-length wavy black hair, open navy school blazer over a pink blouse, sparkling necklace, "
      "floral knee-length skirt; her RIGHT forearm is a thick gunmetal multi-barrel GATLING gauntlet and her LEFT hand is a chrome J-hook on a gunmetal cuff; she has NO human "
      "hands; her right lower leg is a silver spiral drill, her left leg a navy sock and white sneaker; shoulders relaxed and naturally lowered, long elegant neck)")
SO = "SOUTA (the boy from the reference: messy black hair, navy blazer, white shirt, loose red tie)"
NOEYE = " MIKIE's EYES MUST NOT BE VISIBLE in this frame."
R = lambda *n: [(H if not x.startswith('ch-') else D) + x + '.jpg' for x in n]
ITEMS = {
    'p1-05-r01b-ots-rev': ("OVER-THE-SHOULDER SHOT from BEHIND " + MI + ": the back of her wavy black hair and her left shoulder with the chrome hook fill the soft-focus left "
                           "foreground. In sharp focus beyond her, " + SO + " sits on the concrete ledge facing camera, one eyebrow raised, a small half-amused, deadpan smile, "
                           "like 'yeah, I can see that'. Sunlight from the side, sky and clouds behind him." + NOEYE,
                           R('p1-05-r11-souta-smile', 'p1-05-r01-ots', 'ch-mikie-gear', 'ch-souta')),
    'p1-05-r02b-silhouette': ("EXTREME CLOSE-UP SIDE PROFILE of " + MI + " from a low angle, the noon sun DIRECTLY BEHIND her head: strong backlight, a big anamorphic lens "
                              "flare and god rays; her face falls into deep warm shadow, only a thin bright rim light traces her hair, forehead, nose, lips and chin. Wind lifts "
                              "strands of hair across her eye. Her lips are slightly parted, speaking a secret. Mysterious, cool, cinematic." + NOEYE,
                              R('p1-05-r06-profile', 'p1-05-13b-eyes-k', 'ch-mikie-gear')),
    'p1-05-r04b-ots-mist': ("HIGH-ANGLE OVER-THE-SHOULDER SHOT from behind " + MI + " standing at the green chain-link fence, her gatling forearm resting on the top rail, her "
                            "wavy hair blowing; she looks down over the whole town, where a thick river of black smoky mist with blue electric glints flows between the houses "
                            "and over every rooftop (exactly like the mist in the reference). Vast, ominous, epic scale; the sky still bright above." + NOEYE,
                            R('p1-05-14-city-fog', 'p1-05-r05-backwide', 'ch-mikie-gear')),
    'p1-05-r07b-two': ("MEDIUM TWO-SHOT from a three-quarter BACK angle behind " + MI + ": the back of her head, her cheek line and her shoulder large in the left foreground, she "
                       "has turned toward the boy. On the right, " + SO + " sits on the ledge holding a pair of ROUND BLACK SUNGLASSES lowered in one hand, looking up at her, "
                       "moved, eyes glistening, lips pressed together. Warm backlight, clouds glowing." + NOEYE,
                       R('p1-05-03-souta-up', 'p1-05-r05-backwide', 'ch-souta', 'ch-mikie-gear')),
    'p1-05-r06b-glasses-back': ("CLOSE INSERT SHOT in front of the sky and the fence: the boy's normal hand holds out a pair of ROUND BLACK SUNGLASSES by one arm; MIKIE's chrome "
                                "J-hook (on a gunmetal cuff, navy blazer sleeve with pink cuff) gently hooks the bridge of the sunglasses and lifts them away. The sky and the "
                                "town reflect in the dark lenses. Soft bokeh, sun glint on the chrome. No faces.",
                                R('p1-05-13-glasses-crop-g', 'ch-mikie-gear', 'ch-souta')),
    'p1-05-r06c-glasses-on': ("LOW-ANGLE MEDIUM CLOSE-UP, a heroic mirror of the reference frame where she lifts her sunglasses: " + MI + " slides ROUND BLACK SUNGLASSES back on "
                              "with her chrome hook; the dark lenses ALREADY fully cover both eyes, the blue sky and the town reflected in them. Wind in her hair, calm resolute "
                              "faint smile, the sun flaring behind her shoulder, big white clouds. Cool and dignified, like an agent going back to work." + NOEYE,
                              R('p1-05-13c-glasses-off', 'p1-05-13b-eyes-k', 'ch-mikie-gear')),
}
EDITS = {
    'p1-05-16-envelope-g': ("Edit the FIRST reference image. Keep EVERYTHING exactly the same (composition, the boy, the envelope, the hook, the light) EXCEPT: the woman now wears "
                            "ROUND BLACK SUNGLASSES that fully cover her eyes, like the second reference. Her eyes are not visible.",
                            R('p1-05-16-envelope', 'p1-05-r04-pov') [:1] + R('p1-05-13-glasses-crop-g')),
    'p1-05-18-souta-envelope-b': ("Edit the FIRST reference image. Keep EVERYTHING exactly the same EXCEPT: remove the sunglasses from the boy's hand; he holds only the silver "
                                  "envelope, with both hands, looking down at it.", R('p1-05-18-souta-envelope')),
}
ids = []
def put(i, prompt, refs):
    it = {"id": f"mikiemv/h/{i}", "model": "bytedance:seedream@5.0-flash", "w": 2560, "h": 1440, "size": [1920, 1080], "always": False, "refs": refs[:6], "prompt": f"{STYLE} {prompt}"}
    q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
REDO = {
    'p1-05-r01b-ots-rev': ("OVER-THE-SHOULDER SHOT from BEHIND a woman: only the back of her shoulder-length wavy black hair and her navy blazer shoulder, out of focus, fill the "
                           "left third of the frame (no arms of hers visible). In sharp focus beyond her, " + SO + " sits on the concrete ledge facing camera, one eyebrow raised, "
                           "a small half-amused deadpan smile. SOUTA is a completely ordinary schoolboy: two normal human arms and hands resting on his knees, navy school "
                           "trousers, black school shoes; NO metal, NO gatling, NO hook, NO drill, NO skirt on him. Sunlight from the side, sky and clouds behind him.",
                           R('p1-05-r11-souta-smile', 'ch-souta')),
    'p1-05-r02b-silhouette': ("EXTREME CLOSE-UP SIDE PROFILE, framed tightly from the shoulders up (no arms, no legs, no hands in frame), of " + MI.split(';')[0] + "): "
                              "low angle, the noon sun DIRECTLY BEHIND her head: strong backlight, a big anamorphic lens flare and god rays; her face falls into deep warm "
                              "shadow, only a thin bright rim light traces her hair, forehead, nose, lips and chin; thick strands of wind-blown hair fall across her eye so "
                              "the eye is completely hidden. Lips slightly parted, speaking a secret. Mysterious, cool, cinematic." + NOEYE,
                              R('p1-05-r02b-silhouette', 'p1-05-r06-profile')),
    'p1-05-r04b-ots-mist': ("VIEW FROM DIRECTLY BEHIND HER BACK, camera behind and slightly above her, framed from the waist up. She faces AWAY from the camera, toward the town: we see "
                            "only the BACK of her head (wavy black hair), the BACK of her navy blazer and her shoulders; her face is NOT visible at all. Like the two figures seen "
                            "from behind in the reference. " + MI.split(';')[0] + ") stands at the green chain-link fence with her back to camera. "
                            "Her RIGHT forearm, on the RIGHT side of the frame, is the thick gunmetal gatling gauntlet resting on the top rail of the fence. Her LEFT arm, on "
                            "the LEFT side of the frame, hangs relaxed at her side and ends in a single chrome J-hook. Exactly one gatling and one hook. Her wavy hair blows in "
                            "the wind. Below, a thick river of black smoky mist with blue electric glints flows over the whole town (exactly like the mist in the reference). "
                            "Vast, ominous, epic scale; the sky still bright above." + NOEYE,
                            R('p1-05-r05-backwide', 'p1-05-14-city-fog')),
}
if __import__('os').environ.get('REDO'):
    ITEMS = {k: v for k, v in REDO.items() if k in __import__('os').environ['REDO'].split(',')} or REDO; EDITS = {}
for k, (p, r) in ITEMS.items():
    put(k, p, r); put(k + '-v2', p + " Alternative take: slightly different lens and framing.", r)
for k, (p, r) in EDITS.items(): put(k, p, r)
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), ids)
