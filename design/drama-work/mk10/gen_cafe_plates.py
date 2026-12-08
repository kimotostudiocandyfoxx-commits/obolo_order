src = open('/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad/mk10/gen_flash_crowd.py').read()
exec(src.split("flash('p1-04-class-fog'")[0])
ids.clear()
STY = "EMPTY cafe interior, NO PEOPLE at all, in exactly the same style, colours, early-evening golden light, teal leather booths, wooden tables, dark wooden chairs, big street window and coffee bar as the reference."
LAY = ("FIXED LAYOUT: one window-side BOOTH SEAT — a teal leather bench sofa with a HIGH backrest — and directly in front of it ONE square wooden table with a single central pedestal leg, "
       "and on the OTHER side of the table, facing the booth, TWO dark wooden chairs side by side. "
       "Directly BEHIND the booth's high backrest there is a SECOND identical booth facing the opposite way (the two booths are BACK TO BACK, sharing one tall backrest). The big street window runs along the RIGHT side.")
flash('bg-cafe-A', f"{STY} {LAY} CAMERA: eye level, FRONT VIEW looking straight at the booth seat across the table, the two wooden chairs in the near foreground with their backs to the camera on the left and right edges, the shared tall backrest and the top of the second booth visible behind.", [r('bg-cafe')])
flash('bg-cafe-A2', f"{STY} {LAY} CAMERA: eye level, FRONT VIEW looking straight at the booth seat across the table, slightly wider, the two wooden chairs in the near foreground with their backs to the camera on the left and right edges, the shared tall backrest and the top of the second booth visible behind.", [r('bg-cafe')])
flash('bg-cafe-S', f"{STY} {LAY} CAMERA: eye level, SIDE VIEW of the same table: the booth seat on the RIGHT side of the frame facing LEFT, the square table in the middle, ONE dark wooden chair on the LEFT side facing the booth, the big street window in the background.", [r('bg-cafe')])
flash('bg-cafe-B', f"{STY} {LAY} CAMERA: eye level, view from the booth seat looking ACROSS the table toward the two empty dark wooden chairs on the far side, the street window on the left, the coffee bar and the glass entrance door in the background.", [r('bg-cafe')])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
