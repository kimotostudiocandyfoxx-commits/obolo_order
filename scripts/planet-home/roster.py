"""The oshi roster's figures on every planet (M-R341 / M-R342; handoff planets-08 chapter 2) — one list for
roster-figures.py (the cut), cut_check.py (the check) and the M-R370 re-cut:
  - Saturn   kor4-<key>   → fig-saturn-<key>.webp, 220 px   · the chibi that pops out: chibi-<key> → chibi-<key>.webp, 300 px
  - Jupiter  chibi4-<key> → fig-jupiter-<key>.webp, 260 px
  - Mercury  ship4-<key>  → fig-mercury-<key>.webp, 260 px
  - Mars / Venus / Uranus / Pluto / Neptune  p5-<planet>-<key> → fig-<planet>-<key>.webp, 220 px
`how`: what the painting was painted on — 'key' (chroma green) or 'white' (the lab's paintings of before M-R370)."""
NEW = 'sapon gari ebi uni ika shari kani kaiser freezy hipokin bossg longg hatg croco onimonk'.split()
OLD = 'kimorin monban mikie brother sister user'.split()
KEYS = NEW + OLD


def figures(keys=KEYS):
    out = []
    for k in keys:
        for src, name, how, size, q in [
            (f'chibi-{k}', f'chibi-{k}', 'key', 300, 86),
            (f'kor4-{k}', f'fig-saturn-{k}', 'white', 220, 88),
            (f'chibi4-{k}', f'fig-jupiter-{k}', 'key', 260, 86),
            (f'ship4-{k}', f'fig-mercury-{k}', 'white', 260, 88),
            *[(f'p5-{pl}-{k}', f'fig-{pl}-{k}', 'white', 220, 84) for pl in ['mars', 'venus', 'uranus', 'pluto', 'neptune']],
        ]:
            out.append({'key': k, 'src': src, 'name': name, 'how': how, 'size': size, 'q': q, 'planet': name.split('-')[1]})
    return out


FIGURES = figures()
