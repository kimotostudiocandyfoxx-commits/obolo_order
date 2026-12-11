# Composition-locked fix: edit the production still itself, keep everything, change one thing. Usage: python3 keep_fix.py name...
import json, sys
Q = '/home/user/obolo_order/design/mv-art-queue.json'
O = 'design/mv-art/out/mikiemv/'; L = O + 'look/'; R = O + 'ac/raw/'
KEEP = ("Edit the FIRST reference image. Keep EVERYTHING identical - the same painterly rendering and brush strokes, composition, camera angle, "
        "faces, expressions, hair, costumes, desks, students, lighting, colours and background - and change ONLY this: ")
END = " No text, no letters, no numbers, no logos, no watermark."
CM = L + 'cs-mikie.jpg'
FIX = {
 's8-12-mikieclose': ("her mouth is CLOSED, lips gently together, a calm knowing expression (she is not speaking in this frame). Everything else stays identical.", []),
 'p2-19-02-yui-tvoff': ("the girl's clothes: she wears the soft pastel pajamas from the second reference image (the storyboard), NOT a school uniform "
                        "(no blazer, no ribbon). Her face, hair, pose and the room stay the same.", [O + 'h/p2-19-02-yui-tvoff.jpg']),
 'p2-19-04-souta-haze': ("the boy's clothes: he wears the plain grey T-shirt and shorts from the second reference image (the storyboard), NOT a school "
                         "uniform (no blazer, no tie). His face, hair, pose and the room stay the same.", [O + 'h/p2-19-04-souta-haze.jpg']),
 'p2-19-08-gate-hand': ("the time of day: it is a dark misty NIGHT exactly like the second reference image (the storyboard) - deep blue-black night sky, "
                        "moonlight, mist; no daylight blue sky, no white clouds. Composition and figures stay the same.", [O + 'h/p2-19-08-gate-hand.jpg']),
 'p2-11-05-door': ("remove the three judges seen from behind in the foreground: the foreground becomes the empty dark stage floor, exactly like the second "
                   "reference image (the storyboard); the silhouette in the doorway and the rest stay as they are.", [O + 'h/p2-11-05-door.jpg']),
 'p1-05-r05-backwide': ("the woman seen from behind: her RIGHT forearm (on the viewer's RIGHT) becomes her big black multi-barrel GATLING gauntlet with two small sauce "
                        "tanks, and her LEFT forearm (on the viewer's LEFT) ends in a single chrome J-hook on a gunmetal cuff. No hook on the right side.", [L + 'cs-mikie.jpg']),
 'p1-04-follow': ("add the ominous swirling purple-and-blue cosmic smoke spreading across the front of the classroom above the chalkboard, glowing faintly, "
                  "like in the second reference image (the storyboard). Nothing else changes.", [O + 'h/p1-04-follow.jpg']),
 'c6-r02-two-window': ("the metal forearm on the left is ONLY a plain smooth gunmetal cuff ending in the chrome J-hook: remove the small glass bottles / "
                       "tanks attached to it (those belong to her gatling arm, which is not in this frame). The pink blouse cuff stays.", []),
 'p1-03-three': ("the dark green board on the back wall behind the three people becomes a plain BROWN CORK bulletin board in a wooden frame (empty, no papers with text). "
                 "Nothing else changes.", []),
 'p1-03-gap-g3': ("the metal forearm in the lower-right foreground (the woman's RIGHT arm, seen from behind) is NOT a hook: replace it with her big black multi-barrel "
                  "GATLING-GUN GAUNTLET seen from behind, its six barrels pointing into the room at the gap between the boy's desk and the ponytail girl's desk, "
                  "with three small glass sauce bottles (dark soy) mounted on top of it. No hook anywhere in the frame. Her hair and shoulder stay as they are.", [CM]),
}
def run(only):
    only = only or list(FIX)
    q = json.load(open(Q)); ids = []
    for k in only:
        p, refs = FIX[k]
        it = {"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
              "refs": [R + k + '.jpg'] + refs, "prompt": KEEP + p + END}
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = ids; q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
if __name__ == '__main__': run(sys.argv[1:])
