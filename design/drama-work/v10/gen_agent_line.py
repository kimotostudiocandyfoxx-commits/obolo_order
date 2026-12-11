# "……私、エージェントなの" (rooftop, MIKIE has just taken her sunglasses off; her eyes must stay hidden).
# The backlit profile read as scary: six alternative patterns on GPT image, warm / cool / mysterious, never scary.
import json
Q = 'design/mv-art-queue.json'; q = json.load(open(Q)); H = 'design/mv-art/out/mikiemv/h/'; D = 'design/mv-art/out/mikiemv/d/'
STYLE = ("Semi-realistic illustrated K-drama look, halfway between a polished Korean webtoon (manhwa) illustration and a premium painterly animated feature film: realistic "
         "proportions, fine thin clean line art, smooth gradient shading with light hand-painted brush texture, cinematic lighting, soft teal-and-warm grade. Clearly an "
         "illustration, never a photograph. Match the look of the reference frames: sunny school rooftop at noon, green chain-link fence, blue sky with big white clouds, the "
         "town beyond. Wide cinematic frame, feature-film key visual quality. The mood is WARM, COOL and quietly MYSTERIOUS with a hint of playful charm, NEVER scary, never "
         "sinister, no harsh dark shadows on the face. No text, no letters, no logos, no watermark.")
MI = ("MIKIE, the elegant woman of about fifty from the references (shoulder-length wavy black hair, open navy school blazer over a pink blouse, sparkling necklace; her RIGHT "
      "forearm is a thick gunmetal multi-barrel GATLING gauntlet and her LEFT hand is a chrome J-hook on a gunmetal cuff; NO human hands; shoulders relaxed and lowered)")
NOEYE = " Her EYES are NOT visible in this frame."
P = {
    'a-lips': ("EXTREME CLOSE-UP of the lower half of " + MI + "'s face, framed from just below the nose to the collarbone: a small, knowing, confident smile on her lips as "
               "she tells a secret; the sparkling necklace catching the sun; her chrome hook raised beside her chin, holding her ROUND BLACK SUNGLASSES by one arm. Soft warm "
               "sunlight, bright sky behind." + NOEYE),
    'b-lens': ("CLOSE SHOT of ROUND BLACK SUNGLASSES dangling from " + MI + "'s chrome hook in the foreground, sharp; in the dark mirror lenses we see a tiny reflection of "
               "the blue sky, clouds and the boy sitting on the ledge. Behind, softly out of focus, her face with a gentle smile (eyes lost in the soft blur and the sun glare)." + NOEYE),
    'c-hero': ("WIDE LOW-ANGLE SHOT: " + MI + " stands on the concrete ledge by the fence, seen slightly from behind in three-quarter back view, the noon sun high beside her "
               "making a bright warm halo around her wavy hair and the edges of the blazer, the gatling gauntlet and the silver drill leg (right lower leg; left leg navy sock "
               "and white sneaker) glinting. Her face turned away toward the town, only the line of her cheek and a faint smile. Iconic, heroic superhero reveal, wind in "
               "her hair and blazer, big clouds." + NOEYE),
    'd-lostprofile': ("MEDIUM CLOSE-UP from slightly BEHIND her shoulder (a lost profile): " + MI + " sitting on the ledge, her face turned toward the sky so we see only her "
                      "cheek, the tip of her nose and the corner of a calm, proud smile, golden sunlight on her cheek and hair, a gentle breeze. She speaks softly, as if "
                      "telling the boy beside her a precious secret." + NOEYE),
    'e-souta-pov': ("OVER-THE-SHOULDER SHOT from behind the boy SOUTA (messy black hair, navy blazer; only the back of his head and shoulder in soft focus in the foreground): "
                    "beyond him, " + MI + " sits on the ledge, turned three-quarters away toward the town, looking far away, her wavy hair lifted by the wind, a calm "
                    "mysterious smile at the corner of her mouth; the sunglasses hang from her chrome hook at her side. Bright, warm, airy." + NOEYE),
    'f-closeup-warm': ("CLOSE-UP from a low three-quarter side angle of " + MI + ", her chin slightly raised, a soft proud smile, bathed in warm even sunlight (no harsh "
                       "shadows); a strand of wavy hair blown across her face covers her eyes, and the round sunglasses held up in her chrome hook also block the line of "
                       "sight. Charming, cool, cinematic." + NOEYE),
}
NOFACE = " NONE of her face is visible: not her eyes, not her cheek, not her profile, not her mouth."
SKIRT = " She wears a floral knee-length skirt."
P2 = {
    'g-lens-noface': ("CLOSE SHOT: ROUND BLACK SUNGLASSES dangling from " + MI + "'s chrome hook fill the foreground, sharp; in the dark mirror lenses a tiny reflection of the "
                      "blue sky, clouds and the boy SOUTA sitting on the ledge looking up. Behind, softly out of focus, only her navy blazer, pink blouse, sparkling necklace "
                      "and the ends of her wavy black hair; the frame is cut just below her chin." + NOFACE),
    'h-hero-back': ("WIDE LOW-ANGLE SHOT from directly BEHIND: " + MI + " stands on the concrete ledge by the fence with her back to camera, her head turned fully away toward the "
                    "town, the noon sun high beside her making a bright warm halo around her wavy hair and the edges of her blazer. Her RIGHT forearm gatling is on the RIGHT "
                    "side of the frame, her LEFT chrome hook on the LEFT side; right lower leg a silver spiral drill, left leg navy sock and white sneaker. Wind in her hair "
                    "and blazer, big clouds. Iconic, heroic." + SKIRT + NOFACE),
    'i-sit-back': ("MEDIUM SHOT from directly BEHIND: " + MI + " sits on the ledge with her back to camera, looking up at the big white clouds, the back of her wavy hair "
                   "lifting in the breeze, golden sunlight rimming her hair and shoulders; seen from behind, her RIGHT forearm gatling rests on the ledge on the RIGHT side of "
                   "the frame, her LEFT chrome hook on the LEFT side, the round sunglasses hanging from the hook. Calm, warm, a little proud." + SKIRT + NOFACE),
    'j-shadow': ("CINEMATIC SHOT of the sunlit concrete rooftop floor: the long crisp SHADOW of " + MI + " stretches across the concrete toward the boy's sneakers, the shadow "
                 "showing her wavy hair, the gatling arm and the hook with the dangling sunglasses, like a secret agent's silhouette. Only her drill leg and white sneaker are "
                 "visible at the edge of frame. Bright, playful, cool, mysterious." + NOFACE),
}
P = P2 if __import__('os').environ.get('ROUND2') else P
ids = []
for k, p in P.items():
    it = {"id": f"mikiemv/hx/p1-05-r02c-{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
          "refs": [H + 'p1-05-13b-eyes-k.jpg', H + 'p1-05-13c-glasses-off.jpg', D + 'ch-mikie-gear.jpg', H + 'p1-05-r01b-ots-rev.jpg'], "prompt": f"{STYLE} {p}"}
    q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
