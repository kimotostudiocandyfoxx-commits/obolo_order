import { describe, expect, it } from 'vitest';
import { LYRIC_FAMILIES, familyOf, freshRecent, hashOf, lyricSkinOf, lyricSkins, lyricWayOf, lyricWays, peakOf, pickLineStyle, seeded } from './lyricWays';

describe('the lyric words: families, skins, entrances', () => {
  it('a line finds its family from its mood, its faces and its marks', () => {
    expect(familyOf('ムカつく！もう知らない！').id).toBe('angry');
    expect(familyOf('ありがとう、ほんとうに').id).toBe('tender');
    expect(familyOf('それはずこーってなるｗｗ').id).toBe('comic');
    expect(familyOf('え、まじで！？').id).toBe('electric');
    expect(familyOf('やった！合格！').id).toBe('bright');
    expect(familyOf('やった！合格！', [], true).id).toBe('punch');
    expect(familyOf('月の魔法で行こう').id).toBe('mystic');
    expect(familyOf('ねむい', [{ face: 'normal', shape: 'whisper' }]).id).toBe('blue');
    expect(familyOf('明日いこうか', [{ face: 'normal', in: 'slam' }]).id).toBe('punch');
    expect(familyOf('明日いこうか').id).toBe('chill');
  });
  it('every family names skins and entrances that exist', () => {
    const skins = new Set(lyricSkins().map((s) => s.id));
    const ways = new Set(lyricWays().map((w) => w.id));
    for (const f of Object.values(LYRIC_FAMILIES)) {
      for (const s of f.skins) expect(skins.has(s), `${f.id}: ${s}`).toBe(true);
      for (const w of [...f.base, ...f.hit]) expect(ways.has(w), `${f.id}: ${w}`).toBe(true);
    }
  });
  it('every tilted entrance keeps the word’s tilt; per-character ones animate the characters inside the word', () => {
    for (const w of lyricWays()) {
      if (w.perChar) expect(w.css).toContain(`.cl-${w.id} .clC`);
      // a level way has no tilt (the word's rot is 0)
      else if (!w.level) expect(w.css, w.id).toMatch(/var\(--r/);
    }
  });
  it('the repertoire is wide: at least 20 entrances and 12 skins', () => {
    expect(lyricWays().length).toBeGreaterThanOrEqual(20);
    expect(lyricSkins().length).toBeGreaterThanOrEqual(12);
  });
  it('the same line with the same seed gets the same look', () => {
    const a = pickLineStyle({ text: 'やった！合格！', rand: seeded(7) });
    const b = pickLineStyle({ text: 'やった！合格！', rand: seeded(7) });
    expect(a).toEqual(b);
  });
  it('no skin twice in a row, no entrance pair twice in a row', () => {
    const recent = freshRecent();
    let last: ReturnType<typeof pickLineStyle> | null = null;
    for (let k = 0; k < 40; k++) {
      const s = pickLineStyle({ text: 'やった！うれしい！', recent, rand: seeded(1000 + k) });
      if (last) {
        expect(s.skin).not.toBe(last.skin);
        expect(s.base[0]).not.toBe(last.base[0]);
      }
      last = s;
    }
  });
  it('an overlay skin never takes an entrance that animates the fill', () => {
    for (let k = 0; k < 200; k++) {
      for (const text of ['ありがとう、泣けた', '月の魔法で行こう']) {
        const s = pickLineStyle({ text, rand: seeded(k) });
        if (!lyricSkinOf(s.skin).overlay) continue;
        expect(lyricWayOf(s.base[0])?.noOverlay ?? false).toBe(false);
        expect(lyricWayOf(s.base[1])?.noOverlay ?? false).toBe(false);
        expect(lyricWayOf(s.hit)?.noOverlay ?? false).toBe(false);
      }
    }
  });
  it('the SFX word only with the gags on, never the same twice in a row', () => {
    expect(pickLineStyle({ text: 'ｗｗ草', rand: seeded(3) }).sfx).toBeNull();
    const recent = freshRecent();
    let last = '';
    for (let k = 0; k < 20; k++) {
      const s = pickLineStyle({ text: 'ｗｗ草', gag: true, recent, rand: seeded(k) });
      expect(s.sfx).toBeTruthy();
      expect(s.sfx).not.toBe(last);
      last = s.sfx!;
    }
  });
  it('a speaker leans to their own skins', () => {
    const count = (speaker: string) => {
      const n = new Map<string, number>();
      for (let k = 0; k < 400; k++) {
        const s = pickLineStyle({ text: '明日いこうか', speaker, rand: seeded(k) });
        n.set(s.skin, (n.get(s.skin) ?? 0) + 1);
      }
      return n;
    };
    // two different speakers do not get the same spread
    const a = count('alice');
    const b = count('bob-' + hashOf('x'));
    expect([...a.entries()].sort().join()).not.toBe([...b.entries()].sort().join());
  });
  it('peaks are earned: an ordinary line keeps its look but no shake, no SFX, no lasting motion', () => {
    const calm = pickLineStyle({ text: '明日いこうか', gag: true, rand: seeded(5) });
    expect(calm.peak).toBe(false);
    expect(calm.hitFx).toBe('none');
    expect(calm.sfx).toBeNull();
    expect(calm.hold).toBeNull();
    const big = pickLineStyle({ text: 'やった！！合格！！', gag: true, rand: seeded(5) });
    expect(big.peak).toBe(true);
    expect(big.sfx).toBeTruthy();
    expect(peakOf('ありがとう、ほんとうに')).toBe(true);
    expect(peakOf('うれしいな')).toBe(false);
    expect(peakOf('ねえ', [{ face: 'normal', in: 'slam' }])).toBe(true);
  });
});
