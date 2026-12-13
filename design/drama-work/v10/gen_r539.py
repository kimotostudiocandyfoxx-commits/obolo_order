# Opening round 2 (user): (1) the man's shots must all be in ONE street - the quiet side street of intro2-06-walk (low stone walls, a wooden
# gate, ivy, utility poles, wet paving, sunset sky with distant towers). Re-shoot 05b, 08 and 10 there.  (2) The 「きっかけ。ひらめき。偶然。」
# shot (falling light into a house) is cut; in its place the mysterious gate with the gatekeeper (face never visible): a mystic version
# and a sinister version.  Usage: python3 gen_r539.py [name ...]
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_r536 as g
from gen_r536 import R, STYLE, NAG, MAN
L = 'design/mv-art/out/mikiemv/look/'
ST06 = R + 'intro2-06-walk.jpg'
STREET = ("THE STREET is EXACTLY the quiet residential side street of the FIRST reference image: the same low stone-block walls, the dark wooden "
          "gate, the ivy and small trees, the old lanterns and street lamps, the utility poles and wires, the wet glistening paving, the "
          "orange-violet sunset sky with distant city towers. NOBODY else is in the street. ")
SAMEM = "The man is the SAME man as in the FIRST reference image (same face, hair, grey trench coat, tie, bag, white earphones). "
GKEEP = ("THE GATEKEEPER: a tall figure in a long black hooded robe with fine dark-gold embroidery (as in the gatekeeper reference); the hood is deep "
         "and his face is NEVER visible - only darkness inside the hood. ")
g.S.update({
 'intro2-05b-listen2': ([ST06, STYLE], SAMEM + MAN + STREET + "He walks toward the camera along this street listening to a song on his earphones "
     "with a happy, gentle smile, eyes closed, enjoying it, one hand on his bag strap, the other in his coat pocket (no phone yet); a medium shot "
     "from the waist up, eye level."),
 'intro2-08-type2': ([ST06, R + 'intro2-08-type.jpg', STYLE], SAMEM + MAN + STREET + "A close shot of his face and hands, as in the SECOND reference "
     "image: his expression has turned harsh and furious, brows knotted, jaw tight, thumbs hammering on his phone as if typing an angry comment; "
     "the phone screen is turned away from the camera (never visible). Faint black-violet sparkles cling around his head. The street behind him "
     "is soft and blurred."),
 'intro2-10-uturn2': ([ST06, R + 'intro2-10-uturn.jpg', STYLE], SAMEM + MAN + NAG + STREET + "Seen from behind, as in the SECOND reference image: "
     "he has turned around and walks away down this narrow street, alone, head bowed over his glowing phone, carried along by the FLOW that runs "
     "down the street like a river around his ankles. A wide shot down the street."),
 'intro2-gate-mystic': ([L + 'loc-hq-gate.jpg', L + 'cs-gatekeeper.jpg', STYLE], GKEEP + "Night: a colossal ancient gate stands alone in a sea "
     "of mist under a vast starry sky, its huge closed doors carved with faint glowing patterns; the GATEKEEPER stands motionless before it, "
     "small against the gate, seen from the front at a distance, the hood dark. Pale moonlight, slow drifting mist, tiny motes of golden light "
     "rising around the gate; sacred, silent, awe-inspiring. A wide, symmetrical shot."),
 'intro2-gate-sinister': ([L + 'loc-hq-gate.jpg', L + 'cs-gatekeeper.jpg', STYLE], GKEEP + "Deep night: an old towering gate looms out of "
     "black-violet fog, its doors shut, thin threads of eerie violet light leaking through the gap between them; the GATEKEEPER stands before it, "
     "a tall dark silhouette, two faint golden glints deep inside the hood, one gloved hand resting on a long staff; crooked lanterns with "
     "cold green-white flames, crows on the gate roof, long shadows. Unsettling and suspicious, not gory. A low-ish wide shot."),
})
# round 2b: 07 and 09 still had a bluer sky and other buildings - re-shoot them in the same street too (composition from the old take).
for k in ('intro2-07-seep', 'intro2-09-surge'):
    refs, scene = g.S[k]
    g.S[k + '2'] = ([ST06, R + k + '.jpg', STYLE], STREET + "Keep the composition, pose and action of the SECOND reference image. " + scene)
if __name__ == '__main__':
    g.queue(sys.argv[1:] or ['intro2-05b-listen2', 'intro2-08-type2', 'intro2-10-uturn2', 'intro2-gate-mystic', 'intro2-gate-sinister'])
