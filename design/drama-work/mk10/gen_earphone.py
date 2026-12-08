src = open('/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad/mk10/gen_flash_crowd.py').read()
exec(src.split("flash('p1-04-class-fog'")[0])
ids.clear()
SO = "SOUTA (the boy from the reference: messy black hair, navy blazer, white shirt, red tie)"
flash('p1-04-earphones', f"MEDIUM CLOSE SHOT at lunch break in the classroom: {SO} sitting at his desk, quietly pressing a small white wireless earbud into his ear with one hand, eyes lowered, a lonely determined face; his smartphone in the other hand shows a simple music player screen with a play button and a waveform (no readable text). A thin dark haze above his head. Midday daylight, blurred classmates behind." + " No logos.", [r('ch-souta'), r('p1-04-sigh'), r('bg-class-lunch')])
flash('p1-05-01b-listen', f"MEDIUM SHOT on the sunny school rooftop at noon: {SO} sitting alone on the low concrete base of the green fence, white wireless earbuds in his ears, eyes closed, head tilted slightly back, listening to music with a small peaceful expression, smartphone resting on his knee, the blue sky with white clouds and the town beyond the fence, a light breeze in his hair. Nobody else.", [r('ch-souta'), r('p1-05-03-souta-up'), r('bg-rooftop-noon-fence')])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
