"""
Planet minis round 2 — cut the painted bodies and props into one atlas + def.json per planet (see minis2.py).
Def coordinates are atlas pixels at the figure's working size (the whole mini about TARGET px tall).
"""
import json, os
import numpy as np
from PIL import Image, ImageFilter
from minis2 import ART, OUT, R1, lum

TARGET = 460
FEATHER = 9


def load(path):
    im = Image.open(path).convert('RGBA')
    bb = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    return im.crop(bb)


def art(name):
    return load(os.path.join(ART, f'{name}.alpha.png'))


def r1(path):
    return load(os.path.join(R1, path))


def face_window(im):
    """the blank painted face: the largest skin-coloured blob in the top 70% (bbox → ellipse)"""
    a = np.asarray(im.convert('RGBA')).astype(np.float32) / 255
    rgb = a[..., :3]
    mx = rgb.max(-1)
    mn = rgb.min(-1)
    s = (mx - mn) / (mx + 1e-6)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.where(mx == r, ((g - b) / (mx - mn + 1e-6)) % 6, np.where(mx == g, (b - r) / (mx - mn + 1e-6) + 2, (r - g) / (mx - mn + 1e-6) + 4)) / 6
    skin = (h > 0.02) & (h < 0.12) & (s > 0.12) & (s < 0.62) & (mx > 0.55) & (a[..., 3] > 0.9)
    H, W = skin.shape
    skin[int(H * 0.75):] = False
    # largest component
    from scipy import ndimage
    lab, n = ndimage.label(ndimage.binary_opening(skin, iterations=2))
    if n == 0:
        raise SystemExit('no face window found')
    sizes = ndimage.sum(skin, lab, range(1, n + 1))
    k = int(np.argmax(sizes)) + 1
    ys, xs = np.nonzero(lab == k)
    return float(xs.mean()), float((ys.min() + ys.max()) / 2), float((xs.max() - xs.min()) / 2), float((ys.max() - ys.min()) / 2), int(ys.max())


def split_head(im, cut_y):
    """head: above cut_y (feathered); body: below (feathered the other way)"""
    a = np.asarray(im).astype(np.float32)
    H = a.shape[0]
    y = np.arange(H)[:, None]
    k = np.clip((cut_y + FEATHER - y) / (2 * FEATHER), 0, 1)
    head = a.copy()
    head[..., 3] *= k
    body = a.copy()
    body[..., 3] *= np.clip((y - (cut_y - FEATHER)) / (2 * FEATHER), 0, 1) ** 0.6
    return Image.fromarray(head.astype(np.uint8)), Image.fromarray(body.astype(np.uint8))


def top_y(im, x):
    a = np.asarray(im.getchannel('A'))
    col = np.nonzero(a[:, int(np.clip(x, 0, a.shape[1] - 1))] > 60)[0]
    return int(col[0]) if len(col) else 0


class Atlas:
    def __init__(self):
        self.items = []

    def add(self, pid, im, at, bone, z, mode=0, alpha=None):
        self.items.append(dict(id=pid, im=im, at=at, bone=bone, z=z, mode=mode, alpha=alpha))

    def pack(self, planet, extra):
        pad = 4
        W = 1024
        x = y = rowh = 0
        place = []
        for it in sorted(self.items, key=lambda i: -i['im'].height):
            im = it['im']
            if x + im.width + pad > W:
                x = 0
                y += rowh + pad
                rowh = 0
            place.append((it, x, y))
            x += im.width + pad
            rowh = max(rowh, im.height)
        H = y + rowh
        H = int(2 ** np.ceil(np.log2(max(64, H))))
        sheet = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        parts = []
        for it, px, py in place:
            sheet.paste(it['im'], (px, py))
            p = dict(id=it['id'], uv=[px, py, it['im'].width, it['im'].height], at=[round(v, 1) for v in it['at']], bone=it['bone'], z=it['z'], mode=it['mode'])
            if it['alpha'] is not None:
                p['alpha'] = it['alpha']
            parts.append(p)
        os.makedirs(os.path.join(OUT, planet), exist_ok=True)
        sheet.save(os.path.join(OUT, planet, 'atlas.webp'), quality=90, method=6)
        d = dict(planet=planet, atlas='atlas.webp', aw=W, ah=H, parts=parts, **extra)
        json.dump(d, open(os.path.join(OUT, planet, 'def.json'), 'w'), separators=(',', ':'))
        print(planet, 'atlas', W, H, 'parts', len(parts), 'kb', os.path.getsize(os.path.join(OUT, planet, 'atlas.webp')) // 1024)
        return d


def scaled(im, k):
    return im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)


def figure(body_name, body_h):
    """a planet body at a working height: (image, face window, head cut y)"""
    b = art(body_name)
    k = body_h / b.height
    b = scaled(b, k)
    fx, fy, rx, ry, fbot = face_window(b)
    return b, (fx, fy, rx, ry), fbot + ry * 0.12


def ears_for(head_img, face, ox, oy):
    fx, fy, rx, ry = face
    size = rx * 1.2
    xl, xr = fx - rx * 0.62, fx + rx * 0.62
    yl = top_y(head_img, xl) + size * 0.2
    yr = top_y(head_img, xr) + size * 0.2
    return dict(l=[ox + xl, oy + yl], r=[ox + xr, oy + yr], size=size, tilt=0.3)


def add_figure(A, b, face, cut, ox, oy, z0, body_bone='body', head_bone='head'):
    head, body = split_head(b, cut)
    A.add('body', body, [ox, oy, b.width, b.height], body_bone, z0, 1)
    A.add('head', head, [ox, oy, b.width, b.height], head_bone, z0 + 2, 1)
    fx, fy, rx, ry = face
    return dict(x=ox + fx, y=oy + fy, rx=rx * 0.98, ry=ry * 0.98, z=z0 + 3, bone=head_bone)


def build():
    os.makedirs(OUT, exist_ok=True)
    defs = {}

    # ------------------------------------------------ Jupiter: the butterfly (round-1 wings behind a new body)
    A = Atlas()
    b, face, cut = figure('jupiter-body', 330)
    wl, wr = Image.open(os.path.join(R1, 'jupiter/wing_l.webp')).convert('RGBA'), Image.open(os.path.join(R1, 'jupiter/wing_r.webp')).convert('RGBA')
    # the wings: together about 2.1× the body's width (the home mini's wide butterfly wings)
    ww = b.width * 1.05
    wl, wr = scaled(wl, ww / wl.width), scaled(wr, ww / wr.width)
    wh = wl.height
    Wd = b.width + wl.width + wr.width
    ox = wl.width * 0.55
    oy = 40
    cx = ox + b.width / 2
    chest = oy + cut + (b.height - cut) * 0.18
    A.add('wing_l', wl, [cx - wl.width, chest - wh * 0.55, wl.width, wh], 'wing_l', 1, 0)
    A.add('wing_r', wr, [cx, chest - wh * 0.55, wr.width, wh], 'wing_r', 1, 0)
    F = add_figure(A, b, face, cut, ox, oy, 4)
    E = ears_for(b, face, ox, oy)
    ground = [cx, oy + b.height]
    bones = [dict(id='root', x=cx, y=ground[1]), dict(id='body', parent='root', x=cx, y=oy + b.height * 0.92), dict(id='head', parent='body', x=cx, y=oy + cut),
             dict(id='wing_l', parent='body', x=cx, y=chest), dict(id='wing_r', parent='body', x=cx, y=chest)]
    defs['jupiter'] = A.pack('jupiter', dict(kind='butterfly', w=round(max(Wd, cx + wr.width)), h=round(oy + b.height + 10), ground=ground, height=b.height * 1.02, bones=bones, face=F, ears=dict(**E, z=3, bone='head')))

    # ------------------------------------------------ Mars: the round-1 saucer, the new upper body as the rider
    A = Atlas()
    sau = r1('mars/saucer.webp')
    front = Image.open(os.path.join(R1, 'mars/front.webp')).convert('RGBA')
    glass = Image.open(os.path.join(R1, 'mars/glass.webp')).convert('RGBA')
    j = json.load(open(os.path.join(R1, 'mars/rig.json')))
    P = {p['id']: p for p in j['parts']}
    k = 520 / j['w']
    rider, face, cut = figure('upper-body', 270 * 520 / 653)
    sx0 = 0
    sy0 = rider.height * 0.62
    A.add('saucer', scaled(Image.open(os.path.join(R1, 'mars/saucer.webp')).convert('RGBA'), k), [sx0 + P['saucer']['x'] * k, sy0 + P['saucer']['y'] * k, P['saucer']['w'] * k, P['saucer']['h'] * k], 'root', 0, 0)
    A.add('front', scaled(front, k), [sx0 + P['front']['x'] * k, sy0 + P['front']['y'] * k, P['front']['w'] * k, P['front']['h'] * k], 'root', 8, 0)
    A.add('glass', scaled(glass, k), [sx0 + P['glass']['x'] * k, sy0 + P['glass']['y'] * k, P['glass']['w'] * k, P['glass']['h'] * k], 'root', 12, 3, 0.4)
    cx = sx0 + j['cx'] * k
    rider_bottom = sy0 + (P['front']['y'] + 30) * k
    ox, oy = cx - rider.width / 2, rider_bottom - rider.height
    F = add_figure(A, rider, face, cut, ox, oy, 4)
    E = ears_for(rider, face, ox, oy)
    ground = [cx, sy0 + j['ground'] * k]
    bones = [dict(id='root', x=cx, y=ground[1]), dict(id='body', parent='root', x=cx, y=rider_bottom), dict(id='head', parent='body', x=cx, y=oy + cut)]
    defs['mars'] = A.pack('mars', dict(kind='mufo', w=round(sx0 + j['w'] * k), h=round(ground[1] + 10), ground=ground, height=ground[1] - oy + 10, bones=bones, face=F, ears=dict(**E, z=3, bone='head')))

    # ------------------------------------------------ Saturn: the round-1 kororin ball, a kororin face in code
    A = Atlas()
    ball = r1('saturn/ball.webp')
    kb = 400 / ball.height
    ball = scaled(ball, kb)
    oy = 60
    A.add('ball', ball, [0, oy, ball.width, ball.height], 'body', 1, 2)
    cx = ball.width / 2
    R = ball.width / 2
    F = dict(x=cx, y=oy + ball.height * 0.52, rx=R * 0.62, ry=R * 0.5, z=3, bone='head', kororin=True)
    E = dict(l=[cx - R * 0.5, oy + R * 0.28], r=[cx + R * 0.5, oy + R * 0.28], size=R * 0.62, tilt=0.42)
    ground = [cx, oy + ball.height]
    bones = [dict(id='root', x=cx, y=ground[1]), dict(id='body', parent='root', x=cx, y=oy + R), dict(id='head', parent='body', x=cx, y=oy + R)]
    defs['saturn'] = A.pack('saturn', dict(kind='kororin', w=ball.width, h=round(ground[1] + 10), ground=ground, height=ball.height, bones=bones, face=F, ears=dict(**E, z=0, bone='head')))

    # ------------------------------------------------ Mercury: the rider in the jellyfish boat
    A = Atlas()
    boat = art('mercury-boat')
    boat = scaled(boat, 400 / boat.width)
    rider, face, cut = figure('upper-body', 300)
    # the boat's rim: the first row whose alpha spans most of the width
    ba = np.asarray(boat.getchannel('A')) > 60
    rim = next((y for y in range(ba.shape[0]) if ba[y].mean() > 0.6), int(boat.height * 0.2))
    oy_boat = rider.height * 0.7
    A.add('boat', boat, [0, oy_boat, boat.width, boat.height], 'tent', 8, 0)
    cx = boat.width / 2
    rider_bottom = oy_boat + rim + boat.height * 0.1
    ox, oy = cx - rider.width / 2, rider_bottom - rider.height
    F = add_figure(A, rider, face, cut, ox, oy, 4)
    E = ears_for(rider, face, ox, oy)
    ground = [cx, oy_boat + boat.height]
    bones = [dict(id='root', x=cx, y=ground[1]), dict(id='tent', parent='root', x=cx, y=oy_boat + rim), dict(id='body', parent='root', x=cx, y=rider_bottom), dict(id='head', parent='body', x=cx, y=oy + cut)]
    defs['mercury'] = A.pack('mercury', dict(kind='boat', w=boat.width, h=round(ground[1] + 10), ground=ground, height=ground[1] - min(oy, 0) , bones=bones, face=F, ears=dict(**E, z=3, bone='head')))

    # ------------------------------------------------ Venus: the DJ behind the desk on the cloud
    A = Atlas()
    desk = art('venus-desk')
    desk = scaled(desk, 440 / desk.width)
    rider, face, cut = figure('venus-body', 270)
    da = np.asarray(desk.getchannel('A')) > 60
    dtop = next((y for y in range(da.shape[0]) if da[y, int(da.shape[1] * 0.3):int(da.shape[1] * 0.7)].mean() > 0.6), int(desk.height * 0.25))
    oy_desk = rider.height * 0.62
    A.add('desk', desk, [0, oy_desk, desk.width, desk.height], 'cloud', 8, 0)
    cx = desk.width / 2
    # the rider's waist just behind the desk's top: the hands rest on the desk, the chest shows above it
    rider_bottom = oy_desk + dtop + desk.height * 0.04
    ox, oy = cx - rider.width / 2, rider_bottom - rider.height
    F = add_figure(A, rider, face, cut, ox, oy, 4)
    E = ears_for(rider, face, ox, oy)
    ground = [cx, oy_desk + desk.height]
    bones = [dict(id='root', x=cx, y=ground[1]), dict(id='cloud', parent='root', x=cx, y=ground[1]), dict(id='body', parent='root', x=cx, y=rider_bottom), dict(id='head', parent='body', x=cx, y=oy + cut)]
    defs['venus'] = A.pack('venus', dict(kind='desk', w=desk.width, h=round(ground[1] + 10), ground=ground, height=ground[1] - min(oy, 0), bones=bones, face=F, ears=dict(**E, z=3, bone='head')))

    # ------------------------------------------------ Uranus: standing, the balloons on their strings from the raised hand
    A = Atlas()
    b, face, cut = figure('uranus-body', 330)
    bal = art('uranus-balloons')
    bal = scaled(bal, (b.height * 0.62) / bal.height)
    # the strings' top: the highest alpha in the picture's left third (the raised hand side)
    a = np.asarray(b.getchannel('A')) > 60
    third = a[:, : int(b.width * 0.45)]
    ys, xs = np.nonzero(third)
    hy = ys.min()
    hx = xs[ys <= hy + 3].mean()
    oy = bal.height * 0.92
    ox = 40
    hand = [ox + hx, oy + hy]
    A.add('balloons', bal, [hand[0] - bal.width / 2, hand[1] - bal.height + 4, bal.width, bal.height], 'balloons', 0, 0)
    F = add_figure(A, b, face, cut, ox, oy, 4)
    E = ears_for(b, face, ox, oy)
    cx = ox + b.width / 2
    ground = [cx, oy + b.height]
    bones = [dict(id='root', x=cx, y=ground[1]), dict(id='body', parent='root', x=cx, y=oy + b.height * 0.92), dict(id='head', parent='body', x=cx, y=oy + cut), dict(id='balloons', parent='body', x=hand[0], y=hand[1])]
    W = max(ox + b.width, hand[0] + bal.width / 2) + 10
    defs['uranus'] = A.pack('uranus', dict(kind='balloon', w=round(W), h=round(ground[1] + 10), ground=ground, height=b.height * 1.25, bones=bones, face=F, ears=dict(**E, z=3, bone='head')))

    # ------------------------------------------------ Neptune: standing with the controller, inside the bubble
    A = Atlas()
    b, face, cut = figure('neptune-body', 280)
    bub = art('neptune-bubble')
    D = b.height * 1.32
    bub = scaled(bub, D / bub.height)
    cx = bub.width / 2
    ox, oy = cx - b.width / 2, (bub.height - b.height) * 0.55
    F = add_figure(A, b, face, cut, ox, oy, 4)
    E = ears_for(b, face, ox, oy)
    A.add('bubble', bub, [0, 0, bub.width, bub.height], 'bubble', 10, 3, 0.8)
    ground = [cx, bub.height]
    bones = [dict(id='root', x=cx, y=ground[1]), dict(id='bubble', parent='root', x=cx, y=bub.height / 2), dict(id='body', parent='root', x=cx, y=oy + b.height * 0.92), dict(id='head', parent='body', x=cx, y=oy + cut)]
    defs['neptune'] = A.pack('neptune', dict(kind='bubble', w=bub.width, h=round(bub.height + 10), ground=ground, height=bub.height, bones=bones, face=F, ears=dict(**E, z=3, bone='head')))

    # ------------------------------------------------ Pluto: sitting on the open book
    A = Atlas()
    b, face, cut = figure('pluto-body', 280)
    book = art('pluto-book')
    book = scaled(book, (b.width * 1.75) / book.width)
    cx = book.width / 2
    seat = book.height * 0.52
    oy_book = b.height - seat + 6
    ox, oy = cx - b.width / 2, oy_book + seat - b.height
    A.add('book', book, [0, oy_book, book.width, book.height], 'book', 0, 0)
    F = add_figure(A, b, face, cut, ox, oy, 4)
    E = ears_for(b, face, ox, oy)
    ground = [cx, oy_book + book.height]
    bones = [dict(id='root', x=cx, y=ground[1]), dict(id='book', parent='root', x=cx, y=ground[1]), dict(id='body', parent='root', x=cx, y=oy + b.height * 0.95), dict(id='head', parent='body', x=cx, y=oy + cut)]
    defs['pluto'] = A.pack('pluto', dict(kind='sit', w=book.width, h=round(ground[1] + 10), ground=ground, height=ground[1] - min(oy, 0), bones=bones, face=F, ears=dict(**E, z=3, bone='head')))

    # ------------------------------------------------ the shared ear atlas (round-1 ears, member colour in the shader)
    ej = json.load(open(os.path.join(R1, 'ears/ears.json')))
    ims = []
    for kind, v in ej.items():
        for side in ('l', 'r'):
            ims.append((kind, side, Image.open(os.path.join(R1, 'ears', v[side]['src'])).convert('RGBA')))
    W = sum(i.width + 4 for _, _, i in ims)
    H = max(i.height for _, _, i in ims)
    sheet = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    kinds = {}
    x = 0
    for kind, side, im in ims:
        sheet.paste(im, (x, 0))
        kinds.setdefault(kind, {})[side] = [x, 0, im.width, im.height]
        kinds[kind]['scale'] = round(max(ej[kind]['l']['h'], ej[kind]['r']['h']) / ej[kind]['ref'], 3)
        x += im.width + 4
    sheet.save(os.path.join(OUT, 'ears.webp'), quality=90, method=6)
    json.dump(dict(src='ears.webp', aw=W, ah=H, kinds=kinds), open(os.path.join(OUT, 'ears.json'), 'w'), separators=(',', ':'))
    print('ears', W, H)
