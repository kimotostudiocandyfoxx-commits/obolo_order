# M-R521 follow-up: 11-04 (host calls the last contestant) redesigned to match the studio layout and the door cut 11-05:
# the judges sit together at ONE desk facing the stage; seen from behind them, Host C is on the left, Judge A middle, Judge B right;
# the stage door is at the back right of the stage, exactly where it opens in 11-05. Usage: python3 gen_r524.py
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_r520 as g
R = 'design/mv-art/out/mikiemv/ac/raw/'
g.SHOTS['p2-x-11-04-call'] = (g.SET, ['judge-c', 'judge-a', 'judge-b'], "Seen from behind and slightly to the left of the ONE judges' desk, low: HOST C "
    "sits at the LEFT end of the desk, seen from behind over his shoulder in the foreground left, half-turned, raising his microphone toward the stage "
    "and calling out; JUDGE A (white hair, from behind) sits next to him in the middle and JUDGE B (black cap worn backwards, brim toward the camera) "
    "at the right end; all three sit at this single desk facing the stage. Beyond the desk the empty glossy round stage in its spotlight, and at the "
    "BACK RIGHT of the stage, set into the LED wall, a tall closed stage door with a thin line of white light at its edge (the same door and position "
    "as in the last reference). No other desk, nobody on the stage.")
if __name__ == '__main__':
    g.queue(['p2-x-11-04-call'])
    q = json.load(open(g.Q)); it = q['items'][-1]; it['refs'] = it['refs'][:-1] + [R + 'p2-x-11-05-door.jpg', it['refs'][-1]]
    it['prompt'] = it['prompt'].replace('(the same door and position as in the last reference)', '(the same door and position as in the reference showing the door opening)')
    open(g.Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(it['refs'])
