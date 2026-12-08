import json
exec(open('/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad/mk6/gen_cuts67.py').read().split("items = []")[0])
q = json.load(open(Q)); ids = []
SHOULDER = " MIKIE's shoulders are relaxed and naturally lowered, with a long elegant neck — never raised, shrugged, hunched or tense."
def add(id, prompt, refs):
    if 'MIKIE' in prompt.upper(): prompt = prompt + SHOULDER
    it = {"id": f"mikiemv/d/{id}", "model": "runware:400@4", "w": 1024, "h": 1024, "size": [1024, 1024], "always": False, "refs": refs, "maxRefs": 4, "prompt": f"{STYLE} {prompt}"}
    q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
add('bg-rooftop-noon', "BACKGROUND PLATE, empty, no people: the SAME school rooftop as the reference (concrete floor, tall green chain-link fence, the small grey stairwell hut with a dark door, the town beyond), but at NOON on a clear day: bright blue sky with a few white summer clouds, strong overhead sunlight, short crisp shadows, fresh and bright colours.", [D + 'bg-rooftop.jpg'])
add('bg-rooftop-noon-fence', "BACKGROUND PLATE, empty, no people: close view along the tall green chain-link fence of the SAME school rooftop as the reference, at NOON on a clear day: bright blue sky, white clouds, the town rooftops beyond the fence, the concrete floor and the fence's low concrete base in the foreground where someone could sit and lean, short crisp shadows.", [D + 'bg-rooftop.jpg'])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
