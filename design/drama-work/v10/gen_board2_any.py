# M-R511 board repaint v2 for the MISAKO part (p2-*) and the OP (op-*): repaint the approved 16:9 frame in h/, keep composition, AC touch.
# Character text + character refs are reused from the board's own queue item (illustrated model sheets only, no photos).
# Usage: python3 gen_board2_any.py p2|op [name...]   (does not run anything on import)
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
Q = '/home/user/obolo_order/design/mv-art-queue.json'
O = 'design/mv-art/out/mikiemv/'; B = '/home/user/obolo_order/' + O
REPAINT = ("REPAINT THE FIRST REFERENCE IMAGE (the approved storyboard frame) as a finished production still. Keep its composition EXACTLY: the same camera "
           "position, angle, lens and framing; the same people in the same places, the same poses, gestures, expressions and facing directions; the same layout "
           "of the set, furniture, stage, lights and props, and which side of the frame they are on. Do not move, add, remove or mirror anything. "
           "Keep every face recognisably the same person as in the first reference. Keep the storyboard's time of day and its light colours "
           "(a night scene stays a deep blue night, never golden; neon stays neon). Change only the rendering: ")
AC = ("Painterly animated feature film look (like a moving oil/gouache painting: clearly visible brush strokes and canvas texture, simplified bold shapes, minimal "
      "line art, rich warm-cool painterly colour), with blockbuster cinematic lighting: volumetric light, deep shadows with bounce light, atmospheric depth. "
      "Match the brush rendering of the LAST reference image (a style sample ONLY: never copy its scene, people or layout) exactly. Tasteful, dignified framing. ")
MIKIE = (" MIKIE (the woman in the round black sunglasses), wherever she or her arms/legs are visible: ROUND BLACK SUNGLASSES, her RIGHT forearm is a gunmetal multi-barrel GATLING gauntlet with two small sauce tanks, her LEFT "
         "forearm a single chrome J-hook on a gunmetal cuff, NO human hands; her RIGHT lower leg a silver spiral DRILL, her LEFT leg a navy sock and white sneaker. ")
END = (" Wide horizontal cinematic frame; keep all important content inside the central 85% of the height (it will be cropped to 16:9). Anatomically correct. "
       "No text, no letters, no numbers, no logos, no watermark, no border.")
STYLE = O + 'look/ac1-entrance.jpg'
def chars_of(prompt):
    m = re.search(r'Characters:(.*?)(Scene notes:|$)', prompt, re.S)
    return ('Characters (costume and face notes only): ' + m.group(1).strip() + ' ') if m and m.group(1).strip() else ''
def build(part, names):
    q = json.load(open(Q)); items = {it['id']: it for it in q['items']}; ids = []
    for n in names:
        b = O + 'h/' + n + '.jpg'; assert os.path.exists('/home/user/obolo_order/' + b), n
        src = next((items[k] for k in ('mikiemv/h/' + n, 'mikiemv/d/' + n, 'mikiemv/d/' + n[3:], 'mikiemv/d/' + n.replace('-crop', ''), 'mikiemv/d/' + n[3:].replace('-crop', '')) if k in items), None) or items.get('mikiemv/h/p2-12-03-center' if part == 'p2' else 'mikiemv/d/op9-g07-bust-qa', {})
        refs = [r for r in src.get('refs', []) if any(t in r for t in ('/ch-', '/cs-', 'plate/', 'look/')) and os.path.exists('/home/user/obolo_order/' + r)][:4]
        if ('mikie' in src.get('prompt', '').lower() or part == 'op') and not any('mikie' in r for r in refs): refs = refs[:3] + [O + 'look/cs-mikie.jpg']
        from ac_common import IMPACT
        p = REPAINT + AC + IMPACT.replace('strong dramatic backlight', 'strong dramatic backlight in the storyboard\'s own light colours') + chars_of(src.get('prompt', '')) + (MIKIE if 'MIKIE' in src.get('prompt', '') or part == 'op' else '') + END
        it = {"id": f"mikiemv/ac/raw/{n}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
              "refs": [b] + refs + [STYLE], "prompt": p}
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = ids; q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued')
def names_of(part):
    if part == 'op':
        s = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build.py')).read()
        out = []
        for x in re.findall(r"\(\s*[\d.]+,\s*'([^']+)'\)", s):
            if os.path.exists(B + 'h/op-' + x + '.jpg') and 'op-' + x not in out: out.append('op-' + x)
        return out
    s = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'p2_board.py')).read(); out = []
    for x in re.findall(r"b\('([^'\s]+)'", s):
        if x.startswith('P1:') or ':' in x: continue
        for y in ('p2-' + x, x):
            if os.path.exists(B + 'h/' + y + '.jpg') and not y.startswith(('p1-', 's11-')) and y not in out: out.append(y); break
    return out
if __name__ == '__main__':
    part = sys.argv[1]; build(part, sys.argv[2:] or names_of(part))
