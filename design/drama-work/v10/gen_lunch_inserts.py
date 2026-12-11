# Lunch inserts redo (mayonnaise / soy sauce): cinematic, two clearly different camera angles, and the sauce
# must come OUT OF the barrel bores of the gatling. Queues 16:9 items for the MV art workflow.
import json
Q = 'design/mv-art-queue.json'; q = json.load(open(Q))
STYLE = ("Semi-realistic illustrated K-drama look, exactly halfway between a polished Korean webtoon (manhwa) illustration and a premium painterly animated feature film: "
         "fine clean line art kept subtle and thin, smooth soft gradient shading blended with light visible hand-painted brush texture, cinematic rim lighting and depth, "
         "soft teal-and-warm colour grade. Clearly a hand-made illustration / animation, never a photograph. Wide horizontal 16:9 cinematic frame, finished high-end anime "
         "feature-film key visual quality, shallow depth of field, anamorphic feel. No text, no letters, no numbers, no logos, no watermark, no border.")
GUN = ("the gatling gauntlet from the first reference: a thick gunmetal forearm cannon with SIX hollow barrels arranged in a ring around a centre barrel, each barrel an open "
       "round tube with a dark hollow bore at its muzzle end. It is worn on the right forearm of a woman in a navy school blazer with a pink blouse cuff (only her sleeve is seen, no face, no hands).")
FLOW = (" The sauce comes OUT OF THE HOLLOW BORE of ONE barrel, emerging from inside that tube's muzzle opening exactly like toothpaste from a tube, a continuous stream connected "
        "to the barrel's opening. Nothing comes from the side, top or outside of the gun. No bottles, no nozzle, no dispenser, no packets, no spoon anywhere.")
BENTO = "an open lunch box on a school desk (white rice, rolled egg, broccoli, carrot, bean sprouts), like the second reference"
NO = " No people visible except the sleeve, no faces, no extra hands. No logos, no brand names, no letters on anything."
ITEMS = {
    'p1-04-mayo-c1': ("LOW-ANGLE MACRO SHOT at desk level, camera almost touching the desk surface beside the rice, looking UP at " + GUN + " The ring of muzzles looms huge and "
                      "foreshortened over the lunch box, filling the top of the frame like a giant machine, dramatic backlight from the classroom window making a rim of light on "
                      "the metal. From the bore of the lowest barrel a thick glossy rope of creamy white MAYONNAISE slowly squeezes out and coils down onto the rice in the "
                      "foreground. Deadpan, absurd, epic, heroic scale. Blurred classroom and classmates behind. Midday light." + FLOW),
    'p1-04-mayo-c2': ("DUTCH-ANGLE CLOSE SHOT looking STRAIGHT INTO the muzzle face of " + GUN + " tilted 20 degrees, the six bores staring at camera like eyes, very close, with "
                      "the lunch box below at the bottom of the frame. From the bore of one barrel a glossy coil of creamy white MAYONNAISE pushes out toward the rice. Tense "
                      "showdown mood like a western standoff, sharp window light glinting on the metal. Midday classroom blurred behind." + FLOW),
    'p1-04-soy-c1': ("TOP-DOWN OVERHEAD SHOT from directly above the desk, a bird's-eye view: " + BENTO + " already topped with a coil of white mayonnaise, and " + GUN +
                     " entering the frame diagonally from the upper left, its barrel ring SPINNING with motion blur and curved speed streaks. From the bores of the barrels "
                     "BLASTS a powerful jet of dark brown SOY SAUCE straight down onto the rice, exploding into a crown splash with droplets frozen in mid-air, sauce "
                     "spattering across the desk. Explosive, dynamic, action-movie energy. Midday light." + FLOW.replace('ONE barrel', 'the barrels')),
    'p1-04-soy-c2': ("EXTREME SLOW-MOTION SIDE SHOT at desk level, camera at the height of the lunch box, " + GUN + " in the upper left, barrels spinning with motion blur, a "
                     "high-pressure jet of dark brown SOY SAUCE shooting OUT OF THE BORES of the barrels in a straight line and smashing into the rice and mayonnaise, a huge "
                     "frozen splash crown and flying droplets backlit by the window like jewels. Classmates blurred in the background flinching. Action-movie bullet-time." + FLOW.replace('ONE barrel', 'the barrels')),
}
ids = []
for k, p in ITEMS.items():
    it = {"id": f"mikiemv/h/{k}", "model": "bytedance:seedream@5.0-flash", "w": 2560, "h": 1440, "size": [1920, 1080], "always": False,
          "refs": ["design/mv-art/out/mikiemv/d/ch-mikie-gear.jpg", "design/mv-art/out/mikiemv/d/pr-bento.jpg", "design/mv-art/out/mikiemv/d/bg-class-lunch.jpg"],
          "prompt": f"{STYLE} {p}{NO}"}
    q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
