// Chat stage: which window is open (pure reducer). One window at a time over the stage; "もどる" / the back gesture always goes one step up. No timers here (the screen owns them).
export const COMMANDS = ['talk', 'sing', 'item', 'close'] as const;
export type Command = (typeof COMMANDS)[number];
export const COMMAND_JA: Record<Command, string> = { talk: 'しゃべる', sing: 'うたう', item: 'アイテム', close: 'とじる' };
export const ITEMS = ['bluena', 'image', 'video', 'back'] as const;
export type ItemKind = (typeof ITEMS)[number];
export const ITEM_JA: Record<ItemKind, string> = { bluena: 'ブルーナ', image: 'がぞう', video: 'どうが', back: 'もどる' };

export type Mode = 'menu' | 'talk' | 'sing' | 'preview' | 'item' | 'bluena' | 'log' | 'closed';
export type FlowState = { mode: Mode; cursor: number };
export const START: FlowState = { mode: 'menu', cursor: 0 };

export type FlowAction =
  | { type: 'cursor'; to: number }
  | { type: 'pick'; command: Command }
  | { type: 'item'; kind: ItemKind }
  | { type: 'preview' }
  | { type: 'log' }
  | { type: 'sent' }
  | { type: 'back' };

const wrap = (n: number, len: number) => ((n % len) + len) % len;
export function flow(s: FlowState, a: FlowAction): FlowState {
  switch (a.type) {
    case 'cursor': return { ...s, cursor: wrap(a.to, s.mode === 'item' ? ITEMS.length : COMMANDS.length) };
    case 'pick': if (s.mode !== 'menu') return s; return { mode: a.command === 'talk' ? 'talk' : a.command === 'sing' ? 'sing' : a.command === 'item' ? 'item' : 'closed', cursor: COMMANDS.indexOf(a.command) };
    case 'item': if (s.mode !== 'item') return s; return a.kind === 'back' ? { mode: 'menu', cursor: 2 } : a.kind === 'bluena' ? { mode: 'bluena', cursor: 0 } : { mode: 'item', cursor: ITEMS.indexOf(a.kind) }; // image / video open the OS picker; the screen shows the draft
    case 'preview': return s.mode === 'sing' ? { mode: 'preview', cursor: 0 } : s;
    case 'log': return s.mode === 'menu' ? { mode: 'log', cursor: 0 } : s;
    case 'sent': return { mode: 'menu', cursor: 0 };
    case 'back': return s.mode === 'preview' ? { mode: 'sing', cursor: 1 } : s.mode === 'bluena' ? { mode: 'item', cursor: 0 } : s.mode === 'menu' || s.mode === 'closed' ? s : { mode: 'menu', cursor: Math.max(0, s.cursor) };
  }
}
