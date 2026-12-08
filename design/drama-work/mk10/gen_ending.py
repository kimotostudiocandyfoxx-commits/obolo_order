S='/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad'
exec(open(S+'/mk10/gen_lunch.py').read().split("# seat gap")[0])
YP = "YUI (the girl from the reference: brown ponytail, wearing pastel pajamas at home)"
SP = "SOUTA (the boy from the reference: messy black hair, wearing a grey T-shirt at home)"
ENV = "a silver envelope sealed with a dark wax seal"
YR = [r('ch-yui'), r('s11-10-open')]
flash('p1-08-yui-desk', f"MEDIUM SHOT in a girl's bedroom at night, warm desk lamp: {YP} sitting at her desk, holding {ENV} in both hands, staring at it thoughtfully, a sketchbook on the desk.{NOBR}", YR)
flash('p1-08-yui-tv', f"MEDIUM SHOT in a girl's bedroom at night: {YP} sitting on her bed, pointing a TV remote at a small TV across the room; the TV screen is just turning on, bright stage lights glowing on the screen, light on her face; {ENV} on the bed beside her.{NOBR}", YR)
flash('p2-19-02-yui-tvoff', f"MEDIUM CLOSE SHOT in a dark girl's bedroom at night: {YP}, the TV behind her just switched off (dark screen), remote lowered in one hand, gazing intently at {ENV} held in her other hand, lit softly by a desk lamp, serious, curious.{NOBR}", YR)
flash('p2-19-04-souta-haze', f"MEDIUM SHOT in a dark boy's bedroom at night: {SP} sitting on the edge of his bed, staring down at {ENV} in his hands with a dull, resigned face; a thick dark grey smoky HAZE swelling and swirling above his head.{NOBR}", [r('ch-souta'), r('p1-08-bed'), r('p1-04-haze-watch')])
flash('p2-19-05-souta-leave', f"WIDE SHOT of a dark boy's bedroom at night: in the foreground, a metal trash bin with {ENV} sticking out of the crumpled paper; in the background, {SP} seen from behind, walking out through the open bedroom door into a dim hallway, shoulders slumped.{NOBR}", [r('ch-souta'), r('p1-08-trash'), r('p1-08-bed')])
flash('p2-19-06-trash-glow', f"CLOSE-UP of a metal trash bin in a dark bedroom at night: {ENV} inside it begins to glow with a mysterious soft silver-blue light, its edges dissolving into shimmering floating particles of light. Magical, quiet.{NOBR}", [r('p1-08-trash')])
flash('p2-19-07-light-sky', f"WIDE NIGHT SHOT of a quiet Japanese residential town: a single streak of silver light shoots out of a lit bedroom window of a house and flies up in a graceful arc into the starry night sky, leaving a sparkling trail.{NOBR}", [r('p1-08-trash')])
GK = "a mysterious GATEKEEPER (tall man, long dark coat with fine silver trim, black leather gloves)"
flash('p2-19-08-gate-hand', f"CLOSE-UP of the gloved hand of {GK}, palm up; {ENV} materializes out of swirling silver light particles, landing in his palm. Background: a colossal ornate dark iron gate at night, blurred, faint fog. His face is NOT visible, only the hand and coat sleeve.{NOBR}", [r('p1-08-trash')])
flash('p2-19-09-gate-back', f"WIDE SHOT from behind: {GK}, seen ONLY from the back, standing alone in front of a colossal mysterious headquarters building with a giant ornate iron gate, faint silver light glowing from inside, night fog, holding {ENV} at his side. Epic, quiet, mysterious.{NOBR}", [r('p1-08-trash')])
flash('p2-19-10-gate-vanish', f"CLOSE-UP of the gloved hand of {GK} holding up {ENV}; the envelope glows brightly silver and dissolves into a stream of sparkling particles flying upward into the night sky. Face NOT visible.{NOBR}", [r('p1-08-trash')])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids))
