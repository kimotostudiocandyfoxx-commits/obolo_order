"""Stage 2 (prepared only, NOT dispatched): build jobs-patterns.json for the pattern picks.  usage: python3 planet-disc-jobs-build.py <planet-discs dir> [picks.json]
picks.json = {"mercury":["P2"],"venus":["P2","P3"],...}; without it every planet x P1..P3 is written (24 jobs) and the owner's picks select ids to run."""
import sys,json
D=sys.argv[1];pats=json.load(open(__file__.rsplit('/',1)[0]+'/planet-patterns.json'))
picks=json.load(open(sys.argv[2])) if len(sys.argv)>2 else {p:['P1','P2','P3'] for p in pats}
ICON={'moon':'no icon (a plain moon: soft craters only)','mercury':'the pale music-note icon','venus':'the pale radio-waves (antenna arcs) icon','mars':'the pale film-strip icon','saturn':'the pale microphone icon','uranus':'the pale cube icon','neptune':'the pale gamepad icon','pluto':'the pale heart icon'}
FEAT={'moon':'a round moon with soft round craters and two or three paler crater patches',
 'mercury':'a round planet with a soft cream-sand swirl across the lower part like a shoreline and a lighter glow at the top left',
 'venus':'a round planet with soft pale swirling cloud streaks (cream curves) across it',
 'mars':'a round planet with a few darker soft patches (seas) and a paler cap at the top',
 'saturn':'a round planet with soft horizontal bands and its big tilted ring (cream and tan ring bands) fully visible, tip to tip',
 'uranus':'a round planet with faint soft bands and its thin pale tilted ring fully visible, tip to tip; the inside of the ring (between the ring and the planet) is plain see-through background, never white paper',
 'neptune':'a round planet with soft wavy bands and a few thin pale cloud streaks',
 'pluto':'a round planet with a soft paler heart-shaped region and gentle mottling'}
EN={'moon':{'P1':'the colours of the app\'s moon: pale blue-grey with very soft cream highlands','P2':'soft grey darker maria patches with cream highlands as bands','P3':'clearer grey maria with cream highlands, still soft'},
 'mercury':{'P1':'a rich sea-teal with a sand-tan shoreline swirl','P2':'grey-brown land patches alternating with teal sea, tan swirl','P3':'mostly soft grey-brown and tan with only a small teal accent band'},
 'venus':{'P1':'apricot orange with cream cloud swirls','P2':'orange swirls and pale yellow-cream cloud bands','P3':'pale lemon-cream clouds dominant with orange only in the shadows'},
 'mars':{'P1':'sakura pink with slightly redder-brown darker patches','P2':'rose-tinted rust with pale cream polar cap','P3':'rust red-orange dominant with a whitish polar cap'},
 'saturn':{'P1':'lemon-leaning butter yellow with cream bands','P2':'butter with golden bands, tan ring','P3':'golden-brown gold dominant with pale cream bands'},
 'uranus':{'P1':'ice blue with faint paler bands','P2':'ice blue leaning aqua','P3':'pale cyan to aqua-mint ice'},
 'neptune':{'P1':'soft indigo, light and airy','P2':'indigo and azure bands with white cloud streaks','P3':'cobalt-azure with white cloud streaks'}}
EN['pluto']={'P1':'lilac with a cream heart region','P2':'lilac-mauve with a cream heart region','P3':'cream-tan dominant with reddish-brown shadows and a pale heart, lilac only at the rim'}
COMMON=("The reference picture is one of the owner's cute, deformed, hand-painted watercolour planet discs for a soft, gentle app: a soft watercolour wash with visible paper grain, gentle pastel bands, a thin hand-drawn brown outline around the body and one small pale icon on the planet. "
"Redraw it as ONE clean, complete, uncropped asset in exactly the same style, pose and composition, with the colours given below. "
"STRICTLY: NO orbit line, NO dashed line, NO small moon, NO satellite, NO dots, NO sparkles, NO stars around the planet; only the planet body with its icon and brown outline (plus its ring if it has one: the ring is part of the planet). "
"FRAMING: the whole object is completely inside the picture with a generous empty margin of at least 10 percent of the picture width on every side; nothing touches or crosses the picture edge; the object is centred. "
"COLOUR MOOD: light, airy, gentle pastel watercolour; medium-light values; the hex colours given are the MOST saturated and darkest they may get; do not make the colours deeper, stronger, more vivid or darker than those hex values. ")
TAIL="BACKGROUND: fully transparent background (alpha); nothing behind the object, no shadow, no glow. No text, no letters, no logo, no watermark."
jobs=[]
for pl,cfg in pats.items():
    for pn in picks.get(pl,[]):
        c=cfg[pn];hexes=f"darkest band {c['dark']}, main body {c['mid']}, lightest band {c['light']}"+(f", one accent band {c['accent']}" if c.get('accent') else '')
        jobs.append({"id":f"{pl.upper()}_{pn}","ref":f"{D}/refs/pat-{pl}-{pn}.webp","bg":"transparent",
         "prompt":COMMON+f"SUBJECT: {FEAT[pl]}; {ICON[pl]}. COLOURS ({EN[pl][pn]}): {hexes}. "+TAIL})
json.dump(jobs,open(f'{D}/jobs-patterns.json','w'),indent=1,ensure_ascii=False);print(len(jobs),'jobs')
