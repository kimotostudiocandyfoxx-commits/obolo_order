# M-R524 round 4 (user notes): Mikie's arms look too short where the hook / gatling grow from near the shoulder. Partial fix: normal upper arm
# to the elbow, gear replaces only the forearm; hook = natural forearm+hand length, gatling a little longer than a normal arm. Monday A: the
# phone screen faces Mikie, the viewer sees the back of the phone.
# Usage: python3 gen_r532.py [name ...]
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_r531 as g
ARM = ("the woman's ARM LENGTH only: both of her arms get natural adult proportions. Each arm has a normal-length upper arm from the shoulder down "
       "to the elbow (inside her sleeve), and the gear starts only at the ELBOW, replacing just the forearm. The chrome J-hook on her left arm (the "
       "viewer's right) is exactly as long as a natural forearm plus hand, so when that arm hangs down the curved hook tip reaches mid-thigh. The "
       "gatling gun on her right arm (the viewer's left) is a little longer than a natural forearm plus hand, so when that arm hangs down its muzzle "
       "reaches a little below mid-thigh. Nothing grows from her shoulder. The gear design, her pose direction, clothes, face, legs, the other "
       "people, the place, the light and the camera stay identical.")
SRC = ['op-hw2-04-tracking-n3', 'op-hw2-05-hero-walk-n', 'op-hw2-02-gate-n', 'op-hw-08-neon-crane', 'op-hw-09-neon-low', 'op-hw2-party-b-k',
       'op-hw2-16-party-in', 'op-hw-19-gym-top', 'op-hw-22-park', 'op-hw-24-line', 'op-hw-23-gym-hero', 'op-hw2-35-horizon-b', 'op-hw2-38-lead',
       'op-hw-26-pose', 'op-hw-27-gate']
for s in SRC: g.KF[s + '-arm'] = (s, [g.CM], ARM + " (The second reference image is her model sheet for the gear design.)")
g.KF['op-hw2-19-monday-a-k2'] = ('op-hw2-19-monday-a-k', [], "the smartphone: the man holds it with its SCREEN turned toward the woman, so the "
     "viewer sees only the plain dark BACK of the phone (no screen, no writing visible to us); a soft glow from the screen lights her face and "
     "sunglasses. Her arm proportions: normal upper arm to the elbow, the gear replacing only the forearm. Everything else stays identical.")
if __name__ == '__main__':
    g.queue(sys.argv[1:] or [s + '-arm' for s in SRC] + ['op-hw2-19-monday-a-k2'])
