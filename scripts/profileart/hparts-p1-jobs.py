#!/usr/bin/env python3
"""P1 production jobs for the human parts maker: appends the P1 part list to hparts-jobs.json (idempotent) and raises the total cap.
usage: python3 scripts/profileart/hparts-p1-jobs.py   (free; the paid run is the dispatch-only workflow)"""
import json, os
F = 'scripts/profileart/hparts-jobs.json'
j = json.load(open(F))
KEEP = "Keep EVERYTHING else exactly as it is: the same round {head} head shape, the round gold-rimmed black sunglasses, the omega-shaped smile, the soft pink cheeks, the yellow hooded robe, trim, clasp and tassels, the plain cream background, the same framing and scale and the same soft felt-like gouache and fine pencil drawing style. "
TAIL = " Nothing may cover the sunglasses or the omega mouth. No ears anywhere. No text, no glow, no blur."
BROWN = "The new part is drawn in ONE flat even mid-brown colour (about #6b4a32) with a soft felt texture and fine pencil strands, NO strong highlights, NO shine, NO colour gradients, NO grey, NO photographic look."
CLOTH = "The cloth is ONE flat even mid warm grey colour (about #8a8580) with a soft felt texture, a plain weave, soft shading only in the folds, NO pattern, NO strong highlights, NO shine, NO photographic look."
def hair(desc): return f"Edit this picture. Add ONLY this to the character: {desc} " + KEEP.format(head='bald-looking') + BROWN + TAIL
def beard(desc): return f"Edit this picture. Add ONLY this to the character: {desc} the head stays bald with no hair on top. " + KEEP.format(head='bald-looking') + BROWN + TAIL
def cover(desc): return f"Edit this picture. Add ONLY this to the character: {desc} " + KEEP.format(head='') .replace('round  head','round head') + CLOTH + TAIL
NEW = {
 # --- hairstyles (16 new) ---
 'hair-bob': (hair, "a chin-length bob haircut: smooth rounded hair with a straight fringe (bangs) above the sunglasses, the sides curve inwards just under the jaw, the ends stay above the shoulders; the whole top and back of the head is covered."),
 'hair-ponytail': (hair, "a high ponytail: the hair is pulled smoothly up and back from a short side-swept fringe above the sunglasses, tied with a small hair tie on top of the back of the head, and one thick ponytail hangs down behind to the shoulder (it may be seen next to the neck); the whole top of the head is covered."),
 'hair-bun': (hair, "a neat round hair bun on top of the head (a top knot): the hair is pulled smoothly up from a small clean hairline above the sunglasses and wound into one big round bun at the very top centre of the head; the sides of the head are covered by smooth hair."),
 'hair-twintails': (hair, "twin tails (two high pigtails): a short fringe above the sunglasses, a centre parting, and two thick pigtails tied with small hair ties high on each side of the head that hang down past the jaw to the shoulders on both sides of the face."),
 'hair-wavy': (hair, "soft wavy shoulder-length hair with a side parting: loose waves frame the face and fall to the shoulders on both sides, a gentle swept fringe above one side of the sunglasses; the whole top of the head is covered."),
 'hair-twists': (hair, "two-strand twists: many short thick rope twists of hair all over the head, each about as long as a finger, standing out and falling to chin length around the face, with a neat hairline above the sunglasses; textured and rounded."),
 'hair-boxbraids': (hair, "long box braids: many thin neat braids hanging from a centre parting, the braids frame the face on both sides and hang down past the shoulders to the chest in front of the robe, the hairline above the sunglasses is neat; the whole top of the head is covered."),
 'hair-locs': (hair, "locs (dreadlocks): many thick rope-like locs hanging from the head, the locs fall around the face and down to the shoulders and chest, some locs tied back on top, a neat hairline above the sunglasses; textured and hand-made looking."),
 'hair-cornrows': (hair, "cornrows: the hair braided flat against the scalp in neat parallel rows running from the forehead hairline above the sunglasses back over the top of the head, the rows end in a few short braid tails at the back that rest at the neck; the head shape stays close to the scalp."),
 'hair-undercut': (hair, "an undercut hairstyle: the sides and back of the head are shaved very short (a thin even stubble), the top has longer hair swept up and back with a short quiff above the sunglasses."),
 'hair-buzz': (hair, "a buzz cut: very short even hair all over the head, a thin soft layer like a velvet cap with a neat hairline above the sunglasses and on the temples."),
 'hair-fade': (hair, "a tapered fade haircut: the sides and back fade from skin to short hair, the top has a short flat neat layer of tight short curls with a sharp straight hairline above the sunglasses."),
 'hair-elder': (hair, "thin short hair of an elderly person: a clearly visible band of short neat hair running around the sides and the back of the head from above the ears to the neck, a receding hairline above the sunglasses and a thin wispy layer of short hair combed over the top, so about half of the scalp is still covered."),
 'hair-pixie': (hair, "a pixie cut: short soft layered hair with a wispy side-swept fringe above the sunglasses, short sides that cover the temples and end above the neck, textured feathery top."),
 'hair-puffs': (hair, "two big round afro puffs: the hair is pulled up into two soft round puffs of tight curls, one high on each side of the head, about as big as the head's sides, with a neat hairline above the sunglasses and smooth hair between the puffs."),
 'hair-spacebuns': (hair, "space buns: two small round hair buns high on the top of the head, one on each side of a centre parting, smooth hair pulled up from a short fringe above the sunglasses; the sides of the head are covered by smooth hair."),
 # --- beards (7 new) ---
 'beard-stubble': (beard, "a short dense stubble beard (five o'clock shadow): a clearly visible, solid, even mid-brown shaded layer of short whiskers covering the lower cheeks, jaw line and chin and the upper lip area, drawn as a dense flat shadow of tiny hairs (not sparse dots), ending below the pink cheeks; the omega mouth stays completely visible with a small clear skin space around it."),
 'beard-goatee': (beard, "a goatee: a small neat beard patch on the chin only, with a thin moustache that joins it around the mouth like a ring, leaving the cheeks bare; the omega mouth stays visible and uncovered."),
 'beard-moustache': (beard, "a plain thick moustache only: one neat moustache above the mouth, over the upper lip, about as wide as the mouth; nothing on the chin or cheeks; the omega mouth stays visible and uncovered below it."),
 'beard-handlebar': (beard, "a handlebar moustache only: a long moustache above the mouth with the ends curled up into two neat round curls at the sides, nothing on the chin or cheeks; the omega mouth stays visible and uncovered below it."),
 'beard-long': (beard, "a long full beard: a thick beard that covers the lower cheeks and the chin and hangs down in front of the neck and the upper chest in a rounded shape, the moustache part sits above the mouth, the omega mouth stays visible with a small clear skin space around it."),
 'beard-chinstrap': (beard, "a chin strap beard: a thin neat band of beard that follows the jaw line from the ear area along the jaw to the chin, about one finger wide, and nothing on the cheeks or above the mouth; the omega mouth stays visible."),
 'beard-mutton': (beard, "mutton chop sideburns joined by a moustache: wide full sideburns down the sides of the face to the jaw line, joined to a thick moustache above the mouth, the chin stays bare; the omega mouth stays visible and uncovered."),
 # --- coverings (6 new) ---
 'cover-beanie': (cover, "a knitted beanie hat: a soft ribbed knit hat with a folded rolled cuff, pulled down over the whole top and sides of the head to just above the sunglasses and to the temples, rounded slightly slouchy top, plain without a pom-pom; the face stays fully visible."),
 'cover-beret': (cover, "a soft felt beret: a flat round beret sitting tilted on the top of the head, covering the top and sides of the head to the forehead line above the sunglasses, with a small stalk on the top; the face stays fully visible."),
 'cover-bandana': (cover, "a bandana headscarf tied over the hair: a triangular cotton scarf wrapped over the whole top of the head with the front edge on the forehead just above the sunglasses and a flat knot at the back and a small tail of cloth at the nape; the face stays fully visible. The head, the face and the robe must stay exactly the same size and in exactly the same place as in the picture (do not zoom, shift or shrink anything)."),
 'cover-skullcap': (cover, "a small round skullcap (like a kippah or kufi): a close-fitting round skullcap shaped like a low dome that sits on the crown of the head, about half as wide as the head and clearly visible from the front, with a neat edge; the rest of the head stays bald and the face stays fully visible. The head must stay exactly the same size and in exactly the same place as in the picture."),
 'cover-headband': (cover, "a wide fabric headband: a flat wide band of cloth that goes around the head across the forehead above the sunglasses and over the top, about three fingers wide, with a small flat knot on one side; the rest of the head stays bald and the face stays fully visible."),
 'cover-cap': (cover, "a baseball cap: a rounded cap with a short curved brim at the front that sits above the sunglasses on the forehead, covering the whole top of the head, a small button on top, plain without any logo; the brim must not cover the sunglasses; the face stays fully visible."),
}
import sys
REGEN = set(sys.argv[1:])
j['jobs'] = [x for x in j['jobs'] if x['id'] not in REGEN]
have = {x['id'] for x in j['jobs']}
for k, (fn, d) in NEW.items():
    if k in have: continue
    j['jobs'].append({'id': k, 'input': 'design/concepts/moon/profile-art/hparts-in-base.webp', 'quality': 'medium', 'size': [1024, 1024], 'estYen': 3.6, 'prompt': fn(d)})
j['totalCapYen'] = 576.88
j['note'] = 'E1 + P1 human parts. OWNER APPROVAL (2026-12-27): P1 production GO, +500 yen of NEW money on top of the 76.88 already spent => total cap 576.88 (own ledger spent-hparts.json). Every job is one edit of a 1024x1024 head crop (real price ~9.6 yen at high). Batches of ~8 per run, per-run cap via max_yen, explicit ids.'
json.dump(j, open(F, 'w'), indent=1)
print(len(j['jobs']), 'jobs')
