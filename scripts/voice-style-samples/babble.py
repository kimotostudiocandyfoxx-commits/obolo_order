"""
Client 2026-12-09: the four ways a ダチ voice message could sound, side by side (same three lines).

  A  the recording (here a flat synthetic read, never a real person) made high, quick and chopped — A1 mild, A2 strong
  B  no recording: an original "mini voice" babble made from the words (one blip per mora)
  C  B + one reaction phrase in the "user's" voice first (a premade ElevenLabs voice stands in for the user's clone)
  D  C with an animal's timbre (ねこ / くま / うさぎ) and the pitch from the user's own voice (low / high)

B is synthesised here from nothing (numpy): each mora is a short voiced blip, built additively — harmonics of the
pitch weighted by vowel formant peaks (a/i/u/e/o, ん a closed hum) — with a small consonant onset (a noise puff for
s/sh/h, a click for k/t/p, a nasal start for n/m). The pitch walks down the line and follows the punctuation:
？ rises at the end, ！ is brighter with a bounce, … slows and falls. Every mora gets a little random pitch, length and
loudness so it never sounds like a machine. A short soft room reverb glues it. No sample of any game is used.

python babble.py --out OUT [--el DIR]   (DIR: eleven.mjs's mp3s; without it only B and the babble of D are made)
"""
import argparse
import json
import os
import shutil
import subprocess
import tempfile

import numpy as np

SR = 44100
rng = np.random.default_rng(20261209)

# the lines, as written and as read (hand-given kana keeps the reading exact)
LINES = [
    {"id": "l1", "ja": "なるほどね、じゃあ明日いこう！", "kana": "なるほどね、じゃあ あした いこう！"},
    {"id": "l2", "ja": "え、ほんとに？すごいじゃん", "kana": "え、ほんとに？ すごいじゃん"},
    {"id": "l3", "ja": "今日はちょっとつかれた…おやすみ", "kana": "きょうは ちょっと つかれた…おやすみ"},
]

# ---------- kana → morae ----------
SMALL = set("ゃゅょぁぃぅぇぉ")
VOWEL_OF = {}
for row, cons in [
    ("あいうえお", ""), ("かきくけこ", "k"), ("がぎぐげご", "g"), ("さしすせそ", "s"), ("ざじずぜぞ", "z"),
    ("たちつてと", "t"), ("だぢづでど", "d"), ("なにぬねの", "n"), ("はひふへほ", "h"), ("ばびぶべぼ", "b"),
    ("ぱぴぷぺぽ", "p"), ("まみむめも", "m"), ("らりるれろ", "r"),
]:
    for ch, v in zip(row, "aiueo"):
        VOWEL_OF[ch] = (cons, v)
VOWEL_OF.update({"や": ("y", "a"), "ゆ": ("y", "u"), "よ": ("y", "o"), "わ": ("w", "a"), "を": ("", "o")})
VOWEL_OF.update({"し": ("sh", "i"), "ち": ("ch", "i"), "つ": ("ts", "u"), "じ": ("j", "i"), "ふ": ("f", "u")})
SMALL_VOWEL = {"ゃ": "a", "ゅ": "u", "ょ": "o", "ぁ": "a", "ぃ": "i", "ぅ": "u", "ぇ": "e", "ぉ": "o"}


def morae(kana: str):
    """[(consonant, vowel)] with ('', 'N') for ん, ('Q', '') for っ, ('-', '') for ー and ('|', mark) for punctuation"""
    out = []
    i = 0
    while i < len(kana):
        ch = kana[i]
        nxt = kana[i + 1] if i + 1 < len(kana) else ""
        if ch in VOWEL_OF:
            c, v = VOWEL_OF[ch]
            if nxt in SMALL:
                v = SMALL_VOWEL[nxt]
                c = {"k": "ky", "g": "gy", "n": "ny", "h": "hy", "b": "by", "p": "py", "m": "my", "r": "ry"}.get(c, c)
                i += 1
            out.append((c, v))
        elif ch == "ん":
            out.append(("", "N"))
        elif ch == "っ":
            out.append(("Q", ""))
        elif ch in "ー〜":
            out.append(("-", ""))
        elif ch in "、。！？!?…":
            out.append(("|", ch))
        elif ch == " ":
            out.append(("|", " "))
        i += 1
    return out


# ---------- voices ----------
# formant centres (Hz) of a small, child-like voice; an animal scales and colours them
FORMANTS = {"a": (850, 1350, 2900), "i": (330, 2500, 3300), "u": (380, 1300, 2600), "e": (550, 2050, 3000), "o": (520, 950, 2700), "N": (300, 1100, 2500)}

ANIMALS = {
    # the plain mini voice (B / C)
    "mini": dict(formant=1.12, bright=1.0, breath=0.015, rate=1.0, bounce=0.0, warm=0.0, blip=0.078),
    # ねこ: light, rounded, quick
    "neko": dict(formant=1.18, bright=0.85, breath=0.02, rate=1.14, bounce=0.6, warm=0.0, blip=0.07),
    # くま: low, soft, woolly
    "kuma": dict(formant=0.88, bright=0.55, breath=0.08, rate=0.86, bounce=0.0, warm=0.5, blip=0.095),
    # うさぎ: high, airy, bouncy
    "usagi": dict(formant=1.3, bright=1.1, breath=0.12, rate=1.08, bounce=1.4, warm=0.0, blip=0.072),
}


def st(semis):
    return 2.0 ** (semis / 12.0)


def blip(f0, vowel, cons, dur, amp, voice, f0_end=None):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f_end = f0 if f0_end is None else f0_end
    # pitch glides inside the blip (a tiny scoop up at the start = livelier)
    f = np.linspace(f0 * 0.97, f_end, n) * (1 + 0.012 * np.sin(2 * np.pi * 6.5 * t))
    phase = 2 * np.pi * np.cumsum(f) / SR
    F = [x * voice["formant"] for x in FORMANTS[vowel]]
    bw = [90, 120, 200]
    sig = np.zeros(n)
    top = 6500 * voice["bright"] + 1500
    k = 1
    while k * f0 < top and k < 60:
        hz = k * f0
        w = sum(np.exp(-0.5 * ((hz - Fi) / (bwi * (1.6 if vowel == "N" else 1.0))) ** 2) * g for Fi, bwi, g in zip(F, bw, (1.0, 0.7 * voice["bright"], 0.35 * voice["bright"])))
        w += 0.04 / k  # a little of the source itself
        sig += w * np.sin(k * phase) / np.sqrt(k)
        k += 1
    # breath: air beside the voice (airy animals more)
    if voice["breath"] > 0:
        # air shaped to a soft band (about 1.5–5 kHz), following the voice's envelope — never a broadband buzz
        noise = rng.standard_normal(n)
        lo = np.convolve(noise, np.ones(4) / 4, mode="same")
        noise = lo - np.convolve(lo, np.ones(24) / 24, mode="same")
        sig += voice["breath"] * 0.5 * noise
    # envelope: quick attack, round decay (ん closes softer)
    a = int(0.006 * SR)
    env = np.ones(n)
    env[:a] = np.linspace(0, 1, a)
    rel = int(n * (0.55 if vowel != "N" else 0.7))
    env[n - rel:] *= np.linspace(1, 0, rel) ** 1.6
    sig *= env
    # consonant onset
    on = consonant(cons, voice)
    if on is not None:
        m = min(len(on), n)
        sig[:m] = sig[:m] * np.linspace(0.35, 1, m) + on[:m]
    # woolly: a soft low-pass (くま)
    if voice["warm"] > 0:
        k2 = int(3 + 10 * voice["warm"])
        sig = np.convolve(sig, np.ones(k2) / k2, mode="same")
    peak = np.max(np.abs(sig)) or 1
    return amp * sig / peak


def consonant(cons, voice):
    c = cons.rstrip("y") if cons not in ("y",) else cons
    if c in ("s", "sh", "ts", "ch", "z", "j", "f", "h"):
        L = int((0.028 if c in ("s", "sh") else 0.018) * SR)
        x = rng.standard_normal(L)
        # brighter puff for s / sh, duller for h / f
        if c in ("h", "f"):
            x = np.convolve(x, np.ones(5) / 5, mode="same")
        else:
            x = np.diff(np.concatenate([[0], x]))
        return 0.22 * voice["bright"] * x * np.linspace(1, 0.2, L)
    if c in ("k", "t", "p", "g", "d", "b"):
        L = int(0.008 * SR)
        x = rng.standard_normal(L) * np.exp(-np.linspace(0, 6, L))
        return 0.45 * x
    if c in ("n", "m", "r", "w", "y"):
        L = int(0.014 * SR)
        t = np.arange(L) / SR
        return 0.18 * np.sin(2 * np.pi * 220 * t) * np.linspace(1, 0, L)
    return None


def reverb(x, wet=0.16, length=0.45):
    L = int(length * SR)
    ir = rng.standard_normal(L) * np.exp(-np.linspace(0, 7, L))
    ir = np.convolve(ir, np.ones(8) / 8, mode="same")
    ir /= np.sqrt(np.sum(ir ** 2))
    y = np.convolve(x, ir)
    dry = np.concatenate([x, np.zeros(len(y) - len(x))])
    return (1 - wet) * dry + wet * y * 0.5


def babble(kana, voice_name="mini", pitch=520.0):
    """one line of mini voice; `pitch` = the user's own voice, as the babble's base (Hz)"""
    v = ANIMALS[voice_name]
    ms = morae(kana)
    # the phrase ends: which morae are the last before ？ / ！ / …
    marks = []
    cur = []
    for m in ms:
        if m[0] == "|":
            marks.append((cur, m[1]))
            cur = []
        else:
            cur.append(m)
    if cur:
        marks.append((cur, ""))
    out = [np.zeros(int(0.05 * SR))]
    total = sum(len(p) for p, _ in marks) or 1
    k = 0
    bounce_flip = 1
    for phrase, mark in marks:
        n = len(phrase)
        for j, (c, vow) in enumerate(phrase):
            last = j >= n - 2
            semis = -2.2 * (k / total)  # the line walks down
            semis += rng.normal(0, 0.7)  # never mechanical
            dur = v["blip"] / v["rate"] * rng.uniform(0.85, 1.15)
            amp = rng.uniform(0.8, 1.0)
            glide = 0.0
            if mark in "？?" and last:
                semis += 3.0 + 2.5 * (j == n - 1)
                glide = 2.5
            if mark in "！!":
                semis += 1.5
                if last:
                    semis += 2.0
                    amp = 1.0
            if mark == "…" and j >= n - 3:
                dur *= 1.6
                semis -= 1.5 * (j - (n - 3) + 1)
                glide = -1.5
                amp *= 0.8
            if v["bounce"]:
                bounce_flip = -bounce_flip
                semis += v["bounce"] * bounce_flip * 0.8
            if c == "Q":  # っ: a held breath
                out.append(np.zeros(int(dur * 0.7 * SR)))
                k += 1
                continue
            if c == "-":  # ー: the previous blip held
                out.append(blip(pitch * st(semis - 0.5), "a", "", dur * 0.9, amp * 0.7, v))
                k += 1
                continue
            f0 = pitch * st(semis)
            out.append(blip(f0, vow, c, dur, amp, v, f0 * st(glide)))
            # a hair of space between blips (the babble's lightness)
            out.append(np.zeros(int(rng.uniform(0.006, 0.018) / v["rate"] * SR)))
            k += 1
        # the pause a mark makes
        pause = {"、": 0.16, "。": 0.3, "！": 0.26, "？": 0.28, "…": 0.32, " ": 0.06, "": 0.0}.get(mark, 0.1)
        out.append(np.zeros(int(pause / v["rate"] * SR)))
    x = np.concatenate(out)
    x = reverb(x)
    return 0.8 * x / (np.max(np.abs(x)) or 1)


# ---------- audio helpers ----------
def read(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def write(path, x):
    x = np.clip(x, -1, 1).astype(np.float32)
    with tempfile.NamedTemporaryFile(suffix=".f32", delete=False) as f:
        f.write(x.tobytes())
        tmp = f.name
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", tmp, "-af", "loudnorm=I=-16:TP=-1.5", "-ar", str(SR), "-b:a", "160k", path], check=True)
    os.unlink(tmp)


def sil(s):
    return np.zeros(int(s * SR))


def trim(x, thr=0.01):
    idx = np.where(np.abs(x) > thr)[0]
    return x[idx[0]: idx[-1] + 1] if len(idx) else x


def small_and_quick(x, pitch_ratio, tempo):
    """A: higher and faster (ffmpeg: rate change = pitch and speed together, then tempo)"""
    with tempfile.TemporaryDirectory() as d:
        a, b = os.path.join(d, "a.wav"), os.path.join(d, "b.wav")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", a], input=x.astype(np.float32).tobytes(), check=True)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", a, "-af", f"asetrate={int(SR * pitch_ratio)},aresample={SR},atempo={tempo}", b], check=True)
        return read(b)


def chop(x, on=0.085, gap=0.022, jitter=0.25):
    """A: cut into short bursts with tiny gaps (each burst faded so it pops, not clicks); silences dropped"""
    x = trim(x)
    out = []
    i = 0
    while i < len(x):
        L = int(on * rng.uniform(1 - jitter, 1 + jitter) * SR)
        seg = x[i: i + L].copy()
        i += L
        if np.sqrt(np.mean(seg ** 2) if len(seg) else 0) < 0.012:
            continue  # a silence: gone
        f = min(int(0.006 * SR), len(seg) // 3)
        if f > 0:
            seg[:f] *= np.linspace(0, 1, f)
            seg[-f:] *= np.linspace(1, 0, f)
        out += [seg, sil(gap * rng.uniform(0.6, 1.4))]
    return np.concatenate(out) if out else x


def chime():
    """between the patterns: two soft bell notes (no voice)"""
    out = []
    for hz, d in ((1318.5, 0.22), (1760.0, 0.42)):
        t = np.arange(int(d * SR)) / SR
        out.append((np.sin(2 * np.pi * hz * t) + 0.3 * np.sin(2 * np.pi * hz * 2.01 * t)) * np.exp(-t * 7) * 0.35)
    return np.concatenate([sil(0.35), *out, sil(0.45)])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--el", default=None)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    el = a.el if a.el and os.path.isdir(a.el) else None
    made = []
    reel = {}

    def save(name, x, group):
        write(os.path.join(a.out, name), x)
        made.append(name)
        reel.setdefault(group, []).append(x)

    # A — the flat read made small and quick (the higher "user" voice: it is the one a member would hear most)
    if el:
        for tag, (ratio, tempo, on) in {"A1_mild": (1.35, 1.12, 0.11), "A2_strong": (1.75, 1.22, 0.075)}.items():
            for l in LINES:
                src = os.path.join(el, f"flat_high_{l['id']}.mp3")
                if os.path.exists(src):
                    save(f"{tag}_{l['id']}.mp3", chop(small_and_quick(trim(read(src)), ratio, tempo), on=on), tag[:2])
    # B — the mini voice alone
    for l in LINES:
        save(f"B_mini_{l['id']}.mp3", babble(l["kana"], "mini", 520), "B")
    # C — one reaction in the "user's" voice, then the mini voice
    if el:
        for l in LINES:
            r = os.path.join(el, f"react_high_{l['id']}.mp3")
            if os.path.exists(r):
                save(f"C_react_mini_{l['id']}.mp3", np.concatenate([trim(read(r)), sil(0.18), babble(l["kana"], "mini", 520)]), "C")
    # D — the animal's timbre, the pitch from the user's voice (low / high): with the reaction when there is one
    D = [("neko_low", "neko", 330, "low"), ("neko_high", "neko", 560, "high"), ("kuma", "kuma", 300, "low"), ("usagi", "usagi", 640, "high")]
    for name, animal, pitch, who in D:
        for l in LINES:
            b = babble(l["kana"], animal, pitch)
            r = os.path.join(el, f"react_{who}_{l['id']}.mp3") if el else None
            if r and os.path.exists(r):
                save(f"D_{name}_{l['id']}.mp3", np.concatenate([trim(read(r)), sil(0.18), b]), "D")
            else:
                save(f"D_{name}_{l['id']}_babble-only.mp3", b, "D")
    # the reel: A1, A2, B, C, D in order, a chime between
    parts = []
    for g in ("A1", "A2", "B", "C", "D"):
        if g not in reel:
            continue
        if parts:
            parts.append(chime())
        for x in reel[g]:
            parts += [x, sil(0.6)]
    write(os.path.join(a.out, "reel_A1-A2-B-C-D.mp3"), np.concatenate(parts))
    made.append("reel_A1-A2-B-C-D.mp3")
    here = os.path.dirname(os.path.abspath(__file__))
    shutil.copy(os.path.join(here, "README.md"), os.path.join(a.out, "README.md"))
    if el and os.path.exists(os.path.join(el, "eleven.json")):
        shutil.copy(os.path.join(el, "eleven.json"), os.path.join(a.out, "eleven.json"))
    with open(os.path.join(a.out, "files.json"), "w") as f:
        json.dump({"made": made, "eleven": bool(el)}, f, ensure_ascii=False, indent=2)
    print(f"made {len(made)} files ({'with' if el else 'without'} the ElevenLabs parts)")


if __name__ == "__main__":
    main()
