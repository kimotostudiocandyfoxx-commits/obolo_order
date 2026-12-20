import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { hasUnread, markScale, MARK_LABEL, REF_FRIEND_PX } from './unreadMark';
import { UnreadMark } from './UnreadMark';

describe('when the mark shows', () => {
  it('any unread count above zero, nothing for 0, negatives, NaN', () => {
    for (const n of [1, 2, 9, 10, 250]) expect(hasUnread(n)).toBe(true);
    for (const n of [0, -1, NaN, Infinity * -1]) expect(hasUnread(n)).toBe(false);
  });
});

describe('scale follows the friend height', () => {
  it('is 1 at the reference height, proportional between, clamped outside', () => {
    expect(markScale(REF_FRIEND_PX)).toBe(1);
    expect(markScale(REF_FRIEND_PX * 1.2)).toBeCloseTo(1.2, 5);
    expect(markScale(10)).toBe(0.55);
    expect(markScale(5000)).toBe(1.5);
    expect(markScale(0)).toBe(1);
    expect(markScale(NaN)).toBe(1);
  });
});

describe('no number is ever rendered', () => {
  const text = (html: string) => html.replace(/<[^>]*>/g, '');
  it('no digit in the text or the attributes, for any count', () => {
    for (const n of [1, 2, 3, 9, 10, 12, 99, 1234]) {
      const html = renderToStaticMarkup(createElement(UnreadMark, { n }));
      expect(html).toContain(MARK_LABEL);
      expect(text(html)).not.toMatch(/[0-9+]/);
      expect(html).not.toMatch(/data-[a-z-]+="\d/);
    }
  });
  it('renders nothing for 0', () => expect(renderToStaticMarkup(createElement(UnreadMark, { n: 0 }))).toBe(''));
});
