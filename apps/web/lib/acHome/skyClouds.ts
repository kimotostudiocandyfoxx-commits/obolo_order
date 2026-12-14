/**
 * Client 2026-12-14 (雲が少しずつ動く): each planet's painted clouds as their own drifting sprites (Venus: one seamless band) over a
 * sky plate (public/ac/sky/<planet>/) — place and size (fractions of the painting), depth d, wrap period and speed (painting widths a
 * second). Written by scripts/home-sky/build.py; do not edit by hand.
 */
export type AcCloud = { i: number; d: number; x: number; y: number; w: number; h: number; period: number; speed: number };
export type AcSkyBand = { x: number; y: number; w: number; h: number; period: number; speed: number; side: number };
export type AcSkyClouds = { plate: { y: number; h: number }; clouds: AcCloud[]; band?: AcSkyBand };

export const SKY_CLOUDS: Partial<Record<string, AcSkyClouds>> = {
  "saturn": {
    "plate": {
      "y": 0.0,
      "h": 0.41146
    },
    "clouds": [
      {
        "i": 0,
        "d": 0,
        "x": 0.80176,
        "y": 0.25,
        "w": 0.16113,
        "h": 0.06641,
        "period": 1.2534,
        "speed": 0.00234375
      },
      {
        "i": 1,
        "d": 0,
        "x": 0.56543,
        "y": 0.25391,
        "w": 0.2334,
        "h": 0.16471,
        "period": 1.2534,
        "speed": 0.00234375
      },
      {
        "i": 2,
        "d": 0,
        "x": 0.46973,
        "y": 0.26172,
        "w": 0.09668,
        "h": 0.06576,
        "period": 1.2534,
        "speed": 0.00234375
      },
      {
        "i": 3,
        "d": 0,
        "x": 0.39258,
        "y": 0.30729,
        "w": 0.08203,
        "h": 0.06706,
        "period": 1.2534,
        "speed": 0.00234375
      },
      {
        "i": 4,
        "d": 1,
        "x": 0.46875,
        "y": 0.13477,
        "w": 0.36328,
        "h": 0.19531,
        "period": 1.3833,
        "speed": 0.003515625
      },
      {
        "i": 5,
        "d": 1,
        "x": 0.78906,
        "y": 0.13932,
        "w": 0.20312,
        "h": 0.10742,
        "period": 1.3833,
        "speed": 0.003515625
      },
      {
        "i": 6,
        "d": 2,
        "x": 0.76465,
        "y": 0.0,
        "w": 0.23535,
        "h": 0.16927,
        "period": 1.2554,
        "speed": 0.0052734375
      }
    ]
  },
  "jupiter": {
    "plate": {
      "y": 0.0,
      "h": 0.25911
    },
    "clouds": [
      {
        "i": 0,
        "d": 0,
        "x": 0.52832,
        "y": 0.21354,
        "w": 0.12988,
        "h": 0.05534,
        "period": 1.1499,
        "speed": 0.00234375
      },
      {
        "i": 1,
        "d": 1,
        "x": 0.44629,
        "y": 0.14388,
        "w": 0.2207,
        "h": 0.11654,
        "period": 1.2407,
        "speed": 0.003515625
      },
      {
        "i": 2,
        "d": 2,
        "x": 0.41504,
        "y": 0.13151,
        "w": 0.10352,
        "h": 0.05273,
        "period": 1.1235,
        "speed": 0.0052734375
      }
    ]
  },
  "venus": {
    "plate": {
      "y": 0.0,
      "h": 0.52799
    },
    "clouds": [],
    "band": {
      "x": 0.27,
      "y": 0.0,
      "w": 0.59961,
      "h": 0.21484,
      "period": 0.46777,
      "speed": 0.00234375,
      "side": 0.06
    }
  },
  "uranus": {
    "plate": {
      "y": 0.0,
      "h": 0.47721
    },
    "clouds": [
      {
        "i": 0,
        "d": 0,
        "x": 0.42285,
        "y": 0.30599,
        "w": 0.27344,
        "h": 0.15755,
        "period": 1.2934,
        "speed": 0.00234375
      },
      {
        "i": 1,
        "d": 2,
        "x": 0.20312,
        "y": 0.0,
        "w": 0.32324,
        "h": 0.13346,
        "period": 1.3432,
        "speed": 0.0052734375
      }
    ]
  },
  "pluto": {
    "plate": {
      "y": 0.0,
      "h": 0.30208
    },
    "clouds": [
      {
        "i": 0,
        "d": 0,
        "x": 0.84766,
        "y": 0.16862,
        "w": 0.15234,
        "h": 0.14388,
        "period": 1.1723,
        "speed": 0.00234375
      },
      {
        "i": 1,
        "d": 1,
        "x": 0.58105,
        "y": 0.0957,
        "w": 0.15527,
        "h": 0.07747,
        "period": 1.1753,
        "speed": 0.003515625
      },
      {
        "i": 2,
        "d": 2,
        "x": 0.55371,
        "y": 0.0,
        "w": 0.28125,
        "h": 0.11719,
        "period": 1.3013,
        "speed": 0.0052734375
      },
      {
        "i": 3,
        "d": 2,
        "x": 0.36914,
        "y": 0.02018,
        "w": 0.15625,
        "h": 0.10221,
        "period": 1.3013,
        "speed": 0.0052734375
      }
    ]
  }
};
