# -*- coding: utf-8 -*-
"""ドラフト動画で作る「音付き通し版」（ラフ編集）。絵コンテ動画の音（声・効果音・BGM）はそのまま使い、
静止画の所を、生成した動画クリップ（design/mv-art/video）に入れ替える。
  cd design/drama-work/v10 && LIPSYNC=0 python3 rough_edit.py p1 <終わりのショット番号> [出力名]
クリップの探し方：design/mv-video-queue.json の各項目の image（絵の名前）から、その絵を使うクリップを拾う。
  V073a と V073b のように番号が連続する分割クリップは、つないで1本にする。同じ絵を別の場所でも使う時は、最初のクリップを流用。
  画質が高い版があれば優先（<id>-1080 など）。クリップが無い絵（生成失敗・UI・黒）は元の静止画のまま。"""
import json, os, re, subprocess, sys
os.environ.setdefault('VIDPREFIX', 'cl')
import build as B

ROOT = '/home/user/obolo_order'
SCR = '/tmp/claude-0/s/988217262007/scratchpad'
VDIR = SCR + '/rough/vid/'
os.makedirs(VDIR, exist_ok=True)
VID = ROOT + '/design/mv-art/video/'


def clip_map():
    q = json.load(open(ROOT + '/design/mv-video-queue.json'))['items']
    by = {}
    for x in q:
        if 'image' not in x or x.get('kind') == 'lipsync': continue
        nm = os.path.basename(x['image'])[:-4]
        if not re.match(r'^[VWC]\d', x['id']) and not x['id'].startswith('t'): continue
        by.setdefault(nm, []).append(x['id'])
    ALT = {'s1-d19-drill': ['V028c'], 'p1-03-desk-top2-start': ['D1t'], 'p1-06-mazu': ['M01'], 'p1-06-here': ['M02'], 'c6-yui-resolve': ['M42'], 's7-24-mikiefront3': ['M04'], 'c6-r04-low-drink': ['M05'], 'p1-06-monster-g': ['M06'], 'p1-06-hook-point-b': ['M07'], 'c6-n-yui-nod': ['M08'], 'c6-r05-lens-reflect': ['M09'], 'p1-06-yui-laugh-b': ['M10'], 'c6-r03-mikie-profile': ['M11'], 'c6-sp-hw1-stand': ['M20'], 'c6-sp-hw2-ots': ['M13'], 'c6-sp-mikie': ['M14'], 'c6-sp-yui-laugh': ['M15'], 'c6-sp-yui-serious': ['M16'], 'c6-yui-react-a': ['M17'], 'c6-yui-xcu-a': ['M18'], 's1-d20-faces': ['M45'], 'p1-03-gap-g3d': ['M49'], 's1-tp-calm3-c': ['M46'], 's1-tp-call2-c': ['M47'], 's1-tp-door-i2-closed': ['M48'], 'c6-00-exterior': ['M21'], 'c6-3girls': ['M22'], 'c6-3girls-b': ['M23'], 's7-03-friendA-b': ['M24'], 'p1-06-wince': ['M25'], 'p1-06-oishii-w': ['M26'], 'p1-06-feed-f': ['M27'], 'p1-06-friendA-laugh': ['M28'], 'p1-06-yui-forced': ['M29'], 'c6-leave-g2': ['M30'], 'c6-yui-alone2': ['M31'], 's7-22-drink': ['M32'], 'c6-yui-eh2': ['M33'], 's7-27-soften2': ['M34'], 'c6-point-sore7': ['M35'], 's7-26-lenses': ['M36'], 'c6-r01-ots-yui': ['M37'], 'c6-r02-two-window3': ['M38'], 'c6-r07-ots-mikie': ['M39'], 'p1-06-envelope': ['M40'], 'c6-mikie-exit': ['M43'], 'p1-03-teacher-bu2': ['M44']}   # 作り直した版を使う絵（床が削れない版）
    by.update(ALT)
    # M-R616: 絵コンテの絵の名前（カット名）と、動画の元の絵の名前（hw- 版など）が違う時でも、同じ絵なら動画を拾う
    try:
        for bt in __import__('p1_board').B:
            cut = bt['img']
            if cut in by or cut in ('op', 'black') or ':' in cut: continue
            try: rn = os.path.basename(B.find(cut, 'p1'))[:-4]
            except Exception: continue
            if rn in by: by[cut] = by[rn]
    except Exception as e: print('alias skip', e)
    out = {}
    for nm, ids in by.items():
        have = []
        for i in ids:
            f = [VID + i + '-1080.mp4', VID + i + '.mp4']
            f = [p for p in f if os.path.exists(p)]
            if f: have.append((i, f[0]))
        if not have: continue
        # V073a/V073b のように、番号が同じで末尾の英字だけ違うものをつなぐ
        base = re.match(r'^([VWC]\d+)', have[0][0])
        grp = [p for i, p in have if base and i.startswith(base.group(1)) and re.match(r'^' + base.group(1) + r'[a-z]?$', i)]
        out[nm] = grp or [have[0][1]]
    return out


def make_vids():
    m = clip_map()
    for nm, files in m.items():
        dst = VDIR + 'cl-' + nm + '.mp4'
        if os.path.exists(dst) and all(os.path.getmtime(dst) >= os.path.getmtime(f) for f in files) and not os.path.exists(dst + '.stale'): continue   # 古いキャッシュを使わない
        if len(files) == 1:
            os.system(f'cp "{files[0]}" "{dst}"')
        else:
            lst = dst + '.txt'; open(lst, 'w').write(''.join(f"file '{p}'\n" for p in files))
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', dst], check=True)
    print('clips for', len(m), 'images')


if __name__ == '__main__':
    part, last = sys.argv[1], sys.argv[2]; name = sys.argv[3] if len(sys.argv) > 3 else 'rough'
    make_vids(); B.VIDD = VDIR
    orig = B.timeline
    segs0, _ = orig(part)   # last: 終わりにする絵の名前（例 p1-05-18-souta-envelope-c）か、先頭からの拍の数
    idx = [i for i, s in enumerate(segs0) if s['bt']['img'] == last]
    e = segs0[idx[-1]] if idx else segs0[int(last) - 1]
    t_end = e['t'] + e['dur']
    def tl(p):
        segs, total = orig(p); keep = [s for s in segs if s['t'] < t_end - 0.05]
        for s in keep: s['dur'] = min(s['dur'], t_end - s['t'])
        return keep, t_end
    B.timeline = tl
    out = B.build(part)
    final = B.OUT + '/' + name + '.mp4'; os.replace(out, final)
    os.replace(out[:-4] + '.srt', B.OUT + '/' + name + '.srt'); print('->', final)
