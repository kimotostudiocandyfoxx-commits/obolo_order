# M-R524 round 5 (user notes): too many low, wide-angle full-body shots of Mikie (she looks wide). Alternative cameras for comparison:
# higher angles, longer lenses, medium shots, top-down. Same place, people, clothes, light and moment as the current still.
# Usage: python3 gen_r534.py [name ...]
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_r525 import HOLLY, SAFE, ST, FACE, WJ, BZ, MIKIE, END, STYLE
from gen_r530 import Q, R, CM
SLIM = ("Use a longer lens (about 85mm) with NO wide-angle distortion, so Mikie looks slim, tall and elegant with natural proportions. Her arms have "
        "a normal upper arm down to the elbow and the gear replaces only the forearm (the hook as long as a forearm plus hand, the gatling a little "
        "longer). ")
V = {  # new name: (current still, outfit, new camera)
 'op-hw2-05-hero-walk-v2': ('op-hw2-05-hero-walk-n-arm', WJ, "a smooth side tracking shot at eye level from the garden path's edge, Mikie walking "
     "from right to left in profile-three-quarter, framed from the knees up, cherry branches and a stone lantern sliding past in soft focus in the foreground."),
 'op-hw2-02-gate-v2': ('op-hw2-02-gate-n-arm', WJ, "a HIGH angle from up on the gate's roof looking down: Mikie steps out of the gateway onto the glowing "
     "wet stones next to the red convertible, the lantern-lit approach road stretching away below, petals falling between the camera and her."),
 'op-hw-09-neon-low-v2': ('op-hw-09-neon-low-arm', WJ, "a telephoto shot at eye level from across the street through passing umbrellas: Mikie walks "
     "toward camera framed from the knees up, the neon signs compressed into huge glowing bokeh behind her, rain streaks catching the light."),
 'op-hw2-party-b-v2': ('op-hw2-party-b-k-arm', WJ, "a HIGH angle from the ballroom's upper balcony looking down: Mikie walks the red carpet through "
     "the parting crowd, chandeliers in the foreground out of focus, camera flashes popping around her, the whole glamorous room spread below."),
 'op-hw-22-park-v2': ('op-hw-22-park-arm', BZ, "a slightly HIGH angle from the top of the climbing frame: Mikie and the children dance in a neat "
     "formation on the sunny playground below, Mikie at the centre, long morning shadows, petals."),
 'op-hw-24-line-v2': ('op-hw-24-line-arm', BZ, "a straight TOP-DOWN overhead shot from the gym ceiling: the dancers form a perfect geometric pattern "
     "around Mikie at the centre, their shadows and the light shafts making strong graphic lines on the polished floor."),
 'op-hw-23-gym-hero-v2': ('op-hw-23-gym-hero-arm', BZ, "a medium close shot at eye level, Mikie from the waist up raising her gatling arm high, the "
     "crowd behind her a sea of soft blurred motion, the light shafts from the gym windows behind her head."),
 'op-hw2-38-lead-v2': ('op2-hw2-38-lead-arm', BZ, "a HIGH drone shot from in front and above: Mikie walking at the very front, small and clear, "
     "the huge crowd stretching behind her all the way to the sunrise horizon, the road and fields glowing."),
 'op-hw-26-pose-v2': ('op-hw-26-pose-arm', BZ, "an eye-level medium shot framed from the knees up with a telephoto lens, Mikie striking the final "
     "pose at the school gate, the dancers beside her slightly out of focus, cherry petals streaming between them."),
}
V['op-hw2-38-lead-v2'] = ('op-hw2-38-lead-arm',) + V['op-hw2-38-lead-v2'][1:]
def queue(names):
    q = json.load(open(Q)); ids = []
    for k in names:
        src, dress, cam = V[k]
        p = ("Re-shoot the scene of the FIRST reference image (the same place, the same people, the same clothes, the same light and the same moment) "
             "with a NEW camera: " + cam + " " + HOLLY + SLIM + dress + "Her face follows the face reference, her gear the model sheet. " + MIKIE +
             SAFE + ST + END)
        it = {"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
              "refs": [R + src + '.jpg', CM, FACE, STYLE], "prompt": p}
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = ids; q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued')
if __name__ == '__main__':
    queue(sys.argv[1:] or list(V))
