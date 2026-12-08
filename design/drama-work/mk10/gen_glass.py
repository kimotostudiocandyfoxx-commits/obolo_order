S='/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
exec(open(S+'/mk10/gen_lunch.py').read().split("# seat gap")[0])
MIE = MI.replace("ROUND BLACK SUNGLASSES, ", "NO sunglasses on her face (her bare eyes visible, kind and calm), ")
flash('p1-05-r03-two-c', f"Edit the first reference image (same rooftop, same two people sitting side by side, same framing and style): {MIE} is NOT wearing sunglasses; the round black sunglasses dangle from the tip of her chrome HOOK (her left arm), which she holds out toward {SO}, offering them with a quiet look; her RIGHT forearm is the thick gunmetal GATLING gauntlet resting on her lap. No human hands on Mikie. Souta looks at the sunglasses, puzzled. Souta wears no sunglasses.", [P, r('p1-05-r03-two'), r('p1-05-13b-eyes-k'), r('ch-souta')])
q['only'] = ids + ['mikiemv/d/p2-12-05c-cards-v2']; q['redo'] = q['only']
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids))
