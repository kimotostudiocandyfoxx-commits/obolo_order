"""Builds the 8 default-profile region maps (design/spec/moon-core/profile-default/regions/<animal>.region.png) from the base art.
   python3 -m scripts.profile.regionmap.build [animal ...]     (run from the repo root; needs numpy + Pillow with webp)
Method: colour segmentation (OKLCH hue / chroma windows around each animal's known source colours) + morphology (closing of the cream trim
lines, opening to drop slivers, hysteresis growth for soft edges) + small hand-measured anchor boxes / ellipses (gem, paws, chest, face).
See design/spec/moon-core/PROFILE-DEFAULT.md for the per-animal notes."""
import os, sys
from .animals import BUILD, BUILD_ORDER
from .seg import save_map, NAMES
import numpy as np
from .rm import ROOT
OUT=os.path.join(ROOT,'design/spec/moon-core/profile-default/regions')
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True)
    for n in (sys.argv[1:] or BUILD_ORDER):
        rgb,lab=BUILD[n]()
        save_map(lab,os.path.join(OUT,n+'.region.png'))
        print(n,{NAMES[k]:int((lab==k).sum()) for k in range(1,9) if (lab==k).any()},flush=True)
