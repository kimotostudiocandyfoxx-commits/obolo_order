S='/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
exec(open(S+'/mk10/gen_lunch.py').read().split("# seat gap")[0])
HW = f"MEDIUM SHOT at lunch break in a classroom, two neighbouring desks SIDE BY SIDE in the same row: on the left desk, {SO} slumped, scrolling his glowing smartphone with a dull, glazed face, a thick dark grey smoky HAZE swelling and swirling above his head. At the desk RIGHT NEXT TO HIM on the right, {MI} sitting at her own desk, body facing forward, only her eyes turned sideways, glancing at the haze above his head through her sunglasses, deadpan. Both seated. Other students blurred in the background. {SHOULDER}"
flash('p1-04-haze-side', HW, RS + [r('p1-04-haze-watch')])
flash('p1-04-haze-side-b', HW + " Camera slightly lower, from the front of the two desks.", RS + [r('p1-04-haze-watch')])
BK = f"OVER-THE-SHOULDER SHOT from behind two seated students in a Japanese high school classroom, morning light: in the LEFT foreground, the back of the head and shoulders of YUI (brown high ponytail, navy blazer), seated at her desk; in the RIGHT foreground, the back of the head and shoulders of SOUTA (messy black hair, navy blazer), seated at his desk. Both seen only from behind, slightly out of focus. Between them, in sharp focus at the front of the room, {MI} standing behind the wooden teacher's lectern on the platform in front of the green chalkboard, hands on the lectern, facing the class, sunglasses on, imposing and calm, as the new transfer student. Rows of other students between. {SHOULDER}"
flash('s1-d22c-backs', BK, RS + [r('s1-d12-teacher')])
flash('s1-d22c-backs-b', BK + " Slightly wider, more of the classroom visible.", RS + [r('s1-d12-teacher')])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids))
