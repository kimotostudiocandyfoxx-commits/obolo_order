"""
Build the in-app homophone dictionary (reading → kanji words) for the voice-fix candidates
(client 2026-12-10: tap a misheard word → numbered candidates, free, on the phone).

Source: mecab-ipadic-2.7.0-20070801 (via the npm package mecab-ipadic-seed@0.0.2, lib/dict/*.csv),
copyright NAIST — its licence allows use, reproduction and distribution with the notice kept
(see apps/web/public/dict/IPADIC-NOTICE.txt). Not GPL.

Usage: python3 -I scripts/voice-dict/build.py <path to lib/dict> <out.json>
Output: {"v":1,"r":{"きょう":["今日","京","強",...], ...}} — readings in hiragana, words ordered by IPADIC's word
cost (lower = more common), at most 8 per reading, only words with at least one kanji.
"""
import csv
import json
import math
import os
import re
import sys

KANJI = re.compile(r'[一-鿿々]')
FILES = ['Noun.csv', 'Noun.adjv.csv', 'Noun.adverbal.csv', 'Noun.verbal.csv', 'Noun.proper.csv', 'Noun.place.csv',
         'Noun.name.csv', 'Noun.org.csv', 'Noun.others.csv', 'Noun.nai.csv', 'Verb.csv', 'Adj.csv', 'Adverb.csv',
         'Adnominal.csv', 'Conjunction.csv', 'Interjection.csv', 'Prefix.csv', 'Suffix.csv']
MAX_PER = 8
MAX_READ = 10
# proper names are many and rare: only the commonest few join a reading
PROPER_COST_MAX = 7000
PROPER = ('Noun.proper.csv', 'Noun.name.csv', 'Noun.org.csv', 'Noun.place.csv')


def hira(kata: str) -> str:
    return ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in kata)


def main(src: str, out: str) -> None:
    best: dict = {}
    for f in FILES:
        p = os.path.join(src, f)
        if not os.path.exists(p):
            continue
        proper = f in PROPER
        with open(p, encoding='utf-8', errors='ignore') as fh:
            for row in csv.reader(fh):
                if len(row) < 12:
                    continue
                surf, cost, read = row[0], int(row[3]), row[11]
                # conjugated (not base) forms and lone kanji read with several kana (狂 for きょう) are rarely meant
                if row[9] not in ('*', '基本形'):
                    cost += 2500
                if len(surf) == 1 and len(read) >= 2:
                    cost += 1800
                if not KANJI.search(surf) or not read or read == '*' or len(read) > MAX_READ:
                    continue
                if proper and cost > PROPER_COST_MAX:
                    continue
                d = best.setdefault(hira(read), {})
                if surf not in d or cost < d[surf]:
                    d[surf] = cost
    # IPADIC's cost alone puts rare characters first (饗 before 京): a word is pushed down by its rarest kanji, counted
    # by how many dictionary words use that kanji (common kanji appear in thousands of words)
    freq: dict = {}
    for d in best.values():
        for s in d:
            for c in set(s):
                if KANJI.match(c):
                    freq[c] = freq.get(c, 0) + 1

    def score(item):
        s, cost = item
        rare = min((freq.get(c, 1) for c in s if KANJI.match(c)), default=1)
        return cost - 700 * math.log2(rare + 1)

    table = {r: [s for s, _ in sorted(d.items(), key=score)[:MAX_PER]] for r, d in best.items()}
    with open(out, 'w', encoding='utf-8') as fh:
        json.dump({'v': 1, 'r': table}, fh, ensure_ascii=False, separators=(',', ':'))
    print(len(table), 'readings', os.path.getsize(out), 'bytes')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
