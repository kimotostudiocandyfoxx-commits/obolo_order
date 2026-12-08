S='/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
exec(open(S+'/mk10/gen_lunch.py').read().split("# seat gap")[0])
flash('p1-05-r03-hook-b', "Edit the first reference image (same boy, same hook, same framing and style). Fix the sunglasses: they must physically HANG FROM the hook — one temple arm of the round black sunglasses is looped over the curved tip of the chrome hook, and the glasses dangle straight down just below the hook tip, touching it. They must not float in the air. Move the hook a bit lower and more toward the boy so the hanging glasses are right in front of his chest at eye-line of his gaze.", [r('p1-05-r03-hook')])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids))
