# Attachments in the chat (pictures, videos, Bluena works)

Owner 12/22. Mock only: no server, no upload (`ATTACH_NETWORK_UPLOAD = false`). Code: `apps/web/lib/moonchat/attach.ts` (limits, tray), `attachMsg.ts` (frames, delivery, save, report, viewer limits), `retract.ts` (unsend), `components/moonchat/AttachBubble.tsx`, `MediaViewer.tsx`, `MoonChatView.tsx`, `app/lab/bati-talk/BatiTalk.tsx`. Chat is only possible between friends (ダチ), so there are no stranger safeguards (no blur-until-tap).

## The flow (friend chat, duo layout)
1. **Phone button** -> the OS picker -> the items become a DRAFT above the sticker row (dashed brush outline, small thumbnails, x = throw away, a brush-ring send button). **Decision: no auto-send for attachments** (text drafts auto-send after 2.6 s; a picture must never go by surprise): sending needs one tap on the send button. A tile under preparation shows a quiet pulsing placeholder; a refused file shows a plain Japanese note and keeps the draft.
2. **Bluena button** -> the Bluena picker (the same shelf as everywhere). The picker is itself the explicit step: its own 'おくる' sends (no extra draft).
3. **Sending**: the item becomes my newest bubble (cream brush card, folded corner, soft scale-in), a soft sweep runs over the thumbnails while it is 'sending' (mock: 0.9 s). **Sent**: a small brush check at the bubble's corner. **Failed**: the thumbnail stays (dimmed) with a quiet retry tap (48 px) and a plain note; offline shows 'つながっていません。つながったら もういちど' and no retry. Debug: `?attachfail=1` fails the first send.
4. The friend answers with one short line (mock). The babble never plays for my own messages.
5. When the next bubble comes the card flies into the history and becomes a small framed-thumbnail plate (one per attachment, order kept). Long-press on my own attachment (bubble or plate) opens the same menu as text: 「送信を取り消す」 (second tap confirms); the placeholder logic of UNSEND.md applies (5 s note, then gone).
6. **Tap a thumbnail** (own or received) opens the full-screen viewer: pictures pinch-zoom (1x to 5x, double-tap 2.5x, drag while zoomed), videos have the play control (muted autoplay), a work shows its picture and title. Close with the back button or by pulling down from the unzoomed picture. **There is no download / save-to-phone button** (decision: nothing here lets a received picture leave the app by default).

## Received items
- Shown as the friend's bubble with **two actions from the start**: open (a ring button; also the thumbnail) and 「ブルーナにしまう」. After the item was opened once the save button is gently emphasised (larger, warm fill, one small nudge). After saving: the quiet state 「しまってあるよ」 with a check.
- Saving puts a COPY into the user's Bluena under 「あつめた もの」 (collected; planet = the item's planet, default the moon; author = the friend), idempotent (a second press changes nothing), and respects the bag: over quota shows the existing over-quota line (`overLine`) and saves nothing; the 8888 cap too. Mock library only (`lib/moon3d/collectionModel.ts` types). Debug: `?mockrecv=1` makes the friend send a picture and a work card; `?bagfull=1` makes the bag full.
- Long-press on a friend's attachment: a menu with 「ブルーナにしまう」 and a quiet 「通報」 (second tap confirms): the item then shows 「ひょうじしません」 and its content is dropped from the displayed state. Mock handler only; **blocking is out of scope** (seam: a `blockFriend(id)` next to `reportEntry`).

## DECIDED (owner 12/22): policy A, the sender unsends and the receiver's saved copy goes too
When the sender unsends a message with an attachment, the message is deleted for all participants and so is everything derived from it: **the receiver's saved copy in Bluena is deleted too** (safest, and the only fully consistent answer for minors). Built in the mock: `removeSavedCopy` / `receiverSideUnsent` (`lib/moonchat/attachMsg.ts`, tested): the entry becomes the placeholder and the work and its 'あつめた もの' reference leave the library, idempotently, other items untouched. Lab trigger: `?mockrecv=1&mockrecvunsend=1` (11 s after opening, the friend unsends the received picture). Server: `retractMessage` deletes the message for every participant and every copy derived from it (a `copies of message` lookup). A calm note on the vanished Bluena item is optional and not built.

## Later (NOT built)
- **Caption**: one optional line under a photo.
- **Several attachments at once as a cluster / stack** (today up to 4 as a small grid in one bubble).
- **Reactions to an attachment** with a sticker.
- **Expiry and server-side storage quota** of attachments (the bag counts only saved copies today; a sent attachment lives on the sender's bag until the server exists).
- **Who can see**: friends and groups only (the chat itself is friends-only).
- **Screenshots**: cannot be prevented on iOS / Android web; the viewer has no download but a screenshot is always possible: state this in the help text, do not promise otherwise.
- **Moderation hooks** (server): a report creates a record with the message id, reporter, sender and a thumbnail hash; images and videos go through the existing safety classifier before delivery; repeated reports raise a flag on the sender.
