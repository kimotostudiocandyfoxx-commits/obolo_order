#!/usr/bin/env python3
"""Write design/style-samples-queue.json: art-direction samples (client 2026-12-08: 「絵のタッチとデフォルメ」— the
recommendation: kororins stay 2-head mascots; the SHOW FIGURES become a stylish 3.5-head anime style; the worlds stay rich
and cinematic with one rendering style and a flavour per planet; every character lit by the scene's own light).

Two show scenes painted in that style over the current composition (Uranus ランウェイ, Mars 空のドライブインシアター), and
four cast members as show figures. The cast keep their designs (they are in the anime film): only proportions and
rendering change. GPT-2.5 Sunburst; samples only, nothing in the app uses them.

  python3 scripts/style-samples/mk-queue.py

The art workflow commits only design/cast, so the queue paints into design/cast/style-samples (its ledger stays there);
the finished samples were then moved to design/style-samples/ (cut-outs as -cut.webp). The queue is not on the
workflow's push trigger, so moving them does not repaint anything.
"""
import json

STYLE = (
    "ART STYLE: high-end Japanese anime feature-film key art. Painterly, cinematic backgrounds with depth and atmosphere; "
    "characters in crisp cel shading with soft gradient shading, clean confident line art, glossy eyes. Characters drawn in "
    "STYLISH 3.5-HEADS-TALL ANIME FIGURE PROPORTIONS: taller, cooler and more fashionable than a 2-head chibi, readable "
    "silhouettes and confident poses that teenagers and young adults find cool, NOT babyish, NOT realistic, NOT a 3D render, "
    "NOT a photo. LIGHT RULE: every character is lit by the scene's own light, with a coloured rim light that matches the "
    "background's light sources. No text, no letters, no numbers, no logos, no watermark, no UI."
)
CUT = " The whole figure in frame with empty margin, standing on nothing; everything around it is plain flat light grey (#C8C8C8), no shadow on the background."
V, H = (864, 1536), (1536, 864)

MIKIE = (
    "MIKIE (keep her exact design from the attached character references): a cheerful adult woman with a short black bob, "
    "big round black sunglasses, a loose bright magenta-pink blouse, a white skirt covered in colourful painted flowers, "
    "sandals, a silver hook in place of her left hand and a small pink-and-silver mini gatling gun on her right arm"
)
CROCO = (
    "CROCOPATRA (keep her exact design from the attached references): an elegant green crocodile lady with a small gold "
    "tiara, golden eyes, a long crimson Cleopatra-style gown with gold trim and a slit, holding a black vinyl record"
)
ONI = (
    "ONIMONK (keep his exact design from the attached references): a blue-skinned oni monk with glowing eyes, a wide conical "
    "straw hat with brass goggles on it, a green patterned monk robe with gold edges over baggy orange pants, chunky boots, "
    "a retro handheld game device hanging at his side"
)
KIMO = (
    "KIMORIN (keep the exact design from the attached references): a mysterious figure in a white kitsune fox mask with blue "
    "markings, a deep-red hooded robe with white-and-black spiky fur trim like a fox tail ruff, white paw-pad boots"
)

R = "apps/web/public/planets"
REF_MIKIE = [f"{R}/mars-rider/cast-mikie.webp", f"{R}/sample/fig-uranus-mikie.webp"]
REF_CROCO = [f"{R}/mars-rider/cast-croco.webp", f"{R}/sample/fig-uranus-croco.webp"]
REF_ONI = [f"{R}/mars-rider/cast-onimonk.webp", f"{R}/sample/fig-uranus-onimonk.webp"]
REF_KIMO = [f"{R}/mars-rider/cast-kimorin.webp", f"{R}/sample/fig-uranus-kimorin.webp"]

items = []


def add(id, ja, size, prompt, refs, quality="medium", cut=False):
    it = {
        "id": id,
        "ja": ja,
        "model": "openai:gpt-image@2.5-sunburst",
        "w": size[0],
        "h": size[1],
        "size": list(size),
        "quality": quality,
        "always": False,
        "refs": refs,
        "prompt": prompt + (CUT if cut else "") + " " + STYLE,
    }
    if cut:
        it["cut"] = True
    items.append(it)


RUNWAY = (
    "Redraw this scene of the planet Uranus fashion show (the first attached picture is the current screen, keep its composition): "
    "a glamorous pastel pop fashion runway at night seen from the end of the catwalk in one-point perspective, the glossy pearly "
    "catwalk running from the bottom edge to the back, a huge glowing LED screen in a pastel frame high at the back showing a pair of "
    "round black sunglasses on a pink satin cushion, pastel arches, Uranus' pale ring and stars in the sky, rows of audience "
    "silhouettes on both sides with camera flashes bursting, pink and cyan spotlights crossing, confetti and soap bubbles in the air. "
    f"In front, walking toward the viewer mid-stride with a model's confident pose: {MIKIE}, holding a big bunch of pastel balloons. "
    "She is the clear hero of the picture, pink rim light from the spotlights on one side and cyan on the other. "
    "Pop fashion-illustration flavour for Uranus: candy pastels, sparkle, glamour."
)
add("uranus-runway", "見本：天王星ランウェイ（縦・おすすめのタッチ）", V,
    RUNWAY + " Vertical 9:16; the screen in the top third, MIKIE large in the lower half.",
    ["design/style-samples/before/uranus-phone.jpg", f"{R}/uranus-show/runway.webp"] + REF_MIKIE, quality="high")
add("uranus-runway-wide", "見本：天王星ランウェイ（横・おすすめのタッチ）", H,
    RUNWAY + " Horizontal 16:9; the screen top centre, MIKIE large in the centre foreground.",
    ["design/style-samples/before/uranus-ipad.jpg", f"{R}/uranus-show/runway-wide.webp"] + REF_MIKIE, quality="high")

DRIVE = (
    "Redraw this scene of the Mars sky drive-in theater (the first attached picture is the current screen, keep its composition): "
    "a neon sci-fi city on Mars at night under a crimson starry sky with a huge red planet, a grand art-deco movie screen with a "
    "gold frame and rows of glowing marquee bulbs floating high in the middle, the screen showing a glowing blue fantasy city film "
    "still, a projector's beam of light with floating dust, a glossy reflective neon deck with magenta and cyan light strips. "
    f"In front, the audience ride on glowing neon hover discs: in the centre front, {ONI}; on the left, {CROCO}; on the right, {KIMO}; "
    "a few more small riders far behind as soft silhouettes. Each of the three stands on its own glowing disc in a cool relaxed "
    "pose watching the film, lit by the screen's blue glow from above and magenta neon rim light from the deck. "
    "Mars flavour: a neon film noir mood, rich reds and magentas with cyan accents."
)
add("mars-drivein", "見本：火星ドライブインシアター（縦・おすすめのタッチ）", V,
    DRIVE + " Vertical 9:16; the screen in the top third, the three riders large in the lower half.",
    ["design/style-samples/before/mars-phone.jpg", f"{R}/mars-show/drivein.webp"] + REF_ONI + REF_CROCO + REF_KIMO, quality="high")
add("mars-drivein-wide", "見本：火星ドライブインシアター（横・おすすめのタッチ）", H,
    DRIVE + " Horizontal 16:9; the screen top centre, the three riders across the lower half.",
    ["design/style-samples/before/mars-ipad.jpg", f"{R}/mars-show/drivein-wide.webp"] + REF_ONI + REF_CROCO + REF_KIMO, quality="high")

FIG = "ONE single full-body character standing in a confident cool pose, front three-quarter view: {who}. Soft neutral studio light with a gentle warm rim light."
add("fig-mikie", "見本：ショー用フィギュア MIKIE（3.5頭身）", V, FIG.format(who=MIKIE), REF_MIKIE, cut=True)
add("fig-croco", "見本：ショー用フィギュア クロコパトラ（3.5頭身）", V, FIG.format(who=CROCO), REF_CROCO, cut=True)
# round 1 (above) came out at normal anime proportions (~6-7 heads, pulled by the tall Mars rider references): kept as
# the "tall" comparison. Round 2: the recommended 3.5-head look, forced in words and with the chibi figure as the
# proportion reference first.
D35 = (
    "PROPORTIONS ARE THE MOST IMPORTANT RULE: a stylish DEFORMED anime figure exactly 3.5 head-heights tall — the head is big "
    "(about 29% of the whole height), the body and legs short, hands and feet slightly oversized, like a premium anime "
    "collectible figure in deformed proportions. Still cool and fashionable: sharp confident eyes, a stylish pose, detailed "
    "costume — NOT a round baby chibi, NOT normal tall proportions. Use the first attached picture for the proportions and the "
    "second for the costume details."
)
FIG35 = "ONE single full-body character standing in a confident cool pose, front three-quarter view: {who}. " + D35 + " Soft neutral studio light with a gentle warm rim light."
SW = lambda refs: [refs[1], refs[0]]  # the chibi figure first (proportions), the rider second (details)
add("fig35-mikie", "見本：ショー用フィギュア MIKIE（3.5頭身・2回目）", V, FIG35.format(who=MIKIE), SW(REF_MIKIE), cut=True)
add("fig35-croco", "見本：ショー用フィギュア クロコパトラ（3.5頭身・2回目）", V, FIG35.format(who=CROCO), SW(REF_CROCO), cut=True)
add("fig35-onimonk", "見本：ショー用フィギュア オニモンク（3.5頭身・2回目）", V, FIG35.format(who=ONI), SW(REF_ONI), cut=True)
add("fig35-kimorin", "見本：ショー用フィギュア KIMORIN（3.5頭身・2回目）", V, FIG35.format(who=KIMO), SW(REF_KIMO), cut=True)
add("uranus-runway-35", "見本：天王星ランウェイ（縦・3.5頭身・2回目）", V,
    RUNWAY.replace("walking toward the viewer mid-stride with a model's confident pose", "walking toward the viewer mid-stride with a model's confident pose, drawn as a 3.5-heads-tall stylish deformed figure")
    + " " + D35.replace("Use the first attached picture for the proportions and the second for the costume details.", "")
    + " Vertical 9:16; the screen in the top third, MIKIE large in the lower half.",
    ["design/style-samples/before/uranus-phone.jpg", f"{R}/sample/fig-uranus-mikie.webp", f"{R}/mars-rider/cast-mikie.webp"], quality="high")
add("mars-drivein-35", "見本：火星ドライブインシアター（縦・3.5頭身・正面向き・2回目）", V,
    DRIVE.replace("in a cool relaxed pose watching the film", "facing the viewer in a three-quarter view (we see their faces), each in a cool confident pose, drawn as 3.5-heads-tall stylish deformed figures")
    + " " + D35.replace("Use the first attached picture for the proportions and the second for the costume details.", "")
    + " Vertical 9:16; the screen in the top third behind them, the three riders large in the lower half facing us.",
    ["design/style-samples/before/mars-phone.jpg", f"{R}/sample/fig-mars-onimonk.webp", f"{R}/sample/fig-mars-croco.webp", f"{R}/sample/fig-mars-kimorin.webp", f"{R}/mars-rider/cast-onimonk.webp"], quality="high")

q = {
    "note": "依頼主 2026-12-08（絵のタッチとデフォルメの相談）：おすすめのタッチの見本。コロリンは2頭身のまま、ショーに出るフィギュアは"
    "3.5頭身のスタイリッシュなアニメ調、世界は映画のように。公式キャラのデザインは変えない（等身と描き方だけ）。見本だけでアプリは使わない。",
    "dir": "../../../design/cast/style-samples",
    "png": False,
    "always": "",
    "quality": "medium",
    "redo": [],
    "ledger": "design/cast/style-samples/costs.md",
    "maxYen": 150,
    "expectYen": 6,
    "items": items,
}
json.dump(q, open("design/style-samples-queue.json", "w"), ensure_ascii=False, indent=2)
print(len(items), "items")
