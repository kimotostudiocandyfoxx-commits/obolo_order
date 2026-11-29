/**
 * M-R352 (D04-S007, client 2026-11-29): the moment the first dachi talk opens on day 3 — on the Moon plaza, after the
 * inviter's 「やぁ！」 and the telop 「{inviter}がダチになった」 (Me.dachiAt is set by POST /dachi/inviter just before).
 * The story remembers it as this flag (d3.f_d04_dachi_chat_open = true): the unlock point オボロカード uses; the card
 * sheet itself is shown at that moment with {bati}'s line (lib/oboloCard/unlock.ts introduceOboloCard).
 */
export const DACHI_CHAT_OPEN = 'f_d04_dachi_chat_open';

/**
 * {bati}'s line introducing オボロカード as the dachi talk opens. PROVISIONAL: the script has no line for it yet (asked of
 * the story session); not a script line, so it is kept out of the story's `say` steps.
 */
export const OBOLO_CARD_INTRO = '{neo}、ほかのダチも、オボロカードで呼べるよ！';
