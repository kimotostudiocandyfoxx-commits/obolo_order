# M-R511: re-queue every MIKIE-part cut that failed full-frame QA with the clean board repaint (v2).
# Cuts missing from gen_twostep's CUTS get a lighting line by scene. Cafe cuts also get the two friends' model sheets.
# Usage: python3 board2_all.py name...
import os, sys, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
_src = open(os.path.join(HERE, 'gen_twostep.py')).read(); _ns = {'__file__': os.path.join(HERE, 'gen_twostep.py'), '__name__': 'x'}
exec(_src[:_src.index('step = os.environ')], _ns); CUTS = dict(_ns['CUTS'])
import ac_common as A
ROOF = "Lighting: bright clear midday on the school rooftop, crisp sunlight, soft blue sky, "
CAFE = "Lighting: warm golden late-afternoon sun through the cafe windows, cosy amber interior, "
NITE = "Lighting: deep teal-blue night, cold blue-white glow of phone and screen light on faces, "
def light(n):
    if n.startswith('p1-05'): return ROOF
    if n.startswith(('c6', 's7', 'p1-06')): return CAFE
    return NITE
names = sys.argv[1:]
for n in names:
    if n not in CUTS: CUTS[n] = (light(n), [])
EXTRA = {
 'c6-leave-g': "Every girl's school skirt reaches the knee. ",
 'p1-05-r06b-glasses-back': "Do not mirror: Mikie's chrome J-hook and the boy's hand stay exactly on the sides shown in the storyboard. ",
 'p1-05-13-glasses-crop-g': "Only the chrome J-hook holds the sunglasses, as in the storyboard; no human hand. ",
 'c6-mikie-exit': "Seen from behind, the silver DRILL is her RIGHT lower leg (on the viewer's right), the navy sock and white sneaker on her left leg. ",
 's8-12-mikieclose': "Her face is seen as in the storyboard, wearing the round black sunglasses. ",
 'p1-05-r01c-profile-sit': "In this cut she is NOT wearing her sunglasses (they are off, exactly as in the storyboard). ",
 'p1-05-r07b-two': "The boy holds the round black sunglasses in his hand; the woman is NOT wearing sunglasses, exactly as in the storyboard. ",
 'p1-05-r04b-ots-mist': "Keep the huge black miasma with blue lightning spreading over the city below, exactly as large as in the storyboard. ",
 'p1-05-r05-backwide': "The two figures are the boy and MIKIE (shoulder-length wavy BLACK hair, gatling and hook arms), not a schoolgirl; keep the huge black miasma over the city exactly as in the storyboard. ",
 'p1-00-living': "Keep the black smoke clouds gathering under the ceiling exactly as in the storyboard. ",
 'p1-04-follow': "Keep the purple and blue cosmic smoke swirling above the chalkboard exactly as in the storyboard. ",
}
A.queue_board2(CUTS, names, EXTRA)
q = json.load(open(A.Q)); F = [A.L + 'cs-friend-a.jpg', A.L + 'cs-friend-b.jpg']
for it in q['items']:
    k = it['id'].rsplit('/', 1)[-1]
    if k in names and k.startswith(('c6', 's7', 'p1-06')) and F[0] not in it['refs']:
        it['refs'] = it['refs'][:-1] + F + it['refs'][-1:]
        it['prompt'] = it['prompt'].replace('; ordinary classmates', '; YUI\'s two school friends from their model sheets; ordinary classmates')
# NOSTYLE=1: drop the style reference frame (dark/simple boards made the model copy it instead of repainting the board).
if os.environ.get('NOSTYLE'):
    for it in q['items']:
        if it['id'].rsplit('/', 1)[-1] in names:
            it['refs'] = [r for r in it['refs'] if r not in A.SR]
            it['prompt'] = it['prompt'].replace('Match the rendering of the style reference frames exactly. ', '')
open(A.Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n')
