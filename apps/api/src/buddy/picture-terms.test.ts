import { describe, expect, it } from 'vitest';
import { readPictureTerms } from './picture.service';

/** client 2026-12-09: 「マレーシアで有名な食べ物」 → a row of the group's examples, from the free-licence libraries */
describe('the picture search words', () => {
  it('a group → its examples (at most the row)', () => {
    const out = '{"items":[{"term":"nasi lemak","must":"nasi lemak"},{"term":"laksa noodle soup","must":"laksa"},{"term":"satay skewers","must":"satay"},{"term":"roti canai","must":"roti canai"},{"term":"cendol","must":"cendol"}],"space":false}';
    const r = readPictureTerms(out, 4);
    expect(r.items.map((i) => i.must)).toEqual(['nasi lemak', 'laksa', 'satay', 'roti canai']);
    expect(r.space).toBe(false);
  });
  it('one thing (the old answer) still works; nothing to name → no picture', () => {
    expect(readPictureTerms('{"term":"Saturn rings","must":"Saturn","space":true}').items).toEqual([{ term: 'Saturn rings', must: 'saturn' }]);
    expect(readPictureTerms('{"term":""}').items).toEqual([]);
    expect(readPictureTerms('nope').items).toEqual([]);
  });
});
