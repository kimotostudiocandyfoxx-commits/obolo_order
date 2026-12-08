/**
 * Client 2026-12-08 (クオリティの提案): what a planet's empty state says and where its button goes — the planet's kind of
 * work (KIND_HOME_PLANET in shared finds.ts) made in the Moon atelier.
 */
const E: Record<string, { kind: string; noun: string; verb: string }> = {
  saturn: { kind: 'voice', noun: 'コロリン', verb: '作る' },
  jupiter: { kind: 'art', noun: 'アート', verb: '描く' },
  mercury: { kind: 'song', noun: '曲', verb: '作る' },
  mars: { kind: 'video', noun: '映像', verb: '作る' },
  venus: { kind: 'radio', noun: '番組', verb: '作る' },
  neptune: { kind: 'game', noun: 'ゲーム', verb: '作る' },
  pluto: { kind: 'novel', noun: '本', verb: '書く' },
  uranus: { kind: 'goods', noun: 'グッズ', verb: '作る' },
};

export function emptyOf(planet: string): { src: string; noun: string; verb: string; href: string } {
  const e = E[planet] ?? { kind: '', noun: '作品', verb: '作る' };
  return { src: `/planets/empty/empty-${planet}.webp`, noun: e.noun, verb: e.verb, href: e.kind ? `/moon/atelier?kind=${e.kind}` : '/moon/atelier' };
}
