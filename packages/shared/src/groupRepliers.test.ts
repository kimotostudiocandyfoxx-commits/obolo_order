import { describe, expect, it } from 'vitest';
import { CreateGroupBody, isGroupCharacter, pickGroupRepliers } from './dachiGroup';

const seq = (...v: number[]) => {
  let i = 0;
  return () => v[i++ % v.length];
};

describe('story characters in a group (client 2026-12-09)', () => {
  it('a group can be made with KIMORIN and MIKIE only (a tester with no friends yet)', () => {
    expect(CreateGroupBody.safeParse({ name: '月の会', memberIds: ['kimorin', 'mikie'] }).success).toBe(true);
    expect(CreateGroupBody.safeParse({ name: '月の会', memberIds: ['obolon'] }).success).toBe(false);
    expect(isGroupCharacter('misako')).toBe(true);
    expect(isGroupCharacter('11111111-1111-4111-8111-111111111111')).toBe(false);
  });

  it('the one called by name answers, in the order called, two at most', () => {
    const r = pickGroupRepliers('ミキエとキモリンはどう思う？', ['kimorin', 'mikie', 'misako'], { rand: () => 0.5 });
    expect(r.map((x) => x.character)).toEqual(['mikie', 'kimorin']);
  });

  it('a reply to the last character speaking goes to that one', () => {
    expect(pickGroupRepliers('それな', ['kimorin', 'mikie'], { lastSpeaker: 'mikie', rand: () => 0.1 }).map((x) => x.character)).toEqual(['mikie']);
  });

  it('otherwise one answers most of the time; sometimes nobody; a second sometimes joins', () => {
    expect(pickGroupRepliers('やっほー', ['kimorin', 'mikie'], { rand: seq(0.9) })).toEqual([]);
    const one = pickGroupRepliers('やっほー', ['kimorin', 'mikie'], { rand: seq(0.1, 0.0, 0.9, 0.5) });
    expect(one).toHaveLength(1);
    const two = pickGroupRepliers('やっほー', ['kimorin', 'mikie'], { rand: seq(0.1, 0.0, 0.1, 0.0, 0.5, 0.5) });
    expect(two.map((x) => x.character)).toEqual(['kimorin', 'mikie']);
  });

  it('pauses are short and natural, and nothing at all with no characters', () => {
    const r = pickGroupRepliers('キモリン', ['kimorin'], { rand: () => 0.5 });
    expect(r[0].delayMs).toBeGreaterThanOrEqual(1200);
    expect(r[0].delayMs).toBeLessThanOrEqual(2600);
    expect(pickGroupRepliers('キモリン', [])).toEqual([]);
  });
});
