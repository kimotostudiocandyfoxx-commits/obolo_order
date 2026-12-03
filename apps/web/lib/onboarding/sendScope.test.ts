import { existsSync } from 'node:fs';
import { SEND_SCOPE_FLAGS } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { DACHI_CHAT_OPEN } from './dachiChat';
import { labelIndex, type Step } from './script';
import { STORIES, STORIES_NEW_HOMES } from './stories';
import { mineLine } from './workshop';

/** M-R352 / M-R353: days 3–10 on both versions — the three sends, the own place on the wall, the night on the Moon */
describe('M-R352: days 3–10 end on the Moon after the send', () => {
  const planets = ['saturn', 'jupiter', 'mercury', 'mars', 'venus', 'pluto', 'neptune', 'uranus'] as const;
  for (const [name, set] of [['before', STORIES], ['new homes', STORIES_NEW_HOMES]] as const)
    for (let day = 3; day <= 10; day++) {
      const steps: Step[] = set[day].steps;
      const planet = planets[day - 3];
      it(`day ${day} (${name}): labels resolve, sprites exist, the send flag and {bati}'s 'mine' line, no rocket home`, () => {
        const ls = steps.flatMap((s) => (s.t === 'label' ? [s.id] : []));
        expect(new Set(ls).size).toBe(ls.length);
        for (const s of steps) {
          if (s.t === 'goto') expect(() => labelIndex(steps, s.id)).not.toThrow();
          if (s.t === 'branch') for (const l of [...Object.values(s.cases), s.otherwise]) expect(() => labelIndex(steps, l)).not.toThrow();
          if (s.t === 'choice') for (const o of s.options) if (o.goto) expect(() => labelIndex(steps, o.goto!)).not.toThrow();
          if (s.t === 'sprite') for (const n of [s.image ?? []].flat()) if (n && !n.startsWith('@')) expect(existsSync(`public/onboarding/${n}.webp`) || existsSync(`public/onboarding/${n}-x-talk.webp`), n).toBe(true);
          if ((s.t === 'still' || (s.t === 'screen' && s.image)) && 'image' in s && s.image) expect(existsSync(`public/onboarding/${s.image}.jpg`), s.image).toBe(true);
        }
        const key = SEND_SCOPE_FLAGS[planet].key;
        // M-R366: the light day 3 sends from the water bowl (its own magic-light buttons set the flag: StoryPlayer 'bowl')
        const bowl = day === 3 && steps.some((s) => s.t === 'bowl');
        // M-R401 (client 2026-12-03): on days 4–6 the first work flies to the planet by itself (the fly buttons from the second on)
        const auto = day >= 4 && day <= 10; // M-R403: days 7–10 too
        if (!bowl && !auto) {
          expect(steps.some((s) => s.t === 'choice' && s.key === key)).toBe(true);
          expect(steps.some((s) => s.t === 'say' && s.who === 'バティ' && s.text === mineLine(planet))).toBe(true);
        }
        const send = steps.findIndex((s) => (bowl ? s.t === 'bowl' : auto ? s.t === 'atelier' : s.t === 'choice' && s.key === key));
        expect(steps.slice(send).some((s) => s.t === 'se' && s.sound === 'rocket')).toBe(false);
        expect(steps.slice(send).some((s) => s.t === 'clock' && s.on)).toBe(false);
        expect(steps[steps.length - 1]).toEqual({ t: 'end' });
      });
    }
  it('the old flags are not set any more (their answers are read through sendScopeOf)', () => {
    // M-R403: the script sets f_d07v_show again, as 'made' — sendScopeOf reads only its old send / keep
    const old = ['f_d04_fly', 'f_d05_sent_jacket', 'f_d06_sent_song', 'f_d07_sent_mv', 'f_m_pluto_publish', 'f_m_neptune_publish'];
    for (let day = 3; day <= 10; day++)
      for (const s of [...STORIES[day].steps, ...STORIES_NEW_HOMES[day].steps]) if (s.t === 'set' || s.t === 'choice' || s.t === 'branch') expect(old).not.toContain(s.key);
  });
  it('M-R386: the dachi talk opens on day 2, when the inviter walks up in the great hall — the オボロカード unlock point', () => {
    expect(DACHI_CHAT_OPEN).toBe('f_d04_dachi_chat_open');
    for (const set of [STORIES, STORIES_NEW_HOMES]) expect(set[2].steps.some((s) => s.t === 'dachivoice' && !!s.unlock)).toBe(true);
    expect(STORIES_NEW_HOMES[3].steps.some((s) => s.t === 'dachivoice' && !!s.unlock)).toBe(false);
  });
});
