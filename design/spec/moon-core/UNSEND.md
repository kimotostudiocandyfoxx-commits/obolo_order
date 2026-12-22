# 送信取り消し (unsend) in the chat

Decided by the owner (12/22). Code: `apps/web/lib/moonchat/retract.ts` (pure model + the API seam), `apps/web/components/moonchat/MoonChatView.tsx` (gesture, menu, placeholder), tests in `retract.test.ts`.

## What the user does
- Long-press (about 0.45 s) one of **their own** delivered text / picture / card messages: a plate in the history (strip or expanded) or their newest bubble. A light haptic and a slight scale-down give feedback. A mouse long-press or a right-click does the same on a desktop.
- A small hand-drawn menu with one command appears: 「送信を取り消す」. The first tap turns it into 「ほんとうに 取り消す」 (red, back to normal after 3 s); the second tap unsends. Tapping outside dismisses.
- The friend's lines do nothing on long-press. A move of more than 8 px (a scroll) cancels the long-press.

## What the user sees
- **Own view:** the plate becomes a quiet placeholder 「送信を取り消しました」, in the same place and order, for **5 s** (`RETRACT_NOTE_MS`). Then it fades (0.3 s) and collapses; the plates around it slide together and what is under the finger does not move. After that the retracted message is **not shown at all** in the history.
- **Friend side:** **nothing**. The retracted message simply disappears for the friend too; there is no 「送信を取り消しました」 trace on their side (owner decision). The model never produces a persistent placeholder for the friend side: the placeholder is only ever created for the sender's own entry (`canRetract` requires `side === 'me'`), and it is removed from view by its timestamp (`notePhase`).
- No speaking camera and no babble are triggered by an unsend.

## The model (pure, tested)
- `retractEntries(list, key, now)` keeps the entry in the list with `retracted: true` and `retractedAt`, and clears everything it said (text, lines, picture, cards, marks): the text is not retained in the displayed state. The entry stays in the model after the note is gone, so the order, the last-text logic (`lastLiveText` skips it) and a future server sync stay right, and the text can never come back.
- The note's phases (`note` -> `collapsing` -> `gone`) are judged by timestamps, so closing / reopening the history or a hidden tab cannot change them.
- A refused retract restores the original (`restoreEntry`) and shows a small note.

## The seam for the server
- `retractMessage(api, threadId, msgId): Promise<{ ok: true } | { ok: false; error }>`; today it calls the mock's `deleteMessage`.
- When the server exists it must **delete the message for all participants** (the friend's thread too) and answer ok / error. Nothing else on the client changes.
