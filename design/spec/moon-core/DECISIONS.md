# Moon-core: owner decisions (2026-12-20)

Plain facts, one line of why each. These override anything in `CORE-DESIGN.md` or `INVENTORY.md` that differs.

1. **One Work row per work.** A work has one stable id and is never copied per planet. Its media is stored once. "Posted to a planet" is `posted_at` on the Work row; the planet is derived from the work's kind. The 88 h life is computed from `posted_at` (no cron, no job). Purchases are keyed by `work_id`.
   Why: today a work exists in a Moon table and again in a planet table under another id, so a purchase can break; one row removes the question "which one is real".
2. **No re-posting after the 88 h.** When the 88 hours end the work lives inside its My~ as before; it is not posted again. To fly again the author makes a new work on the Moon.
   Why: keeps the number of works flying and the counts from growing without end.
3. **When a seller leaves (or deletes a sold work).** The earlier proposal "refund buyers 8 yen from the platform" is rejected (risk of paying twice). New rule: seller earnings are held 14 days before they can be paid out; when the seller leaves, buyers are refunded ONLY from the seller's not-yet-paid-out balance; amounts already paid out are not refunded. The buy screen says: the right to view lasts while the work exists; if the author deletes it you can no longer view it.
   Why: the platform never pays out of its own pocket for a seller's choice, and buyers are told before they buy. **Legal-review item (L6)** before real money.
4. **Pause.** Every planet except Jupiter and Mercury is paused until Moon<->Jupiter and Moon<->Mercury are complete. The first slices already made for Saturn, Pluto and Venus stay as parked lab work (not deleted, not extended).
   Why: finish two planets end to end before spreading.
5. **Design first, then build.** The design is finished and made simple BEFORE building; no implementation starts until the owner signs the design.
   Why: avoid rework. Sign-off = the owner answers `OPEN-QUESTIONS.md` (batch by batch) and approves `CORE-DESIGN.md` and `MOON-UI.md`.

Earlier decisions that stay (from `design/DECISIONS-LATEST.md` and `user-data-model.md` §7): one plaza lock 「ダチのみ」 per user for all planets; per-work 「ダチだけ」 dropped; delete user = delete works; no rankings, creators never see who kept; keeping is final; maker gets all 8 yen (fee 0, 12/13).
