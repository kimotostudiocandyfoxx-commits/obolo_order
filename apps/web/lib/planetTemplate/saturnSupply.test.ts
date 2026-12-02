import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAST_SATURN_MORE, CAST_SATURN_MORE_VOICED, CAST_WORKS, castAround, castByKey, castSaturnWorks, castWorkId } from './castWorks';
import { hasFresh, nextWork, refill, seat } from './layout';
import { peopleOf } from './people';
import { grooveOrder, grooveRide, grooveRides, leadRider, nextRider, POP, wordsMs } from './saturn';
import { storyHome } from './storyCast';

const file = (url: string) => join(__dirname, '../../public', url);
const at = '2026-12-01T12:00:00.000Z';

describe('client 2026-12-01: the Sushimon have about five more Saturn lines each, with their voices', () => {
  const sushimon = CAST_WORKS.filter((c) => c.group === 'sushimon');
  it('five more short lines for each of the seven, in their own way of talking, each voiced', () => {
    expect(sushimon).toHaveLength(7);
    const ends: Record<string, RegExp> = { sapon: /ポン/, gari: /♡/, ebi: /っす/, uni: /……/, ika: /(ぜ|っしょ)/, shari: /(ね！|って！)/, kani: /ぶぅ/ };
    for (const c of sushimon) {
      const lines = CAST_SATURN_MORE[c.key];
      expect(lines, c.key).toHaveLength(5);
      for (const t of lines) {
        expect(t.length, t).toBeLessThanOrEqual(45);
        expect(t, c.key).toMatch(ends[c.key]);
        expect(t).not.toBe(c.saturn);
      }
      expect(new Set(lines).size).toBe(5);
      expect(CAST_SATURN_MORE_VOICED.has(c.key)).toBe(true);
    }
  });

  it('all their lines as works: the first their own (saturn.mp3), then saturn-2.mp3 … — every file in the build', () => {
    const c = castByKey('gari')!;
    const ws = castSaturnWorks(c, 'oshi', at);
    expect(ws).toHaveLength(6);
    expect(ws[0]).toMatchObject({ id: castWorkId('gari', 'saturn'), text: c.saturn, url: '/planets/cast/gari/saturn.mp3' });
    expect(ws[1]).toMatchObject({ id: 'cast-gari-saturn-2', text: CAST_SATURN_MORE.gari[0], url: '/planets/cast/gari/saturn-2.mp3', author: ws[0].author });
    // newest first: the first line is the one heard first
    for (let i = 1; i < ws.length; i++) expect(ws[i].flownAt < ws[i - 1].flownAt).toBe(true);
    for (const s of sushimon)
      for (const w of castSaturnWorks(s, 'oshi', at)) {
        expect(existsSync(file(w.url!)), w.url!).toBe(true);
        expect(statSync(file(w.url!)).size, w.url!).toBeGreaterThan(5000);
      }
    // M-R396 (client 2026-12-02): the takoyaki siblings have eight tips each after their own line (ids up to -9)
    expect(castSaturnWorks(castByKey('brother')!, 'oshi', at)).toHaveLength(9);
    expect(castSaturnWorks(castByKey('sister')!, 'oshi', at).at(-1)?.id).toBe('cast-sister-saturn-9');
    // someone else of the cast has their one line
    expect(castSaturnWorks(castByKey('kaiser')!, 'oshi', at)).toHaveLength(1);
  });

  it('M-R395: いかチョロ\'s kororin says 「連帯保証人を探しています。」 first', () => {
    const ws = castSaturnWorks(castByKey('ika')!, 'oshi', at);
    expect(ws[0]).toMatchObject({ id: castWorkId('ika', 'saturn'), text: '連帯保証人を探しています。', url: '/planets/cast/ika/saturn-r395.mp3' });
    expect(ws).toHaveLength(6);
  });

  it('the day-3 record has them all: each Sushimon one kororin with six lines', () => {
    const view = storyHome('saturn', 'takoyaki', { neo: 'ミナト', sent: false });
    const people = peopleOf(view);
    const sapon = people.find((p) => p.name === 'サーぽん')!;
    expect(sapon.works.map((w) => w.id)).toEqual(['cast-sapon-saturn', 'cast-sapon-saturn-2', 'cast-sapon-saturn-3', 'cast-sapon-saturn-4', 'cast-sapon-saturn-5', 'cast-sapon-saturn-6']);
    expect(castAround('jupiter', { day: 3, ordered: false }).every((w) => !/-\d$/.test(w.id))).toBe(true);
  });
});

describe('client 2026-12-01: a popped kororin is always replaced by one not heard yet', () => {
  type P = { id: string; works: { id: string }[] };
  const person = (id: string, n: number): P => ({ id, works: Array.from({ length: n }, (_, i) => ({ id: `${id}${i + 1}` })) });

  it('a person says their next line not heard yet; all heard: the one heard longest ago', () => {
    const p = person('a', 3);
    expect(nextWork(p.works, new Map())?.id).toBe('a1');
    expect(nextWork(p.works, new Map([['a1', 1]]))?.id).toBe('a2');
    expect(nextWork(p.works, new Map([['a1', 5], ['a2', 2], ['a3', 9]]))?.id).toBe('a2');
    expect(hasFresh(p.works, new Map([['a1', 1], ['a2', 1], ['a3', 1]]))).toBe(false);
  });

  it('the home never runs out: pop them all, again and again — always a full floor, unheard ones first', () => {
    const people = [person('a', 2), person('b', 1), person('c', 3)];
    let c = seat(people, 2);
    const heard = new Map<string, number>();
    const said: string[] = [];
    for (let t = 1; t <= 12; t++) {
      // a kororin with something new is popped (the first on the floor when none has)
      const p = (c.seats.find((s) => hasFresh(s.person.works, heard)) ?? c.seats[0]).person;
      const w = nextWork(p.works, heard)!;
      said.push(w.id);
      heard.set(w.id, t);
      c = refill(c, (x) => x.id === p.id, (x) => hasFresh(x.works, heard));
      expect(c.seats).toHaveLength(2);
      expect(new Set(c.seats.map((s) => s.person.id)).size).toBe(2);
    }
    // all six lines were heard before any came again
    expect(new Set(said.slice(0, 6)).size).toBe(6);
  });

  it('the one popped comes straight back when nobody waiting has anything new (and still has)', () => {
    const c = seat([person('a', 2), person('b', 1)], 1);
    const heard = new Map([['a1', 1], ['b1', 1]]);
    const next = refill(c, (x) => x.id === 'a', (x) => hasFresh(x.works, heard));
    expect(next.seats[0].person.id).toBe('a');
    expect(next.seats[0].n).toBe(1);
    expect(next.queue.map((p) => p.id)).toEqual(['b']);
  });
});

describe('client 2026-12-01: the cypher keeps flowing, unheard ones first, round again only when all are heard', () => {
  const people = [{ works: [{ id: 'a1' }, { id: 'a2' }] }, { works: [{ id: 'b1' }] }, { works: [{ id: 'c1' }, { id: 'c2' }, { id: 'c3' }] }];
  it('everyone’s first line, then everyone’s second …', () => {
    expect(grooveOrder(people).map((x) => x.w.id)).toEqual(['a1', 'b1', 'c1', 'a2', 'c2', 'c3']);
  });
  it('rides keep the old timing and go on for ever', () => {
    expect(grooveRides(5)).toEqual([0, 1, 2, 3, 4].map(grooveRide));
    expect(grooveRide(40).startMs - grooveRide(39).startMs).toBe(2600);
  });
  it('the next rider: not heard (on the floor either), not on the record; all heard: the oldest heard', () => {
    const order = grooveOrder(people);
    // a1 and c1 were popped on the floor
    const heard = new Map([['a1', 1], ['c1', 2]]);
    const sent: string[] = [];
    const riding = new Set<string>();
    for (let k = 0; k < 4; k++) {
      const i = nextRider(order, heard, riding)!;
      sent.push(order[i].w.id);
      riding.add(order[i].w.id);
    }
    expect(sent).toEqual(['b1', 'a2', 'c2', 'c3']);
    // unheard ones still riding: nothing heard is sent before they have spoken
    expect(nextRider(order, heard, riding)).toBeNull();
    for (const [n, id] of sent.entries()) heard.set(id, 10 + n);
    riding.clear();
    expect(order[nextRider(order, heard, riding)!].w.id).toBe('a1');
  });
});

describe('client 2026-12-01: the words stay as long as the voice', () => {
  it('a line without a voice yet stays as long as reading it would take (never under the shortest)', () => {
    expect(wordsMs('あ')).toBe(POP.minTalkMs);
    expect(wordsMs('にぎりずし一つに、お米は、だいたい三百つぶなんだって！')).toBeGreaterThan(POP.minTalkMs);
  });
});

describe('M-R386 (client 2026-12-01): the inviter’s kororin comes first on the first Saturn visit', () => {
  const now = Date.parse(at);
  const inv = { ...castSaturnWorks(castByKey('sapon')!, 'dachi', at)[0], id: 'w-inv', text: 'やあ！', url: 'https://example.invalid/v.mp3', demo: false, author: { id: 'u-inv', name: 'ハルト', pic: null, figure: null, ball: '/b.webp' } };
  it('first on the record (and first in the groove), when they have flown one; none: as before', () => {
    const people = peopleOf(storyHome('saturn', 'takoyaki', { neo: 'ミナト', sent: false, inviterWork: inv }, now));
    expect(people[0]).toMatchObject({ id: 'u-inv', name: 'ハルト', rel: 'dachi' });
    const order = grooveOrder(people);
    // even when popped on the floor already, the lead rides first
    expect(order[leadRider(order, people, 'u-inv', new Map([['w-inv', 1]]))].w.id).toBe('w-inv');
    expect(peopleOf(storyHome('saturn', 'takoyaki', { neo: 'ミナト', sent: false }, now))[0].name).toBe('KIMORIN');
  });
});
