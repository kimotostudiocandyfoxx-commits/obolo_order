src = open('/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad/mk10/gen_flash_crowd.py').read()
exec(src.split("flash('p1-04-class-fog'")[0])
ids.clear()
T = ("BUST-UP of the teacher from the first reference (the same grey-haired Japanese man, cream sweater vest, white shirt, brown tie) in front of the blackboard, classroom daylight. "
     "He now faces toward the RIGHT side of the frame (his head and body turned to the right, looking off to the right at the class), with a calm, ordinary, neutral face, mouth slightly open as if speaking normally — "
     "NOT nervous: no sweat, no frown, relaxed eyebrows.")
flash('s1-d24-calm', T, [r('s1-d24-gulp'), r('s1-d12-teacher')])
flash('s1-d24-calm2', T + " Slightly wider framing, chest-up.", [r('s1-d24-gulp'), r('s1-d12-teacher')])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
