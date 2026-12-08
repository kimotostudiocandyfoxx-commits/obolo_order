#!/usr/bin/env python3
"""Write design/style-samples-human-queue.json: the recommended style tried on HUMAN users (client 2026-12-08: 「ユーザーは
ほぼすべて人間のキャラ…15歳、20歳ぐらいが…ちゃんと自分だと思えるかどうか…人間で数パターン試してみてほしい」).

Five FICTIONAL test people (synthetic portraits, no real person, no likeness of anyone): for each, the app's CURRENT
chain painted the way the app paints it — the photo → the Neo look (packages/ai neoFromPhotoPrompt, semi-real touch,
15-24 band, on the app's look model runware:400@4) → the Saturn 2-head mini (saturnChibiPrompt, runware:400@4) and the
Uranus figure (planetFigurePrompt 'uranus', qwen-image 2.1 turbo with the butterfly-style cells) — next to the NEW
style: a 2-head mini and a 4-5-head show figure (GPT-2.5 Sunburst), both painted from the look (the app never keeps the
photo, so the look is all a figure can be made from). Two scenes and two "hood down" variants. Samples only.

  python3 scripts/style-samples/mk-human-queue.py

Painted into design/cast/style-samples-human (the art workflow commits only design/cast), then moved to
design/style-samples/human/.
"""
import json

D = "design/cast/style-samples-human"
STYLEREF = [f"{D}/_style/bstyle-{i}.jpg" for i in (1, 2, 3)]
KEY = (
    "a perfectly flat, solid pure chroma-key green (#00FF00) background — one single even colour everywhere around it, also "
    "in the gaps, with no gradient, no pattern, no floor, no shadow, no light spill and no other objects; nothing on the "
    "character is that colour or close to it"
)
GREY = " The whole figure in frame with empty margin, standing on nothing; everything around it is plain flat light grey (#C8C8C8), no shadow on the background."

# five fictional people (the reference "photo" is synthetic; labelled 合成の人物 on the sheet)
PEOPLE = [
    dict(id="a", ja="15歳・女の子", animal="Cat ears", hood="soft pink", lining="white", mood="sweet, cute and gentle; a gentle smile",
         who="a 15-year-old Japanese girl with long straight black hair with see-through bangs, a soft round face, wearing a "
         "pastel lilac hoodie, casual and natural, no makeup"),
    dict(id="b", ja="16歳・男の子", animal="Soft dog ears", hood="deep blue", lining="silver", mood="calm, cool and composed; a calm, cool expression",
         who="a 16-year-old Japanese boy with short dark brown messy hair, black rectangular glasses, a slim face, wearing a "
         "navy school-style blazer over a grey hoodie like streetwear"),
    dict(id="c", ja="18歳・女の子", animal="Long rabbit ears", hood="violet", lining="white", mood="playful, cheerful and festive; a cheerful open smile",
         who="an 18-year-old Japanese girl with a short ash-pink dyed bob, small silver hoop earrings, a heart-shaped face, "
         "light natural makeup, wearing a fashionable cropped cream knit cardigan over a black top"),
    dict(id="d", ja="19歳・男の子", animal="Tall pointed fox ears", hood="crimson", lining="gold", mood="brave, heroic and cool; a confident little grin",
         who="a 19-year-old Japanese young man with medium-length bleached blond hair parted in the middle with dark roots, "
         "silver stud earrings, a sharp jaw, wearing an oversized black hoodie with a silver chain necklace"),
    dict(id="e", ja="20歳・中性的", animal="Feathered ear tufts like a small bird", hood="emerald", lining="black", mood="calm, cool and composed; a calm, cool expression",
         who="a 20-year-old androgynous Japanese person with a sleek jaw-length black-and-teal two-tone wolf cut, one small "
         "black ear cuff, a neat narrow face, wearing a loose white shirt and a long beige trench coat, gender-neutral style"),
]

# the app's Neo look from a photo (packages/ai images.ts neoFromPhotoPrompt, withTouch variant 0, withAgeBand 15-24)
LOOK = (
    "Paint, do not photograph: turn the person in the attached photo into a painted illustration (brush strokes, painted skin and hair), "
    "never a retouched photo. Japanese anime-style semi-realistic illustration, modern Japanese anime key-visual look, clean fine line art, "
    "soft cel shading with gentle painterly light, Japanese character design, painted skin and hair — NOT a photograph, no photographic skin "
    "texture, no camera depth of field. Chest-up, centered, facing the viewer, a young person in their late teens or early twenties with a "
    "friendly, attractive face. A member of a mysterious secret society: an OVERSIZED, deep, mysterious hooded cloak, the big hood pulled up "
    "over the head and falling loosely around the shoulders, its edge casting a soft shadow, fine gold embroidery along the hood's edge. "
    "Round sunglasses with thin gold frames and pitch-black lenses with a faint golden reflection are always worn: the eyes are never visible. "
    "The mouth and the lower face are visible (no face mask, no scarf over the mouth). Modest clothes under the cloak with a high closed "
    "neckline, nothing revealing. Background: a dark night with soft golden glints and faint stars, softly blurred. Square image that works "
    "as a round profile icon (the face in the middle). Safe for children. No text, no letters, no logo, no watermark. Base the character on "
    "the person in the attached photo: draw THEM as a semi-real painted portrait, keeping a clear likeness of their face shape, hairstyle and "
    "their own hair colour (painted and flattering). They wear round sunglasses with thin gold frames and pitch-black lenses, so their eyes are "
    "not visible. {animal} come out through openings in the hood, the hood pulled up deep. Colours: the hood and cloak are {hood}, the lining "
    "is {lining}; the hair keeps the photo's own colour. Mood: {mood}. Only this one person, never anyone else from the photo. Avoid: western "
    "cartoon, american comic style, 3D render, pixar style, photorealistic. Age: as they are, in their late teens or early twenties."
)
# packages/ai planetFigures.ts saturnChibiPrompt (the app's current 2-head mini)
CUR_MINI = (
    "A super-deformed 2-heads-tall chibi of the character in the reference picture, drawn as a flat 2D Japanese anime illustration (like "
    "official chibi art in a popular TV anime or its character goods): a big round head and a tiny body, keeping the character's face, "
    "hairstyle, outfit, colours and signature items exactly recognisable. Clean confident lineart, anime cel shading with soft gradient "
    "shadows, big expressive anime eyes with sparkling highlights, soft blush, bright clear colours. Not 3D, not a figure, not a render. "
    "Holding a small handheld microphone and singing happily into it, a big happy smile, the other hand up with the beat. Centered, the whole "
    f"character inside the frame with a margin. On {KEY}, no shadow, no ground. Safe for children. No text, no letters."
)
# packages/ai planetFigures.ts planetFigurePrompt('uranus') (the app's current planet figure)
CUR_URANUS = (
    "In exactly the same art style as the 2nd-4th reference pictures (soft hand-drawn kawaii chibi illustration, gentle watercolour-like "
    "colouring, clean dark brown-black outlines around everything, sticker-like): a cute super-deformed chibi of the character in the FIRST "
    "reference picture (face and identity recognisable), hanging from a bunch of balloons with a gift box whose colours and patterns are "
    "designed from the character's outfit. Centered, everything inside the frame with a margin. "
    f"On {KEY} (nothing on the character or its vehicle is green), no shadow, no ground. No text."
)

# the new style (docs/art/style-bible.md): one rendering for both tiers
NEW = (
    "ART STYLE: high-end Japanese anime feature-film character art: crisp cel shading with soft gradient shading, clean confident line art, "
    "a clear readable silhouette, attractive modern Japanese character design that teenagers and young adults find cool and flattering. "
    "NOT babyish, NOT realistic, NOT a photo, NOT a 3D render, not western cartoon. No text, no letters, no logo, no watermark."
)
IDENT = (
    "IDENTITY IS THE MOST IMPORTANT RULE: this is the SAME person as in the attached portrait — keep their face shape, jawline, nose and "
    "mouth, hairstyle, hair length and hair colour, skin tone, their accessories (glasses, earrings) and the outfit under the cloak; keep the "
    "secret-society look exactly: the oversized hooded cloak in the same colours with the gold embroidered edge, the animal ears coming out "
    "through the hood, the round thin gold-rimmed sunglasses with pitch-black lenses (eyes hidden). Same age as the portrait, a teenager or "
    "a young adult — never older, never a child."
)
NEW_MINI = (
    "A 2-heads-tall mini character of this person: a big head (about half the height) and a small soft body, cute but still stylish — like "
    "premium official chibi art of a popular anime. Full body, standing, facing the viewer, a happy little wave. " + IDENT + " " + NEW + GREY
)
NEW_FIG = (
    "A full-body SHOW FIGURE of this person in stylish anime proportions about 4.5 head-heights tall (a slightly large head, long legs, "
    "slim fashionable body — like a modern idol / rhythm game character card, cooler and more grown-up than a chibi, not realistic). "
    "Standing in a confident cool pose, front three-quarter view, the cloak flowing a little, one hand doing a small peace sign or "
    "adjusting the sunglasses. " + IDENT + " Soft neutral studio light with a gentle warm rim light. " + NEW + GREY
)
OPEN = (
    "A full-body SHOW FIGURE of this person in stylish anime proportions about 4.5 head-heights tall, the same as the first attached figure "
    "but with the HOOD PUSHED DOWN onto the shoulders (the animal ears now on the head) and the SUNGLASSES RAISED onto the top of the head, "
    "so the face and the eyes are fully visible: draw the eyes the way they would look on this person — friendly, natural, attractive anime "
    "eyes matching the second attached portrait. " + IDENT.replace(" (eyes hidden)", "").replace("the round thin gold-rimmed sunglasses with pitch-black lenses", "the round thin gold-rimmed sunglasses (pushed up on the head)")
    + " Soft neutral studio light. " + NEW + GREY
)

REF = (
    "A natural smartphone selfie-style portrait photo of a FICTIONAL person (an original synthetic face that does not resemble any real "
    "person or celebrity): {who}. Chest-up, facing the camera with a slight friendly smile, soft daylight by a window, plain light wall "
    "behind, natural and wholesome. Square format."
)

items = []


def add(id, ja, size, prompt, refs=(), model="openai:gpt-image@2.5-sunburst", quality="medium", cut=False):
    it = {"id": id, "ja": ja, "model": model, "w": size[0], "h": size[1], "size": list(size), "always": False, "refs": list(refs), "prompt": prompt}
    if model.startswith("openai:"):
        it["quality"] = quality
    if cut:
        it["cut"] = True
    items.append(it)


SQ, V, H = (1024, 1024), (864, 1536), (1536, 864)
for p in PEOPLE:
    i = p["id"]
    add(f"ref-{i}", f"合成の人物 {p['ja']}（写真の代わり）", SQ, REF.format(who=p["who"]))
    add(f"look-{i}", f"いまの見た目（ネオ）{p['ja']}", SQ, LOOK.format(**p), [f"{D}/ref-{i}.jpg"], model="runware:400@4")
    add(f"cur-mini-{i}", f"いまのミニ（土星2頭身）{p['ja']}", SQ, CUR_MINI, [f"{D}/look-{i}.jpg"], model="runware:400@4", cut=True)
    add(f"cur-uranus-{i}", f"いまの天王星フィギュア {p['ja']}", SQ, CUR_URANUS, [f"{D}/look-{i}.jpg"] + STYLEREF, model="alibaba:qwen-image@2.1-turbo", cut=True)
    add(f"new-mini-{i}", f"新ミニ（2頭身）{p['ja']}", V, NEW_MINI, [f"{D}/look-{i}.jpg"], cut=True)
    add(f"new-fig-{i}", f"新ショーフィギュア（4.5頭身）{p['ja']}", V, NEW_FIG, [f"{D}/look-{i}.jpg"], cut=True)

# what the face could be if the hood and sunglasses come off in shows (a design question for the client)
for i in ("a", "d"):
    add(f"open-{i}", f"参考：フードとサングラスを外したら {i}", V, OPEN, [f"{D}/new-fig-{i}.jpg", f"{D}/look-{i}.jpg"], cut=True)

R = "apps/web/public/planets"
add("scene-runway", "見本：天王星ランウェイ（人間ユーザー）", V,
    "Redraw this Uranus fashion show scene (the first attached picture is the current screen, keep its composition): a glamorous pastel pop "
    "fashion runway at night in one-point perspective, the glossy pearly catwalk from the bottom edge to the back, a huge glowing LED screen "
    "in a pastel frame high at the back, pastel arches, Uranus' pale ring and stars, audience silhouettes on both sides with camera flashes "
    "bursting, pink and cyan spotlights crossing, confetti and soap bubbles. In front, walking toward the viewer mid-stride with a model's "
    "confident pose, large in the lower half: the person of the SECOND attached picture as a stylish 4.5-heads-tall anime show figure, "
    "exactly the same person, outfit, hooded cloak, animal ears and sunglasses, holding a big bunch of pastel balloons, pink rim light on one "
    "side and cyan on the other, lit by the flashes. " + NEW + " Vertical 9:16.",
    ["design/style-samples/before/uranus-phone.jpg", f"{D}/new-fig-c.jpg", f"{R}/uranus-show/runway.webp"], quality="high")
add("scene-drivein", "見本：火星ドライブイン（人間ユーザー3人）", V,
    "Redraw this Mars sky drive-in theater scene (the first attached picture is the current screen, keep its composition): a neon sci-fi city "
    "on Mars at night under a crimson starry sky with a huge red planet, a grand art-deco movie screen with a gold frame and marquee bulbs "
    "floating high in the middle showing a glowing blue fantasy city film still, a projector beam with floating dust, a glossy reflective "
    "neon deck. In front, three people ride glowing neon hover discs, FACING THE VIEWER in a three-quarter view (we see their faces), each in "
    "a cool relaxed pose, drawn as stylish 4.5-heads-tall anime show figures: centre front the person of the SECOND attached picture, left the "
    "person of the THIRD, right the person of the FOURTH — each exactly the same person, outfit, hooded cloak in their own colour, animal "
    "ears and sunglasses. Lit by the screen's blue glow from above and magenta neon rim light from the deck. " + NEW + " Vertical 9:16.",
    ["design/style-samples/before/mars-phone.jpg", f"{D}/new-fig-d.jpg", f"{D}/new-fig-a.jpg", f"{D}/new-fig-b.jpg"], quality="high")

# Round 2 (review of round 1): the hood's shadow lost the hair colour (19: blond → brown) and every figure fell back to the
# same black clothes. A short caption of the LOOK (what an image-captioning LLM would write from the profile look — the
# app never keeps the photo) is added to the prompt, and the hood sits back so the hair shows. Note: 20's teal streak was
# already lost in the current look itself, so no figure can bring it back from the look alone.
CAPTION = {
    "a": "long straight black hair with see-through bangs falling past the shoulders, a pastel lilac hoodie under the soft pink cloak, cat ears",
    "b": "short messy dark brown hair, a grey hoodie under the deep blue cloak, soft dog ears, a slim face",
    "c": "a short ash-pink bob, a cream knit cardigan over a white top, black shorts, a violet cloak with white lining, long rabbit ears",
    "d": "medium-length BLEACHED BLOND hair parted in the middle (bright pale blond, clearly visible), a black hoodie with a silver chain necklace under the crimson cloak with gold lining, tall fox ears",
    "e": "a sleek jaw-length black wolf cut, a black high-neck top under the emerald cloak with black lining, feathered ear tufts, a narrow neat face",
}
SHOW_HAIR = " The hood sits pushed back a little so the hairstyle, fringe and HAIR COLOUR are clearly visible. The clothes under the cloak are exactly as described, not plain black."
for i, cap in CAPTION.items():
    add(f"mini2-{i}", f"新ミニ（2回目・見た目の説明つき）{i}", V,
        NEW_MINI.replace("IDENTITY IS THE MOST IMPORTANT RULE:", f"This person: {cap}. IDENTITY IS THE MOST IMPORTANT RULE:") + SHOW_HAIR,
        [f"{D}/look-{i}.jpg"], cut=True)
    add(f"fig2-{i}", f"新ショーフィギュア（2回目・見た目の説明つき）{i}", V,
        NEW_FIG.replace("IDENTITY IS THE MOST IMPORTANT RULE:", f"This person: {cap}. IDENTITY IS THE MOST IMPORTANT RULE:") + SHOW_HAIR,
        [f"{D}/look-{i}.jpg"], cut=True)
add("open2-d", "参考：フードとサングラスを外したら d（2回目）", V,
    OPEN.replace("IDENTITY IS THE MOST IMPORTANT RULE:", f"This person: {CAPTION['d']}. IDENTITY IS THE MOST IMPORTANT RULE:"),
    [f"{D}/fig2-d.jpg", f"{D}/look-d.jpg"], cut=True)
add("scene-drivein2", "見本：火星ドライブイン（人間ユーザー3人・2回目）", V,
    "Redraw this Mars sky drive-in theater scene (the first attached picture is the current screen, keep its composition): a neon sci-fi city "
    "on Mars at night under a crimson starry sky with a huge red planet, a grand art-deco movie screen with a gold frame and marquee bulbs "
    "floating high in the middle showing a glowing blue fantasy city film still, a projector beam with floating dust, a glossy reflective "
    "neon deck. In the lower half, THREE DIFFERENT people stand side by side at the SAME size on three glowing neon hover discs, facing the "
    "viewer in a three-quarter view, relaxed cool standing poses (no sitting), drawn as stylish 4.5-heads-tall anime show figures: centre the "
    f"person of the SECOND attached picture ({CAPTION['d']}), left the person of the THIRD ({CAPTION['a']}), right the person of the FOURTH "
    f"({CAPTION['b']}) — each clearly a different person with their own hair colour and cloak colour, animal ears and gold sunglasses. "
    "Lit by the screen's blue glow from above and magenta neon rim light from the deck. " + NEW + " Vertical 9:16.",
    ["design/style-samples/before/mars-phone.jpg", f"{D}/fig2-d.jpg", f"{D}/fig2-a.jpg", f"{D}/fig2-b.jpg"], quality="high")

q = {
    "note": "依頼主 2026-12-08：人間のユーザーでおすすめのタッチを試す。架空の5人（合成の人物）。いまの作り方（ネオの見た目→土星ミニ・天王星フィギュア）と、"
    "新しい2頭身ミニ・4.5頭身ショーフィギュアを並べる。見本だけでアプリは使わない。",
    "dir": "../../../" + D,
    "png": False,
    "always": "",
    "quality": "medium",
    "redo": [],
    "ledger": f"{D}/costs.md",
    "maxYen": 200,
    "expectYen": 6,
    "items": items,
}
json.dump(q, open("design/style-samples-human-queue.json", "w"), ensure_ascii=False, indent=2)
print(len(items), "items")
