import { GACHA_PALETTE, GACHA_PLANETS, LOOK_GACHA_SIZE } from '@obolo/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RunwareBackgroundRemover, runwareImageTask } from './images';
import { LOOK_GACHA_PROMPT_MAX, lookGachaPrompt } from './prompts/lookGacha';
import { GACHA_COSTUMES } from './prompts/lookGachaCostumes';

const ALL = GACHA_PLANETS.flatMap((p) => p.archetypes.map((a) => a.id));

describe('the look gacha prompt (client 2026-12-01: 命令文A, the rules first)', () => {
  it('starts with the rules — nothing sexual or revealing, no text / logos, no copying, full body with space above and below', () => {
    const { prompt } = lookGachaPrompt({ archetype: 'earth-futon', colour: 'red', photo: true });
    const head = prompt.slice(0, 900);
    expect(prompt.startsWith('Rules first:')).toBe(true);
    for (const w of ['nothing sexual or revealing', 'no text, letters', 'logo', 'never copies a character', 'FULL-BODY', 'soles of the shoes', 'empty background above the head and below the feet']) expect(head).toContain(w);
    // the rules come before the likeness, the style and the costume
    expect(prompt.indexOf('nothing sexual')).toBeLessThan(prompt.indexOf('Draw'));
    expect(prompt.indexOf('Draw')).toBeLessThan(prompt.indexOf('Style:'));
    expect(prompt.indexOf('Style:')).toBeLessThan(prompt.indexOf('The character:'));
  });
  it('every archetype in every colour, from a photo or from words, stays well under the painter’s 3,000 characters', () => {
    let max = 0;
    for (const id of ALL)
      for (const c of GACHA_PALETTE) {
        max = Math.max(max, lookGachaPrompt({ archetype: id, colour: c.id, photo: true }).prompt.length);
        max = Math.max(max, lookGachaPrompt({ archetype: id, colour: c.id, photo: false, wish: 'あ'.repeat(120) }).prompt.length);
      }
    expect(max).toBeLessThanOrEqual(LOOK_GACHA_PROMPT_MAX);
    expect(LOOK_GACHA_PROMPT_MAX).toBeLessThan(3000);
  });
  it('命令文A: semi-real ~6 heads, softly painted skin with no pores, cel-like face shading, an anime-film finish; the person’s own age', () => {
    const { prompt } = lookGachaPrompt({ archetype: 'neptune-mermaid', colour: 'sky', photo: true });
    for (const w of ['semi-realistic', 'about 6 heads tall', 'NO pores', 'cel-like shading on the face', 'anime-film finish', 'OWN age, facial hair and build', 'attached photo']) expect(prompt).toContain(w);
    expect(prompt).not.toMatch(/15 to 20/);
  });
  it('the colour slot: the chosen colour paints the costume and props; おまかせ the archetype’s own colours', () => {
    const red = lookGachaPrompt({ archetype: 'mercury-flame', colour: 'red', photo: true }).prompt;
    expect(red).toContain('bright strawberry red (#E03A45)');
    expect(red).toContain(GACHA_COSTUMES['mercury-flame'].accents);
    const own = lookGachaPrompt({ archetype: 'mercury-flame', colour: 'omakase', photo: true }).prompt;
    expect(own).toContain(`its own colours (${GACHA_COSTUMES['mercury-flame'].own})`);
  });
  it('M-R370: the key avoids the costume colour and is named in the background', () => {
    const r = lookGachaPrompt({ archetype: 'earth-futon', colour: 'green', photo: true });
    expect(r.key).toBe('magenta');
    expect(r.prompt).toContain('solid pure magenta (#FF00FF)');
    expect(lookGachaPrompt({ archetype: 'earth-druid', colour: 'red', photo: true }).key).toBe('cyan');
    expect(lookGachaPrompt({ archetype: 'neptune-swimring', colour: 'omakase', photo: true }).key).toBe('red');
  });
  it('words instead of a photo: the description as said (quotes taken out), no photo asked for', () => {
    const { prompt } = lookGachaPrompt({ archetype: 'saturn-maou', colour: 'black', photo: false, wish: '銀髪で"背が高い"旅人' });
    expect(prompt).toContain('銀髪で 背が高い 旅人');
    expect(prompt).not.toContain('attached photo');
  });
  it('every costume says “the main colour” (the colour slot can paint it)', () => {
    for (const id of ALL) expect(GACHA_COSTUMES[id].costume).toContain('main colour');
    expect(() => lookGachaPrompt({ archetype: 'sun-king', colour: 'red', photo: true })).toThrow();
  });
});

describe('Runware at 3:4 and the cut-out’s retry', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('a picture task takes [width, height]', () => {
    const t = runwareImageTask('bytedance:seedream@5.0-flash', 't', 'p', LOOK_GACHA_SIZE, []);
    expect([t.width, t.height]).toEqual([1248, 1664]);
    expect(runwareImageTask('runware:400@4', 't', 'p', 1024, [])).toMatchObject({ width: 1024, height: 1024 });
  });
  it('a 500 from the background removal is asked again; a 400 is not', async () => {
    const png = Buffer.from('png');
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === 'https://img/cut.png') return new Response(png, { status: 200 });
        calls++;
        if (calls < 3) return new Response(JSON.stringify({ errors: [{ message: 'Internal server error' }] }), { status: 500 });
        return new Response(JSON.stringify({ data: [{ imageURL: 'https://img/cut.png', cost: 0.0006 }] }), { status: 200 });
      }),
    );
    const r = new RunwareBackgroundRemover('k', 'runware:109@1', 5_000, 2, 1);
    const out = await r.remove({ data: Buffer.from('x'), mime: 'image/jpeg' });
    expect(out.mime).toBe('image/png');
    expect(calls).toBe(3);

    calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        calls++;
        return new Response(JSON.stringify({ errors: [{ message: 'invalid image' }] }), { status: 400 });
      }),
    );
    await expect(new RunwareBackgroundRemover('k', 'runware:109@1', 5_000, 2, 1).remove({ data: Buffer.from('x'), mime: 'image/jpeg' })).rejects.toThrow(/400/);
    expect(calls).toBe(1);
  });
});
