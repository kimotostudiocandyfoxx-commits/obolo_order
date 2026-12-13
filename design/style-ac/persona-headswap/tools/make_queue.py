# builds design/style-ac-headswap-queue.json: A = full-body generation (as personas-v4), B = pre-made body + head repaint
import json, re, subprocess, sys
root = sys.argv[1]
pv4 = json.loads(subprocess.check_output(['git', '-C', root, 'show', 'HEAD:design/style-ac-pv4-queue.json']))
byid = {x['id']: x for x in pv4['items']}
STYLE = ['design/style-ac/levelup/ref/loc-city.jpg', 'design/style-ac/levelup/ref/loc-classroom.jpg']
PEOPLE = {'p7': ('design/style-ac/personas/people/p7-woman-70s.jpg', 'f'),
          'p8': ('design/style-ac/personas/people/p8-nb-20s.jpg', 'f'),
          'p2': ('design/style-ac/personas/people/p2-teen-boy.jpg', 'm')}
TYPES = ['mercury/navigator', 'venus/royal', 'mars/agent', 'jupiter/ranger']
A_TYPES = ['mercury/navigator', 'jupiter/ranger']  # budget: A on 2 of the 4
HS = 'design/style-ac/persona-headswap'
B_PROMPT = (
    "Edit the FIRST reference picture: it is a finished character painting. Keep EVERYTHING outside the masked area exactly as it is "
    "(outfit, pose, hands, colours, transparent background). Repaint ONLY the masked area: the head, face, hair and neck of the person in the "
    "SECOND reference picture — keep that exact person's face, age, gender presentation, skin tone, hair style, hair length, hair colour and "
    "glasses, so they are clearly recognisable as the same person; do not make them younger or older. Paint the new head in exactly the same "
    "painterly animated feature film style as the rest of the first picture: the same visible brush strokes, canvas texture, simplified bold "
    "shapes, the same warm golden key light from the same direction and the same colour handling, so the head and body read as ONE painting "
    "with no seam. Same head size, position and angle as the original head, a calm confident expression. Where the new hair is shorter than "
    "the hair in the first picture, continue the collar, shoulders and outfit naturally in the freed area, matching the outfit exactly. "
    "The OTHER reference frames are ONLY for the painting style — never copy their scenery or people. ISOLATED character, fully transparent "
    "background, no new objects, nothing in the hands. One person only.")
items = []
for p, (ref, g) in PEOPLE.items():
    for t in TYPES:
        planet, typ = t.split('/')
        key = f'{planet}/{g}-{typ}'
        body = f'{HS}/bodies/{planet}_{g}-{typ}.alpha.png'
        items.append({'id': f'B/{p}/{planet}-{typ}', 'model': 'openai:gpt-image@2.5-sunburst', 'w': 1024, 'h': 1536, 'size': [1024, 1536],
                      'background': 'transparent', 'quality': 'default', 'refs': [body, ref] + STYLE,
                      'mask': f'{HS}/bodies/{planet}_{g}-{typ}.mask.png', 'prompt': B_PROMPT})
        if t in A_TYPES:
            a = dict(byid[key]); a['id'] = f'A/{p}/{planet}-{typ}'; a['refs'] = [ref] + STYLE
            # v4 named the sample's age ('a young woman'): the test people are of any age, so the person only
            a['prompt'] = re.sub(r'The person, a young (woman|man), ', 'The person, ', a['prompt'])
            assert 'The person, the charismatic' in a['prompt'] or 'The person, ' in a['prompt'], key
            items.append(a)
q = {'note': '依頼主 2026-12-12：ペルソナの作り方くらべ（A 毎回全身／B 体は用意して首から上だけ描く）。架空の人だけ。本番は変えない。',
     'dir': '../../../design/style-ac/persona-headswap/out', 'png': False,
     'always': pv4['always'], 'maxYen': 150, 'expectYen': 9, 'redo': [], 'ledger': 'design/style-ac/costs.md', 'items': items}
json.dump(q, open(f'{root}/design/style-ac-headswap-queue.json', 'w'), ensure_ascii=False, indent=1)
print(len(items), 'items', sum(1 for x in items if x['id'].startswith('A/')), 'A')
