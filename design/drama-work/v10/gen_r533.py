# Arm-length partial fixes for Mikie in the drama stills (same rule as gen_r532): normal upper arm to the elbow, gear only replaces the forearm.
# Usage: python3 gen_r533.py [name ...]
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_r531 as g
from gen_r532 import ARM
SRC = ['hw-s1-d21-doorway', 'hw-s1-d23-walk', 'hw-p1-04-pan', 'p1-04-follow', 'p1-05-02-door', 'p1-05-12-mikie-front-f', 'p1-05-r04b-ots-mist',
       'p1-05-17-leave', 'c6-mikie-exit']
for s in SRC: g.KF[s + '-arm'] = (s, [g.CM], ARM.replace("the woman's", "the woman in round black sunglasses (with the gun and hook arms):", 1) +
                                  " (The second reference image is her model sheet for the gear design.)")
if __name__ == '__main__':
    g.queue(sys.argv[1:] or [s + '-arm' for s in SRC])
