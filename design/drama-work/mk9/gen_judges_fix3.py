S='/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
exec(open(S+'/mk10/gen_lunch.py').read().split("# seat gap")[0])
A = "JUDGE A (70s man, slicked silver-white hair, tinted sunglasses, black double-breasted suit, black shirt, gold watch)"
Bj = "JUDGE B (40s man, black cap worn backwards, round black glasses, goatee, black blazer over a white T-shirt)"
C = "JUDGE C / host (40s man, neatly parted black hair, navy suit, bright yellow tie, holding a microphone)"
LAY = ("SEATING (always the same): the three judges sit side by side at ONE long black judges' table facing the stage; seen from the stage: JUDGE B on the LEFT, JUDGE A in the CENTER, JUDGE C on the RIGHT. "
       "Behind the judges there is NO other table and NO empty chairs: only the dark studio with spotlights, camera cranes and dim empty space. ")
def edge(who):
    return {'A': f"At the LEFT edge of the frame, the cut-off shoulder and arm of {Bj}, slightly blurred; at the RIGHT edge, the cut-off shoulder and arm of {C}, slightly blurred.",
            'B': f"At the RIGHT edge of the frame, the cut-off shoulder and arm of {A}, slightly blurred.",
            'C': f"At the LEFT edge of the frame, the cut-off shoulder and arm of {A}, slightly blurred."}[who]
CH = {'A': A, 'B': Bj, 'C': C}
REF = {'A': 'ch-judge-a', 'B': 'ch-judge-b', 'C': 'ch-judge-c'}
def fix(n, who, act):
    flash(f'p2-{n}-v4', f"Edit the first reference image: keep the same judge, pose, expression, camera framing and lighting style. {LAY}The judge is {CH[who]}: {act} {edge(who)} STRAIGHT-ON FRONTAL shot from the stage: NOBODY stands or sits between the camera and the judge; the neighbouring judge(s) sit at the SAME table at the SAME distance from the camera, side by side, only partly in frame at the edge. Remove any empty chairs or second table from the background.",
          [r(f'p2-{n}'), r(REF[who]), r('ch-judge-a'), r('ch-judge-b'), r('ch-judge-c')])
TB = [r('bg-aud-table'), r('ch-judge-a'), r('ch-judge-b'), r('ch-judge-c')]
fix('13-06-judgec', 'C', "seated, flustered and sweating, looking down at his card, microphone in hand. ONLY ONE other judge is visible: JUDGE A at the LEFT edge. The RIGHT side of the frame is empty dark studio (C sits at the right END of the table).")
fix('13-08e-judgeb', 'B', "seated at the long table, stunned, mouth open, hair blown back slightly by the sound. B sits at the LEFT END of the table, so the LEFT side of the frame is empty dark studio with NO chairs and NO desks; JUDGE A sits beside him at the right edge at the same distance.")
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids))
