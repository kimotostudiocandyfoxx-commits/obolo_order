# Re-queue the cuts that failed the composition QA with the clean board repaint (v2). Usage: python3 board2_fix.py name...
import os, sys, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
_src = open(os.path.join(HERE, 'gen_twostep.py')).read(); _ns = {'__file__': os.path.join(HERE, 'gen_twostep.py'), '__name__': 'x'}
exec(_src[:_src.index('step = os.environ')], _ns); CUTS = _ns['CUTS']  # loads CUTS without queuing
from ac_common import queue_board2
EXTRA = {
 'p1-01-door-i': "The doorway is EMPTY: nobody stands in it yet, only bright light beyond. ",
 'p1-03-gap-g3': "Seen from behind, Mikie's GATLING forearm is in the lower RIGHT foreground, exactly as in the storyboard; her hook is on the other side. ",
 'p1-03-three': "Behind the three, the BACK wall of the classroom: grey lockers and a cork bulletin board (NO chalkboard on that wall). ",
 'p1-04-pan': "Every single student in the background faces the camera, as in the storyboard; nobody turned away. ",
 'p1-03-souta-startled': "Mikie sits at the desk on frame RIGHT exactly as in the storyboard (sunglasses, gatling on the desk). ",
 'p1-04-yui-stop': "Mikie is at the frame LEFT edge exactly as in the storyboard, pouring soy sauce from the small tank on her gatling into Yui's bento. ",
}
queue_board2(CUTS, sys.argv[1:], EXTRA)
