src = open('/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad/mk10/gen_flash_crowd.py').read()
exec(src.split("flash('p1-04-class-fog'")[0])
ids.clear()
flash('p1-05-18-souta-envelope', "MEDIUM CLOSE SHOT on the sunny school rooftop at noon: SOUTA (the boy from the first reference: messy black hair, navy blazer, white shirt, red tie) sitting alone by the green fence, now wearing ROUND BLACK SUNGLASSES (the same ones from the second reference), holding a shiny SILVER envelope in both hands and staring down at it, quiet and moved, lips slightly parted. Wind in his hair, blue sky with white clouds, the town beyond the fence. Nobody else. No letters on the envelope.", [r('ch-souta'), r('p1-05-13-glasses-crop'), r('p1-05-16-envelope'), r('bg-rooftop-noon-fence')])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
