"""Unit checks of scripts/lib/modelcut.py (M-R370) on synthetic pictures:  python3 scripts/lib/test_modelcut.py
The same pictures as apps/api/src/media/matte.test.ts."""
import os
import sys
import unittest

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import keying  # noqa: E402
import modelcut  # noqa: E402

GREEN = (0, 255, 0)
WHITE = (255, 255, 255)


def canvas(bg, h=200, w=200, noise=1.5, seed=0):
    rng = np.random.default_rng(seed)
    a = np.empty((h, w, 3), np.float32)
    a[:] = bg
    return np.clip(a + rng.normal(0, noise, a.shape), 0, 255)


def disc(img, cx, cy, r, colour):
    h, w = img.shape[:2]
    m = np.zeros((h * 4, w * 4), np.uint8)
    cv2.circle(m, (cx * 4, cy * 4), r * 4, 255, -1)
    cov = cv2.resize(m.astype(np.float32) / 255, (w, h), interpolation=cv2.INTER_AREA)[..., None]
    img[:] = img * (1 - cov) + np.array(colour, np.float32) * cov
    return cov[..., 0]


class KeyChoice(unittest.TestCase):
    def body(self, colour):
        img = canvas((128, 128, 128))
        a = disc(img, 100, 100, 60, colour)
        return img, a

    def test_light_bodies_get_green(self):
        for c in [(250, 250, 250), (255, 170, 200), (255, 150, 40), (255, 225, 60)]:
            img, a = self.body(c)
            self.assertEqual(modelcut.choose_key(img, a), 'green', c)

    def test_green_body_gets_red_or_magenta(self):
        img, a = self.body((60, 200, 60))
        self.assertIn(modelcut.choose_key(img, a), ('magenta', 'red'))

    def test_words(self):
        self.assertEqual(modelcut.key_for_words('a white and pink kororin'), 'green')
        self.assertIn(modelcut.key_for_words('a green frog with a lime hat'), ('magenta', 'red', 'blue'))
        self.assertNotEqual(modelcut.key_for_words('抹茶の緑のだんご'), 'green')

    def test_prompt_names_the_key(self):
        self.assertIn('#FF00FF', modelcut.key_prompt('magenta'))
        self.assertIn('no gradient', modelcut.key_prompt('green'))


class ModelFirst(unittest.TestCase):
    def test_white_ball_on_white_is_kept(self):
        """the Saturn case: a white body on white — colour alone eats it, the model's shape keeps it"""
        img = canvas((250, 250, 250))
        cov = disc(img, 100, 100, 70, (247, 247, 247))
        # a thin soft outline only on the left half, so the right half's body touches the paper directly
        ring = np.zeros((200, 200), np.uint8)
        cv2.ellipse(ring, (100, 100), (70, 70), 0, 90, 270, 255, 2)
        img[ring > 0] = (90, 70, 60)
        model = (cov * 255).astype(np.float32)
        colour, _ = keying.cut(img, (250, 250, 250))
        rgba, _ = modelcut.cut(img, model)
        inside = cov > 0.99
        kept_colour = (colour[..., 3][inside] > 128).mean()
        kept_model = (rgba[..., 3][inside] > 128).mean()
        self.assertGreater(kept_model, 0.98)
        self.assertGreater(kept_model, kept_colour)

    def test_gap_the_model_kept_is_cleared_on_a_key(self):
        img = canvas(GREEN)
        ring = np.zeros((200, 200), np.uint8)
        cv2.circle(ring, (100, 100), 60, 255, 14)
        img[ring > 0] = (200, 60, 60)
        # the model kept the whole disc, the key-green hole in the ring too
        model = np.zeros((200, 200), np.float32)
        cv2.circle(model, (100, 100), 67, 255, -1)
        a, info = modelcut.refine(img, model)
        self.assertLess(a[100, 100], 0.05)
        self.assertGreater(a[100, 40 + 3], 0.95)
        self.assertGreaterEqual(info['holes'], 1)

    def test_part_the_model_dropped_is_given_back(self):
        img = canvas(GREEN)
        cov = disc(img, 100, 110, 60, (230, 120, 60))
        ear = disc(img, 100, 45, 14, (230, 120, 60))
        model = np.zeros((200, 200), np.float32)
        cv2.circle(model, (100, 110), 60, 255, -1)
        model[100:118, 90:110] = 0  # a hole punched in the body
        a, info = modelcut.refine(img, model)
        self.assertGreater(a[108, 100], 0.95)
        self.assertGreater(a[42, 100], 0.95)
        self.assertGreater(info['restored'], 0)
        self.assertLess(a[5, 5], 0.01)

    def test_colour_alone_never_cuts(self):
        """where the model is sure of the figure, a near-background body colour is kept on white"""
        img = canvas(WHITE)
        disc(img, 100, 100, 60, (248, 248, 248))
        model = np.zeros((200, 200), np.float32)
        cv2.circle(model, (100, 100), 60, 255, -1)
        a, _ = modelcut.refine(img, model)
        self.assertGreater(a[100, 100], 0.99)
        self.assertGreater(a[100, 150], 0.99)


class Despill(unittest.TestCase):
    def test_no_key_left_on_the_rim(self):
        img = canvas(GREEN, noise=0.5)
        cov = disc(img, 100, 100, 60, (220, 60, 80))
        # green light spilt on the body's rim
        rim = (cov > 0.99) & (cv2.distanceTransform((cov > 0.99).astype(np.uint8), cv2.DIST_L1, 3) <= 2)
        img[rim] = img[rim] * 0.6 + np.array(GREEN, np.float32) * 0.4
        model = (cov * 255).astype(np.float32)
        rgba, info = modelcut.cut(img, model)
        self.assertEqual(info['fringe'], 0.0)
        a = rgba[..., 3] / 255
        r = rgba[..., :3].astype(np.float32)
        edge = (a > 0.05) & (a < 0.999)
        # un-mixed: no pixel of the soft edge is more green than red
        self.assertTrue((r[edge][:, 1] <= r[edge][:, 0] + 10).all())
        solid_rim = (a >= 0.5) & rim
        self.assertTrue((r[solid_rim][:, 1] < 130).all())

    def test_white_unmix(self):
        img = canvas(WHITE, noise=0.5)
        cov = disc(img, 100, 100, 60, (40, 80, 200))
        rgba, info = modelcut.cut(img, (cov * 255).astype(np.float32))
        self.assertLess(info['fringe'], 0.02)
        a = rgba[..., 3] / 255
        edge = (a > 0.2) & (a < 0.9)
        self.assertTrue((rgba[..., 0][edge] < 120).all())


class Damage(unittest.TestCase):
    def test_lost_body_found(self):
        model = np.zeros((200, 200), np.float32)
        cv2.circle(model, (100, 100), 60, 255, -1)
        cut = model.copy()
        cut[80:120, 120:150] = 0
        dmg = modelcut.damage(cut, model)
        self.assertGreater(dmg['lost'], 0.05)
        self.assertLess(modelcut.damage(model, model)['lost'], 0.001)


class OverUnmix(unittest.TestCase):
    """client 2026-12-01: pale fabric the model left see-through (fix_overunmix) — the same picture as matte.test.ts"""

    def robe(self):
        rgb = np.zeros((200, 200, 3), np.float32)
        rgb[:] = (255, 0, 255)
        rgb[30:170, 50:150] = (245, 245, 240)
        rgb[60:140, 50:70] = (60, 170, 70)
        m = np.zeros((200, 200), np.float32)
        m[30:170, 50:150] = 255
        m[80:120, 90:120] = 110
        return rgb, m

    def test_patch_is_the_robe_again(self):
        rgb, m = self.robe()
        out, info = modelcut.cut(rgb, m, (255, 0, 255))
        self.assertGreater(info['overunmix'], 500)
        c = out[100, 105].astype(int)
        self.assertEqual(c[3], 255)
        self.assertLess(abs(c[0] - 245) + abs(c[1] - 245) + abs(c[2] - 240), 6)
        sl = out[100, 60].astype(int)
        self.assertEqual(sl[3], 255)
        self.assertGreater(sl[1] - max(sl[0], sl[2]), 80)
        self.assertEqual(out[10, 10, 3], 0)

    def test_without_the_fix(self):
        rgb, m = self.robe()
        a, _ = modelcut.refine(rgb, m, np.array((255, 0, 255), np.float32))
        col, a = modelcut.decontaminate(rgb, a, np.array((255, 0, 255), np.float32))
        self.assertLess(a[100, 105], 0.6)
        self.assertGreater(col[100, 105, 1], min(col[100, 105, 0], col[100, 105, 2]))

    def test_only_on_a_flat_key(self):
        rgb, m = self.robe()
        rgba = np.dstack([rgb, m]).astype(np.uint8)
        self.assertIsNone(modelcut.key_of_border((250, 250, 250)))
        self.assertEqual(modelcut.key_of_border((250, 10, 245)), 'magenta')
        out, n = modelcut.fix_overunmix(rgb, rgba, (250, 250, 250))
        self.assertEqual(n, 0)
        self.assertTrue((out == rgba).all())


if __name__ == '__main__':
    unittest.main()


def test_choke_rim_softens_only_the_outer_soft_ring():
    a = np.zeros((3, 6), np.float32)
    a[1, 1] = 0.5  # soft, touches the background: choked
    a[1, 2:5] = 1.0  # solid: kept
    a[0:3, 5] = 0.6  # soft at the picture's edge: choked
    out = modelcut.choke_rim(a)
    assert abs(out[1, 1] - 0.5 * modelcut.CHOKE_KEEP) < 1e-6
    assert (out[1, 2:5] == 1.0).all()
    assert abs(out[1, 5] - 0.6 * modelcut.CHOKE_KEEP) < 1e-6


def test_drop_key_shade_removes_a_dark_key_floor_shadow():
    rgb = np.zeros((8, 4, 3), np.float32)
    a = np.zeros((8, 4), np.float32)
    rgb[:, 1:3] = (200, 30, 30)
    a[:, 1:3] = 1
    rgb[7, [0, 3]] = (0, 40, 2)
    a[7, [0, 3]] = 1
    out = modelcut.drop_key_shade(rgb, a, np.array([0, 255, 0], np.float32))
    assert out[7, 0] == 0 and out[7, 3] == 0
    assert out[7, 1] == 1 and out[0, 1] == 1
    assert modelcut.drop_key_shade(rgb, a, np.array([255, 0, 255], np.float32))[7, 0] == 1
