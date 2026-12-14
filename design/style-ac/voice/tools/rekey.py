"""Rename a built bank's word keys to the reading's long-vowel spelling (stockbank.long_form), in place."""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
os.environ.setdefault('BANK_SRC', '')
import intel  # noqa: E402

src = open(os.path.join(os.path.dirname(__file__), 'stockbank.py')).read()
ns = {'intel': intel}
exec(src[src.index('def long_form'):src.index('\n\n\nfor w, lst')], ns)
for p in sys.argv[1:]:
    j = json.load(open(p))
    words = {}
    for w, v in j['words'].items():
        words.setdefault(ns['long_form'](w), v)
    j['words'] = words
    json.dump(j, open(p, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(p, len(words))
