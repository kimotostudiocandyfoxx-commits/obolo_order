import { describe, expect, it } from 'vitest';
import { FLY_MS, STRANGER_HIDDEN_GENRES, type SaturnGenreId } from '@obolo/core-types';
import { bandOf, composeRows, eligible, type ComposedRow, type OrbCandidate } from '../src/saturn/compose';

const H = 3600_000;
const NOW = Date.parse('2026-12-29T12:00:00Z');
let n = 0;
/** a candidate posted `ageH` hours before NOW (ids are derived, so the sort order is stable) */
const c = (author: string, ageH: number, o: Partial<OrbCandidate> = {}): OrbCandidate => ({
  workId: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, authorId: `aaaaaaaa-0000-4000-8000-${author.padStart(12, '0')}`, genre: 'murmur', postedAt: NOW - ageH * H, friend: false, ...o,
});
const VIEWER = { id: 'bbbbbbbb-0000-4000-8000-000000000001', oshiGenres: new Set<SaturnGenreId>() };
const compose = (cands: OrbCandidate[], o: { seen?: string[]; seed?: string; viewer?: typeof VIEWER; rows?: number; start?: number; prev?: string[][]; now?: number } = {}) =>
  composeRows(o.now ?? NOW, cands, new Set(o.seen ?? []), o.seed ?? 's1', o.viewer ?? VIEWER, { rows: o.rows ?? 6, startRow: o.start, prevRows: o.prev });
const ids = (rows: ComposedRow[]) => rows.flatMap((r) => r.picks.map((p) => p.candidate.workId));
const many = (count: number, mk: (i: number) => OrbCandidate) => Array.from({ length: count }, (_, i) => mk(i));

describe('the 88 hour window (clock-injected, same arithmetic as flyingSince)', () => {
  it('87:59 in, 88:00 out, a post from the future out', () => {
    const inside = c('1', 87 + 59 / 60), edge = c('2', 88), outside = c('3', 88.5), future = c('4', -1);
    const got = eligible(NOW, [inside, edge, outside, future], new Set(), VIEWER.id);
    expect(got.map((x) => x.workId)).toEqual([inside.workId]);
  });
  it('the same voice leaves when the clock jumps across the boundary', () => {
    const v = c('1', 87.5);
    expect(ids(compose([v]))).toEqual([v.workId]);
    expect(ids(compose([v], { now: NOW + 30 * 60_000 }))).toEqual([]); // 88:00 exactly
    expect(ids(compose([v], { now: NOW + 29 * 60_000 }))).toEqual([v.workId]); // 87:59
    expect(FLY_MS).toBe(88 * H);
  });
  it('the bands are 0-8 h, 8-40 h, 40-88 h', () => {
    expect([bandOf(0), bandOf(8 * H - 1), bandOf(8 * H), bandOf(40 * H - 1), bandOf(40 * H), bandOf(FLY_MS - 1)]).toEqual([0, 0, 1, 1, 2, 2]);
  });
});

describe('exclusions', () => {
  it('heard / skipped voices and the viewer\'s own voices never come back', () => {
    const a = c('1', 2), b = c('2', 3), own = c('3', 4, { authorId: VIEWER.id });
    expect(ids(compose([a, b, own], { seen: [a.workId] }))).toEqual([b.workId]);
  });
  it('a voice is offered once per composition (no repeats inside or across pages)', () => {
    const cands = many(12, (i) => c(String(i), i + 1));
    const rows = compose(cands, { rows: 6 });
    const all = ids(rows);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(12);
    expect(rows.map((r) => r.picks.length)).toEqual([3, 3, 3, 3]);
  });
  it('ぐち (vent) never comes through the strangers\' recent slot', () => {
    expect(STRANGER_HIDDEN_GENRES).toContain('vent');
    const vent = c('1', 2, { genre: 'vent' }), ok = c('2', 3);
    expect(ids(compose([vent, ok]))).toEqual([ok.workId]);
  });
  it('a stranger\'s vent voice reaches a viewer who follows ぐち; a friend\'s vent voice reaches the friend slot', () => {
    const vent = c('1', 2, { genre: 'vent' }), fVent = c('2', 3, { genre: 'vent', friend: true });
    const withOshi = { ...VIEWER, oshiGenres: new Set<SaturnGenreId>(['vent']) };
    const got = compose([vent, fVent], { viewer: withOshi }).flatMap((r) => r.picks);
    expect(got.find((p) => p.candidate.workId === vent.workId)?.source).toBe('oshi');
    expect(ids(compose([fVent]))).toEqual([fVent.workId]);
    expect(ids(compose([vent]))).toEqual([]);
  });
});

describe('slot mix and rotation', () => {
  const friends = many(6, (i) => c(`f${i}`, i + 1, { friend: true }));
  const oshi = many(6, (i) => c(`o${i}`, i + 1, { genre: 'food' }));
  const recent = many(6, (i) => c(`r${i}`, i + 1));
  const viewer = { ...VIEWER, oshiGenres: new Set<SaturnGenreId>(['food']) };
  it('each full row has one friend, one 推し, one stranger; the lane order rotates F-O-R, O-R-F, R-F-O', () => {
    const rows = compose([...friends, ...oshi, ...recent], { viewer, rows: 6 });
    expect(rows.map((r) => r.picks.map((p) => p.source[0]).join(''))).toEqual(['for', 'orf', 'rfo', 'for', 'orf', 'rfo']);
  });
  it('strangers are at most 1 per row while friends / 推し last', () => {
    const rows = compose([...friends, ...oshi, ...many(30, (i) => c(`s${i}`, (i % 80) + 1))], { viewer, rows: 6 });
    for (const r of rows) expect(r.picks.filter((p) => p.source === 'recent').length).toBeLessThanOrEqual(1);
  });
  it('the row number continues the rotation across pages (startRow)', () => {
    const rows = compose([...friends, ...oshi, ...recent], { viewer, rows: 2, start: 1 });
    expect(rows.map((r) => [r.index, r.picks.map((p) => p.source[0]).join('')])).toEqual([[1, 'orf'], [2, 'rfo']]);
  });
  it('no friends and no 推し: the lanes are still filled (strangers only), never empty', () => {
    const rows = compose(many(9, (i) => c(`s${i}`, i + 1)), { rows: 6 });
    expect(rows.map((r) => r.picks.length)).toEqual([3, 3, 3]);
    expect(rows.every((r) => r.picks.every((p) => p.source === 'recent'))).toBe(true);
  });
  it('no 推し set: the 推し slot falls back to a friend, then a stranger', () => {
    const rows = compose([...friends, ...recent], { rows: 2 });
    expect(rows[0].picks.map((p) => p.source)).toEqual(['friend', 'friend', 'recent']);
  });
  it('only 推し voices (no friends, no strangers): the friend and stranger slots fall back to 推し', () => {
    const rows = compose(oshi, { viewer, rows: 2 });
    expect(rows.flatMap((r) => r.picks).every((p) => p.source === 'oshi' && p.candidate.genre === 'food')).toBe(true);
    expect(rows.map((r) => r.picks.length)).toEqual([3, 3]);
  });
  it('a dry pool gives a short last row, then nothing (the calm end state)', () => {
    const rows = compose(many(4, (i) => c(`s${i}`, i + 1)), { rows: 6 });
    expect(rows.map((r) => r.picks.length)).toEqual([3, 1]);
    expect(compose([], { rows: 6 })).toEqual([]);
  });
});

describe('ordering without ranking', () => {
  it('is deterministic: the same input and seed give the same rows, whatever the input order; another seed shuffles', () => {
    const cands = many(30, (i) => c(`a${i}`, (i * 3) % 85 + 0.5, { friend: i % 3 === 0 }));
    const a = ids(compose(cands, { seed: 'x', rows: 6 }));
    expect(ids(compose([...cands].reverse(), { seed: 'x', rows: 6 }))).toEqual(a);
    expect(ids(compose(cands, { seed: 'y', rows: 6 }))).not.toEqual(a);
  });
  it('author round-robin: an author\'s second orb comes only after every other author had one; never twice in a row', () => {
    const greedy = many(6, (i) => c('g', i + 1, { friend: true })); // one author with six voices
    const others = many(10, (i) => c(`o${i}`, i + 1, { friend: true }));
    const rows = compose([...greedy, ...others], { rows: 6, seed: 'rr' });
    const flat = rows.flatMap((r) => r.picks.map((p) => p.candidate.authorId));
    const gid = greedy[0].authorId;
    for (const r of rows) expect(new Set(r.picks.map((p) => p.candidate.authorId)).size).toBe(r.picks.length);
    const second = flat.indexOf(gid, flat.indexOf(gid) + 1);
    const lastOtherFirst = Math.max(...others.map((o) => flat.indexOf(o.authorId)));
    expect(lastOtherFirst).toBeGreaterThanOrEqual(0);
    expect(second === -1 || second > lastOtherFirst).toBe(true);
  });
  it('with plenty of other authors a prolific author appears at most once per 3 rows', () => {
    const greedy = many(8, (i) => c('g', i + 1, { friend: true }));
    const others = many(30, (i) => c(`o${i}`, (i % 60) + 1, { friend: true }));
    const rows = compose([...greedy, ...others], { rows: 8, seed: 'gap' });
    const gid = greedy[0].authorId;
    for (let i = 0; i + 3 <= rows.length; i++) expect(rows.slice(i, i + 3).flatMap((r) => r.picks).filter((p) => p.candidate.authorId === gid).length).toBeLessThanOrEqual(1);
  });
  it('the rows after a page break keep the author gap (prevRows)', () => {
    const a = c('a', 1, { friend: true }), b = c('b', 2, { friend: true }), d = c('d', 3, { friend: true });
    const rows = compose([a, b, d], { rows: 1, start: 3, prev: [['b'.padStart(12, '0')].map((x) => `aaaaaaaa-0000-4000-8000-${x}`), []] });
    // b appeared in the row right before: a and d come first
    expect(rows[0].picks.map((p) => p.candidate.authorId).slice(0, 2)).not.toContain(b.authorId);
  });
  it('equal shares of the three recency bands: new voices do not bury older ones', () => {
    const cands = [...many(20, (i) => c(`n${i}`, 1 + (i % 6), { friend: true })), ...many(20, (i) => c(`m${i}`, 10 + (i % 25), { friend: true })), ...many(20, (i) => c(`l${i}`, 45 + (i % 40), { friend: true }))];
    const rows = compose(cands, { rows: 6 });
    const bands = [0, 0, 0];
    for (const r of rows) for (const p of r.picks) bands[bandOf(NOW - p.candidate.postedAt)]++;
    expect(bands).toEqual([6, 6, 6]);
  });
  it('uses nothing but author, genre and age: the candidate type has no like / play / follower field', () => {
    const keys = Object.keys(c('1', 1)).sort();
    expect(keys).toEqual(['authorId', 'friend', 'genre', 'postedAt', 'workId']);
  });
});
