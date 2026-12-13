# Yui's 「何それー」 (s1-d16-meh): full re-shoot (face-only fixes looked pasted on). Mild, playful annoyance - not angry.
# Two patterns: ac/raw/hw-s1-d16-meh2-a / -b.   Usage: python3 gen_r538.py [name ...]
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_r526 as g
from ac_common import YU
Q, R, CS = g.Q, g.R, g.CS
FACEY = ("Her expression is only a LITTLE annoyed, light and playful, not angry at all: half-lidded eyes with a sideways glance at him, "
         "eyebrows just slightly lowered, lips in a small pout, the corner of her mouth almost about to smile - the face of a girl teasing a "
         "friend with 'what's that supposed to mean~'. Subtle and natural, NOT exaggerated, no frown lines, no glare. ")
S = {
 's1-d16-meh2-a': "Morning class: " + YU + " sits at her desk, turned toward the boy at the desk beside her (only his blurred shoulder and messy "
     "black hair in the near foreground on frame LEFT), looking at him. " + FACEY + "A medium close-up at seated eye level, Yui from the chest "
     "up, sharp; the classmates behind her at their desks facing the camera in soft focus; golden morning sun from the windows on frame RIGHT "
     "giving a warm rim light through her ponytail, dust in the air. ",
 's1-d16-meh2-b': "Morning class: " + YU + " sits at her desk with her cheek resting on one hand, her elbow on the desk, turned toward the boy "
     "at the desk beside her (his blurred shoulder in the near foreground on frame LEFT). " + FACEY + "One cheek a tiny bit puffed. A close "
     "shot at seated eye level, Yui from the shoulders up, sharp; the classroom behind her in soft bokeh; golden morning sun from the windows on "
     "frame RIGHT, a warm halo around her ponytail. ",
}
def queue(names):
    q = json.load(open(Q)); ids = []
    for k in names:
        refs = [CS('yui'), R + 'hw-s1-d16-meh.jpg', CS('classmates'), g.STYLE]
        p = (g.HOLLY + S[k] + "The SECOND reference image shows this classroom and its light (match the room and style, not the face). "
             + g.NOMI + " Every skirt is knee-length and the camera never looks up a skirt. " + g.ST + g.END)
        it = {"id": f"mikiemv/ac/raw/hw-{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024],
              "always": False, "refs": refs, "prompt": p}
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = ids; q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued')
if __name__ == '__main__':
    queue(sys.argv[1:] or list(S))
