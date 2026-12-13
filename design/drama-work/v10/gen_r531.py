# M-R524 round 3 (user notes): run-with-2 = a real fast sprint in a tight waist-up shot (no feet); Monday = Mikie and the man sitting side by
# side, he shows her his phone (3 patterns); natural garden walk (scene 3); the solo run (scene 17) becomes a full dash.
# Usage: python3 gen_r531.py [name ...]
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_r525 import HOLLY, SAFE, ST, FACE, WJ, BZ, MIKIE, END, STYLE
from gen_r530 import Q, R, CM, NECK, NK, GIRLS
from keep_fix import KEEP, END as KEND
MAN = ("a sharp, handsome young man in a sleek K-pop idol style suit (black satin suit, silver chains, styled hair; anonymous, not a real person) ")
PH = ("He holds his smartphone out toward her, its screen turned to her, showing a calendar with the single big word MONDAY. Mikie (she has no "
      "hands, so she does not hold the phone) turns her head and looks at the screen, mouth closed, one eyebrow rising above her sunglasses in a "
      "cool, sudden realisation. ")
PARTY = [R + 'op-hw2-party-b.jpg', CM, FACE, NECK, STYLE]
KF = {
 'op-hw2-04-tracking-n2': ('op-hw2-04-tracking-n', [], "the woman's walking pose becomes completely NATURAL and elegant, like a film star "
     "strolling: her body upright and relaxed, shoulders relaxed, a normal walking stride with one foot planted and the other leg stepping forward "
     "from the hip, her hips and shoulders swinging gently in opposite directions, her arms hanging and swinging naturally at her sides, her head "
     "level and looking ahead. Her gear, clothes, face, the garden, the light and the camera stay identical."),
 'op-hw-16-run-k': ('op-hw-16-run', [], "the woman is now SPRINTING at full speed like an athlete in a dash: her body leaning strongly forward, "
     "a huge running stride with one knee driven high and the other leg pushing off the ground behind her, her arms pumping hard, her hair and "
     "blazer whipping back in the wind, strong speed lines and motion blur in the background, dust and petals blasting behind her. Her gear, "
     "clothes, face, the street and the light stay identical."),
}
NEW = {
 'op-hw2-26-run3': ([CM, FACE, STYLE], BZ, "Early morning on a NARROW CITY SHOPPING STREET: small shops and cafes with warm lit windows on both "
     "sides, overhead wires, overcast soft morning light with a cool teal and warm orange colour grade. Mikie SPRINTS at full speed toward the "
     "camera in the CENTRE, and EXACTLY TWO " + GIRLS + "sprint beside her, one on each side, all three abreast, running as fast as they can: bodies "
     "leaning forward, arms pumping hard, hair and blazers whipping back. A TIGHT frontal shot from the WAIST UP only (their legs and feet are "
     "NOT in the frame), a wide-angle lens, the camera racing backward right in front of them, heavy motion blur and speed streaks on the shops at "
     "the frame edges, the three faces sharp."),
 'op-hw2-19-monday-a': (PARTY, WJ + NK, "The same ballroom club as the FIRST reference image, late in the night. In a curved velvet VIP booth sofa, "
     "Mikie sits side by side with " + MAN + "close beside her on her right. " + PH + "A frontal medium two-shot of the two seated on the sofa, "
     "the phone screen glowing between them, a champagne bucket on the low table, the party and laser lights blurred behind them."),
 'op-hw2-19-monday-b': (PARTY, WJ + NK, "The same ballroom club as the FIRST reference image, late in the night. At the glowing marble BAR COUNTER, "
     "Mikie sits on a tall bar stool side by side with " + MAN + "on the next stool. " + PH + "A side-angle medium two-shot along the bar, "
     "champagne glasses and a row of bottles glowing behind the counter, the dance floor blurred in the background."),
 'op-hw2-19-monday-c': (PARTY, WJ + NK, "The same ballroom club as the FIRST reference image, almost the end of the night. On the wide grand STAIRCASE "
     "above the dance floor, Mikie sits on a step side by side with " + MAN + "sitting on the same step. " + PH + "A slightly high-angle medium "
     "two-shot, gold confetti scattered on the steps, the chandeliers and the thinning crowd blurred below them."),
}
def queue(names):
    q = json.load(open(Q)); ids = []
    for k in names:
        if k in KF:
            src, extra, ch = KF[k]
            it = {"refs": [R + src + '.jpg'] + extra, "prompt": KEEP + ch + KEND}
        else:
            refs, dress, scene = NEW[k]
            it = {"refs": refs, "prompt": HOLLY + "The scene: " + scene + " " + dress + "Her face follows the face reference, her gear the model "
                  "sheet. " + MIKIE + SAFE + ST + (END.replace('No text, no letters, no numbers,', 'No text anywhere except the single word MONDAY on the phone screen; no other letters, no numbers,') if 'monday' in k else END)}
        it.update({"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False})
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = ids; q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued')
if __name__ == '__main__':
    queue(sys.argv[1:] or list(KF) + list(NEW))
