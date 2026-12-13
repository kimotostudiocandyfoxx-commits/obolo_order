"""Secret-society set with people in it (client 2026-12-13): the 8 synthetic test people (personas/people) each put into 3
bodies of their own set (women 1,3,5,7,9,11,13,16 / men 4,8,15,17-21), 24 head swaps by the F method — a 512 head crop on
Seedream 5.0 flash, pasted back into the untouched body (compose.py). Round-3 fixes: hoodless bodies (8, 15) get no hood
words and a short neck box; every swap gets TWO references of the person (the photo + a tight face crop), with a firmer
identity line for the women. Run from the repo root: python3 design/style-ac/persona-system/concepts4/tools/build.py"""
import json, sys
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, 'design/style-ac/persona-system/concepts4/tools')
from heads import H, HOODLESS  # noqa: E402

C = 'design/style-ac/persona-system/concepts4'
PEOPLE = 'design/style-ac/personas/people'
WHO = {'p1': 'p1-teen-girl', 'p3': 'p3-woman-20s', 'p5': 'p5-woman-40s', 'p7': 'p7-woman-70s',
       'p2': 'p2-teen-boy', 'p4': 'p4-man-20s', 'p6': 'p6-man-50s', 'p8': 'p8-nb-20s'}
PLAN = {  # person -> 3 bodies of their set; every body at least once
 'p1': ['c01-f', 'c05-f', 'c11-f'], 'p3': ['c03-f', 'c07-f', 'c13-f'], 'p5': ['c09-f', 'c16-f', 'c01-f'], 'p7': ['c16-f', 'c07-f', 'c03-f'],
 'p2': ['c04-m', 'c17-m', 'c21-m'], 'p4': ['c08-m', 'c18-m', 'c20-m'], 'p6': ['c19-m', 'c15-m', 'c04-m'], 'p8': ['c17-m', 'c20-m', 'c08-m'],
}
DESC = {  # a plain description of each synthetic person, said alongside the photos (round 4b: likeness was weak for p2/p3/p5)
 'p1': 'a Japanese teenage girl, about 17, long straight black hair with blunt bangs, pale skin',
 'p2': 'a Black teenage boy, about 16, very dark brown skin, short tightly curled black hair',
 'p3': 'a Southeast Asian woman in her late 20s, warm tan skin, chin-length dark brown bob',
 'p4': 'a Japanese man in his 20s, short spiky black hair, light skin',
 'p5': 'a Latina woman in her mid 40s, olive skin with visible smile lines, shoulder-length wavy dark hair with a few grey strands',
 'p6': 'a white man in his 50s, short grey hair, a short grey beard, blue eyes, lined face',
 'p7': 'a Japanese woman in her 70s, short white hair, thin round metal glasses, gentle wrinkles',
 'p8': 'a South Asian person in their 20s, brown skin, a short dark teal undercut, androgynous look',
}
REDO = ['swap/c21-m-p2', 'swap/c09-f-p5', 'swap/c01-f-p5', 'swap/c03-f-p3', 'swap/c07-f-p3']
FACE_BOX = (232, 120, 792, 680)  # the tight face crop of a 1024 portrait (forehead to chin)

ANGLE = ("Keep EXACTLY the same head angle, tilt and turn as the first picture — do not turn the face to the front. Paint the "
         "new face in exactly the same painterly animated feature film style as the first picture: the same visible brush "
         "strokes, simplified bold shapes, minimal line art, the same light from the same direction, so head and body read as "
         "ONE painting with no seam. Same head size and position, a calm confident expression. One person only, nothing else added.")
WHO_LINE = ("The SECOND and THIRD pictures are the SAME real person (a photo and a close-up of the face): paint THAT person — "
            "their exact face shape, eyes, eyebrows, nose, mouth, age, skin tone, hair colour and hair texture, clearly "
            "recognisable as them; do not make them younger, older, slimmer or prettier, and do not keep the old face of the "
            "first picture. Keep their own glasses if they wear glasses. ")
FIRM_F = ("Likeness matters most: the old painted face in the first picture must be fully replaced by this person's face, "
          "not blended with it — keep the painting style, change the identity. ")


def prompt(body, p):
    if body in HOODLESS:
        head = ("Edit the FIRST picture: it is a crop of a finished character painting (head and shoulders), the head slightly "
                "turned. The character wears NO hood and NO hat: keep the head uncovered and keep the collar, scarf, shoulders, "
                "clothes and colours exactly as they are. Repaint ONLY the face, the hair and the neck. ")
    else:
        head = ("Edit the FIRST picture: it is a crop of a finished character painting (head and shoulders), the head in a "
                "THREE-QUARTER or slightly turned angle. Keep the outfit, the HOOD (its shape, edge, lining and shadow), the "
                "collar, shoulders, colours and the painting itself exactly as they are. Repaint ONLY the face, the hair visible "
                "inside the hood opening and the neck; the rest of the hair is tucked UNDER the hood (only the fringe and side "
                "hair show). ")
    return head + f'The person is {DESC[p]}. ' + WHO_LINE + (FIRM_F if body.endswith('-f') else '') + ANGLE


def main():
    for k, (cx, cy, rx, ry, nw, nb) in H.items():
        im = Image.open(f'{C}/bodies/{k}.jpg').convert('RGBA'); im.save(f'{C}/bodies/{k}.png')
        m = Image.new('L', im.size, 0); d = ImageDraw.Draw(m)
        d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255); d.rectangle([cx - nw, cy + ry * 0.6, cx + nw, nb], fill=255)
        m.filter(ImageFilter.GaussianBlur(4)).point(lambda v: 255 if v > 127 else 0).save(f'{C}/bodies/{k}.mask.png')
        x0, y0 = cx - 256, max(0, cy - 106)
        im.convert('RGB').crop((x0, y0, x0 + 512, y0 + 512)).save(f'{C}/crops/{k}.png')
        json.dump({'box': [x0, y0, x0 + 512, y0 + 512], 'size': list(im.size)}, open(f'{C}/crops/{k}.json', 'w'))
    for p, f in WHO.items():
        Image.open(f'{PEOPLE}/{f}.jpg').convert('RGB').crop(FACE_BOX).resize((512, 512)).save(f'{C}/refs/{p}-face.jpg', quality=92)
    items = []
    for p, bodies in PLAN.items():
        for b in bodies:
            items.append({'id': f'swap/{b}-{p}', 'model': 'bytedance:seedream@5.0-flash', 'w': 1024, 'h': 1024, 'size': [512, 512],
                          'always': False, 'refs': [f'{C}/crops/{b}.png', f'{PEOPLE}/{WHO[p]}.jpg', f'{C}/refs/{p}-face.jpg'],
                          'prompt': prompt(b, p)})
    q = {'note': '依頼主 2026-12-13：秘密結社のペルソナ16体に架空の8人を入れた見本（1人3体ずつ、24枚）。架空の人だけ。本番は変えない。',
         'dir': '../../../' + C + '/out', 'always': '', 'maxYen': 140, 'expectYen': 4, 'redo': REDO,
         'ledger': 'design/style-ac/costs.md', 'items': items}
    json.dump(q, open('design/style-ac-hood4-queue.json', 'w'), ensure_ascii=False, indent=1)
    print(len(items), 'pictures')


main()
