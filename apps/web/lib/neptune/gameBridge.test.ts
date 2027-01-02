import { describe, expect, it } from 'vitest';
import { gameDocument, gameFromTemplate, GAME_CSP } from '@obolo/shared';
import { BRIDGE_JS, nextInputMessage, withInputBridge } from './gameBridge';
import { emptyInput, press } from './shellInput';

describe('the member-made game bridge', () => {
  it('appends one script before the end of the unchanged game page and keeps the strict policy', () => {
    const g = gameFromTemplate('dodge', null); const doc = gameDocument({ ...g, tags: [] }); const out = withInputBridge(doc)!;
    expect(out).toContain(BRIDGE_JS); expect(out.startsWith(doc.slice(0, doc.lastIndexOf('</body>')))).toBe(true); expect(out.endsWith('</body></html>')).toBe(true);
    expect(out).toContain(GAME_CSP); expect(out).not.toMatch(/fetch\(|XMLHttpRequest|WebSocket|importScripts|eval\(/); expect((out.match(/Content-Security-Policy/g) ?? []).length).toBe(1);
  });
  it('the bridge only listens to its parent, and maps the five console inputs to the harness keys', () => {
    expect(BRIDGE_JS).toContain('e.source!==window.parent'); for (const code of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']) expect(BRIDGE_JS).toContain(code);
  });
  it('posts a message only when the input changed', () => {
    const s = emptyInput(); expect(nextInputMessage('00000', s)).toBeNull(); press(s, 'left', true); const m = nextInputMessage('00000', s)!; expect(m.key).toBe('10000'); expect(m.msg.left).toBe(true); expect(nextInputMessage(m.key, s)).toBeNull();
    press(s, 'a', true); expect(nextInputMessage(m.key, s)!.key).toBe('10001');
  });
  it('every template makes a game page the bridge can be added to', () => { for (const id of ['catch', 'dodge', 'runner', 'shooter', 'match', 'quiz', 'rhythm', 'maze'] as const) { const g = gameFromTemplate(id, null); expect(withInputBridge(gameDocument({ ...g, tags: [] }))).not.toBeNull(); } });
});
