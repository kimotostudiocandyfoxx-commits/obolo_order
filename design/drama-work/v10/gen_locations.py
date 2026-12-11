# Location + prop design sheets in the AC look, so every cut of a place matches. Output: mikiemv/look/loc-<name>.jpg, prop-<name>.jpg
import json, sys
Q = '/home/user/obolo_order/design/mv-art-queue.json'; q = json.load(open(Q)); O = 'design/mv-art/out/mikiemv/'; L = O + 'look/'; D = O + 'd/'; H = O + 'h/'
LOOK = ("Painterly animated feature film look, exactly like the style reference frames: a moving oil/gouache painting with clearly visible brush strokes and canvas "
        "texture, simplified bold shapes, minimal line art, rich warm-cool painterly colour, cinematic light with volumetric shafts and atmospheric depth. ")
LOC = ("LOCATION DESIGN SHEET: four panels in a 2x2 grid with thin gaps, all showing the SAME place with consistent architecture, furniture, materials and colours: "
       "top-left a wide establishing shot, top-right the reverse angle, bottom-left a dramatic low angle, bottom-right a detail corner. No people at all. "
       "No text, no labels, no letters, no numbers, no logos, no signage writing. ")
PROP = ("PROP DESIGN SHEET on a plain warm light-grey painted background: the object shown four times - front, side, back and a close detail - evenly lit, "
        "consistent design. No hands, no people. No text, no labels, no letters, no numbers, no logos. ")
SR = [L + 'ac1-entrance.jpg', L + 'ac2-reveal.jpg']
C = {
 'loc-souta-room': (LOC, "Souta's small bedroom in a Japanese apartment: bed by the window, desk with a laptop, a cheap keyboard and headphones (he makes music secretly), posters without writing, clothes on a chair; shown at blue night with phone glow.", [D + 'bg-souta-room.jpg']),
 'loc-city': (LOC, "An ordinary Japanese commuter town on a weekday morning: busy scramble crossing, a crowded train interior, a station platform, a riverside path; people-free plates.", [D + 'bg-city-dusk.jpg', D + 'bg-river.jpg']),
 'loc-school': (LOC, "A Japanese public high school: the front gate with cherry trees, the shoe-locker entrance, a long sunlit corridor with windows, the stairwell up to the roof.", [D + 'bg-corridor.jpg']),
 'loc-classroom': (LOC, "Souta's high-school classroom: rows of wooden desks, green blackboard (blank), teacher's podium, tall windows with morning light and curtains, the back lockers; same room at lunchtime too.", [D + 'bg-class-front.jpg', D + 'bg-class-back.jpg']),
 'loc-cafe': (LOC, "A trendy small cafe after school: warm wooden counter, big window onto the street at golden hour, small round tables, plants, pendant lamps.", [D + 'bg-cafe.jpg', D + 'bg-cafe-A.jpg']),
 'loc-yui-room': (LOC, "Yui's bedroom at night: desk covered with sketchbooks and art supplies, a drawing tablet, fairy lights, bed with cushions, window with the city at night.", [D + 'bg-yui-room.jpg']),
 'loc-mikie-home': (LOC, "Mikie's secret home at night: a stylish dark room with a big window over the city, a low sofa, a workbench with gatling maintenance tools and sauce tanks, a desk with a glowing monitor.", [D + 'bg-mikie-home.jpg']),
 'loc-audition-backstage': (LOC, "A K-pop audition building: the glass entrance with queueing area, a waiting room with chairs and mirrors, a dark backstage corridor with cables and a curtain edge.", [D + 'bg-aud-entrance.jpg', D + 'bg-aud-wait.jpg']),
 'loc-audition-hall': (LOC, "A big audition hall: a long judges' table with three chairs, small lamps and score sheets facing a glossy black stage with a single spotlight, LED panels (dark), haze in the light beams; the view from the stage to the table and from the table to the stage.", [D + 'bg-aud-table.jpg', D + 'bg-aud-stage.jpg', D + 'bg-stage-front.jpg']),
 'loc-hq-gate': (LOC, "The secret headquarters' gate hall: a vast dark gothic-modern hall, a huge closed door covered with glowing golden geometric circles (no letters), polished black floor reflecting the gold light, mist at the floor.", [D + 'day1-monban-env.jpg', D + 'bg-gate.jpg']),
 'prop-envelope': (PROP, "The INVITATION: a heavy plain SILVER envelope with a red wax seal stamped with a simple star shape (no letters), slightly shimmering; also shown opened with a black card inside (blank).", [H + 'p1-05-18-souta-envelope-c.jpg']),
 'prop-sunglasses': (PROP, "MIKIE's ROUND BLACK SUNGLASSES: small perfectly round dark lenses, thin black metal frame, plus one view of them hanging by one temple arm from a chrome J-hook.", [L + 'cs-mikie.jpg']),
 'prop-gear': (PROP, "MIKIE's GEAR, shown as separate objects: the gunmetal multi-barrel GATLING gauntlet with its small sauce tanks (soy sauce, mayonnaise) clipped on top, the chrome J-HOOK on its gunmetal cuff, and the silver spiral DRILL lower leg.", [L + 'cs-mikie.jpg', D + 'ch-mikie-gear.jpg']),
 'prop-badge-mic': (PROP, "Audition props: a white contestant badge on a lanyard (blank, no number), a black handheld microphone, a judge's score sheet clipboard (blank lines only), a small desk lamp.", [D + 'ch-contestants.jpg']),
}
only = sys.argv[1:] or list(C); ids = []
for k in only:
    head, p, refs = C[k]
    it = {"id": f"mikiemv/look/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
          "refs": refs + SR, "prompt": LOOK + head + p}
    q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
