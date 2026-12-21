import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO_FRIEND_IDS, DEMO_USER_COUNT, IDENTITY_GRADE, demoChibiOf, isDemoFriend } from './demoFriends';
import { KIT_CHIBI, KIT_MEMBERS, whoOf } from './friendSource';
import { chatFigureId } from './chatFlow';

const PUBLIC = join(__dirname, '../../public');
describe('demo friends: the plaza head and the flat chibi are the same person (as far as the art allows)', () => {
  it('the single mapping table covers every kit head and every chibi file exists on disk', () => {
    for (const m of KIT_MEMBERS) {
      expect(KIT_CHIBI[m], m).toBeTruthy();
      expect(existsSync(join(PUBLIC, 'lab/chibi2d', `${KIT_CHIBI[m]}.webp`)), `chibi2d/${KIT_CHIBI[m]}.webp`).toBe(true);
      expect(existsSync(join(PUBLIC, 'lab/planet-mini/heads', `${m}.glb`)), `head ${m}`).toBe(true);
      expect(IDENTITY_GRADE[m].note.length).toBeGreaterThan(0);
    }
    expect(new Set(Object.values(KIT_CHIBI)).size).toBe(KIT_MEMBERS.length); // no two heads share a chibi
  });
  it('every demo friend has a mapped chibi that exists, and none is a bad pair; the flat chat uses that very chibi', () => {
    expect(DEMO_FRIEND_IDS.length).toBeGreaterThanOrEqual(4);
    for (const id of DEMO_FRIEND_IDS) {
      expect(IDENTITY_GRADE[KIT_MEMBERS[whoOf(id)]].grade, id).not.toBe('bad');
      expect(existsSync(join(PUBLIC, 'lab/chibi2d', `${demoChibiOf(id)}.webp`)), id).toBe(true);
      expect(chatFigureId(id)).toBe(demoChibiOf(id));
    }
  });
  it('the bad pairs (p1, p7) are out of the demo, the rest stay; ids are within the dummy world', () => {
    expect(IDENTITY_GRADE.p1.grade).toBe('bad'); expect(IDENTITY_GRADE.p7.grade).toBe('bad');
    for (let i = 0; i < DEMO_USER_COUNT; i++) { const id = `f${i}`, m = KIT_MEMBERS[whoOf(id)]; expect(isDemoFriend(id), id).toBe(m !== 'p1' && m !== 'p7'); }
  });
});
