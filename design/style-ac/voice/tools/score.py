"""round 2 scores: character error (speech-to-text vs the text, kana) per voice × treatment, + smoothness"""
import json, re, unicodedata, statistics, sys
import pyopenjtalk
stt = json.load(open(sys.argv[1]))
sm = json.load(open(sys.argv[2]))
H = {'a': 'ねえ、さっきの曲すごくよかったよ！', 'b': '土星のライブ、一緒に行こうよ。', 'c': '駅前のパン屋さん、めっちゃおいしかった！'}
kana = lambda t: re.sub(r'[^ァ-ヴ]', '', pyopenjtalk.g2p(unicodedata.normalize('NFKC', t), kana=True))
def lev(a, b):
    d = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        p, d[0] = d[0], i
        for j, cb in enumerate(b, 1):
            p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (ca != cb))
    return d[-1]
rows = {}
for f, v in stt.items():
    parts = f[:-4].split('-')
    voice, line, treat = parts[0], parts[1], '-'.join(parts[2:])
    c = min(1.0, lev(kana(H[line]), kana(v['text'])) / len(kana(H[line])))
    rows.setdefault((voice, treat), []).append((c, sm.get(f, {}).get('flux'), sm.get(f, {}).get('wobble_db')))
out = []
for (voice, treat), r in rows.items():
    out.append({'voice': voice, 'treat': treat, 'cer': round(statistics.mean(x[0] for x in r), 3), 'flux': round(statistics.mean(x[1] for x in r if x[1] is not None), 4) if any(x[1] for x in r) else None, 'n': len(r)})
json.dump(out, open(sys.argv[3], 'w'), ensure_ascii=False, indent=0)
by_t = {}
for o in out:
    by_t.setdefault(o['treat'], []).append(o['cer'])
print('per treatment (mean CER over voices):')
for t, c in sorted(by_t.items(), key=lambda x: statistics.mean(x[1])):
    print(' ', t, round(statistics.mean(c), 3), len(c))
by_v = {}
for o in out:
    by_v.setdefault(o['voice'], []).append(o['cer'])
print('per voice (mean CER over treatments):')
for v, c in sorted(by_v.items(), key=lambda x: statistics.mean(x[1])):
    print(' ', v, round(statistics.mean(c), 3))
