"""round 4: four more Moon patterns echoing the plaza's lavender quilted floor.  usage: python3 planet-disc-round4.py <planet-discs dir>"""
import sys,json
D=sys.argv[1];byid={j['id']:j for j in json.load(open(f'{D}/jobs-round2.json'))}
COMMON=byid['MOON_MA']['prompt'].split('SUBJECT:')[0];TAIL='BACKGROUND:'+byid['MOON_MA']['prompt'].split('BACKGROUND:')[1]
PALE=' It must read as a pale moon (not lilac, not purple, not blue like Uranus), light airy pastel watercolour. No icon, no text.'
S={
'MOON_MC':'a mostly pale grey moon (#DDE0E5) with five to seven larger soft cream rounded-square cells (#F6EBD4) as the maria (like quilted cushions), and one or two soft crater rings; thin dashed lavender stitching (#B7A0D6) around some of the cells only.',
'MOON_MD':'a lavender-grey moon (#D9D6E3, grey with only a hint of lavender) with a quilted pattern only on one half, the lit side (the upper left half): cream rounded-square cells (#F6EBD4) outlined by dashed lavender stitches (#B7A0D6); the other half is plain soft watercolour with simple soft craters and no quilting.',
'MOON_ME':'a pearly cream-white moon (#F3EEE4) with a few cushion-like puffy craters (soft raised crater rings, as if padded and stuffed like a pillow), and a thin dashed crescent line (#B7A0D6) near one edge, running inside the disc along its rim.',
'MOON_MF':'a pale blue-grey moon (#E0E4EA) with sparse tiny stitch crosses (small lavender x-stitches #B7A0D6) and a few scattered small cream patches (#F6EBD4) like quilt patches, some round and some square; softer and more minimal than a full quilt.'}
jobs=[{"id":k,"ref":f"{D}/refs/r4-moon-base.webp","bg":"transparent","prompt":COMMON+"SUBJECT: "+v+PALE+" "+TAIL} for k,v in S.items()]
json.dump(jobs,open(f'{D}/jobs-round4.json','w'),indent=1,ensure_ascii=False);print(len(jobs))
