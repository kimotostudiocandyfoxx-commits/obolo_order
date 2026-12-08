S='/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
exec(open(S+'/mk10/gen_lunch.py').read().split("# seat gap")[0])
MB = "MONBAN, the gatekeeper from the reference: a tall figure in a long BLACK HOODED ROBE embroidered with fine muted-gold sacred-geometry patterns, the hood deep and shadowed, face hidden in darkness, black gloves"
GATE = "the HEADQUARTERS GATE from the reference: a colossal dark gothic stone gate with tall spires and a large circular emblem crowning the arch"
MOOD = "Mood: eerie yet mystical — NOT bright or sparkly: cold dim moonlight, deep blue-black shadows, drifting night fog, only a faint muted golden glow seeping through the gate and from the embroidery. Anime illustration style matching the rest of the drama."
ENV = "a silver envelope sealed with a dark wax seal"
flash('p2-19-09-gate-back', f"WIDE SHOT from behind: {MB}, seen ONLY from the back, standing alone before {GATE}, the gate closed. ABSOLUTELY NO TEXT, no letters, no words, no signs anywhere on the gate or in the image. {MOOD}", [r('p2-19-09-gate-back'), r('day1-gate-back'), r('day1-monban')])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids))
