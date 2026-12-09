/**
 * Client 2026-12-09 (mic-first, every talk): ⌨ swaps the big moon mic for the typing composer — and once the member
 * closes the keyboard with nothing left in the field, the big mic comes back by itself (a typed message sent with the
 * keyboard still open keeps typing, so several typed lines in a row are easy).
 *
 * Feed it each composer state in turn; it says when to go back to the mic.
 */
export function typingBack(): (st: { listening: boolean; keyboard: boolean }) => boolean {
  let wasOpen = false;
  return (st) => {
    const back = wasOpen && !st.keyboard && !st.listening;
    wasOpen = st.keyboard;
    return back;
  };
}
