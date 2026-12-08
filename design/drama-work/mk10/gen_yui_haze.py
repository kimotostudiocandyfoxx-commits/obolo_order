exec(open('/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad/mk10/gen_lunch.py').read().split("# seat gap")[0])
HZ = ("Edit the first reference image. Keep EVERYTHING exactly the same — the girl, her face, expression, pose, hair, uniform, the drink, the cafe and lighting. "
      "Add ONLY a thin, faint, semi-transparent wisp of dark grey-black smoke (like the smoke in the second reference, but much smaller and lighter) that starts just above the top of her head and slowly curls upward and drifts sideways out of the frame, like a quiet stream. "
      "It must NOT cover her face or hair; it stays in the empty space above her head. Subtle and eerie, not dramatic.")
for n in ['p1-06-oishii', 'p1-06-yui-forced']:
    flash(n + '-hz', HZ, [r(n), r('p1-04-haze-watch')])
    flash(n + '-hz2', HZ + " Slightly more visible, with two thin strands twisting together.", [r(n), r('p1-04-haze-watch')])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
