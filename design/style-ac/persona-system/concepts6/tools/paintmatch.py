"""Paint-match (client 2026-12-13: "the face is more realistic than the body — fix it after generation, in code").
Runs on the head region of a finished composite only (the head mask, feathered into hood and neck):
 1. tone: the head's local contrast and saturation pulled toward the body's around it (keeps the skin colour)
 2. Kuwahara: fine photographic detail flattened into painted planes (edges kept)
 3. strokes: the body's OWN brush texture (high-pass of the hood/cloth next to the head, same scale and direction)
    laid over the flattened face, so face and body share one brush
 4. grain: the body's noise level matched
usage: paintmatch.py composite.png mask.png out.png [variant: v1|v2|v3]  (mask: white = head; same size)"""
import sys
import cv2
import numpy as np


def kuwahara(img, r):
    """classic 4-quadrant Kuwahara on float32 BGR (0..1), per-pixel pick of the quadrant with the lowest variance (luma)"""
    k = r + 1
    lum = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    mean = cv2.blur(img, (k, k), borderType=cv2.BORDER_REFLECT)
    lm = cv2.blur(lum, (k, k), borderType=cv2.BORDER_REFLECT)
    lv = cv2.blur(lum * lum, (k, k), borderType=cv2.BORDER_REFLECT) - lm * lm
    h, w = lum.shape
    pad = r
    mp = cv2.copyMakeBorder(mean, pad, pad, pad, pad, cv2.BORDER_REFLECT)
    vp = cv2.copyMakeBorder(lv, pad, pad, pad, pad, cv2.BORDER_REFLECT)
    # quadrant centres: box of size k centred at (+-r/2): shift the box-filtered maps
    o = r // 2 + 0
    best = None
    bv = None
    for dy in (-o, o):
        for dx in (-o, o):
            m = mp[pad + dy: pad + dy + h, pad + dx: pad + dx + w]
            v = vp[pad + dy: pad + dy + h, pad + dx: pad + dx + w]
            if best is None:
                best, bv = m.copy(), v.copy()
            else:
                sel = v < bv
                best[sel] = m[sel]
                bv[sel] = v[sel]
    return best


MODELS = '/tmp/claude-0/-home-user-obolo-order/794a7819-a302-59ed-8e14-86bdf35a73e4/scratchpad/p6/m'


def features(box_u8):
    """eyes, brows, nose tip and mouth from YuNet (5 points + the face box) -> a soft 'keep' mask (1 = leave alone)"""
    import os
    H, W = box_u8.shape[:2]
    keep = np.zeros((H, W), np.float32)
    path = os.environ.get('YUNET', f'{MODELS}/face_detection_yunet_2023mar.onnx')
    s = 2.0
    big = cv2.resize(box_u8, None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC)
    det = cv2.FaceDetectorYN.create(path, '', (big.shape[1], big.shape[0]), 0.4, 0.3, 50)
    _, faces = det.detect(big)
    if faces is None or len(faces) == 0:
        return keep, None
    f = max(faces, key=lambda r: r[2] * r[3]) / s
    x, y, w, h = f[:4]
    re_, le, nt, rm, lm = f[4:6], f[6:8], f[8:10], f[10:12], f[12:14]
    eye_d = np.hypot(*(le - re_))
    for e in (re_, le):  # eyes and brows: an ellipse over each eye reaching up to the brow
        cv2.ellipse(keep, (int(e[0]), int(e[1] - eye_d * 0.12)), (int(eye_d * 0.42), int(eye_d * 0.36)), 0, 0, 360, 1, -1)
    mc = (rm + lm) / 2
    cv2.ellipse(keep, (int(mc[0]), int(mc[1])), (int(np.hypot(*(lm - rm)) * 0.75), int(eye_d * 0.22)), 0, 0, 360, 1, -1)
    cv2.ellipse(keep, (int(nt[0]), int(nt[1])), (int(eye_d * 0.2), int(eye_d * 0.2)), 0, 0, 360, 0.7, -1)
    keep = cv2.GaussianBlur(keep, (0, 0), eye_d * 0.12)
    return np.clip(keep * 1.3, 0, 1), eye_d


def run(comp_path, mask_path, out_path, variant='v2'):
    if variant in ('v4', 'v4l', 'v5'):
        return run_soft(comp_path, mask_path, out_path, variant)
    img = cv2.imread(comp_path).astype(np.float32) / 255
    m = cv2.imread(mask_path, cv2.IMREAD_GRAYSCALE)
    if m.shape != img.shape[:2]:
        m = cv2.resize(m, (img.shape[1], img.shape[0]), interpolation=cv2.INTER_LINEAR)
    hard = (m > 127).astype(np.uint8)
    ys, xs = np.where(hard > 0)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    hw = x1 - x0
    # working box: the head plus a margin (the hood and collar around it are the style source)
    mx = int(hw * 0.6)
    bx0, by0 = max(0, x0 - mx), max(0, y0 - mx)
    bx1, by1 = min(img.shape[1], x1 + mx), min(img.shape[0], y1 + int(mx * 1.6))
    box = img[by0:by1, bx0:bx1].copy()
    mb = hard[by0:by1, bx0:bx1]
    ring = cv2.dilate(mb, np.ones((15, 15), np.uint8), iterations=3) - cv2.dilate(mb, np.ones((5, 5), np.uint8))
    ring = ring > 0
    inside = mb > 0
    scale = max(1.0, hw / 140)  # the stroke and filter sizes follow the head size (a 140 px head = scale 1)

    # 1. tone: pull the head's saturation and local contrast toward the ring (the body around it)
    hsv = cv2.cvtColor(box, cv2.COLOR_BGR2HSV)
    s_in, s_ring = hsv[..., 1][inside].mean(), hsv[..., 1][ring].mean()
    hsv[..., 1] = np.where(inside, np.clip(hsv[..., 1] * (0.85 + 0.15 * s_ring / max(s_in, 1e-3)), 0, 1), hsv[..., 1])
    toned = cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR)

    # 2. Kuwahara (2 passes: a big one for planes, a small one to settle the edges)
    r1 = int(round(3 * scale)) | 1
    flat = kuwahara(toned, r1)
    flat = kuwahara(flat, max(2, r1 // 2))
    if variant == 'v3':  # extra: light posterisation of skin planes (mean shift)
        u8 = (np.clip(flat, 0, 1) * 255).astype(np.uint8)
        flat = cv2.pyrMeanShiftFiltering(u8, int(6 * scale), 14).astype(np.float32) / 255

    # 3. strokes: high-pass of the body's own paint in the ring, tiled into the head (same scale, same direction)
    out = flat
    if variant in ('v2', 'v3'):
        g = cv2.cvtColor(box, cv2.COLOR_BGR2GRAY)
        hp = g - cv2.GaussianBlur(g, (0, 0), 2.2 * scale)
        # texture: the ring's high-pass, inpainted inward so the head gets real strokes from right next to it
        src = np.where(ring, hp, 0).astype(np.float32)
        wts = ring.astype(np.float32)
        tex = np.zeros_like(src)
        acc = np.zeros_like(src)
        # spread by mirrored copies of the ring texture at several offsets (no blur: strokes keep their crisp shape)
        H, W = src.shape
        rng = np.random.default_rng(7)
        for _ in range(28):
            dy, dx = rng.integers(-int(hw * 0.9), int(hw * 0.9) + 1, 2)
            M = np.float32([[1, 0, dx], [0, 1, dy]])
            tex += cv2.warpAffine(src, M, (W, H), borderMode=cv2.BORDER_REFLECT)
            acc += cv2.warpAffine(wts, M, (W, H), borderMode=cv2.BORDER_REFLECT)
        tex = np.where(acc > 0.5, tex / np.maximum(acc, 1e-3), 0)
        tex = np.clip(tex, -0.12, 0.12)
        amt = 0.55 if variant == 'v2' else 0.45
        out = np.clip(flat + (tex * amt)[..., None], 0, 1)

    # 4. grain: match the ring's fine noise
    g0 = cv2.cvtColor(box, cv2.COLOR_BGR2GRAY)
    n_ring = (g0 - cv2.GaussianBlur(g0, (0, 0), 1.0))[ring].std()
    gf = cv2.cvtColor(out, cv2.COLOR_BGR2GRAY)
    n_in = (gf - cv2.GaussianBlur(gf, (0, 0), 1.0))[inside].std()
    if n_ring > n_in:
        noise = np.random.default_rng(3).normal(0, n_ring - n_in, gf.shape).astype(np.float32)
        out = np.clip(out + noise[..., None] * 0.8, 0, 1)

    # feathered blend back: full inside the head, fading into hood and neck
    soft = cv2.GaussianBlur(mb.astype(np.float32), (0, 0), 3 * scale)[..., None]
    soft = np.clip(soft * 1.15, 0, 1)
    box = box * (1 - soft) + out * soft
    img[by0:by1, bx0:bx1] = box
    cv2.imwrite(out_path, (np.clip(img, 0, 1) * 255).round().astype(np.uint8))


def run_soft(comp_path, mask_path, out_path, variant):
    """the gentle pass: skin planes simplified, eyes/brows/mouth kept crisp, the body's brush texture on the skin"""
    img = cv2.imread(comp_path).astype(np.float32) / 255
    m = cv2.imread(mask_path, cv2.IMREAD_GRAYSCALE)
    if m.shape != img.shape[:2]:
        m = cv2.resize(m, (img.shape[1], img.shape[0]), interpolation=cv2.INTER_LINEAR)
    hard = (m > 127).astype(np.uint8)
    ys, xs = np.where(hard > 0)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    hw = x1 - x0
    mx = int(hw * 0.6)
    bx0, by0 = max(0, x0 - mx), max(0, y0 - mx)
    bx1, by1 = min(img.shape[1], x1 + mx), min(img.shape[0], y1 + int(mx * 1.6))
    box = img[by0:by1, bx0:bx1].copy()
    mb = hard[by0:by1, bx0:bx1]
    inside = mb > 0
    ring = (cv2.dilate(mb, np.ones((15, 15), np.uint8), iterations=3) - cv2.dilate(mb, np.ones((5, 5), np.uint8))) > 0
    u8 = (box * 255).astype(np.uint8)
    keep, eye_d = features(u8)
    sc = max(1.0, (eye_d or hw * 0.35) / 40)
    # skin planes: edge-preserving smoothing, then a light luminance quantise (painted planes), blended 50%
    sm = cv2.edgePreservingFilter(u8, flags=cv2.RECURS_FILTER, sigma_s=18 * sc, sigma_r=0.22).astype(np.float32) / 255
    sm = kuwahara(sm, 2)
    lab = cv2.cvtColor(sm, cv2.COLOR_BGR2Lab)
    L = lab[..., 0]
    step = 9.0
    Lq = np.round(L / step) * step
    lab[..., 0] = L * 0.55 + Lq * 0.45
    planes = cv2.cvtColor(lab, cv2.COLOR_Lab2BGR)
    # the body's own brush texture (fine high-pass from the ring), spread over the skin, low strength
    g = cv2.cvtColor(box, cv2.COLOR_BGR2GRAY)
    hp = g - cv2.GaussianBlur(g, (0, 0), 1.8 * sc)
    src = np.where(ring, hp, 0).astype(np.float32)
    wts = ring.astype(np.float32)
    H, W = src.shape
    tex = np.zeros_like(src); acc = np.zeros_like(src)
    rng = np.random.default_rng(7)
    for _ in range(24):
        dy, dx = rng.integers(-int(hw * 0.9), int(hw * 0.9) + 1, 2)
        M = np.float32([[1, 0, dx], [0, 1, dy]])
        tex += cv2.warpAffine(src, M, (W, H), borderMode=cv2.BORDER_REFLECT)
        acc += cv2.warpAffine(wts, M, (W, H), borderMode=cv2.BORDER_REFLECT)
    tex = np.clip(np.where(acc > 0.5, tex / np.maximum(acc, 1e-3), 0), -0.08, 0.08)
    amt = 0.6 if variant == 'v5' else 0.35
    planes = np.clip(planes + (tex * amt)[..., None], 0, 1)
    # features stay: crisp eyes/brows/mouth from the original, lightly toned (a touch of the same smoothing)
    feat = box * 0.8 + sm * 0.2
    k = keep[..., None]
    face = feat * k + planes * (1 - k)
    strength = {'v4': 0.85, 'v4l': 0.6}.get(variant, 1.0)
    er = cv2.erode(mb, np.ones((3, 3), np.uint8), iterations=max(1, int(3 * sc)))
    soft = np.clip(cv2.GaussianBlur(er.astype(np.float32), (0, 0), 6 * sc) * 1.25, 0, 1)[..., None] * strength
    box = box * (1 - soft) + face * soft
    img[by0:by1, bx0:bx1] = box
    cv2.imwrite(out_path, (np.clip(img, 0, 1) * 255).round().astype(np.uint8))


if __name__ == '__main__':
    run(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else 'v2')
