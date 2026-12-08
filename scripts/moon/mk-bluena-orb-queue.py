#!/usr/bin/env python3
"""Write design/bluena-orb-art-queue.json: Bluena's new look (client 2026-12-08) — a mystical capture/storage orb, ORIGINAL
(not any famous game's ball: no red/white split, no centre button): a moonstone / crystal orb with gold bands, a glowing
rune seam that opens with light, tiny constellations inside, a soft inner glow in the Moon's palette. Four pictures, cut
out: closed (the composer icon), opening (the seam of light), open (light pouring out, used for the hand-over), and a
second closed take to choose from.

  python3 scripts/moon/mk-bluena-orb-queue.py
"""
import json

NO_TEXT = "No text, no letters, no numbers, no logos, no watermark, no UI. No people, no characters, no animals, no hands."
CUT = " The orb alone, centred, filling about 80% of the frame. Everything around it is plain flat light-grey (#C8C8C8), nothing else in the picture, no floor, no shadow on the background."
STYLE = (
    "STYLE: high-end anime film key-art quality, rich painterly detail, crisp clean edges, magical and mysterious, NOT photoreal, NOT a 3D plastic toy render. "
    "Palette of a moonlit temple: pearly moonstone white and pale lavender-blue glass, soft gold, deep midnight blue inside, cyan-white starlight. "
)
ORB = (
    "BLUENA: an original mystical storage orb, the size of an apple, that keeps a person's treasures inside. It is a perfect sphere of translucent "
    "moonstone crystal with a milky pearly sheen, wrapped by two thin elegant gold bands that cross like the rings of an armillary sphere, the bands "
    "engraved with tiny crescent moons. Around its equator runs a thin seam inlaid with small glowing runes. Inside the crystal float tiny "
    "constellations (dots of starlight joined by faint lines) and a faint swirl of nebula, glowing softly from within. It is NOT a Poké Ball: no red, "
    "no white/red halves, no black band, no centre button. "
)
items = []


def add(id, ja, prompt):
    items.append({
        "id": id,
        "ja": ja,
        "model": "openai:gpt-image@2.5-sunburst",
        "w": 1024,
        "h": 1024,
        "size": [1024, 1024],
        "quality": "high",
        "always": False,
        "refs": [],
        "cut": True,
        "prompt": STYLE + ORB + prompt + CUT + " " + NO_TEXT,
    })


add("orb-closed", "ブルーナ：閉じている（入力欄のアイコン）", "State: CLOSED and resting, the seam a thin calm line of soft cyan light, the runes faintly glowing, seen from slightly above at a three-quarter angle so both gold bands read clearly.")
add("orb-closed-b", "ブルーナ：閉じている（別案）", "State: CLOSED, seen straight on, the gold bands crossing in an elegant X, a small crescent-moon gold clasp where they meet on the front, the inner constellations a little brighter.")
add("orb-opening", "ブルーナ：ひらきはじめ（光の継ぎ目）", "State: OPENING: the runes along the seam blaze bright, and the seam has just parted a finger's width, bright white-gold light spilling out of the crack in a thin horizontal fan, little sparks drifting.")
add("orb-open", "ブルーナ：ひらいて光があふれる", "State: OPEN: the upper half has lifted and tilted back like a lid on the gold band hinge, a column of soft white-gold and cyan light pouring up out of it with tiny stars and sparkles rising, the inside glowing like a night sky.")

# The composer's second icon (client 2026-12-08): a "phone" that sends files from the device — a deformed, mystical little phone
# in the same family as Bluena: a rounded moonstone tablet with a glowing rune screen, gold rim. Same cut-out, same palette.
PHONE = (
    "OBJECT: an original magical little phone, simplified and cutely deformed (chunky, very rounded, like a smooth river pebble standing upright), "
    "made of the same pearly translucent moonstone crystal with a thin soft-gold rim engraved with tiny crescent moons. Its front is a softly glowing "
    "screen of deep midnight-blue glass with a single bright cyan-white rune-like sparkle and a few tiny stars in it, light seeping from the edges. "
    "A small round gold lens like a tiny moon at the top. No buttons, no brand, no real-world device details, no text on the screen. "
)


def addp(id, ja, prompt):
    items.append({
        "id": id, "ja": ja, "model": "openai:gpt-image@2.5-sunburst", "w": 1024, "h": 1024, "size": [1024, 1024],
        "quality": "high", "always": False, "refs": [], "cut": True,
        "prompt": STYLE + PHONE + prompt + CUT.replace("The orb alone", "The phone alone") + " " + NO_TEXT,
    })


addp("phone", "月のスマホ：入力欄のアイコン", "Seen straight from the front, standing upright, slightly tilted, the screen glowing calmly.")
addp("phone-b", "月のスマホ：別案", "Seen at a gentle three-quarter angle, a little thicker and rounder, a soft halo of starlight around the screen.")

q = {
    "note": "依頼主 2026-12-08（ブルーナの新しい見た目：神秘的な、しまっておくオーブ。有名なゲームのボールのまねはしない）。4枚、切り抜き。",
    "dir": "../../../design/cast/bluena-orb",
    "png": False,
    "always": "",
    "quality": "high",
    "redo": [],
    "ledger": "design/cast/bluena-orb/costs.md",
    "maxYen": 80,
    "expectYen": 9,
    "items": items,
}
json.dump(q, open("design/bluena-orb-art-queue.json", "w"), ensure_ascii=False, indent=2)
print(len(items), "items")
