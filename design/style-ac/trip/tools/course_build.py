#!/usr/bin/env python3
"""
Neon Mars course (client 2026-12-13): join the Seedance segments of method A into one flight at ONE constant speed.

  python3 course_build.py OUT_DIR clip0.mp4 clip1.mp4 ...

1. decode every clip; each clip's first frame is the previous clip's last (method A), so it is dropped on the join;
2. measure forward travel per frame: Farneback optical flow on a small grey copy, the flow's outward (radial) part from
   the vanishing point (centre x, 32 % down) averaged — that is how fast the camera flies into the picture;
3. cumulative travel C(f); new frames at equal steps of C (the whole course one speed), each a blend of the two nearest
   source frames (a small step: no visible ghost);
4. split back into one file per clip at the anchor frames (the next clip begins exactly on the anchor), H.264 CRF 24,
   faststart, plus a poster (first frame, WebP) per clip; speed.json + speed.png (before/after curves).

Polish round 2 (client 2026-12-13: 「一本のシームレスなコースに」): MASTER=1 writes ONE film instead — course.mp4, the whole
course at one speed, its last LOOP_XF seconds dissolving into its first frames so the loop has no seam; scaled with
lanczos to SIZE (default 1080x1920), H.264 two-pass at a bit rate that keeps it under 19 MB, faststart; course.webp (its
first frame) and course.json (each stretch's start and the plaza's arrival in seconds, for lib/player/trip.ts).
"""
import json, os, subprocess, sys
import cv2
import numpy as np

FPS = 24
VPY = float(os.environ.get('VPY', '0.32'))


def frames(path):
    """the clip's frames, each kept JPEG-encoded (a 64 s course would not fit in memory raw)"""
    cap = cv2.VideoCapture(path)
    out = []
    while True:
        ok, f = cap.read()
        if not ok:
            break
        out.append(cv2.imencode('.jpg', f, [cv2.IMWRITE_JPEG_QUALITY, 96])[1])
    cap.release()
    return out


def dec(b):
    return cv2.imdecode(b, cv2.IMREAD_COLOR)


def travel(a, b):
    h, w = a.shape[:2]
    s = 240 / w
    ga = cv2.cvtColor(cv2.resize(a, None, fx=s, fy=s), cv2.COLOR_BGR2GRAY)
    gb = cv2.cvtColor(cv2.resize(b, None, fx=s, fy=s), cv2.COLOR_BGR2GRAY)
    fl = cv2.calcOpticalFlowFarneback(ga, gb, None, 0.5, 3, 15, 3, 5, 1.2, 0)
    hh, ww = ga.shape
    yy, xx = np.mgrid[0:hh, 0:ww]
    dx, dy = xx - ww / 2, yy - hh * VPY
    r = np.sqrt(dx * dx + dy * dy) + 1e-3
    radial = (fl[..., 0] * dx + fl[..., 1] * dy) / r
    # outward motion relative to the distance from the vanishing point (a forward dolly makes it grow with r)
    m = r > hh * 0.08
    return float(np.median(radial[m] / r[m]) * 100)


def main():
    out_dir, clips = sys.argv[1], sys.argv[2:]
    os.makedirs(out_dir, exist_ok=True)
    src, anchors = [], []
    for i, c in enumerate(clips):
        fr = frames(c)
        if i > 0:
            fr = fr[1:]
        anchors.append(len(src))
        src.extend(fr)
    anchors.append(len(src) - 1)
    v = []
    prev = dec(src[0])
    for k in range(len(src) - 1):
        cur = dec(src[k + 1])
        v.append(max(1e-4, travel(prev, cur)))
        prev = cur
    # the measured pace is noisy frame to frame (painted texture, flicker): a rolling median of 0.5 s is the pace to even
    vs = np.array([np.median(v[max(0, k - 6):k + 7]) for k in range(len(v))])
    C = np.concatenate([[0.0], np.cumsum(vs)])
    # same length by default (only the pace is evened); STRETCH=1.25 plays it 1.25× longer (flow-drawn in-betweens);
    # TARGET=<travel per frame> sets the pace outright, so a second chain after a cut flies at the first one's speed
    if os.environ.get('TARGET'):
        n_out = int(round(C[-1] / float(os.environ['TARGET']))) + 1
    else:
        n_out = int(round(len(src) * float(os.environ.get('STRETCH', '1'))))
    targets = np.linspace(0, C[-1], n_out)
    pos = np.interp(targets, C, np.arange(len(src)))
    # the anchors keep their places on the new timeline (where their travel falls)
    new_anchor = [int(round(np.interp(C[a], targets, np.arange(n_out)))) for a in anchors]
    h, w = dec(src[0]).shape[:2]
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    cache = {}

    def flow(i0):
        # the motion from frame i0 to i0+1 at half size (DIS), scaled up: used to draw a frame in between without ghosting
        if i0 not in cache:
            a, b = dec(src[i0]), dec(src[i0 + 1])
            ga = cv2.cvtColor(cv2.resize(a, (w // 2, h // 2)), cv2.COLOR_BGR2GRAY)
            gb = cv2.cvtColor(cv2.resize(b, (w // 2, h // 2)), cv2.COLOR_BGR2GRAY)
            f = dis.calc(ga, gb, None)
            cache.clear()
            cache[i0] = (a, b, (cv2.resize(f, (w, h)) * 2).astype(np.float32))
        return cache[i0]

    gx, gy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))

    def out_frame(p):
        i0 = int(np.floor(p))
        t = p - i0
        if i0 >= len(src) - 1:
            return dec(src[-1])
        if t < 0.03:
            return dec(src[i0])
        if t > 0.97:
            return dec(src[i0 + 1])
        a, b, f = flow(i0)
        t = np.float32(t)
        wa = cv2.remap(a, gx - t * f[..., 0], gy - t * f[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        wb = cv2.remap(b, gx + (1 - t) * f[..., 0], gy + (1 - t) * f[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        return cv2.addWeighted(wa, 1 - t, wb, t, 0)
    v_after = []
    prev = out_frame(pos[0])
    for k in range(1, len(pos)):
        cur = out_frame(pos[k])
        v_after.append(max(1e-4, travel(prev, cur)))
        prev = cur
    sm = lambda x: np.array([np.median(x[max(0, k - 6):k + 7]) for k in range(len(x))])
    va = sm(v_after)
    meta = {'fps': FPS, 'frames': n_out, 'pace': float(C[-1] / (n_out - 1)), 'anchors': new_anchor, 'speed_before': v, 'speed_after': v_after,
            'cv_before': float(np.std(vs) / np.mean(vs)), 'cv_after': float(np.std(va) / np.mean(va))}
    if os.environ.get('MASTER'):
        return master(out_dir, out_frame, pos, new_anchor, meta, w, h)
    for s in range(len(clips)):
        a, b = new_anchor[s], new_anchor[s + 1]
        seq = (out_frame(pos[k]) for k in range(a, b + 1))
        name = os.path.join(out_dir, f's{s + int(os.environ.get("FIRST", "0"))}')
        p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{w}x{h}', '-r', str(FPS), '-i', '-',
                              '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', name + '.mp4'], stdin=subprocess.PIPE)
        first = None
        for f in seq:
            if first is None:
                first = f
            p.stdin.write(f.tobytes())
        p.stdin.close()
        p.wait()
        cv2.imwrite(name + '.webp', first, [cv2.IMWRITE_WEBP_QUALITY, 82])
    json.dump(meta, open(os.path.join(out_dir, 'speed.json'), 'w'))
    try:
        import matplotlib
        matplotlib.use('Agg')
        import matplotlib.pyplot as plt
        fig, ax = plt.subplots(figsize=(10, 3))
        ax.plot(np.arange(len(vs)) / FPS, vs, label=f'before (cv {meta["cv_before"]:.2f})', alpha=.7)
        ax.plot(np.arange(len(va)) / FPS, va, label=f'after (cv {meta["cv_after"]:.2f})')
        for a in new_anchor:
            ax.axvline(a / FPS, color='k', lw=.4, alpha=.4)
        ax.set_xlabel('s'); ax.set_ylabel('forward speed'); ax.legend(); fig.tight_layout()
        fig.savefig(os.path.join(out_dir, 'speed.png'), dpi=110)
    except Exception as e:  # noqa
        print('no plot', e)
    print(json.dumps({k: meta[k] for k in ('frames', 'anchors', 'cv_before', 'cv_after')}))


def master(out_dir, out_frame, pos, anchors, meta, w, h):
    n = len(pos)
    xf = int(round(float(os.environ.get('LOOP_XF', '1.2')) * FPS))
    size = os.environ.get('SIZE', '1080x1920')
    W, H = (int(x) for x in size.split('x'))
    # the film starts xf frames in: its last xf frames dissolve into frames 0..xf-1, so its end flows into its start
    order = list(range(xf, n))
    raw = os.path.join(out_dir, 'course.raw.mkv')
    p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{w}x{h}', '-r', str(FPS), '-i', '-',
                          '-vf', f'scale={W}:{H}:flags=lanczos', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '8', '-pix_fmt', 'yuv420p', raw], stdin=subprocess.PIPE)
    first = None
    for j, k in enumerate(order):
        f = out_frame(pos[k])
        back = n - 1 - k
        if back < xf:
            a = (xf - back) / (xf + 1)
            f = cv2.addWeighted(f, 1 - a, out_frame(pos[xf - back - 1]), a, 0)
        if first is None:
            first = f
        p.stdin.write(f.tobytes())
    p.stdin.close()
    p.wait()
    secs = len(order) / FPS
    rate = int(float(os.environ.get('MAX_MB', '19')) * 8e6 / secs * 0.96)
    out = os.path.join(out_dir, 'course.mp4')
    common = ['-c:v', 'libx264', '-preset', 'veryslow', '-b:v', str(rate), '-maxrate', str(int(rate * 1.6)), '-bufsize', str(rate * 2), '-pix_fmt', 'yuv420p', '-g', str(FPS * 2), '-an']
    log = os.path.join(out_dir, 'x264pass')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', raw, *common, '-pass', '1', '-passlogfile', log, '-f', 'mp4', os.devnull], check=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', raw, *common, '-pass', '2', '-passlogfile', log, '-movflags', '+faststart', out], check=True)
    for x in os.listdir(out_dir):
        if x.startswith('x264pass'):
            os.remove(os.path.join(out_dir, x))
    if not os.environ.get('KEEP_RAW'):
        os.remove(raw)  # KEEP_RAW=1 keeps the CRF 8 master for film_encode.sh (HLS renditions)
    cv2.imwrite(os.path.join(out_dir, 'course.webp'), cv2.resize(first, (W, H), interpolation=cv2.INTER_LANCZOS4), [cv2.IMWRITE_WEBP_QUALITY, 86])
    at = [max(0.0, (a - xf) / FPS) for a in anchors[:-1]]
    marks = {'duration': round(secs, 3), 'at': [round(x, 3) for x in at], 'arrive': round(max(at[-1], secs - 2.5), 3), 'size': size, 'bitrate': rate,
             'cv_before': meta['cv_before'], 'cv_after': meta['cv_after']}
    json.dump(marks, open(os.path.join(out_dir, 'course.json'), 'w'), indent=1)
    print(json.dumps(marks))


if __name__ == '__main__':
    main()
