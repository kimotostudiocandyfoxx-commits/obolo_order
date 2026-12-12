import json, re, sys
root = sys.argv[1]; mode = sys.argv[2]  # test | full
palm = json.load(open(f'{root}/design/style-ac-palm-queue.json'))
outfit = {}
for it in palm['items']:
    if not it['id'].startswith('stand/'): continue
    m = re.search(r'The person, as a heroic fantasy character, (.*?) HAND RULE', it['prompt'], re.S)
    outfit[it['id'].split('/')[1]] = m.group(1).strip()
STYLE = ("Painterly animated feature film look (like a moving oil/gouache painting: thick, clearly visible painterly brush strokes and canvas texture across the whole figure, "
         "not a smooth digital render, simplified bold shapes, minimal line art, rich painterly colour). ")
ID = ("The reference picture is this exact character: keep the same face, age, gender presentation, skin tone, hair style and colour, and exactly the same outfit, colours and props "
      "so they are clearly recognisable as the same person. Change ONLY the pose, the expression and the camera framing. ")
POSE = {
 'l1': ("POSE (elegant, majestic, for everyday talk): a graceful god-like statue pose — body turned three-quarters, weight on one leg in a refined contrapposto, chin slightly raised, "
        "one hand lifted near the chest with long elegant fingers posed theatrically, the other arm extended low and open with a flowing gesture, robe and hair drifting gently as if in a soft magical wind, "
        "a calm, confident, faintly smug expression with the mouth slightly open as if speaking. Over-the-top dignified, like a divine fashion pose. "),
 'l2': ("POSE (big dramatic reaction, for excitement and laughter): an EXTREMELY exaggerated, gravity-defying, majestic manga-hero stance (far bigger than a normal pose, almost absurd in its grandeur) — the torso strongly twisted, hips cocked, one arm sweeping high overhead with fingers spread, "
        "the other hand framing the face, the back arched, one knee bent, robes, cape and hair billowing wildly upward, sparkles bursting around, a delighted, glowing expression with the mouth open in a laugh. "
        "Theatrical and absurdly grand, funny in its seriousness. "),
 'l3': ("POSE (ultimate special move, for the climax cut-in): leaning powerfully toward the camera with dramatic foreshortening, one arm thrust straight at the viewer with the open palm unleashing a blazing burst of magic in the character's main colour, "
        "the other arm pulled back, feet planted wide, the outfit and hair exploding outward in the blast wind, an intense fierce determined face shouting a spell, a radiant aura around the whole body. "
        "Epic like the special-attack art of a top-tier fantasy RPG. "),
}
CAM = "Dramatic LOW camera angle looking up, wide-angle lens, strong perspective, movie-poster heroics. Warm rim light from behind, neutral key light on the front so the outfit keeps its own colours. Full body from head to feet inside the frame with a small margin, the face clearly visible. One person only. "
BG_T = "ISOLATED character, NO background, NO scenery, NO floor, NO cast shadow: a fully transparent background; glows fade cleanly to transparency without dark fringe. "
BG_P = "ISOLATED character on a perfectly plain flat light grey background, no scenery, no floor, no shadow. "
ppl = sorted(outfit)
items = []
if mode == 'test':
    picks = [p for p in ppl if p.startswith(('p1-','p4-'))]
    models = ['sun','flash']
else:
    picks = [p for p in ppl if not p.startswith(('p1-','p4-'))]
    models = [sys.argv[3]]
for p in picks:
    for lv in ['l1','l2','l3']:
        for mdl in models:
            ref = f'design/style-ac/palm/stand/{p}.jpg'
            pr = ID + STYLE + f"The character is {outfit[p]} " + POSE[lv] + CAM
            if mdl == 'sun':
                items.append({'id': f'{p}__{lv}__sun', 'model': 'openai:gpt-image@2.5-sunburst', 'w':1024,'h':1536,'size':[1024,1536],
                              'background':'transparent','refs':[ref],'prompt': pr + BG_T, 'always': False})
            else:
                items.append({'id': f'{p}__{lv}__flash', 'model': 'bytedance:seedream@5.0-flash', 'w':1248,'h':1664,'size':[1248,1664],
                              'refs':[ref],'prompt': pr + BG_P, 'cut': True, 'always': False})
q = {'note': '依頼主 2026-12-12：チャットの神々しい決めポーズ（L1 上品／L2 大げさ／L3 必殺）。試しの8人（架空）。',
     'dir': '../../../design/style-ac/chatstyle', 'png': False, 'always': '', 'quality': 'medium',
     'maxYen': 160 if mode=='test' else 140, 'expectYen': 5, 'redo': [], 'ledger': 'design/style-ac/costs.md', 'items': items}
out = f'{root}/design/style-ac-chatstyle{"" if mode=="test" else "2"}-queue.json'
json.dump(q, open(out,'w'), ensure_ascii=False, indent=1)
print(out, len(items))
