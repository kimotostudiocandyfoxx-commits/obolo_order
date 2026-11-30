#!/usr/bin/env python3
"""M-R370 (client 2026-11-30): the background-removal model's mask of every picture a script cuts out — the model is the
primary judge of the shape (scripts/lib/modelcut.py), the key colour only helps. One Runware call per picture, once:
the mask (the model's alpha, one byte a pixel, at the painting's own size) is kept in art/cut-masks/<name>.png so every
later cut, re-cut and check runs on it for free.

The queue: design/cut-mask-queue.json {"model": "runware:109@1", "items": [{"name": "kor4-ika", "src": "<path>"}]} —
`src` a path in the repository, or "<branch>:<path>" for a picture on another branch (fetched by the workflow).
Same task as the API (packages/ai/src/images.ts runwareCutoutTask). Costs are added up in art/cut-masks/costs.json.
Run by .github/workflows/cut-masks.yml (RUNWARE_API_KEY). MAX_MASKS caps one run (default 400).
"""
import base64
import io
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
import uuid

from PIL import Image

QUEUE = sys.argv[1] if len(sys.argv) > 1 else 'design/cut-mask-queue.json'
OUT = 'art/cut-masks'
KEY = os.environ.get('RUNWARE_API_KEY', '')
MAX = int(os.environ.get('MAX_MASKS') or 400)


def source(spec):
    if os.path.exists(spec):
        return open(spec, 'rb').read()
    ref, _, path = spec.partition(':')
    return subprocess.run(['git', 'show', f'origin/{ref}:{path}'], check=True, capture_output=True).stdout


def runware(task, timeout=120):
    req = urllib.request.Request('https://api.runware.ai/v1', data=json.dumps([task]).encode(),
                                 headers={'content-type': 'application/json', 'Authorization': f'Bearer {KEY}'})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        body = e.read().decode('utf-8', 'replace')
        try:
            return json.loads(body or '{}')
        except ValueError:
            return {'errors': [{'http': e.code, 'body': body[:400]}]}
    except (urllib.error.URLError, TimeoutError) as e:
        return {'errors': [{'error': str(e)[:200]}]}


def smaller(data):
    """the picture again as a 1024 px JPEG (a picture Runware refuses as it is)"""
    im = Image.open(io.BytesIO(data)).convert('RGB')
    im.thumbnail((1024, 1024))
    b = io.BytesIO()
    im.save(b, 'JPEG', quality=92)
    return b.getvalue()


def main():
    if not KEY:
        sys.exit('RUNWARE_API_KEY is not set')
    q = json.load(open(QUEUE))
    model = q.get('model') or 'runware:109@1'
    os.makedirs(OUT, exist_ok=True)
    cpath = os.path.join(OUT, 'costs.json')
    costs = json.load(open(cpath)) if os.path.exists(cpath) else {'model': model, 'calls': 0, 'usd': 0.0, 'items': {}}
    done = 0
    failed = []
    for it in q['items']:
        dst = os.path.join(OUT, f"{it['name']}.png")
        if os.path.exists(dst):
            continue
        if done >= MAX:
            break
        try:
            data = source(it['src'])
        except Exception as e:  # noqa: BLE001
            failed.append(it['name'])
            print('NO SOURCE', it['name'], str(e)[:200])
            continue
        size = Image.open(io.BytesIO(data)).size
        got = None
        for attempt in range(3):
            # the 2nd and 3rd tries send the picture re-encoded (a refused upload)
            body = data if attempt == 0 else smaller(data)
            mime = 'image/png' if body[:1] == b'\x89' else 'image/jpeg'
            task = {'taskType': 'removeBackground', 'taskUUID': str(uuid.uuid4()), 'model': model,
                    'inputImage': f'data:{mime};base64,{base64.b64encode(body).decode()}', 'outputType': 'URL', 'outputFormat': 'PNG', 'includeCost': True}
            got = runware(task)
            d = (got.get('data') or [{}])[0]
            if d.get('imageURL') and not got.get('errors'):
                break
            time.sleep(3 * (attempt + 1))
        d = (got.get('data') or [{}])[0]
        url = d.get('imageURL')
        if not url:
            failed.append(it['name'])
            print('FAILED', it['name'], json.dumps(got.get('errors') or got)[:300])
            continue
        with urllib.request.urlopen(url, timeout=120) as r:
            cut = Image.open(io.BytesIO(r.read())).convert('RGBA')
        a = cut.getchannel('A')
        if a.size != size:
            a = a.resize(size, Image.BILINEAR)
        a.save(dst, optimize=True)
        cost = d.get('cost') or 0
        costs['calls'] += 1
        costs['usd'] = round(costs['usd'] + cost, 6)
        costs['items'][it['name']] = cost
        done += 1
        print(it['name'], size, cost)
        json.dump(costs, open(cpath, 'w'), indent=1)
    json.dump(costs, open(cpath, 'w'), indent=1)
    print(f'{done} mask(s) made this run, {costs["calls"]} calls in all, ${costs["usd"]:.4f}')
    if failed:
        sys.exit(f'{len(failed)} failed: {failed}')


if __name__ == '__main__':
    main()
