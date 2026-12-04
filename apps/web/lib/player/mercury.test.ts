import type { HomeRel, HomeWork } from "@obolo/shared";
import { describe, expect, it } from "vitest";
import {
  currentLine,
  nextIndex,
  prevGoesBack,
  prevIndex,
  scrollFor,
  songQueue,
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
