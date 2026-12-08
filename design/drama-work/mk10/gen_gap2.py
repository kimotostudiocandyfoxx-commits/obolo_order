src = open('/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad/mk10/gen_flash_crowd.py').read()
exec(src.split("flash('p1-04-class-fog'")[0])
ids.clear()
G = ("Edit the first reference image. Keep the classroom, the seated classmates in the back, SOUTA on the LEFT and YUI on the RIGHT, their faces, uniforms and lighting the same. "
     "Change: slide their two desks APART so there is a clear empty GAP between the two desks, about one shoulder-width wide, with the floor visible down the gap. "
     "Remove the chrome hook. Instead, from the lower-LEFT foreground, the thick gunmetal multi-barrel GATLING GUN gauntlet (exactly like the gatling in the second reference, worn on an arm that is off-screen) "
     "reaches into frame and its barrels POINT straight at the empty gap between the two desks. Souta and Yui both glance down at the gap, stiff and uneasy. No other weapon anywhere.")
flash('p1-03-gap-g', G, [r('p1-03-gap'), r('ch-mikie-gear'), r('ch-souta'), r('ch-yui')])
flash('p1-03-gap-g2', G + " Camera slightly lower and wider so both desks and the whole gap are clearly visible.", [r('p1-03-gap'), r('ch-mikie-gear'), r('ch-souta'), r('ch-yui')])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
