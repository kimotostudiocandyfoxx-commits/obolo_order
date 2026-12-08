"""
Retries for the home sets' clean plates (scripts/home-set/export.py): where the first edit left a thing in place (the
boat and island on the sea, the UFO on its pad, the surfboard on its cloud), the edit asked again naming exactly what
goes and what fills its place.

  python3 scripts/home-set/retry.py <id> [<id> …]
"""
import json
import sys

Q = 'design/home-set-art-queue.json'
SPEC = {
    'mercury-p-clean': ("the small wooden sailboat with its lantern and its little jetty (upper left), the tiny island with the palm tree and cottage (upper right) and the beach chair with its side table (lower left; keep the round wooden dock platform itself)",
                        "open calm sea water with moonlight reflections (and the far shore where it shows), and the bare wooden dock floor"),
    'mercury-w-clean': ("the small wooden sailboat with its lantern and its little jetty (upper left), the tiny island with the palm tree and cottage (right) and the beach chair with its side table (lower left; keep the round wooden dock platform itself)",
                        "open calm sea water with moonlight reflections (and the far shore where it shows), and the bare wooden dock floor"),
    'mars-p-clean': ("the flying saucer UFO together with its glowing landing pad (upper left), the drive-in ticket booth together with its floating platform (upper right) and the red velvet theatre loveseat (lower left; keep the terrace floor)",
                     "open night sky with the far crystal-spire skyline, and the bare terrace floor below"),
    'venus-w-clean': ("the rose-gold surfboard (upper left), the little round copper radio station (right) and the pink armchair with its side table and radio (lower left)",
                      "soft open clouds"),
}


def main(ids: list[str]) -> None:
    q = json.load(open(Q))
    for x in q['items']:
        if x['id'] in SPEC:
            gone, fill = SPEC[x['id']]
            x['prompt'] = (
                f"Edit the FIRST picture ONLY inside the white areas of the mask. COMPLETELY REMOVE {gone} - nothing of them may remain, "
                f"not even a faint shape or reflection - and paint only {fill} there, continuing the scene seamlessly in the same perspective, "
                "light, colours and painterly anime style. Put NOTHING new there: no boats, no islands, no vehicles, no buildings, no furniture, "
                "no characters, no text. Everything outside the white areas stays exactly as it is."
            )
    q['redo'] = sorted(set(q.get('redo', [])) | set(ids))
    json.dump(q, open(Q, 'w'), ensure_ascii=False, indent=2)
    open(Q, 'a').write('\n')
    print('redo', q['redo'])


if __name__ == '__main__':
    main(sys.argv[1:])
