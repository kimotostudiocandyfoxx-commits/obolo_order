// Chat stage: which bottom UI is open (pure reducer). The old chat's composer is the home: the mic row + the sticker row ('voice'). The keyboard button opens the text field ('kb'),
// the sing button the lyrics ('sing' -> 'preview'), the Bluena button the picker ('bluena'), the phone button a picked picture / video ('attach'). One thing at a time;
// the header's back button (and the browser back) always goes one step up, and leaves the chat from 'voice'. No timers here (the screen owns them).
export type Mode = 'voice' | 'kb' | 'sing' | 'preview' | 'bluena' | 'attach';
export type FlowState = { mode: Mode };
export const START: FlowState = { mode: 'voice' };
export type FlowAction = { type: 'kb' } | { type: 'voice' } | { type: 'sing' } | { type: 'preview' } | { type: 'bluena' } | { type: 'attach' } | { type: 'sent' } | { type: 'back' };

/** the items the owner named (アイテム): Bluena works, a picture, a video. They are the Bluena and phone buttons of the old chat's row (no menu window). */
export const ITEMS = ['bluena', 'image', 'video'] as const;
export type ItemKind = (typeof ITEMS)[number];
export const ITEM_JA: Record<ItemKind, string> = { bluena: 'ブルーナ', image: 'がぞう', video: 'どうが' };
/** the commands of the first prototype, kept as the names of the four things you can do (しゃべる = mic / keyboard, うたう, アイテム, とじる = back) */
export const COMMAND_JA = { talk: 'しゃべる', sing: 'うたう', item: 'アイテム', close: 'とじる' } as const;

export function flow(s: FlowState, a: FlowAction): FlowState {
  switch (a.type) {
    case 'kb': return s.mode === 'voice' ? { mode: 'kb' } : s;
    case 'voice': return { mode: 'voice' };
    case 'sing': return s.mode === 'voice' || s.mode === 'kb' ? { mode: 'sing' } : s;
    case 'preview': return s.mode === 'sing' ? { mode: 'preview' } : s;
    case 'bluena': return s.mode === 'voice' || s.mode === 'kb' ? { mode: 'bluena' } : s;
    case 'attach': return s.mode === 'voice' || s.mode === 'kb' ? { mode: 'attach' } : s;
    case 'sent': return { mode: 'voice' };
    case 'back': return s.mode === 'preview' ? { mode: 'sing' } : s.mode === 'voice' ? s : { mode: 'voice' };
  }
}
