import { describe, expect, it } from 'vitest';
import { CORPUS_V1 } from './corpus/bati-utterances.v1';
import { stateOf, variantsOf } from './corpus/corpus.test';
import { makeOpensRoom, routeLabel, routeOf } from './route';
import { chipRoom, continueAsk, newRoom, opensRoom, roomChip, roomGlows, roomName, roomsOf, roomsToTell, lobbyTalks } from './rooms';
import type { Talk } from './shelf';

const song: Talk = { id: 'r-song', at: '2026-12-09T01:00:00.000Z', msgs: [], room: { kind: 'song', title: 'よるのステップ', doneAt: '2026-12-09T01:10:00.000Z' } };
const art: Talk = { id: 'r-art', at: '2026-12-09T02:00:00.000Z', msgs: [], room: { kind: 'art' } };
const lobby: Talk = { id: 'lobby', at: '2026-12-09T03:00:00.000Z', msgs: [{ id: 'm', who: 'me', text: 'やっほー' }] };
const ALL = [lobby, song, art];

describe('magic rooms (client 2026-12-09)', () => {
  it('names a room after its work, or its kind before that', () => {
    expect(roomName(song.room!)).toBe('よるのステップ（曲）');
    expect(roomName(art.room!)).toBe('絵の部屋');
  });

  it('lists rooms apart from the lobby, the newest first', () => {
    expect(roomsOf(ALL).map((t) => t.id)).toEqual(['r-art', 'r-song']);
    expect(lobbyTalks(ALL).map((t) => t.id)).toEqual(['lobby']);
  });

  it('a new room carries the request and its words', () => {
    const r = newRoom('song', '夜っぽい曲を作って', '夜っぽい', new Date('2026-12-09T04:00:00Z'), 'r1');
    expect(r.room).toEqual({ kind: 'song' });
    expect(r.carry).toEqual({ kind: 'song', content: '夜っぽい' });
    expect(r.msgs).toEqual([{ id: 'r1-me', who: 'me', text: '夜っぽい曲を作って' }]);
  });

  it('opens a room only from the lobby, never in a story step, only for making kinds', () => {
    expect(opensRoom({ story: false, inRoom: false, kind: 'song', canOpen: true })).toBe(true);
    expect(opensRoom({ story: true, inRoom: false, kind: 'song', canOpen: true })).toBe(false);
    expect(opensRoom({ story: false, inRoom: true, kind: 'song', canOpen: true })).toBe(false);
    expect(opensRoom({ story: false, inRoom: false, kind: 'lookup', canOpen: true })).toBe(false);
    expect(opensRoom({ story: false, inRoom: false, kind: 'image', canOpen: true })).toBe(false);
  });

  it('glows when the work finished after the room was last opened; the lobby tells once', () => {
    expect(roomGlows(song.room!)).toBe(true);
    expect(roomGlows({ ...song.room!, seenAt: '2026-12-09T01:20:00.000Z' })).toBe(false);
    expect(roomsToTell(ALL).map((t) => t.id)).toEqual(['r-song']);
    expect(roomsToTell([{ ...song, room: { ...song.room!, toldAt: '2026-12-09T01:11:00.000Z' } }])).toEqual([]);
  });

  it('a room chip opens that room', () => {
    expect(chipRoom(roomChip('よるのステップ（曲）'), ALL)?.id).toBe('r-song');
    expect(chipRoom('「ない部屋」の部屋へ', ALL)).toBeNull();
  });

  describe('「続き」 from the lobby', () => {
    const offer: [string, string][] = [
      ['さっきの歌の続き', 'r-song'],
      ['さっきの曲の続きやりたい', 'r-song'],
      ['前の曲をもう少し', 'r-song'],
      ['よるのステップの続き作りたい', 'r-song'],
      ['あの絵の続き', 'r-art'],
      ['絵の部屋', 'r-art'],
      ['続きやろう', 'r-art'],
      ['ねえバティ、さっきの曲の続き', 'r-song'],
    ];
    for (const [text, id] of offer)
      it(`「${text}」 → ${id}`, () => {
        expect(routeLabel(routeOf(text, { talks: ALL }))).toBe('roomOffer');
        expect((routeOf(text, { talks: ALL }) as { id: string }).id).toBe(id);
      });

    it('no room of that kind (or none at all): the words go on as always', () => {
      expect(continueAsk('さっきの動画の続き', ALL)).toBeNull();
      expect(routeLabel(routeOf('さっきの曲の続き', { talks: [lobby] }))).not.toBe('roomOffer');
      expect(routeLabel(routeOf('夜っぽい曲を作って', { talks: ALL }))).toBe('make:song');
      expect(routeLabel(routeOf('今日は疲れた', { talks: ALL }))).toBe('talk');
    });

    it('inside a room (or while something waits) 「続き」 is that work’s', () => {
      expect(routeLabel(routeOf('さっきの曲の続き', { talks: ALL, inRoom: true }))).not.toBe('roomOffer');
      expect(routeLabel(routeOf('続きやろう', { talks: ALL, pending: { plan: { kind: 'song', tags: ['夜'] } } }))).not.toBe('roomOffer');
    });
  });

  it('every making phrasing of the corpus, said in the lobby, hands over to a new room — never in a room or a story step', () => {
    let n = 0;
    for (const g of CORPUS_V1) {
      if (g.state !== 'none') continue;
      for (const k of g.cases) {
        if (!/^make:/.test(k.expect)) continue;
        for (const text of k.exact ? [k.text] : variantsOf(k.text)) {
          const st = stateOf(g.state);
          const r = routeOf(text, st);
          if (r.to !== 'make' || r.kind === 'lookup' || r.kind === 'image') continue;
          n++;
          expect(makeOpensRoom(r, st), text).toBe(true);
          expect(makeOpensRoom(r, { ...st, inRoom: true }), text).toBe(false);
          expect(makeOpensRoom(r, { ...st, story: true }), text).toBe(false);
        }
      }
    }
    expect(n).toBeGreaterThan(40);
  });

  it('the corpus routes are unchanged with rooms saved (no lobby phrasing is taken by 「続き」 by mistake)', () => {
    for (const g of CORPUS_V1) {
      const st = stateOf(g.state);
      for (const k of g.cases) {
        const got = routeLabel(routeOf(k.text, { ...st, talks: ALL }));
        if (got === 'roomOffer') expect(k.text, `${g.state}: ${k.text}`).toMatch(/続き|つづき|部屋|さっき|前の|この前|あの/);
      }
    }
  });
});
