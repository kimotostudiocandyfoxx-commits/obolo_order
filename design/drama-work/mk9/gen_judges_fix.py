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
    flash(f'p2-{n}-v2', f"Edit the first reference image: keep the same judge, pose, expression, camera framing and lighting style. {LAY}The judge is {CH[who]}: {act} {edge(who)} Remove any empty chairs or second table from the background.",
          [r(f'p2-{n}'), r(REF[who]), r('ch-judge-a'), r('ch-judge-b'), r('ch-judge-c')])
fix('10-05-judgeb', 'B', "seated at the table, smiling warmly, praising.")
fix('10-07-judgea', 'A', "seated at the table, arms crossed, stern nod.")
fix('10-08-judgec', 'C', "seated at the table, smiling, speaking into the microphone, a card in hand.")
fix('11-04-call', 'C', "seated at the table, turned slightly, calling the next contestant into the microphone.")
fix('12-05b-judgea', 'A', "seated, mouth open in shock.")
fix('13-02-angry', 'A', "seated, leaning forward, pointing angrily at the stage, shouting.")
fix('13-04-judgeb', 'B', "seated, adjusting his glasses, intrigued, thinking.")
fix('13-08e-judgeb', 'B', "seated, stunned, mouth open, hair blown back slightly by the sound.")
fix('13-06-judgec', 'C', "seated, flustered, looking down at his card, microphone in hand.")
fix('13-08a-judgea', 'A', "seated, pushed back in his chair by a blast of sound, hair and tie blown back.")
fix('16-01-host', 'C', "seated, astonished, asking into the microphone, card in other hand.")
fix('14-10-judgea-rant', 'A', "half standing at the table, both hands on it, ranting furiously.")
fix('14-11-judgeb-plead', 'B', "seated, both palms up, pleading.")
fix('r07-judgea-slam', 'A', "standing up at his seat behind the table, slamming both hands on it, papers flying, shouting.")
fix('16-03c-judgec', 'C', "seated, clutching his head with both hands in dismay.")
fix('17-08-judgeb-no', 'B', "seated, eyes closed, slowly shaking his head with a bitter little smile.")
TB = [r('bg-aud-table'), r('ch-judge-a'), r('ch-judge-b'), r('ch-judge-c')]
flash('p2-13-08c-papers-v2', f"WIDE SHOT from the stage toward the long black judges' table under spotlights: all three judges seated at it — {Bj} on the LEFT, {A} in the CENTER, {C} on the RIGHT — blasted back in their chairs by a shockwave of sound, hair and ties blown back, papers and cue cards flying into the air, a water bottle tipping over. Behind them only the dark studio with spotlights and camera cranes, no other furniture.", TB + [r('p2-13-08c-papers')])
flash('p2-r08-host-stand-v2', f"MEDIUM-WIDE SHOT from the stage toward the long black judges' table: {C} has jumped up from his seat on the RIGHT end, standing BEHIND the table (table in front of his waist), flustered, raising the microphone and calling out; beside him {A} (center) and {Bj} (left) remain seated, A grim, B stunned. Behind them only the dark studio with spotlights and camera cranes.", TB + [r('p2-r08-host-stand')])
flash('p2-17-02-announce-v2', f"MEDIUM SHOT from the stage toward the judges' table: {C} standing up BEHIND the table at his seat on the RIGHT end, holding the microphone and a result card, announcing with a composed smile; at the left of the frame, {A} seated, stiff and frozen, partly visible. Behind them only the dark studio with spotlights and camera cranes, no other table.", TB + [r('p2-17-02-announce')])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids))
