exec(open('/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad/mk10/gen_lunch.py').read().split("# seat gap")[0])
OP = ("This image has a sharp picture in the lower middle and a blurry grey frame around it. Keep the sharp picture pixel-for-pixel in the SAME position and SAME size — do NOT zoom in, do NOT enlarge the girl. "
      "Only paint over the blurry grey frame: continue the cafe (upper wall, pendant lamps, ceiling, shelves on the left, big street windows on the right) seamlessly. The girl stays small in the lower part of the image with lots of empty wall above her head.")
flash('p1-06-yui-forced-w2', OP, [r('p1-06-yui-forced-cv')])
flash('p1-06-oishii-w2', OP, [r('p1-06-oishii-cv')])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
