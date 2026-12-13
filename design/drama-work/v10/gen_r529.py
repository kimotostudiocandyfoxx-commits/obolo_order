# M-R524 MIKIE MV (OP) as one story: night intro (aerial + car, no Mikie) -> Mikie walks the garden like a film star -> title -> out of
# the gate to the car -> Hokkaido (no Mikie) -> Korean neon street -> party -> she notices it is Monday -> races home at dawn -> into the
# house -> out of the gate in uniform -> chorus run (2 girls, then 4, then a crowd) with dance inserts. Existing op-hw stills are reused;
# this script makes the missing ones. Names: op-hw2-<slot>. Usage: python3 gen_r529.py [name ...]
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_r525 import HOLLY, SAFE, ST, FACE, WJ, BZ, MIKIE, END, STYLE
from keep_fix import KEEP, END as KEND
Q = '/home/user/obolo_order/design/mv-art-queue.json'
O = 'design/mv-art/out/mikiemv/'; L = O + 'look/'; R = O + 'ac/raw/'
CM = L + 'cs-mikie.jpg'
NOMI = " Nobody is in this shot: no woman, no people at all."
GIRLS = ("Japanese high-school girls in the same school uniform as Mikie's blazer (navy blazer, white shirt, red ribbon bow, navy plaid skirt reaching "
         "the knees, navy socks, white sneakers), each with a different face and hairstyle, running at full tilt with big grins; they have NO gear, NO "
         "sunglasses, normal human arms and legs. ")
# keep-fix edits of existing Hollywood stills: (source raw, change)
KF = {
 'op-hw2-01-aerial': ('op-hw-01-estate', "remove the woman standing beside the red car at the gate: nobody is there, only the empty red convertible "
     "parked at the glowing gate. Everything else stays identical."),
 'op-hw2-02-car': ('op-hw-02-gate', "remove the woman standing between the gate and the car: the stone approach is empty, only the red convertible "
     "parked beside the glowing gate, petals in the air. Everything else stays identical."),
 'op-hw2-07-hokkaido': ('op-hw-07-hokkaido', "remove the small walking woman and her shadow from the middle of the road: the snowy road is completely "
     "empty, only the falling snow, the street lamps and the glowing sky. Everything else stays identical."),
}
# new shots: (refs, prompt)
NEW = {
 # three proposals for the party (user picks one)
 'op-hw2-party-a': ([CM, FACE, R + 'op-hw-09-neon-low.jpg', STYLE], "A glamorous night ROOFTOP POOL PARTY on top of a Seoul skyscraper: a glowing "
     "turquoise infinity pool, the whole neon city spread out far below, a DJ booth with colourful beams, elegantly dressed guests (anonymous, "
     "different faces) with glasses raised, confetti in the air. Mikie makes her entrance like a film star, walking along the pool edge toward the "
     "camera, full body, the guests turning to look at her. A wide low hero shot with great depth."),
 'op-hw2-party-b': ([CM, FACE, R + 'op-hw-09-neon-low.jpg', STYLE], "A glamorous night party in a grand BALLROOM CLUB: huge crystal chandeliers, a "
     "giant mirror ball scattering light spots, a tall champagne tower, a short red carpet with camera flashes bursting from both sides, a stage with "
     "laser beams at the back, elegantly dressed guests (anonymous, different faces). Mikie makes her entrance down the red carpet like a film star, "
     "full body, toward the camera. A wide low hero shot with great depth."),
 'op-hw2-party-c': ([CM, FACE, R + 'op-hw-08-neon-crane.jpg', STYLE], "A glamorous night party on the deck of a luxury white YACHT on a wide river in "
     "Seoul: strings of warm lights across the deck, fireworks bursting over the illuminated bridges and city skyline, elegantly dressed guests "
     "(anonymous, different faces) dancing with glasses raised. Mikie steps aboard up the gangway like a film star, full body, toward the camera. A "
     "wide low hero shot with great depth."),
 # dawn: out of the gate in uniform
 'op-hw2-23-burst': ([R + 'op-hw-02-gate.jpg', CM, FACE, STYLE], "The same great tiled gate and stone approach as the FIRST reference image, but at "
     "DAWN: pale gold sunrise sky, long morning shadows, petals in the air; the red convertible is parked crooked by the gate where it was just "
     "abandoned. Mikie bursts out of the gate running at full speed toward the camera, full body, now in her school uniform look; her drill leg "
     "kicks up dust. A low wide action shot, the camera rushing backward in front of her."),
 # chorus runs: 2 girls, then 4
 'op-hw2-26-run2': ([R + 'op-hw-17-lead.jpg', CM, FACE, STYLE], "A morning town street with houses and cherry trees, sun low behind. Mikie sprints toward "
     "the camera in the centre and EXACTLY TWO " + GIRLS + "run on either side of her (one on her left, one on her right), all three in a line, "
     "full body. A low tracking shot from a camera car in front, sun flare, dust and petals kicked up."),
 'op-hw2-28-run4': ([R + 'op-hw-17-lead.jpg', CM, FACE, STYLE], "A wider morning street by a river embankment, sun low behind. Mikie sprints toward the "
     "camera in the centre with EXACTLY FOUR " + GIRLS + "running beside her, two on each side, all five in a line, full body. A low wide tracking "
     "shot from a camera car in front, sun flare, dust and petals kicked up."),
}
def queue(names):
    q = json.load(open(Q)); ids = []
    for k in names:
        if k in KF:
            src, ch = KF[k]
            it = {"refs": [R + src + '.jpg'], "prompt": KEEP + ch + KEND}
        else:
            refs, scene = NEW[k]
            dress = BZ if any(t in k for t in ('burst', 'run')) else WJ
            mi = '' if 'NOMI' in scene else MIKIE + SAFE
            it = {"refs": refs, "prompt": HOLLY + "The scene: " + scene + " " + dress + "Her face follows the face reference, her gear the model sheet. "
                  + mi + ST + END}
        it.update({"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False})
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = ids; q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued')
if __name__ == '__main__':
    queue(sys.argv[1:] or list(KF) + list(NEW))
