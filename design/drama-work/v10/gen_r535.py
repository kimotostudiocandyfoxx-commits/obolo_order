# Title-card backgrounds for "MIKIE☆DRILL" (the lettering is composited later in title_card.py; the pictures themselves carry NO text).
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_r530 import Q
NT = (" Cinematic movie-title-sequence background, very dark, rich deep blacks, the CENTRE band of the frame left calm and dark for a title. "
      "Absolutely no text, no letters, no numbers, no logos, no watermark, no people.")
B = {
 'tb-a-embers': "A pure black void with slow drifting golden embers and soft wisps of smoke rising from below, a faint warm haze glowing behind the centre.",
 'tb-b-steel': "Dark gunmetal: an extreme macro of brushed black steel and machined chrome edges, one sharp diagonal sweep of cold blue-white light, "
               "a few fine sparks, everything falling off into black.",
 'tb-c-sakura': "A black night sky with a few pink cherry blossom petals drifting in soft bokeh and fine floating gold dust, deep black in the middle.",
 'tb-d-drill': "An extreme dark macro of a spiral chrome drill bit edge-lit in hot pink and gold along its spiral ridges, at the far left and right "
               "edges of the frame, sparks flying off it, the rest of the frame black.",
}
def queue(names):
    q = json.load(open(Q)); ids = []
    for k in names:
        it = {"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
              "refs": [], "prompt": B[k] + NT}
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = list(dict.fromkeys(q.get('only', []) + ids)) if '--add' in sys.argv else ids; q['redo'] = q['only']
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued')
if __name__ == '__main__':
    queue([a for a in sys.argv[1:] if a != '--add'] or list(B))
