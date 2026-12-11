import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { chapterOfJourneyDay, sceneChapter } from '@obolo/shared';
import { SCENE_DAY } from './sceneDays';

/** client 2026-12-11: the 24-chapter table (shared/chapters.ts) and the script's scenes must agree */
const index = JSON.parse(readFileSync(join(__dirname, '../../public/story/index.json'), 'utf8')) as { scenes: { id: string }[] };

describe('every script scene sits in its chapter', () => {
  it('the first trip: the chapter of the scene = the chapter of its journey day', () => {
    for (const { id } of index.scenes) {
      if (!/^(D\d\d|M-FAST|M-END)/.test(id)) continue;
      const day = SCENE_DAY(id);
      expect(day, id).not.toBeNull();
      expect(sceneChapter(id), id).toBe(chapterOfJourneyDay(day!));
    }
  });

  it('the 半月編: every HALF scene of the script is in chapters 9–16', () => {
    for (const { id } of index.scenes) {
      if (!id.startsWith('HALF-')) continue;
      const c = sceneChapter(id);
      expect(c, id).not.toBeNull();
      expect(c! >= 9 && c! <= 16, id).toBe(true);
    }
  });
});
