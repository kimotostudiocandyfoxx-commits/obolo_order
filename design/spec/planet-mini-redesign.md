# Planet mini redesign: the member travels fused with ONE partner creature (proposal, 2026-12-16)

Context: the user loves the Mercury slime-jelly, the Venus cloud creature and the Saturn kororin (member fused with a cute living creature face); the Neptune shell sub and the Mars UFO now feel flat beside them. The user leans to pattern B with ONE shared face system: each member has ONE partner creature that changes its body per planet and travels with them everywhere.
Concept pictures: `design/style-ac/planetmini/r17/` (queue written, **not dispatched during R103**; about 70 yen). The lab system (`/lab/planet-mini`, `design/spec/planet-mini-3d.md`) stays: shared robe body, member head, head size gate, ears.

## Patterns
| | B: one partner, shape-shifts per planet (recommended) | C: mixed | D: member alone + small partner beside |
|---|---|---|---|
| Jupiter | rides a fluffy moth-butterfly form of the partner (ivory/gold wings) | member's own soft fairy wings (current) | member's fairy wings, tiny winged partner flies beside |
| Uranus | partner inflates into a balloon creature; member skips below holding its ribbon | balloon creature (creature reads best here) | balloons in hand, partner bobs beside |
| Mercury | sits sunk in the partner's slime-jelly form (current, loved) | same | jelly object without a face, partner beside |
| Venus | sits sunk in the partner's cloud form (current, loved) | same | cloud board, partner beside |
| Mars | the partner IS the UFO: saucer body, the glass dome is its face ("ムーフォー"); member chest-up in the cockpit | UFO object (current) | UFO object, partner beside |
| Neptune | partner is a hermit-clam shell creature that opens; member sits inside | shell sub object (current) | shell sub, partner beside |
| Pluto | one of the 3 new Pluto forms (below), member rides | book (with or without face) | book, partner beside |
| Saturn | home form: the kororin ball, member's head peeks over its top (built) | same | same |

Morph between forms (all patterns with a partner): the partner spins into a ribbon of red and cream ink brush strokes (no glow), its face staying visible in the middle, and unrolls as the next form. 0.6 s, code only (the same ink swirl as the minis3 transform). Picture: `r17/out/B-morph.webp` (3 frames).

## What changes in the system
| | B | C | D |
|---|---|---|---|
| face | ONE face decal for every form: dot eyes with a catch-light, blush, the kororin ω mouth; an expression atlas of about 6 states (happy, blink, wow, sleepy, carry-effort, cheer) painted once, shared by every member and form | the same, on the creature planets only | the same, on the small companion only |
| body physics | one squash-and-stretch rig on every creature form: scale about a pivot, hop, breathe, wobble; the rider follows the creature's top | same on creatures; objects keep their own motion | the companion hops beside; no rider fusion |
| rider fusion | seat or sink sockets per form (sink depth, hand grip points) | as now | none (the member's own pose sets) |
| per-member identity | the partner's colour comes from the member's robe colour (9 colours), recoloured by hue rotation in the shader (built for the Saturn ball: face, cream, blue stay); optional second tint for the swirl; no per-member generation | same | same |
| per planet, once | one creature form made from a locked icon: Tripo 4 views (about 47 + 11 yen) or code (ball, balloon) | creatures only | one small companion form |
| per member | 0 yen extra (only the head, about 59 yen, as now) | 0 | 0 |
| weight (per mini) | body 6.6k + head 4k + creature 5k tris; one face decal plane; about 8 draw calls | same | body + head + a small 1.5k companion |

Total once-off for B: Jupiter moth, Uranus balloon creature, Mars UFO creature, Neptune shell creature and the Pluto form at about 58 yen each = about 290 yen. Mercury, Venus and Saturn are already built. In the lab, one Tripo form adds 90-160 KB.

## Per-member partner identity, cheaply
- The shape of each form is shared by every member. Identity comes from colour (the member's robe colour, hue-rotated in code) and the shared face. Optionally a small mark in the member's ear shape (a tuft on top), or a pattern variant from a set of 4 swirl textures. No per-member pictures.
- The body forms are painted once in neutral red; the shader rotates the hue of the saturated paint only. `r17/out/B-colours.webp` shows the idea: red, blue and green from one picture.

## Overlap with existing characters, and how to avoid it
- **Bati** (the home companion, bottom right; cat-like with a cape, many species): the partner must not be an animal with a cape and must not talk in Bati's place. The partner has no limbs or ears and never speaks words, only small sounds and expressions. Bati stays the voice and guide; the partner is the vehicle and buddy on outings.
- **Bluena** (the collecting orb: clear glass with gold bands and stars): the partner must never be glass with gold bands, and must never "collect". On a trip Bluena still does the collecting.
- **Kororin** (a story ball mascot): recommended to MAKE the partner a kororin. Each member gets their own kororin, which changes form per planet; the Saturn form is its home form. This adds no new species, so the story's kororin becomes everyone's buddy. If the story needs the kororin to stay a single character, give the partner a different mouth (small smile instead of ω) and no galaxy swirl (plain soft paint).

## Pluto: three new options (concepts queued)
1. **Book-owl**: an old red book as the body, fanning pages as wings, the round face on the cover. Reads as "stories, quiet night".
2. **Ink-blot bird**: a soft slime of night-blue ink with flowing ink wings and small droplets. Reads as "far, cold, mysterious". It is the most distinct from the other forms.
3. **Story-bird of pages**: a soft ball of folded pages with a red ribbon to hold like reins. Reads as "stories".
The heart-shaped plain (Tombaugh Regio) is far below in all three. A Gemini critic scores them after the run (`r17/out/c17-partner.md`).

## Recommendation
**B with the partner as each member's own kororin.**
- The pieces the user loves (slime, cloud, kororin) are already this pattern. B makes all 8 planets one story ("my buddy changes for each world"), which suits 15-20 year olds: shareable, collectable feeling, no per-member cost.
- It keeps the 3D system: the shared body, the member head and the size gate are unchanged. The creatures replace props at the same sockets, and every form shares one face decal and one squash rig.
- C is the cheap fallback (keep the objects that already work: Jupiter wings, Mars UFO). D is the lightest but loses the "fused" feeling the user liked.
- Next step: dispatch r17 after R103 (about 70 yen), show the sheets, then build the B forms two planets per batch with Tripo: Mars + Neptune, then Uranus + Pluto, then Jupiter. About 58 yen each.

## Concept results (r17, 70 yen): `design/style-ac/planetmini/r17/overview.jpg`, `r17/patterns-C-D.jpg`
- Gemini critic: the same partner is recognisable across the forms 7.5/10. Strongest forms: Mercury jelly 9, Saturn kororin 9, Jupiter moth mount 8.5, Venus cloud 8.5, Neptune clam 8. Weaker: Mars UFO 7.5 (toy-like), Uranus balloon 6.5 (reads as a prop, skews young), Pluto book-owl 7 (stiff).
- Pluto: the critic picks the ink-blot bird (8.5, best "far, cold, quiet, mysterious"), but its blue breaks the partner's colour. Fix: keep the member's swirl in the body and let only the wing tips dissolve into night ink. Runner-up: the story-bird of pages (8).
- B (carries the member) beats D (flies beside): fusion poses make the bond, while D reads as a floating pet and doubles the wings.
- Resemblance: no direct copies. The round star-ball silhouette echoes Luma (Super Mario Galaxy), and the ink form echoes Cosmog; keep the swirl pattern, the ω mouth and the nub feet as our own marks.

## Bati as the shape-shifting partner (user idea; r18, 25 yen; `r18/bati-overview.jpg`)
- **Moon base form**: a plump mochi-like slime with a curl tuft, nub feet and the shared face (dot eyes with a catch-light, blush, ω mouth). Shown front, 3/4 and back, sleeping / happy / surprised, in rose, mint and night.
- **Planet forms**: the same Bati in all 8 forms (moth, balloon, jelly, cloud, UFO, clam, ringed ball, book-owl) in two colours.
- **Gemini critic**: appeal 8.5, same character across the forms 8.5. The book form weakens the silhouette.
- **Resemblance**: the curl-top slime echoes Milcery/Alcremie and Poring. Fix: give the tuft its own mark (a split double curl or a small notch). This is planned, not drawn yet.
- **Colour per member**: chosen from about 12 palettes (incl. gradients and star patterns) and recoloured in code. One shared base painting per form. 0 yen per member.

## The member's mark: an oshi-katsu uchiwa (`r19/uchiwa-overview.jpg`, 49 yen)
Replaces the food charm, which cluttered the simple creature.
- **Look**: a round fan on a stick. The member's favourite thing is a painted sticker, with a short word in a real font (Mochiy Pop One, OFL, from the `@fontsource` npm package). A member-colour rim, a ribbon, white hearts and stars; no glow. Drawn in CODE (`scripts/planet-mini/uchiwa.py`; in the app the same on a canvas), because image models garble Japanese text.
- **How Bati holds it** (4 options shown): a stretched slime arm ("nyuru") holding the stick; stuck in its top like a flag; floating beside it; the rider holds it.
  - Recommended: the **slime arm**. It is alive (it waves the fan when happy and pulls it in when the form moves fast), it keeps the body simple, and it fits the squash-stretch rig as one extra bone.
  - Flag on top hides the tuft and reads as a sign post. Floating reads as UI. The rider holding it is a good secondary pose (cheer clip).
- **Per planet**: the arm comes out of the body's side in every form. Jelly: from the rim. Cloud: from a puff. Balloon, clam, ball, book-owl: from the side. Moth: from the chest fur. UFO: from the dome edge. In fast motion (dash, flapping) the fan is held close to the body.
- **Production**:
  - The icon comes from a library of about 100 common favourites, drawn once (0 yen per member). Only unusual ones are generated: one sticker, about 3 yen on Seedream Flash (GPT cost 8.3 yen here without references).
  - The word is drawn with the font in the app.
  - The uchiwa is one small textured quad plus a stick, 1 extra draw call.
- **4 members on the Moon form** (たこ焼き / サッカー / ラーメン / ねこ), plus the jelly and cloud forms, are on the sheet.

## Bati, kororin and the partner: consolidation (USER'S STORY DECISION)
- Today: Bati is the home companion (born on day 2, 24 h chat, dress-up and transform, look edits by magic, search and pictures). The kororin is a Saturn story thing (kororin making, the first kororin in chat). The partner is new.
- **Option 1 (recommended): Bati IS the partner.** Bati gets the standard Moon base form; the member picks a colour and an uchiwa. Bati changes form per planet and carries the member. This removes a third character and keeps one buddy for chat and for travel.
  - The kororin stays the Saturn story object/creature: Bati's Saturn form "becomes a kororin" as a story beat, and Saturn's kororin-making still makes kororin balls.
  - Overlap this creates: Bati's current "monster made from your favourite food" design must change to the slime base form. The favourite food survives only on the uchiwa.
- Option 2: the partner is the member's own kororin, and Bati stays a separate home companion. This means more characters, and Bati and the kororin both read as "the cute companion".
- Option 3: separate partner species. Not recommended: three companions confuse new members.

## Build status (2026-12-16, lab `/lab/planet-mini`, toggle "バティと旅する")
- **All 9 Bati forms in 3D**: Moon base (beside the member), Jupiter moth, Uranus balloon (floats above the raised hand), Mercury jelly, Venus cloud, Mars UFO (chest-up), Neptune clam, Saturn ball with ring, Pluto ink-blot bird (the ink wings keep their ink).
  - Each is one Tripo model from faceless views (about 58 yen), recoloured by the member's palette, with the shared face decal and the uchiwa on a slime arm.
  - Sheets: `rounds/r25-bati-all-forms.jpg` (before the critic), `rounds/r26-bati-all-forms-after-critic.jpg` (after).
- **Moon base**: the Tripo texture had seam stripes, so the body is painted in code and smoothed below the tuft (the split tuft stays). Sheet `rounds/r22-*`.
- **Morph**: thick ink ribbons in the member's palette swirl while the new form grows in (0.7 s). Frame strip `rounds/r23-morph-uranus-to-mars.jpg`; the critic says it reads clearly.
- **Critic (`b24/out/c24-bati-3d.md`)**: closeness to the concept 5-7, cuteness 5-6, same Bati 5-7.
  - Fixed after it: Saturn ring added, the cloud made airier, a light rim on the eyes for dark palettes, Saturn's geometry was reused at the wrong size (cache by file only; now by file and size).
  - Open: the Pluto silhouette differs from the 2D concept; the clam is bulky; the Moon form sits beside the member, not fused (by design).
- **QA**: head open edges 0 for 6 of 7 members (p1: 6 hidden edges inside the collar). Hands are visible on every seated form.

## Round 27-28 (2026-12-17): vehicles, plain round Bati, add-ons

- Every Bati form reads as a vehicle or mount fused with the member (client iPad refs: `design/style-ac/planetmini/user-ref-vehicle-{cloud,jelly}.png`):
  rim pose (chest-up inside, hands on the rim) for Mercury, Venus, Mars, Neptune, Saturn, Uranus; hug pose for Jupiter and Pluto;
  Uranus = balloon Bati over a woven basket with ropes. Big face decal on the front of each form.
- Tuft dropped: base Bati is plain round on every form (`roundTop` in scene.ts flattens the top of each model under a dome).
- Optional add-ons (`State.addon`, lab row): none (default), moon mark, sun mark (decal above the left eye), ears matching
  the member's ear type, tiny nubs (top sockets found by rays, moved in front of the rider on seat forms).
- Venus cloud has a braided belt with a gem (from the cloud reference); Mercury face moved up onto the bell.
- Critic c27 (Gemini via Runware): forms 4-7 on vehicle/fusion/cuteness. Open items: Moon base still a walking pet,
  Neptune shells crowd the neck, Pluto ink texture noisy, jelly translucency.
- Sheets: `rounds/r28-plain-round-vehicles.jpg`, `rounds/r28-addons.jpg`, `rounds/r28-vs-user-refs.jpg` (r27 = before).

## Round 29-30 (2026-12-17): the liked style on every form, the member's idol uchiwa

- Motif = the older Mercury jelly / Venus cloud the client liked (`user-ref-liked-mercury-venus.png`): calm face on every
  form (two small dot eyes with one catch-light set wide, tiny smile, soft cheeks; cream lines on dark palettes), soft
  painted body (Neptune clam and Mars UFO: palette range compressed, `soft`), member fused (rim / hug).
- Moon: the member carries Bati in the right arm (no walking pet). Uranus: balloon-Bati high above a woven basket on four
  ropes (none cross the face). Pluto: palette bird with a small beak.
- Uchiwa: an idol-support fan held by the MEMBER (left hand, code fist round the stick; cheer/wave wave it); Bati's slime
  arm removed. Fan = bright sunburst, stars, hearts, glitter dabs (paint, no glow), the favourite sticker, two lines of big
  lettering with outline and drop shadow; phrases `UCHIWA_PHRASES` ({w}LOVE♡, こっち向いて♡, ファンサして！, {w}大好き！,
  推しは{w}, {w}最高！), lab picker. Font: Mochiy Pop One (OFL) subset to ASCII + kana + the phrase kanji (59 KB).
- Sheets: `rounds/r30-all-forms.jpg`, `rounds/r30-before-after.jpg`, `rounds/r30-uchiwa-grip.jpg`; critic b29 (style 5-7).

## Round 31-33 (2026-12-17): the liked models back, image-first forms, word-only uchiwa

- Mercury and Venus use the exact models the client liked (`mercury-slime.glb`, `venus-cloud.glb`; form flag `asIs`:
  their own paint and face, no code face, no palette, no reshaping).
- Every other form is now IMAGE FIRST: a 2D design with GPT Image 2.5 (refs: crops of the liked jelly and cloud), picked by
  eye + critic (b31: Moon, Pluto; b32: Mars, Neptune, Jupiter, Uranus), then front/left/back turnaround from the picked
  design (side and back with NO face), 4-view Tripo 3.1, `optimize.mjs` 8k tris. Files `bati-*-v2.glb`, all `asIs`.
  Saturn = the Moon ball + ring. Mars: Tripo lost the painted face, so the code calm face goes on (`faceDecal`), plus a
  faint code glass dome (the dome was left out of the model so the rider shows).
- Uchiwa: ONLY the favourite word, one line, auto-fit (2-8 chars), M PLUS Rounded 1c ExtraBold (OFL subset
  `uchiwa-word.ttf`), dark ink on a pale plate with a white outline; festival paint kept. Held leaning out and turned to
  the 3/4 camera; the word stays level.
- Runner fix: a 3D job saved only as `out/lite/<id>.glb` counts as built (b31 paid twice for Moon/Pluto, ¥94, before this).
- Sheet: `rounds/r33-image-first-all-forms.jpg` (reference, round 30, approved 2D, 3D front and 3/4).
- Open: Neptune's top shell hides behind the rider; a critic pass on r33 (after the R105 hold).

## Round 34 (2026-12-17): family colour on Venus, Jupiter hug, Uranus carries, Pluto face, Mars proposals

- Venus: the liked cloud keeps shape/face/belt but takes the family pastel (`tintMaterial`: the member's palette over the
  paint, opal drift, dark face lines and saturated belt/gem/cheeks kept).
- Jupiter: new mode `hugged`: winged Bati is held in front of the member's chest, both arms round it, cheek on its head,
  legs dangling; the left hand still holds the uchiwa stick (pose `hugFront`).
- Uranus: Bati's two tiny soft arms reach down from the balloon and hold the four basket ropes.
- Queued (b33, after the R105 hold): Pluto front view with the shared calm face (no beak) + Tripo rebuild; six Mars
  concept proposals (rover, gacha capsule, crescent, egg pod, donut ring, star) with a critic ranking; critic on r33/r34.
- Sheet: `rounds/r34-fixes.jpg`.
