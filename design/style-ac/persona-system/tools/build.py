# persona v5 prototype: bake every starter body and the test members' head sets into apps/web/public/lab/persona5 and
# write its manifest.json (read by /lab/persona5). All code, no painting.
import json, subprocess, os, sys
D = 'design/style-ac/persona-system'; PUB = 'apps/web/public/lab/persona5'; WEB = '/lab/persona5'
os.makedirs(f'{PUB}/body', exist_ok=True); os.makedirs(f'{PUB}/head', exist_ok=True); os.makedirs(f'{D}/win', exist_ok=True)
T = json.load(open(f'{D}/starter-types.json'))
py = lambda *a: subprocess.run([sys.executable, *a], check=True, capture_output=True, text=True).stdout.strip().splitlines()[-1]
bodies = {}
for pose in ['palm', 'stand']:
    for t in T:
        for g in 'fm':
            n = f'{pose}-{t["id"]}-{g}'
            src = f'{D}/out/{pose}/{t["id"]}-{g}.' + ('alpha.png' if pose == 'palm' else 'png')
            py(f'{D}/tools/window.py', f'{D}/crops/{n}.json', f'{D}/out/win/{n}.jpg', src, f'{D}/win/{n}.png')
            meta = json.loads(py(f'{D}/tools/bake_body.py', src, f'{D}/win/{n}.png', f'{PUB}/body', n))
            bodies[n] = {'src': f'{WEB}/body/{n}.webp', 'win': f'{WEB}/body/{n}.win.png', 'acc': f'{WEB}/body/{n}.acc.webp', 'skin': f'{WEB}/body/{n}.skin.png',
                         'w': meta['w'], 'h': meta['h'], 'face': meta['face'], 'skinLab': meta['skinLab'], 'angle': 'front', 'hood': True}
            print(n, meta['face'], 'accent px', meta['accentPx'], 'skin px', meta['skinPx'])
EXPR = [('neutral', 'ふつう'), ('smile', '笑顔'), ('surprised', '驚き'), ('cool', 'キメ顔')]
MEM = [('p7', 'Aさん（70代）', '#6CC6EE'), ('p8', 'Bさん（20代）', '#7B52C7'), ('p2', 'Cさん（10代）', '#F28A2E')]
members = []
for m, name, col in MEM:
    heads = {}
    for e, _ in EXPR:
        meta = json.loads(py(f'{D}/tools/bake_head.py', f'{D}/out/head/{m}-{e}.png', f'{PUB}/head/{m}-{e}.webp'))
        heads[e] = {'src': f'{WEB}/head/{m}-{e}.webp', **meta}
    members.append({'id': m, 'name': name, 'colour': col, 'heads': heads})
SW = [('teal', 'ティール', '#1FB5A8'), ('crimson', '紅', '#C8283C'), ('amber', '琥珀', '#E8A23A'), ('emerald', 'エメラルド', '#2FA85E'),
      ('cobalt', 'コバルト', '#2F5BD3'), ('violet', '紫', '#7B52C7'), ('rose', 'ローズ', '#E06A9A'), ('silver', '銀', '#C9CED6')]
IC = [('red', '赤', '#E03A45'), ('orange', 'オレンジ', '#F28A2E'), ('yellow', '黄色', '#F2C94C'), ('green', '緑', '#3FA65B'), ('sky', '水色', '#6CC6EE'),
      ('blue', '青', '#2F5BD3'), ('purple', '紫', '#7B52C7'), ('pink', 'ピンク', '#F28DB8'), ('white', '白', '#F5F2EA')]
man = {'types': [{'id': t['id'], 'ja': t['ja'], 'accentPart': t['accentPart']} for t in T], 'bodies': bodies, 'members': members,
       'expressions': [{'id': e, 'ja': j} for e, j in EXPR], 'swatches': [{'id': i, 'ja': j, 'hex': h} for i, j, h in SW],
       'imageColours': [{'id': i, 'ja': j, 'hex': h} for i, j, h in IC]}
json.dump(man, open(f'{PUB}/manifest.json', 'w'), ensure_ascii=False)
print('manifest', len(bodies), 'bodies', len(members), 'members')
