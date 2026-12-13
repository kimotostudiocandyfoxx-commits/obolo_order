# M-R525 new opening: the gatekeeper's narration (yin/yang ... "and suddenly, the gate opens") over new pictures. The "NAGARE" (the flow people
# are swept along by) is shown as a dark glowing river: it seeps out of one man's phone into him, he furiously types (screen never shown),
# a great current surges around him and he turns back, carried away with it. Replaces intro-a/b/c (AI job loss, arrest, affair).
# Usage: python3 gen_r536.py [name ...]
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_board2_any import AC, END, STYLE
Q = '/home/user/obolo_order/design/mv-art-queue.json'; R = 'design/mv-art/out/mikiemv/ac/raw/'
CITY, FOG, RIVER = R + 'p1-00-crossing.jpg', R + 'p1-05-14-city-fog.jpg', R + 'p1-00-river.jpg'
NAG = ("THE FLOW: a dark glowing river of liquid light - deep black-violet, its edges shining electric blue-purple, full of tiny star-like sparkles - "
       "that moves like water. ")
MAN = ("The man: an ordinary Japanese office worker in his late twenties (anonymous, not a real person), short black hair, a grey trench coat over a "
       "white shirt and dark tie, dark trousers, a black shoulder bag, small white wireless earphones in his ears. ")
ME = R + 'intro2-05b-listen.jpg'   # the listener = the man who is swept away (identity reference for the later shots)
SAME = "The man is the SAME man as in the FIRST reference image (same face, hair, clothes, earphones). " 
S = {
 'intro2-01-yinyang': ([STYLE], "Abstract: in a black void, a stream of warm white light and a stream of deep black smoke spiral around each other into "
     "one perfectly balanced swirl, glowing particles at the edges. No symbols."),
 'intro2-02-sunmoon': ([CITY, STYLE], "One sky over a Japanese city split seamlessly in two: the left half a bright day with the sun and blue sky, the "
     "right half a deep night with a full moon and city lights; the two halves blend softly in the middle. A wide aerial view."),
 'intro2-03-shadow': ([CITY, STYLE], "A lone silhouetted person stands on a wide empty plaza in strong low sunlight, a very long sharp shadow stretching "
     "toward the camera across the stone paving; half the frame bright gold, half in deep shadow."),
 'intro2-04-dawn': ([RIVER, STYLE], "The same city as the FIRST reference image seen from high above at dawn, calm and clean: NO smoke at all, soft "
     "golden light spreading over the rooftops and the river, a peaceful balanced morning."),
 'intro2-05-sing': ([STYLE], "In a small bedroom studio at night, a young woman sings into a microphone with closed eyes, headphones on, warm desk lamp "
     "light; a side medium shot. (Not any main character; anonymous.)"),
 'intro2-05b-listen': ([CITY, STYLE], MAN + "Evening in a busy Japanese shopping street: he walks along listening to a song on his earphones "
     "with a happy, gentle smile, eyes half closed, enjoying it; a medium shot from the waist up, warm shop lights, cool dusk sky."),
 'intro2-06-walk': ([ME, CITY, STYLE], SAME + MAN + "He has turned into a quiet, empty side street at dusk - NOBODY else anywhere, he is completely alone: still walking and smiling, he takes out his smartphone and "
     "glances down at it (the screen faces away from us); a medium-wide eye-level shot."),
 'intro2-07-seep': ([ME, FOG, CITY, STYLE], SAME + MAN + NAG + "A close shot: from his smartphone's screen (the screen faces away from us, only its glow is seen) a "
     "thin trickle of the FLOW pours out and winds through the air into his chest and up toward his eyes; his face, lit by the glow, goes blank. The quiet empty street behind him, nobody else around."),
 'intro2-08-type': ([ME, CITY, STYLE], SAME + MAN + "A close shot of his face and hands: his expression has turned harsh and furious, brows knotted, jaw tight, "
     "thumbs hammering on his phone as if typing an angry comment; the phone screen is turned away from the camera (never visible). Faint "
     "black-violet sparkles cling around his head. Dusk street lights of the empty street blurred behind; nobody else."),
 'intro2-09-surge': ([ME, FOG, CITY, STYLE], SAME + MAN + NAG + "In the quiet empty side street (he is the only person there), a huge wave of the FLOW surges along the ground toward him and wraps around "
     "his legs and body up to the chest, swirling like a rapid river; he does not resist, still staring at his phone. Nobody else is in the street. "
     "A dramatic wide low-ish shot."),
 'intro2-10-uturn': ([ME, FOG, CITY, STYLE], SAME + MAN + NAG + "Seen from behind: he has turned around and walks back the way he came, carried along by the FLOW that "
     "runs down the empty street like a river, alone, head bowed over his glowing phone. NO other people anywhere. "
     "A wide shot down the street."),
 'intro2-10b-crowd': ([FOG, CITY, STYLE], NAG + "A wide high shot over a big city crossing and its streets at dusk: hundreds of people, all with "
     "glowing phones, walk swallowed waist-deep in the FLOW, drifting along with its current in the same direction like leaves on a river, "
     "faces blank; the glowing currents fill every street."),
 'intro2-11-converge': ([FOG, RIVER, STYLE], NAG + "A vast night aerial over the city: countless thin streams of the FLOW run through every street and "
     "join into one huge glowing river that winds away toward the far horizon, where the dark silhouette of an enormous ancient gate stands "
     "against the sky."),
}
def queue(names):
    q = json.load(open(Q)); ids = []
    for k in names:
        refs, scene = S[k]
        p = ("The scene: " + scene + " " + AC + "Every person anonymous and ordinary; nobody's mouth is open. " + END)
        it = {"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
              "refs": refs, "prompt": p}
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = ids; q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued')
if __name__ == '__main__':
    queue(sys.argv[1:] or list(S))
