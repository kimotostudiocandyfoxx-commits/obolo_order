/**
 * M-R352 (D04-S007, client 2026-11-29): the moment the first dachi talk opens on day 3 — on the Moon plaza, after the
 * inviter's 「やぁ！」 and the telop 「{inviter}がダチになった」 (Me.dachiAt is set by POST /dachi/inviter just before).
 * The story remembers it as this flag (d3.f_d04_dachi_chat_open = true): the unlock point オボロカード uses; the card
 * is introduced a little later in the same scene (OBOLO_CARD_CHOICE).
 */
export const DACHI_CHAT_OPEN = 'f_d04_dachi_chat_open';

/**
 * M-R356 (client 2026-11-29, D04-S007): after the dachi talk, {bati} introduces オボロカード in three lines (and KIMORIN
 * answers), the card's screen, then 〔オボロカードを見る／あとで〕: 見る opens the card sheet (step 'obolocard',
 * lib/oboloCard/unlock.ts introduceOboloCard). The button pressed is kept under this key (its label).
 */
export const OBOLO_CARD_CHOICE = 'f_d04_obolo_card';
