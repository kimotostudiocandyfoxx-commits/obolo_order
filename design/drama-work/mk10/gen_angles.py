exec(open('/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad/mk10/gen_lunch.py').read().split("# seat gap")[0])
ROOF = "on the sunny school rooftop at noon: green chain-link fence, concrete ledge, blue sky with big white clouds, the town beyond"
MIR = MI + ", sitting on the concrete ledge, wearing a floral knee-length skirt; her RIGHT leg below the knee is a silver spiral drill, her left foot wears one white sneaker"
MIE = MIR.replace("ROUND BLACK SUNGLASSES, ", "NO sunglasses (her bare kind eyes are visible), ")
RM = [P, r('p1-05-13b-eyes-k'), r('p1-05-04-sit-f'), r('ch-mikie-gear')]
RMS = [P, r('p1-05-12-mikie-front-f'), r('p1-05-04-sit-f'), r('ch-mikie-gear')]
SR = [r('ch-souta'), r('p1-05-03-souta-up'), r('bg-rooftop-noon-fence')]
# --- rooftop (sunglasses on)
flash('p1-05-r10-sky', f"LOW-ANGLE MEDIUM SHOT {ROOF}: {MIR}, seen from slightly below, she looks up at the sky, calm and dreamy, sunglasses reflecting the clouds. Only her.", RMS)
flash('p1-05-r09-point', f"DRAMATIC CLOSE SHOT {ROOF}: {MIR}, leaning toward the camera and pointing her chrome HOOK straight at the viewer (at Souta), deadpan and cool, sunglasses on; the hook in sharp focus in the foreground. Only her.", RMS)
flash('p1-05-r07-souta-side', f"MEDIUM SHOT {ROOF}: {SO} sitting on the ledge, seen from the side, scratching the back of his head awkwardly and glancing sideways, a little embarrassed. Only him.", SR)
# --- rooftop (sunglasses off)
flash('p1-05-r01-ots', f"OVER-THE-SHOULDER SHOT {ROOF}: in the blurred foreground the back of Souta's head and shoulder (messy black hair, navy blazer); facing him, in focus, {MIE}, looking straight at him, serious, wind in her hair.", RM + [r('ch-souta')])
flash('p1-05-r02-ecu', f"EXTREME CLOSE-UP {ROOF}: only the eyes and upper face of {MIE}, gentle but serious gaze, sunlight on her eyelashes, blue sky blurred behind. No sunglasses.", RM)
flash('p1-05-r03-two', f"SIDE-VIEW TWO-SHOT {ROOF}: {SO} and {MIE} sitting side by side on the ledge, seen from the side; she holds out a pair of ROUND BLACK SUNGLASSES to him with her chrome hook, he looks at them, puzzled.", RM + [r('ch-souta')])
flash('p1-05-r04-pov', f"POINT-OF-VIEW SHOT through dark sunglasses (slightly tinted, the round rims faintly visible at the edges) {ROOF}: {MIE} sits in front of the viewer, calmly explaining; behind her, over the whole town, thick black smoky haze swirls and flows like a river.", RM + [r('p1-05-14-city-fog')])
flash('p1-05-r05-backwide', f"WIDE SHOT FROM BEHIND {ROOF}: the backs of {SO} (now wearing round black sunglasses) and MIKIE (wavy shoulder-length black hair, navy blazer, gatling gauntlet on her right arm) sitting side by side on the ledge, small in the frame, looking out over the town where black smoky haze drifts over the rooftops.", [P, r('p1-05-04-sit-f'), r('ch-souta'), r('p1-05-14-city-fog')])
flash('p1-05-r06-profile', f"PROFILE CLOSE-UP {ROOF}: {MIE} in side view, looking at Souta (off-screen) with a quiet, warm, determined expression, wind moving her hair, bright sky behind.", RM)
flash('p1-05-r08-souta-cu', f"CLOSE-UP {ROOF}: {SO}, wide-eyed and blinking, mouth slightly open, '...agent?', confused. Only him. No sunglasses.", SR)
flash('p1-05-r11-souta-smile', f"CLOSE-UP {ROOF}: {SO} looking at the woman beside him (off-screen) with a small, soft, accepting smile, relaxed, as if he half expected it. Only him. No sunglasses.", SR)
# --- cafe (Mikie sits on the chair across from Yui; sunglasses on)
CAFE = "in the same warm cafe as the references: booth seats, wooden table, big street windows, late-afternoon light"
MC = MI + ", sitting on a wooden chair across the table"
CR = [P, r('s7-24-mikiefront'), r('c6-sit-side'), r('ch-mikie-gear')]
YR2 = [r('ch-yui'), r('s7-27-soften'), r('c6-sit-side')]
DRINK2 = "a tall clear cup of pink-to-purple-to-blue layered frappe"
flash('c6-r01-ots-yui', f"OVER-THE-SHOULDER SHOT {CAFE}: the blurred back of Yui's head and ponytail in the foreground; facing her across the table, in focus, {MC}, speaking firmly but kindly.", CR + [r('ch-yui')])
flash('c6-r02-two-window', f"SIDE TWO-SHOT from the window side {CAFE}: {YU} on the booth seat and {MC}, facing each other across the table, {DRINK2} between them; Mikie asks gently, Yui looks up.", CR + YR2[:1])
flash('c6-r03-mikie-profile', f"PROFILE CLOSE-UP {CAFE}: {MC}, side view against the bright window, a faint mysterious smile, sunglasses on.", CR)
flash('c6-r04-low-drink', f"LOW ANGLE from table level {CAFE}: {DRINK2} large and blurred in the foreground; behind it, in focus, {MC}, speaking calmly.", CR)
flash('c6-r05-lens-reflect', f"EXTREME CLOSE-UP {CAFE}: one round black sunglasses lens of MIKIE fills most of the frame, part of her cheek and wavy black hair at the edge; in the glossy lens, a small clear reflection of YUI (brown ponytail, navy blazer) smiling softly.", [P, r('s7-26-lenses'), r('ch-yui')])
flash('c6-r06-yui-cup', f"CLOSE SHOT {CAFE}: {YU} looking down at {DRINK2} held in both hands, lips pressed, a little sulky and lonely.", YR2)
flash('c6-r07-ots-mikie', f"OVER-THE-SHOULDER SHOT {CAFE}: in the blurred foreground the shoulder and wavy black hair of Mikie (navy blazer, a gunmetal gatling gauntlet resting on the table); facing her, in focus, {YU} on the booth seat, head tilted, puzzled.", YR2 + [P])
flash('c6-r08-mikie-backcu', f"CLOSE-UP {CAFE}: {MI}, looking back over the tall shared booth backrest from the next booth, only her head and shoulders above the backrest, sunglasses on, matter-of-fact.", [P, r('c6-mikie-turn'), r('ch-mikie-gear')])
flash('c6-r09-mikie-med-side', f"THREE-QUARTER MEDIUM SHOT {CAFE}: {MC}, leaning slightly forward over the table, her chrome hook resting on the table, talking earnestly, the window light behind.", CR)
# --- MISAKO audition
MIS = ("MISAKO (a 98-year-old Japanese woman, same face as her reference: graceful elderly face, black hair with silver strands in a high bun, black cat-eye sunglasses with a thin gold rim, "
       "a long OVERSIZED deep wine-red wool coat worn open over a loose black knit top, long layered pearl necklaces, a small gold trumpet brooch; slim and small, upright, cool), both hands deep in her coat pockets")
MSR = [r('ch-misako-c2'), r('ch-misako-face'), r('p2-12-04-close-st')]
STG = "the glossy K-pop audition stage: black glossy floor, curved LED wall glowing deep blue and magenta, moving head lights, haze"
flash('p2-r01-overjudges', f"WIDE SHOT from behind the judges' table: the backs of three men's heads in the dark foreground (a backwards black cap on the left, slicked-back silver hair in the middle, neat black hair on the right); far ahead on {STG}, {MIS} stands small and alone in a white spotlight, speaking.", MSR + [r('p2-10-01-wide')])
flash('p2-r02-walk-profile', f"SIDE-VIEW FULL SHOT on {STG}: {MIS} walks slowly across the stage in profile, chin up, the long coat swaying, light beams crossing behind her. Only ONE woman.", MSR)
flash('p2-r03-lens', f"EXTREME CLOSE-UP: one black cat-eye sunglasses lens of MISAKO fills the frame, a bit of her silver-streaked hair and pearl necklace at the edge; in the glossy lens, a tiny reflection of three men at a long judges' table under stage lights.", MSR)
flash('p2-r04-high', f"HIGH-ANGLE SHOT from the lighting rig looking straight down onto {STG}: {MIS}, tiny, alone in a white spotlight circle on the huge black glossy floor, looking up toward the camera, light beams fanning around her. Only ONE woman.", MSR)
flash('p2-r05-lookback', f"MEDIUM SHOT FROM BEHIND on {STG}: {MIS} seen from the back, the wine-red coat and high bun, turning her head over her shoulder to look back at the camera with a cool, knowing look. Only ONE woman.", MSR + [r('p2-15-03-back-pk')])
flash('p2-r06-cheeky', f"THREE-QUARTER CLOSE-UP on {STG}: {MIS} with a cheeky little smile, head tilted down slightly, peering over the top of her sunglasses, pearls glinting. Only ONE woman.", MSR)
flash('p2-r07-judgea-slam', "LOW-ANGLE MEDIUM SHOT at the judges' table under stage lights: JUDGE A (a stern East Asian man in his early 70s, slicked-back silver hair, tinted brown glasses, black double-breasted suit, gold watch) has risen half out of his chair and slams both palms on the table, shouting furiously, papers jumping. Only him.", [r('ch-judge-a'), r('p2-14-10-judgea-rant'), r('bg-aud-table')])
flash('p2-r08-host-stand', "MEDIUM SHOT at the judges' table under stage lights: JUDGE C (an East Asian man in his mid-40s, neatly parted black hair, navy suit, bright yellow tie) jumps up from his chair, flustered, holding a microphone and blank cue cards, sweat on his forehead, calling out. Only him.", [r('ch-judge-c'), r('p2-16-01-host'), r('bg-aud-table')])
RIR = [r('ch-rina'), r('p2-17-05-resolve-st2')]
flash('p2-r09-rina-cu', f"CLOSE-UP, three-quarter side angle on {STG}: RINA (20-year-old Japanese woman, dark brown high ponytail, white cropped top, open grey zip hoodie, blank white contestant badge), eyes glistening with tears but determined, speaking honestly into the camera. Only her.", RIR)
flash('p2-r10-rina-stand', "MEDIUM SHOT at night outside a modern glass building entrance, wet pavement reflecting neon: RINA (20-year-old Japanese woman, dark brown high ponytail, white cropped top, open grey zip hoodie, black cargo pants, white sneakers, a bag on her shoulder) standing, turning toward a stone pillar, startled and wide-eyed. Only her.", [r('ch-rina'), r('p2-18-04s-rina'), r('p2-18-01-exit')])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids))
