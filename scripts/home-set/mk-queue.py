"""
The planet homes repainted as stage sets (client 2026-12-08, ホームの設計: 「ホーム自体を変えた方がいいと判断した場所はホームも
変えて良い。いいものができる、狙ったものができるまで作り直してよい。」): each home painted with its three things in it —
the seat front left, the vehicle back left, your own place back right — and the residents' middle left open.
Upright 9:16 and wide 16:9. The scene is written once per planet, so the times of day (朝・昼・夕・夜, the next step) can be
painted in the same composition by swapping the light line.

  python3 scripts/home-set/mk-queue.py design/home-set-art-queue.json
"""
import json
import sys

P = 'saturn jupiter mercury mars venus neptune pluto uranus'.split()
W = {
    'saturn': dict(
        world="a dreamy pastel candy world on Saturn: cotton-candy lavender, peach, mint and baby-pink sky with a soft rainbow arch, puffy pastel clouds and little sparkles",
        floor_p="A GIANT glossy black vinyl record lies flat as the floor in the lower middle: its centre at 48% across and 70% down, so wide that its left and right edges run off the picture, its far edge at about 52% down and its near edge at about 89% down, a pastel iridescent label in its middle and a mint tonearm resting at its right; puffy pastel cloud banks and candy pebbles around and behind it",
        floor_w="A GIANT glossy black vinyl record lies flat as the floor in the middle: its centre at 50% across and 70% down, its left edge at about 8% and right edge at about 92% across, its far edge at about 44% down and its near edge running off the bottom, a pastel iridescent label in its middle, a mint tonearm at its right; puffy pastel cloud banks and candy pebbles around it",
        seat="the round pastel DJ-booth lounge sofa with heart cushions and a little turntable table (exactly as in the reference picture)", seat_on="on soft pastel cloud cushions",
        ride="the cute record kart with vinyl-record wheels (exactly as in the reference picture)", ride_on="parked on a raised pastel cloud terrace with a tiny candy-striped landing strip",
        mine="the pastel rainbow jukebox (exactly as in the reference picture)", mine_on="standing on a raised pastel cloud terrace"),
    'jupiter': dict(
        world="a magical sunlit forest on Jupiter: giant ancient trees with fairy lights frame the left and right edges, the swirling golden-cream Jupiter sky glows through the canopy at the top",
        floor_p="A soft mossy meadow fills the picture from about 30% down to the bottom: an open, inviting clearing in the middle with a gently winding glowing path, ferns, tiny glowing mushrooms and fireflies at the edges",
        floor_w="A soft mossy meadow fills the picture from about 38% down to the bottom: a wide open clearing in the middle with a gently winding glowing path, ferns and tiny glowing mushrooms at the edges",
        seat="the party throne grown from tree roots with a red velvet seat and fairy lights (exactly as in the reference picture)", seat_on="on the moss among ferns and glowing mushrooms",
        ride="the leaf-winged wooden propeller biplane (exactly as in the reference picture), nose pointing to the right", ride_on="parked on a small grassy runway clearing",
        mine="the little vine-arch atelier with an easel and a stool (exactly as in the reference picture)", mine_on="at the foot of a big tree"),
    'mercury': dict(
        world="a fantasy night harbour on Mercury: a green-violet aurora and a big full moon in the starry sky, a far shore of glittering castle towns along the horizon",
        floor_p="The far shore sits at about 24-32% down; below it the calm deep-blue sea, sparkling with moonlight and aurora reflections, fills the picture to the bottom; the middle of the sea is open and calm (little boats will sail there)",
        floor_w="The far shore sits at about 28-38% down; below it the calm deep-blue sea, sparkling with moonlight and aurora reflections, fills the picture to the bottom; the middle of the sea is open and calm (little boats will sail there)",
        seat="the striped beach chair with a little side table and lantern (exactly as in the reference picture)", seat_on="on a round wooden dock platform with lantern posts, standing in the water",
        ride="the small wooden sailboat with a glowing lantern (exactly as in the reference picture)", ride_on="moored at a short wooden jetty on the water",
        mine="the tiny round island with a palm tree and a cosy cottage with a glowing window (exactly as in the reference picture)", mine_on="floating on the sea"),
    'mars': dict(
        world="a neon night city on Mars: a huge ringed red planet in a starry crimson-violet sky, a skyline of crystal spires glowing magenta and violet",
        floor_p="The crystal-spire skyline runs along about 42-55% down; a glossy neon-lit deck and boulevard reflecting the lights fills the lower part; the middle of the picture is open (floating riders will hover there)",
        floor_w="The crystal-spire skyline runs along about 45-60% down; a glossy neon-lit deck reflecting the lights fills the lower part; the middle of the picture is open (floating riders will hover there)",
        seat="the red velvet theatre loveseat with a popcorn holder (exactly as in the reference picture)", seat_on="on a raised neon-edged theatre terrace",
        ride="the glossy flying saucer UFO with a glass dome and pink neon ring (exactly as in the reference picture)", ride_on="resting on a floating glowing neon landing pad that hovers in the sky",
        mine="the drive-in ticket booth with marquee lights and red curtains (exactly as in the reference picture)", mine_on="on a floating glowing neon platform that hovers in the sky"),
    'venus': dict(
        world="a sunset sea of clouds on Venus: golden-peach and rose sky with a soft sun glow, a small glass-dome observatory on a far cloud island near the horizon",
        floor_p="A vast soft cloud floor, layered and walkable like a stage, fills the picture from about 30% down to the bottom, lit warm gold and rose; the middle is open soft cloud",
        floor_w="A vast soft cloud floor, layered and walkable like a stage, fills the picture from about 38% down to the bottom, lit warm gold and rose; the middle is open soft cloud",
        seat="the pink velvet shell armchair with a little gold side table and vintage radio (exactly as in the reference picture)", seat_on="on a fluffy sunlit cloud",
        ride="the rose-gold surfboard (exactly as in the reference picture), lying on top of a curling cloud wave, clearly visible and big", ride_on="resting on the crest of a curling cloud wave",
        mine="the little round copper radio station with an antenna (exactly as in the reference picture)", mine_on="on a round cloud mound"),
    'neptune': dict(
        world="a magical deep-sea world on Neptune, wondrous and friendly, NOT scary: bright bioluminescent turquoise, violet and pink glow, soft sunbeams filtering down from the surface at the top, bubbles and cute glowing jellyfish",
        floor_p="A pale sandy seabed with glowing coral, seaweed and shells fills the picture from about 32% down to the bottom; the middle is open sand softly lit",
        floor_w="A pale sandy seabed with glowing coral, seaweed and shells fills the picture from about 40% down to the bottom; the middle is open sand softly lit",
        seat="the iridescent giant scallop-shell chair (exactly as in the reference picture)", seat_on="on a bed of glowing coral",
        ride="the yellow submarine with a round window (exactly as in the reference picture), nose pointing to the right", ride_on="docked on a glowing coral reef ledge",
        mine="the glowing neon arcade cabinet (exactly as in the reference picture)", mine_on="in a cosy nook of coral and shells"),
    'pluto': dict(
        world="a calm moonlit snowy night on Pluto: a big soft full moon, a starry indigo sky, a tall gothic library tower with warm glowing windows on a far snowy hill, floating paper lanterns",
        floor_p="A soft snowfield with gentle drifts fills the picture from about 32% down to the bottom, dotted with warm little lanterns; the middle is open snow",
        floor_w="A soft snowfield with gentle drifts fills the picture from about 40% down to the bottom, dotted with warm little lanterns; the middle is open snow",
        seat="the deep-blue wingback armchair beside a small stone fireplace with a warm fire (exactly as in the reference picture)", seat_on="on a round rug laid on the snow",
        ride="the wooden sled with curled runners, a red blanket and a lantern (exactly as in the reference picture), pointing to the right", ride_on="waiting at the top of a gentle snowy slope",
        mine="the tall gothic bookcase door glowing warm inside (exactly as in the reference picture)", mine_on="standing on the snow, lit by its own warm light"),
    'uranus': dict(
        world="a pastel candy fashion street on Uranus: bright sky blue with pastel rings, floating hearts and stars, a cute pastel town skyline on the horizon",
        floor_p="A wide glossy pastel promenade with swirled pastel tiles, like a fashion boulevard, fills the picture from about 32% down to the bottom; the middle is open pavement",
        floor_w="A wide glossy pastel promenade with swirled pastel tiles, like a fashion boulevard, fills the picture from about 40% down to the bottom; the middle is open pavement",
        seat="the pink heart-backed velvet chair with a little camera beside it (exactly as in the reference picture)", seat_on="at the edge of a pastel runway",
        ride="the big bunch of pastel balloons tied to a little gift box (exactly as in the reference picture)", ride_on="tied at the side of the street",
        mine="the pastel shop cart with a striped awning (exactly as in the reference picture)", mine_on="on the pavement"),
}
LAY = {
    'p': dict(
        seat="FRONT-LEFT, near and large: {seat}, {seat_on}, in the bottom-left corner, filling from 2% to 44% across, its top at about 72% down and its base at about 95% down (it may run a little off the left edge), turned toward the centre",
        ride="BACK-LEFT in the mid-ground: {ride}, {ride_on}, its base at about 38% down, filling from about 8% to 36% across, about 15% of the picture's height tall, turned toward the centre",
        mine="BACK-RIGHT in the mid-ground: {mine}, {mine_on}, its base at about 38% down, filling from about 64% to 92% across, about 16% of the picture's height tall, turned toward the centre",
        frame="Vertical 9:16 picture. The camera looks gently down (about 25 degrees) so the ground reads as a stage with clear depth: foreground, mid-ground, far background. Keep the outer 9% at the left and right edges and the top 8% free of anything important (they may be cropped); the top 8% simple (a menu bar goes there)."),
    'w': dict(
        seat="FRONT-LEFT, near and large: {seat}, {seat_on}, in the bottom-left, filling from about 9% to 31% across, its top at about 58% down and its base at about 95% down, turned toward the centre",
        ride="BACK-LEFT in the mid-ground: {ride}, {ride_on}, its base at about 54% down, filling from about 11% to 29% across, about 22% of the picture's height tall, turned toward the centre",
        mine="BACK-RIGHT in the mid-ground: {mine}, {mine_on}, its base at about 56% down, filling from about 71% to 89% across, about 26% of the picture's height tall, turned toward the centre",
        frame="Wide 16:9 picture. The camera looks gently down (about 20 degrees) so the ground reads as a wide stage with clear depth: foreground, mid-ground, far background. Keep the outer 8% at the left and right edges and the top 7% free of anything important (they may be cropped)."),
}
MID = {
    'p': "The MIDDLE of the picture (from about 30% to 70% across and from 40% to 92% down) is OPEN ground with nothing tall in it - an inviting stage where small characters will stand later (leave it empty).",
    'w': "The MIDDLE of the picture (from about 33% to 67% across and from 35% to 95% down) is OPEN ground with nothing tall in it - an inviting stage where small characters will stand later (leave it empty).",
}
TAIL = (
    "The three objects must look painted INTO this scene: the same perspective as the ground, the same light and colour, soft contact shadows, glow from nearby lights, each clearly readable and inviting to touch. "
    "The FIRST reference picture shows this planet's world, art style and palette: keep its mood, colours and landmarks but paint a new, richer, deeper composition as described. The other three reference pictures show the exact designs of the seat, the vehicle and the place: keep those designs and colours. "
    "STYLE: high-end anime film key-art background, painterly cel shading, clean line art, rich charming detail, luminous light, crisp. NOT photoreal, NOT a 3D render. "
    "No people, no characters, no animals, nobody sitting or riding. No text, no letters, no numbers, no logos, no watermark, no UI."
)


def prompt(p: str, lay: str) -> str:
    w = W[p]
    L = LAY[lay]
    return " ".join([
        L['frame'], f"SCENE: {w['world']}. {w['floor_' + lay]}.",
        "Three objects stand in the scene like a stage set:",
        "1) " + L['seat'].format(**w) + ".", "2) " + L['ride'].format(**w) + ".", "3) " + L['mine'].format(**w) + ".",
        MID[lay], TAIL,
    ])


def main(out: str) -> None:
    items = []
    for p in P:
        refs = [f"apps/web/public/planets/bg-{p}.webp"] + [f"design/cast/home-objects/{p}-{k}.jpg" for k in ('seat', 'ride', 'mine')]
        for v in ('a', 'b'):
            items.append(dict(id=f"{p}-p-{v}", ja=f"{p} たて {v}", model="openai:gpt-image@2.5-sunburst", w=864, h=1536, size=[864, 1536], quality="high", always=False, refs=refs, prompt=prompt(p, 'p')))
        items.append(dict(id=f"{p}-w-a", ja=f"{p} よこ a", model="openai:gpt-image@2.5-sunburst", w=1536, h=864, size=[1536, 864], quality="high", always=False, refs=refs, prompt=prompt(p, 'w')))
    q = {
        "note": "依頼主 2026-12-08（ホームの設計・背景から作り直してよい）：各惑星のホームを『手前の左＝すわる／左の奥＝乗り物／右の奥＝自分の場所』の舞台として描き直す。たて 9:16 と よこ 16:9。scripts/home-set/mk-queue.py で作る（朝・昼・夕・夜は同じ構図で光だけ変えて描き分ける）。",
        "dir": "../../../design/cast/home-set", "png": False, "always": "", "quality": "high", "redo": [],
        "ledger": "design/cast/home-set/costs.md", "maxYen": 900, "budgetYen": 900, "expectYen": 8, "items": items,
    }
    with open(out, 'w') as f:
        json.dump(q, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(len(items), 'items')


if __name__ == '__main__':
    main(sys.argv[1])
