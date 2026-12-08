exec(open('/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad/mk10/gen_lunch.py').read().split("# seat gap")[0])
OP = ("OUTPAINT the first reference image: the sharp picture in the lower middle must stay EXACTLY as it is (same girl, same face and expression, pose, drink, table). "
      "Replace the blurry grey border around it (top, left and right) with a natural, sharp continuation of the same cafe interior in the same style and lighting — the upper wall, pendant lamps, ceiling, shelves on the left and the big windows with the street on the right — so the whole image becomes one seamless wider shot. "
      "The area above her head is empty cafe wall and window: nothing floating there, no other people. Square image.")
flash('p1-06-oishii-w', OP, [r('p1-06-oishii-cv'), r('p1-06-oishii'), r('c6-3girls')])
flash('p1-06-yui-forced-w', OP, [r('p1-06-yui-forced-cv'), r('p1-06-yui-forced'), r('c6-3girls')])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
