import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BrushUi, InkButton, InkChips, InkCoach, InkIconButton, InkPanel, InkProgress, InkSpinner } from './index';

const text = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]*>/g, ' ');

describe('brush UI kit — the parts (client 2026-12-14)', () => {
  const html = renderToStaticMarkup(
    <BrushUi planet="mars">
      <InkButton>中に入る</InkButton>
      <InkButton variant="secondary">あとで見る</InkButton>
      <InkButton variant="quiet" sound="cancel">
        とじる
      </InkButton>
      <InkIconButton label="文字で打つ">
        <svg />
      </InkIconButton>
      <InkChips label="見るもの" value="all" onChange={() => undefined} chips={[{ id: 'all', label: 'みんな' }, { id: 'oshi', label: '推し' }]} />
      <InkPanel title="ミナト★のシアター">中身</InkPanel>
      <InkProgress value={0.4} label="描いているところ" />
      <InkSpinner label="読みこみ中" />
      <InkCoach text="すわると、ショーがはじまるよ" step={1} total={3} at={{ x: 10, y: 10 }} />
    </BrushUi>,
  );
  it('sets the planet and the scale on its root, and the kit CSS once', () => {
    expect(html).toContain('data-brushui="mars"');
    expect(html).toContain('--bu:1');
    expect(html.match(/brushui-kit/g)).toHaveLength(1);
  });
  it('every button is a real <button> with a hit area of at least 44 px', () => {
    const buttons = html.match(/<button[^>]*>/g) ?? [];
    expect(buttons.length).toBeGreaterThanOrEqual(7);
    for (const b of buttons) expect(b).toMatch(/type="button"/);
    expect(html).toMatch(/min-height:max\(44px/);
  });
  it('an icon button always has a name; choices say which is chosen; waiting says what it waits for', () => {
    expect(html).toContain('aria-label="文字で打つ"');
    expect(html).toContain('role="radiogroup"');
    expect(html).toMatch(/role="radio" aria-checked="true"/);
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="40"');
    expect(html).toContain('aria-label="読みこみ中"');
  });
  it('no emoji and no "AI" in anything it shows', () => {
    const t = text(html);
    expect(t).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(t).not.toMatch(/\bAI\b/);
  });
  it('the coach hint tells the step in words for the screen reader', () => {
    expect(html).toContain('（1 / 3・タップでつぎへ）');
  });
});
