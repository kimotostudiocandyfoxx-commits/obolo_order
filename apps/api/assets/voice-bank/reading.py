"""声のバンク: a message's reading for the stock voices (client 2026-12-14), one JSON line in → one JSON line out.
in  {"id": 1, "text": "今日もいい天気だね"}
out {"id": 1, "kana": "キョーモイイテンキダネ", "accent": [0,1,1,1,1,1,0,0,0,0]}
OpenJTalk (pyopenjtalk; OpenJTalk modified BSD, NAIST-jdic BSD): the kana, and per mora 1 high / 0 low from the
full-context labels (accent type and the mora's place in its accent phrase). A long-lived process: the dictionary loads once.
"""
import json, sys

import pyopenjtalk

MORA_PH = {'a', 'i', 'u', 'e', 'o', 'A', 'I', 'U', 'E', 'O', 'N', 'cl'}


def accent(text):
    hl = []
    for lab in pyopenjtalk.extract_fullcontext(text):
        p = lab.split('-')[1].split('+')[0]
        if p not in MORA_PH:
            continue
        try:
            a2 = lab.split('/A:')[1].split('+')[1]
            f = lab.split('/F:')[1].split('#')[0]
            if a2 == 'xx' or 'xx' in f:
                hl.append(0)
                continue
            pos, typ = int(a2), int(f.split('_')[1])
        except Exception:
            hl.append(0)
            continue
        if typ == 0:
            hl.append(0 if pos == 1 else 1)
        elif typ == 1:
            hl.append(1 if pos == 1 else 0)
        else:
            hl.append(0 if pos == 1 else (1 if pos <= typ else 0))
    return hl


for line in sys.stdin:
    try:
        req = json.loads(line)
        text = req.get('text', '')
        out = {'id': req.get('id'), 'kana': pyopenjtalk.g2p(text, kana=True), 'accent': accent(text)}
    except Exception as e:  # noqa: BLE001
        out = {'id': None, 'error': str(e)[:200]}
    sys.stdout.write(json.dumps(out, ensure_ascii=False) + '\n')
    sys.stdout.flush()
