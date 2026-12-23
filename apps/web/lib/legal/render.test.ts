import { describe, expect, it } from 'vitest';
import { parseInline, parseLegal, todosOf } from './render';
import { NOTICE_CORE, PRIVACY_CORE } from './privacyCore';
import { TERMS_CORE } from './termsCore';

describe('legal text', () => {
  it('turns [[TODO: x]] into a marked part and never leaves raw brackets', () => {
    expect(parseInline('a [[TODO: b]] c')).toEqual([{ text: 'a ' }, { text: 'b', todo: true }, { text: ' c' }]);
    for (const md of [TERMS_CORE, PRIVACY_CORE, NOTICE_CORE]) {
      for (const b of parseLegal(md)) for (const p of b.parts) expect(p.text).not.toMatch(/\[\[|\]\]/);
    }
  });
  it('lists every open decision, and states the facts we know', () => {
    expect(todosOf(TERMS_CORE).length).toBeGreaterThan(8);
    expect(todosOf(PRIVACY_CORE).length).toBeGreaterThan(8);
    expect(PRIVACY_CORE).toContain('18歳以上');
    expect(PRIVACY_CORE).toContain('生まれた年と月');
    expect(TERMS_CORE).toContain('18歳以上');
    for (const md of [TERMS_CORE, PRIVACY_CORE, NOTICE_CORE]) expect(md).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u); // no emoji
  });
});
