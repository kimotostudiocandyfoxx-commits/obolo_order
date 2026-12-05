"""Client 2026-12-05: MISAKO⭐︎'s app art from the client's design (design/cast/misako/ref.jpg), in the app's look (MIKIE⭐︎DRILL's
stand and chibi). Writes design/misako-art-queue.json (stage A: stand, chibi, the Mars UFO figure, the MV thumbnail) and
design/misako-ship-art-queue.json (stage B, after A: her Mercury ship scene and home mini, with her chibi as a reference).
Run both with the "UI art" workflow (inputs[queue])."""
import json

REF = "design/cast/misako/ref.jpg"
LOOK = (
    "MISAKO: a small elderly Japanese woman (about 80) with a gentle, confident smile; glossy black hair (a few grey strands) "
    "pulled up in a high neat bun; dark cat-eye sunglasses with thin gold frames; a long, loose burgundy (wine-red) wool coat over "
    "a black top and wide black trousers; chunky black boots; a long three-strand pearl necklace; a small gold trumpet brooch on the "
    "coat's left lapel. Keep EXACTLY this design from the FIRST reference picture (face, hair, sunglasses, coat, pearls, brooch, colours)."
)
GREY = "on a plain flat light grey background, no shadow, no floor"

a = {
    "note": "依頼主 2026-12-05：MISAKO⭐︎ のデザインは依頼主の絵（design/cast/misako/ref.jpg）。アプリの絵柄（MIKIE⭐︎DRILL の立ち絵・ちびと同じタッチ）で、物語の立ち絵・ちび・火星のUFOの姿・MVのサムネを描く。うすいグレーの背景で描き、背景を取るモデルで切り抜く。実行：Actions の「UI art」を queue=design/misako-art-queue.json。水星の船の場面とミニ船は design/misako-ship-art-queue.json（ちびの後）。",
    "dir": "../../../design/cast/misako",
    "png": False,
    "cut": True,
    "always": "No text, no letters, no numbers, no logos, no watermark anywhere.",
    "redo": [],
    "ledger": "design/cast/misako/costs.md",
    "items": [
        {
            "id": "misako-stand", "model": "bytedance:seedream@5.0-pro", "w": 1152, "h": 2048, "size": [1080, 1920],
            "refs": [REF, "apps/web/public/onboarding/mikie.webp"],
            "prompt": LOOK + " Paint her as a full-length standing character picture in EXACTLY the illustration style of the SECOND reference "
            "picture (MIKIE: semi-realistic caricature anime illustration, slightly big head, soft painterly shading, clean edges) - she is "
            "MIKIE's mother, so a gentle family likeness. Standing, facing the viewer, one hand in the coat pocket, the other relaxed; proud, "
            "cheerful, a bit bossy. The whole figure in frame with space around it, " + GREY + ".",
        },
        {
            "id": "misako-chibi", "model": "bytedance:seedream@5.0-pro", "w": 1024, "h": 1024, "size": [1024, 1024],
            "refs": [REF, "apps/web/public/planets/sample/chibi-mikie.webp"],
            "prompt": LOOK + " Draw her as a cute chibi mini character (big head, small body, about 2.5 heads tall) in EXACTLY the style of the "
            "SECOND reference picture (MIKIE's chibi), happy, one arm raised in a cheerful pose. The whole figure centred with space around it, " + GREY + ".",
        },
        {
            "id": "misako-fig-mars", "model": "bytedance:seedream@5.0-pro", "w": 1024, "h": 1024, "size": [1024, 1024],
            "refs": [REF, "apps/web/public/planets/sample/fig-mars-mikie.webp"],
            "prompt": LOOK + " Draw her like the SECOND reference picture's composition and style: the chibi version of her sitting in a small "
            "round flying saucer (UFO) - the saucer in deep burgundy with gold trim and a few warm gold lights - waving, seen slightly from above. "
            "The whole thing centred with space around it, " + GREY + ".",
        },
        {
            "id": "misako-mv-thumb", "model": "bytedance:seedream@5.0-pro", "w": 1152, "h": 2048, "size": [1080, 1920], "cut": False,
            "refs": [REF, "apps/web/public/onboarding/mikie-drill-thumb.webp"],
            "prompt": LOOK + " The thumbnail of her hard-trance music video, in the same illustration look as the SECOND reference picture: she "
            "stands on a glowing ring stage high above a red-violet Martian future city of crystal spires whose walls are all screens, strobe "
            "lights and white beams around her, particles of light, a huge glow behind her like a festival stage, her coat flaring. Seen from "
            "slightly below, powerful and fun.",
        },
    ],
}

SHIP = "21"  # the art-deco jazz ship: black and gold, a glamorous night stage (shared with the Kaiser)
b = {
    "note": "依頼主 2026-12-05：MISAKO⭐︎ の水星の船（海ごとの場面、船21）とホームのミニ船。ちび（design/cast/misako/misako-chibi.png）ができてから回す。実行：Actions の「UI art」を queue=design/misako-ship-art-queue.json。",
    "dir": "../../../design/cast/misako",
    "png": True,
    "always": "",
    "redo": [],
    "ledger": "design/cast/misako/costs.md",
    "items": [
        {
            "id": "misako-sea", "model": "bytedance:seedream@5.0-flash", "w": 1152, "h": 2048, "size": [864, 1536],
            "refs": [f"design/cast/ship-sea/sea-{SHIP}.jpg", "design/cast/misako/misako-chibi.png"],
            "prompt": "Edit the FIRST reference picture: keep EXACTLY the same scene - the same ship (design, shape, colours, ornaments, lights), "
            "the same night sea, splash, reflections, sky, aurora, moon and horizon, the same camera, position, size and framing - and change "
            "nothing else. The ONLY addition: the character of the SECOND reference picture (a small old lady in a burgundy coat, black hair bun, "
            "gold cat-eye sunglasses, pearl necklace), drawn as a cute deformed chibi in the same anime illustration style as the scene, standing "
            "behind the DJ booth on the front deck, facing the viewer, both hands on the turntables, happily DJing, lit by the ship's own lights. "
            "SCALE: the character is SMALL - its whole height at most one tenth of the picture height - standing BEHIND the booth so only its upper "
            "body shows above it. Nothing is added to the open night sky above the ship.",
        },
        {
            "id": "misako-mini", "model": "bytedance:seedream@5.0-flash", "w": 1024, "h": 1024, "size": [1024, 1024], "png": False, "cut": True,
            "refs": [f"design/cast/miniboat/boatg-{SHIP}.jpg", "design/cast/misako/misako-chibi.png"],
            "prompt": "Draw THIS character (the SECOND reference picture: keep the face, hair bun, gold cat-eye sunglasses, burgundy coat, pearls and "
            "colours exactly) as a cute chibi DJ standing BEHIND the DJ booth of THIS mini boat (the FIRST reference picture: keep the boat exactly "
            "the same shape, motifs, colours and lights), the character FACING THE VIEWER, looking at the camera, BOTH hands on the turntables; the "
            "booth in front of the character with its front panel facing the camera. SIZE: the character BIG - about as tall as the boat hull is "
            "high, the head and face large and clearly visible above the booth; the boat only a little bigger than the character. On a plain flat "
            "light grey background, no shadow.",
        },
    ],
}

for path, q in (("design/misako-art-queue.json", a), ("design/misako-ship-art-queue.json", b)):
    with open(path, "w", encoding="utf-8") as f:
        f.write(json.dumps(q, ensure_ascii=False, indent=1) + "\n")
print("written")
