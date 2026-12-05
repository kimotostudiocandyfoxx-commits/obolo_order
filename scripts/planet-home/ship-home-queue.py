#!/usr/bin/env python3
"""
Client 2026-12-05 (水星の船): patterns for a member's HOME ship (small, cut out to sail on the Mercury home's sea; many at
once), to compare before anything is wired. Each is painted from the member's player scene (design/cast/ship-sea
test-<ship>-<look>.jpg, sample looks only) on flat green, on Seedream Flash and on FLUX.2 klein. Writes
design/ship-home-art-queue.json (pictures in design/cast/ship-home/<pattern>-<model>-<ship>-<look>.jpg).
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'design/ship-home-art-queue.json'
SAMPLES = [('01', 'fox'), ('09', 'rabbit'), ('16', 'fox'), ('18', 'rabbit'), ('23', 'fox')]
MODELS = {'flash': 'bytedance:seedream@5.0-flash', 'klein': 'runware:400@4'}

COMMON_END = (
    ' Alone on a plain solid pure green (#00FF00) background: NO water, NO sea, NO sky, NO waves, NO reflection, NO shadow on the ground. '
    'The WHOLE ship inside the picture with a clear margin on every side, centred, seen from the same side three-quarter view as the reference. '
    'Keep the same character (face, hood, ears, sunglasses, outfit, colours) DJing at the booth on the deck. No text, no letters, no logos, no other people.'
)
PATTERNS = {
    'simple': 'Repaint the ship of the FIRST reference picture, with its DJ character, as a small game piece for a map: the same ship design, colours and lights, slightly SIMPLIFIED - cleaner shapes, fewer tiny details, a bold readable silhouette that still looks premium at a small size - in the same rich anime illustration style; the character a little bigger than in the reference (about one sixth of the ship height) so it reads small.',
    'sd': 'Repaint the ship of the FIRST reference picture, with its DJ character, as a cute SUPER-DEFORMED (chibi) version: the ship short, round and chunky like a premium collectible figure (not cheap plastic), the same design motifs, colours and glowing lights; the character big and cute (about one third of the picture height) DJing at the booth.',
    'cel': 'Repaint the ship of the FIRST reference picture, with its DJ character, in a CLEAN CEL-SHADED style: flat colours with two tones of shade, crisp dark outlines, simplified shapes, the same design, colours and glowing lights, like a polished modern mobile-game sprite; the character about one sixth of the ship height.',
    'lantern': 'Repaint the ship of the FIRST reference picture, with its DJ character, as a MAGICAL NIGHT SILHOUETTE: the ship mostly a deep dark shape with a thin glowing rim light along its outline, lit only by its own glowing lanterns, portholes and lights (the same light colours as the reference), a soft glow around the lights; the character lit warmly by the booth lights, clearly visible, about one sixth of the ship height.',
}


def main() -> None:
    items = []
    for pat, words in PATTERNS.items():
        for mk, model in MODELS.items():
            for ship, look in SAMPLES:
                items.append({
                    'id': f'{pat}-{mk}-{ship}-{look}', 'model': model, 'prompt': words + COMMON_END, 'w': 1024, 'h': 1024, 'size': [768, 768],
                    'refs': [f'design/cast/ship-sea/test-{ship}-{look}.jpg'], 'always': False,
                })
    q = {
        'note': '依頼主 2026-12-05：水星のホーム用の船のパターン比較（まだアプリにはつながない）。再生画面のその人の場面（サンプルの姿だけ）から、ホームで小さく浮かべる船を、緑の背景で Flash と klein で描く。simple=少し簡略化／sd=ちびデフォルメ／cel=セル画風／lantern=光るシルエット。実行：Actions の「UI art」を queue=design/ship-home-art-queue.json。',
        'dir': '../../../design/cast/ship-home', 'png': True, 'always': '', 'redo': [], 'ledger': 'design/cast/ship-home/costs.md', 'items': items,
    }
    OUT.write_text(json.dumps(q, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(len(items), 'items')


if __name__ == '__main__':
    main()
