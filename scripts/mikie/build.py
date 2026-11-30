#!/usr/bin/env python3
"""MIKIE⭐︎DRILL's day-6 pictures (design/mikie-art-queue.json → design/cast/mikie/<id>.jpg, painted by the "UI art"
workflow) → the files the story shows:

  apps/web/public/onboarding/s/<id>.jpg          the stills, 720×1280 (lib/onboarding/newHomeScenes.ts D6_MIKIE_*)
  apps/web/public/onboarding/mikie-drill-thumb.webp  the MV's thumbnail (lib/onboarding/lap2/mars.ts MIKIE_DRILL_MV.poster)

Usage: python3 scripts/mikie/build.py
"""
import os

from PIL import Image

SRC = 'design/cast/mikie'
OUT = 'apps/web/public/onboarding'
STILLS = ['d6-mikie-rocket', 'd6-mikie-reveal', 'd6-mikie-wink', 'd6-mars-pink']

if __name__ == '__main__':
    for i in STILLS:
        if os.path.exists(f'{SRC}/{i}.jpg'):
            Image.open(f'{SRC}/{i}.jpg').convert('RGB').resize((720, 1280), Image.LANCZOS).save(f'{OUT}/s/{i}.jpg', quality=88, optimize=True, progressive=True)
            print('still', i)
    if os.path.exists(f'{SRC}/mikie-drill-thumb.jpg'):
        Image.open(f'{SRC}/mikie-drill-thumb.jpg').convert('RGB').resize((720, 1280), Image.LANCZOS).save(f'{OUT}/mikie-drill-thumb.webp', 'WEBP', quality=86, method=6)
        print('thumb')
