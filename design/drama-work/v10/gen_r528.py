# M-R523 classroom Hollywood pass, the remaining classroom cuts (same method as gen_r526: lock who/where/facing from the current
# composition-first still, re-shoot camera and light; then keep-fix only what breaks). New stills: ac/raw/hw-<name>.
# Usage: python3 gen_r528.py [name ...]
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_r526 as g
from gen_r527 import WIDE
M, N = g.MORN, g.NOON
FACE = " Every student sits on a chair at a desk that faces the FRONT (chalkboard) wall; no desk is turned sideways. "
S = {
 # name: (direction, people, light, camera, chars, Mikie in frame)
 'p1-03-gap-g3': ('back', "Seen from directly behind MIKIE (her hair and shoulders in the near foreground, her RIGHT forearm - the gatling gauntlet - on the "
     "frame RIGHT, aimed into the room): Souta and Yui sit at their desks facing the camera with a narrow gap between their desks; the class behind them faces the camera." + FACE,
     M, "A low over-the-shoulder shot from behind Mikie, her shoulder and gatling big and dark in the foreground, the gap between the two desks in sharp "
     "focus, the rows of the class receding, window backlight from frame RIGHT, dust in the shafts." + WIDE, ['souta', 'yui', 'classmates'], True),
 'p1-03-my-bust': ('back', "MIKIE (frame LEFT) and YUI (frame RIGHT) side by side at their jammed desks, facing the camera; Yui glances sideways at Mikie; the class behind them." + FACE,
     M, "A tight two-shot from a low angle just above the desk tops, a slow push-in feel; the classmates behind melt into a soft bokeh; strong rim light "
     "from the windows on frame RIGHT, glints on the gatling and the necklace; desk tops hide everything below the waist.", ['yui', 'classmates'], True),
 'p1-03-sm-bust': ('back', "SOUTA (frame LEFT) and MIKIE (frame RIGHT) side by side at their jammed desks, facing the camera; Souta glances sideways at Mikie, uneasy; the class behind them." + FACE,
     M, "A tight two-shot from a low angle just above the desk tops; the background class falls into soft bokeh; golden rim light from the windows on "
     "frame RIGHT; the gatling gleams on the desk; desk tops hide everything below the waist.", ['souta', 'classmates'], True),
 'p1-03-souta-startled': ('back', "SOUTA at his desk jolts upright, mouth open, one hand raised; MIKIE at the desk beside him on frame RIGHT, cut by the "
     "frame edge but with her WHOLE HEAD inside the frame, calm; the class behind faces the camera." + FACE, M,
     "A punchy close-medium shot at desk height with a slight dutch tilt, Souta sharp, the open book on his desk in the foreground, the class behind in "
     "soft focus, window light from frame RIGHT.", ['souta', 'classmates'], True),
 'p1-03-teacher': ('front', g.TE + " stands at the long green chalkboard scratching his head, holding an open book, looking around the class; students seen from behind." + FACE,
     M, "A wide shot from the back of the room over the blurred heads of the last row in the foreground, the teacher in the middle distance, long shafts "
     "of light from the LEFT windows crossing the room." + WIDE, ['teacher', 'classmates'], False),
 'p1-04-haze-side-c': ('back', "Lunch: SOUTA (frame LEFT) bows his head over his glowing phone at his desk, a small cloud of INK-BLACK MIST with violet "
     "glints swirling above him; MIKIE (frame RIGHT) at the desk beside him looks on calmly; the class behind eats at their desks." + FACE, N,
     "A low two-shot just above the desk tops, the phone's cold glow lighting Souta's face from below, the black mist curling up into the warm light "
     "shafts from the windows on frame RIGHT, strong contrast of warm and cold light; desk tops hide everything below the waist.", ['souta', 'classmates'], True),
 'p1-04-leave': ('back', "Lunch: SOUTA walks away down the aisle between the desks, his phone in hand, INK-BLACK MIST trailing from it; the classmates eat "
     "at their desks, looking at their phones." + FACE, N,
     "A wide shot from the front of the room down the long aisle, the camera low behind a blurred desk edge in the foreground, Souta in the middle "
     "distance, the black mist drifting through the light shafts from the windows on frame RIGHT." + WIDE, ['souta', 'classmates'], False),
 'p1-04-panic': ('back', "Lunch: SOUTA, blushing and wide-eyed, clutches his loudly ringing phone in both hands at his desk; MIKIE (frame RIGHT, whole head in "
     "frame) beside him glances at him; Yui and classmates behind turn to look." + FACE, N,
     "A close shot from slightly below Souta's eye line, his panicked face and the phone sharp, a wide lens exaggerating the phone toward the camera, the "
     "class behind in soft focus, window light from frame RIGHT.", ['souta', 'yui', 'classmates'], True),
 'p1-04-whisper': ('back', "Lunch: several classmates turn in their seats, covering their mouths, giggling and whispering about Souta; Souta's slumped "
     "back and messy hair in the near foreground." + FACE, N,
     "An over-the-shoulder shot past Souta's dark blurred back in the near foreground onto the giggling classmates in sharp focus, the long aisle and "
     "light shafts from the windows on frame RIGHT behind them, bento boxes on the desks." + WIDE, ['souta', 'classmates'], False),
 'p1-04-yui-stop': ('back', "Lunch: YUI at her desk freezes with her chopsticks halfway to her mouth, staring sideways at MIKIE (frame LEFT edge, whole head "
     "in frame) who pours soy sauce from her gatling's small tank onto her rice; the class behind eats." + FACE, N,
     "A medium close shot at desk height, the bento box and the dark stream of soy in sharp focus in the foreground, Yui's frozen face behind it, the "
     "class in soft focus, window light from frame RIGHT, steam rising.", ['yui', 'classmates'], True),
 's1-d08-sit': ('back', "Morning: SOUTA drops into his seat with a tired sigh, his bag on the desk; the classmates around him sit at their desks facing the camera." + FACE,
     M, "A low shot from desk height a few desks in front of him, a blurred desk edge in the foreground, Souta sharp in the middle, the rows behind him, "
     "golden window light from frame RIGHT, dust in the air." + WIDE, ['souta', 'classmates'], False),
 's1-d11-teacher-in': ('front', g.TE + " walks in through the front sliding door (front end of the RIGHT wall, beside the chalkboard), waving lightly; the class seated, seen from behind." + FACE,
     M, "A high wide shot from the back corner of the room, the whole classroom laid out below, the long chalkboard across the front wall, the door on "
     "the right front glowing with light, light shafts from the LEFT windows." + WIDE, ['teacher', 'classmates'], False),
 's1-d12-teacher': ('front', g.TE + " stands behind his desk at the long green chalkboard, hands on the desk, about to speak; students seen from behind." + FACE,
     M, "A medium-wide shot past the blurred heads of the front row in the foreground, the teacher waist-up and sharp, the long chalkboard stretching to "
     "both sides behind him, morning sun from the LEFT windows raking across him." + WIDE, ['teacher', 'classmates'], False),
 's1-d12b-teacher-call': ('front', g.TE + " at the front turns toward the door on the RIGHT and gestures toward it, calling someone in; the class seated, seen from behind." + FACE,
     M, "A wide shot from the back of the room at seated eye level, the backs of heads in soft focus in the foreground, the teacher and the bright "
     "doorway on the right front, the long chalkboard across the front wall, light shafts from the LEFT windows." + WIDE, ['teacher', 'classmates'], False),
 's1-d13-yui-pov-c': ('back', "YUI at her desk, chin on her palm, looking at Souta with a soft smile; Souta's blurred head and shoulder in the near foreground." + FACE,
     M, "An over-the-shoulder shot past Souta's blurred hair in the near foreground onto Yui in sharp focus, waist up over her desk, the windows behind her "
     "flooding her with a warm halo, light shafts and dust.", ['souta', 'yui', 'classmates'], False),
 's1-d15-dream': ('back', "SOUTA at his desk, chin on his hand, gazing out of the window, daydreaming; the classmates around him sit facing the camera." + FACE,
     M, "A medium close-up at desk height, a blurred pencil cup and books on the nearest desk in the foreground, Souta sharp, the warm window light from "
     "frame RIGHT on his face, dust floating, the class behind in soft focus.", ['souta', 'classmates'], False),
 's1-d16-meh': ('back', "YUI at her desk gives Souta a sceptical sideways look; the classmates behind her sit facing the camera." + FACE,
     M, "A medium close-up at desk height, a blurred shoulder in the foreground, Yui sharp, a strong rim light from the windows on frame RIGHT through "
     "her ponytail, the class in soft focus behind.", ['yui', 'classmates'], False),
 's1-d20-faces': ('back', "The whole class (students only, no adults) lifts their heads and stares toward the front door in surprise, YUI in the middle row." + FACE,
     M, "A wide shot from the front corner at desk height, the teacher's desk edge blurred in the foreground, the rows of surprised faces receding toward "
     "the back wall, windows on frame RIGHT pouring light." + WIDE, ['yui', 'classmates'], False),
 's1-d21-doorway': ('', "MIKIE stands in the open front sliding door of the classroom, full body, facing into the room: the chalkboard on the wall to frame LEFT "
     "of the door, the bright corridor behind her. ", M,
     "A low hero shot from inside the room, a little way from the door, the edge of the teacher's desk and the chalkboard in the blurred foreground on "
     "frame LEFT, Mikie full body in the doorway, strong backlight from the corridor windows around her, dust and light rays, a lens flare.", [], True),
 's1-d22c-backs': ('front', "MIKIE stands at the front beside the teacher's desk with " + g.TE + " on her left (frame RIGHT); the class seated, seen from behind, "
     "Yui's ponytail and Souta's messy hair in the near foreground." + FACE, M,
     "A wide shot from the back of the room past the blurred heads of Yui (frame LEFT) and Souta (frame RIGHT) in the foreground, Mikie and the teacher "
     "sharp at the front, the long chalkboard across the front wall, windows on the LEFT pouring light." + WIDE, ['souta', 'yui', 'teacher', 'classmates'], True),
 's1-d23-walk': ('front', "MIKIE walks across the front of the room in front of the chalkboard toward frame LEFT where " + g.TE + " stands holding a book; the "
     "class seated, seen from behind." + FACE, M,
     "A wide shot from behind the seated students at their eye level, their blurred heads in the foreground, Mikie full body striding with purpose, "
     "light shafts from the LEFT windows crossing her path, the long chalkboard behind." + WIDE, ['teacher', 'classmates'], True),
 's1-d24-calm2': ('front', g.TE + " at the long green chalkboard calmly gestures with an open hand toward the class, introducing someone; students seen from behind." + FACE,
     M, "A medium shot from slightly below his eye line past blurred heads in the foreground, the teacher waist-up, the long chalkboard behind, "
     "morning sun from the LEFT windows raking across him." + WIDE, ['teacher', 'classmates'], False),
}
g.SHOTS.update(S)
# s1-d21: the layout lock is fine, but there is no camera direction word for "toward the door"; spell it out instead of cam().
_cam = g.cam
g.cam = lambda d: "" if d == 'door' else _cam(d)
g.SHOTS['s1-d21-doorway'] = ('door',) + g.SHOTS['s1-d21-doorway'][1:]
if __name__ == '__main__':
    g.queue(sys.argv[1:] or list(S))
# Round 2 (user note): s1-d13 - Yui looked like she sat diagonally in front; she sits RIGHT BESIDE Souta in the same row.
D13B = ('', "Morning class. SOUTA (seen from behind his RIGHT shoulder, his blurred messy hair and shoulder large in the near foreground on frame RIGHT) "
    "and " + g.YU + " sit SIDE BY SIDE in the SAME ROW: her desk stands directly next to his desk on his LEFT, the two desks level with each other, their "
    "front edges in one straight line, only a narrow aisle between them. Yui is at the SAME distance from the camera as Souta, so she is LARGE in the "
    "frame (waist up, filling the left half); she sits sideways on her chair, turned toward Souta, chin on her palm, looking at him with a soft smile. "
    "Both desks face INTO the frame, toward the front of the classroom (the long green chalkboard on the far wall ahead); the classmates in the rows "
    "ahead of them are seen from behind, facing that far wall. The tall windows with green leaves run along the LEFT wall, right behind Yui. ", g.MORN,
    "An over-the-shoulder shot from just behind and beside Souta at seated eye level, Yui in sharp focus, warm backlight from the windows behind her "
    "making a halo around her ponytail, light shafts and dust.", ['souta', 'yui', 'classmates'], False)
