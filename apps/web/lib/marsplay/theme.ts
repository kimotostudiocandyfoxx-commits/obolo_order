/** the look of My Mars after the picked goal painting marsR4 ("near-future tent city"), in one place: pictures and colours. The layout, the theatres, the ride and the flows do not depend on it */
export const LOOK = {
  /** panorama (x repeats, mirrored): its lower edge lies at the elevation `lo` (degrees), just under the edge of the planet, its upper edge follows the camera; `turns` pictures round the sky, `yaw` turns it */
  sky: { url: '/mars/sky.webp', lo: -27, turns: 8, yaw: 0.1 }, back: '#f7d3e2',
  /** the far city (marsC5), a strip that stands on the edge of the planet: height in degrees, how far its foot stands above the horizon line (radians: the trees on the edge cover it), strips round the horizon, turn */
  city: { url: '/mars/city.webp', high: 11.5, lift: 0.085, turns: 6, yaw: 0.42 },
  ground: '/mars/petals.webp', paving: '/mars/paving.webp', /** the edge of the planet */ limb: [0.98, 0.72, 0.82], shade: [0.8, 0.58, 0.7], rope: '#c99a6b',
} as const;
