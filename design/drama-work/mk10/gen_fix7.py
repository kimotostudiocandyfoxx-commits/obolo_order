S='/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
exec(open(S+'/mk10/gen_lunch.py').read().split("# seat gap")[0])
E = "Edit the first reference image (same classroom, same camera, same style). Changes: (1) the wooden sliding door at the FRONT-RIGHT, next to the blackboard, is now slid WIDE OPEN, bright white corridor light pouring through the empty doorway onto the floor; (2) there are NO windows on the right wall, only the plain corridor-side wall with the door (windows stay on the left); (3) every seated student has turned their head toward that open door on the right, some leaning to look. No hooks, no drills."
flash('p1-01-door-i', E + NOBR, [r('p1-01-door-h'), r('s1-d21-doorway')])
flash('p1-01-door-j', E + " Camera a bit closer to the door so the open doorway is large in the frame." + NOBR, [r('p1-01-door-h'), r('s1-d21-doorway')])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids))
