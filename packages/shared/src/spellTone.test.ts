import { describe, expect, it } from 'vitest';
import { SPELL_GROUPS, SPELL_TONE_OF_GROUP, spellToneOf } from './spell';

describe('spell cards by colour (M-R441〜445)', () => {
  it('every group has a colour', () => expect(SPELL_GROUPS.every((g) => !!SPELL_TONE_OF_GROUP[g])).toBe(true));
  it('the subject is gold, pose blue, touch pink, light white', () => {
    expect(spellToneOf({ group: 'theme', ja: 'いちご' }, 'art')).toBe('gold');
    expect(spellToneOf({ group: 'composition', ja: '見上げる構図' }, 'art')).toBe('blue');
    expect(spellToneOf({ group: 'style', ja: '絵本タッチ' }, 'art')).toBe('pink');
    expect(spellToneOf({ group: 'light', ja: '月の光' }, 'art')).toBe('white');
  });
  it("a song's own words are green, its subject stays gold", () => {
    expect(spellToneOf({ group: 'theme', ja: '甘くて幸せ' }, 'song')).toBe('green');
    expect(spellToneOf({ group: 'theme', ja: 'いちご' }, 'song', ['いちご'])).toBe('gold');
  });
});
