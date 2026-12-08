exec(open('/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad/mk10/gen_lunch.py').read().split("# seat gap")[0])
RM = ("Redraw the first reference image with the camera pulled back a little: the SAME girl, same face, same expression, same pose, same hair, uniform, hands{x}, same cafe, same lighting and style. "
      "Frame her as a medium shot from the waist up, placed in the LOWER part of the frame, so that the TOP 40 PERCENT of the image above her head is open empty space showing the cafe wall, pendant lamps and window behind. Nothing floating above her head. Square image.")
flash('p1-06-oishii-r', RM.format(x=' and the pink-to-blue layered frappe drink'), [r('p1-06-oishii'), r('ch-yui')])
flash('p1-06-yui-forced-r', RM.format(x=' resting on the table'), [r('p1-06-yui-forced'), r('ch-yui')])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
