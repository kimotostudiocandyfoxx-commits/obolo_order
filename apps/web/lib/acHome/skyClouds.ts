/**
 * Client 2026-12-13 (空の雲が本当に流れるように): each planet's painted clouds as their own drifting layers over a clean
 * sky plate (public/ac/sky/<planet>/) — the places (fractions of the painting's height) and speeds (painting widths a
 * second). Written by scripts/home-sky/build.py; do not edit by hand.
 */
export type AcSkyClouds = { plate: { y: number; h: number }; feather: number; layers: { k: number; y: number; h: number; speed: number }[] };

export const SKY_CLOUDS: Partial<Record<string, AcSkyClouds>> = {
  "saturn": {
    "plate": {
      "y": 0.0,
      "h": 0.404296875
    },
    "feather": 0.14,
    "layers": [
      {
        "k": 0,
        "y": 0.2571614583333333,
        "h": 0.14778645833333334,
        "speed": 0.003125
      },
      {
        "k": 1,
        "y": 0.10416666666666667,
        "h": 0.21354166666666666,
        "speed": 0.0048828125
      },
      {
        "k": 2,
        "y": 0.0,
        "h": 0.14388020833333334,
        "speed": 0.00732421875
      }
    ]
  },
  "jupiter": {
    "plate": {
      "y": 0.0,
      "h": 0.2591145833333333
    },
    "feather": 0.14,
    "layers": [
      {
        "k": 0,
        "y": 0.115234375,
        "h": 0.14453125,
        "speed": 0.003125
      },
      {
        "k": 1,
        "y": 0.0,
        "h": 0.19466145833333334,
        "speed": 0.0048828125
      }
    ]
  },
  "venus": {
    "plate": {
      "y": 0.0,
      "h": 0.5279947916666666
    },
    "feather": 0.14,
    "layers": [
      {
        "k": 0,
        "y": 0.51171875,
        "h": 0.016927083333333332,
        "speed": 0.003125
      },
      {
        "k": 2,
        "y": 0.0,
        "h": 0.19466145833333334,
        "speed": 0.00732421875
      }
    ]
  },
  "uranus": {
    "plate": {
      "y": 0.0,
      "h": 0.4772135416666667
    },
    "feather": 0.14,
    "layers": [
      {
        "k": 0,
        "y": 0.2688802083333333,
        "h": 0.20833333333333334,
        "speed": 0.003125
      },
      {
        "k": 1,
        "y": 0.150390625,
        "h": 0.17252604166666666,
        "speed": 0.0048828125
      },
      {
        "k": 2,
        "y": 0.0,
        "h": 0.162109375,
        "speed": 0.00732421875
      }
    ]
  }
};
