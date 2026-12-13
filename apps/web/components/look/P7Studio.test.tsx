import { P7_FACES, P7_SETS } from '@obolo/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/api', () => ({ getApi: () => ({}) }));
import { FaceShape, P7Studio, Persona } from './P7Studio';

const guide = { name: 'OBOLON', text: '' };
const photo = { mime: 'image/jpeg' as const, data: 'x'.repeat(200) };

describe('persona v7 at the Day 2 profile step (client 2026-12-13)', () => {
  it('opens on the making: 8 places waiting, the set toggle (never a gender word), the brush line', () => {
    const html = renderToStaticMarkup(<P7Studio photo={photo} colour="red" planet="earth" guide={guide} onRetake={() => undefined} onDone={() => undefined} />);
    expect(html.match(/data-testid="p7-card-wait"/g)).toHaveLength(8);
    for (const s of P7_SETS) expect(html).toContain(s.ja);
    expect(html).toContain('筆が、あなたの姿を描いている');
    const text = html.replace(/<style>[\s\S]*?<\/style>/, '').replace(/<[^>]*>/g, ' ');
    expect(text).not.toMatch(/\bAI\b|男性|女性|男|女/);
    expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
  });
  it('a persona on its place: the backdrop, the figure, the live accent layer (CSS color blend on the accent mask)', () => {
    const c = { id: '1', url: '/x.webp', archetype: 'c03-f', place: 1 };
    const plain = renderToStaticMarkup(<Persona c={c} />);
    expect(plain).toContain('/look/p7/backdrop/c03-f.webp');
    expect(plain).not.toContain('p7-accent-layer');
    const teal = renderToStaticMarkup(<Persona c={c} accent="teal" />);
    expect(teal).toContain('data-testid="p7-accent-layer"');
    expect(teal).toContain('/look/p7/accent/c03-f.png');
    expect(teal).toMatch(/mix-blend-mode:\s*color/);
    expect(teal).toContain('#1f9e9a');
  });
  it('every face item has a light preview shape over the face', () => {
    const meta = { face: [0.4, 0.05, 0.1, 0.1] as [number, number, number, number], lm: [[0.48, 0.1], [0.54, 0.1], [0.51, 0.12], [0.49, 0.14], [0.53, 0.14]] as [number, number][] };
    for (const f of P7_FACES) {
      const svg = renderToStaticMarkup(<FaceShape f={f} meta={meta} />);
      expect(svg).toContain('data-testid="p7-face-layer"');
      expect(svg).toContain(f.colours[0]);
    }
  });
});
