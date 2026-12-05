import type { HomeRel, HomeWork } from "@obolo/shared";
import { describe, expect, it } from "vitest";
import {
  currentLine,
  nextIndex,
  pickNext,
  prevGoesBack,
  prevIndex,
  RECENT_KEEP,
  scrollFor,
  songQueue,
  type QueueSong,
} from "./mercury";

const w = (id: string, url = `/s/${id}.mp3`) =>
  ({ id, url, title: id }) as unknown as HomeWork;
const person = (id: string, rel: HomeRel, ...works: HomeWork[]) => ({
  id,
  name: id,
  rel,
  works,
});

describe("Mercury player: the queue (client 2026-12-04)", () => {
  const people = [
    person("s1", "stranger", w("x1")),
    person("d1", "dachi", w("d1a"), w("d1b")),
    person("me", "own", w("m1")),
    person("o1", "oshi", w("o1a")),
    person("d2", "dachi", w("d2a"), w("pic", "/p.webp")),
  ];
  it("starts with the song tapped, then 推し → ダチ → others → your own, each song once, no pictures", () => {
    const q = songQueue(people, {
      work: people[1].works[1],
      maker: { id: "d1", name: "d1", rel: "dachi" },
    });
    expect(q.map((s) => s.work.id)).toEqual([
      "d1b",
      "o1a",
      "d1a",
      "d2a",
      "x1",
      "m1",
    ]);
    expect(q[1].maker).toEqual({ id: "o1", name: "o1", rel: "oshi" });
  });
  it("next / previous go round", () => {
    expect(nextIndex(5, 6)).toBe(0);
    expect(prevIndex(0, 6)).toBe(5);
    expect(nextIndex(0, 0)).toBe(0);
  });
  it("⏮ goes back only at the very start of a song, else starts it again", () => {
    expect(prevGoesBack(1.2)).toBe(true);
    expect(prevGoesBack(12)).toBe(false);
  });
});

describe("Mercury player: the lyrics in time", () => {
  const lines = [
    { t: 0.6, text: "a" },
    { t: 4.4, text: "b" },
    { t: 8.2, text: "c", chorus: true },
  ];
  it("the line being sung", () => {
    expect(currentLine(lines, 0)).toBe(-1);
    expect(currentLine(lines, 0.6)).toBe(0);
    expect(currentLine(lines, 5)).toBe(1);
    expect(currentLine(lines, 99)).toBe(2);
  });
  it("scrolls so the line being sung sits at the anchor", () => {
    expect(scrollFor([0, 40, 80], [30, 30, 50], 2, 200)).toBe(80 + 25 - 76);
    expect(scrollFor([0, 40], [30, 30], -1, 100)).toBe(15 - 38);
    expect(scrollFor([], [], 0, 100)).toBe(0);
  });
});

describe("Mercury player: ⏭ picks another person's song at random (client 2026-12-05)", () => {
  const q = (id: string, maker: string): QueueSong => ({ work: w(id), maker: { id: maker, name: maker, rel: "stranger" } });
  const pool = [q("a1", "a"), q("a2", "a"), q("b1", "b"), q("b2", "b"), q("c1", "c")];
  it("never the same maker as the one playing", () => {
    for (let r = 0; r < 1; r += 0.05) expect(pickNext(pool, pool[0], [pool[0]], () => r)?.maker.id).not.toBe("a");
  });
  it("none of the songs just played", () => {
    const played = [pool[2], pool[0]];
    for (let r = 0; r < 1; r += 0.05) expect(pickNext(pool, pool[0], played, () => r)?.work.id).not.toBe("b1");
  });
  it("relaxes the no-repeat rule when every other song was just played, then falls back to the same maker", () => {
    expect(pickNext(pool, pool[0], pool, () => 0)?.maker.id).not.toBe("a");
    const solo = [q("s1", "s"), q("s2", "s")];
    expect(pickNext(solo, solo[0], [solo[0]], () => 0)?.work.id).toBe("s2");
    expect(pickNext([solo[0]], solo[0], [solo[0]], () => 0)).toBeNull();
  });
  it("keeps only the last few out", () => {
    expect(RECENT_KEEP).toBeGreaterThan(2);
  });
});
