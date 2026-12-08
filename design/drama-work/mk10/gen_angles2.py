exec(open('/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad/mk10/gen_lunch.py').read().split("# seat gap")[0])
ROOF = "on the sunny school rooftop at noon: green chain-link fence, concrete ledge, blue sky with big white clouds, the town beyond"
MIR = MI + ", sitting on the concrete ledge, wearing a floral knee-length skirt; her RIGHT leg below the knee is a silver spiral drill, her left foot wears one white sneaker"
MIE = MIR.replace("ROUND BLACK SUNGLASSES, ", "NO sunglasses (her bare kind eyes are visible), ")
RM = [P, r('p1-05-13b-eyes-k'), r('p1-05-04-sit-f'), r('ch-mikie-gear')]
RMS = [P, r('p1-05-12-mikie-front-f'), r('p1-05-04-sit-f'), r('ch-mikie-gear')]
SR = [r('ch-souta'), r('p1-05-03-souta-up'), r('bg-rooftop-noon-fence')]
CAFE = "in the same warm cafe as the references: booth seats, wooden table, big street windows, late-afternoon light"
MC = MI + ", sitting on a wooden chair across the table"
CR = [P, r('s7-24-mikiefront'), r('c6-sit-side'), r('ch-mikie-gear')]
YR2 = [r('ch-yui'), r('s7-27-soften'), r('c6-sit-side')]
DRINK2 = "a tall clear cup of pink-to-purple-to-blue layered frappe"
flash('p1-05-r06-profile', f"PROFILE CLOSE-UP, head and shoulders only, {ROOF}: {MIE} in exact side view facing left, looking at Souta (off-screen) with a quiet, warm, determined expression, wind moving her hair, bright sky and clouds behind. Only her, no legs visible.", RM)
flash('p1-05-r09-point', f"DRAMATIC CLOSE SHOT {ROOF}: {MIR}, leaning toward the camera; her LEFT arm ends in a chrome HOOK instead of a hand (no human hand on that arm), and she points the tip of the hook straight at the viewer, deadpan and cool, sunglasses on; the hook sharp in the foreground. Only her.", RMS)
flash('p1-05-r11-souta-smile', f"CLOSE-UP {ROOF}: {SO} alone, turned slightly to the side, looking at someone off-screen with a small, soft, accepting smile, relaxed. NOBODY else in the frame. No sunglasses.", SR)
flash('c6-r09-mikie-med-side', f"THREE-QUARTER MEDIUM SHOT {CAFE}: {MC}, leaning slightly forward over the table toward YUI, her chrome hook resting on the table, talking earnestly; at the right edge of the frame, the blurred shoulder and brown ponytail of Yui sitting on the booth seat across from her.", CR + [r('ch-yui')])
flash('p2-r08-host-stand', "MEDIUM SHOT at the judges' table under stage lights: JUDGE C (an East Asian man in his mid-40s, neatly parted black hair, navy suit, bright yellow tie) standing up BEHIND the long black table (the table in front of his waist), leaning forward, flustered, raising a microphone and blank cue cards, sweat on his forehead, calling out. Both feet on the floor behind the table. Only him.", [r('ch-judge-c'), r('p2-16-01-host'), r('bg-aud-table')])
flash('p2-r10-rina-stand', "MEDIUM SHOT at night outside a modern glass building entrance, wet pavement reflecting neon: RINA (20-year-old Japanese woman, dark brown high ponytail, white cropped top, open grey zip hoodie, black cargo pants, white sneakers, a bag on her shoulder) STANDING STILL, frozen mid-step, her head turned toward a stone pillar beside her, eyes wide, lips parted: '...agent?'. Only her.", [r('ch-rina'), r('p2-18-04s-rina'), r('p2-18-01-exit')])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids))
