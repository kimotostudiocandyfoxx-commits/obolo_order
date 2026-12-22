#!/usr/bin/env python3
"""Member-colour harmony / colour-vision check (design/spec/moon-core/MEMBER-COLOR.md §7). Pure numpy.
For the 8 member colours as they are APPLIED (pastel-clamped OKLCH target at lightness band, i.e. what a robe / sofa blanket shows), prints the pairwise
CIEDE2000 under normal vision and under protanopia / deuteranopia / tritanopia (Machado 2009, severity 1.0), the closest pairs, and each colour vs the fixed world palette.
Rule of thumb used: dE00 >= 10 = clearly different at a glance, 6..10 = distinguishable side by side only, < 6 = confusable: such pairs need a second cue (name, icon)."""
import numpy as np, itertools, json, sys
HEX = {'sakura': '#F5889E', 'coral': '#F5AC6A', 'tamago': '#FBD76A', 'wakaba': '#BBCD82', 'mint': '#5CC9C6', 'sky': '#A9D9F2', 'fuji': '#D1B5F7', 'ruri': '#6591F2'}
WORLD = {'cream': '#FFF1CF', 'lavender floor': '#CFC4E6', 'navy sky': '#202A60', 'soft pink': '#F6D3E0', 'moon-sofa lavender': '#C9A8E8'}
BAND = dict(cMin=0.05, cMax=0.095, lMin=0.70, lMax=0.86)
def h2rgb(h): return np.array([int(h[i:i+2], 16) for i in (1, 3, 5)]) / 255.0
def s2l(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def l2s(c): c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)
def to_oklch(rgb):
    r, g, b = s2l(rgb); l = np.cbrt(.4122214708*r+.5363325363*g+.0514459929*b); m = np.cbrt(.2119034982*r+.6806995451*g+.1073969566*b); s = np.cbrt(.0883024619*r+.2817188376*g+.6299787005*b)
    L = .2104542553*l+.793617785*m-.0040720468*s; a = 1.9779984951*l-2.428592205*m+.4505937099*s; bb = .0259040371*l+.7827717662*m-.808675766*s
    return L, np.hypot(a, bb), np.degrees(np.arctan2(bb, a)) % 360
def from_oklch(L, C, h):
    a, b = C*np.cos(np.radians(h)), C*np.sin(np.radians(h))
    l = (L+.3963377774*a+.2158037573*b)**3; m = (L-.1055613458*a-.0638541728*b)**3; s = (L-.0894841775*a-1.291485548*b)**3
    return l2s(np.array([4.0767416621*l-3.3077115913*m+.2309699292*s, -1.2684380046*l+2.6097574011*m-.3413193965*s, -.0041960863*l-.7034186147*m+1.707614701*s]))
def applied(h):
    L, C, hue = to_oklch(h2rgb(h)); return from_oklch(min(BAND['lMax'], max(BAND['lMin'], L)), min(BAND['cMax'], max(BAND['cMin'], C*0.8)), hue)
def to_lab(rgb):
    M = np.array([[.4124564,.3575761,.1804375],[.2126729,.7151522,.0721750],[.0193339,.1191920,.9503041]]); xyz = M @ s2l(np.asarray(rgb)) / np.array([.95047, 1, 1.08883])
    f = np.where(xyz > .008856, np.cbrt(xyz), 7.787*xyz+16/116); return np.array([116*f[1]-16, 500*(f[0]-f[1]), 200*(f[1]-f[2])])
def de2000(l1, l2):
    L1, a1, b1 = l1; L2, a2, b2 = l2; C1, C2 = np.hypot(a1, b1), np.hypot(a2, b2); Cb = (C1+C2)/2; G = .5*(1-np.sqrt(Cb**7/(Cb**7+25**7)))
    a1p, a2p = (1+G)*a1, (1+G)*a2; C1p, C2p = np.hypot(a1p, b1), np.hypot(a2p, b2); h1 = np.degrees(np.arctan2(b1, a1p)) % 360; h2 = np.degrees(np.arctan2(b2, a2p)) % 360
    dL = L2-L1; dC = C2p-C1p; dh = h2-h1; dh = dh-360 if dh > 180 else dh+360 if dh < -180 else dh; dH = 2*np.sqrt(C1p*C2p)*np.sin(np.radians(dh/2))
    Lb = (L1+L2)/2; Cbp = (C1p+C2p)/2; hb = (h1+h2)/2 if abs(h1-h2) <= 180 else ((h1+h2+360)/2 if h1+h2 < 360 else (h1+h2-360)/2)
    T = 1-.17*np.cos(np.radians(hb-30))+.24*np.cos(np.radians(2*hb))+.32*np.cos(np.radians(3*hb+6))-.2*np.cos(np.radians(4*hb-63))
    dth = 30*np.exp(-((hb-275)/25)**2); Rc = 2*np.sqrt(Cbp**7/(Cbp**7+25**7)); Sl = 1+.015*(Lb-50)**2/np.sqrt(20+(Lb-50)**2); Sc = 1+.045*Cbp; Sh = 1+.015*Cbp*T; Rt = -np.sin(np.radians(2*dth))*Rc
    return float(np.sqrt((dL/Sl)**2+(dC/Sc)**2+(dH/Sh)**2+Rt*(dC/Sc)*(dH/Sh)))
CVD = {'normal': np.eye(3),
 'protan': np.array([[.152286,1.052583,-.204868],[.114503,.786281,.099216],[-.003882,-.048116,1.051998]]),
 'deutan': np.array([[.367322,.860646,-.227968],[.280085,.672501,.047413],[-.011820,.042940,.968881]]),
 'tritan': np.array([[1.255528,-.076749,-.178779],[-.078411,.930809,.147602],[.004733,.691367,.3039]])}
def sim(rgb, k): return l2s(CVD[k] @ s2l(np.asarray(rgb)))
if __name__ == '__main__':
    A = {k: applied(v) for k, v in HEX.items()}
    out = {}
    for k in CVD:
        pairs = sorted(((de2000(to_lab(sim(A[a], k)), to_lab(sim(A[b], k))), a, b) for a, b in itertools.combinations(A, 2)))
        out[k] = pairs; print(f'\n[{k}] closest pairs (dE00, applied colours):')
        for d, a, b in pairs[:6]: print(f'  {d:5.1f}  {a:7s} {b}')
    print('\nnormal vision, applied colour vs the fixed world palette (min dE00 over palette):')
    for a in A: print(f'  {a:7s}', ', '.join(f'{n} {de2000(to_lab(A[a]), to_lab(h2rgb(h))):.0f}' for n, h in WORLD.items()))
    print('\napplied hex:', {k: '#%02X%02X%02X' % tuple((np.round(v*255)).astype(int)) for k, v in A.items()})
