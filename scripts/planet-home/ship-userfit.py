#!/usr/bin/env python3
"""
Client 2026-12-04 (水星の船): does a member's figure composited onto a catalog ship look pasted on, compared with
painting each member's ship (Seedream Flash / FLUX klein / Seedream Pro with the ship and the member's chibi as
references)? Lab only — nothing here is used by the app.

Inputs: design/cast/ship-catalog/cat-NN.jpg (the ships), design/cast/ship-userfit/*.jpg (design/ship-userfit-art-queue.json:
dj-<look> poses and <model>-<ship>-<look> per-user ships), the sample looks (fox, rabbit; no member photo), a sample jacket.
Output: comparison sheets (player size and home size, the jacket on the sail in every one).

  python3 scripts/planet-home/ship-userfit.py <out dir>
"""
import os
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

CAT = "design/cast/ship-catalog"
LAB = "design/cast/ship-userfit"
BG = "apps/web/public/planets/bg-mercury.webp"
JACKET = "apps/web/public/planets/sample/art-1.webp"
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/ship-userfit"
os.makedirs(OUT, exist_ok=True)
FONT = "/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf"

# the booth on each catalog ship (768x1024): figure centre x, feet y (behind the booth), figure height, booth top y,
# booth box (x0, x1) that is drawn in front of the figure
BOOTH = {
    "01": dict(cx=360, feet=742, h=190, top=690, box=(296, 424)),
    "04": dict(cx=314, feet=668, h=140, top=630, box=(270, 360)),
    "11": dict(cx=359, feet=672, h=165, top=622, box=(318, 400)),
    "19": dict(cx=359, feet=740, h=190, top=684, box=(282, 438)),
}
SHIPS = list(BOOTH)
LOOKS = ["fox", "rabbit"]


def key_alpha(rgb):
    r, g, b = (rgb[..., i].astype(float) for i in range(3))
    over = g - np.maximum(r, b)
    return np.clip(1.0 - (over - 30.0) / 70.0, 0.0, 1.0)


def cut(path, trim=False):
    im = Image.open(path).convert("RGB")
    rgb = np.asarray(im)
    a = key_alpha(rgb)
    m = Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    a = np.minimum(a, np.asarray(m) / 255.0)
    out = rgb.astype(float).copy()
    lim = np.maximum(out[..., 0], out[..., 2])
    out[..., 1] = np.where(a < 0.98, np.minimum(out[..., 1], lim + 8), out[..., 1])
    rgba = Image.fromarray(np.dstack([out.clip(0, 255).astype(np.uint8), (a * 255).astype(np.uint8)]), "RGBA")
    if trim:
        box = rgba.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
        if box:
            rgba = rgba.crop(box)
    return rgba


def sail_quad(rgba):
    """the blank cream sail/panel: the largest bright, low-saturation blob, as four corners (tl, tr, br, bl)"""
    a = np.asarray(rgba)
    rgb = a[..., :3].astype(int)
    hsv = cv2.cvtColor(a[..., :3].copy(), cv2.COLOR_RGB2HSV)
    # blank = bright, warm-to-neutral and smooth (no texture): the sail has almost no local variation
    g = cv2.cvtColor(a[..., :3].copy(), cv2.COLOR_RGB2GRAY).astype(np.float32)
    mu = cv2.blur(g, (7, 7))
    sd = np.sqrt(np.clip(cv2.blur(g * g, (7, 7)) - mu * mu, 0, None))
    m = ((hsv[..., 2] > 165) & (sd < 7) & (a[..., 3] > 200) & (rgb[..., 0] >= rgb[..., 2])).astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(m)
    if n < 2:
        return None
    k = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    blob = (lab == k).astype(np.uint8) * 255
    cs, _ = cv2.findContours(blob, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    c = max(cs, key=cv2.contourArea)
    # the corners: the hull points furthest along the two diagonals (a near-frontal rectangle)
    pts = cv2.convexHull(c).reshape(-1, 2).astype(np.float32)
    s = pts.sum(1)
    d = np.diff(pts, axis=1).ravel()
    return np.array([pts[np.argmin(s)], pts[np.argmin(d)], pts[np.argmax(s)], pts[np.argmax(d)]], np.float32), blob


def put_jacket(rgba):
    q = sail_quad(rgba)
    if q is None:
        return rgba
    quad, blob = q
    # inset to a square-ish patch inside the sail (the whole jacket shown, never cropped)
    c = quad.mean(0)
    quad = c + (quad - c) * 0.84
    w = int(np.linalg.norm(quad[1] - quad[0]))
    h = int(np.linalg.norm(quad[3] - quad[0]))
    side = min(w, h)
    # centre a square of the sail's smaller side
    tl, tr, br, bl = quad
    def lerp(p, q_, t):
        return p + (q_ - p) * t
    if w > h:
        t0 = (1 - side / w) / 2
        tl, tr, br, bl = lerp(tl, tr, t0), lerp(tl, tr, 1 - t0), lerp(bl, br, 1 - t0), lerp(bl, br, t0)
    elif h > w:
        t0 = (1 - side / h) / 2
        tl, bl, tr, br = lerp(tl, bl, t0), lerp(tl, bl, 1 - t0), lerp(tr, br, t0), lerp(tr, br, 1 - t0)
    dst = np.array([tl, tr, br, bl], np.float32)
    jk = np.asarray(Image.open(JACKET).convert("RGB").resize((512, 512), Image.LANCZOS)).astype(np.float32)
    src = np.array([[0, 0], [511, 0], [511, 511], [0, 511]], np.float32)
    M = cv2.getPerspectiveTransform(src, dst)
    H, W = rgba.height, rgba.width
    warped = cv2.warpPerspective(jk, M, (W, H), flags=cv2.INTER_LANCZOS4)
    mask = cv2.warpPerspective(np.ones((512, 512), np.float32), M, (W, H), flags=cv2.INTER_LINEAR)
    base = np.asarray(rgba).astype(np.float32)
    # the sail's folds and light over the jacket (a soft multiply of its brightness around its median)
    lum = cv2.cvtColor(base[..., :3].astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32)
    med = np.median(lum[blob > 0]) if (blob > 0).any() else 220
    shade = np.clip(cv2.GaussianBlur(lum, (0, 0), 3) / med, 0.7, 1.08)[..., None]
    jk_l = warped * shade
    # a thin dark-gold trim
    edge = cv2.morphologyEx((mask > 0.5).astype(np.uint8), cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8)).astype(bool)
    out = base.copy()
    m3 = mask[..., None]
    out[..., :3] = out[..., :3] * (1 - m3) + jk_l * m3
    out[edge, :3] = [120, 92, 40]
    return Image.fromarray(out.clip(0, 255).astype(np.uint8), "RGBA")


def grade(fig, warm, strength=0.14):
    """pull the figure toward the ship's light: tint by the booth's mean colour, a little less saturation and contrast"""
    a = np.asarray(fig).astype(np.float32)
    rgb = a[..., :3]
    g = rgb.mean(-1, keepdims=True)
    rgb = g + (rgb - g) * 0.94
    tint = np.array(warm, np.float32) / max(1.0, np.mean(warm))
    rgb = rgb * (1 - strength) + rgb * tint * strength
    rgb = rgb * 0.95 + 3
    a[..., :3] = rgb
    return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


def rim(fig, colour, side="left", width=3):
    """a warm light edge on the side the ship's lights come from"""
    a = np.asarray(fig).astype(np.float32)
    alpha = a[..., 3] / 255.0
    sh = np.roll(alpha, width if side == "left" else -width, axis=1)
    edge = np.clip(alpha - sh, 0, 1)
    edge = cv2.GaussianBlur(edge, (0, 0), 1.2)[..., None]
    a[..., :3] = a[..., :3] * (1 - edge * 0.6) + np.array(colour, np.float32) * edge * 0.6
    return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


def composite(ship_no, look):
    ship = cut(f"{CAT}/cat-{ship_no}.jpg")
    ship = put_jacket(ship)
    b = BOOTH[ship_no]
    fig = cut(f"{LAB}/dj-{look}.jpg", trim=True)
    # the painter's thin white sticker edge: pull the alpha in by 2 px
    al = np.asarray(fig.getchannel("A"))
    al = cv2.erode(al, np.ones((5, 5), np.uint8))
    fig.putalpha(Image.fromarray(cv2.GaussianBlur(al, (0, 0), 0.8)))
    s = b["h"] / fig.height
    fig = fig.resize((max(1, int(fig.width * s)), b["h"]), Image.LANCZOS)
    arr = np.asarray(ship)
    x0, x1 = b["box"]
    warm = arr[b["top"] - 40 : b["top"], x0:x1, :3].reshape(-1, 3).mean(0)
    fig = grade(fig, warm)
    fig = rim(fig, (255, 214, 150), "left")
    fig = fig.filter(ImageFilter.GaussianBlur(0.5))
    layer = Image.new("RGBA", ship.size)
    # a soft contact shadow on the deck behind the booth
    sh = Image.new("L", ship.size, 0)
    ImageDraw.Draw(sh).ellipse([b["cx"] - fig.width * 0.45, b["feet"] - 8, b["cx"] + fig.width * 0.45, b["feet"] + 8], fill=140)
    sh = sh.filter(ImageFilter.GaussianBlur(6))
    layer.paste(Image.new("RGBA", ship.size, (0, 0, 0, 255)), (0, 0), sh)
    layer.alpha_composite(fig, (int(b["cx"] - fig.width / 2), int(b["feet"] - fig.height)))
    out = ship.copy()
    out.alpha_composite(layer)
    # the booth stays in front of the figure: the ship's own pixels below the booth's top line, within the booth
    front = ship.crop((x0, b["top"], x1, ship.height))
    out.alpha_composite(front, (x0, b["top"]))
    return out


def per_user(model, ship_no, look):
    p = f"{LAB}/{model}-{ship_no}-{look}.jpg"
    if not os.path.exists(p):
        return None
    return put_jacket(cut(p))


def scene(ship_rgba, w, h, ship_w_frac):
    bg = Image.open(BG).convert("RGBA").resize((w, int(w * 1280 / 720)), Image.LANCZOS)
    bg = bg.crop((0, (bg.height - h) // 2, w, (bg.height - h) // 2 + h))
    sw = int(w * ship_w_frac)
    sh = int(sw * ship_rgba.height / ship_rgba.width)
    s = ship_rgba.resize((sw, sh), Image.LANCZOS)
    # the light on the water under the ship
    glow = Image.new("L", (w, h), 0)
    ImageDraw.Draw(glow).ellipse([w / 2 - sw * 0.4, (h + sh) / 2 - sh * 0.1, w / 2 + sw * 0.4, (h + sh) / 2 + sh * 0.05], fill=90)
    glow = glow.filter(ImageFilter.GaussianBlur(12))
    bg.paste(Image.new("RGBA", (w, h), (255, 200, 140, 255)), (0, 0), glow)
    bg.alpha_composite(s, ((w - sw) // 2, (h - sh) // 2 + int(h * 0.04)))
    return bg


def label(img, text):
    d = ImageDraw.Draw(img)
    f = ImageFont.truetype(FONT, 22)
    d.rectangle([0, 0, img.width, 34], fill=(0, 0, 0, 200))
    d.text((8, 4), text, font=f, fill=(255, 255, 255))
    return img


def main():
    cols = [("合成（今のやり方）", lambda s, l: composite(s, l)), ("Flash ユーザーごと 約¥3", lambda s, l: per_user("flash", s, l)),
            ("klein ユーザーごと 約¥0.3", lambda s, l: per_user("klein", s, l)), ("Pro ユーザーごと 約¥14.5", lambda s, l: per_user("pro", s, l))]
    sheets = []
    for s in SHIPS:
        rows = []
        for l in LOOKS:
            cells = []
            for name, fn in cols:
                im = fn(s, l)
                big = scene(im, 480, 640, 0.95) if im is not None else Image.new("RGBA", (480, 640), (30, 30, 34, 255))
                small = scene(im, 480, 160, 0.30) if im is not None else Image.new("RGBA", (480, 160), (30, 30, 34, 255))
                cell = Image.new("RGBA", (480, 640 + 160 + 6), (12, 12, 16, 255))
                cell.paste(big, (0, 0))
                cell.paste(small, (0, 646))
                label(cell, f"{name} / {l}" if im is not None else f"{name} / {l}（なし）")
                cells.append(cell)
            row = Image.new("RGBA", (len(cells) * 486, cells[0].height), (12, 12, 16, 255))
            for i, c in enumerate(cells):
                row.paste(c, (i * 486, 0))
            rows.append(row)
        sheet = Image.new("RGBA", (rows[0].width, sum(r.height + 8 for r in rows) + 40), (12, 12, 16, 255))
        ImageDraw.Draw(sheet).text((8, 6), f"船 {s}（上：再生画面の大きさ／下：ホームの大きさ）", font=ImageFont.truetype(FONT, 26), fill=(255, 230, 160))
        y = 40
        for r in rows:
            sheet.paste(r, (0, y))
            y += r.height + 8
        p = f"{OUT}/ship-userfit-{s}.png"
        sheet.convert("RGB").save(p)
        sheets.append(sheet)
        print(p)
    # one overview: the fox row of every ship, player size only
    over = []
    for s in SHIPS:
        cells = []
        for name, fn in cols:
            im = fn(s, "fox")
            big = scene(im, 360, 480, 0.95) if im is not None else Image.new("RGBA", (360, 480), (30, 30, 34, 255))
            label(big, f"{s} {name.split(' ')[0]}")
            cells.append(big)
        row = Image.new("RGBA", (len(cells) * 366, 480), (12, 12, 16, 255))
        for i, c in enumerate(cells):
            row.paste(c, (i * 366, 0))
        over.append(row)
    sheet = Image.new("RGBA", (over[0].width, len(over) * 486), (12, 12, 16, 255))
    for i, r in enumerate(over):
        sheet.paste(r, (0, i * 486))
    sheet.convert("RGB").save(f"{OUT}/ship-userfit-sheet.png")
    print(f"{OUT}/ship-userfit-sheet.png")


if __name__ == "__main__":
    main()
