exec(open('/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad/mk10/gen_lunch.py').read().split("# seat gap")[0])
flash('c6-leave-g', "Edit the first reference image. Keep EVERYTHING the same — Yui sitting in the CENTER of the booth seat exactly where she is, smiling and waving, the table, the two chairs, the cafe, the window and lighting. "
      "Change only the two friends: the friend on the right is no longer near the window; BOTH friends walk away together toward the LEFT edge of the frame (toward the counter and the exit), one behind the other, glancing back over their shoulders and waving, each carrying her own drink cup and school bag. "
      "The right side near the windows is empty. Only Yui's one drink cup remains on the table, in front of her.", [r('c6-leave'), r('c6-yui-alone')])
RIN = "RINA (the young woman from the reference: dark brown high ponytail, white cropped top, open grey zip hoodie, black cargo pants, white sneakers)"
flash('p2-10-01-wide', "Edit the first reference image. Keep the stage, the LED wall, the lights, the spotlight circle and RINA singing and dancing exactly. "
      "Change ONLY the blurred foreground: the backs of the heads and shoulders of THREE MEN sitting at the judges' table — on the left a man wearing a black cap backwards and a black blazer, in the middle a man with slicked-back SILVER hair in a black suit, on the right a man with short neatly parted black hair in a navy suit. No long hair, no women in the foreground. Their microphones and papers on the table.", [r('p2-10-01-wide'), r('ch-judge-a'), r('ch-judge-b'), r('ch-judge-c')])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
